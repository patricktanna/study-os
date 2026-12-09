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

function createEngStudent(programId: string, entryYear: number, trackId: string, summers = true) {
  const user = findOrCreateUser(db, { email: `eng-${programId}-${entryYear}-${trackId}-${++seq}@test` });
  db.prepare(
    `UPDATE user_profiles
     SET university_id = 'ru',
         faculty_id = 'fac-eng',
         program_id = ?,
         entry_year = ?,
         entry_term = '1',
         curriculum_track = ?,
         curriculum_selections = '{}',
         curriculum_approvals = '[]',
         curriculum_preferences = '[]',
         trail_target = '2/80',
         trail_max = 22,
         trail_summers = ?,
         onboarded = 1
     WHERE user_id = ?`,
  ).run(programId, String(entryYear), trackId, summers ? 1 : 0, user);
  return user;
}

describe("Faculty of Engineering (คณะวิศวกรรมศาสตร์, fac-eng)", () => {
  it("registers fac-eng and all 7 B.Eng. programmes in catalog", () => {
    const faculty = db.prepare("SELECT id, code, name_th, name_en FROM faculties WHERE id = 'fac-eng'").get() as Record<string, unknown> | undefined;
    expect(faculty).toEqual({
      id: "fac-eng",
      code: "ENG",
      name_th: "คณะวิศวกรรมศาสตร์",
      name_en: "Faculty of Engineering",
    });

    const progs = db.prepare("SELECT id, total_credits, degree, campus FROM programs WHERE faculty_id = 'fac-eng' ORDER BY id").all() as { id: string; total_credits: number; degree: string; campus: string }[];
    expect(progs).toEqual([
      { id: "central-engineering-civil", total_credits: 143, degree: "B.Eng.", campus: "central" },
      { id: "central-engineering-civil-dpt", total_credits: 143, degree: "B.Eng.", campus: "central" },
      { id: "central-engineering-computer", total_credits: 134, degree: "B.Eng.", campus: "central" },
      { id: "central-engineering-energy", total_credits: 127, degree: "B.Eng.", campus: "central" },
      { id: "central-engineering-ev", total_credits: 145, degree: "B.Eng.", campus: "central" },
      { id: "central-engineering-industrial", total_credits: 140, degree: "B.Eng.", campus: "central" },
      { id: "central-engineering-safety-env", total_credits: 139, degree: "B.Eng.", campus: "central" },
    ]);
  });

  it("switches Safety & Environmental cohorts between 2565-2568 (130 cr EVM) and 2569 (139 cr STE)", () => {
    expect(curriculumSupport(db, { university_id: "ru", program_id: "central-engineering-safety-env", entry_year: "2565", entry_term: "1" })).toMatchObject({ status: "verified", entryFrom: 2565, entryTo: 2568 });
    expect(curriculumSupport(db, { university_id: "ru", program_id: "central-engineering-safety-env", entry_year: "2568", entry_term: "1" })).toMatchObject({ status: "verified", entryFrom: 2565, entryTo: 2568 });
    expect(curriculumSupport(db, { university_id: "ru", program_id: "central-engineering-safety-env", entry_year: "2569", entry_term: "1" })).toMatchObject({ status: "verified", entryFrom: 2569, entryTo: 2569 });
    expect(programmeDefinition(db, "central-engineering-safety-env", 2565)?.totalCredits).toBe(130);
    expect(programmeDefinition(db, "central-engineering-safety-env", 2569)?.totalCredits).toBe(139);
  });

  it.each([
    { id: "central-engineering-civil", year: 2569, track: "standard", total: 143, mustContain: ["CVE2103", "CVE4101", "CVE5401", "CVE5002"] },
    { id: "central-engineering-civil-dpt", year: 2569, track: "standard", total: 143, mustContain: ["CVE2103", "CVE4101", "CVE5401", "CVE5002"] },
    { id: "central-engineering-industrial", year: 2569, track: "plan-1", total: 140, mustContain: ["IND2221", "IND3241", "IND4291"] },
    { id: "central-engineering-industrial", year: 2569, track: "plan-2", total: 140, mustContain: ["IND2221", "IND4399"] },
    { id: "central-engineering-safety-env", year: 2565, track: "standard", total: 130, mustContain: ["EVM2101", "EVM4404", "EVM5002"] },
    { id: "central-engineering-safety-env", year: 2569, track: "standard", total: 139, mustContain: ["STE2101", "STE4205", "STE4502"] },
    { id: "central-engineering-computer", year: 2569, track: "plan-1", total: 134, mustContain: ["CPE2214", "CPE3243", "CPE5002"] },
    { id: "central-engineering-computer", year: 2569, track: "plan-2", total: 134, mustContain: ["CPE2214", "CPE5003"] },
    { id: "central-engineering-energy", year: 2569, track: "plan-1", total: 127, mustContain: ["EEE2203", "EEE4303", "EEE5903"] },
    { id: "central-engineering-energy", year: 2569, track: "plan-2", total: 127, mustContain: ["EEE2203", "EEE5909"] },
    { id: "central-engineering-ev", year: 2569, track: "plan-1", total: 145, mustContain: ["GOE1011", "GOE4021", "GOE5001"] },
    { id: "central-engineering-ev", year: 2569, track: "plan-2", total: 145, mustContain: ["GOE1011", "GOE5002"] },
  ])("completes full degree trail for $id ($year/$track = $total cr)", ({ id, year, track, total, mustContain }) => {
    const user = createEngStudent(id, year, track, true);
    const view = curriculumView(db, user)!;
    expect(view.cohortSupported).toBe(true);

    const state = curriculumState(db, user)!;
    const input = curriculumInput(db, user)!;
    const trail = buildCurriculumTrail(input);
    expect(trail.unplaced, `${id}/${year}/${track}`).toEqual([]);
    expect(trail.finishTerm, `${id}/${year}/${track}`).not.toBeNull();
    expect(trail.credits.total).toBe(total);
    expect(trail.terms.every((t) => t.credits <= t.max)).toBe(true);

    const codes = trail.terms.flatMap((t) => t.items.flatMap((i) => (i.code ? [i.code] : [])));
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of mustContain) expect(codes, `${id}/${track} missing ${c}`).toContain(c);

    const allocated = allocate(state.resolved!, new Set(codes), state.courses);
    expect(allocated.complete).toBe(true);
    expect(allocated.credits).toBe(total);
  }, 30_000);

  it("keeps Engineering-only courses out of other faculties' FREE pools while allowing them in Engineering FREE pools", () => {
    const lawUser = findOrCreateUser(db, { email: `law-free-${++seq}@test` });
    db.prepare("UPDATE user_profiles SET university_id='ru', faculty_id='fac-law', program_id='law', entry_year='69', entry_term='1', curriculum_track='standard' WHERE user_id=?").run(lawUser);
    const lawState = curriculumState(db, lawUser)!;
    const lawFree = lawState.resolved!.leaves.find((l) => l.id === "free")!;
    const lawFreeCodes = new Set(allowedCodes(lawFree, lawState.courses));
    expect(lawFreeCodes.has("CVE2103")).toBe(false);
    expect(lawFreeCodes.has("CPE2214")).toBe(false);
    expect(lawFreeCodes.has("GOE4021")).toBe(false);

    const engUser = createEngStudent("central-engineering-civil", 2569, "standard");
    const engState = curriculumState(db, engUser)!;
    const engFree = engState.resolved!.leaves.find((l) => l.id === "free")!;
    const engFreeCodes = new Set(allowedCodes(engFree, engState.courses));
    expect(engFreeCodes.has("CPE2214")).toBe(true);
    expect(engFreeCodes.has("IND2221")).toBe(true);
  });

  it("enforces Civil Engineering key prerequisites and exposes Engineering courses in /api/term-courses", async () => {
    const user = createEngStudent("central-engineering-civil", 2569, "standard");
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
    expect(checkEligibility("CVE3107", state.resolved!.rules, base, "2/69").eligible).toBe(false);
    expect(checkEligibility("CVE3107", state.resolved!.rules, { ...base, passed: new Set(["GNR2006"]) }, "2/69").eligible).toBe(true);

    const router = createApiRouter(db);
    const layer = (router as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean>; stack: Array<{ handle: (req: unknown, res: unknown) => void }> } }> }).stack
      .find((s) => s.route?.path === "/term-courses" && s.route.methods.get);
    expect(layer).toBeTruthy();
    let statusCode = 200;
    let payload: unknown = null;
    const mockReq = { user: { id: user, email: "eng@test" }, query: {} };
    const mockRes = {
      status(code: number) { statusCode = code; return this; },
      json(body: unknown) { payload = body; return this; },
    };
    layer!.route!.stack[0].handle(mockReq, mockRes);
    expect(statusCode).toBe(200);
    const body = payload as { facultyManaged?: boolean; options: { code: string; offering_status?: string; category?: string; group_id?: string | null }[] };
    expect(body.facultyManaged).toBe(true);
    const cve = body.options.find((o) => o.code === "CVE2103");
    expect(cve).toMatchObject({ code: "CVE2103", offering_status: "listed", category: "MAJOR_REQ" });
    expect(cve?.group_id).toBeTruthy();
  });
});
