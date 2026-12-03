/**
 * The one-time clean-up of the database file (owner 2026-12-02, decision 4(d)). Since openDb turned
 * secure_delete on, a row that is deleted is overwritten with zeros. Rows deleted BEFORE that are
 * still readable in the file's free space until the file is rebuilt, which is what VACUUM does.
 * It runs ONCE, at the first start after this update, before the server answers anyone (and, if
 * it could not run then, at the hourly run: retention.ts runHourly):
 *
 * 1. checks there is room (the copy, the rebuild and its write-ahead log need about three times
 *    the database);
 * 2. makes a copy of the live data in backups/before-vacuum-<time>.db (VACUUM INTO: only live
 *    rows, so the copy carries no old leftovers) and checks that copy; it is deleted after 14 days
 *    like every file in backups/ (backup.ts);
 * 3. rebuilds the file (VACUUM; if it stops half way SQLite undoes it) and empties the
 *    write-ahead log into it;
 * 4. records that it ran in `settings`, with the sizes and the check's answer.
 * If there is no room, or the copy does not check out, or anything fails, nothing is changed, the
 * copy of a try that did not finish is deleted (so the hourly tries cannot fill the disk), and it
 * tries again within the hour and at the next start. Steps for the owner: docs/DEPLOY_SUBPATH.md
 * ("Storage clean-up").
 *
 * It runs after openDb's migrations (index.ts), so what a migration clears is rebuilt out of the
 * file at the same start. Migration 066 (no names or pictures from Google) removes this job's mark,
 * so a database rebuilt before it is rebuilt once more; its triggers remove the mark again whenever
 * an older version (put back by a roll-back) writes a name or picture address, so the next start of
 * this version rebuilds the file again (server/test/noNameOrPhoto.test.ts).
 */
import Database from "better-sqlite3";
import { existsSync, mkdirSync, rmSync, statSync, statfsSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { checkpointTruncate, maintenanceDone, markMaintenance, type DB } from "./db.js";

export const VACUUM_MARK = "vacuum-after-secure-delete-2026-12";
const MB = 1024 * 1024;

export type VacuumResult = "done" | "already" | "in-memory" | "no-space" | "copy-failed" | "failed";

const sizeOf = (path: string) => (existsSync(path) ? statSync(path).size : 0);

type VacuumOpts = { now?: Date; freeBytes?: (dir: string) => number; log?: (line: string) => void };

/** Said whenever it did not run: when it is tried again. */
const AGAIN = "it is tried again within the hour and at the next start";

/**
 * Never stops the server from starting: anything that goes wrong (the database busy, a disk
 * error) is logged, nothing is recorded, and it is tried again (AGAIN). VACUUM itself is all or
 * nothing. Once it has run, a call costs one lookup and answers "already".
 */
export function vacuumOnce(db: DB, dbPath: string, opts: VacuumOpts = {}): VacuumResult {
  const log = opts.log ?? ((line: string) => console.log(line));
  const attempt: Attempt = { copy: null, rebuilt: false };
  try {
    return vacuum(db, dbPath, opts, log, attempt);
  } catch (err) {
    // The database was not rebuilt, so its copy is not needed: a try that keeps failing every
    // hour must not leave a copy each time.
    if (attempt.copy && !attempt.rebuilt) rmSync(attempt.copy, { force: true });
    log(`[StudyOS] one-time database clean-up failed (${(err as Error)?.message ?? "error"}); nothing was recorded, ${AGAIN}`);
    return "failed";
  }
}

type Attempt = { copy: string | null; rebuilt: boolean };

function vacuum(db: DB, dbPath: string, opts: VacuumOpts, log: (line: string) => void, attempt: Attempt): VacuumResult {
  if (dbPath === ":memory:" || !dbPath) return "in-memory";
  if (maintenanceDone(db, VACUUM_MARK)) return "already";
  const dir = dirname(dbPath);
  const before = sizeOf(dbPath) + sizeOf(`${dbPath}-wal`);
  const free = opts.freeBytes ? opts.freeBytes(dir) : (() => { const s = statfsSync(dir); return s.bavail * s.bsize; })();
  const needed = before * 3 + 200 * MB;
  if (free < needed) {
    log(`[StudyOS] one-time database clean-up skipped: ${Math.round(free / MB)} MB free, needs ${Math.round(needed / MB)} MB; ${AGAIN}`);
    return "no-space";
  }
  const backups = join(dir, "backups");
  mkdirSync(backups, { recursive: true });
  const stamp = (opts.now ?? new Date()).toISOString().replace(/[:.]/g, "-");
  const copy = join(backups, `before-vacuum-${stamp}.db`);
  checkpointTruncate(db);
  attempt.copy = copy;
  db.prepare("VACUUM INTO ?").run(copy);
  let copyCheck = "unreadable";
  try {
    const check = new Database(copy, { readonly: true, fileMustExist: true });
    try { copyCheck = String(check.pragma("quick_check", { simple: true })); } finally { check.close(); }
  } catch { /* stays "unreadable" */ }
  if (copyCheck !== "ok") {
    rmSync(copy, { force: true });
    log(`[StudyOS] one-time database clean-up stopped: the copy did not check out (${copyCheck}); nothing was changed, ${AGAIN}`);
    return "copy-failed";
  }
  db.exec("VACUUM");
  attempt.rebuilt = true;
  checkpointTruncate(db);
  const check = String(db.pragma("quick_check", { simple: true }));
  const after = sizeOf(dbPath) + sizeOf(`${dbPath}-wal`);
  markMaintenance(db, VACUUM_MARK, { before, after, copy: basename(copy), quick_check: check }, opts.now);
  checkpointTruncate(db);
  log(`[StudyOS] one-time database clean-up done: ${Math.round(before / MB)} MB -> ${Math.round(after / MB)} MB, copy backups/${basename(copy)}, check ${check}`);
  return "done";
}
