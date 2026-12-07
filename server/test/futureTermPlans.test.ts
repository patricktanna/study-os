import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createTrailRouter } from "../src/trailRoutes.js";
import { readTermPlans } from "../src/termPlans.js";
import { exportAccount } from "../src/accountExport.js";

let db: DB, server: Server, base: string, lawStudent: string, otherStudent: string;

beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  lawStudent = findOrCreateUser(db, { email: "future-plan-law@example.test" });
  otherStudent = findOrCreateUser(db, { email: "future-plan-other@example.test" });
  for (const id of [lawStudent, otherStudent]) {
    db.prepare(
      "UPDATE user_profiles SET university_id='ru', program_id='law', entry_year='69', entry_term='2', trail_summers=1, trail_max=18, onboarded=1 WHERE user_id=?",
    ).run(id);
  }
  // Register 1 current-term course so the trail plans S/69 and 1/70 ahead.
  db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'LAW1101')").run(lawStudent);
  // Mark 1 course as already passed.
  db.prepare("INSERT INTO passed_courses (user_id, course_code, grade) VALUES (?, 'RAM1101', 'A')").run(lawStudent);

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as unknown as { user: { id: string } }).user = { id: lawStudent };
    next();
  });
  app.use("/api", createTrailRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server?.close();
  db?.close();
});

const getJson = async (path: string) => {
  const r = await fetch(`${base}${path}`);
  return { status: r.status, body: (await r.json()) as any };
};
const putJson = async (path: string, body: unknown) => {
  const r = await fetch(`${base}${path}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: r.status, body: (await r.json()) as any };
};

describe("future-term course planning (trail_term_plans)", () => {
  it("rejects current and past terms on GET and PUT", async () => {
    expect((await getJson("/trail/term-plan?term=2/69")).status).toBe(400);
    expect((await getJson("/trail/term-plan?term=1/69")).status).toBe(400);
    expect((await putJson("/trail/term-plan", { term: "2/69", codes: ["LAW1102"] })).status).toBe(400);
    expect((await putJson("/trail/term-plan", { term: "1/69", codes: ["LAW1102"] })).status).toBe(400);
  });

  it("lists remaining options for S/69 and 1/70 without passed or current courses", async () => {
    const res = await getJson("/trail/term-plan?term=1/70");
    expect(res.status).toBe(200);
    expect(res.body.term).toBe("1/70");
    expect(res.body.isManual).toBe(false);
    expect(res.body.max).toBe(18);
    const codes = res.body.options.map((o: any) => o.code);
    expect(codes).not.toContain("LAW1101"); // registered in 2/69
    expect(codes).not.toContain("RAM1101"); // already passed
    expect(codes).toContain("LAW1102");
  });

  it("pins chosen courses in 1/70 without auto-stuffing extras, reserves them from S/69, moves across terms, and resets to auto", async () => {
    // 1. Pin two specific courses into 1/70 (6 credits out of 18 max).
    const saved = await putJson("/trail/term-plan", { term: "1/70", codes: ["LAW1102", "LAW1103"] });
    expect(saved.status).toBe(200);
    expect(saved.body.ok).toBe(true);
    expect(saved.body.goal.termPlans).toEqual({ "1/70": ["LAW1102", "LAW1103"] });

    const term170 = saved.body.trail.terms.find((t: any) => t.term === "1/70");
    expect(term170).toBeTruthy();
    expect(term170.manual).toBe(true);
    // Exact chosen list — auto-planner must not stuff extra courses into a manually edited term.
    expect(term170.items.map((i: any) => i.code)).toEqual(["LAW1102", "LAW1103"]);

    // Earlier auto-planned S/69 must NOT steal LAW1102 or LAW1103.
    const termS69 = saved.body.trail.terms.find((t: any) => t.term === "S/69");
    if (termS69) {
      const s69Codes = termS69.items.map((i: any) => i.code);
      expect(s69Codes).not.toContain("LAW1102");
      expect(s69Codes).not.toContain("LAW1103");
    }

    // Export includes the saved trail_term_plans and never touches other accounts.
    expect(JSON.parse(exportAccount(db, lawStudent).tables.user_profiles[0].trail_term_plans as string)).toEqual({
      "1/70": ["LAW1102", "LAW1103"],
    });
    expect(db.prepare("SELECT trail_term_plans FROM user_profiles WHERE user_id=?").pluck().get(otherStudent)).toBe("{}");

    // 2. Move LAW1102 into S/69 — it must be removed from 1/70 automatically with no duplicates.
    const moved = await putJson("/trail/term-plan", { term: "S/69", codes: ["LAW1102"] });
    expect(moved.status).toBe(200);
    expect(moved.body.goal.termPlans).toEqual({ "S/69": ["LAW1102"], "1/70": ["LAW1103"] });
    const afterS69 = moved.body.trail.terms.find((t: any) => t.term === "S/69");
    const after170 = moved.body.trail.terms.find((t: any) => t.term === "1/70");
    expect(afterS69.manual).toBe(true);
    expect(afterS69.items.map((i: any) => i.code)).toEqual(["LAW1102"]);
    expect(after170.items.map((i: any) => i.code)).toEqual(["LAW1103"]);

    // 3. Reject already-done courses and over-credit-limit plans.
    const already = await putJson("/trail/term-plan", { term: "S/69", codes: ["LAW1101"] });
    expect(already.status).toBe(400);
    expect(already.body.code).toBe("ALREADY_DONE");

    // S/69 summer cap is 9 credits; 4 real courses totaling >9 credits must be rejected.
    const opts = (await getJson("/trail/term-plan?term=S/69")).body.options as Array<{ code: string; credits: number }>;
    const overCodes: string[] = [];
    let sum = 0;
    for (const o of opts) {
      if (o.credits > 0) {
        overCodes.push(o.code);
        sum += o.credits;
        if (sum > 9) break;
      }
    }
    const over = await putJson("/trail/term-plan", { term: "S/69", codes: overCodes });
    expect(over.status).toBe(400);
    expect(over.body.code).toBe("OVER_CREDIT_LIMIT");

    // 4. Reset both terms back to automatic planning.
    await putJson("/trail/term-plan", { term: "S/69", codes: null });
    const reset = await putJson("/trail/term-plan", { term: "1/70", codes: null });
    expect(reset.status).toBe(200);
    expect(reset.body.goal.termPlans).toEqual({});
    expect(reset.body.trail.terms.find((t: any) => t.term === "1/70")?.manual).toBeFalsy();
  });

  it("sanitizes stale/duplicate/excluded entries via readTermPlans", () => {
    expect(
      readTermPlans(
        JSON.stringify({
          "2/69": ["LAW1102"],
          "S/69": ["LAW1102", "RAM1101", "BAD"],
          "1/70": ["LAW1102", "LAW1103"],
        }),
        "2/69",
        ["RAM1101"],
      ),
    ).toEqual({
      "S/69": ["LAW1102"],
      "1/70": ["LAW1103"],
    });
  });
});
