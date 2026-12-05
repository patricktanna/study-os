/**
 * What must stay done even when an older copy of the database comes back (owner 2026-12-02,
 * decisions 1, 2 and 9; docs/DEPLOY_SUBPATH.md "Restoring an older database").
 *
 * Restoring a daily backup (up to 14 days old) or the copy made before the one-time rebuild would
 * bring back every account deleted since (in Settings, by the owner for an email request, or by the
 * 2-year job) and would turn AI back on for a student who withdrew her consent since. It would also
 * forget that she read the privacy notice since, and that the one email about an unread notice went
 * (noticeFollowUp.ts): she would be emailed again, or deleted although she read it. And a calendar
 * address she turned off or replaced since would work again (calendarFeed.ts). So every deletion,
 * every AI withdrawal, every acknowledgement of the notice, every step of that email and every
 * calendar address turned off is also written here, in a small file BESIDE the database (never inside it, which a restore would
 * replace), and at every start the server does them again for any account that is back (index.ts,
 * before it answers anyone). An encrypted copy of this file goes to pat-nas within minutes of each
 * change (deploy/nas-journal.sh, docs/NAS_BACKUP.md), and only its last 7 days leave this Mac (up to
 * 12 while the NAS keeps an older database copy), so a lost disk loses only the last few minutes of it.
 *
 * Each line: what happened, the SHA-256 of the account id, when, and for the notice what the
 * database row holds (the notice version, the text's fingerprint and the language read; the email's
 * state and its two dates). The id is a random UUID: its hash says nothing about anyone without the
 * database it came from. No email, name or anything else. A calendar address turned off carries the
 * SHA-256 of its token instead of an account (what calendar_feeds_revoked keeps), and nothing else.
 * A line is kept JOURNAL_DAYS days (one more than the oldest backup is kept, backup.ts): after that
 * no copy older than it should exist, and the line is dropped (hourly, retention.ts, and at start).
 *
 * The clock alone never decides what a restore may forget: backups are only pruned while the server
 * runs, so after a stop an older copy can still be there. The database records when it was last live
 * (DB_TIME_KEY, written at start and every hour), and at start every line from a day before that is
 * kept and replayed, however old. The file's first line says from when it holds every event
 * (`since <time>`: when it was begun, raised when lines are dropped). A copy older than that, a copy
 * from before this version, or a database whose journal is missing cannot be put right: the start
 * says so and the privacy-notice job (its emails and deletions) waits for the owner (RESTORE_HOLD_KEY,
 * noticeFollowUpCli.ts resume; docs/DEPLOY_SUBPATH.md "Restoring an older database").
 *
 * A line written while the clock was ahead carries a time in the future, and would be kept 15 days
 * from that time, not from when it happened. Once the clock is right again (the hourly job checks it
 * against Cloudflare's, retention.ts), such a line is dated now: never earlier than it happened (it
 * was written before now), and kept 15 days from now, which is sooner than from its wrong time.
 * Dropping it instead would lose what a restore must do again. An AI withdrawal keeps the time it
 * was written beside the new one: her yes in a copy carries a time from the same wrong clock, and the
 * replay compares the two. A first line dated in the future (the
 * journal was begun or trimmed while the clock was ahead) is moved back to now the same way: every
 * event from now on is in the journal. Not while the clock cannot be checked: if it is this clock
 * that is behind, those times are right.
 */
import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import type { DB } from "./db.js";

export const JOURNAL_DAYS = 15;
const DAY = 24 * 60 * 60 * 1000;
/** In the database's `settings`: when this database was last live (start and every hour). A restored copy keeps its own. */
export const DB_TIME_KEY = "journal:database-time";
/** In `settings`: why the privacy-notice job waits for the owner after a restore (cleared by noticeFollowUpCli.ts resume). */
export const RESTORE_HOLD_KEY = "notice:follow-up-restore-hold";

type Kind = "deleted" | "ai-off" | "notice-ack" | "notice-mail" | "feed-off";
const KINDS: readonly string[] = ["deleted", "ai-off", "notice-ack", "notice-mail", "feed-off"];
/**
 * `hash`: the SHA-256 of the account id; for feed-off, of the calendar address's token.
 * `rest`: notice-ack: version, text_sha256, lang; notice-mail: status, sent_at or "-", delete_after or "-";
 * ai-off: nothing, or the time the replay compares her yes with instead of the line's date: once a
 * line written while the clock was ahead is dated now, the time it was written (her yes in the
 * database carries a time from that same clock); or just after the yes it ended, when that yes was
 * stored while the clock was ahead and is dated after the line (recordAiWithdrawal).
 */
