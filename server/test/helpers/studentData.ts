/**
 * One student's data in EVERY table a student fills, for the Reset and Delete account tests
 * (accountReset.test.ts, accountDelete.test.ts). Both use this one fill, so a table added here is
 * checked by both; and both read the tables from the database itself, so a new table that the
 * fill does not reach (and that is not listed in SHARED) fails them.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DB } from "../../src/db.js";

/** Tables that hold no student's data: the catalogue, the university's terms, shared lectures… */
export const SHARED = new Set([
  "on_demand_state", "on_demand_entries", "official_study_notes",
  "_migrations", "sqlite_sequence", "app_secrets", "settings", "sessions", "users",
  "courses", "course_groups", "prerequisites", "plan_terms", "class_sessions", "exams",
  "faculties", "programs", "program_credit_requirements", "program_courses", "program_plan_slots", "program_structures",
  "etesting_courses", "etesting_schedule", "fee_structure", "term_offerings", "course_offering_history",
  "course_lectures", "shared_lecture_transcripts", "shared_lecture_summaries",
  "curriculum_programs", "curriculum_minors", "curriculum_global_rules", "regional_term_offerings", "regional_terms", "retake_offerings", "ru_registration_windows",
  "course_mock_papers", "course_mock_sources", "calendar_feeds_revoked", "apple_revocations",
  "site_stat_buckets", "site_stat_errors", "site_stat_gaps", "site_stat_search_misses", "site_stat_crashes", "ai_stat_dimensions",
  "line_support_contacts", "line_support_messages",
]);

