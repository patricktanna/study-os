/**
 * Delete account (owner 2026-12-02, decision 1): the whole account and everything of hers goes,
 * she is signed out on every device, and her uploaded files leave the upload folder.
 *
 * ONE helper, deleteAccount(db, userId), is used by every way an account is deleted:
 * - Settings → Delete account (POST /api/account/delete, below);
 * - an account nobody has signed in to for two years (retention.ts);
 * - a request by email, done by the owner with `npm run delete-account` (deleteAccountCli.ts).
 *
 * What stays, and for how long (the /delete-account page and the privacy policy say so):
 * - AI cost records (time, model, purpose, token counts) are unlinked from her (user_id NULL)
 *   and deleted after 90 days with everyone else's (retention.ts);
 * - a SHA-256 of her calendar address, linked to nobody, so a calendar still subscribed to it
 *   empties itself; deleted after 180 days (calendarFeed.ts);
 * - the daily backups of the database, each deleted after 14 days (backup.ts).
 *
 * server/test/accountDelete.test.ts fills every table and checks that nothing of hers is left,
 * not even in the bytes of the database file.
 */
import { Router } from "express";
import { createHmac } from "node:crypto";
import { checkpointTruncate, type DB } from "./db.js";
import { env, isProd } from "./env.js";
import { clearWhatSheMade, materialIdsOf } from "./accountReset.js";
import { isUploadUsed, removeMaterialPageImages, removeUploads, uploadName, uploadsOfUser } from "./uploadFiles.js";
import { SESSION_COOKIE, SESSION_USER } from "./sessionStore.js";
import { recordDeletion } from "./deletionJournal.js";

/**
 * Lists in the server's settings (termtrail.env) that can name an account, by email or by id. The
 * server cannot edit that file, so when a deleted account is still named in one, it keeps a flag
 * (`settings`: the lists' names and a KEYED hash of each entry, never the entries themselves) and
 * warns at every start until the owner has removed them (deploy/set-env.sh; `deleteAccountCli.ts
 * --lists` shows which entries). The flag clears itself once no list names them.
 *
 * The hash is an HMAC keyed with SESSION_SECRET, which lives in termtrail.env and never in the
 * database or its backups: a copy of the database alone cannot be checked against guessed
 * addresses (a plain SHA-256 of an email address can). A flag made with another SESSION_SECRET
 * cannot be checked any more: it is dropped, and the server says so once (check the lists by hand).
 */
export const ENV_LISTS: Record<string, "email" | "id"> = {
  ALLOWED_EMAILS: "email",
  ADMIN_EMAILS: "email",
  SHARED_LECTURE_USERS: "id",
  OWN_COURSES_ONLY_USERS: "id",
};
const STALE_KEY = "maintenance:env-lists-name-deleted";
const entriesOf = (name: string, env: NodeJS.ProcessEnv = process.env) =>
  (env[name] ?? "").split(/[\s,;]+/).map((v) => v.trim()).filter(Boolean).map((v) => (ENV_LISTS[name] === "email" ? v.toLowerCase() : v));
/** The keyed hash of a list entry (never a plain SHA-256: see above). */
export const entryHash = (v: string, secret = env.sessionSecret) => createHmac("sha256", secret).update(`env-list-entry:${v}`).digest("hex");
/** Which key made a flag: a short HMAC of a constant, so a changed SESSION_SECRET is noticed. */
const keyId = (secret = env.sessionSecret) => createHmac("sha256", secret).update("env-list-key").digest("hex").slice(0, 16);

type Stale = { list: string; hash: string; key?: string };
function readStale(db: DB): Stale[] {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(STALE_KEY) as { value: string } | undefined;
  try { return row ? (JSON.parse(row.value) as Stale[]) : []; } catch { return []; }
}
function writeStale(db: DB, stale: Stale[]): void {
  if (stale.length) db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(STALE_KEY, JSON.stringify(stale));
  else db.prepare("DELETE FROM settings WHERE key = ?").run(STALE_KEY);
}

