import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { setSetting } from "../src/api.js";
import { buildCurriculumTrail } from "../src/curriculum/engine.js";
import { curriculumInput, curriculumState, curriculumView, programmeDefinition, validateRegistration } from "../src/curriculum/service.js";
import type { CurriculumBundle } from "../src/curriculum/types.js";

const bundle = JSON.parse(
  readFileSync(new URL("../data/curricula/humanities-other.json", import.meta.url), "utf8"),
) as CurriculumBundle;
const migrationsDir = new URL("../migrations/", import.meta.url);
const migration138 = readFileSync(new URL("138_pol_sci_plan_b_english_foreign_language.sql", migrationsDir), "utf8");

let db: DB;
let serial = 0;

beforeAll(() => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  setSetting(db, "current_term_id", "2/69");
});

afterAll(() => {
  db.close();
});

function irStudent(year: number, selections: Record<string, string> = { "foreign-language": "english" }) {
  const id = findOrCreateUser(db, { email: `pol-plan-b-eng-${++serial}@test.invalid` });
  db.prepare(
    "UPDATE user_profiles SET university_id='ru', program_id='political-science', entry_year=?, entry_term='1', curriculum_track='international-relations', curriculum_selections=?, trail_max=22, trail_target='2/80', trail_summers=1, onboarded=1 WHERE user_id=?",
  ).run(String(year), JSON.stringify(selections), id);
  return id;
}

