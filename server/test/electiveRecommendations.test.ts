import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createApiRouter } from "../src/api.js";
import { createTrailRouter } from "../src/trailRoutes.js";
import { courseReadinessFlags, getCourseReadinessIndex, isElectiveCategory } from "../src/courseReadiness.js";
import type { CurriculumProgram, Requirement } from "../src/curriculum/types.js";

let db: DB;
let server: Server;
let base = "";
let asUser = "";
let serial = 0;
let prevSharedEnv: string | undefined;

const NOW = "2/69";
const FUTURE_TERM = "1/70";
const requirement = (
  id: string,
  category: Requirement["category"],
  credits: number,
  codes: string[],
  kind: "required" | "pool" = "required",
): Requirement => ({ id, name_th: id, name_en: id, category, credits, codes, kind });

const programme: CurriculumProgram = {
  id: "erec-central",
  facultyId: "fac-erec",
  facultyName_th: "คณะทดสอบ",
  facultyName_en: "Test faculty",
  name_th: "หลักสูตรทดสอบ",
  name_en: "Test programme",
  degree: "BA",
  campus: "central",
  totalCredits: 12,
  cohort: { entryFrom: 2569, entryTo: 2569 },
  sources: [{ url: "https://www.ru.ac.th/", pages: [1] }],
  tracks: [{
    id: "main",
    name_th: "ปกติ",
    name_en: "Regular",
    requirements: [
      requirement("core", "CORE", 3, ["POL1100"]),
      requirement("ge", "GE", 3, ["RAM1111"], "pool"),
      requirement("free", "FREE", 6, ["PSY1001", "MGT1001", "HIS1001", "TST9901"], "pool"),
    ],
    rules: [],
    plan: [{ year: 1, semester: "1", code: "POL1100" }],
  }],
};