type Entry = { kind: Kind; hash: string; at: string; rest: string[] };

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;
/** A time this far after now was written while the clock was ahead (a run takes seconds, never minutes). */
const AHEAD_MS = 10 * 60_000;
const MAIL_STATES = new Set(["sending", "waiting", "sent", "unconfirmed", "unknown", "undeliverable", "kept"]);
/** Is `rest` what a line of this kind carries? Anything else is unreadable, and dropped. */
function restIsValid(kind: Kind, rest: string[]): boolean {
  if (kind === "deleted" || kind === "feed-off") return rest.length === 0;
  if (kind === "ai-off") return rest.length === 0 || (rest.length === 1 && ISO.test(rest[0]!));
  if (kind === "notice-ack") {
    return rest.length === 3 && /^\d{4}-\d{2}-\d{2}$/.test(rest[0]!) && /^[0-9a-f]{64}$/.test(rest[1]!) && (rest[2] === "th" || rest[2] === "en");
  }
  const [status, sentAt, deleteAfter] = rest;
  if (rest.length !== 3 || !MAIL_STATES.has(status!)) return false;
  const date = (v: string) => v === "-" || ISO.test(v);
  return date(sentAt!) && date(deleteAfter!) && (status === "sent") === (sentAt !== "-" && deleteAfter !== "-");
}

let path: string | null = null;
/** Where the journal is: set at start (index.ts). Without it nothing is written (tests, tools). */
export function setJournalPath(next: string | null): void { path = next; }
/** The journal of a database: beside it, never in backups/ (which only holds copies). */
export function journalFile(dbPath: string): string { return join(dirname(dbPath), "deletions.journal"); }

export const hashId = (id: string): string => createHash("sha256").update(id).digest("hex");

/** A journal begun now holds every event from now on (and nothing from before). */
const header = (since: Date | number) => `since ${new Date(since).toISOString()}\n`;

function append(kind: Kind, userId: string, now: Date, rest: string[] = []): void {
  appendLine(kind, hashId(userId), now, rest);
}

function appendLine(kind: Kind, hash: string, now: Date, rest: string[] = []): void {
  if (!path) return;
  try {
    // Gone (deleted while the server runs): begun again, saying from when, so a restore can tell.
    const begin = existsSync(path) ? "" : header(now);
    appendFileSync(path, `${begin}${[kind, hash, now.toISOString(), ...rest].join(" ")}\n`, { mode: 0o600 });
  } catch (err) {
    console.error("[StudyOS] WARNING: could not write the deletions journal (a restore could bring this back):", (err as Error).message);
  }
}

/** An account was deleted (every way: accountDelete.ts). */
export function recordDeletion(userId: string, now = new Date()): void { append("deleted", userId, now); }
/**
 * She said no to AI (aiConsent.ts PUT), or a Reset ended her yes (accountReset.ts), once that is in
 * the database. `endedYes`: the granted_at of the yes it ended. One dated at or after now was stored
 * while the clock was ahead: the line then carries a time just after it, so the replay still undoes
 * that yes in an older copy (with the trade-off replayJournal describes).
 */
export function recordAiWithdrawal(userId: string, now = new Date(), endedYes?: string | null): void {
  const yes = endedYes ? Date.parse(endedYes) : NaN;
  append("ai-off", userId, now, Number.isFinite(yes) && yes >= now.getTime() ? [new Date(yes + 1).toISOString()] : []);
}
/** She acknowledged the privacy notice (privacyNotice.ts ackNotice). */
export function recordNoticeAck(userId: string, ack: { version: string; sha256: string; lang: "th" | "en"; at: Date }): void {
  append("notice-ack", userId, ack.at, [ack.version, ack.sha256, ack.lang]);
}
/** The email about an unread notice changed state, or its date moved (noticeFollowUp.ts). */
export function recordNoticeMail(userId: string, row: { status: string; sentAt?: string | null; deleteAfter?: string | null }, now = new Date()): void {
  append("notice-mail", userId, now, [row.status, row.sentAt ?? "-", row.deleteAfter ?? "-"]);
}
/**
 * A calendar address was turned off or replaced (calendarFeed.ts revokeFeedToken; also on Reset and
 * Delete account). `tokenHash` is the SHA-256 of its token, as calendar_feeds_revoked keeps it.
 */
