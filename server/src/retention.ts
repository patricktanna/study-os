/**
 * How long things are kept (owner 2026-12-02, decisions 4(f), 5, 6 and 9). The privacy policy
 * quotes RETENTION; these jobs make it true. In production they run a minute after the server
 * starts, then every hour (scheduleRetention, index.ts):
 * - accounts nobody has signed in to for 2 years are deleted, with everything in them
 *   (deleteAccount, the same helper as Settings → Delete account);
 * - accounts whose owner never read the privacy notice get one email on day 60 and are deleted after
 *   the date it gives (day 90 at the earliest; noticeFollowUp.ts, which says when it does nothing);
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
import { backupsAhead, pruneBackups } from "./backup.js";
import { LOG_DAYS, trimLogs } from "./logRetention.js";
import { SESSION_USER } from "./sessionStore.js";
import { runUploadSweep } from "./uploadFiles.js";
import { cleanStoredImagesOnce } from "./storedImages.js";
import { journalAhead, journalFile, markDatabaseTime, trimJournal } from "./deletionJournal.js";
import { vacuumOnce } from "./dbMaintenance.js";
import { FOLLOW_UP, runNoticeFollowUp, type FollowUpReport } from "./noticeFollowUp.js";
import { noticeLive } from "./privacyNotice.js";
import { siteProbe, type GoogleSignIn, type ProbeResult, type SiteProbe } from "./siteProbe.js";
import type { Mailer } from "./mail.js";

export const RETENTION = {
  aiUsageDays: 90,
  revokedFeedDays: REVOKED_FEED_DAYS,
  unusedAccountYears: 2,
  logDays: LOG_DAYS,
  backupDays: 14,
  /** An account whose owner never read the privacy notice: one email on this day (noticeFollowUp.ts)... */
  unreadNoticeEmailDay: FOLLOW_UP.emailDay,
  /** ...and deleted after this day, at least FOLLOW_UP.warningDays after the email. */
  unreadNoticeDeleteDay: FOLLOW_UP.deleteDay,
} as const;

/**
 * The jobs that delete accounts (unused for 2 years; never read the privacy notice) pause when nobody
 * at all has signed in for this many days: then the server's clock is more likely wrong than every
 * student gone, and a wrong clock must not delete every account (uploaded files have no backup). It
 * says so in the log.
 */
export const CLOCK_GUARD_DAYS = 45;
const DAY = 24 * 60 * 60 * 1000;

/** Has nobody at all signed in (or been made) for CLOCK_GUARD_DAYS? Then the clock is suspect. False with no accounts. */
export function clockLooksWrong(db: DB, now = new Date()): boolean {
  const newest = (db.prepare("SELECT MAX(julianday(COALESCE(last_login_at, created_at))) - julianday(?) AS ago FROM users").get(now.toISOString()) as { ago: number | null }).ago;
  return newest !== null && newest < -CLOCK_GUARD_DAYS;
}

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
  if (clockLooksWrong(db, now)) return { deleted: 0, skipped: "clock" };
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
  /** Of them (and its first line), dated in the future and dated now, once the clock agreed with Cloudflare's. */
  journalRedated: number;
  /** The journal was left as it was this hour, and the database's time not noted: why. */
  journalSkipped?: string;
  logFiles: number;
  /** Upload files no row uses: removed (or, on the first day, counted: uploadSweep "first-look"). */
  uploadFiles: number;
  uploadSweep: string;
  /** Pictures stored before the clean-up existed, cleaned this run (once; then always 0). */
  imagesCleaned: number;
  imagesFailed: number;
  /** The privacy-notice email and deletion (noticeFollowUp.ts): counts only. */
  notice: FollowUpReport;
  clockSkipped: boolean;
  failed: string[];
}

export interface RetentionOptions {
  now?: Date;
  dbPath?: string;
  uploadDir?: string;
  logDir?: string;
  /** Sends the privacy-notice email (mail.ts); null or missing: none is sent, so none of those accounts is deleted. */
  mailer?: Mailer | null;
  /** The site's address, for the links in that email. */
  appUrl?: string;
  /** NOTICE_FOLLOW_UP=off: no email and no deletion for an unread notice. */
  noticeFollowUpOff?: boolean;
  /** Checks the site from outside and the clock against Cloudflare's (siteProbe.ts); missing: the notice job does nothing. */
  siteProbe?: SiteProbe | null;
  /** What this server's Google sign-in uses (auth.ts googleSignInSettings), for the probe scheduleRetention makes. */
  google?: GoogleSignIn | null;
  /** Why the mail settings could not be used (mail.ts mailerFromEnv's message, never a value): the warnings say so. */
  mailProblem?: string;
  /** Kept by scheduleRetention: no check or run has passed since the server started (noticeFollowUp.ts afterStart). */
  session?: { afterStart: boolean };
}

