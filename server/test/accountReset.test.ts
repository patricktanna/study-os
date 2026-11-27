/**
 * Reset account (server/src/accountReset.ts): every row she made or chose is gone, her sign-in
 * stays, another student's rows and shared data are untouched, and her uploaded files are removed
 * from the upload folder only.
 *
 * The tables are read from the database itself: a table with a `user_id` that the fill below
 * leaves empty, or any new table the fill does not reach and that is not listed as shared, fails
 * the test, so a new user-owned table cannot be forgotten by the reset.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "account-reset-"));
const uploads = join(root, "uploads");
mkdirSync(uploads);
mkdirSync(join(root, "elsewhere"));
process.env.UPLOAD_DIR = uploads;

const express = (await import("express")).default;
const { openDb } = await import("../src/db.js");
const { seedDatabase } = await import("../src/seed.js");
const { findOrCreateUser } = await import("../src/auth.js");
const { createAccountResetRouter, KEPT_ON_RESET } = await import("../src/accountReset.js");

/** Tables that hold no student's data: the catalogue, the university's terms, shared lectures… */
const SHARED = new Set([
  "_migrations", "sqlite_sequence", "app_secrets", "settings", "sessions", "users",
  "courses", "course_groups", "prerequisites", "plan_terms", "class_sessions", "exams",
  "faculties", "programs", "program_credit_requirements", "program_courses", "program_plan_slots",
  "etesting_courses", "etesting_schedule", "fee_structure", "term_offerings", "course_offering_history",
  "course_lectures", "shared_lecture_transcripts", "shared_lecture_summaries",
  "course_mock_papers", "course_mock_sources", "calendar_feeds_revoked",
]);

type DB = ReturnType<typeof openDb>;
let db: DB, server: Server, base = "", as = "";
let A = "", B = "";

