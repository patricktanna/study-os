import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { trailPayload } from "../src/trailRoutes.js";

let db: DB;
beforeAll(() => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
});
afterAll(() => db?.close());

function makeStudent(email: string, programId: string, entryYear: string, passed: string[]) {
  const userId = findOrCreateUser(db, { email });
  db.prepare(
    "UPDATE user_profiles SET university_id = 'ru', program_id = ?, entry_year = ?, entry_term = '1', onboarded = 1 WHERE user_id = ?",
  ).run(programId, entryYear, userId);
  for (const code of passed) {
    db.prepare("INSERT OR IGNORE INTO passed_courses (user_id, course_code) VALUES (?, ?)").run(userId, code);
  }
  return userId;
}

describe("automatic pre-2565 GE and legacy BBA major-elective recognition", () => {
  const oldGe = [
    "ENG1001", "ENG1002", "ENG2001", "ENG2002", "HPR1001", "INT1004", "LIS1001",
    "MTH1003", "POL1101", "PSY1001", "RAM1000", "THA1003",
  ];

  it("allocates pre-2565 GE, INB major required, and INB electives automatically for a 2564 bus-ib student without redundant RAM11xx suggestions", () => {
    const userId = makeStudent("ib64@example.test", "bus-ib", "2564", [...oldGe, "INB3108", "INB3114", "INB4110", "INB4116"]);
    const res = trailPayload(db, userId);
    expect(res.available).toBe(true);
    if (!res.available) return;
    const geCat = res.categories.find((c) => c.category === "GE")!;
    const reqCat = res.categories.find((c) => c.category === "MAJOR_REQ")!;
    const elecCat = res.categories.find((c) => c.category === "MAJOR_ELEC")!;
    expect(geCat.passed).toBe(33);
    expect(geCat.required).toBe(33);
    expect(reqCat.passed).toBe(6);
    expect(reqCat.required).toBe(39);
    expect(elecCat.passed).toBe(6);
    expect(elecCat.required).toBe(12);
    // No redundant RAM11xx GE courses planned once 33/33 GE is fulfilled
    const plannedGe = res.trail.terms.flatMap((t) => t.items).filter((i) => i.category === "GE");
    expect(plannedGe).toHaveLength(0);
    expect(res.trail.credits.done + res.trail.credits.thisTerm + res.trail.credits.left).toBe(res.trail.credits.total);
  });

  it("plans only the remaining GE credits when a 2564 BBA student has partially completed pre-2565 GE", () => {
    const userId = makeStudent("ib64-partial@example.test", "bus-ib", "2564", ["RAM1000", "ENG1001", "ENG1002", "THA1003", "POL1101"]);
    const res = trailPayload(db, userId);
    expect(res.available).toBe(true);
    if (!res.available) return;
    const geCat = res.categories.find((c) => c.category === "GE")!;
    expect(geCat.passed).toBe(15);
    const plannedGeCredits = res.trail.terms.flatMap((t) => t.items).filter((i) => i.category === "GE").reduce((s, i) => s + i.credits, 0);
    expect(plannedGeCredits).toBe(18);
    expect(res.trail.credits.done + res.trail.credits.thisTerm + res.trail.credits.left).toBe(res.trail.credits.total);
  });

  it("recognizes renamed legacy prefixes like BAP3102 for 2563 bus-adpr", () => {
    const userId = makeStudent("adpr63@example.test", "bus-adpr", "2563", ["RAM1000", "BAP3102"]);
    const res = trailPayload(db, userId);
    expect(res.available).toBe(true);
    if (!res.available) return;
    expect(res.categories.find((c) => c.category === "GE")!.passed).toBe(3);
    expect(res.categories.find((c) => c.category === "MAJOR_ELEC")!.passed).toBe(3);
  });

  it("does not apply pre-2565 GE mapping to 2565+ cohorts and enforces 05_69.pdf FREE exclusions", () => {
    const userId = makeStudent("ib69@example.test", "bus-ib", "2569", ["RAM1000", "POL2101"]);
    const res = trailPayload(db, userId);
    expect(res.available).toBe(true);
    if (!res.available) return;
    expect(res.categories.find((c) => c.category === "GE")!.passed).toBe(0);
    expect(res.categories.find((c) => c.category === "FREE")!.passed).toBe(3);
    if ("creditAllocation" in res.trail) {
      expect(res.trail.creditAllocation.excess).toEqual([
        { code: "RAM1000", credits: 3, phase: "passed", category: "FREE", group: null, reason: "FREE_EXCLUDED" },
      ]);
    }
  });
});
