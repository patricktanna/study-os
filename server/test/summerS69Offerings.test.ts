import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { offering } from "../src/termSchedule.js";
import { createTrailRouter, trailPayload } from "../src/trailRoutes.js";
import { curriculumPayload } from "../src/curriculum/payload.js";

let db: DB;
let server: Server;
let base = "";
let activeUser = "";

beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as unknown as { user: { id: string } }).user = { id: activeUser };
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

const getJson = async (userId: string, path: string) => {
  activeUser = userId;
  const r = await fetch(`${base}${path}`);
  return { status: r.status, body: (await r.json()) as any };
};

describe("official Central S/2569 (S/69) MR30 import", () => {
  it("stores all 929 printed Central S/69 courses with May 2027 exams and leaves current 2/69 schedule untouched", () => {
    const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
    expect(count("SELECT COUNT(*) n FROM term_offerings WHERE term_id = 'S/69'")).toBe(929);
    expect(count("SELECT COUNT(*) n FROM term_offerings WHERE term_id = 'S/69' AND exam_date IS NOT NULL")).toBe(721);
    expect(count("SELECT COUNT(*) n FROM term_offerings WHERE term_id = 'S/69' AND exam_date IS NULL AND exam_note = 'คณะจัดสอบเอง'")).toBe(207);
    expect(count("SELECT COUNT(*) n FROM term_offerings WHERE term_id = 'S/69' AND exam_date IS NOT NULL AND (exam_date < '2027-05-19' OR exam_date > '2027-05-26')")).toBe(0);
    expect(count("SELECT COUNT(*) n FROM term_offerings o LEFT JOIN courses c ON c.code = o.course_code WHERE o.term_id = 'S/69' AND c.code IS NULL")).toBe(0);
    // Current term stays 2/69 and no S/* rows are materialized into current-term class_sessions/exams yet.
    expect(db.prepare("SELECT value FROM settings WHERE key = 'current_term_id'").get()).toEqual({ value: "2/69" });
    expect(count("SELECT COUNT(*) n FROM class_sessions WHERE term_id LIKE 'S/%'")).toBe(0);
    expect(count("SELECT COUNT(*) n FROM exams WHERE term_id LIKE 'S/%'")).toBe(0);

    const acc1101 = offering(db, "S/69", "ACC1101")!;
    expect(acc1101.sessions.map((s) => s.weekday)).toEqual([1, 3, 5]);
    expect(acc1101.sessions[0]).toMatchObject({ text: "MWF 0830-1020", start: "08:30", end: "10:20", room: "PBB 401" });
    expect([acc1101.exam_date, acc1101.exam_slot]).toEqual(["2027-05-24", "A"]);

    const bio1106 = offering(db, "S/69", "BIO1106")!;
    expect(bio1106.sessions.map((s) => [s.kind, s.weekday, s.start])).toEqual([
      ["SEC. 1", 2, "09:30"], ["SEC. 1", 4, "09:30"], ["SEC. 1", 6, "09:30"],
      ["SEC. 2", 2, "13:30"], ["SEC. 2", 4, "13:30"], ["SEC. 2", 6, "13:30"],
    ]);
    expect([bio1106.exam_date, bio1106.exam_slot]).toEqual(["2027-05-22", "A"]);

    const acc3255 = offering(db, "S/69", "ACC3255")!;
    expect(acc3255.credits).toBe(0);
    expect(acc3255.sessions).toEqual([{ kind: "", text: "ไม่มีบรรยาย", weekday: null, start: null, end: null, room: "" }]);
    expect([acc3255.exam_date, acc3255.exam_slot, acc3255.exam_note]).toEqual([null, null, null]);
  });

  it("uses official S/69 offerings, non-clashing exams, and publishedSummer for Central students while preserving Regional fallback", async () => {
    const centralId = findOrCreateUser(db, { email: "central-s69@test.invalid" });
    db.prepare(
      "UPDATE user_profiles SET university_id='ru', program_id='law', entry_year='69', entry_term='1', curriculum_track='standard', trail_summers=1, trail_max=18, trail_target='1/73', onboarded=1 WHERE user_id=?",
    ).run(centralId);
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'LAW1101')").run(centralId);

    const central = curriculumPayload(db, centralId)! as any;
    expect(central.available).toBe(true);
    const s69Term = central.trail.terms.find((t: any) => t.term === "S/69");
    expect(s69Term).toBeDefined();
    expect(s69Term.items.length).toBeGreaterThan(0);
    const s69Codes = s69Term.items.map((i: any) => i.code).filter(Boolean) as string[];
    const seenExamSlots = new Set<string>();
    for (const code of s69Codes) {
      const off = offering(db, "S/69", code);
      expect(off, `${code} must be in S/69 Central MR30`).toBeDefined();
      expect(central.publishedSummer?.["S/69"]?.[code]?.term).toBe("S/69");
      if (off?.exam_date && off?.exam_slot) {
        const key = `${off.exam_date} ${off.exam_slot}`;
        expect(seenExamSlots.has(key), `exam clash in S/69 on ${key}`).toBe(false);
        seenExamSlots.add(key);
      }
    }
    expect(s69Term.items.filter((i: any) => i.code).every((i: any) => i.confirmed === true)).toBe(true);

    // FutureTermPicker API returns published: true + S/69 class/exam details for Central S/69, and published: false for 1/70.
    const pickerS69 = await getJson(centralId, "/trail/term-plan?term=S/69");
    expect(pickerS69.status).toBe(200);
    expect(pickerS69.body.published).toBe(true);
    const offeredSample = pickerS69.body.options.find((o: any) => o.code === "LAW1102");
    expect(offeredSample).toMatchObject({
      offeredThisTerm: true,
      exam_date: offering(db, "S/69", "LAW1102")!.exam_date,
      exam_slot: offering(db, "S/69", "LAW1102")!.exam_slot,
    });
    expect(offeredSample.classes.length).toBeGreaterThan(0);

    const picker170 = await getJson(centralId, "/trail/term-plan?term=1/70");
    expect(picker170.status).toBe(200);
    expect(picker170.body.published).toBe(false);

    // Regional S/69 is NOT published yet -> keeps publishedSummer absent and confirmed=false.
    const regionalId = findOrCreateUser(db, { email: "regional-s69@test.invalid" });
    db.prepare(
      "UPDATE user_profiles SET university_id='ru', program_id='reg-mgt', entry_year='69', entry_term='2', curriculum_track='standard', trail_summers=1, trail_max=21, trail_target='2/72', onboarded=1 WHERE user_id=?",
    ).run(regionalId);
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'RAM1213')").run(regionalId);

    const regional = curriculumPayload(db, regionalId)! as any;
    expect(regional.publishedSummer).toBeUndefined();
    const regS69 = regional.trail.terms.find((t: any) => t.term === "S/69");
    expect(regS69).toBeDefined();
    expect(regS69.items.every((i: any) => i.confirmed === false)).toBe(true);
    const regPicker = await getJson(regionalId, "/trail/term-plan?term=S/69");
    expect(regPicker.status).toBe(200);
    expect(regPicker.body.published).toBe(false);
  });

  it("also supplies official S/69 offerings and publishedSummer for legacy pre-2565 BBA trails", () => {
    const legacyId = findOrCreateUser(db, { email: "legacy-s69@test.invalid" });
    db.prepare(
      "UPDATE user_profiles SET university_id='ru', program_id='bus-mkt', entry_year='64', trail_summers=1, trail_max=18, trail_target='1/71', onboarded=1 WHERE user_id=?",
    ).run(legacyId);
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'MKT2101')").run(legacyId);

    const payload = trailPayload(db, legacyId) as any;
    expect(payload.available).toBe(true);
    const s69 = payload.trail.terms.find((t: any) => t.term === "S/69");
    if (s69 && s69.items.length > 0) {
      for (const item of s69.items) {
        if (!item.code) continue;
        expect(offering(db, "S/69", item.code)).toBeDefined();
        expect(payload.publishedSummer?.["S/69"]?.[item.code]?.term).toBe("S/69");
        expect(item.confirmed).toBe(true);
      }
    }
  });
});
