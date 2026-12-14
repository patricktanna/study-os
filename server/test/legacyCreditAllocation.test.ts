import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { allocateTrailCredits, buildTrail, type TrailInput } from "../src/trail.js";
import { createTrailRouter, loadTrailInput, trailPayload } from "../src/trailRoutes.js";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { passedCreditsByCategory, resultRecords, setPassedList } from "../src/results.js";

const fixture = (over: Partial<TrailInput> = {}): TrailInput => ({
  required: { GE: 3, CORE: 3, MAJOR_REQ: 0, MAJOR_ELEC: 3, FREE: 3 },
  courses: [
    { code: "GEN1001", credits: 3, category: "GE", group: "language", planYear: 1, planSem: 1 },
    { code: "GEN1002", credits: 3, category: "GE", group: "language", planYear: 1, planSem: 1 },
    { code: "COR1001", credits: 3, category: "CORE", group: null, planYear: 1, planSem: 1 },
    { code: "ELE3001", credits: 3, category: "MAJOR_ELEC", group: null, planYear: null, planSem: null },
    { code: "ELE3002", credits: 3, category: "MAJOR_ELEC", group: null, planYear: null, planSem: null },
  ],
  slots: [], groups: { language: 1 }, history: {}, historyTerms: [],
  passed: [], current: [], otherCredits: 0, otherCourses: [], currentTerm: "2/69", targetTerm: "2/71", summers: false,
  ...over,
});

