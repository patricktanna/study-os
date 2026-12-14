import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { courseHistory, saveCourseHistory } from "../src/courseHistory.js";
import { curriculumCatalogue } from "../src/curriculum/catalogue.js";
import { allocate } from "../src/curriculum/requirements.js";
import { curriculumState } from "../src/curriculum/service.js";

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
  });
});
