/**
 * What must stay done even when an older copy of the database comes back (owner 2026-12-02,
 * decisions 1, 2 and 9; docs/DEPLOY_SUBPATH.md "Restoring an older database").
 *
 * Restoring a daily backup (up to 14 days old) or the copy made before the one-time rebuild would
 * bring back every account deleted since (in Settings, by the owner for an email request, or by the
 * 2-year job) and would turn AI back on for a student who withdrew her consent since. So every
 * deletion and every AI withdrawal is also written here, in a small file BESIDE the database (never
 * inside it, which a restore would replace), and at every start the server does them again for any
 * account that is back (index.ts, before it answers anyone).
 *
 * Each line: what happened, the SHA-256 of the account id, when. The id is a random UUID: its hash
 * says nothing about anyone without the database it came from. No email, name or anything else.
 * A line is kept JOURNAL_DAYS days (one more than the oldest backup is kept, backup.ts): after that
 * no copy older than it can exist, and the line is dropped.
 */
import { appendFileSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import type { DB } from "./db.js";

export const JOURNAL_DAYS = 15;
const DAY = 24 * 60 * 60 * 1000;

type Kind = "deleted" | "ai-off";
type Entry = { kind: Kind; hash: string; at: string };

let path: string | null = null;
/** Where the journal is: set at start (index.ts). Without it nothing is written (tests, tools). */
export function setJournalPath(next: string | null): void { path = next; }
/** The journal of a database: beside it, never in backups/ (which only holds copies). */
export function journalFile(dbPath: string): string { return join(dirname(dbPath), "deletions.journal"); }

export const hashId = (id: string): string => createHash("sha256").update(id).digest("hex");

function append(kind: Kind, userId: string, now: Date): void {
  if (!path) return;
  try {
    appendFileSync(path, `${kind} ${hashId(userId)} ${now.toISOString()}\n`, { mode: 0o600 });
  } catch (err) {
    console.error("[StudyOS] WARNING: could not write the deletions journal (a restore could bring this back):", (err as Error).message);
  }
}

/** An account was deleted (every way: accountDelete.ts). */
export function recordDeletion(userId: string, now = new Date()): void { append("deleted", userId, now); }
/** She said no to AI (aiConsent.ts PUT). */
export function recordAiWithdrawal(userId: string, now = new Date()): void { append("ai-off", userId, now); }

/** The journal's lines still within JOURNAL_DAYS; older lines (and anything unreadable) are dropped from the file. */
export function readJournal(file: string, now = new Date()): Entry[] {
  let text = "";
  try { text = readFileSync(file, "utf8"); } catch { return []; }
  const oldest = now.getTime() - JOURNAL_DAYS * DAY;
  const entries: Entry[] = [];
  for (const line of text.split("\n")) {
    const m = /^(deleted|ai-off) ([0-9a-f]{64}) (\S+)$/.exec(line.trim());
    if (!m) continue;
    const at = Date.parse(m[3]!);
    if (Number.isFinite(at) && at >= oldest) entries.push({ kind: m[1] as Kind, hash: m[2]!, at: m[3]! });
  }
  const kept = entries.map((e) => `${e.kind} ${e.hash} ${e.at}\n`).join("");
  if (kept !== text) {
    const temp = `${file}.tmp`;
    writeFileSync(temp, kept, { mode: 0o600 });
    renameSync(temp, file);
  }
  return entries;
}

/**
 * At start: delete again every account in the journal that exists again, and turn AI off again for
 * every student whose yes in the database is older than a withdrawal in the journal. `deleteAccount`
 * is passed in (accountDelete.ts imports this file). Counts only.
 */
export async function replayJournal(
  db: DB,
  file: string,
  deleteAccount: (userId: string) => Promise<unknown>,
  now = new Date(),
): Promise<{ accounts: number; aiOff: number }> {
  const entries = readJournal(file, now);
  if (!entries.length) return { accounts: 0, aiOff: 0 };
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
    const turnedOff = db.prepare(
      `UPDATE ai_consent SET allowed = 0, decided_at = @at, withdrawn_at = @at
       WHERE user_id = @id AND allowed = 1 AND (granted_at IS NULL OR granted_at < @at)`,
    ).run({ id, at: e.at }).changes;
    if (turnedOff) {
      db.prepare("INSERT INTO ai_consent_events (user_id, allowed, version, at) SELECT user_id, 0, version, ? FROM ai_consent WHERE user_id = ?").run(e.at, id);
      aiOff++;
    }
  }
  return { accounts, aiOff };
}