/** Note the lists that still name a deleted account (her email or id). Returns their names. */
export function flagListsNaming(db: DB, who: { id: string; email: string }, env: NodeJS.ProcessEnv = process.env, secret?: string): string[] {
  const found: Stale[] = [];
  for (const [list, kind] of Object.entries(ENV_LISTS)) {
    const value = kind === "email" ? who.email.trim().toLowerCase() : who.id;
    if (value && entriesOf(list, env).includes(value)) found.push({ list, hash: entryHash(value, secret), key: keyId(secret) });
  }
  if (found.length) writeStale(db, [...readStale(db), ...found]);
  return found.map((f) => f.list);
}

/**
 * The flagged entries still in the lists now (resolved ones are forgotten). For the start-up
 * warning, and with `reveal` for the owner's tool (which prints the entries on his own terminal).
 * Flags made with another SESSION_SECRET cannot be checked: they are dropped and counted in
 * `unverifiable` (envListWarning says so once).
 */
export function checkListsNamingDeleted(db: DB, env: NodeJS.ProcessEnv = process.env, secret?: string): { left: { list: string; entry: string }[]; unverifiable: number } {
  const all = readStale(db);
  const key = keyId(secret);
  const stale = all.filter((s) => s.key === key);
  const left = stale.flatMap((s) => entriesOf(s.list, env).filter((v) => entryHash(v, secret) === s.hash).map((entry) => ({ list: s.list, entry, s })));
  const still = stale.filter((s) => left.some((l) => l.s === s));
  if (still.length !== all.length) writeStale(db, still);
  return { left: left.map(({ list, entry }) => ({ list, entry })), unverifiable: all.length - stale.length };
}

export function listsNamingDeleted(db: DB, env: NodeJS.ProcessEnv = process.env, secret?: string): { list: string; entry: string }[] {
  return checkListsNamingDeleted(db, env, secret).left;
}

export function envListWarning(db: DB, env: NodeJS.ProcessEnv = process.env, secret?: string): string | null {
  const { left, unverifiable } = checkListsNamingDeleted(db, env, secret);
  const lostKey = unverifiable
    ? `${unverifiable} reminder(s) that a list in termtrail.env names a DELETED account were made with another SESSION_SECRET and cannot be checked any more: look through ${Object.keys(ENV_LISTS).join(", ")} by hand.`
    : "";
  if (!left.length) return lostKey || null;
  const lists = [...new Set(left.map((l) => l.list))].join(", ");
  return `${left.length} entr${left.length === 1 ? "y" : "ies"} in ${lists} (termtrail.env) name a DELETED account: remove ${left.length === 1 ? "it" : "them"} with deploy/set-env.sh (to see which: deleteAccountCli.ts --lists, docs/DEPLOY_SUBPATH.md).${lostKey ? ` ${lostKey}` : ""}`;
}

/** Tables with a user_id that the catch-all below must not touch, and why. */
const NOT_BY_CATCH_ALL = new Set([
  "enrollments", "passed_courses", // only results.ts reads or writes them (clearResults, in clearWhatSheMade)
  "ai_usage", // the owner's cost log: unlinked from her, not deleted (see above)
]);

/** Every table with a `user_id` column, read from the database itself (so a new table is covered). */
export function tablesWithUserId(db: DB): string[] {
  const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]).map((r) => r.name);
  return tables.filter((t) => (db.prepare(`PRAGMA table_info("${t.replace(/"/g, '""')}")`).all() as { name: string }[]).some((c) => c.name === "user_id"));
}

/**
 * Delete every row of hers, in ONE transaction, and the account itself. Throws (and changes
 * nothing) when there is no such account. Returns her uploaded files that no other row uses,
 * for removeUploads.
 */