const count = (t: string) => (db.prepare(`SELECT COUNT(*) AS n FROM "${t}"`).get() as { n: number }).n;
const tables = () => (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map((r) => r.name);
const withUserId = () => tables().filter((t) => (db.prepare(`PRAGMA table_info("${t}")`).all() as { name: string }[]).some((c) => c.name === "user_id"));
const rowsOf = (t: string, u: string) => (db.prepare(`SELECT COUNT(*) AS n FROM "${t}" WHERE user_id = ?`).get(u) as { n: number }).n;
const counts = () => Object.fromEntries(tables().map((t) => [t, count(t)]));

let sharedQuestion = 0, paper = 0;
/** Shared rows a student's attempts point at: a shared transcript, its quiz bank, a mock paper. */
function shared() {
  db.prepare("INSERT INTO shared_lecture_transcripts (id, course_code, session_no, source_url, cues, cue_count, duration_ms, collected_at) VALUES (1, 'ACC1101', 1, 'https://example.test/1', '[]', 0, 1000, datetime('now'))").run();
  db.prepare("INSERT INTO shared_lecture_summaries (transcript_id, summary_md, model, prompt_version, created_at) VALUES (1, 'shared', 'm', 'v', datetime('now'))").run();
  const bank = Number(db.prepare("INSERT INTO lecture_quiz_banks (shared_transcript_id, source_hash, generator_model, prompt_version) VALUES (1, 'h', 'deepseek-v4-pro', 'v')").run().lastInsertRowid);
  sharedQuestion = Number(db.prepare("INSERT INTO lecture_quiz_questions (bank_id, slot, stem, options, correct_index, explanation, evidence_ms, evidence_quote, concept) VALUES (?, 1, 's', '[\"a\",\"b\",\"c\",\"d\"]', 0, 'e', 0, 'q', 'c')").run(bank).lastInsertRowid);
  paper = Number(db.prepare("INSERT INTO course_mock_papers (course_code, form_key, version, content_hash, model, duration_min, question_count, questions, receipts) VALUES ('ACC1101', 'A', '1', 'h', 'deepseek-v4-pro', 150, 1, '[{}]', '{}')").run().lastInsertRowid);
}

/** One row (and its children) in every table a student fills, for student `u`. */
function fill(u: string, tag: string) {
  const id = (sql: string, ...args: unknown[]) => Number(db.prepare(sql).run(...args).lastInsertRowid);
  db.prepare("UPDATE user_profiles SET university_id = 'ru', program_id = 'bus-mkt', entry_year = '69', onboarded = 1, trail_target = '2/72', term_reviewed = '2/69', ui_lang = 'en' WHERE user_id = ?").run(u);
  db.prepare("UPDATE notification_settings SET exam_reminder = 0, morning_time = '06:00' WHERE user_id = ?").run(u);
  db.prepare("INSERT INTO user_settings (user_id, key, value) VALUES (?, 'study_hours', '9')").run(u);
  db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'ACC1101')").run(u);
  db.prepare("INSERT INTO enrollments (user_id, course_code, term_id, status, grade) VALUES (?, 'ACC1101', '2/69', 'PASSED', 'A')").run(u);
  db.prepare("INSERT INTO passed_courses (user_id, course_code, grade) VALUES (?, 'RAM1103', 'B')").run(u);
  db.prepare("INSERT INTO my_exams (user_id, term_id, course_code, seat) VALUES (?, '2/69', 'ACC1101', '12')").run(u);
  db.prepare("INSERT INTO etesting_bookings (user_id, term_id, course_code, centre, date, period) VALUES (?, '2/69', 'ACC1101', 'central', '2027-01-12', 1)").run(u);
  db.prepare("INSERT INTO calendar_feeds (user_id, token) VALUES (?, ?)").run(u, `token-${tag}-0123456789abcdef`);
  // Notes with photos (one shared by both students' notes, one stored with a path that tries to leave the folder).
  const note = id("INSERT INTO notes (user_id, course_code, created_at, title, image_paths, lecture_id) VALUES (?, 'ACC1101', datetime('now'), ?, ?, 1)", u, `note ${tag}`,
    JSON.stringify([`/api/uploads/${tag}-photo.jpg`, "/api/uploads/both.jpg", "/api/uploads/../elsewhere/outside.jpg"]));
  db.prepare("INSERT INTO sketch_pages (note_id, image_index) VALUES (?, 0)").run(note);
  const chapter = id("INSERT INTO chapters (user_id, course_code, name, created_at) VALUES (?, 'ACC1101', 'ch', datetime('now'))", u);
  const material = id("INSERT INTO materials (user_id, course_code, filename, file_type, file_path, created_at) VALUES (?, 'ACC1101', 'doc.pdf', 'pdf', ?, datetime('now'))", u, `/api/uploads/${tag}-doc.pdf`);
  db.prepare("INSERT INTO material_pages (material_id, page_num, image_path, created_at) VALUES (?, 1, ?, datetime('now'))").run(material, `/api/uploads/${tag}-page.jpg`);
  db.prepare("INSERT INTO material_chunks (chapter_id, material_id, start_page, end_page, content_text, created_at) VALUES (?, ?, 1, 1, 't', datetime('now'))").run(chapter, material);
  db.prepare("INSERT INTO chapter_mastery (user_id, course_code, chapter_id, updated_at) VALUES (?, 'ACC1101', ?, datetime('now'))").run(u, chapter);
  const question = id("INSERT INTO questions (user_id, note_id, course_code, chapter_id, question) VALUES (?, ?, 'ACC1101', ?, 'q?')", u, note, chapter);
  db.prepare("INSERT INTO attempts (user_id, question_id, created_at) VALUES (?, ?, datetime('now'))").run(u, question);
  const card = id("INSERT INTO flashcards (user_id, question_id, next_review_date) VALUES (?, ?, '2026-12-01')", u, question);
  db.prepare("INSERT INTO review_history (flashcard_id, confidence, old_easiness, new_easiness, old_interval, new_interval, reviewed_at) VALUES (?, 3, 2.5, 2.5, 1, 2, datetime('now'))").run(card);
  db.prepare("INSERT INTO topics (user_id, course_code, name) VALUES (?, 'ACC1101', ?)").run(u, `topic ${tag}`);
  db.prepare("INSERT INTO study_sessions (user_id, course_code, started_at, minutes, kind) VALUES (?, 'ACC1101', datetime('now'), 25, 'read')").run(u);
  const mock = id("INSERT INTO mock_exams (user_id, course_code, created_at, question_ids_json) VALUES (?, 'ACC1101', datetime('now'), '[]')", u);
  db.prepare("INSERT INTO mock_sessions (mock_id, seconds_left, updated_at) VALUES (?, 60, datetime('now'))").run(mock);
  const plan = id("INSERT INTO study_plans (user_id, generated_at, settings_json) VALUES (?, datetime('now'), '{}')", u);
  db.prepare("INSERT INTO study_tasks (plan_id, course_code, date, task_type, chapter_id, description, minutes) VALUES (?, 'ACC1101', '2026-12-01', 'read', ?, 'read', 30)").run(plan, chapter);
  // Lectures: her imported transcript (with a quiz bank made from it), notes, marks, layouts.
  const transcript = id("INSERT INTO lecture_transcripts (user_id, course_code, session_no, source, cues, cue_count, duration_ms) VALUES (?, 'ACC1101', 1, 'ru-vod-subtitle', '[]', 0, 1000)", u);
  const privateBank = id("INSERT INTO lecture_quiz_banks (private_transcript_id, source_hash, generator_model, prompt_version) VALUES (?, 'h', 'deepseek-v4-pro', 'v')", transcript);
  db.prepare("INSERT INTO lecture_quiz_questions (bank_id, slot, stem, options, correct_index, explanation, evidence_ms, evidence_quote, concept) VALUES (?, 1, 's', '[\"a\",\"b\",\"c\",\"d\"]', 0, 'e', 0, 'q', 'c')").run(privateBank);
  db.prepare("INSERT INTO student_lecture_summaries (user_id, lecture_id, summary_md) VALUES (?, 1, 'mine')").run(u);
  db.prepare("INSERT INTO created_lecture_notes (user_id, lecture_id, mode, blocks_json) VALUES (?, 1, 'separate', '[]')").run(u);
  db.prepare("INSERT INTO automatic_lecture_notes (user_id, lecture_id, source_hash, blocks_json) VALUES (?, 1, 'h', '[]')").run(u);
  db.prepare("INSERT INTO lecture_note_layouts (user_id, lecture_id, mode) VALUES (?, 1, 'combined')").run(u);
  db.prepare("INSERT INTO lecture_note_preferences (user_id, mode) VALUES (?, 'combined')").run(u);
  db.prepare("INSERT INTO lecture_annotations (user_id, lecture_id, client_key, quote, prefix, suffix, mark, png, colors) VALUES (?, 1, ?, 'q', '', '', 'underline', x'00', '[]')").run(u, `k-${tag}`);
  const attempt = id("INSERT INTO lecture_quiz_attempts (user_id, course_code, session_no, slot, initial) VALUES (?, 'ACC1101', 1, 1, 1)", u);
  db.prepare("INSERT INTO lecture_quiz_items (attempt_id, question_id, position, option_order) VALUES (?, ?, 1, '[0,1,2,3]')").run(attempt, sharedQuestion);
  db.prepare("INSERT INTO lecture_quiz_item_snapshots (attempt_id, question_id, stem, options, correct_index, explanation, evidence_ms, evidence_quote) VALUES (?, ?, 's', '[\"a\",\"b\",\"c\",\"d\"]', 0, 'e', 0, 'q')").run(attempt, sharedQuestion);
  const now = Date.now();
  db.prepare("INSERT INTO course_mock_attempts (user_id, paper_id, started_ms, deadline_ms) VALUES (?, ?, ?, ?)").run(u, paper, now, now + 9_000_000);
  // Calendar: reminders (done and pushed), the university's reminders, devices.
  // The old events table (copied into reminders by migration 028, kept as a backup) still holds her rows.
  db.prepare("INSERT INTO custom_events (user_id, title, date) VALUES (?, 'shift', '2026-12-01')").run(u);
  const reminder = id("INSERT INTO reminders (user_id, kind, title, date) VALUES (?, 'todo', 'do it', '2026-12-01')", u);
  db.prepare("INSERT INTO reminder_done (reminder_id, date) VALUES (?, '2026-12-01')").run(reminder);
  db.prepare("INSERT INTO reminder_pushes (reminder_id, date) VALUES (?, '2026-12-01')").run(reminder);
  db.prepare("INSERT INTO reminder_sources (user_id, source_key, reminder_id, lang, title, date, time) VALUES (?, 'etesting:2/69:open', ?, 'en', 't', '2026-12-21', '10:00')").run(u, reminder);
  db.prepare("INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES (?, ?, 'p', 'a')").run(u, `https://fcm.googleapis.com/fcm/send/${tag}`);
  // Kept on purpose (KEPT_ON_RESET).
  db.prepare("INSERT INTO subscriptions (user_id, plan, status, price, expires_at) VALUES (?, 'premium', 'active', 99, '2099-01-01')").run(u);
  db.prepare("INSERT INTO ai_usage (created_at, model, purpose, user_id) VALUES (datetime('now'), 'm', 'summary', ?)").run(u);
  for (const f of [`${tag}-photo.jpg`, `${tag}-doc.pdf`, `${tag}-page.jpg`, "both.jpg"]) writeFileSync(join(uploads, f), "x");
}

