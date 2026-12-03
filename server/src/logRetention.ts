/**
 * Server logs are deleted after 90 days (owner 2026-12-02, decision 5), with no root access.
 *
 * On the Mac that hosts the site, launchd writes the server's output to two files that never
 * change name (deploy/com.amsima.termtrail.plist: termtrail.out.log, termtrail.err.log). It opens
 * them for appending (checked with lsof: the descriptors show "AP"), so a file can be emptied while
 * the server keeps writing: the next line lands at the new end, with no gap.
 *
 * trimLogs, run every hour (retention.ts), therefore:
 * - moves what the live files hold into a dated file (termtrail.out.log → termtrail.out.2026-12-07.log)
 *   and empties the live file. The date is the day (in Bangkok) of the EARLIEST moment any of it
 *   could have been written: the previous move (remembered in a hidden marker file,
 *   `.<stem>.rotated`), or, the first time, when the live file was created. Never simply "today":
 *   a live file that has collected for weeks (before this code ran, or while it did not) would
 *   otherwise be dated today and kept 90 more days;
 * - deletes dated files from 89 or more days ago, so no line is kept more than 90 days.
 * Only the live files launchd writes (`*.out.log`, `*.err.log`), their dated copies and the markers
 * are touched. The folder is LOG_DIR (env.ts); without it nothing happens and the server warns at
 * start-up.
 */
import { appendFileSync, readFileSync, readdirSync, statSync, truncateSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bangkokToday } from "./api.js";

/** Lines older than this many days are gone (the policy says 90). */
export const LOG_DAYS = 90;
const DAY = 24 * 60 * 60 * 1000;
/** The live files launchd writes: anything ending .out.log or .err.log, without a date. */
const LIVE = /^(.+\.(?:out|err))\.log$/;
/** A dated copy made here: <stem>.YYYY-MM-DD.log. */
const DATED = /^(.+\.(?:out|err))\.(\d{4}-\d{2}-\d{2})\.log$/;
/** When the live file of <stem> was last emptied (ISO time inside). */
const marker = (dir: string, stem: string) => join(dir, `.${stem}.rotated`);

/** When a file was created (ms), or null where the system cannot say. */
function createdAt(path: string): number | null {
  const born = statSync(path).birthtimeMs;
  return Number.isFinite(born) && born > 0 ? born : null;
}

function lastRotation(dir: string, stem: string): number | null {
  try {
    const at = Date.parse(readFileSync(marker(dir, stem), "utf8").trim());
    return Number.isFinite(at) ? at : null;
  } catch {
    return null;
  }
}

export function trimLogs(dir: string, now = new Date(), opts: { bornAt?: (path: string) => number | null } = {}): { rotated: number; deleted: number } {
  let rotated = 0, deleted = 0;
  const bornAt = opts.bornAt ?? createdAt;
  // A file dated on or before this day holds nothing written before that day, and nothing is kept
  // once that day is 89 days back: every line goes within 90 days of being written.
  const lastToDelete = bangkokToday(new Date(now.getTime() - (LOG_DAYS - 1) * DAY));
  for (const name of readdirSync(dir)) {
    const live = LIVE.exec(name);
    const path = join(dir, name);
    if (!live || !statSync(path).isFile()) continue;
    const stem = live[1]!;
    // The earliest moment anything now in the live file could have been written. Unknown (no marker
    // and a system that does not record when a file was created): date it so it goes at once.
    const since = lastRotation(dir, stem) ?? bornAt(path) ?? now.getTime() - LOG_DAYS * DAY;
    // Read, append and empty in one synchronous step: this process's own output (which is these
    // files) cannot be written in between.
    const data = readFileSync(path);
    if (data.length) {
      appendFileSync(join(dir, `${stem}.${bangkokToday(new Date(Math.min(since, now.getTime())))}.log`), data, { mode: 0o600 });
      truncateSync(path, 0);
      rotated++;
    }
    writeFileSync(marker(dir, stem), now.toISOString(), { mode: 0o600 });
  }
  for (const name of readdirSync(dir)) {
    const dated = DATED.exec(name);
    if (dated && dated[2]! <= lastToDelete) { unlinkSync(join(dir, name)); deleted++; }
  }
  return { rotated, deleted };
}