export function recordFeedOff(tokenHash: string, now = new Date()): void {
  if (/^[0-9a-f]{64}$/.test(tokenHash)) appendLine("feed-off", tokenHash, now);
}

type Journal = { entries: Entry[]; existed: boolean; begun: boolean; since: number; redated: number };

/**
 * The journal's lines from `cut` on (never later than JOURNAL_DAYS ago); older lines and anything
 * unreadable are dropped from the file, and its first line then says from when it holds everything.
 * `begin` (at start): a missing file is begun now, and one from before this version gets its first
 * line (it held at most JOURNAL_DAYS). `existed` and `begun` say how the file was found.
 * `clockChecked` (the hourly job, once this clock agrees with Cloudflare's): lines, and a first
 * line, dated more than AHEAD_MS after now are dated now (`redated` says how many); an ai-off line
 * keeps the time it was written beside it.
 */
function loadJournal(file: string, now: Date, opts: { cut?: number; begin?: boolean; clockChecked?: boolean } = {}): Journal {
  const window = now.getTime() - JOURNAL_DAYS * DAY;
  let text: string;
  try { text = readFileSync(file, "utf8"); } catch {
    if (opts.begin) {
      try { writeFileSync(file, header(now), { mode: 0o600, flag: "wx" }); } catch { /* written meanwhile, or no room: append() says so */ }
    }
    return { entries: [], existed: false, begun: false, since: now.getTime(), redated: 0 };
  }
  const lines = text.split("\n");
  const first = /^since (\S+)$/.exec(lines[0]?.trim() ?? "");
  const begun = !!first && Number.isFinite(Date.parse(first[1]!));
  let since = begun ? Date.parse(first![1]!) : window;
  const oldest = Math.min(opts.cut ?? window, window);
  const ahead = (t: number) => !!opts.clockChecked && t > now.getTime() + AHEAD_MS;
  let redated = 0;
  if (begun && ahead(since)) { since = now.getTime(); redated++; }
  const entries: Entry[] = [];
  let dropped = false;
  for (const line of begun ? lines.slice(1) : lines) {
    const [kind, hash, atText, ...rest] = line.trim().split(" ");
    if (!kind || !KINDS.includes(kind) || !/^[0-9a-f]{64}$/.test(hash ?? "") || !atText) continue;
    if (!restIsValid(kind as Kind, rest)) continue;
    const at = Date.parse(atText);
    if (!Number.isFinite(at)) continue;
    if (ahead(at)) {
      entries.push({ kind: kind as Kind, hash: hash!, at: now.toISOString(), rest: kind === "ai-off" && !rest.length ? [atText] : rest });
      redated++;
    }
    else if (at >= oldest) entries.push({ kind: kind as Kind, hash: hash!, at: atText, rest });
    else dropped = true;
  }
  const after = dropped ? Math.max(since, oldest) : since;
  const kept = `${begun || dropped || opts.begin ? header(after) : ""}${entries.map((e) => `${[e.kind, e.hash, e.at, ...e.rest].join(" ")}\n`).join("")}`;
  if (kept !== text) {
    const temp = `${file}.tmp`;
    writeFileSync(temp, kept, { mode: 0o600 });
    renameSync(temp, file);
  }
  return { entries, existed: true, begun, since, redated };
}

/** The journal's lines still within JOURNAL_DAYS; older lines (and anything unreadable) are dropped from the file. */
export function readJournal(file: string, now = new Date()): Entry[] {
  return loadJournal(file, now).entries;
}

/**
 * The hourly trim (retention.ts): as readJournal, and once the clock is checked against Cloudflare's,
 * lines and a first line dated in the future are dated now. Counts only.
 */
export function trimJournal(file: string, now = new Date(), opts: { clockChecked?: boolean } = {}): { lines: number; redated: number } {
  const j = loadJournal(file, now, { clockChecked: opts.clockChecked });
  return { lines: j.entries.length, redated: j.redated };
}

/** How many lines (the first line counted too) are dated more than AHEAD_MS after now: written while this clock was ahead, or this clock is behind. Reads only. */
export function journalAhead(file: string, now = new Date()): number {
  let text: string;
  try { text = readFileSync(file, "utf8"); } catch { return 0; }
  let n = 0;
  for (const line of text.split("\n")) {
    const words = line.trim().split(" ");
    const at = Date.parse((words[0] === "since" ? words[1] : words[2]) ?? "");
    if (Number.isFinite(at) && at > now.getTime() + AHEAD_MS) n++;
  }
  return n;
}

