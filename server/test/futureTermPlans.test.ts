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

let db: DB, server: Server, base: string, lawStudent: string, otherStudent: string, activeUser: string;

beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  lawStudent = findOrCreateUser(db, { email: "future-plan-law@example.test" });
  otherStudent = findOrCreateUser(db, { email: "future-plan-other@example.test" });
  activeUser = lawStudent;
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

  it("reserves elective pool quotas for later pinned courses so earlier terms do not schedule redundant electives", async () => {
    const before = await getJson("/trail");
    expect(before.status).toBe(200);
    const totalBefore = before.body.trail.terms.reduce((sum: number, t: any) => sum + t.credits, 0);

    // Find 2 courses from a non-required (elective/choice) pool in 2/70.
    const opts = (await getJson("/trail/term-plan?term=2/70")).body.options as Array<{ code: string; category: string; required: boolean; credits: number }>;
    const electives = opts.filter((o) => !o.required && o.category === "MAJOR_ELEC" && o.credits > 0).slice(0, 2);
    expect(electives.length).toBe(2);

    const saved = await putJson("/trail/term-plan", { term: "2/70", codes: electives.map((e) => e.code) });
    expect(saved.status).toBe(200);
    const term270 = saved.body.trail.terms.find((t: any) => t.term === "2/70");
    expect(term270.manual).toBe(true);
    expect(term270.items.map((i: any) => i.code)).toEqual(electives.map((e) => e.code));

    // Total planned MAJOR_ELEC credits across the entire trail must NOT over-fill by adding duplicate electives in S/69 or 1/70.
    const majorElecRequired = saved.body.curriculum.groups
      .filter((g: any) => g.category === "MAJOR_ELEC")
      .reduce((n: number, g: any) => n + Math.max(0, g.required - g.earned), 0);
    const majorElecPlanned = saved.body.trail.terms
      .flatMap((t: any) => t.items)
      .filter((i: any) => i.category === "MAJOR_ELEC")
      .reduce((n: number, i: any) => n + i.credits, 0);
    expect(majorElecPlanned).toBeLessThanOrEqual(majorElecRequired + 3);
    // And total planned credits stay close to the optimal baseline (no extra unnecessary courses added).
    const totalAfter = saved.body.trail.terms.reduce((sum: number, t: any) => sum + t.credits, 0);
    expect(totalAfter).toBeLessThanOrEqual(totalBefore + 3);

    // Clean up for isolation
    await putJson("/trail/term-plan", { term: "2/70", codes: null });
  });

  it("promotes prerequisites of a course pinned in a later term into an earlier auto-planned term", async () => {
    // Use buildCurriculumTrail directly with a synthetic elective course that has a prerequisite.
    const { buildCurriculumTrail } = await import("../src/curriculum/engine.js");
    const courses = [
      { code: "PRE1001", name_th: "วิชาพื้นฐาน", name_en: "Intro", credits: 3 },
      { code: "ADV2001", name_th: "วิชาขั้นสูง", name_en: "Advanced", credits: 3 },
      { code: "REQ1001", name_th: "วิชาบังคับ 1", name_en: "Req 1", credits: 3 },
      { code: "REQ1002", name_th: "วิชาบังคับ 2", name_en: "Req 2", credits: 3 },
      { code: "REQ1003", name_th: "วิชาบังคับ 3", name_en: "Req 3", credits: 3 },
      { code: "ALT2002", name_th: "วิชาเลือกอื่น", name_en: "Alt Elec", credits: 3 },
    ];
    const programme = {
      id: "test-opt",
      facultyId: "fac-test",
      facultyName_th: "คณะทดสอบ",
      facultyName_en: "Test Faculty",
      degree: "B.A.",
      name_th: "ทดสอบ",
      name_en: "Test",
      campus: "central" as const,
      totalCredits: 12,
      cohort: { entryFrom: 69 },
      sources: [],
      tracks: [
        {
          id: "main",
          name_th: "หลัก",
          name_en: "Main",
          requirements: [
            { id: "req", kind: "required" as const, category: "CORE" as const, name_th: "บังคับ", name_en: "Core", credits: 9, codes: ["REQ1001", "REQ1002", "REQ1003"] },
            { id: "elec", kind: "pool" as const, category: "MAJOR_ELEC" as const, name_th: "เลือก", name_en: "Elec", credits: 3, codes: ["ADV2001", "ALT2002", "PRE1001"] },
          ],
          rules: [
            { code: "ADV2001", prerequisite: { course: "PRE1001" } },
          ],
          plan: [],
          notes: [],
        },
      ],
    };
    const trail = buildCurriculumTrail({
      programme,
      track: programme.tracks[0],
      courses,
      minors: [],
      selections: {},
      approvals: [],
      preferences: [],
      passed: [],
      current: [],
      registered: [],
      currentTerm: "2/69",
      firstTerm: "1/70",
      targetTerm: "2/70",
      summers: false,
      maxPerTerm: 12,
      termPlans: { "2/70": ["ADV2001"] },
      history: {
        PRE1001: ["1/68", "2/68"],
        ADV2001: ["1/68", "2/68"],
        REQ1001: ["1/68", "2/68"],
        REQ1002: ["1/68", "2/68"],
        REQ1003: ["1/68", "2/68"],
        ALT2002: ["1/68", "2/68"],
      },
    });
    const t170 = trail.terms.find((t) => t.term === "1/70")!;
    const t270 = trail.terms.find((t) => t.term === "2/70")!;
    // 1/70 automatically schedules PRE1001 (prerequisite of pinned ADV2001) + all 3 required courses,
    // and does NOT schedule redundant ALT2002 because ADV2001 already fills the 3-credit MAJOR_ELEC pool!
    const codes170 = t170.items.map((i) => i.code);
    expect(codes170).toContain("PRE1001");
    expect(codes170).not.toContain("ALT2002");
    expect(codes170).not.toContain("ADV2001");
    // 2/70 has ADV2001 with zero prerequisite warnings because PRE1001 was auto-scheduled in 1/70!
    expect(t270.manual).toBe(true);
    expect(t270.items.map((i) => i.code)).toEqual(["ADV2001"]);
    expect(t270.items[0].warnings ?? []).toEqual([]);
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

  it("includes university-wide FREE electives (PSY1001, CDM1101) for 65+ legacy BBA and cohort-restricted MCS1150 for 62-64, pinning them cleanly in S/70", async () => {
    const ibStudent = findOrCreateUser(db, { email: "future-plan-bus-ib@example.test" });
    db.prepare(
      "UPDATE user_profiles SET university_id='ru', program_id='bus-ib', entry_year='68', entry_term='2', trail_summers=1, trail_max=18, onboarded=1 WHERE user_id=?",
    ).run(ibStudent);
    const ib64Student = findOrCreateUser(db, { email: "future-plan-bus-ib-64@example.test" });
    db.prepare(
      "UPDATE user_profiles SET university_id='ru', program_id='bus-ib', entry_year='64', entry_term='2', trail_summers=1, trail_max=18, onboarded=1 WHERE user_id=?",
    ).run(ib64Student);
    const prevUser = activeUser;
    activeUser = ibStudent;
    try {
      const picker = await getJson("/trail/term-plan?term=S/70");
      expect(picker.status).toBe(200);
      const psy = picker.body.options.find((o: any) => o.code === "PSY1001");
      const cdm = picker.body.options.find((o: any) => o.code === "CDM1101");
      const eco = picker.body.options.find((o: any) => o.code === "ECO1003");
      const hed = picker.body.options.find((o: any) => o.code === "HED1101");
      const ram1314 = picker.body.options.find((o: any) => o.code === "RAM1314");
      expect(psy).toMatchObject({ code: "PSY1001", category: "FREE", required: false, credits: 3 });
      expect(cdm).toMatchObject({ code: "CDM1101", category: "FREE", required: false, credits: 3 });
      expect(eco).toMatchObject({ code: "ECO1003", name_th: "เศรษฐศาสตร์ทั่วไป", category: "FREE", required: false, credits: 3 });
      expect(hed).toMatchObject({ code: "HED1101", name_th: "การสร้างเสริมสุขภาพเพื่อชีวิต", category: "FREE", required: false, credits: 2 });
      expect(ram1314).toMatchObject({ code: "RAM1314", category: "FREE", required: false, credits: 3 });
      expect(psy.offered).toBeGreaterThan(0);
      expect(cdm.offered).toBeGreaterThan(0);
      // Catalogue-only historical/external and 62-64 cohort courses stay hidden from 65+ open FREE electives.
      expect(picker.body.options.some((o: any) => o.code === "EDU4501")).toBe(false);
      expect(picker.body.options.some((o: any) => o.code === "MCS1150")).toBe(false);
      expect(picker.body.options.some((o: any) => o.code === "PHI1000")).toBe(false);
      expect(picker.body.options.some((o: any) => o.code === "PHI1003")).toBe(false);

      // Pin PSY1001 + CDM1101 + 2-credit LAW1101 into S/70 and verify exact credits & FREE slot reservation.
      const saved = await putJson("/trail/term-plan", { term: "S/70", codes: ["PSY1001", "CDM1101", "LAW1101"] });
      expect(saved.status).toBe(200);
      const s70 = saved.body.trail.terms.find((t: any) => t.term === "S/70");
      expect(s70).toBeTruthy();
      expect(s70.manual).toBe(true);
      expect(s70.credits).toBe(8);
      expect(s70.items.map((i: any) => ({ code: i.code, credits: i.credits, category: i.category }))).toEqual([
        { code: "PSY1001", credits: 3, category: "FREE" },
        { code: "CDM1101", credits: 3, category: "FREE" },
        { code: "LAW1101", credits: 2, category: "FREE" },
      ]);
      // Earlier auto-planned terms must not generate unallocated FREE placeholders since S/70 already fills FREE.
      const earlierFree = saved.body.trail.terms
        .filter((t: any) => t.term !== "S/70")
        .flatMap((t: any) => t.items.filter((i: any) => i.category === "FREE"));
      expect(earlierFree).toEqual([]);
      expect(saved.body.trail.creditAllocation.excess).toEqual([]);
      expect(saved.body.names.some((n: any) => n.code === "PSY1001")).toBe(true);
      expect(saved.body.names.some((n: any) => n.code === "CDM1101")).toBe(true);

      // 62-64 bus-ib student: MCS1150, PHI1000, and PHI1003 (with verified Thai titles) are available under FREE (and PSY1001 under GE).
      activeUser = ib64Student;
      const picker64 = await getJson("/trail/term-plan?term=S/70");
      expect(picker64.status).toBe(200);
      const mcs64 = picker64.body.options.find((o: any) => o.code === "MCS1150");
      const phi1000 = picker64.body.options.find((o: any) => o.code === "PHI1000");
      const phi1003 = picker64.body.options.find((o: any) => o.code === "PHI1003");
      expect(mcs64).toMatchObject({ code: "MCS1150", category: "FREE", required: false, credits: 3 });
      expect(phi1000).toMatchObject({ code: "PHI1000", name_th: "หลักการดำรงชีวิตในสังคม", category: "FREE", required: false, credits: 3 });
      expect(phi1003).toMatchObject({ code: "PHI1003", name_th: "ปรัชญาเบื้องต้น", category: "FREE", required: false, credits: 3 });
      expect(mcs64.offered).toBeGreaterThan(0);
      expect(phi1000.offered).toBeGreaterThan(0);
      expect(phi1003.offered).toBeGreaterThan(0);
      expect(picker64.body.options.find((o: any) => o.code === "PSY1001")).toMatchObject({ code: "PSY1001", category: "GE" });

      const saved64 = await putJson("/trail/term-plan", { term: "S/70", codes: ["PHI1000", "PHI1003"] });
      expect(saved64.status).toBe(200);
      const s70_64 = saved64.body.trail.terms.find((t: any) => t.term === "S/70");
      expect(s70_64.items).toEqual([
        expect.objectContaining({ code: "PHI1000", category: "FREE", credits: 3 }),
        expect.objectContaining({ code: "PHI1003", category: "FREE", credits: 3 }),
      ]);

      // Curriculum programme (Law 69): open electives ECO1003 & RAM1314 appear in FREE while 2-cr HED1101 respects Law's 3-cr FREE filter.
      activeUser = lawStudent;
      const lawPicker = await getJson("/trail/term-plan?term=1/70");
      expect(lawPicker.status).toBe(200);
      expect(lawPicker.body.options.find((o: any) => o.code === "ECO1003")).toMatchObject({ code: "ECO1003", category: "FREE", credits: 3 });
      expect(lawPicker.body.options.find((o: any) => o.code === "RAM1314")).toMatchObject({ code: "RAM1314", category: "FREE", credits: 3 });
      expect(lawPicker.body.options.some((o: any) => o.code === "HED1101")).toBe(false);
      expect(lawPicker.body.options.some((o: any) => o.code === "PHI1000")).toBe(false);
    } finally {
      activeUser = prevUser;
    }
  });
});
