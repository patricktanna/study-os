/**
 * Deleting an account asked for by EMAIL (owner 2026-12-02, decision 1: someone who cannot sign
 * in writes to hello@termtrail.com from the address she signed in with; done within 30 days).
 * The owner runs this on the Mac that hosts the site, with the server still running:
 *
 *   cd ~/termtrail/app/server
 *   /opt/homebrew/bin/node --env-file=$HOME/termtrail/termtrail.env ../node_modules/tsx/dist/cli.mjs src/deleteAccountCli.ts someone@example.com
 *
 * It lists every account with that address (capitals ignored: older accounts may differ only in
 * capitals), with counts only, never content; asks for the address to be typed again; then deletes
 * each with deleteAccount, the same helper as Settings → Delete account. There is deliberately no
 * way to skip the question. It never changes the database's structure: a database the server has
 * not updated yet is refused.
 */
import Database from "better-sqlite3";
import { createInterface } from "node:readline/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { env } from "./env.js";
import { pendingMigrations, type DB } from "./db.js";
import { deleteAccount, listsNamingDeleted } from "./accountDelete.js";
import { allowedEmails } from "./allowlist.js";
import { journalFile, setJournalPath } from "./deletionJournal.js";

const day = (iso: string | null) => (iso ? String(iso).slice(0, 10) : "never");

/**
 * `--lists`: the entries in the server's settings lists (ALLOWED_EMAILS…) that name an account deleted
 * since (in the app, by this tool or by the 2-year job). Printed on the owner's own terminal only;
 * the server's log never names them.
 */
export function runListCheck(db: DB, print: (line: string) => void): number {
  const left = listsNamingDeleted(db);
  if (!left.length) { print("No list in termtrail.env names a deleted account."); return 0; }
  print("Remove these with bash ~/termtrail/app/deploy/set-env.sh <NAME> (type the list without them):");
  for (const { list, entry } of left) print(`- ${list}: ${entry}`);
  return 1;
}

export async function runDeleteAccount(opts: {
  db: DB;
  email: string;
  ask: (question: string) => Promise<string>;
  print: (line: string) => void;
  uploadDir?: string;
}): Promise<number> {
  const { db, print } = opts;
  const email = (opts.email ?? "").trim();
  if (!email || !email.includes("@")) {
    print("Usage: deleteAccountCli.ts <the address the person signed in with>");
    return 2;
  }
  const missing = pendingMigrations(db);
  if (missing.length) {
    print(`This database is missing ${missing.length} update(s): update the server first (deploy/update.sh). Nothing deleted.`);
    return 1;
  }
  const accounts = db.prepare(
    "SELECT id, created_at, last_login_at FROM users WHERE lower(email) = lower(?) ORDER BY created_at",
  ).all(email) as { id: string; created_at: string | null; last_login_at: string | null }[];
  if (!accounts.length) {
    print("No account uses this address. Nothing deleted.");
    return 1;
  }
  const count = (sql: string, id: string) => (db.prepare(sql).get(id) as { n: number }).n;
  print(`${accounts.length} account(s) use this address:`);
  for (const a of accounts) {
    print(`- ${a.id.slice(0, 8)}…: made ${day(a.created_at)}, last sign-in ${day(a.last_login_at)}, ` +
      `${count("SELECT COUNT(*) AS n FROM notes WHERE user_id = ?", a.id)} notes, ` +
      `${count("SELECT COUNT(*) AS n FROM materials WHERE user_id = ?", a.id)} documents, ` +
      `${count("SELECT COUNT(*) AS n FROM reminders WHERE user_id = ?", a.id)} reminders`);
  }
  const typed = (await opts.ask(`Type the address again to delete ${accounts.length} account(s): `)).trim();
  if (typed.toLowerCase() !== email.toLowerCase()) {
    print("Nothing deleted.");
    return 1;
  }
  let files = 0;
  for (const a of accounts) files += (await deleteAccount(db, a.id, { uploadDir: opts.uploadDir })).files;
  print(`Deleted ${accounts.length} account(s) and ${files} file(s).`);
  // What this tool cannot reach: lists in the server's settings, and services outside the app.
  const ids = new Set(accounts.map((a) => a.id));
  const inList = (name: string) => (process.env[name] ?? "").split(/[\s,;]+/).some((v) => ids.has(v.trim()) || v.trim().toLowerCase() === email.toLowerCase());
  const lists = ["SHARED_LECTURE_USERS", "OWN_COURSES_ONLY_USERS", "ADMIN_EMAILS"].filter(inList);
  if (allowedEmails().has(email.toLowerCase())) lists.unshift("ALLOWED_EMAILS");
  print("Still to do by hand:");
  if (lists.length) print(`- remove the address or account id from ${lists.join(", ")} in ~/termtrail/termtrail.env (bash deploy/set-env.sh <NAME>)`);
  print("- remove the address from TestFlight, the Play Console testers and the Google project's test users, if it is there (the delete page promises it)");
  print("- reply to the person: the account is deleted (within 30 days of the request)");
  return 0;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const db = new Database(env.dbPath, { fileMustExist: true });
  db.pragma("foreign_keys = ON");
  db.pragma("secure_delete = ON");
  // Journalled like every deletion (deletionJournal.ts): a restored backup must not bring her back.
  setJournalPath(journalFile(env.dbPath));
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  (process.argv[2] === "--lists"
    ? Promise.resolve(runListCheck(db, (l) => console.log(l)))
    : runDeleteAccount({ db, email: process.argv[2] ?? "", ask: (q) => rl.question(q), print: (l) => console.log(l), uploadDir: env.uploadDir }))
    .then((code) => { process.exitCode = code; })
    .catch((err) => { console.error(err); process.exitCode = 1; })
    .finally(() => { rl.close(); db.close(); });
}
