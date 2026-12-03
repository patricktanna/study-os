/**
 * "Report this AI result" (store launch, D19; Google Play's policy on AI-generated content): a
 * student flags an AI summary, reading, question or marking she thinks is wrong or harmful. What is
 * kept (migration 069): which kind of AI output, why, the AI text she saw (at most 2000 characters:
 * the output may change later), her optional comment and a reference to where it was, with her
 * account. Nothing goes to AI. The owner reads and closes reports with `npm run ai-reports`
 * (aiReportsCli.ts). Kept until closed, and at most 180 days. Reset and Delete account remove hers;
 * her copy of her data includes them.
 *
 * OFF until AI_REPORTS=on (storeConfig.ts): until then the route answers 404 and the button is not
 * shown, so nothing of this kind is stored before the privacy policy describes it.
 */
import { Router } from "express";
import { z } from "zod";
import type { DB } from "./db.js";
import { aiReportsOn } from "./storeConfig.js";

export const AI_REPORT_KINDS = [
  "note_summary", "note_reading", "quiz_question", "quiz_marking", "course_summary",
  "chapter_suggestion", "document_reading", "lecture_summary", "lecture_notes", "ink_reading",
  "lecture_quiz", "mock_question",
] as const;
export const AI_REPORT_REASONS = ["wrong", "harmful", "other"] as const;

/** Reports are deleted after this many days, closed or not. */
export const AI_REPORT_DAYS = 180;
/** At most this many reports per account in 24 hours. */
export const AI_REPORTS_PER_DAY = 20;

const DAY_MS = 24 * 60 * 60 * 1000;

const Report = z.object({
  kind: z.enum(AI_REPORT_KINDS),
  reason: z.enum(AI_REPORT_REASONS),
  excerpt: z.string().min(1).max(2000),
  comment: z.string().max(1000).nullish(),
  ref: z.string().regex(/^[a-z]+:[A-Za-z0-9:_.-]{1,90}$/).nullish(),
});

/** Delete reports older than 180 days. Returns how many. */
export function pruneAiReports(db: DB, now: Date = new Date()): number {
  const oldest = new Date(now.getTime() - AI_REPORT_DAYS * DAY_MS).toISOString();
  return db.prepare("DELETE FROM ai_reports WHERE created_at < ?").run(oldest).changes;
}

/** Every open report, oldest first, without whose it is (for the owner's tool). */
export function listAiReports(db: DB): { id: number; created_at: string; kind: string; reason: string; excerpt: string; comment: string | null; ref: string | null }[] {
  return db.prepare("SELECT id, created_at, kind, reason, excerpt, comment, ref FROM ai_reports ORDER BY id").all() as ReturnType<typeof listAiReports>;
}

/** Close (delete) one report. */
export function closeAiReport(db: DB, id: number): boolean {
  return db.prepare("DELETE FROM ai_reports WHERE id = ?").run(id).changes === 1;
}

/** POST /ai/reports (signed in, behind the privacy notice). With `prune`: the 180-day clean-up every hour. */
export function createAiReportsRouter(db: DB, opts: { prune?: boolean } = {}): Router {
  const router = Router();
  if (opts.prune) {
    const prune = () => {
      try { pruneAiReports(db); } catch { console.error("[StudyOS] AI reports: the 180-day clean-up failed (tried again in an hour)"); }
    };
    prune();
    setInterval(prune, 60 * 60 * 1000).unref();
  }
  router.post("/ai/reports", (req, res) => {
    if (!aiReportsOn()) return res.status(404).json({ error: "ไม่พบ", code: "NOT_FOUND" });
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: "กรุณาเข้าสู่ระบบ", code: "UNAUTHENTICATED" });
    const parsed = Report.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "รายงานไม่ถูกต้อง", code: "BAD_REQUEST" });
    const now = Date.now();
    const recent = db.prepare("SELECT COUNT(*) FROM ai_reports WHERE user_id = ? AND created_at > ?").pluck()
      .get(userId, new Date(now - DAY_MS).toISOString()) as number;
    if (recent >= AI_REPORTS_PER_DAY) return res.status(429).json({ error: "รายงานครบจำนวนสำหรับวันนี้แล้ว ลองใหม่พรุ่งนี้", code: "TOO_MANY" });
    const { kind, reason, excerpt, comment, ref } = parsed.data;
    db.prepare("INSERT INTO ai_reports (user_id, kind, reason, excerpt, comment, ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(userId, kind, reason, excerpt, comment?.trim() ? comment : null, ref ?? null, new Date(now).toISOString());
    // No account id, kind or text in the log.
    console.log(`[StudyOS] AI result reported ${new Date(now).toISOString()}`);
    res.status(201).json({ ok: true });
  });
  return router;
}