describe("legacy credits are allocated independently of registered workload", () => {
  it("prioritizes passed work, deduplicates exact codes, spills extra choice to FREE when open, and reports excess when FREE is full", () => {
    const input = fixture({ passed: ["GEN1002", "GEN1002"], current: ["GEN1001", "GEN1002", "COR1001", "COR1001"] });
    const allocation = allocateTrailCredits(input);
    expect(allocation.passed).toEqual({ registered: 3, applied: 3, excess: 0 });
    expect(allocation.current).toEqual({ registered: 6, applied: 6, excess: 0 });
    expect(allocation.byCategory.GE).toEqual({ passed: 3, current: 0 });
    expect(allocation.byCategory.FREE).toEqual({ passed: 0, current: 3 });
    expect(allocation.allocatedCodes.FREE.current).toEqual(["GEN1001"]);
    expect(allocation.excess).toEqual([]);
    expect(buildTrail(input).credits).toEqual({ total: 12, done: 3, thisTerm: 6, left: 3 });
    expect(buildTrail(input).terms.flatMap(t => t.items).some(i => i.category === "FREE")).toBe(false);

    const fullFree = fixture({
      passed: ["GEN1002", "OUT1001"],
      current: ["GEN1001", "COR1001"],
      otherCourses: [{ code: "OUT1001", credits: 3 }],
    });
    const fullAlloc = allocateTrailCredits(fullFree);
    expect(fullAlloc.current).toEqual({ registered: 6, applied: 3, excess: 3 });
    expect(fullAlloc.excess).toEqual([{ code: "GEN1001", credits: 3, phase: "current", category: "GE", group: "language", reason: "GROUP_QUOTA" }]);
  });

  it("allocates dedicated FREE courses before spilling non-excluded elective overflow and caps partial FREE credits", () => {
    const input = fixture({ passed: ["ELE3001", "ELE3002", "OUT1001"], current: ["OUT1002"], otherCourses: [{ code: "OUT1001", credits: 2 }, { code: "OUT1002", credits: 4 }] });
    const t = buildTrail(input);
    expect(t.creditAllocation.passed).toEqual({ registered: 8, applied: 6, excess: 2 });
    expect(t.creditAllocation.current).toEqual({ registered: 4, applied: 0, excess: 4 });
    expect(t.creditAllocation.byCategory.FREE).toEqual({ passed: 3, current: 0 });
    expect(t.creditAllocation.excess).toEqual([
      { code: "ELE3002", credits: 2, phase: "passed", category: "MAJOR_ELEC", group: null, reason: "CATEGORY_QUOTA" },
      { code: "OUT1002", credits: 4, phase: "current", category: "FREE", group: null, reason: "CATEGORY_QUOTA" },
    ]);
    expect(t.credits).toEqual({ total: 12, done: 6, thisTerm: 0, left: 6 });

    const blockedOverflow = fixture({
      passed: ["ELE3001", "ELE3002", "OUT1001"],
      current: ["OUT1002"],
      otherCourses: [{ code: "OUT1001", credits: 2 }, { code: "OUT1002", credits: 4 }],
      freeExclude: ["ELE3002"],
    });
    const blocked = buildTrail(blockedOverflow);
    expect(blocked.creditAllocation.passed).toEqual({ registered: 8, applied: 5, excess: 3 });
    expect(blocked.creditAllocation.current).toEqual({ registered: 4, applied: 1, excess: 3 });
    expect(blocked.creditAllocation.excess).toEqual([
      { code: "ELE3002", credits: 3, phase: "passed", category: "MAJOR_ELEC", group: null, reason: "CATEGORY_QUOTA" },
      { code: "OUT1002", credits: 3, phase: "current", category: "FREE", group: null, reason: "CATEGORY_QUOTA" },
    ]);
  });

  it("retains the exact remaining FREE credit after a two-credit historical pass", () => {
    const t = buildTrail(fixture({ passed: ["OUT1001"], otherCourses: [{ code: "OUT1001", credits: 2 }] }));
    expect(t.credits).toEqual({ total: 12, done: 2, thisTerm: 0, left: 10 });
    expect(t.terms.flatMap(t => t.items).filter(i => i.category === "FREE").map(i => i.credits)).toEqual([1]);
  });

  it("uses actual current credit for capacity even when a registered choice is excess", () => {
    const input = fixture({ required: { GE: 3, CORE: 3, MAJOR_REQ: 0, MAJOR_ELEC: 3, FREE: 0 }, current: ["GEN1001", "GEN1002"], firstTerm: "2/69", maxPerTerm: 9, paceToTarget: false });
    const t = buildTrail(input);
    expect(t.creditAllocation.current.registered).toBe(6);
    expect(t.credits.thisTerm).toBe(3);
    expect(t.terms[0].term).toBe("2/69");
    expect(t.terms[0].credits).toBe(3);
    expect(t.terms[0].credits + t.creditAllocation.current.registered).toBe(9);
  });

  it("fills FREE quota alphabetically and schedules remaining FREE slots when extra passed courses are unticked", () => {
    const t = buildTrail(fixture({
      required: { GE: 0, CORE: 0, MAJOR_REQ: 0, MAJOR_ELEC: 0, FREE: 6 },
      courses: [],
      passed: ["BIO1001", "ACC3205", "ACC1102", "ACC1101"],
      otherCourses: [
        { code: "ACC1101", credits: 3 },
        { code: "ACC1102", credits: 3 },
        { code: "ACC3205", credits: 3 },
        { code: "BIO1001", credits: 3 },
      ],
    }));
    expect(t.creditAllocation.passed).toEqual({ registered: 12, applied: 6, excess: 6 });
    expect(t.creditAllocation.excess.map(row => row.code)).toEqual(["ACC3205", "BIO1001"]);
    expect(t.terms.flatMap(term => term.items).filter(item => item.category === "FREE")).toEqual([]);

    const withOneFree = buildTrail(fixture({
      required: { GE: 0, CORE: 0, MAJOR_REQ: 0, MAJOR_ELEC: 0, FREE: 6 },
      courses: [],
      passed: ["BIO1001"],
      otherCourses: [{ code: "BIO1001", credits: 3 }],
    }));
    expect(withOneFree.creditAllocation.passed).toEqual({ registered: 3, applied: 3, excess: 0 });
    expect(withOneFree.terms.flatMap(term => term.items).filter(item => item.category === "FREE").map(item => item.credits)).toEqual([3]);
  });
});

