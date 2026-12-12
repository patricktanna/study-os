import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createApiRouter, setSetting } from "../src/api.js";
import { createTrailRouter } from "../src/trailRoutes.js";
import { createCreditTransfersRouter } from "../src/creditTransfers.js";
import { curriculumInput, curriculumState, curriculumView, validateRegistration } from "../src/curriculum/service.js";
import { buildCurriculumTrail } from "../src/curriculum/engine.js";
import { allocate, type Resolved } from "../src/curriculum/requirements.js";
import { createStagePolicy, stageContext } from "../src/curriculum/stagePolicy.js";
import { buildTrail } from "../src/trail.js";
import { courseHistory, saveCourseHistory } from "../src/courseHistory.js";
import { setPassedList } from "../src/results.js";

let db: DB, server: Server, base = "", serial = 0;

beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  setSetting(db, "current_term_id", "2/69");
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as unknown as { user: { id: string } }).user = { id: String(req.headers["x-student"]) };
    next();
  });
  app.use("/api", createApiRouter(db));
  app.use("/api", createTrailRouter(db));
  app.use("/api", createCreditTransfersRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server?.close();
  db?.close();
});

function createStudent(programId: string, entryYear: string, track = "standard") {
  const id = findOrCreateUser(db, { email: `equiv-${++serial}@test.invalid` });
  db.prepare(
    "UPDATE user_profiles SET university_id='ru', program_id=?, entry_year=?, entry_term='1', curriculum_track=?, trail_max=22, trail_target='2/74', trail_summers=1, onboarded=1 WHERE user_id=?",
  ).run(programId, entryYear, track, id);
  return id;
}

