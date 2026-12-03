/**
 * Reset account (Settings → Reset account; asked for by the owner's partner, who tests the app,
 * 2026-11-27): everything the student has made or chosen is deleted, so the account is like a
 * brand-new one and onboarding starts again on the next load. Her sign-in stays: the same `users`
 * row (Google link, plan) and her sessions.
 *
 * Every table with a `user_id` is emptied for her, apart from KEPT_ON_RESET. Rows without a
 * `user_id` go with the row they belong to (by foreign key, or explicitly below). Shared data (the
 * catalogue, term offerings, shared lecture transcripts, summaries and quizzes) is never touched.
 * server/test/accountReset.test.ts reads the tables from the database itself, so a new table with
 * a `user_id` that is not reset here makes it fail.
 *
 * Delete account (accountDelete.ts) starts with the same steps (clearWhatSheMade), then removes
 * what a reset keeps and the account itself.
 */
import { Router } from "express";
import { checkpointTruncate, type DB } from "./db.js";
import { env } from "./env.js";
import { clearResults } from "./results.js";
import { turnOffCalendarFeed } from "./calendarFeed.js";
import { addStartingRows } from "./auth.js";
import { isUploadUsed, removeMaterialPageImages, removeUploads, uploadName, uploadsOfUser } from "./uploadFiles.js";

/** Tables with a `user_id` that a reset keeps, and why. */
export const KEPT_ON_RESET: Record<string, string> = {
  subscriptions: "a payment record: resetting her study data must not take away what she paid for",
  ai_usage: "the owner's record of AI cost, not something she made",
  privacy_notice_acks: "her acknowledgement of the privacy notice (version, language, time): the record of what she was told, kept while the account exists (privacyNotice.ts)",
  ai_consent_events: "every yes and no she gave to the AI notice: the record of the consent behind content already sent to AI, kept while the account exists (aiConsent.ts)",
};

/**
 * Her rows, in an order the foreign keys allow (children first). Each statement takes her id once
 * per `?`. `enrollments` and `passed_courses` are cleared by results.ts, `calendar_feeds` by
 * calendarFeed.ts (which also revokes the address).
 */
export const STEPS: readonly string[] = [
  // Mock exams (old practice mode): a session in progress belongs to its exam.
  "DELETE FROM mock_sessions WHERE mock_id IN (SELECT id FROM mock_exams WHERE user_id = ?)",
  "DELETE FROM mock_exams WHERE user_id = ?",
  // Study plans (their tasks go with them) before the chapters the tasks point at.
  "DELETE FROM study_plans WHERE user_id = ?",
  // Answers and flashcards (review history goes with them) before the questions, then the questions.
  "DELETE FROM attempts WHERE user_id = ? OR question_id IN (SELECT id FROM questions WHERE user_id = ?)",
  "DELETE FROM flashcards WHERE user_id = ? OR question_id IN (SELECT id FROM questions WHERE user_id = ?)",
  "DELETE FROM questions WHERE user_id = ?",
  // Uploaded materials (pages and chunks go with them), mastery, chapters.
  "DELETE FROM chapter_mastery WHERE user_id = ?",
  "DELETE FROM materials WHERE user_id = ?",
  "DELETE FROM chapters WHERE user_id = ?",
  "DELETE FROM topics WHERE user_id = ?",
  "DELETE FROM study_sessions WHERE user_id = ?",
  // Notes (sketch pages go with them) and everything she made on lectures.
  "DELETE FROM notes WHERE user_id = ?",
  "DELETE FROM lecture_annotations WHERE user_id = ?",
  "DELETE FROM created_lecture_notes WHERE user_id = ?",
  "DELETE FROM automatic_lecture_notes WHERE user_id = ?",
  "DELETE FROM lecture_note_layouts WHERE user_id = ?",
  "DELETE FROM lecture_note_preferences WHERE user_id = ?",
  "DELETE FROM student_lecture_summaries WHERE user_id = ?",
  // Her imported transcripts (quiz banks made from them go with them), quiz and mock attempts.
  "DELETE FROM lecture_quiz_attempts WHERE user_id = ?",
  "DELETE FROM lecture_transcripts WHERE user_id = ?",
  "DELETE FROM course_mock_attempts WHERE user_id = ?",
  // Calendar, reminders (done marks and sent pushes go with them), exams, e-Testing, devices.
  "DELETE FROM reminder_sources WHERE user_id = ?",
  "DELETE FROM reminders WHERE user_id = ?",
  "DELETE FROM my_exams WHERE user_id = ?",
  "DELETE FROM etesting_bookings WHERE user_id = ?",
  "DELETE FROM push_subscriptions WHERE user_id = ?",
  // Her plan and her choices: the courses on her trail, settings, profile (onboarding), notifications.
  "DELETE FROM plan_items WHERE user_id = ?",
  "DELETE FROM user_settings WHERE user_id = ?",
  // Her answer to the AI notice (aiConsent.ts): like a new account, she is asked again.
  "DELETE FROM ai_consent WHERE user_id = ?",
  "DELETE FROM user_profiles WHERE user_id = ?",
  "DELETE FROM notification_settings WHERE user_id = ?",
  // What she reported as a wrong or harmful AI result (aiReports.ts).
  "DELETE FROM ai_reports WHERE user_id = ?",
];

/**
 * Everything she made or chose: every STEPS statement, her results (results.ts) and her calendar
 * feed (turned off and its address revoked). Call it inside a transaction. Shared by Reset and
 * Delete account.
 */
export function clearWhatSheMade(db: DB, userId: string): void {
  for (const sql of STEPS) db.prepare(sql).run(...Array((sql.match(/\?/g) ?? []).length).fill(userId));
  clearResults(db, userId);
  turnOffCalendarFeed(db, userId);
}

/**
 * Delete everything she made or chose, in one transaction, and give her the starting rows of a
 * new account. Returns the uploaded files that were hers and are no longer used by anyone.
 */
export function resetAccount(db: DB, userId: string): string[] {
  const files = uploadsOfUser(db, userId);
  db.transaction(() => {
    clearWhatSheMade(db, userId);
    addStartingRows(db, userId);
    // A new generation of her data: offline copies made before the Reset, on any of her devices,
    // are deleted and never shown (accountHeader.ts, client/src/offlineCopy.ts).
    db.prepare("UPDATE users SET data_epoch = data_epoch + 1 WHERE id = ?").run(userId);
  })();
  return files.filter((p) => { const n = uploadName(p); return !!n && !isUploadUsed(db, n); });
}

/** Her documents' ids, for the page images a reading may have left without a row (uploadFiles.ts). */
export function materialIdsOf(db: DB, userId: string): number[] {
  return db.prepare("SELECT id FROM materials WHERE user_id = ?").pluck().all(userId) as number[];
}

/** POST /api/account/reset { confirm: true } (signed in). */
export function createAccountResetRouter(db: DB): Router {
  const router = Router();
  router.post("/account/reset", async (req, res) => {
    if (req.body?.confirm !== true) return res.status(400).json({ error: "confirm required" });
    const materials = materialIdsOf(db, req.user!.id);
    const files = resetAccount(db, req.user!.id);
    await removeUploads(files);
    for (const id of materials) removeMaterialPageImages(env.uploadDir, id);
    checkpointTruncate(db); // the deleted rows leave the -wal file too (secure_delete zeroed them)
    res.json({ ok: true });
  });
  return router;
}