/** This database is live now (at start and every hour, retention.ts): a copy of it carries the time. */
export function markDatabaseTime(db: DB, now = new Date()): void {
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(DB_TIME_KEY, now.toISOString());
}

/**
 * At start: delete again every account in the journal that exists again, turn AI off again for
 * every student whose yes in the database is older than a withdrawal in the journal, put back every
 * acknowledgement of the notice, put back the latest state of every email about an unread notice
 * (one being sent when the copy was made may have gone: 'unknown', never sent again), and turn off
 * again every calendar address turned off or replaced since. `deleteAccount` is passed in
 * (accountDelete.ts imports this file). Counts only.
 */
export async function replayJournal(
  db: DB,
  file: string,
  deleteAccount: (userId: string) => Promise<unknown>,
  now = new Date(),
): Promise<{ accounts: number; aiOff: number; noticeAcks: number; noticeMails: number; feedsOff: number; held: string | null }> {
  // When was this copy last live? Every line from a day before that is kept and done again, however
  // old by the clock (backups are not pruned while the server is stopped). Everything after it must be
  // in the journal: if the journal begins later, part of it cannot be put right.
  const lastLive = Date.parse((db.prepare("SELECT value FROM settings WHERE key = ?").pluck().get(DB_TIME_KEY) as string | undefined) ?? "");
  const journal = loadJournal(file, now, { cut: Number.isFinite(lastLive) ? lastLive - DAY : -Infinity, begin: true });
  const day = (ms: number) => `${new Date(ms).toISOString().slice(0, 16).replace("T", " ")} UTC`;
  // A copy the journal cannot fully put right: the privacy-notice job waits for the owner. (No time
  // and a journal not begun yet: the first start of this version, nothing to put right.)
  const held = !Number.isFinite(lastLive)
    ? journal.begun ? "this copy of the database is from before the journal beside it was begun, so what was done since may be undone" : null
    : !journal.existed ? "the journal beside the database (deletions.journal) is missing, so what was done since this copy was made may be undone"
    : journal.since > now.getTime() + 10 * 60_000 ? `the journal beside the database begins at ${day(journal.since)}, after this server's time now: this server's clock is wrong, or was when the journal was last trimmed, and lines may have been dropped early. Check the clock; if you did not restore an older database, nothing was lost: fix the clock and run noticeFollowUpCli.ts resume --nothing-restored, which keeps nobody`
    : lastLive < journal.since ? `this copy of the database was last live at ${day(lastLive)}, before the journal beside it begins (${day(journal.since)}), so what was done in between may be undone`
    : null;
  if (held) db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(RESTORE_HOLD_KEY, `${held} (found at the start at ${day(now.getTime())})`);
  const counts = await replayEntries(db, journal.entries, deleteAccount);
  markDatabaseTime(db, now);
  return { ...counts, held };
}

