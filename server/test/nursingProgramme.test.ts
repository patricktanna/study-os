import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createApiRouter } from "../src/api.js";
import {
  curriculumInput,
  curriculumState,
  curriculumSupport,
  curriculumView,
  programmeDefinition,
} from "../src/curriculum/service.js";
import { buildCurriculumTrail, checkEligibility } from "../src/curriculum/engine.js";
import { allocate, allowedCodes } from "../src/curriculum/requirements.js";

let db: DB;
let seq = 0;

beforeAll(() => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
});

afterAll(() => {
  db?.close();
});

function createNursingStudent(entryYear: number, summers = false) {
  const user = findOrCreateUser(db, { email: `nursing-${entryYear}-${++seq}@test` });
  db.prepare(
    `UPDATE user_profiles
     SET university_id = 'ru',
         faculty_id = 'fac-nurs',
         program_id = 'central-nursing-bns',
         entry_year = ?,
         entry_term = '1',
         curriculum_track = 'standard',
         curriculum_selections = '{}',
         curriculum_approvals = '[]',
         curriculum_preferences = '[]',
         trail_target = '2/75',
         trail_max = 22,
         trail_summers = ?,
         onboarded = 1
     WHERE user_id = ?`,
  ).run(String(entryYear), summers ? 1 : 0, user);
  return user;
}