beforeAll(async () => {
  prevSharedEnv = process.env.SHARED_LECTURE_USERS;
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  db.prepare("INSERT OR IGNORE INTO faculties (id,code,name_th,name_en) VALUES ('fac-erec','EREC','คณะทดสอบ','Test')").run();
  db.prepare("INSERT INTO programs (id,faculty_id,code,name_th,name_en,degree,total_credits,campus) VALUES (?,?,?,?,?,?,?,?)")
    .run(programme.id, programme.facultyId, programme.id, programme.name_th, programme.name_en, programme.degree, programme.totalCredits, programme.campus);
  db.prepare("INSERT INTO curriculum_programs (program_id,definition_json) VALUES (?,?)")
    .run(programme.id, JSON.stringify(programme));

  const extraCourses: [string, string, string, number, string][] = [
    ["TST9901", "วิชาทดสอบเฉพาะทาง", "Custom Elective", 3, "FREE"],
    ["TST9902", "วิชาภูมิภาคทดสอบ", "Regional Test", 3, "FREE"],
  ];
  for (const [code, th, en, cr, cat] of extraCourses) {
    db.prepare("INSERT OR IGNORE INTO courses (code,name_th,name_en,credits,category) VALUES (?,?,?,?,?)").run(code, th, en, cr, cat);
  }
  for (const code of ["POL1100", "RAM1111", "PSY1001", "MGT1001", "HIS1001", "TST9901", "TST9902"]) {
    db.prepare("INSERT OR IGNORE INTO term_offerings (term_id,course_code,name_en,sessions,credits) VALUES (?,?,'Test','[]',3)").run(NOW, code);
  }

  // Insert deterministic readiness data in tables:
  // 1) PSY1001: shared lecture summary + quiz bank
  const lecPsy = db.prepare(
    "INSERT OR IGNORE INTO course_lectures (course_code, session_no, url, source) VALUES ('PSY1001', 99, 'https://example.ru.ac.th/psy99', 'ru-vod-subtitle')",
  ).run();
  const psyId = Number(lecPsy.lastInsertRowid) || (db.prepare("SELECT id FROM course_lectures WHERE course_code='PSY1001' AND session_no=99").pluck().get() as number);
  db.prepare(
    "INSERT OR IGNORE INTO shared_lecture_transcripts (id, course_code, session_no, source_url, cues, cue_count, duration_ms, collected_at) VALUES (?, 'PSY1001', 99, 'https://example.ru.ac.th/psy99', '[]', 1, 60000, '2026-12-01T00:00:00Z')",
  ).run(psyId);
  db.prepare("UPDATE course_lectures SET shared_transcript_id = ? WHERE id = ?").run(psyId, psyId);
  db.prepare(
    "INSERT OR IGNORE INTO shared_lecture_summaries (transcript_id, summary_md, model, prompt_version, created_at) VALUES (?, 'สรุปตัวอย่าง', 'test-model', 'v1', '2026-12-01T00:00:00Z')",
  ).run(psyId);
  db.prepare(
    "INSERT OR IGNORE INTO lecture_quiz_banks (shared_transcript_id, source_hash, generator_model, prompt_version) VALUES (?, 'hash-psy', 'deepseek-v4-pro', 'v1')",
  ).run(psyId);

  // 2) MGT1001: official_study_notes + active valid mock paper
  db.prepare(
    "INSERT OR IGNORE INTO official_study_notes (course_code, source_url, source_title, source_sha256, edition_note, page_count, sections_json, reviewed_at) VALUES ('MGT1001', 'https://example.ru.ac.th/mgt', 'MGT Notes', 'sha-mgt', '1/69', 10, '[]', '2026-12-01')",
  ).run();
  db.prepare(
    "INSERT OR IGNORE INTO course_mock_papers (course_code, form_key, version, content_hash, model, duration_min, question_count, questions, receipts, valid, active) VALUES ('MGT1001', 'A', 'v1', 'hash-mgt', 'deepseek-v4-pro', 150, 1, '[{}]', '{}', 1, 1)",
  ).run();

  // 3) TST9901: inactive mock paper (should NOT count as has_practice)
  db.prepare(
    "INSERT OR IGNORE INTO course_mock_papers (course_code, form_key, version, content_hash, model, duration_min, question_count, questions, receipts, valid, active) VALUES ('TST9901', 'A', 'v1', 'hash-9901', 'deepseek-v4-pro', 150, 1, '[{}]', '{}', 1, 0)",
  ).run();

  // 4) HIS1001: public RU On-Demand in 2/69 central
  db.prepare(
    "INSERT OR IGNORE INTO on_demand_entries (code, offering_id, term_id, campus, briefing, lecture_count, label, title, url) VALUES ('HIS1001', 'off-his', '2/69', 'central', 0, 12, 'Sec 1', 'HIS1001', 'https://cyber.ru.ac.th/his1001')",
  ).run();

  // 5) TST9902: regional-only shared summary (must NOT leak to central)
  const lecReg = db.prepare(
    "INSERT OR IGNORE INTO course_lectures (course_code, session_no, url, source) VALUES ('TST9902', 1, 'https://example.ru.ac.th/reg1', 'ru-ondemand-regional')",
  ).run();
  const regId = Number(lecReg.lastInsertRowid);
  db.prepare(
    "INSERT OR IGNORE INTO shared_lecture_transcripts (id, course_code, session_no, source_url, cues, cue_count, duration_ms, collected_at) VALUES (?, 'TST9902', 1, 'https://example.ru.ac.th/reg1', '[]', 1, 60000, '2026-12-01T00:00:00Z')",
  ).run(regId);
  db.prepare("UPDATE course_lectures SET shared_transcript_id = ? WHERE id = ?").run(regId, regId);
  db.prepare(
    "INSERT OR IGNORE INTO shared_lecture_summaries (transcript_id, summary_md, model, prompt_version, created_at) VALUES (?, 'สรุปภูมิภาค', 'test-model', 'v1', '2026-12-01T00:00:00Z')",
  ).run(regId);

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as unknown as { user: { id: string } }).user = { id: asUser };
    next();
  });
  app.use("/api", createApiRouter(db));
  app.use("/api", createTrailRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  if (prevSharedEnv === undefined) delete process.env.SHARED_LECTURE_USERS;
  else process.env.SHARED_LECTURE_USERS = prevSharedEnv;
  server?.close();
  db?.close();
});

function createStudent(programId = programme.id) {
  const id = findOrCreateUser(db, { email: `erec-${++serial}@test` });
  db.prepare(
    "UPDATE user_profiles SET university_id='ru', faculty_id='fac-erec', program_id=?, entry_year='69', curriculum_track='main', curriculum_selections='{}', curriculum_approvals='[]', onboarded=1 WHERE user_id=?",
  ).run(programId, id);
  return id;
}

