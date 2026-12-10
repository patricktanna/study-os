import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createApiRouter } from "../src/api.js";
import { createCreditTransfersRouter, previewIisTransfer } from "../src/creditTransfers.js";
import {
  curriculumInput,
  curriculumState,
  curriculumSupport,
  curriculumView,
  programmeDefinition,
} from "../src/curriculum/service.js";
import { buildCurriculumTrail, checkEligibility } from "../src/curriculum/engine.js";
import { allocate, allowedCodes } from "../src/curriculum/requirements.js";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

let db: DB;
let seq = 0;

beforeAll(() => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
});

afterAll(() => {
  db?.close();
});

function createIisStudent(programId: string, entryYear = 2569) {
  const user = findOrCreateUser(db, { email: `iis-${programId}-${entryYear}-${++seq}@test` });
  db.prepare(
    `UPDATE user_profiles
     SET university_id = 'ru',
         faculty_id = 'fac-iis',
         program_id = ?,
         entry_year = ?,
         entry_term = '1',
         curriculum_track = 'standard',
         curriculum_selections = '{}',
         curriculum_approvals = '[]',
         curriculum_preferences = '[]',
         trail_target = '2/74',
         trail_max = 22,
         trail_summers = 0,
         onboarded = 1
     WHERE user_id = ?`,
  ).run(programId, String(entryYear), user);
  return user;
}

