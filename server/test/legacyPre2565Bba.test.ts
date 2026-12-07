import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { setPassedList } from "../src/results.js";
import { trailPayload } from "../src/trailRoutes.js";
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
  it("recognizes 33 GE + 12 MAJOR_ELEC for 2564 bus-ib and allocates all 39 credits with zero excess", () => {
    const userId = setupStudent("nan-64@example.test", "bus-ib", "64");
    const nanPassed = [
      "ENG1001", "ENG1002", "HIS1001", "HPR1001", "INB3108", "INB3114",
      "INT1004", "LIS1001", "MTH1003", "POL1101", "PSY1001", "RAM1000", "SOC1003", "THA1003",
    ];
    setPassedList(db, userId, nanPassed);

    const payload = trailPayload(db, userId) as Extract<ReturnType<typeof trailPayload>, { available: true }>;
    expect(payload.available).toBe(true);
    const trail = payload.trail as Trail;
    expect(trail.credits.total).toBe(132);
    expect(trail.credits.done).toBe(39);
    expect(trail.creditAllocation.passed.excess).toBe(0);
    expect(trail.creditAllocation.byCategory.GE.passed).toBe(33);
    expect(trail.creditAllocation.byCategory.MAJOR_ELEC.passed).toBe(6);
    expect(payload.categories).toEqual([
      { category: "GE", required: 33, passed: 33 },
      { category: "CORE", required: 42, passed: 0 },
      { category: "MAJOR_REQ", required: 39, passed: 0 },
      { category: "MAJOR_ELEC", required: 12, passed: 6 },
      { category: "FREE", required: 6, passed: 0 },
    ]);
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