/** What the privacy-notice job is given, for the hourly run and the checks between. */
function noticeOptions(db: DB, opts: RetentionOptions, now: Date) {
  return {
    now,
    mailer: opts.mailer ?? null,
    appUrl: opts.appUrl ?? "https://termtrail.com",
    live: noticeLive(),
    clockWrong: clockLooksWrong(db, now),
    off: opts.noticeFollowUpOff,
    uploadDir: opts.uploadDir,
    probe: opts.siteProbe ?? null,
    afterStart: opts.session?.afterStart ?? false,
  };
}

/**
 * Between the hourly runs (every FOLLOW_UP.checkMinutes, scheduleRetention): can students reach the
 * site? Time they could not is added to the dates of emails already delivered (noticeFollowUp.ts).
 * No email, no deletion; a line only when dates moved.
 */
export async function runNoticeCheck(db: DB, opts: RetentionOptions = {}): Promise<FollowUpReport> {
  const now = opts.now ?? new Date();
  const report = await runNoticeFollowUp(db, { ...noticeOptions(db, opts, now), check: true });
  if (opts.session && !report.skipped) opts.session.afterStart = false;
  if (report.moved) console.log(`[StudyOS] notice check ${now.toISOString()}: notice dates moved later ${report.moved} (time students could not act)`);
  return report;
}