describe("Institute of International Studies (IIS-RU, fac-iis)", () => {
  it("registers fac-iis and all 3 IIS undergraduate programmes with verified cohort bounds", () => {
    const faculty = db.prepare("SELECT id, code, name_th, name_en FROM faculties WHERE id = 'fac-iis'").get() as Record<string, unknown> | undefined;
    expect(faculty).toEqual({
      id: "fac-iis",
      code: "IIS",
      name_th: "สถาบันการศึกษานานาชาติ (IIS-RU)",
      name_en: "Institute of International Studies (IIS-RU)",
    });

    const progs = db.prepare("SELECT id, total_credits, degree, campus FROM programs WHERE faculty_id = 'fac-iis' ORDER BY id").all() as Array<{
      id: string;
      total_credits: number;
      degree: string;
      campus: string;
    }>;
    expect(progs).toEqual([
      { id: "central-iis-ba-english", total_credits: 126, degree: "B.A.", campus: "central" },
      { id: "central-iis-ba-magic", total_credits: 123, degree: "B.A.", campus: "central" },
      { id: "central-iis-bba-badge", total_credits: 123, degree: "B.B.A.", campus: "central" },
    ]);

    expect(curriculumSupport(db, { university_id: "ru", program_id: "central-iis-ba-english", entry_year: "2565", entry_term: "1" })).toMatchObject({ status: "verified", entryFrom: 2565, entryTo: 2569 });
    expect(curriculumSupport(db, { university_id: "ru", program_id: "central-iis-bba-badge", entry_year: "2567", entry_term: "1" })).toMatchObject({ status: "verified", entryFrom: 2567, entryTo: 2569 });
    expect(curriculumSupport(db, { university_id: "ru", program_id: "central-iis-bba-badge", entry_year: "2566", entry_term: "1" })).toMatchObject({ status: "unsupported_cohort" });
    expect(curriculumSupport(db, { university_id: "ru", program_id: "central-iis-ba-magic", entry_year: "2566", entry_term: "1" })).toMatchObject({ status: "verified", entryFrom: 2566, entryTo: 2569 });
    expect(programmeDefinition(db, "central-iis-ba-english", 2569)?.totalCredits).toBe(126);
  });

  it("completes degree trails and allocations across all 3 IIS programmes and enforces ILE2403 -> ILE3403", () => {
    for (const [programId, totalCredits, requiredCodes] of [
      ["central-iis-ba-english", 126, ["RAM1101", "RAM1211", "RAM1303", "ILE2103", "ILE2403", "ILE3403", "ITE4404"]],
      ["central-iis-bba-badge", 123, ["RAM1101", "RAM1111", "IBA1001", "IBA2101", "IBA4604"]],
      ["central-iis-ba-magic", 123, ["RAM1101", "RAM1111", "MGC1001", "MGC4002", "MGC4706"]],
    ] as const) {
      const user = createIisStudent(programId, 2569);
      const view = curriculumView(db, user)!;
      expect(view.cohortSupported).toBe(true);

      const state = curriculumState(db, user)!;
      const input = curriculumInput(db, user)!;
      const trail = buildCurriculumTrail(input);
      expect(trail.unplaced).toEqual([]);
      expect(trail.finishTerm).not.toBeNull();
      expect(trail.credits.total).toBe(totalCredits);

      const firstTermCodes = trail.terms[0].items.flatMap((i) => (i.code ? [i.code] : []));
      expect(firstTermCodes.some((c) => c.startsWith("RAM") || c.startsWith("IBA") || c.startsWith("MGC") || c.startsWith("IEE") || c.startsWith("ILE"))).toBe(true);

      const codes = trail.terms.flatMap((t) => t.items.flatMap((i) => (i.code ? [i.code] : [])));
      expect(new Set(codes).size).toBe(codes.length);
      for (const req of requiredCodes) expect(codes).toContain(req);

      const allocated = allocate(state.resolved!, new Set(codes), state.courses);
      expect(allocated.complete).toBe(true);
      expect(allocated.credits).toBe(totalCredits);
    }

    // Verify B.A. English prerequisite ILE2403 -> ILE3403
    const engUser = createIisStudent("central-iis-ba-english", 2569);
    const engState = curriculumState(db, engUser)!;
    const base = {
      passed: new Set<string>(),
      registered: new Set<string>(),
      concurrent: new Set<string>(),
      approvals: new Set<string>(),
      courses: engState.courses,
      resolved: engState.resolved!,
      future: false,
    };
    expect(checkEligibility("ILE3403", engState.resolved!.rules, base, "2/69").eligible).toBe(false);
    expect(checkEligibility("ILE3403", engState.resolved!.rules, { ...base, passed: new Set(["ILE2403"]) }, "2/69").eligible).toBe(true);
    // Verify MGC4012 is 9 credits in MAGIC
    const magicUser = createIisStudent("central-iis-ba-magic", 2569);
    const magicState = curriculumState(db, magicUser)!;
    expect(magicState.courses.get("MGC4012")?.credits).toBe(9);
  });

  it("keeps IIS major courses out of other faculties' FREE pools and exposes them via facultyManaged /api/term-courses", () => {
    const lawUser = findOrCreateUser(db, { email: `law-iis-free-${++seq}@test` });
    db.prepare("UPDATE user_profiles SET university_id='ru', faculty_id='fac-law', program_id='law', entry_year='69', entry_term='1', curriculum_track='standard' WHERE user_id=?").run(lawUser);
    const lawState = curriculumState(db, lawUser)!;
    const lawFree = lawState.resolved!.leaves.find((l) => l.id === "free")!;
    const lawFreeCodes = new Set(allowedCodes(lawFree, lawState.courses));
    expect(lawFreeCodes.has("IBA1001")).toBe(false);
    expect(lawFreeCodes.has("MGC1001")).toBe(false);
    expect(lawFreeCodes.has("IEE2203")).toBe(false);

    const iisUser = createIisStudent("central-iis-bba-badge", 2569);
    const router = createApiRouter(db);
    const layer = (router as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean>; stack: Array<{ handle: (req: unknown, res: unknown) => void }> } }> }).stack
      .find((s) => s.route?.path === "/term-courses" && s.route.methods.get);
    expect(layer).toBeTruthy();
    let payload: unknown = null;
    layer!.route!.stack[0].handle(
      { user: { id: iisUser, email: "iis@test" }, query: {} },
      { status() { return this; }, json(body: unknown) { payload = body; return this; } },
    );
    const body = payload as { facultyManaged?: boolean; facultyId?: string | null; options: Array<{ code: string }> };
    expect(body.facultyManaged).toBe(true);
    expect(body.facultyId).toBe("fac-iis");
    expect(body.options.some((o) => o.code === "IBA1001")).toBe(true);
  });

  it("classifies Pre-degree courses accurately for IIS transferability via previewIisTransfer and /credit-transfers/iis-preview", () => {
    const preUser = findOrCreateUser(db, { email: `predegree-iis-${++seq}@test` });
    db.prepare("UPDATE user_profiles SET university_id='ru', faculty_id='fac-law', program_id='law', entry_year='69', entry_term='1', curriculum_track='standard' WHERE user_id=?").run(preUser);
    db.prepare("INSERT INTO passed_courses (user_id, course_code, term_id, grade) VALUES (?, 'RAM1101', '1/69', 'A')").run(preUser);
    db.prepare("INSERT INTO passed_courses (user_id, course_code, term_id, grade) VALUES (?, 'LAW1101', '1/69', 'B')").run(preUser);
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'RAM1111')").run(preUser);

    // Against B.B.A. BADGE: RAM1101 & RAM1111 -> ge_exact; RAM1211 & LAW1101 -> free_eligible; NUS1101 -> major_unverified; IBA1001 -> iis_exact
    const bbaPreview = previewIisTransfer(db, preUser, "central-iis-bba-badge", "RAM1211, NUS1101, IBA1001, UNKNOWN999");
    expect(bbaPreview.selectedProgramId).toBe("central-iis-bba-badge");
    expect(bbaPreview.geCredits).toBe(24);
    expect(bbaPreview.freeCredits).toBe(6);
    expect(bbaPreview.geCourses.find((c) => c.code === "RAM1101")?.status).toBe("passed");
    expect(bbaPreview.geCourses.find((c) => c.code === "RAM1111")?.status).toBe("current");

    const byCode = Object.fromEntries(bbaPreview.results.map((r) => [r.code, r.verdict]));
    expect(byCode.RAM1101).toBe("ge_exact");
    expect(byCode.RAM1111).toBe("ge_exact");
    expect(byCode.RAM1211).toBe("free_eligible");
    expect(byCode.LAW1101).toBe("free_eligible");
    expect(byCode.NUS1101).toBe("major_unverified");
    expect(byCode.IBA1001).toBe("iis_exact");
    expect(byCode.UNKNOWN999).toBe("unknown");

    // Against B.A. English: RAM1211 & RAM1303 are exact GE requirements (30 cr total)
    const engPreview = previewIisTransfer(db, preUser, "central-iis-ba-english", "RAM1211, RAM1303");
    expect(engPreview.geCredits).toBe(30);
    const engVerdicts = Object.fromEntries(engPreview.results.map((r) => [r.code, r.verdict]));
    expect(engVerdicts.RAM1211).toBe("ge_exact");
    expect(engVerdicts.RAM1303).toBe("ge_exact");

    // Verify route wiring
    const router = createCreditTransfersRouter(db);
    const layer = (router as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean>; stack: Array<{ handle: (req: unknown, res: unknown) => void }> } }> }).stack
      .find((s) => s.route?.path === "/credit-transfers/iis-preview" && s.route.methods.get);
    expect(layer).toBeTruthy();
    let routePayload: unknown = null;
    layer!.route!.stack[0].handle(
      { user: { id: preUser, email: "pre@test" }, query: { program_id: "central-iis-ba-magic", codes: "RAM1101,RAM1303" } },
      { status() { return this; }, json(body: unknown) { routePayload = body; return this; } },
    );
    expect((routePayload as { selectedProgramId: string; geCredits: number }).selectedProgramId).toBe("central-iis-ba-magic");
    expect((routePayload as { selectedProgramId: string; geCredits: number }).geCredits).toBe(24);
  });

  it("wires IIS Pre-degree transfer UI in CreditTransfersCard and facultyManagedIis in TermCourses/i18n", () => {
    const card = read("client/src/components/CreditTransfersCard.tsx");
    expect(card).toContain("/api/credit-transfers/iis-preview");
    expect(card).toContain("เช็กเข้าภาคอินเตอร์ (IIS)");
    expect(card).toContain("Pre-degree → IIS");
    expect(card).toContain("2,000");

    const tc = read("client/src/components/TermCourses.tsx");
    expect(tc).toContain("fac-iis");
    expect(tc).toContain("tc.facultyManagedIis");

    const i18n = read("client/src/i18n.tsx");
    expect(i18n.split('"tc.facultyManagedIis":').length - 1).toBe(2);
  });
});
