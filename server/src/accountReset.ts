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
 */
import { Router } from "express";
import { unlink } from "node:fs/promises";
import { basename, join } from "node:path";
import type { DB } from "./db.js";
import { env } from "./env.js";
import { clearResults } from "./results.js";
import { turnOffCalendarFeed } from "./calendarFeed.js";
import { addStartingRows } from "./auth.js";

/** Tables with a `user_id` that a reset keeps, and why. */
export const KEPT_ON_RESET: Record<string, string> = {
  subscriptions: "a payment record: resetting her study data must not take away what she paid for",
  ai_usage: "the owner's record of AI cost, not something she made",
};

/**
 * Her rows, in an order the foreign keys allow (children first). Each statement takes her id once
 * per `?`. `enrollments` and `passed_courses` are cleared by results.ts, `calendar_feeds` by
 * calendarFeed.ts (which also revokes the address).
 */
const STEPS: string[] = [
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
  "DELETE FROM custom_events WHERE user_id = ?",
  "DELETE FROM my_exams WHERE user_id = ?",
  "DELETE FROM etesting_bookings WHERE user_id = ?",
  "DELETE FROM push_subscriptions WHERE user_id = ?",
  // Her plan and her choices: the courses on her trail, settings, profile (onboarding), notifications.
  "DELETE FROM plan_items WHERE user_id = ?",
  "DELETE FROM user_settings WHERE user_id = ?",
  "DELETE FROM user_profiles WHERE user_id = ?",
  "DELETE FROM notification_settings WHERE user_id = ?",
];

/** The uploaded files of hers (note photos, materials, their page images), as stored: /api/uploads/<name>. */
function uploadedFiles(db: DB, userId: string): string[] {
  const rows = db.prepare(
    `SELECT img.value AS path FROM notes n, json_each(n.image_paths) img WHERE n.user_id = @u AND json_valid(n.image_paths)
     UNION SELECT file_path FROM materials WHERE user_id = @u AND file_path IS NOT NULL
     UNION SELECT p.image_path FROM material_pages p JOIN materials m ON m.id = p.material_id WHERE m.user_id = @u AND p.image_path IS NOT NULL`,
  ).all({ u: userId }) as { path: unknown }[];
  return rows.map((r) => r.path).filter((p): p is string => typeof p === "string" && p.length > 0);
}

/** Still used by a row that stays (another account's note or material)? Then the file stays too. */
function stillUsed(db: DB, path: string): boolean {
  return !!db.prepare(
    `SELECT 1 FROM notes n, json_each(n.image_paths) i WHERE json_valid(n.image_paths) AND i.value = @p
     UNION ALL SELECT 1 FROM materials WHERE file_path = @p
     UNION ALL SELECT 1 FROM material_pages WHERE image_path = @p LIMIT 1`,
  ).get({ p: path });
}

/**
 * Delete everything she made or chose, in one transaction, and give her the starting rows of a
 * new account. Returns the uploaded files that were hers and are no longer used by anyone.
 */
export function resetAccount(db: DB, userId: string): string[] {
  const files = uploadedFiles(db, userId);
  db.transaction(() => {
    for (const sql of STEPS) db.prepare(sql).run(...Array((sql.match(/\?/g) ?? []).length).fill(userId));
    clearResults(db, userId);
    turnOffCalendarFeed(db, userId);
    addStartingRows(db, userId);
  })();
  return files.filter((p) => !stillUsed(db, p));
}

/** Remove the files, by file name only, from the upload folder (never anywhere else). */
export async function removeUploads(paths: string[], root = env.uploadDir): Promise<void> {
  await Promise.allSettled(paths.map((p) => {
    const name = basename(p);
    if (!name || name === "." || name === "..") return Promise.resolve();
    return unlink(join(root, name));
  }));
}

/** POST /api/account/reset { confirm: true } (signed in). */
export function createAccountResetRouter(db: DB): Router {
  const router = Router();
  router.post("/account/reset", async (req, res) => {
    if (req.body?.confirm !== true) return res.status(400).json({ error: "confirm required" });
    const files = resetAccount(db, req.user!.id);
    await removeUploads(files);
    res.json({ ok: true });
  });
  return router;
}