describe("elective study-readiness signals and API responses", () => {
  it("computes elective categories and suppresses popular_open on compulsory courses", () => {
    expect(isElectiveCategory("FREE")).toBe(true);
    expect(isElectiveCategory("MAJOR_ELEC")).toBe(true);
    expect(isElectiveCategory("FACULTY_ELEC")).toBe(true);
    expect(isElectiveCategory("OTHER")).toBe(true);
    expect(isElectiveCategory("GE")).toBe(true);
    expect(isElectiveCategory("CORE")).toBe(false);
    expect(isElectiveCategory("MAJOR_REQ")).toBe(false);
    expect(isElectiveCategory("PROFESSIONAL")).toBe(false);

    const userId = createStudent();
    process.env.SHARED_LECTURE_USERS = userId;
    const index = getCourseReadinessIndex(db, userId, "central", NOW);

    expect(courseReadinessFlags(index, "POL1100", "CORE")).toEqual({
      has_summary: false,
      has_practice: false,
      has_ondemand: false,
      popular_open: false,
    });
    expect(courseReadinessFlags(index, "POL1100", "FREE").popular_open).toBe(true);
    expect(courseReadinessFlags(index, "TST9902", "FREE").has_summary).toBe(false);

    const regIndex = getCourseReadinessIndex(db, userId, "regional", NOW);
    expect(courseReadinessFlags(regIndex, "TST9902", "FREE").has_summary).toBe(true);
  });

  it("attaches verified readiness flags to GET /api/term-courses and GET /api/trail/term-plan and gates shared access", async () => {
    const allowedUser = createStudent();
    const blockedUser = createStudent();
    process.env.SHARED_LECTURE_USERS = allowedUser;

    asUser = allowedUser;
    const tcRes = await fetch(`${base}/api/term-courses`);
    expect(tcRes.status).toBe(200);
    const tcBody = await tcRes.json() as { options: Array<{ code: string; category: string; has_summary: boolean; has_practice: boolean; has_ondemand: boolean; popular_open: boolean }> };
    const tcByCode = new Map(tcBody.options.map((o) => [o.code, o]));

    expect(tcByCode.get("POL1100")?.popular_open).toBe(false);
    expect(tcByCode.get("RAM1111")?.popular_open).toBe(true);
    expect(tcByCode.get("PSY1001")).toMatchObject({
      has_summary: true,
      has_practice: true,
      popular_open: true,
    });
    expect(tcByCode.get("MGT1001")).toMatchObject({
      has_summary: true,
      has_practice: true,
      popular_open: true,
    });
    expect(tcByCode.get("HIS1001")).toMatchObject({
      has_ondemand: true,
      popular_open: true,
    });
    expect(tcByCode.get("TST9901")).toMatchObject({
      has_summary: false,
      has_practice: false,
      popular_open: false,
    });

    const planRes = await fetch(`${base}/api/trail/term-plan?term=${encodeURIComponent(FUTURE_TERM)}`);
    expect(planRes.status).toBe(200);
    const planBody = await planRes.json() as { options: Array<{ code: string; has_summary: boolean; has_practice: boolean; has_ondemand: boolean; popular_open: boolean }> };
    const planByCode = new Map(planBody.options.map((o) => [o.code, o]));
    expect(planByCode.get("PSY1001")).toMatchObject({
      has_summary: true,
      has_practice: true,
      popular_open: true,
    });
    expect(planByCode.get("HIS1001")).toMatchObject({
      has_ondemand: true,
      popular_open: true,
    });

    // Unauthorized / App Review user never sees shared summaries or practice banks/mocks
    asUser = blockedUser;
    const blockedTcRes = await fetch(`${base}/api/term-courses`);
    expect(blockedTcRes.status).toBe(200);
    const blockedTcBody = await blockedTcRes.json() as { options: Array<{ code: string; has_summary: boolean; has_practice: boolean; has_ondemand: boolean; popular_open: boolean }> };
    const blockedByCode = new Map(blockedTcBody.options.map((o) => [o.code, o]));
    expect(blockedByCode.get("PSY1001")).toMatchObject({
      has_summary: false,
      has_practice: false,
      popular_open: true,
    });
    expect(blockedByCode.get("MGT1001")).toMatchObject({
      has_summary: false,
      has_practice: false,
      popular_open: true,
    });
    expect(blockedByCode.get("HIS1001")).toMatchObject({
      has_ondemand: true,
      popular_open: true,
    });
  });

  it("supports the legacy BBA path on GET /api/term-courses without error", async () => {
    const legacyUser = createStudent("ru-bba-mgt");
    db.prepare("UPDATE user_profiles SET faculty_id = 'ru-ba', curriculum_track = NULL WHERE user_id = ?").run(legacyUser);
    process.env.SHARED_LECTURE_USERS = legacyUser;
    asUser = legacyUser;
    const res = await fetch(`${base}/api/term-courses`);
    expect(res.status).toBe(200);
    const body = await res.json() as { options: Array<{ code: string; has_summary?: boolean; has_practice?: boolean; has_ondemand?: boolean; popular_open?: boolean }> };
    expect(body.options.length).toBeGreaterThan(0);
    expect(typeof body.options[0].popular_open).toBe("boolean");
    expect(typeof body.options[0].has_summary).toBe("boolean");
  });
});
