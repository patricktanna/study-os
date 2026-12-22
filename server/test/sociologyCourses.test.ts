import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { courseHistory, saveCourseHistory } from "../src/courseHistory.js";
import { curriculumCatalogue } from "../src/curriculum/catalogue.js";
import { buildCurriculumTrail } from "../src/curriculum/engine.js";
import { allocate } from "../src/curriculum/requirements.js";
import { courseOverridesForUser, curriculumInput, curriculumState, curriculumView } from "../src/curriculum/service.js";

let db: DB;
let serial = 0;

beforeAll(() => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
});

afterAll(() => {
  db?.close();
});

function sociologyStudent(year = "68", track = "plan-1") {
  const user = findOrCreateUser(db, { email: `soc-courses-${++serial}@test.invalid` });
  db.prepare(
    "UPDATE user_profiles SET university_id='ru',faculty_id='fac-hum',program_id='hum-sociology-anthropology',entry_year=?,entry_term='1',curriculum_track=?,curriculum_selections=?,onboarded=1 WHERE user_id=?",
  ).run(year, track, JSON.stringify({ minor: "hum-minor-history" }), user);
  return user;
}

describe("Sociology & Anthropology (hum-sociology-anthropology) department courses", () => {
  it("includes SOC2001 and missing offering-history/M.K.2 SOC/ANT courses plus Thai titles for 2/2569 offerings", () => {
    expect(db.prepare("SELECT code, name_th, name_en, credits, catalogue_only FROM courses WHERE code = 'SOC2001'").get()).toEqual({
      code: "SOC2001",
      name_th: "สถิติและคอมพิวเตอร์เพื่อการวิจัยทางสังคมวิทยาและมานุษยวิทยา",
      name_en: "Statistics and Computer Programs for Sociological and Anthropological Research",
      credits: 3,
      catalogue_only: 1,
    });
    for (const [code, name_th] of [
      ["SOC2064", "สวัสดิการสังคม"],
      ["SOC3079", "สังคมวิทยาพุทธศาสนา"],
      ["SOC4079", "สังคมวิทยาการกีฬา"],
      ["SOC4084", "ทฤษฎีการพัฒนาสังคมเพื่อการปฏิบัติงานสังคมสงเคราะห์"],
      ["ANT4068", "มานุษยวิทยาธุรกิจ"],
      ["SOC3066", "สังคมสงเคราะห์แนวพุทธ"],
      ["SOC3068", "ปริทรรศน์เกี่ยวกับความตาย"],
    ]) {
      const row = db.prepare("SELECT name_th, credits, catalogue_only FROM courses WHERE code = ?").get(code) as {
        name_th: string; credits: number; catalogue_only: number;
      };
      expect(row, code).toEqual({ name_th, credits: 3, catalogue_only: 1 });
    }
    const missing = db.prepare(
      "SELECT DISTINCT h.course_code FROM course_offering_history h LEFT JOIN courses c ON c.code = h.course_code WHERE (h.course_code LIKE 'SOC%' OR h.course_code LIKE 'ANT%') AND c.code IS NULL",
    ).all();
    expect(missing).toEqual([]);
  });

  it.each(["65", "68", "69"])("surfaces SOC2001 and ANT/SOC electives in PassedPicker, CurriculumCatalogue, and Trail allocation for cohort %s", (year) => {
    const user = sociologyStudent(year, "plan-1");
    const historyBefore = courseHistory(db, user);
    const soc2001 = historyBefore.courses.find((c) => c.code === "SOC2001");
    expect(soc2001).toMatchObject({
      code: "SOC2001",
      name_th: "สถิติและคอมพิวเตอร์เพื่อการวิจัยทางสังคมวิทยาและมานุษยวิทยา",
      credits: 3,
      category: "MAJOR_ELEC",
      inProgramme: true,
    });

    const saved = saveCourseHistory(db, user, {
      entries: [{ code: "SOC2001", term_id: "1/68" }],
      revision: historyBefore.revision,
    });
    expect(saved.entries).toEqual([{ code: "SOC2001", term_id: "1/68" }]);

    const catalogue = curriculumCatalogue(db, user)!;
    const majorElecCodes = new Set(catalogue.courses.filter((c) => c.category === "MAJOR_ELEC").map((c) => c.code));
    for (const code of ["SOC2001", "SOC2064", "SOC3066", "SOC3068", "SOC3079", "SOC4079", "SOC4084", "ANT4068"]) {
      expect(majorElecCodes.has(code), `${year}:${code}`).toBe(true);
    }
    expect(majorElecCodes.has("SOC1003")).toBe(false);
    expect(catalogue.courses.some((c) => c.code === "SOC1003")).toBe(false);

    const state = curriculumState(db, user)!;
    const alloc = allocate(state.resolved!, new Set(["SOC2001", "SOC3066", "SOC3068"]), state.courses);
    expect(alloc.groups.find((g) => g.id === "major-elective")?.codes).toEqual(["SOC2001", "SOC3066"]);
    expect(alloc.groups.find((g) => g.id === "free")?.codes).toEqual(["SOC3068"]);
    expect(alloc.unallocated).toEqual([]);

    const passedSoc1003 = allocate(state.resolved!, new Set(["SOC1003"]), state.courses);
    expect(passedSoc1003.groups.find((g) => g.id === "major-elective")?.codes).toEqual([]);
    expect(passedSoc1003.groups.find((g) => g.id === "free")?.codes).toEqual(["SOC1003"]);
    expect(passedSoc1003.unallocated).toEqual([]);
  });

  it("keeps catalogue_only = 1 ANT/SOC courses out of unrelated verified programmes like Law 69", () => {
    const user = findOrCreateUser(db, { email: `law-soc-check-${++serial}@test.invalid` });
    db.prepare(
      "UPDATE user_profiles SET university_id='ru',faculty_id='fac-law',program_id='law',entry_year='69',entry_term='1',curriculum_track='standard',onboarded=1 WHERE user_id=?",
    ).run(user);
    const catalogue = curriculumCatalogue(db, user)!;
    expect(catalogue.courses.some((c) => c.code === "SOC2001" || c.code === "ANT4068")).toBe(false);
    expect(courseOverridesForUser(db, user).has("SOC3066")).toBe(false);
  });

  it("counts SOC1003, SOC3066, and ANT/SOC department courses in hum-minor-sociology without suggesting SOC1003 or widening FREE", () => {
    const user = findOrCreateUser(db, { email: `hum-minor-soc-${++serial}@test.invalid` });
    db.prepare(
      "UPDATE user_profiles SET university_id='ru',faculty_id='fac-hum',program_id='hum-thai',entry_year='68',entry_term='1',curriculum_track='standard',curriculum_selections=?,onboarded=1 WHERE user_id=?",
    ).run(JSON.stringify({ minor: "hum-minor-sociology" }), user);

    // Selected minor enables active ANT/SOC department courses via courseOverrides, while SOC1003 stays catalogueOnly.
    const overrides = courseOverridesForUser(db, user);
    expect(overrides.get("SOC3066")?.catalogueOnly).toBe(false);
    expect(overrides.has("SOC1003")).toBe(false);

    const historyBefore = courseHistory(db, user);
    expect(historyBefore.courses.find((c) => c.code === "SOC3066")).toMatchObject({
      code: "SOC3066",
      name_th: "สังคมสงเคราะห์แนวพุทธ",
      category: "MINOR",
      inProgramme: true,
    });
    expect(historyBefore.courses.find((c) => c.code === "SOC1003")?.inProgramme).toBe(false);

    const catalogue = curriculumCatalogue(db, user)!;
    const minorAllowed = new Set(catalogue.courses.filter((c) => c.category === "MINOR").map((c) => c.code));
    for (const code of ["SOC3066", "SOC2001", "ANT4068", "SOC3068"]) {
      expect(minorAllowed.has(code), code).toBe(true);
    }
    expect(catalogue.courses.some((c) => c.code === "SOC1003")).toBe(false);

    // Before passing SOC1003, Trail never suggests legacy SOC1003.
    const trailBefore = buildCurriculumTrail(curriculumInput(db, user)!);
    expect(trailBefore.terms.flatMap((t) => t.items).some((i) => i.code === "SOC1003")).toBe(false);

    // Student passed SOC1003 (1/68), SOC3066 (2/68), 4 other ANT/SOC courses, and already filled FREE (6/6).
    saveCourseHistory(db, user, {
      entries: [
        { code: "SOC1003", term_id: "1/68" },
        { code: "SOC3066", term_id: "2/68" },
        { code: "ANT1013", term_id: "1/68" },
        { code: "SOC1013", term_id: "1/68" },
        { code: "SOC2043", term_id: "2/68" },
        { code: "SOC2065", term_id: "2/68" },
        { code: "PSY1001", term_id: "1/68" },
        { code: "POL1100", term_id: "2/68" },
      ],
      revision: historyBefore.revision,
    });

    const view = curriculumView(db, user)!;
    const minorGroup = view.groups.find((g) => g.category === "MINOR");
    const freeGroup = view.groups.find((g) => g.category === "FREE");
    expect(minorGroup).toMatchObject({ required: 18, earned: 18, complete: true });
    expect(minorGroup?.codes.sort()).toEqual(["ANT1013", "SOC1003", "SOC1013", "SOC2043", "SOC2065", "SOC3066"]);
    expect(freeGroup).toMatchObject({ required: 6, earned: 6, complete: true });
    expect(view.unallocatedPassed).toEqual([]);
    expect((view.courseMeta as Record<string, { name_th: string }>).SOC1003?.name_th).toBe("สังคมวิทยาและมานุษยวิทยาเบื้องต้น");
    expect((view.courseMeta as Record<string, { name_th: string }>).SOC3066?.name_th).toBe("สังคมสงเคราะห์แนวพุทธ");

    const trailAfter = buildCurriculumTrail(curriculumInput(db, user)!);
    expect(trailAfter.terms.flatMap((t) => t.items).some((i) => i.category === "MINOR" || i.category === "FREE")).toBe(false);

    // Switching to another minor removes hum-minor-sociology courseOverrides and keeps FREE / other minors clean.
    db.prepare("UPDATE user_profiles SET curriculum_selections=? WHERE user_id=?").run(JSON.stringify({ minor: "hum-minor-history" }), user);
    expect(courseOverridesForUser(db, user).has("SOC3066")).toBe(false);
    const otherCatalogue = curriculumCatalogue(db, user)!;
    expect(otherCatalogue.courses.some((c) => c.code === "SOC3066" || c.code === "SOC2001" || c.code === "SOC1003")).toBe(false);
  });
});