/** Run every retention job once. */
export async function runRetention(
  db: DB,
  opts: RetentionOptions = {},
): Promise<RetentionReport> {
  const now = opts.now ?? new Date();
  const report: RetentionReport = { accounts: 0, aiRecords: 0, calendarHashes: 0, backups: 0, journalLines: 0, journalRedated: 0, logFiles: 0, uploadFiles: 0, uploadSweep: "not run", imagesCleaned: 0, imagesFailed: 0, notice: { emailed: 0, unconfirmed: 0, undeliverable: 0, unknown: 0, deleted: 0, dueNotSent: 0, notInvited: 0, twins: 0, moved: 0 }, clockSkipped: false, failed: [] };
  // The time now: `now` is when this run began, and a run can take minutes (the notice job's sends).
  const started = Date.now();
  const current = () => new Date(now.getTime() + (Date.now() - started));
  // The site check (siteProbe.ts), at most once a run, measured from the time it is made: the notice
  // job's, and the clock's answer for the backups and the journal.
  const siteCheck = opts.siteProbe ?? null;
  let probeAnswer: Promise<ProbeResult> | null = null;
  const probeOnce: SiteProbe | null = siteCheck ? () => (probeAnswer ??= siteCheck(current())) : null;
  // Does this clock agree with Cloudflare's? "agrees": the check passed its clock step (the sign-in is
  // checked after it); "wrong"; "unchecked": no check, or it stopped before the clock step.
  const clock = async (): Promise<"agrees" | "wrong" | "unchecked"> => {
    if (!probeOnce) return "unchecked";
    try {
      const p = await probeOnce(current());
      return p.ok || p.reason === "sign-in" ? "agrees" : p.reason === "clock" ? "wrong" : "unchecked";
    } catch { return "unchecked"; }
  };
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
  await job("notice follow-up", async () => {
    report.notice = await runNoticeFollowUp(db, { ...noticeOptions(db, opts, now), probe: probeOnce });
    if (opts.session && !report.notice.skipped) opts.session.afterStart = false;
  });
  await job("ai records", () => { report.aiRecords = pruneAiUsage(db, now); });
  await job("calendar hashes", () => { report.calendarHashes = pruneRevokedFeeds(db, now); });
  if (opts.dbPath && opts.dbPath !== ":memory:") {
    const dbPath = opts.dbPath;
    // A copy dated after now is deleted only when this clock agrees with Cloudflare's (the site
    // check passes its clock step): then it was made while the clock was ahead. If it is this clock
    // that is behind, those are the newest copies, and they stay (backup.ts).
    await job("backups", async () => {
      const dir = join(dirname(dbPath), "backups");
      const at = current().getTime();
      const ahead = backupsAhead(dir, at).length;
      const clockChecked = ahead > 0 && await clock() === "agrees";
      report.backups = pruneBackups(dir, at, dbPath, { clockChecked }).length;
      if (ahead && !clockChecked) {
        console.warn(`[StudyOS] WARNING: ${ahead} backup file(s) are dated after this server's time now: kept until the clock can be checked against Cloudflare's (if the clock is behind, they are the newest copies; if it was ahead, they are deleted then; backup.ts).`);
      }
    });
    // The policy keeps a journal line 15 days: drop older lines now, not only at the next start. The
    // database notes that it was live now, so a copy of it says how much the journal must put right.
    // Not while the clock is wrong: ahead, it would drop lines early and date the journal's start in
    // the future, so every later start would look like a restore; behind, it would date the database
    // too early. Wrong: Cloudflare's clock disagrees (asked here whatever the notice job did: it stops
    // before its check when off, held, not started, or Google refuses sign-ins), or the notice job
    // found it reading earlier than its last run; or nobody has signed in for weeks (clockLooksWrong)
    // and the clock cannot be checked. Lines written while the clock was ahead are dated now once it
    // agrees with Cloudflare's again (deletionJournal.ts). Measured from the time the job runs: a
    // line written during this run is not "ahead", and is never dated before it was written.
    await job("deletions journal", async () => {
      const said = report.notice.skipped === "clock" && !report.clockSkipped ? "wrong" : await clock();
      if (said === "wrong" || (said === "unchecked" && report.clockSkipped)) {
        report.journalSkipped = said === "wrong"
          ? "this server's clock disagrees with Cloudflare's"
          : "nobody has signed in for weeks, which looks like a wrong clock, and the clock could not be checked against Cloudflare's";
        console.warn(`[StudyOS] WARNING: the deletions journal was left as it is this hour, and the database's time not noted: ${report.journalSkipped}. Nothing in it is dropped until the clock can be trusted (retention.ts).`);
        return;
      }
      const at = current();
      markDatabaseTime(db, at);
      const file = journalFile(dbPath);
      const ahead = journalAhead(file, at);
      const tidy = trimJournal(file, at, { clockChecked: ahead > 0 && said === "agrees" });
      report.journalLines = tidy.lines;
      report.journalRedated = tidy.redated;
      if (tidy.redated) {
        console.warn(`[StudyOS] WARNING: ${tidy.redated} line(s) of the deletions journal were dated after this server's time now (written while its clock was ahead): dated now, so they are kept 15 days from now, not from their wrong time (deletionJournal.ts).`);
      } else if (ahead) {
        console.warn(`[StudyOS] WARNING: ${ahead} line(s) of the deletions journal are dated after this server's time now: kept as they are until the clock can be checked against Cloudflare's (if it is behind, those times are right; if it was ahead, they are dated now then; deletionJournal.ts).`);
      }
    });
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
  const n = report.notice;
  const noticePart = n.skipped ? `notice follow-up skipped (${n.skipped})`
    : `notice emails ${n.emailed} (queued ${n.unconfirmed}, undeliverable ${n.undeliverable}, unclear ${n.unknown}, due but not sent ${n.dueNotSent}${n.paused ? `, paused: ${n.paused === "owner" ? "until resumed" : "for a day"}` : ""}), notice deletions ${n.deleted}${n.moved ? `, notice dates moved later ${n.moved}` : ""}`;
  console.log(`[StudyOS] retention ${now.toISOString()}: accounts ${report.accounts}, ${noticePart}, ai records ${report.aiRecords}, calendar hashes ${report.calendarHashes}, backups ${report.backups}, log files ${report.logFiles}, upload files ${report.uploadFiles} (${report.uploadSweep})${report.imagesCleaned || report.imagesFailed ? `, stored pictures cleaned ${report.imagesCleaned} (could not: ${report.imagesFailed})` : ""}${report.failed.length ? `; FAILED: ${report.failed.join(", ")}` : ""}`);
  if (n.stoppedBecause) {
    console.warn(`[StudyOS] WARNING: the privacy-notice emails stopped this hour: ${n.stoppedBecause}. ${!n.unknown
      ? "Nothing was sent to that account: it is tried again in a day, the others next hour."
      : n.paused === "owner"
        ? `That email may or may not have gone: it is not sent again, and that account is not deleted by this rule. That was ${FOLLOW_UP.unclearLimit} unclear answers in a row: sending is PAUSED until you resume it (check Cloudflare's Email Sending, then noticeFollowUpCli.ts test and resume; docs/DEPLOY_SUBPATH.md).`
        : "That email may or may not have gone: it is not sent again, that account is not deleted by this rule, and sending pauses for a day."} (noticeFollowUp.ts)`);
  }
  if (n.paused === "owner" && n.dueNotSent && !n.unknown) {
    console.warn(`[StudyOS] WARNING: the privacy-notice emails are paused after ${FOLLOW_UP.unclearLimit} unclear answers in a row; ${n.dueNotSent} accounts are due one. Check Cloudflare's Email Sending, then run noticeFollowUpCli.ts test and resume (docs/DEPLOY_SUBPATH.md). Nobody is deleted for want of an email.`);
  }
  const none = "no privacy-notice email was sent and no account deleted this hour";
  const counts = "the time counts as time students could not act: the dates of emails already sent move later by it";
  if (n.skipped === "clock" && !report.clockSkipped) {
    console.warn(`[StudyOS] WARNING: ${none}: the server's clock looks wrong (${n.detail}). Is the clock right?`);
  }
  if (n.skipped === "unchecked") {
    console.warn(`[StudyOS] WARNING: ${none}: the server's clock could not be checked against Cloudflare's (${n.detail}; siteProbe.ts). The clock may be right; until it can be checked, ${counts}.`);
  }
  if (n.skipped === "unreachable") {
    console.warn(`[StudyOS] WARNING: ${none}: ${n.detail} (siteProbe.ts). Until it does, ${counts}.`);
  }
  if (n.skipped === "sign-in") {
    console.warn(`[StudyOS] WARNING: ${none}: ${n.detail}. Until Google accepts this site's sign-ins again, ${counts}.`);
  }
  if (n.skipped === "held") {
    console.warn(`[StudyOS] WARNING: ${none}: HELD after a restore: ${n.detail}. Check, then run noticeFollowUpCli.ts resume, which keeps every account this copy shows was emailed; before it, run noticeFollowUpCli.ts kept <address> for each address Cloudflare's Email Sending activity shows the notice email was sent to after the copy was made, or that student gets it again (or, if you restored no older database, resume --nothing-restored, which keeps nobody; docs/DEPLOY_SUBPATH.md "Restoring an older database"); until then, ${counts}.`);
  }
  if (n.dueNotSent && !opts.mailer && !n.skipped) {
    console.warn(`[StudyOS] WARNING: ${n.dueNotSent} accounts are due the privacy-notice email, but ${opts.mailProblem
      ? `the mail settings are wrong (${opts.mailProblem})`
      : "no mail is set up (CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_EMAIL_TOKEN)"}: none is sent and none of them is deleted.`);
  }
  if (report.clockSkipped) {
    console.warn(`[StudyOS] WARNING: nobody has signed in for over ${CLOCK_GUARD_DAYS} days, so unused accounts were NOT deleted, and no privacy-notice email was sent or account deleted for it (is the server's clock right?).`);
  }
  return report;
}

/**
 * The hourly run: the one-time rebuild if it is still to do (one lookup once it has run; it blocks
 * requests while it rebuilds, as it does at start), then every retention job.
 */
export async function runHourly(
  db: DB,
  opts: RetentionOptions & { dbPath: string; freeBytes?: (dir: string) => number },
): Promise<RetentionReport> {
  vacuumOnce(db, opts.dbPath, { now: opts.now, freeBytes: opts.freeBytes });
  return runRetention(db, opts);
}

/**
 * In production: run the jobs a minute after start-up, then every hour, never two at once; between
 * them, every FOLLOW_UP.checkMinutes, the privacy-notice check (runNoticeCheck), never during a run.
 * The notice job checks the site from outside first (siteProbe.ts, at the site's own address).
 */
export function scheduleRetention(db: DB, opts: RetentionOptions & { dbPath: string; uploadDir: string; logDir: string }): void {
  let running = false;
  let checking: Promise<unknown> | null = null;
  const jobs = { ...opts, siteProbe: opts.siteProbe ?? siteProbe(opts.appUrl ?? "", opts.google ?? null), session: { afterStart: true } };
  const check = async () => {
    if (running || checking) return;
    checking = runNoticeCheck(db, jobs).catch((err) => console.error("[StudyOS] notice check failed:", err));
    try { await checking; } finally { checking = null; }
  };
  const run = async () => {
    if (running) return;
    running = true;
    try { if (checking) await checking; await runHourly(db, jobs); }
    catch (err) { console.error("[StudyOS] retention failed:", err); }
    finally { running = false; }
  };
  setTimeout(run, 60_000).unref();
  setInterval(run, 60 * 60 * 1000).unref();
  setInterval(check, FOLLOW_UP.checkMinutes * 60_000).unref();
}
