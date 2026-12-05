import { afterEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";

type AuditRow = { code: string; previous_name_th: string; canonical_name_th: string; apply: boolean; aliases: { source: string; name_th: string }[] };
const audit = JSON.parse(readFileSync(new URL("../../docs/research/course-name-audit-2026-12-05.json", import.meta.url), "utf8")) as { courses: AuditRow[] };
const expected = new Map(audit.courses.map(row => [row.code, row.canonical_name_th]));
const migrationDir = new URL("../migrations/", import.meta.url);
const correction = readFileSync(new URL("074_course_names_2569.sql", migrationDir), "utf8");
const opened: DB[] = [];
afterEach(() => { for (const db of opened.splice(0)) db.close(); });
const allCourses = (db: DB) => db.prepare("SELECT * FROM courses ORDER BY code").all() as Array<Record<string, unknown> & { code: string; name_th: string }>;
const names = (db: DB) => Object.fromEntries(allCourses(db).filter(row => expected.has(row.code)).map(row => [row.code, row.name_th]));

describe("verified 2569 Thai course display names", () => {
  it("uses the checked titles on a fresh installation, including source-specific exceptions", () => {
    const db = openDb(":memory:"); opened.push(db); seedDatabase(db, { reset: false });
    expect(names(db)).toEqual(Object.fromEntries(expected));
    expect(audit.courses.filter(row => row.apply)).toHaveLength(20);
    expect(db.prepare("SELECT name_th, name_en, credits FROM courses WHERE code='GAS2621'").get()).toEqual({ name_th: "ยิมนาสติก", name_en: "Gymnastic 1", credits: 2 });
    expect(names(db)).toMatchObject({
      RAM1214: "วิถีวิทย์สู่โมเดลเศรษฐกิจ BCG",
      CDM3405: "หลักกลยุทธ์การสื่อสารดิจิทัลเพื่อการรณรงค์",
      CDM4211: "สื่ออาเซียนและระบบการสื่อสารโลก",
    });
    for (const code of ['CDM3405', 'CDM4211']) {
      const row = audit.courses.find(row => row.code === code)!;
      expect(row.aliases).toContainEqual(expect.objectContaining({ source: 'mass', name_th: row.previous_name_th }));
    }
  });

  it("upgrades existing names without changing any other course field, curriculum or student record", () => {
    const db = new Database(":memory:"); opened.push(db);
    // Match the migration runner: older schema rebuilds temporarily disable FK enforcement.
    db.pragma("foreign_keys = OFF");
    for (const file of readdirSync(migrationDir).filter(file => file.endsWith(".sql") && file < "074_").sort()) {
      db.transaction(() => db.exec(readFileSync(new URL(file, migrationDir), "utf8")))();
    }
    db.pragma("foreign_keys = ON");
    seedDatabase(db, { reset: false });
    for (const row of audit.courses) db.prepare("UPDATE courses SET name_th=? WHERE code=?").run(row.previous_name_th, row.code);
    const user = findOrCreateUser(db, { email: "course-name-upgrade@test" });
    db.prepare("INSERT INTO passed_courses(user_id,course_code,grade,term_id) VALUES(?,'RAM1101','A','1/68')").run(user);
    db.prepare("INSERT INTO enrollments(user_id,course_code,term_id,status,grade) VALUES(?,'DBC2101','2/68','FAILED',NULL)").run(user);
    db.prepare("INSERT INTO notes(user_id,course_code,created_at,title,raw_text) VALUES(?,'HOT2202','2026-12-05','Keep the student title','Original words')").run(user);
    db.prepare("INSERT INTO plan_items(user_id,term_id,course_code) VALUES(?,'2/69','MGT2101')").run(user);
    const snapshot = () => Object.fromEntries(["user_profiles", "passed_courses", "enrollments", "notes", "plan_items"].map(table => [table, db.prepare(`SELECT * FROM ${table} WHERE user_id=?`).all(user)]));
    const studentBefore = snapshot(), coursesBefore = allCourses(db);
    const curriculaBefore = db.prepare("SELECT * FROM curriculum_programs ORDER BY program_id").all();
    db.exec(correction);
    expect(allCourses(db)).toEqual(coursesBefore.map(row => ({ ...row, name_th: expected.get(row.code) ?? row.name_th })));
    expect(snapshot()).toEqual(studentBefore);
    expect(db.prepare("SELECT * FROM curriculum_programs ORDER BY program_id").all()).toEqual(curriculaBefore);
    expect(db.pragma("foreign_key_check")).toEqual([]);
    db.exec(correction);
    expect(snapshot()).toEqual(studentBefore);
    expect(names(db)).toEqual(Object.fromEntries(expected));
  });

  it("does not restore shortened names when the seed is reset", () => {
    const db = openDb(":memory:"); opened.push(db); seedDatabase(db, { reset: false });
    const before = allCourses(db);
    seedDatabase(db, { reset: true });
    expect(names(db)).toEqual(Object.fromEntries(expected));
    expect(allCourses(db)).toEqual(before);
  });

  it("keeps source catalogue and bundle course names aligned without changing GAS2621's verified override", () => {
    const dataDir = new URL("../data/curricula/", import.meta.url);
    for (const filename of readdirSync(dataDir).filter(filename => filename.endsWith(".json"))) {
      const bundle = JSON.parse(readFileSync(new URL(filename, dataDir), "utf8")) as { courses?: { code: string; name_th: string; name_en: string; credits: number }[] };
      for (const course of bundle.courses ?? []) if (expected.has(course.code)) expect(course.name_th, `${filename}:${course.code}`).toBe(expected.get(course.code));
      if (filename === "remaining-education.json") expect(bundle.courses?.find(course => course.code === "GAS2621")).toMatchObject({ name_th: "ยิมนาสติก", name_en: "Gymnastic 1", credits: 2 });
    }
  });
});
