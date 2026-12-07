import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { passedCreditsByCategory, setPassedList } from "../src/results.js";
import { thisTermCourses, trailPayload } from "../src/trailRoutes.js";
import { courseHistory } from "../src/courseHistory.js";
import type { Trail } from "../src/trail.js";

let db: DB;

beforeAll(() => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
});

afterAll(() => {
  db?.close();
});

function setupStudent(email: string, programId: string, entryYear: string) {
  const userId = findOrCreateUser(db, { email });
  db.prepare(
    "UPDATE user_profiles SET university_id='ru', program_id=?, entry_year=?, entry_term='1', onboarded=1 WHERE user_id=?",
  ).run(programId, entryYear, userId);
  return userId;
}

describe("pre-2565 BBA (entry year 2562-2564) credit split and legacy course mapping", () => {
  it("recognizes official 2564 bus-ib structure (33 GE, 42 CORE incl. ACC1101/ACC1102/BUS2101, 39 MAJOR_REQ incl. INB3108/INB3114, 12 MAJOR_ELEC)", () => {
    const userId = setupStudent("nan-64@example.test", "bus-ib", "64");
    const nanPassed = [
      "ENG1001", "ENG1002", "ENG2001", "ENG2002", "HPR1001", "INB3108", "INB3114", "INB4110",
      "ACC1101", "ACC1102", "BUS2101",
      "INT1004", "LIS1001", "MTH1003", "POL1101", "PSY1001", "RAM1000", "THA1003",
    ];
    setPassedList(db, userId, nanPassed);

    const payload = trailPayload(db, userId) as Extract<ReturnType<typeof trailPayload>, { available: true }>;
    expect(payload.available).toBe(true);
    const trail = payload.trail as Trail;
    expect(trail.credits.total).toBe(132);
    expect(trail.credits.done).toBe(51);
    expect(trail.creditAllocation.passed.excess).toBe(0);
    expect(trail.creditAllocation.byCategory.GE.passed).toBe(33);
    expect(trail.creditAllocation.byCategory.CORE.passed).toBe(9);
    expect(trail.creditAllocation.byCategory.MAJOR_REQ.passed).toBe(6);
    expect(trail.creditAllocation.byCategory.MAJOR_ELEC.passed).toBe(3);
    expect(payload.categories).toEqual([
      { category: "GE", required: 33, passed: 33 },
      { category: "CORE", required: 42, passed: 9 },
      { category: "MAJOR_REQ", required: 39, passed: 6 },
      { category: "MAJOR_ELEC", required: 12, passed: 3 },
      { category: "FREE", required: 6, passed: 0 },
    ]);
    // Grades / progress summary agrees with Trail on pre-2565 categories
    expect(passedCreditsByCategory(db, userId)).toEqual({
      GE: 33,
      CORE: 9,
      MAJOR_REQ: 6,
      MAJOR_ELEC: 3,
    });
    // Superseded 2565+ codes are not recommended for 2564 cohort
    const plannedCodes = new Set(trail.terms.flatMap((t) => t.items.map((i) => i.code)));
    expect(plannedCodes.has("ACC1103")).toBe(false);
    expect(plannedCodes.has("ACC1104")).toBe(false);
    expect(plannedCodes.has("DBC2101")).toBe(false);
    expect(plannedCodes.has("INB3116")).toBe(false);
    expect(plannedCodes.has("RAM1101")).toBe(false);
  });

  it("keeps non-GE free electives (e.g. HIS1001, SOC1003) in FREE instead of blocking ENG2001 in GE for 2564 bus-ib", () => {
    const userId = setupStudent("nan-free-64@example.test", "bus-ib", "64");
    setPassedList(db, userId, [
      "INT1004", "MTH1003", "LIS1001", "HPR1001", "PSY1001", "POL1101", "RAM1000",
      "ENG1001", "ENG1002", "THA1003",
      "HIS1001", "SOC1003",
    ]);
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', ?)").run(userId, "ENG2001");
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', ?)").run(userId, "BUS2101");

    const payload = trailPayload(db, userId) as Extract<ReturnType<typeof trailPayload>, { available: true }>;
    expect(payload.available).toBe(true);
    const trail = payload.trail as Trail;
    expect(trail.creditAllocation.passed.excess).toBe(0);
    expect(trail.creditAllocation.current.excess).toBe(0);
    expect(payload.categories).toEqual([
      { category: "GE", required: 33, passed: 27 },
      { category: "CORE", required: 42, passed: 0 },
      { category: "MAJOR_REQ", required: 39, passed: 0 },
      { category: "MAJOR_ELEC", required: 12, passed: 0 },
      { category: "FREE", required: 6, passed: 6 },
    ]);
    expect(passedCreditsByCategory(db, userId)).toEqual({ GE: 27, FREE: 6 });

    const termNow = thisTermCourses(db, userId);
    expect(termNow.courses.find((c) => c.code === "ENG2001")?.category).toBe("GE");
    expect(termNow.courses.find((c) => c.code === "BUS2101")?.category).toBe("CORE");

    const hist = courseHistory(db, userId);
    const histMap = new Map(hist.courses.map((c) => [c.code, c]));
    expect(histMap.get("ENG2001")?.inProgramme).toBe(true);
    expect(histMap.get("ENG2002")?.inProgramme).toBe(true);
    expect(histMap.get("RAM1101")?.inProgramme).toBe(false);
    expect(histMap.get("HIS1001")?.inProgramme).toBe(false);
  });

  it("spills fallback pre-2565 RU GE credits beyond 33 into FREE for other legacy BBA majors", () => {
    const userId = setupStudent("mkt-64@example.test", "bus-mkt", "64");
    setPassedList(db, userId, [
      "INT1004", "MTH1003", "LIS1001", "HPR1001", "PSY1001", "POL1101", "RAM1000",
      "ENG1001", "ENG1002", "ENG2001", "ENG2002", "THA1003",
      "HIS1001", "SOC1003",
    ]);
    const payload = trailPayload(db, userId) as Extract<ReturnType<typeof trailPayload>, { available: true }>;
    expect(payload.available).toBe(true);
    const trail = payload.trail as Trail;
    expect(trail.creditAllocation.passed.excess).toBe(0);
    expect(payload.categories.find((c) => c.category === "GE")?.passed).toBe(33);
    expect(payload.categories.find((c) => c.category === "FREE")?.passed).toBe(6);
    expect(passedCreditsByCategory(db, userId)).toEqual({ GE: 33, FREE: 6 });
  });

  it("keeps 2565+ BBA cohorts at 30 GE + 15 MAJOR_ELEC", () => {
    const userId = setupStudent("fresh-69@example.test", "bus-ib", "69");
    const payload = trailPayload(db, userId) as Extract<ReturnType<typeof trailPayload>, { available: true }>;
    expect(payload.available).toBe(true);
    expect(payload.categories).toEqual([
      { category: "GE", required: 30, passed: 0 },
      { category: "CORE", required: 42, passed: 0 },
      { category: "MAJOR_REQ", required: 39, passed: 0 },
      { category: "MAJOR_ELEC", required: 15, passed: 0 },
      { category: "FREE", required: 6, passed: 0 },
    ]);
  });

  it("completes planning cleanly at 132 credits for an empty 2564 bus-ib profile", () => {
    const userId = setupStudent("empty-64@example.test", "bus-ib", "2564");
    const payload = trailPayload(db, userId) as Extract<ReturnType<typeof trailPayload>, { available: true }>;
    expect(payload.available).toBe(true);
    expect(payload.trail.credits.total).toBe(132);
    expect(payload.trail.unplaced).toEqual([]);
  });
});