async function req(id: string, path: string, method = "GET", body?: unknown) {
  const res = await fetch(`${base}/${path}`, {
    method,
    headers: { "content-type": "application/json", "x-student": id },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, body: (await res.json()) as any };
}

describe("RU verified course code equivalencies", () => {
  it("restores LAW2016/LAW1004 Thai titles while keeping legacy codes catalogue_only = 1", () => {
    const rows = db.prepare(
      "SELECT code, name_th, catalogue_only FROM courses WHERE code IN ('ACC2134','LAW2016','LAW1004','BUS2101') ORDER BY code",
    ).all() as Array<{ code: string; name_th: string; catalogue_only: number }>;
    const byCode = new Map(rows.map((r) => [r.code, r]));
    expect(byCode.get("LAW2016")?.name_th).toBe("กฎหมายธุรกิจ");
    expect(byCode.get("LAW1004")?.name_th).toBe("ความรู้เบื้องต้นเกี่ยวกับกฎหมายทั่วไป");
    for (const code of ["ACC2134", "LAW2016", "LAW1004", "BUS2101"]) {
      expect(byCode.get(code)?.catalogue_only).toBe(1);
    }
  });

  it("satisfies ACC2134/LAW2116/BUS2101 in reg-mgt 2562-2564 via equivalents without double-counting into FREE", () => {
    const id = createStudent("reg-mgt", "64");
    setPassedList(db, id, ["ACC1104", "LAW2016", "DBC2101"]);

    const view = curriculumView(db, id)!;
    const core = view.groups.find((g) => g.category === "CORE")!;
    const majorReq = view.groups.find((g) => g.category === "MAJOR_REQ")!;
    const free = view.groups.find((g) => g.category === "FREE")!;

    expect(core.codes).toEqual(expect.arrayContaining(["LAW2016", "DBC2101"]));
    expect(core.missingCodes).not.toContain("LAW2116");
    expect(core.missingCodes).not.toContain("BUS2101");
    expect(core.satisfiedBy).toMatchObject({ LAW2116: "LAW2016", BUS2101: "DBC2101" });

    expect(majorReq.codes).toContain("ACC1104");
    expect(majorReq.missingCodes).not.toContain("ACC2134");
    expect(majorReq.satisfiedBy).toMatchObject({ ACC2134: "ACC1104" });

    expect(free.codes).not.toContain("ACC1104");
    expect(free.earned).toBe(0);

    const trail = buildCurriculumTrail(curriculumInput(db, id)!);
    const plannedCodes = trail.terms.flatMap((t) => t.items.map((i) => i.code).filter(Boolean));
    expect(plannedCodes).not.toContain("ACC2134");
    expect(plannedCodes).not.toContain("LAW2116");
    expect(plannedCodes).not.toContain("BUS2101");

    // Passing BOTH sides of equivalent pairs must never count twice or spill duplicates into FREE
    setPassedList(db, id, ["ACC1104", "ACC2134", "LAW2016", "LAW2116", "DBC2101", "BUS2101"]);
    const dupView = curriculumView(db, id)!;
    const dupCore = dupView.groups.find((g) => g.category === "CORE")!;
    const dupMajor = dupView.groups.find((g) => g.category === "MAJOR_REQ")!;
    const dupFree = dupView.groups.find((g) => g.category === "FREE")!;
    expect(dupCore.codes.filter((c) => c === "LAW2116" || c === "LAW2016")).toHaveLength(1);
    expect(dupCore.codes.filter((c) => c === "BUS2101" || c === "DBC2101")).toHaveLength(1);
    expect(dupMajor.codes.filter((c) => c === "ACC2134" || c === "ACC1104")).toHaveLength(1);
    expect(dupFree.codes).not.toContain("ACC1104");
    expect(dupFree.earned).toBe(0);

    // Stage policy must not keep ACC2134/LAW2116/BUS2101 in earlier remaining when ACC1104/LAW2016/DBC2101 passed
    setPassedList(db, id, ["ACC1104", "LAW2016", "DBC2101"]);
    const st = curriculumState(db, id)!;
    const inp = curriculumInput(db, id)!;
    const allocated = allocate(st.resolved!, new Set(inp.passed), st.courses);
    const stage = stageContext(
      createStagePolicy({ entryYear: inp.entryYear, track: inp.track, selections: inp.selections, approvals: inp.approvals }, st.resolved!, st.courses),
      new Set(inp.passed),
      st.resolved!,
      st.courses,
      inp.currentTerm,
    );
    expect(stage?.remainingEarlier).not.toContain("ACC2134");
    expect(stage?.remainingEarlier).not.toContain("LAW2116");
    expect(stage?.remainingEarlier).not.toContain("BUS2101");
  });

  it("satisfies ACC1104/LAW2116/DBC2101/ACC1103 in reg-mgt 2565+ from legacy codes without suggesting legacy codes", () => {
    const id = createStudent("reg-mgt", "66");
    saveCourseHistory(db, id, {
      entries: [
        { code: "ACC2134", term_id: "1/66" },
        { code: "LAW2016", term_id: "1/66" },
        { code: "BUS2101", term_id: "1/66" },
        { code: "ACC1101", term_id: "1/66" },
      ],
      revision: courseHistory(db, id).revision,
    });

    const view = curriculumView(db, id)!;
    const core = view.groups.find((g) => g.category === "CORE")!;
    expect(core.codes).toEqual(expect.arrayContaining(["ACC2134", "LAW2016", "BUS2101", "ACC1101"]));
    expect(core.missingCodes).not.toContain("ACC1104");
    expect(core.missingCodes).not.toContain("LAW2116");
    expect(core.missingCodes).not.toContain("DBC2101");
    expect(core.missingCodes).not.toContain("ACC1103");
    expect(core.satisfiedBy).toMatchObject({
      ACC1104: "ACC2134",
      LAW2116: "LAW2016",
      DBC2101: "BUS2101",
      ACC1103: "ACC1101",
    });

    const trail = buildCurriculumTrail(curriculumInput(db, id)!);
    const plannedCodes = trail.terms.flatMap((t) => t.items.map((i) => i.code).filter(Boolean));
    expect(plannedCodes).not.toContain("ACC1104");
    expect(plannedCodes).not.toContain("LAW2116");
    expect(plannedCodes).not.toContain("DBC2101");
    expect(plannedCodes).not.toContain("ACC1103");
    expect(plannedCodes).not.toContain("ACC2134");
    expect(plannedCodes).not.toContain("LAW2016");
    expect(plannedCodes).not.toContain("BUS2101");
  });

  it("keeps ACC1101 -> ACC1103 strictly one-way (ACC1103 never satisfies ACC1101)", () => {
    const req: Resolved = {
      leaves: [
        {
          id: "acc1",
          name_th: "การบัญชีขั้นต้น 1",
          name_en: "Accounting Principles 1",
          category: "CORE",
          kind: "required",
          credits: 3,
          codes: ["ACC1101"],
        },
      ],
      choices: [],
      pending: [],
      rules: [],
    };
    const courses = new Map([
      ["ACC1101", { code: "ACC1101", name_th: "หลักการบัญชี 1", name_en: "Principles of Accounting 1", credits: 3 }],
      ["ACC1103", { code: "ACC1103", name_th: "การบัญชีการเงิน", name_en: "Financial Accounting", credits: 3 }],
    ]);
    const res = allocate(req, new Set(["ACC1103"]), courses);
    const group = res.groups.find((g) => g.id === "acc1")!;
    expect(group.missingCodes).toContain("ACC1101");
    expect(group.codes).not.toContain("ACC1103");
    expect(res.unallocated).toContain("ACC1103");

    const trail = buildTrail({
      required: { GE: 0, CORE: 3, MAJOR_REQ: 0, MAJOR_ELEC: 0, FREE: 0 },
      courses: [{ code: "ACC1101", credits: 3, category: "CORE", planYear: 1, planSem: 1, group: null }],
      slots: [],
      groups: {},
      history: { ACC1101: ["1/69", "2/69"] },
      historyTerms: ["1/69", "2/69"],
      passed: ["ACC1103"],
      current: [],
      otherCredits: 3,
      otherCourses: [{ code: "ACC1103", credits: 3 }],
      currentTerm: "2/69",
      firstTerm: "1/70",
      targetTerm: "2/74",
      summers: true,
    });
    expect(trail.creditAllocation.byCategory.CORE.passed).toBe(0);
    expect(trail.terms.flatMap((t) => t.items.map((i) => i.code))).toContain("ACC1101");
  });

  it("handles equivalencies and duplicate guards in legacy BBA trail planner (bus-mgt 2565+)", () => {
    const trail = buildTrail({
      required: { GE: 0, CORE: 12, MAJOR_REQ: 0, MAJOR_ELEC: 0, FREE: 6 },
      courses: [
        { code: "ACC1104", credits: 3, category: "CORE", planYear: 1, planSem: 1, group: null },
        { code: "LAW2116", credits: 3, category: "CORE", planYear: 1, planSem: 2, group: null },
        { code: "DBC2101", credits: 3, category: "CORE", planYear: 2, planSem: 1, group: null },
        { code: "ACC1103", credits: 3, category: "CORE", planYear: 1, planSem: 1, group: null },
      ],
      slots: [],
      groups: {},
      history: {
        ACC1104: ["1/69", "2/69"],
        LAW2116: ["1/69", "2/69"],
        DBC2101: ["1/69", "2/69"],
        ACC1103: ["1/69", "2/69"],
      },
      historyTerms: ["1/69", "2/69"],
      passed: ["ACC2134", "ACC1104", "LAW2016", "BUS2101", "ACC1101"],
      current: [],
      otherCredits: 6,
      otherCourses: [
        { code: "ACC2134", credits: 3 },
        { code: "LAW2016", credits: 3 },
        { code: "BUS2101", credits: 3 },
        { code: "ACC1101", credits: 3 },
      ],
      currentTerm: "2/69",
      firstTerm: "1/70",
      targetTerm: "2/74",
      summers: true,
    });

    expect(trail.creditAllocation.byCategory.CORE.passed).toBe(12);
    expect(trail.creditAllocation.byCategory.FREE.passed).toBe(0);
    const planned = trail.terms.flatMap((t) => t.items.map((i) => i.code).filter(Boolean));
    expect(planned).not.toContain("ACC1104");
    expect(planned).not.toContain("LAW2116");
    expect(planned).not.toContain("DBC2101");
    expect(planned).not.toContain("ACC1103");
  });

  it("surfaces equivalencies in HTTP term-courses, search, history, validation, and term-plan", async () => {
    const id64 = createStudent("reg-mgt", "64");

    // GET /api/term-courses resolves ACC1104 as MAJOR_REQ equivalent_to ACC2134 in reg-mgt 2562-2564
    const tc = await req(id64, "term-courses");
    expect(tc.status).toBe(200);
    const acc1104 = tc.body.options.find((o: any) => o.code === "ACC1104");
    expect(acc1104?.category).toBe("MAJOR_REQ");
    expect(acc1104?.equivalent_to).toBe("ACC2134");
    expect(acc1104?.degree_eligibility).toBeUndefined();

    // validateRegistration warns on duplicate equivalent selection and already-passed equivalent
    const dupWarn = validateRegistration(db, id64, ["ACC1104", "ACC2134"]);
    expect(dupWarn.some((w) => w.code === "ACC1104" && w.reasons.some((r) => r.includes("ACC2134")))).toBe(true);

    setPassedList(db, id64, ["ACC1104"]);
    const passedWarn = validateRegistration(db, id64, ["ACC2134"]);
    expect(passedWarn.some((w) => w.code === "ACC2134" && w.reasons.some((r) => r.includes("ACC1104")))).toBe(true);

    // GET /api/credit-transfers/search returns mutual equivalents & Thai query match
    const searchAcc = await req(id64, "credit-transfers/search?q=ACC2134");
    expect(searchAcc.status).toBe(200);
    expect(searchAcc.body.courses.map((c: any) => c.code)).toEqual(expect.arrayContaining(["ACC2134", "ACC1104"]));
    const acc2134Row = searchAcc.body.courses.find((c: any) => c.code === "ACC2134");
    expect(acc2134Row.equivalent_codes).toContain("ACC1104");

    const searchLaw = await req(id64, "credit-transfers/search?q=LAW2016");
    expect(searchLaw.status).toBe(200);
    expect(searchLaw.body.courses.map((c: any) => c.code)).toEqual(expect.arrayContaining(["LAW2016", "LAW2116"]));
    expect(searchLaw.body.courses.find((c: any) => c.code === "LAW2016")?.name_th).toBe("กฎหมายธุรกิจ");

    // GET /api/trail/history exposes equivalent_codes for PassedPicker search/badges
    const hist = await req(id64, "trail/history");
    expect(hist.status).toBe(200);
    const histLaw = hist.body.courses.find((c: any) => c.code === "LAW2116");
    expect(histLaw?.equivalent_codes).toContain("LAW2016");

    // GET /api/trail/term-plan excludes ACC2134 when ACC1104 is already passed, and PUT blocks it
    const planGet = await req(id64, "trail/term-plan?term=1/70");
    expect(planGet.status).toBe(200);
    expect(planGet.body.options.some((c: any) => c.code === "ACC2134")).toBe(false);

    const planPut = await req(id64, "trail/term-plan", "PUT", { term: "1/70", codes: ["ACC2134"] });
    expect(planPut.status).toBe(400);
  });
});