describe("Political Science Plan B (International Relations) English foreign-language option", () => {
  it("applies migration 138 cleanly while preserving student records and existing programmes", () => {
    const previous = new Database(":memory:");
    try {
      previous.pragma("foreign_keys=OFF");
      for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql") && f < "138_").sort()) {
        previous.exec(readFileSync(new URL(file, migrationsDir), "utf8"));
      }
      previous.pragma("foreign_keys=ON");
      seedDatabase(previous, { reset: false });
      const userId = findOrCreateUser(previous, { email: "pol-mig138@test.invalid" });
      previous.prepare(
        "UPDATE user_profiles SET university_id='ru', program_id='political-science', entry_year='2568', entry_term='1', curriculum_track='international-relations', curriculum_selections='{\"foreign-language\":\"arabic\"}', onboarded=1 WHERE user_id=?",
      ).run(userId);
      previous.prepare("INSERT INTO passed_courses(user_id, course_code, grade, term_id) VALUES (?, 'ENG2001', 'A', '1/68')").run(userId);
      previous.prepare("INSERT INTO plan_items(user_id, course_code, term_id) VALUES (?, 'ENG2002', '2/69')").run(userId);
      const snapshot = () => ({
        profiles: previous.prepare("SELECT * FROM user_profiles WHERE user_id=?").all(userId),
        passed: previous.prepare("SELECT * FROM passed_courses WHERE user_id=?").all(userId),
        plan: previous.prepare("SELECT * FROM plan_items WHERE user_id=?").all(userId),
      });
      const before = snapshot();
      previous.exec(migration138);
      expect(snapshot()).toEqual(before);
      expect(previous.pragma("foreign_key_check")).toEqual([]);
      for (const year of [2565, 2567, 2568, 2569]) {
        const def = programmeDefinition(previous, "political-science", year)!;
        const fl = def.tracks[1].requirements.find((r) => r.id === "foreign-language")!;
        expect(fl.options?.some((o) => o.id === "english")).toBe(true);
      }
    } finally {
      previous.close();
    }
  });

  it("matches humanities-other.json across 2565–2569 cohorts", () => {
    const jsonPol = bundle.programmes.find((p) => p.id === "political-science")!;
    for (const year of [2565, 2566, 2567, 2568, 2569]) {
      const expected = jsonPol.cohortVariants?.find((v) => year >= v.cohort.entryFrom && year <= (v.cohort.entryTo ?? 9999)) ?? jsonPol;
      expect(programmeDefinition(db, "political-science", year)?.tracks).toEqual(expected.tracks);
    }
  });

  it.each([2565, 2566, 2567, 2568, 2569])("offers English (ENG2001–2002 + 2 ENG2xxx–4xxx) and builds a complete 126-credit plan in %i", (year) => {
    const id = irStudent(year);
    const view = curriculumView(db, id)!;
    const flChoice = view.choices.find((c) => c.id === "foreign-language")!;
    expect(flChoice.selected).toBe("english");
    expect(flChoice.options.some((o) => o.id === "english")).toBe(true);

    const reqGroup = view.groups.find((g) => g.id === "language-english-required")!;
    const elecGroup = view.groups.find((g) => g.id === "language-english-elective")!;
    expect(reqGroup).toMatchObject({ category: "MAJOR_REQ", required: 6, codes: [], missingCodes: ["ENG2001", "ENG2002"] });
    expect(elecGroup).toMatchObject({ category: "MAJOR_REQ", required: 6 });

    expect(elecGroup.allowed).toContain("ENG2101");
    expect(elecGroup.allowed).toContain("ENG2401");
    expect(elecGroup.allowed).toContain("ENG3101");
    expect(elecGroup.allowed).toContain("ENG4401");
    expect(elecGroup.allowed).not.toContain("ENG1001");
    expect(elecGroup.allowed).not.toContain("ENG1002");
    expect(elecGroup.allowed).not.toContain("ENG2001");
    expect(elecGroup.allowed).not.toContain("ENG2002");
    expect(elecGroup.allowed.some((c) => c.startsWith("ENL") || c.startsWith("ENS"))).toBe(false);

    const plan = buildCurriculumTrail(curriculumInput(db, id)!);
    expect(plan.unplaced, `year ${year}`).toEqual([]);
    expect(plan.credits.total).toBe(126);
    expect(plan.terms.reduce((n, t) => n + t.credits, 0)).toBe(126);
    const plannedCodes = plan.terms.flatMap((t) => t.items.flatMap((i) => (i.code ? [i.code] : [])));
    expect(plannedCodes).toContain("ENG2001");
    expect(plannedCodes).toContain("ENG2002");
  });

  it("allocates ENG2001–2002 + 2 ENG* to foreign-language, routes ENL*/ENS* and a 5th ENG* to FREE, and rejects ENG1001–1002", () => {
    const id = irStudent(2569);
    for (const code of ["ENG2001", "ENG2002", "ENG2101", "ENG2401", "ENL2001", "ENS3302"]) {
      db.prepare("INSERT INTO passed_courses(user_id, course_code, grade, term_id) VALUES (?, ?, 'B', '1/69')").run(id, code);
    }
    const view1 = curriculumView(db, id)!;
    const req1 = view1.groups.find((g) => g.id === "language-english-required")!;
    const elec1 = view1.groups.find((g) => g.id === "language-english-elective")!;
    const free1 = view1.groups.find((g) => g.id === "free")!;
    expect(req1).toMatchObject({ earned: 6, complete: true, codes: ["ENG2001", "ENG2002"] });
    expect(elec1).toMatchObject({ earned: 6, complete: true, codes: ["ENG2101", "ENG2401"] });
    expect(free1).toMatchObject({ earned: 6, complete: true, codes: ["ENL2001", "ENS3302"] });
    expect(view1.unallocatedPassed).toEqual([]);

    // Adding a 5th ENG* course spills into FREE when FREE has room, never overfilling language-english-elective.
    const id2 = irStudent(2568);
    for (const code of ["ENG2001", "ENG2002", "ENG2101", "ENG2401", "ENG2402"]) {
      db.prepare("INSERT INTO passed_courses(user_id, course_code, grade, term_id) VALUES (?, ?, 'A', '1/68')").run(id2, code);
    }
    const view2 = curriculumView(db, id2)!;
    const elec2 = view2.groups.find((g) => g.id === "language-english-elective")!;
    const free2 = view2.groups.find((g) => g.id === "free")!;
    expect(elec2.earned).toBe(6);
    expect(elec2.codes).toHaveLength(2);
    expect(free2.earned).toBe(3);
    expect(free2.codes).toHaveLength(1);

    // Legacy ENG1001 & ENG1002 do not count toward foreign-language and are blocked in 2/69 registration.
    const id3 = irStudent(2569);
    for (const code of ["ENG1001", "ENG1002"]) {
      db.prepare("INSERT INTO passed_courses(user_id, course_code, grade, term_id) VALUES (?, ?, 'B', '1/69')").run(id3, code);
    }
    const view3 = curriculumView(db, id3)!;
    const req3 = view3.groups.find((g) => g.id === "language-english-required")!;
    const elec3 = view3.groups.find((g) => g.id === "language-english-elective")!;
    expect(req3.earned).toBe(0);
    expect(elec3.earned).toBe(0);

    const issues = validateRegistration(db, irStudent(2569), ["ENG1001", "ENG1002"]);
    expect(issues.map((i) => i.code).sort()).toEqual(["ENG1001", "ENG1002"]);
    expect(curriculumState(db, id)?.resolved?.choices.find((c) => c.id === "foreign-language")?.options.some((o) => o.id === "english")).toBe(true);
  });
});