async function replayEntries(
  db: DB,
  entries: Entry[],
  deleteAccount: (userId: string) => Promise<unknown>,
): Promise<{ accounts: number; aiOff: number; noticeAcks: number; noticeMails: number; feedsOff: number }> {
  if (!entries.length) return { accounts: 0, aiOff: 0, noticeAcks: 0, noticeMails: 0, feedsOff: 0 };
  // A calendar address turned off or replaced since: revoked again (it answers an empty calendar, so
  // subscribed apps clear their copy, until REVOKED_FEED_DAYS after it was turned off), and no longer
  // anyone's feed. An address she made after the copy is not in it: she makes a new one. First, so a
  // deleted account's address keeps the time it was really turned off (deleting the account again
  // below then finds no address to turn off).
  let feedsOff = 0;
  const offs = entries.filter((x) => x.kind === "feed-off");
  if (offs.length) {
    const feeds = new Map((db.prepare("SELECT user_id, token FROM calendar_feeds").all() as { user_id: string; token: string }[])
      .map((f) => [hashId(f.token), f.user_id]));
    db.transaction(() => {
      for (const e of offs) {
        db.prepare("INSERT OR IGNORE INTO calendar_feeds_revoked (token_hash, revoked_at) VALUES (?, ?)")
          .run(e.hash, e.at.slice(0, 19).replace("T", " "));
        const owner = feeds.get(e.hash);
        if (owner) feedsOff += db.prepare("DELETE FROM calendar_feeds WHERE user_id = ?").run(owner).changes;
        feeds.delete(e.hash);
      }
    })();
  }
  const ids = new Map((db.prepare("SELECT id FROM users").pluck().all() as string[]).map((id) => [hashId(id), id]));
  let accounts = 0, aiOff = 0;
  for (const e of entries.filter((x) => x.kind === "deleted")) {
    const id = ids.get(e.hash);
    if (!id) continue;
    await deleteAccount(id);
    ids.delete(e.hash);
    accounts++;
  }
  for (const e of entries.filter((x) => x.kind === "ai-off")) {
    const id = ids.get(e.hash);
    if (!id) continue;
    // Only a yes given BEFORE the withdrawal is undone: a yes she gave again afterwards stands.
    // Compared with the time the line was written, by the same clock as her yes: a line written
    // while the clock was ahead and dated now since would otherwise look older than a yes given
    // just before it. (A yes given after the clock was set right, but before that wrong time, is
    // undone too: AI is off for her until she turns it on again, never sent to AI against a no.)
    const at = e.rest[0] ?? e.at;
    const turnedOff = db.prepare(
      `UPDATE ai_consent SET allowed = 0, decided_at = @at, withdrawn_at = @at
       WHERE user_id = @id AND allowed = 1 AND (granted_at IS NULL OR granted_at < @at)`,
    ).run({ id, at }).changes;
    if (turnedOff) {
      db.prepare("INSERT INTO ai_consent_events (user_id, allowed, version, at) SELECT user_id, 0, version, ? FROM ai_consent WHERE user_id = ?").run(at, id);
      aiOff++;
    }
  }
  let noticeAcks = 0, noticeMails = 0;
  db.transaction(() => {
    for (const e of entries.filter((x) => x.kind === "notice-ack")) {
      const id = ids.get(e.hash);
      if (!id) continue;
      const [version, sha256, lang] = e.rest;
      noticeAcks += db.prepare("INSERT OR IGNORE INTO privacy_notice_acks (user_id, version, text_sha256, lang, acked_at) VALUES (?, ?, ?, ?, ?)")
        .run(id, version, sha256, lang, e.at).changes;
      db.prepare("DELETE FROM notice_follow_ups WHERE user_id = ?").run(id);
    }
    // The latest line for each account is its state (the journal is in time order). The more advanced
    // of it and the copy's row wins: no row, then 'waiting', then 'sending', then an outcome, then
    // 'kept' (the owner's resume after a restore: noticeFollowUp.ts resumeFollowUp). An outcome is
    // never changed but to 'kept' (only a delivered email's date, to the later one), and a send that
    // was under way may have gone, so it comes back as 'unknown': never sent again.
    const rank = (s: string | undefined) => (s === undefined ? 0 : s === "waiting" ? 1 : s === "sending" ? 2 : s === "kept" ? 4 : 3);
    const latest = new Map<string, Entry>();
    for (const e of entries) if (e.kind === "notice-mail") latest.set(e.hash, e);
    for (const [hash, e] of latest) {
      const id = ids.get(hash);
      if (!id || db.prepare("SELECT 1 FROM privacy_notice_acks WHERE user_id = ?").get(id)) continue;
      const [state, sentAt, deleteAfter] = e.rest;
      const want = {
        status: state === "sending" ? "unknown" : state!,
        sent: sentAt === "-" ? null : sentAt!,
        after: deleteAfter === "-" ? null : deleteAfter!,
      };
      const row = db.prepare("SELECT status, delete_after FROM notice_follow_ups WHERE user_id = ?").get(id) as
        { status: string; delete_after: string | null } | undefined;
      if (rank(row?.status) === 3 && rank(want.status) === 3) {
        if (row!.status === "sent" && want.status === "sent" && Date.parse(want.after!) > Date.parse(row!.delete_after ?? "")) {
          db.prepare("UPDATE notice_follow_ups SET delete_after = ? WHERE user_id = ? AND status = 'sent'").run(want.after, id);
          noticeMails++;
        }
        continue;
      }
      if (rank(want.status) <= rank(row?.status)) continue;
      db.prepare(
        `INSERT INTO notice_follow_ups (user_id, status, started_at, sent_at, delete_after) VALUES (@id, @status, @at, @sent, @after)
         ON CONFLICT(user_id) DO UPDATE SET status = excluded.status, sent_at = excluded.sent_at, delete_after = excluded.delete_after`,
      ).run({ id, at: e.at, ...want });
      noticeMails++;
    }
  })();
  return { accounts, aiOff, noticeAcks, noticeMails, feedsOff };
}
