/**
 * How long things are kept (owner 2026-12-02, decisions 4(f), 5, 6 and 9). The privacy policy
 * quotes RETENTION; these jobs make it true. In production they run a minute after the server
 * starts, then every hour (scheduleRetention, index.ts):
 * - accounts nobody has signed in to for 2 years are deleted, with everything in them
 *   (deleteAccount, the same helper as Settings → Delete account);
 * - AI cost records (ai_usage: time, model, purpose, token counts) are deleted after 90 days;
 * - revoked calendar addresses (a SHA-256 linked to nobody) are deleted after 180 days;
 * - every file in the backups folder is deleted at 14 days, and only 14 daily copies are kept;
 * - server logs are moved into dated files and deleted after 90 days (with LOG_DIR set);
 * - lines of the deletions journal beside the database (a SHA-256 of an account id) are dropped
 *   once JOURNAL_DAYS old, every hour, not only at start (deletionJournal.ts);
 * - uploaded files that no row uses any more are deleted once a day has passed (uploadFiles.ts:
 *   the first day after deploying it only counts), and, once, every picture stored before
 *   pictures were cleaned on arrival loses its hidden details (storedImages.ts).
 * Each job runs on its own, so one that fails does not stop the others. The log line has counts
 * only, never an id, email or name.
 * Before them, every hour, the one-time rebuild of the database file (dbMaintenance.ts) if it has
 * not run yet: skipped at start for lack of disk space, or failed. Until it runs, the file still
 * holds rows deleted before secure_delete (and, after migration 066, the old copies of names and
 * Google picture addresses), so it must not wait for someone to restart the server.
 */
import { join, dirname } from "node:path";
import { checkpointTruncate, type DB } from "./db.js";
import { deleteAccount } from "./accountDelete.js";
import { REVOKED_FEED_DAYS, pruneRevokedFeeds } from "./calendarFeed.js";
import { pruneBackups } from "./backup.js";
import { LOG_DAYS, trimLogs } from "./logRetention.js";
import { SESSION_USER } from "./sessionStore.js";
import { runUploadSweep } from "./uploadFiles.js";
import { cleanStoredImagesOnce } from "./storedImages.js";
import { journalFile, readJournal } from "./deletionJournal.js";
import { vacuumOnce } from "./dbMaintenance.js";

export const RETENTION = {
  aiUsageDays: 90,
  revokedFeedDays: REVOKED_FEED_DAYS,
  unusedAccountYears: 2,
  logDays: LOG_DAYS,
  backupDays: 14,
} as const;

/**
 * The unused-account job pauses when nobody at all has signed in for this many days: then the
 * server's clock is more likely wrong than every student gone, and a wrong clock must not delete
 * every account (uploaded files have no backup). It says so in the log.
 */
export const CLOCK_GUARD_DAYS = 45;
const DAY = 24 * 60 * 60 * 1000;

/** Delete AI cost records older than 90 days (and any whose date cannot be read). Returns how many. */
export function pruneAiUsage(db: DB, now = new Date()): number {
  const cutoff = new Date(now.getTime() - RETENTION.aiUsageDays * DAY).toISOString();
  return db.prepare(
    "DELETE FROM ai_usage WHERE created_at IS NULL OR julianday(created_at) IS NULL OR julianday(created_at) < julianday(?)",
  ).run(cutoff).changes;
}

/**
 * Delete every account whose last sign-in (or, never signed in, its creation) is more than two
 * years ago and that has no session still running. Sign-in is the right measure: the session
 * cookie is set once at sign-in for 30 days and never renewed, so anyone using the app signs in
 * at least every 30 days (findOrCreateUser records each time).
 */
export async function deleteUnusedAccounts(
  db: DB,
  now = new Date(),
  uploadDir?: string,
): Promise<{ deleted: number; skipped?: "clock" }> {
  const newest = (db.prepare("SELECT MAX(julianday(COALESCE(last_login_at, created_at))) - julianday(?) AS ago FROM users").get(now.toISOString()) as { ago: number | null }).ago;
  if (newest === null) return { deleted: 0 };
  if (newest < -CLOCK_GUARD_DAYS) return { deleted: 0, skipped: "clock" };
  const cutoff = new Date(now.getTime());
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - RETENTION.unusedAccountYears);
  const ids = (db.prepare(
    `SELECT u.id FROM users u
     WHERE julianday(COALESCE(u.last_login_at, u.created_at)) < julianday(@cutoff)
       AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.expires > @nowMs AND ${SESSION_USER} = u.id)`,
  ).all({ cutoff: cutoff.toISOString(), nowMs: now.getTime() }) as { id: string }[]).map((r) => r.id);
  let deleted = 0;
  for (const id of ids) {
    try {
      await deleteAccount(db, id, { uploadDir, checkpoint: false });
      deleted++;
    } catch (err) {
      console.error("[StudyOS] retention: an unused account could not be deleted:", err);
    }
  }
  return { deleted };
}

