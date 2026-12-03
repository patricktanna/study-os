/**
 * Daily SQLite backup into <dataDir>/backups (Phase 9), and how long backups are kept (owner
 * 2026-12-02, decision 9). A backup holds only the live rows (VACUUM INTO), never the file's free
 * space: what was deleted before secure_delete existed, or cleared by a migration (066: the names
 * and Google picture addresses), and is still in the live file until the one-time rebuild runs
 * (dbMaintenance.ts), does not go into a backup. EVERY file in the backups folder is deleted once
 * it is 14 days old, whatever its name (copies made by hand, such as "before-…", included), and of the daily copies
 * only the newest 14 are kept. The privacy policy says a deleted account stays in backups for at
 * most 14 days; this is what makes that true. pruneBackups runs after every backup and every hour
 * (retention.ts), so nothing outlives 14 days.
 */
import { lstatSync, mkdirSync, readdirSync, realpathSync, renameSync, rmSync, unlinkSync } from "node:fs";
import { join, dirname } from "node:path";
import type { DB } from "./db.js";
import { bangkokToday } from "./api.js";

const KEEP = 14;
const PREFIX = "studyos-";
const DAY = 24 * 60 * 60 * 1000;
/** Every file in backups/ goes once it is this old: 14 days less the hour between two checks. */
export const BACKUP_MAX_AGE_MS = KEEP * DAY - 60 * 60 * 1000;
const DAILY = /^studyos-\d{4}-\d{2}-\d{2}\.db$/;

/** Given backup filenames, return the daily copies to delete (oldest beyond `keep`). */
export function filesToPrune(files: string[], keep = KEEP): string[] {
  const backups = files
    .filter((f) => f.startsWith(PREFIX) && f.endsWith(".db"))
    .sort(); // names are date-stamped, so lexical sort = chronological
  return backups.slice(0, Math.max(0, backups.length - keep));
}

const realOrNull = (p: string): string | null => { try { return realpathSync(p); } catch { return null; } };

/**
 * Delete from `backupsDir` (and the folders inside it): every file or link 14 days old or older,
 * by the earlier of its creation and modification times, and the daily copies beyond the newest
 * 14. Links are removed as links (never what they point to); folders are left in place; the live
 * database and its -wal/-shm files are never deleted, even if they were found inside.
 * Returns the paths deleted.
 */
export function pruneBackups(backupsDir: string, now = Date.now(), liveDbPath?: string): string[] {
  const live = new Set(
    liveDbPath ? [liveDbPath, `${liveDbPath}-wal`, `${liveDbPath}-shm`].map(realOrNull).filter((p): p is string => !!p) : [],
  );
  const deleted: string[] = [];
  const remove = (path: string) => {
    try { unlinkSync(path); deleted.push(path); } catch { /* gone already, or not ours to delete */ }
  };
  const walk = (dir: string) => {
    let entries: string[];
    try { entries = readdirSync(dir); } catch { return; }
    for (const name of entries) {
      const path = join(dir, name);
      let st;
      try { st = lstatSync(path); } catch { continue; }
      if (st.isDirectory()) { walk(path); continue; }
      if (!st.isFile() && !st.isSymbolicLink()) continue;
      // A link's own name can go; a real file that IS the live database never.
      if (st.isFile()) {
        const real = realOrNull(path);
        if (real && live.has(real)) continue;
      }
      const born = st.birthtimeMs > 0 ? Math.min(st.birthtimeMs, st.mtimeMs) : st.mtimeMs;
      if (now - born >= BACKUP_MAX_AGE_MS) remove(path);
    }
  };
  walk(backupsDir);
  // The daily copies: at most the newest 14 by date in the name.
  let names: string[] = [];
  try { names = readdirSync(backupsDir).filter((f) => DAILY.test(f)); } catch { /* no folder */ }
  for (const old of filesToPrune(names)) {
    const path = join(backupsDir, old);
    const real = realOrNull(path);
    if (real && live.has(real)) continue;
    if (!deleted.includes(path)) remove(path);
  }
  return deleted;
}

/**
 * Back up the database to <dataDir>/backups/studyos-YYYY-MM-DD.db and prune old ones. The copy is
 * VACUUM INTO: a consistent snapshot of the live rows only. (db.backup() copied every page, free
 * pages included, so leftovers of deleted rows went into the backup.) It is written under a
 * temporary name and renamed when complete, so a failed copy never replaces today's earlier one.
 */
export async function backupNow(db: DB, dbPath: string): Promise<string> {
  const backupsDir = join(dirname(dbPath), "backups");
  mkdirSync(backupsDir, { recursive: true });
  const dest = join(backupsDir, `${PREFIX}${bangkokToday()}.db`);
  const partial = `${dest}.partial`; // not a daily name; deleted at 14 days if ever left behind

  rmSync(partial, { force: true }); // VACUUM INTO writes only to a file that does not exist
  try {
    db.prepare("VACUUM INTO ?").run(partial);
    renameSync(partial, dest);
  } catch (err) {
    rmSync(partial, { force: true });
    throw err;
  }

  pruneBackups(backupsDir, Date.now(), dbPath);
  return dest;
}

/** Run a backup now, then once a day. */
export function scheduleDailyBackups(db: DB, dbPath: string): void {
  const run = () =>
    backupNow(db, dbPath)
      .then((p) => console.log(`[StudyOS] backup written: ${p}`))
      .catch((e) => console.error("[StudyOS] backup failed:", e));
  run();
  setInterval(run, 24 * 60 * 60 * 1000);
}