describe("Faculty of Nursing (คณะพยาบาลศาสตร์, fac-nurs)", () => {
  it("registers fac-nurs and B.N.S. programme in catalog", () => {
    const faculty = db.prepare("SELECT id, code, name_th, name_en FROM faculties WHERE id = 'fac-nurs'").get() as Record<string, unknown> | undefined;
    expect(faculty).toEqual({
      id: "fac-nurs",
      code: "NURS",
      name_th: "คณะพยาบาลศาสตร์",
      name_en: "Faculty of Nursing",
    });

    const progs = db.prepare("SELECT id, total_credits, degree, campus FROM programs WHERE faculty_id = 'fac-nurs'").all() as { id: string; total_credits: number; degree: string; campus: string }[];
    expect(progs).toEqual([
      { id: "central-nursing-bns", total_credits: 120, degree: "B.N.S.", campus: "central" },
    ]);
    expect(programmeDefinition(db, "central-nursing-bns", 2569)?.totalCredits).toBe(120);
  });

  it("supports entry cohorts 2567–2569 and marks earlier years unsupported", () => {
    for (const year of ["2567", "2568", "2569"]) {
      expect(curriculumSupport(db, { university_id: "ru", program_id: "central-nursing-bns", entry_year: year, entry_term: "1" })).toMatchObject({
        status: "verified",
        entryFrom: 2567,
        entryTo: 2569,
      });
    }
    expect(curriculumSupport(db, { university_id: "ru", program_id: "central-nursing-bns", entry_year: "2566", entry_term: "1" })).toMatchObject({
      status: "unsupported_cohort",
      entryFrom: 2567,
      entryTo: 2569,
    });
  });

  it("completes the 120-credit B.N.S. degree trail and recommends NUS courses in 2/69", () => {
    const user = createNursingStudent(2569, false);
    const view = curriculumView(db, user)!;
    expect(view.cohortSupported).toBe(true);

    const state = curriculumState(db, user)!;
    const input = curriculumInput(db, user)!;
    const trail = buildCurriculumTrail(input);
    expect(trail.unplaced).toEqual([]);
    expect(trail.finishTerm).not.toBeNull();
    expect(trail.credits.total).toBe(120);
    expect(trail.terms.every((t) => t.credits <= t.max)).toBe(true);

    // Current term (2/69) should be able to place NUS1101/NUS1102 even though they are not in central MR30 term_offerings.
    const firstTermCodes = trail.terms[0].items.flatMap((i) => (i.code ? [i.code] : []));
    expect(trail.terms[0].term).toBe("2/69");
    expect(firstTermCodes.some((c) => c.startsWith("NUS"))).toBe(true);

    const codes = trail.terms.flatMap((t) => t.items.flatMap((i) => (i.code ? [i.code] : [])));
    expect(new Set(codes).size).toBe(codes.length);
    for (const required of ["RAM1111", "RAM1301", "NUS1101", "NUS2105", "NUS2203", "NUS2901", "NUS3903", "NUS4907", "NUS4912"]) {
      expect(codes).toContain(required);
    }

    const allocated = allocate(state.resolved!, new Set(codes), state.courses);
    expect(allocated.complete).toBe(true);
    expect(allocated.credits).toBe(120);
  });

  it("keeps NUS courses out of other faculties' FREE pools while enabling them for Nursing", () => {
    const lawUser = findOrCreateUser(db, { email: `law-nurs-free-${++seq}@test` });
    db.prepare("UPDATE user_profiles SET university_id='ru', faculty_id='fac-law', program_id='law', entry_year='69', entry_term='1', curriculum_track='standard' WHERE user_id=?").run(lawUser);
    const lawState = curriculumState(db, lawUser)!;
    const lawFree = lawState.resolved!.leaves.find((l) => l.id === "free")!;
    const lawFreeCodes = new Set(allowedCodes(lawFree, lawState.courses));
    expect(lawFreeCodes.has("NUS1101")).toBe(false);
    expect(lawFreeCodes.has("NUS2203")).toBe(false);
    expect(lawFreeCodes.has("NUS4912")).toBe(false);

    const nursUser = createNursingStudent(2569);
    const nursState = curriculumState(db, nursUser)!;
    const nursFree = nursState.resolved!.leaves.find((l) => l.id === "free")!;
    const nursFreeCodes = new Set(allowedCodes(nursFree, nursState.courses));
    expect(nursFreeCodes.has("RAM1132")).toBe(true);
    expect(nursFreeCodes.has("ENS3101")).toBe(true);
  });

  it("enforces Nursing prerequisites, allows concurrent NUS2105+NUS2203, and exposes NUS courses in /api/term-courses", () => {
    const user = createNursingStudent(2569);
    const state = curriculumState(db, user)!;
    const base = {
      passed: new Set<string>(),
      registered: new Set<string>(),
      concurrent: new Set<string>(),
      approvals: new Set<string>(),
      courses: state.courses,
      resolved: state.resolved!,
      future: false,
    };

    expect(checkEligibility("NUS2105", state.resolved!.rules, base, "2/69").eligible).toBe(false);
    expect(checkEligibility("NUS2105", state.resolved!.rules, { ...base, passed: new Set(["NUS1101", "NUS1102", "NUS1104"]) }, "2/69").eligible).toBe(true);
    // NUS2203 starts Week 4 after NUS2105 Weeks 1-3 in the same term
    expect(checkEligibility("NUS2203", state.resolved!.rules, base, "2/69").eligible).toBe(false);
    expect(checkEligibility("NUS2203", state.resolved!.rules, { ...base, concurrent: new Set(["NUS2105"]) }, "2/69").eligible).toBe(true);
    expect(checkEligibility("NUS3903", state.resolved!.rules, { ...base, passed: new Set(["NUS2301"]) }, "2/69").eligible).toBe(false);
    expect(checkEligibility("NUS3903", state.resolved!.rules, { ...base, passed: new Set(["NUS2301", "NUS3302"]) }, "2/69").eligible).toBe(true);
    expect(checkEligibility("NUS4907", state.resolved!.rules, { ...base, passed: new Set(["NUS3903"]) }, "2/69").eligible).toBe(true);

    const router = createApiRouter(db);
    const layer = (router as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean>; stack: Array<{ handle: (req: unknown, res: unknown) => void }> } }> }).stack
      .find((s) => s.route?.path === "/term-courses" && s.route.methods.get);
    expect(layer).toBeTruthy();
    let statusCode = 200;
    let payload: unknown = null;
    const mockReq = { user: { id: user, email: "nursing@test" }, query: {} };
    const mockRes = {
      status(code: number) { statusCode = code; return this; },
      json(body: unknown) { payload = body; return this; },
    };
    layer!.route!.stack[0].handle(mockReq, mockRes);
    expect(statusCode).toBe(200);
    const body = payload as { facultyManaged?: boolean; facultyId?: string | null; options: { code: string; offering_status?: string; category?: string; group_id?: string | null; exam_note?: string }[] };
    expect(body.facultyManaged).toBe(true);
    expect(body.facultyId).toBe("fac-nurs");
    const nus = body.options.find((o) => o.code === "NUS2203");
    expect(nus).toMatchObject({ code: "NUS2203", offering_status: "listed", category: "MAJOR_REQ" });
    expect(nus?.group_id).toBeTruthy();
    expect(nus?.exam_note).toContain("คณะจัดสอบเอง");
  });
});