export interface RetentionReport {
  accounts: number;
  aiRecords: number;
  calendarHashes: number;
  backups: number;
  /** Lines of the deletions journal still within JOURNAL_DAYS after this run (older ones were dropped). */
  journalLines: number;
  logFiles: number;
  /** Upload files no row uses: removed (or, on the first day, counted: uploadSweep "first-look"). */
  uploadFiles: number;
  uploadSweep: string;
  /** Pictures stored before the clean-up existed, cleaned this run (once; then always 0). */
  imagesCleaned: number;
  imagesFailed: number;
  clockSkipped: boolean;
  failed: string[];
}

/** Run every retention job once. */
export async function runRetention(
  db: DB,
  opts: { now?: Date; dbPath?: string; uploadDir?: string; logDir?: string } = {},
): Promise<RetentionReport> {
  const now = opts.now ?? new Date();
  const report: RetentionReport = { accounts: 0, aiRecords: 0, calendarHashes: 0, backups: 0, journalLines: 0, logFiles: 0, uploadFiles: 0, uploadSweep: "not run", imagesCleaned: 0, imagesFailed: 0, clockSkipped: false, failed: [] };
  const job = async (name: string, work: () => unknown | Promise<unknown>) => {
    try { await work(); } catch (err) {
      report.failed.push(name);
      console.error(`[StudyOS] retention: ${name} failed:`, err);
    }
  };
  await job("unused accounts", async () => {
    const r = await deleteUnusedAccounts(db, now, opts.uploadDir);
    report.accounts = r.deleted;
    report.clockSkipped = r.skipped === "clock";
  });
  await job("ai records", () => { report.aiRecords = pruneAiUsage(db, now); });
  await job("calendar hashes", () => { report.calendarHashes = pruneRevokedFeeds(db, now); });
  if (opts.dbPath && opts.dbPath !== ":memory:") {
    const dbPath = opts.dbPath;
    await job("backups", () => { report.backups = pruneBackups(join(dirname(dbPath), "backups"), now.getTime(), dbPath).length; });
    // The policy keeps a journal line 15 days: drop older lines now, not only at the next start.
    await job("deletions journal", () => { report.journalLines = readJournal(journalFile(dbPath), now).length; });
  }
  if (opts.logDir) {
    const logDir = opts.logDir;
    await job("logs", () => { report.logFiles = trimLogs(logDir, now).deleted; });
  }
  if (opts.uploadDir) {
    const uploadDir = opts.uploadDir;
    await job("stored images", async () => {
      const r = await cleanStoredImagesOnce(db, uploadDir);
      report.imagesCleaned = r.cleaned;
      report.imagesFailed = r.failed;
    });
    await job("upload files", () => {
      const r = runUploadSweep(db, uploadDir, now);
      report.uploadFiles = r.removed;
      report.uploadSweep = r.mode === "skipped" ? `skipped: ${r.reason}` : r.mode;
      if (r.unregistered?.length) {
        console.warn(`[StudyOS] WARNING: upload files are named in ${r.unregistered.join(", ")}, which uploadFiles.ts does not know: those files were kept. Add the column to UPLOAD_COLUMNS (and to Reset and Delete).`);
      }
    });
  }
  checkpointTruncate(db); // deleted rows (zeroed by secure_delete) leave the -wal file too
  console.log(`[StudyOS] retention ${now.toISOString()}: accounts ${report.accounts}, ai records ${report.aiRecords}, calendar hashes ${report.calendarHashes}, backups ${report.backups}, log files ${report.logFiles}, upload files ${report.uploadFiles} (${report.uploadSweep})${report.imagesCleaned || report.imagesFailed ? `, stored pictures cleaned ${report.imagesCleaned} (could not: ${report.imagesFailed})` : ""}${report.failed.length ? `; FAILED: ${report.failed.join(", ")}` : ""}`);
  if (report.clockSkipped) {
    console.warn(`[StudyOS] WARNING: nobody has signed in for over ${CLOCK_GUARD_DAYS} days, so unused accounts were NOT deleted (is the server's clock right?).`);
  }
  return report;
}

/**
 * The hourly run: the one-time rebuild if it is still to do (one lookup once it has run; it blocks
 * requests while it rebuilds, as it does at start), then every retention job.
 */
export async function runHourly(
  db: DB,
  opts: { now?: Date; dbPath: string; uploadDir?: string; logDir?: string; freeBytes?: (dir: string) => number },
): Promise<RetentionReport> {
  vacuumOnce(db, opts.dbPath, { now: opts.now, freeBytes: opts.freeBytes });
  return runRetention(db, opts);
}

/** In production: run the jobs a minute after start-up, then every hour, never two at once. */
export function scheduleRetention(db: DB, opts: { dbPath: string; uploadDir: string; logDir: string }): void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try { await runHourly(db, opts); }
    catch (err) { console.error("[StudyOS] retention failed:", err); }
    finally { running = false; }
  };
  setTimeout(run, 60_000).unref();
  setInterval(run, 60 * 60 * 1000).unref();
}
