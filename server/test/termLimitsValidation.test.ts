import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createTrailRouter } from "../src/trailRoutes.js";
import { readTermLimits } from "../src/termLimits.js";
import { exportAccount } from "../src/accountExport.js";

let db: DB, server: Server, base: string, student: string, other: string;
beforeAll(async () => {
  db = openDb(":memory:"); seedDatabase(db, { reset: false });
  student = findOrCreateUser(db, { email: "term-limits-validation@example.test" });
  other = findOrCreateUser(db, { email: "term-limits-other@example.test" });
  for (const id of [student, other]) db.prepare("UPDATE user_profiles SET university_id='ru',program_id='bus-mkt',entry_year='69',entry_term='2',trail_max=18,onboarded=1 WHERE user_id=?").run(id);
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: { id: string } }).user = { id: student }; next(); });
  app.use("/api", createTrailRouter(db));
  server = app.listen(0, "127.0.0.1"); await new Promise(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => { server?.close(); db?.close(); });
const saved = (id = student) => db.prepare("SELECT trail_term_limits FROM user_profiles WHERE user_id=?").pluck().get(id);
const save = (body: unknown) => fetch(`${base}/trail/term-limits`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("individual term limits are validated without changing registrations", () => {
  it.each([
    {}, { termLimits: null }, { termLimits: [] }, { termLimits: { "1/70": "12" } },
    { termLimits: { "1/70": 12.5 } }, { termLimits: { "1/70": 0 } },
    { termLimits: { "1/70": 8 } }, { termLimits: { "1/70": 31 } },
    { termLimits: { "1/70": 25, "2/70": 26 } },
    { termLimits: { "S/69": 15, "S/70": 12 } },
    { termLimits: { "S/69": 15, "1/70": 25 } },
    { termLimits: { "S/69": -1 } }, { termLimits: { "S/69": 19 } },
    { termLimits: { "3/70": 12 } }, { termLimits: { "1/2569": 12 } },
    { termLimits: { "1/69": 12 } }, { termLimits: { "1/90": 12 } },
    { termLimits: {}, userId: "another-student" },
  ])("rejects invalid input atomically: %j", async body => {
    const before = saved(); const response = await save(body);
    expect(response.status).toBe(400); expect((await response.json() as { code: string }).code).toBe("BAD_TERM_LIMITS");
    expect(saved()).toBe(before); expect(saved(other)).toBe("{}");
  });

  it("accepts exact integer limits, isolates students, exports and removes overrides", async () => {
    const termLimits = { "1/70": 10, "2/70": 22, "S/69": 0, "S/70": 8 };
    const before = db.prepare("SELECT trail_max,trail_summers,trail_target FROM user_profiles WHERE user_id=?").get(student);
    const response = await save({ termLimits }); expect(response.status).toBe(200);
    const result = await response.json() as { goal: { termLimits: Record<string, number> } }; expect(result.goal.termLimits).toEqual(termLimits);
    expect(JSON.parse(saved() as string)).toEqual(termLimits); expect(saved(other)).toBe("{}");
    expect(db.prepare("SELECT trail_max,trail_summers,trail_target FROM user_profiles WHERE user_id=?").get(student)).toEqual(before);
    expect(JSON.parse(exportAccount(db, student).tables.user_profiles[0].trail_term_limits as string)).toEqual(termLimits);
    const reset = await save({ termLimits: {} }); expect(reset.status).toBe(200);
    expect((await reset.json() as { goal: { termLimits: Record<string, number> } }).goal.termLimits).toEqual({}); expect(saved()).toBe("{}");
  });

  it("accepts graduating summer cap up to 18 credits as the single graduating term", async () => {
    const termLimits = { "S/69": 18, "1/70": 22 };
    const response = await save({ termLimits });
    expect(response.status).toBe(200);
    const result = await response.json() as { goal: { termLimits: Record<string, number> }; limits: { graduatingSummer: number } };
    expect(result.goal.termLimits).toEqual(termLimits);
    expect(result.limits.graduatingSummer).toBe(18);
    expect((await save({ termLimits: {} })).status).toBe(200);
  });

  it("cannot lower the current limit below chosen courses or remove courses as a side effect", async () => {
    const codes = ["ACC1101", "ACC1102", "MKT2101", "MGT2101"];
    for (const code of codes) db.prepare("INSERT INTO plan_items(user_id,term_id,course_code) VALUES (?,'2/69',?)").run(student, code);
    const rows = db.prepare("SELECT * FROM plan_items WHERE user_id=?").all(student);
    const response = await save({ termLimits: { "2/69": 9, "1/70": 12 } });
    expect(response.status).toBe(409); expect(await response.json()).toMatchObject({ code: "CURRENT_TERM_LOAD_TOO_LOW", registeredCredits: 12 });
    expect(saved()).toBe("{}"); expect(db.prepare("SELECT * FROM plan_items WHERE user_id=?").all(student)).toEqual(rows);
    const allowed = await save({ termLimits: { "2/69": 12, "1/70": 12 } }); expect(allowed.status).toBe(200);
    expect(db.prepare("SELECT * FROM plan_items WHERE user_id=?").all(student)).toEqual(rows);
    db.prepare("INSERT INTO plan_items(user_id,term_id,course_code) VALUES (?,'2/69','RAM1101')").run(student);
    const futureOnly = await save({ termLimits: { "2/69": 12, "1/70": 15 } }); expect(futureOnly.status).toBe(200);
    expect(db.prepare("SELECT COUNT(*) FROM plan_items WHERE user_id=?").pluck().get(student)).toBe(5);
    db.prepare("DELETE FROM plan_items WHERE user_id=?").run(student);
  });
});

describe("stored term limits", () => {
  it("expires old terms after rollover and ignores corrupt/invalid historical data", () => {
    expect(readTermLimits('{"1/69":18,"2/69":12,"S/69":0,"1/70":22,"2/70":31,"S/70":19,"1/90":12,"bad":3}', "S/69"))
      .toEqual({ "S/69": 0, "1/70": 22 });
    // Multiple >normal stored overrides defensively clamp earlier ones back to normal cap.
    expect(readTermLimits('{"1/70":25,"2/70":28}', "S/69")).toEqual({ "1/70": 22, "2/70": 28 });
    expect(readTermLimits('{"S/69":15,"1/70":26}', "S/69")).toEqual({ "S/69": 9, "1/70": 26 });
    expect(readTermLimits('{"1/70":26,"S/70":16}', "S/69")).toEqual({ "1/70": 22, "S/70": 16 });
    for (const value of [undefined, null, "null", "[]", "broken", '"string"']) expect(readTermLimits(value, "2/69")).toEqual({});
  });
});