export function studentData(db: DB, uploads: string) {
  const count = (t: string) => (db.prepare(`SELECT COUNT(*) AS n FROM "${t}"`).get() as { n: number }).n;
  const tables = () => (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[]).map((r) => r.name);
  const withUserId = () => tables().filter((t) => (db.prepare(`PRAGMA table_info("${t}")`).all() as { name: string }[]).some((c) => c.name === "user_id"));
  const rowsOf = (t: string, u: string) => (db.prepare(`SELECT COUNT(*) AS n FROM "${t}" WHERE user_id = ?`).get(u) as { n: number }).n;
  const counts = () => Object.fromEntries(tables().map((t) => [t, count(t)]));

  /** "table: needle" for every needle found anywhere in any row of any table (blobs read as bytes). */
  const mentions = (needles: string[]) => {
    const hits = new Set<string>();
    for (const t of tables()) {
      for (const row of db.prepare(`SELECT * FROM "${t}"`).all() as Record<string, unknown>[]) {
        const text = Object.values(row).map((v) => (Buffer.isBuffer(v) ? v.toString("latin1") : String(v))).join("\u0000");
        for (const n of needles) if (n && text.includes(n)) hits.add(`${t}: ${n}`);
      }
    }
    return [...hits].sort();
  };

  let sharedQuestion = 0, paper = 0;
  /** Shared rows a student's attempts point at: a shared transcript, its quiz bank, a mock paper. */
  function shared() {
    // Migration-upgrade tests also use this fixture with pre-088 schemas.
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='official_study_notes'").get()) {
      db.prepare("INSERT INTO official_study_notes VALUES ('RAM1111', 'https://www.ru.ac.th/', 'Shared document', ?, 'Edition unspecified', 1, '[]', datetime('now'))").run("a".repeat(64));
    }
    db.prepare("INSERT INTO shared_lecture_transcripts (id, course_code, session_no, source_url, cues, cue_count, duration_ms, collected_at) VALUES (1, 'ACC1101', 1, 'https://example.test/1', '[]', 0, 1000, datetime('now'))").run();
    db.prepare("INSERT INTO shared_lecture_summaries (transcript_id, summary_md, model, prompt_version, created_at) VALUES (1, 'shared', 'm', 'v', datetime('now'))").run();
    const bank = Number(db.prepare("INSERT INTO lecture_quiz_banks (shared_transcript_id, source_hash, generator_model, prompt_version) VALUES (1, 'h', 'deepseek-v4-pro', 'v')").run().lastInsertRowid);
    sharedQuestion = Number(db.prepare("INSERT INTO lecture_quiz_questions (bank_id, slot, stem, options, correct_index, explanation, evidence_ms, evidence_quote, concept) VALUES (?, 1, 's', '[\"a\",\"b\",\"c\",\"d\"]', 0, 'e', 0, 'q', 'c')").run(bank).lastInsertRowid);
    paper = Number(db.prepare("INSERT INTO course_mock_papers (course_code, form_key, version, content_hash, model, duration_min, question_count, questions, receipts) VALUES ('ACC1101', 'A', '1', 'h', 'deepseek-v4-pro', 150, 1, '[{}]', '{}')").run().lastInsertRowid);
  }

  /**
   * One row (and its children) in every table a student fills, for student `u`. `tag` marks her
   * text and file names (`<tag>-photo.jpg`…); `marker` (optional) goes into her own text, so a
   * test can look for it afterwards.
   */
  function fill(u: string, tag: string, marker = `text of ${tag}`) {
    const id = (sql: string, ...args: unknown[]) => Number(db.prepare(sql).run(...args).lastInsertRowid);
    db.prepare("UPDATE user_profiles SET university_id = 'ru', program_id = 'bus-mkt', entry_year = '69', onboarded = 1, trail_target = '2/72', term_reviewed = '2/69', ui_lang = 'en' WHERE user_id = ?").run(u);
    db.prepare("UPDATE notification_settings SET exam_reminder = 0, morning_time = '06:00' WHERE user_id = ?").run(u);
    db.prepare("INSERT INTO user_settings (user_id, key, value) VALUES (?, 'study_hours', '9')").run(u);
    // Her yes to the AI notice (aiConsent.ts): Reset asks her again, Delete removes it.
    db.prepare("INSERT INTO ai_consent (user_id, allowed, version, decided_at, granted_at, age) VALUES (?, 1, 2, datetime('now'), datetime('now'), '20_or_older')").run(u);
    db.prepare("INSERT INTO ai_consent_events (user_id, allowed, version, at, age) VALUES (?, 1, 2, datetime('now'), '20_or_older')").run(u);
    // Her acknowledgement of the privacy notice (privacyNotice.ts): Reset keeps it, Delete removes it.
    db.prepare("INSERT INTO privacy_notice_acks (user_id, version, text_sha256, lang, acked_at) VALUES (?, '2026-12-07', ?, 'th', datetime('now'))").run(u, "a".repeat(64));
    // The record of the email about the notice (noticeFollowUp.ts): Reset keeps it, Delete removes it.
    db.prepare("INSERT INTO notice_follow_ups (user_id, status, started_at, sent_at, delete_after) VALUES (?, 'sent', datetime('now'), datetime('now'), datetime('now', '+30 days'))").run(u);
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'ACC1101')").run(u);
    db.prepare("INSERT INTO enrollments (user_id, course_code, term_id, status, grade) VALUES (?, 'ACC1101', '2/69', 'PASSED', 'A')").run(u);
    db.prepare("INSERT INTO passed_courses (user_id, course_code, grade) VALUES (?, 'RAM1103', 'B')").run(u);
    db.prepare("INSERT INTO my_exams (user_id, term_id, course_code, seat) VALUES (?, '2/69', 'ACC1101', '12')").run(u);
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='retake_exams'").get()) {
      db.prepare("INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus, exam_date, seat, note) VALUES (?, 'ACC1101', '1/69', 'ซ่อม 1/69', 'central', '2027-02-01', '12', ?)").run(u, marker);
      db.prepare("INSERT INTO credit_transfers (user_id, course_code, source_institution, transfer_type, counts_in_gpa, note) VALUES (?, 'RAM1103', ?, 'external', 0, ?)").run(u, marker, marker);
      db.prepare("INSERT INTO credit_exemptions (user_id, category, credits, source_institution, note) VALUES (?, 'GE', 6, ?, ?)").run(u, marker, marker);
    }
    db.prepare("INSERT INTO etesting_bookings (user_id, term_id, course_code, centre, date, period) VALUES (?, '2/69', 'ACC1101', 'central', '2027-01-12', 1)").run(u);
    db.prepare("INSERT INTO calendar_feeds (user_id, token) VALUES (?, ?)").run(u, `token-${tag}-0123456789abcdef`);
    // Notes with photos (one shared by both students' notes, one stored with a path that tries to leave the folder).
    const note = id("INSERT INTO notes (user_id, course_code, created_at, title, raw_text, image_paths, lecture_id) VALUES (?, 'ACC1101', datetime('now'), ?, ?, ?, 1)", u, `note ${tag}`, marker,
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
    db.prepare("INSERT INTO student_lecture_summaries (user_id, lecture_id, summary_md) VALUES (?, 1, ?)").run(u, `mine ${marker}`);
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
    const reminder = id("INSERT INTO reminders (user_id, kind, title, date) VALUES (?, 'todo', ?, '2026-12-01')", u, `do it ${tag}`);
    db.prepare("INSERT INTO reminder_done (reminder_id, date) VALUES (?, '2026-12-01')").run(reminder);
    db.prepare("INSERT INTO reminder_pushes (reminder_id, date) VALUES (?, '2026-12-01')").run(reminder);
    db.prepare("INSERT INTO reminder_sources (user_id, source_key, reminder_id, lang, title, date, time) VALUES (?, 'etesting:2/69:open', ?, 'en', 't', '2026-12-21', '10:00')").run(u, reminder);
    db.prepare("INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth) VALUES (?, ?, 'p', 'a')").run(u, `https://fcm.googleapis.com/fcm/send/${tag}`);
    // Kept by a Reset (KEPT_ON_RESET); deleted (subscriptions) or unlinked (ai_usage) by Delete.
    db.prepare("INSERT INTO subscriptions (user_id, plan, status, price, expires_at) VALUES (?, 'premium', 'active', 99, '2099-01-01')").run(u);
    if (tables().includes("android_beta_signups")) {
      db.prepare("INSERT INTO android_beta_signups (user_id, play_email, status, created_at) VALUES (?, ?, 'pending', datetime('now'))").run(u, `${tag}-beta@gmail.com`);
    }
    if (tables().includes("spot_companion_state")) {
      db.prepare("INSERT INTO spot_companion_state (user_id, points, lifetime_points, updated_at) VALUES (?, 120, 120, datetime('now'))").run(u);
      db.prepare("INSERT INTO spot_point_events (user_id, event_key, kind, points, created_at) VALUES (?, ?, 'starter_study_plan', 100, datetime('now'))").run(u, `starter:study_plan:${tag}`);
    }
    db.prepare("INSERT INTO ai_usage (created_at, model, purpose, user_id) VALUES (datetime('now'), 'm', 'summary', ?)").run(u);
    db.prepare("INSERT INTO ai_reports (user_id, kind, reason, excerpt, created_at) VALUES (?, 'note_summary', 'wrong', ?, datetime('now'))").run(u, `ai text of ${tag}`);
    for (const f of [`${tag}-photo.jpg`, `${tag}-doc.pdf`, `${tag}-page.jpg`, "both.jpg"]) writeFileSync(join(uploads, f), "x");
  }

  return { shared, fill, tables, withUserId, rowsOf, counts, mentions };
}