describe("advanced work is suggested only after final-year standing", () => {
  const advanced = (over: Partial<TrailInput> = {}) => {
    const input = fixture({ entryYear: 69, firstTerm: "2/69", maxPerTerm: 22, paceToTarget: false, ...over });
    return { ...input, courses: input.courses.map(c => c.code === "COR1001" ? { ...c, planYear: 4, name_en: "Business Seminar" } : c) };
  };
  it("does not unlock final-year work with credits scheduled in the same term", () => {
    const t = buildTrail(advanced());
    expect(t.terms[0].credits).toBe(9);
    expect(t.terms[0].items.some(i => i.code === "COR1001")).toBe(false);
    expect(t.terms[1].items.map(i => i.code)).toContain("COR1001");
  });
  it("allows enough actual passed credit but not elapsed calendar years alone", () => {
    const passed = ["GEN1001", "ELE3001", "OUT1001"];
    const fast = buildTrail(advanced({ passed, otherCourses: [{ code: "OUT1001", credits: 3 }] }));
    expect(fast.terms[0].term).toBe("2/69");
    expect(fast.terms[0].items.map(i => i.code)).toContain("COR1001");
    const fourth = buildTrail(advanced({ entryYear: 66 }));
    expect(fourth.terms[0].items.map(i => i.code)).not.toContain("COR1001");
  });
  it("waits for current courses to finish before using their credit to unlock a future capstone", () => {
    const t = buildTrail(advanced({ current: ["GEN1001", "ELE3001", "OUT1001"], otherCourses: [{ code: "OUT1001", credits: 3 }] }));
    expect(t.credits.done).toBe(0);
    expect(t.terms.find(term => term.items.some(i => i.code === "COR1001"))?.term).toBe("1/70");
  });
  it("preserves an advanced course the student actually registered for", () => {
    const input = advanced({ current: ["COR1001"] });
    const t = buildTrail(input);
    expect(input.current).toEqual(["COR1001"]);
    expect(t.credits.thisTerm).toBe(3);
    expect(t.terms.flatMap(term => term.items).some(i => i.code === "COR1001")).toBe(false);
  });
});