export function deleteAccountRows(db: DB, userId: string, opts: { journal?: boolean } = {}): string[] {
  const files = uploadsOfUser(db, userId);
  db.transaction(() => {
    if (!db.prepare("SELECT 1 FROM users WHERE id = ?").get(userId)) throw new Error("no such account");
    // Everything Reset deletes, in the order the foreign keys need (children first), her results
    // and her calendar feed (its address revoked, so subscribed calendars empty themselves).
    clearWhatSheMade(db, userId, opts);
    // What Reset keeps: a payment record, and the owner's AI cost log, which stays unlinked.
    db.prepare("DELETE FROM subscriptions WHERE user_id = ?").run(userId);
    db.prepare("UPDATE ai_usage SET user_id = NULL WHERE user_id = ?").run(userId);
    // Any other table with a user_id (a table added after this was written): her rows too.
    for (const t of tablesWithUserId(db)) {
      if (!NOT_BY_CATCH_ALL.has(t)) db.prepare(`DELETE FROM "${t.replace(/"/g, '""')}" WHERE user_id = ?`).run(userId);
    }
    // Signed out on every device: every stored session that belongs to her.
    db.prepare(`DELETE FROM sessions WHERE ${SESSION_USER} = ?`).run(userId);
    // The account: her email and Google ID (no name or picture is kept). Anything still pointing at it goes by
    // ON DELETE CASCADE (accountDelete.test.ts checks every user_id has it).
    const gone = db.prepare("DELETE FROM users WHERE id = ?").run(userId);
    if (gone.changes !== 1) throw new Error("no such account");
  })();
  return files.filter((p) => { const n = uploadName(p); return !!n && !isUploadUsed(db, n); });
}

/**
 * Delete her account and everything of hers: the rows (deleteAccountRows), then her files from
 * the upload folder (by file name only; anything missed, such as a photo still being saved, is
 * removed by the upload sweep, uploadFiles.ts), then the write-ahead log is emptied so the deleted rows
 * (already overwritten with zeros: secure_delete in db.ts) leave it too.
 */
export async function deleteAccount(
  db: DB,
  userId: string,
  opts: { uploadDir?: string; checkpoint?: boolean; journal?: boolean } = {},
): Promise<{ files: number }> {
  const materials = materialIdsOf(db, userId);
  const email = (db.prepare("SELECT email FROM users WHERE id = ?").pluck().get(userId) as string | undefined) ?? "";
  const files = deleteAccountRows(db, userId, { journal: opts.journal });
  // Done again at start if an older copy of the database brings it back (deletionJournal.ts).
  // `journal: false` (that start itself): nothing is written, her calendar address included.
  if (opts.journal !== false) recordDeletion(userId);
  // Her email or id may still be in a list in the server's settings: flagged, and the server warns.
  const lists = flagListsNaming(db, { id: userId, email });
  if (lists.length) console.warn(`[StudyOS] WARNING: a deleted account is still named in ${lists.join(", ")} (termtrail.env): remove it with deploy/set-env.sh (deleteAccountCli.ts --lists shows which, docs/DEPLOY_SUBPATH.md).`);
  const root = opts.uploadDir ?? env.uploadDir;
  await removeUploads(files, root);
  // Page images a reading of one of her documents left without a row (uploadFiles.ts).
  for (const id of materials) removeMaterialPageImages(root, id);
  if (opts.checkpoint !== false) checkpointTruncate(db);
  return { files: files.length };
}

/** POST /api/account/delete { confirm: true } (signed in): her account, gone; this device signed out. */
export function createAccountDeleteRouter(db: DB): Router {
  const router = Router();
  router.post("/account/delete", async (req, res) => {
    // Only a JSON body with confirm: true (express.json reads nothing else), so no form or link
    // on another site can delete an account.
    if (req.body?.confirm !== true) {
      res.status(400).json({ code: "CONFIRM_REQUIRED", error: "ต้องยืนยันก่อนลบบัญชี" });
      return;
    }
    try {
      await deleteAccount(db, req.user!.id);
    } catch (err) {
      console.error("[StudyOS] account delete failed:", err);
      res.status(500).json({ code: "DELETE_FAILED", error: "ลบบัญชีไม่สำเร็จ ลองใหม่อีกครั้ง" });
      return;
    }
    // No account id or email in the log.
    console.log(`[StudyOS] account deleted ${new Date().toISOString()} (asked in the app)`);
    const done = () => {
      res.clearCookie(SESSION_COOKIE, { path: env.basePath || "/", httpOnly: true, secure: isProd, sameSite: "lax" });
      res.json({ ok: true });
    };
    // Her session row is already gone with the others; this also stops express-session saving it again.
    if (req.session) req.session.destroy(() => done());
    else done();
  });
  return router;
}
