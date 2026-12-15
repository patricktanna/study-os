import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import express from "express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApiRouter } from "../src/api.js";
import { findOrCreateUser } from "../src/auth.js";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";

let db: DB, server: Server, base: string, serial = 0;

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { id: String(req.headers["x-student"]) } as Express.User;
    next();
  });
  app.use("/api", createApiRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server?.close();
  db?.close();
});

function createStudent(programId: string, entryYear: string) {
  const userId = findOrCreateUser(db, { email: `hide-passed-${++serial}@test.invalid` });
  db.prepare(
    "UPDATE user_profiles SET university_id='ru', program_id=?, entry_year=?, entry_term='1', onboarded=1 WHERE user_id=?",
  ).run(programId, entryYear, userId);
  return userId;
}

async function getTermCourses(userId: string) {
  const res = await fetch(`${base}/term-courses`, { headers: { "x-student": userId } });
  expect(res.status).toBe(200);
  return (await res.json()) as { chosen: string[]; options: Array<{ code: string; already_passed?: boolean }> };
}

describe("Hide already-passed courses in TermCourses", () => {
  it("marks already_passed on GET /api/term-courses from passed_courses, enrollments, credit_transfers, PASSED retakes, and equivalents (curriculum branch)", async () => {
    const userId = createStudent("law", "68");

    // 1. Historical pass in passed_courses
    db.prepare("INSERT INTO passed_courses (user_id, course_code, term_id, grade) VALUES (?, 'LAW1101', '1/68', 'B')").run(userId);
    // 2. Passed enrollment vs failed enrollment
    db.prepare("INSERT INTO enrollments (user_id, course_code, term_id, status, grade) VALUES (?, 'LAW1102', '2/68', 'PASSED', 'A')").run(userId);
    db.prepare("INSERT INTO enrollments (user_id, course_code, term_id, status, grade) VALUES (?, 'LAW1103', '2/68', 'FAILED', NULL)").run(userId);
    // 3. Credit transfer
    db.prepare("INSERT INTO credit_transfers (user_id, course_code, transfer_type, counts_in_gpa) VALUES (?, 'RAM1101', 'internal', 0)").run(userId);
    // 4. Passed retake vs pending retake
    db.prepare(
      "INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus, status, grade) VALUES (?, 'RAM1111', '1/68', 'ซ่อม 1/68', 'central', 'PASSED', 'C+')",
    ).run(userId);
    db.prepare(
      "INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus, status) VALUES (?, 'LAW2101', '1/69', 'ซ่อม 1/69', 'central', 'PENDING')",
    ).run(userId);
    // 5. Symmetric equivalent passed (MCS1150 -> CDM1101 open elective)
    db.prepare("INSERT INTO passed_courses (user_id, course_code, term_id, grade) VALUES (?, 'MCS1150', '1/68', 'B+')").run(userId);

    const data = await getTermCourses(userId);
    const byCode = new Map(data.options.map((o) => [o.code, o]));

    expect(byCode.get("LAW1101")?.already_passed).toBe(true);
    expect(byCode.get("LAW1102")?.already_passed).toBe(true);
    expect(byCode.get("RAM1101")?.already_passed).toBe(true);
    expect(byCode.get("RAM1111")?.already_passed).toBe(true);
    expect(byCode.get("CDM1101")?.already_passed).toBe(true);

    expect(byCode.get("LAW1103")?.already_passed).toBeUndefined();
    expect(byCode.get("LAW2101")?.already_passed).toBeUndefined();
  });

  it("marks already_passed on GET /api/term-courses for legacy BBA programmes too", async () => {
    const userId = createStudent("bus-mkt", "64");
    db.prepare("INSERT INTO passed_courses (user_id, course_code, term_id, grade) VALUES (?, 'MKT2101', '1/64', 'A')").run(userId);
    db.prepare(
      "INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus, status) VALUES (?, 'ACC1101', '1/68', 'ซ่อม 1/68', 'central', 'PASSED')",
    ).run(userId);

    const data = await getTermCourses(userId);
    const byCode = new Map(data.options.map((o) => [o.code, o]));

    expect(byCode.get("MKT2101")?.already_passed).toBe(true);
    expect(byCode.get("ACC1101")?.already_passed).toBe(true);
    expect(byCode.get("ACC1103")?.already_passed).toBe(true); // directional equivalent of ACC1101
    expect(byCode.get("MKT3101")?.already_passed).toBeUndefined();
  });

  it("hides already_passed courses by default while keeping picked, pending retakes, explicit searches, and toggled-on views visible", async () => {
    const { isTermOptionVisible } = await import(
      new URL("../../client/src/coursePickerDraft.ts", import.meta.url).href
    );
    const passed = { code: "LAW1101", already_passed: true };
    const unpassed = { code: "LAW1103" };

    expect(
      isTermOptionVisible(passed, { query: "", showPassed: false, picked: new Set(), pendingRetakes: new Set() }),
    ).toBe(false);
    expect(
      isTermOptionVisible(unpassed, { query: "", showPassed: false, picked: new Set(), pendingRetakes: new Set() }),
    ).toBe(true);
    expect(
      isTermOptionVisible(passed, { query: "", showPassed: false, picked: new Set(["LAW1101"]), pendingRetakes: new Set() }),
    ).toBe(true);
    expect(
      isTermOptionVisible(passed, { query: "", showPassed: false, picked: new Set(), pendingRetakes: new Set(["LAW1101"]) }),
    ).toBe(true);
    expect(
      isTermOptionVisible(passed, { query: "", showPassed: true, picked: new Set(), pendingRetakes: new Set() }),
    ).toBe(true);
    expect(
      isTermOptionVisible(passed, { query: "LAW1101", showPassed: false, picked: new Set(), pendingRetakes: new Set() }),
    ).toBe(true);
  });

  it("provides TH and EN i18n parity and wires toggle + badge in TermCourses.tsx (both modal and inline)", () => {
    const i18n = read("client/src/i18n.tsx");
    for (const key of ["tc.showPassed", "tc.hidePassed", "tc.alreadyPassedBadge"]) {
      const matches = [...i18n.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"([^"]+)"`, "g"))];
      expect(matches, key).toHaveLength(2);
      for (const [, value] of matches) {
        expect(value).not.toContain("Termtrail");
      }
    }

    const src = read("client/src/components/TermCourses.tsx");
    expect(src).toContain("isTermOptionVisible");
    expect(src).toContain("data-passed-courses-toggle");
    expect(src).toContain("data-passed-badge");
    expect(src).toContain('t("tc.showPassed"');
    expect(src).toContain('t("tc.hidePassed"');
    expect(src).toContain('t("tc.alreadyPassedBadge")');
  });
});
