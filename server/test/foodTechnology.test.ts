import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import {
  curriculumInput,
  curriculumState,
  curriculumSupport,
  curriculumView,
  programmeDefinition,
} from "../src/curriculum/service.js";
import { curriculumCatalogue } from "../src/curriculum/catalogue.js";
import { buildCurriculumTrail, checkEligibility } from "../src/curriculum/engine.js";
import { allocate } from "../src/curriculum/requirements.js";

let db: DB;
let seq = 0;

beforeAll(() => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
});

afterAll(() => {
  db?.close();
});

function createFoodTechStudent(entryYear: number, maxPerTerm = 22, summers = true) {
  const user = findOrCreateUser(db, { email: `foodtech-${entryYear}-${++seq}@test` });
  db.prepare(
    `UPDATE user_profiles
     SET university_id = 'ru',
         faculty_id = 'fac-sci',
         program_id = 'central-science-foodtech',
         entry_year = ?,
         entry_term = '1',
         curriculum_track = 'standard',
         curriculum_selections = '{}',
         curriculum_approvals = '[]',
         curriculum_preferences = '[]',
         trail_target = '2/80',
         trail_max = ?,
         trail_summers = ?
     WHERE user_id = ?`,
  ).run(String(entryYear), maxPerTerm, summers ? 1 : 0, user);
  return user;
}

describe("B.Sc. Food Technology (สาขาวิชาเทคโนโลยีอาหาร, 132 credits)", () => {
  it("registers the programme under Faculty of Science with verified 2565–2569 cohorts and valid courses", () => {
    const prog = db
      .prepare("SELECT id, faculty_id, name_th, name_en, degree, total_credits, campus FROM programs WHERE id = 'central-science-foodtech'")
      .get() as Record<string, unknown> | undefined;
    expect(prog).toEqual({
      id: "central-science-foodtech",
      faculty_id: "fac-sci",
      name_th: "เทคโนโลยีอาหาร",
      name_en: "Food Technology",
      degree: "B.Sc.",
      total_credits: 132,
      campus: "central",
    });

    for (const year of [2565, 2566, 2567, 2568, 2569]) {
      expect(
        curriculumSupport(db, {
          university_id: "ru",
          program_id: "central-science-foodtech",
          entry_year: String(year),
          entry_term: "1",
        }),
      ).toMatchObject({ status: "verified", entryYear: year, entryFrom: 2565, entryTo: 2569 });
      expect(programmeDefinition(db, "central-science-foodtech", year)?.totalCredits).toBe(132);
    }

    expect(
      curriculumSupport(db, {
        university_id: "ru",
        program_id: "central-science-foodtech",
        entry_year: "2564",
        entry_term: "1",
      }).status,
    ).toBe("unsupported_cohort");

    const def = programmeDefinition(db, "central-science-foodtech", 2569)!;
    const reqs = def.tracks[0].requirements;
    expect(reqs.reduce((sum, r) => sum + r.credits, 0)).toBe(132);
    const allCodes = reqs.flatMap((r) => [...(r.codes ?? []), ...(r.children ?? []).flatMap((c) => c.codes ?? [])]);
    for (const code of allCodes) {
      expect(db.prepare("SELECT 1 FROM courses WHERE code = ?").get(code), code).toBeTruthy();
    }
  });

  it("completes the full 132-credit degree across cohorts 2565–2569, caps 18/21/22, and summers on/off", () => {
    for (const year of [2565, 2569]) {
      for (const maxPerTerm of [18, 21, 22]) {
        const user = createFoodTechStudent(year, maxPerTerm, true);
        const view = curriculumView(db, user)!;
        expect(view.cohortSupported).toBe(true);
        const catalogue = curriculumCatalogue(db, user)!;
        expect(catalogue.courses.some((c) => c.code === "FDT2101")).toBe(true);
        expect(catalogue.courses.some((c) => c.code === "FDT4601")).toBe(true);
        expect(catalogue.courses.some((c) => c.code === "FDT4701")).toBe(true);

        const state = curriculumState(db, user)!;
        const input = curriculumInput(db, user)!;
        const trail = buildCurriculumTrail(input);
        expect(trail.unplaced, `${year}/${maxPerTerm}`).toEqual([]);
        expect(trail.finishTerm, `${year}/${maxPerTerm}`).not.toBeNull();
        expect(trail.credits.total).toBe(132);
        expect(trail.terms.every((t) => t.credits <= t.max)).toBe(true);

        const codes = trail.terms.flatMap((t) => t.items.flatMap((i) => (i.code ? [i.code] : [])));
        expect(new Set(codes).size).toBe(codes.length);
        const allocated = allocate(state.resolved!, new Set(codes), state.courses);
        expect(allocated.complete).toBe(true);
        expect(allocated.credits).toBe(132);
        expect(codes).toContain("FDT3901");
        expect(codes).toContain("FDT4905");
      }
    }

    const noSummerUser = createFoodTechStudent(2569, 22, false);
    const noSummerTrail = buildCurriculumTrail(curriculumInput(db, noSummerUser)!);
    expect(noSummerTrail.mandatorySummer).toBe(true);
  }, 30_000);

  it("enforces key Food Technology prerequisites and co-requisites", () => {
    const user = createFoodTechStudent(2569, 22, true);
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

    // FDT2101 requires CMS1103 + BIO1106
    expect(checkEligibility("FDT2101", state.resolved!.rules, base, "2/69").eligible).toBe(false);
    expect(
      checkEligibility("FDT2101", state.resolved!.rules, { ...base, passed: new Set(["CMS1103", "BIO1106"]) }, "2/69").eligible,
    ).toBe(true);

    // CMS2401 for non-Chemistry Science students uses CMS1103 + MTH1101 + CR CMS1104
    expect(
      checkEligibility(
        "CMS2401",
        state.resolved!.rules,
        { ...base, passed: new Set(["CMS1103", "MTH1101", "CMS1104"]) },
        "2/69",
      ).eligible,
    ).toBe(true);

    // FDT4405 requires FDT3408 + one entrepreneurship GE (RAM1211..1214)
    expect(
      checkEligibility("FDT4405", state.resolved!.rules, { ...base, passed: new Set(["FDT3408"]) }, "2/69").eligible,
    ).toBe(false);
    expect(
      checkEligibility("FDT4405", state.resolved!.rules, { ...base, passed: new Set(["FDT3408", "RAM1211"]) }, "2/69").eligible,
    ).toBe(true);

    // FDT4701 lab requires PR/CR FDT4601
    expect(checkEligibility("FDT4701", state.resolved!.rules, base, "2/69").eligible).toBe(false);
    expect(
      checkEligibility("FDT4701", state.resolved!.rules, { ...base, concurrent: new Set(["FDT4601"]) }, "2/69").eligible,
    ).toBe(true);

    // FDT4905 accepts FDT3308 (2565+ successor) as well as FDT3302
    expect(
      checkEligibility(
        "FDT4905",
        state.resolved!.rules,
        { ...base, passed: new Set(["FDT3308", "FDT4902", "FDT4904"]) },
        "2/69",
      ).eligible,
    ).toBe(true);
  });
});