const programmes = ["bus-mkt", "bus-mgt", "bus-fin", "bus-ib", "bus-adpr", "bus-sbm", "bus-tour", "bus-acc", "bus-accfin", "bus-hrm"];
const current = ["ACC1103", "ECO1121", "RAM1101", "RAM1102", "RAM1111", "RAM1131", "RAM1141"];
let db: DB, server: Server, base: string;
beforeAll(async () => {
  db = openDb(":memory:"); seedDatabase(db, { reset: false });
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { req.user = { id: String(req.headers["x-student"]) } as Express.User; next(); });
  app.use("/api", createTrailRouter(db));
  server = app.listen(0, "127.0.0.1"); await new Promise(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => { server?.close(); db?.close(); });

describe("the reported seven-course registration across all ten BBA programmes", () => {
  it.each(programmes)("%s never reports negative passes and historical MKT2101 adds exactly three", async programme => {
    const user = findOrCreateUser(db, { email: `credit-allocation-${programme}@example.test` });
    db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,entry_year='69',entry_term='2',onboarded=1 WHERE user_id=?").run(programme, user);
    for (const code of current) db.prepare("INSERT INTO plan_items(user_id,term_id,course_code) VALUES (?,'2/69',?)").run(user, code);
    const plans = db.prepare("SELECT * FROM plan_items WHERE user_id=? ORDER BY course_code").all(user);
    const before = trailPayload(db, user);
    expect(before.available).toBe(true); if (!before.available || !("creditAllocation" in before.trail)) return;
    const isAccounting = programme === "bus-acc" || programme === "bus-accfin";
    const isTour = programme === "bus-tour";
    const expectedApplied = isAccounting || isTour ? 18 : 21;
    expect(before.trail.credits).toMatchObject({ done: 0, thisTerm: expectedApplied, left: before.trail.credits.total - expectedApplied });
    expect(before.trail.creditAllocation.current).toEqual({ registered: 21, applied: expectedApplied, excess: 21 - expectedApplied });
    expect(before.trail.creditAllocation.byCategory.FREE.current).toBe(isTour ? 6 : 3);
    if (isAccounting) {
      expect(before.trail.creditAllocation.excess).toContainEqual({ code: "ACC1103", credits: 3, phase: "current", category: "FREE", group: null, reason: "FREE_EXCLUDED" });
      expect(before.names).toContainEqual(expect.objectContaining({ code: "ACC1103" }));
    } else if (isTour) {
      // bus-tour CORE has 30 cr without ACC1103 or ECO1121, so both fill FREE (6/6) and RAM1102 overflows
      expect(before.trail.creditAllocation.excess).toContainEqual({ code: "RAM1102", credits: 3, phase: "current", category: "GE", group: "GE_THAI", reason: "GROUP_QUOTA" });
      expect(before.names).toContainEqual(expect.objectContaining({ code: "RAM1102", name_th: "ภาษาไทยเพื่อการนำเสนอ" }));
    } else {
      expect(before.trail.creditAllocation.excess).toEqual([]);
    }
    const headers = { "content-type": "application/json", "x-student": user };
    const history = await fetch(base + "/trail/history", { headers }).then(r => r.json()) as { revision: string };
    const response = await fetch(base + "/trail/history", { method: "PUT", headers, body: JSON.stringify({ revision: history.revision, entries: [{ code: "MKT2101", term_id: "1/69" }] }) });
    expect(response.status).toBe(200);
    const records = resultRecords(db, user);
    const after = trailPayload(db, user);
    expect(after.available).toBe(true); if (!after.available || !("creditAllocation" in after.trail)) return;
    expect(after.trail.credits).toMatchObject({ done: 3, thisTerm: expectedApplied, left: before.trail.credits.left - 3 });
    expect(after.categories.reduce((sum, c) => sum + c.passed, 0)).toBe(3);
    expect(after.thisTerm.courses.filter(c => c.registered).reduce((sum, c) => sum + c.credits, 0)).toBe(21);
    expect(after.trail.credits.done + after.trail.credits.thisTerm + after.trail.credits.left).toBe(after.trail.credits.total);
    expect(after.trail.terms.flatMap(t => t.items).some(i => i.code === "MKT2101")).toBe(false);
    expect(after.trail.terms.every(t => t.credits <= t.max)).toBe(true);
    const input = loadTrailInput(db, user)!;
    expect(input.passed).toContain("MKT2101");
    const finalYearCourses = new Set(input.courses.filter(c => c.planYear === 4).map(c => c.code));
    let earnedBefore = after.trail.credits.done + after.trail.credits.thisTerm;
    for (const term of after.trail.terms) {
      if (term.items.some(i => i.code && finalYearCourses.has(i.code))) {
        expect(Number(term.term.split('/')[1]) >= 72 || earnedBefore >= Math.ceil(after.trail.credits.total * .75), `${programme} final-year course in ${term.term} with ${earnedBefore} credits`).toBe(true);
      }
      earnedBefore += term.credits;
    }
    expect(resultRecords(db, user)).toEqual(records);
    expect(db.prepare("SELECT * FROM plan_items WHERE user_id=? ORDER BY course_code").all(user)).toEqual(plans);
  });

  it("spills extra 2565+ GE subgroup courses (e.g. RAM1203 alongside RAM1201) into FREE across legacy BBA and enforces 05_69.pdf exclusions", () => {
    for (const programme of ["bus-mkt", "bus-fin", "bus-adpr", "bus-sbm", "bus-hrm"]) {
      const user = findOrCreateUser(db, { email: `ram1203-spill-${programme}@example.test` });
      db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,entry_year='69',entry_term='2',onboarded=1 WHERE user_id=?").run(programme, user);
      setPassedList(db, user, ["RAM1201", "RAM1203"]);

      const payload = trailPayload(db, user);
      expect(payload.available).toBe(true);
      if (!payload.available || !("creditAllocation" in payload.trail) || !("outline" in payload)) continue;
      expect(payload.trail.creditAllocation.passed).toEqual({ registered: 6, applied: 6, excess: 0 });
      expect(payload.trail.creditAllocation.byCategory.GE.passed).toBe(3);
      expect(payload.trail.creditAllocation.byCategory.FREE.passed).toBe(3);
      expect(payload.trail.creditAllocation.excess).toEqual([]);
      expect(payload.trail.terms.flatMap(t => t.items).filter(i => i.category === "FREE")).toHaveLength(1);
      expect(payload.outline.groups.find(g => g.category === "GE")?.codes).toEqual(["RAM1201"]);
      expect(payload.outline.groups.find(g => g.category === "FREE")).toMatchObject({ earned: 3, required: 6, codes: ["RAM1203"] });
      expect(passedCreditsByCategory(db, user)).toEqual({ GE: 3, FREE: 3 });

      // Once FREE (6/6) is filled by eligible outside electives, RAM1203 reports GROUP_QUOTA
      setPassedList(db, user, ["RAM1201", "RAM1203", "POL2101", "POL2200"]);
      const fullPayload = trailPayload(db, user);
      expect(fullPayload.available).toBe(true);
      if (!fullPayload.available || !("creditAllocation" in fullPayload.trail)) continue;
      expect(fullPayload.trail.creditAllocation.byCategory.FREE.passed).toBe(6);
      expect(fullPayload.trail.creditAllocation.excess).toEqual([
        { code: "RAM1203", credits: 3, phase: "passed", category: "GE", group: "GE_THINK", reason: "GROUP_QUOTA" },
      ]);
    }

    // Official 05_69.pdf exclusions never count toward FREE
    const mktUser = findOrCreateUser(db, { email: "free-exclude-mkt@example.test" });
    db.prepare("UPDATE user_profiles SET university_id='ru',program_id='bus-mkt',entry_year='69',entry_term='2',onboarded=1 WHERE user_id=?").run(mktUser);
    setPassedList(db, mktUser, ["MGT1001", "RAM1000"]);
    const excludedPayload = trailPayload(db, mktUser);
    expect(excludedPayload.available).toBe(true);
    if (!excludedPayload.available || !("creditAllocation" in excludedPayload.trail)) return;
    expect(excludedPayload.trail.creditAllocation.byCategory.FREE.passed).toBe(0);
    expect(excludedPayload.trail.creditAllocation.excess).toEqual([
      { code: "MGT1001", credits: 3, phase: "passed", category: "FREE", group: null, reason: "FREE_EXCLUDED" },
      { code: "RAM1000", credits: 3, phase: "passed", category: "FREE", group: null, reason: "FREE_EXCLUDED" },
    ]);

    // Pre-2565 (04_64.pdf p. 94) excludes MGT1001 / ACC1130 from FREE
    const pre64 = findOrCreateUser(db, { email: "free-exclude-mkt-64@example.test" });
    db.prepare("UPDATE user_profiles SET university_id='ru',program_id='bus-mkt',entry_year='64',entry_term='1',onboarded=1 WHERE user_id=?").run(pre64);
    setPassedList(db, pre64, ["MGT1001", "ACC1130"]);
    const pre64Payload = trailPayload(db, pre64);
    expect(pre64Payload.available).toBe(true);
    if (!pre64Payload.available || !("creditAllocation" in pre64Payload.trail)) return;
    expect(pre64Payload.trail.creditAllocation.byCategory.FREE.passed).toBe(0);
    expect(pre64Payload.trail.creditAllocation.excess).toEqual([
      { code: "ACC1130", credits: 3, phase: "passed", category: "FREE", group: null, reason: "FREE_EXCLUDED" },
      { code: "MGT1001", credits: 3, phase: "passed", category: "FREE", group: null, reason: "FREE_EXCLUDED" },
    ]);
  });
});