let before: Record<string, number>, filled: Record<string, number>;
beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  A = findOrCreateUser(db, { email: "a@example.com", name: "A", avatar: "", googleId: "google-a" });
  B = findOrCreateUser(db, { email: "b@example.com", name: "B", avatar: "" });
  db.prepare("INSERT INTO sessions (sid, data, expires) VALUES ('sid-a', ?, ?)").run(JSON.stringify({ passport: { user: A } }), Date.now() + 86_400_000);
  writeFileSync(join(root, "elsewhere", "outside.jpg"), "keep me");
  shared();
  fill(B, "b");
  before = counts();
  fill(A, "a");
  filled = counts();
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: { id: string } }).user = { id: as }; next(); });
  app.use("/api", createAccountResetRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => server?.close());

const reset = (body: unknown) => fetch(`${base}/account/reset`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

describe("the fill reaches every student table", () => {
  it("puts a row for her in every table with a user_id", () => {
    const empty = withUserId().filter((t) => rowsOf(t, A) === 0);
    expect(empty).toEqual([]);
  });
  it("adds rows to every table that is not shared (a new table must be added here and to the reset)", () => {
    const untouched = tables().filter((t) => filled[t] === before[t] && !SHARED.has(t));
    // Her profile and notification rows exist from sign-up: the fill changes them instead.
    expect(untouched.sort()).toEqual(["notification_settings", "user_profiles"]);
  });
  it("lists only real tables with a user_id as kept", () => {
    for (const t of Object.keys(KEPT_ON_RESET)) expect(withUserId()).toContain(t);
  });
});

describe("resetting the account", () => {
  it("needs the confirmation in the request", async () => {
    as = A;
    expect((await reset({})).status).toBe(400);
    expect(rowsOf("notes", A)).toBe(1);
  });

  it("empties every table of hers, leaves the other student's rows, and starts her again", async () => {
    as = A;
    const r = await reset({ confirm: true });
    expect(r.status).toBe(200);
    const after = counts();
    for (const t of withUserId()) {
      if (t in KEPT_ON_RESET) expect(rowsOf(t, A), t).toBe(1);
      else if (t === "user_profiles" || t === "notification_settings") expect(rowsOf(t, A), t).toBe(1);
      else expect(rowsOf(t, A), t).toBe(0);
    }
    // Every table is back to what it held before her rows went in: no child row of hers is left,
    // and nothing of the other student's or shared went. Kept tables keep hers; the feed's address is revoked.
    for (const t of tables()) {
      const expected = t in KEPT_ON_RESET ? filled[t] : t === "calendar_feeds_revoked" ? before[t] + 1 : before[t];
      expect(after[t], t).toBe(expected);
    }
    for (const t of withUserId()) expect(rowsOf(t, B), t).toBeGreaterThan(0);
  });

  it("gives her a profile of a brand-new account, so onboarding starts again", () => {
    const fresh = findOrCreateUser(db, { email: "new@example.com", name: "N", avatar: "" });
    const profile = (u: string) => db.prepare("SELECT faculty_id, program_id, entry_year, target_years, onboarded, entry_term, university_id, trail_target, trail_summers, trail_max, term_reviewed, ui_lang FROM user_profiles WHERE user_id = ?").get(u);
    const notify = (u: string) => db.prepare("SELECT daily_schedule, before_class, before_class_min, exam_reminder, review_reminder, morning_time, push_token FROM notification_settings WHERE user_id = ?").get(u);
    expect(profile(A)).toEqual(profile(fresh));
    expect((profile(A) as { onboarded: number }).onboarded).toBe(0);
    expect(notify(A)).toEqual(notify(fresh));
  });

  it("keeps her sign-in: the same users row, Google link and session", () => {
    expect(db.prepare("SELECT email, google_id FROM users WHERE id = ?").get(A)).toEqual({ email: "a@example.com", google_id: "google-a" });
    expect(db.prepare("SELECT sid FROM sessions WHERE sid = 'sid-a'").get()).toEqual({ sid: "sid-a" });
  });

  it("revokes her calendar address the way Turn off does", () => {
    const hashes = db.prepare("SELECT token_hash FROM calendar_feeds_revoked").all() as { token_hash: string }[];
    expect(hashes.length).toBe(1);
    expect(db.prepare("SELECT 1 FROM calendar_feeds WHERE user_id = ?").get(B)).toBeTruthy();
  });

  it("removes her uploaded files from the upload folder only, and keeps files another note uses", () => {
    for (const f of ["a-photo.jpg", "a-doc.pdf", "a-page.jpg"]) expect(existsSync(join(uploads, f)), f).toBe(false);
    for (const f of ["b-photo.jpg", "b-doc.pdf", "b-page.jpg", "both.jpg"]) expect(existsSync(join(uploads, f)), f).toBe(true);
    expect(existsSync(join(root, "elsewhere", "outside.jpg"))).toBe(true);
  });

  it("can be done again on an account that is already new", async () => {
    as = A;
    expect((await reset({ confirm: true })).status).toBe(200);
    expect(rowsOf("user_profiles", A)).toBe(1);
  });
});
