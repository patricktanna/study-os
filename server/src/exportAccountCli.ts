/**
 * A full copy of her data asked for by EMAIL (owner 2026-12-02, decision 10; privacy policy section
 * 7: a JSON file, with her photos and documents, sent by email within 30 days). The owner runs this
 * on the Mac that hosts the site, with the server still running:
 *
 *   cd ~/termtrail/app/server
 *   /opt/homebrew/bin/node --env-file=$HOME/termtrail/termtrail.env ../node_modules/tsx/dist/cli.mjs src/exportAccountCli.ts someone@example.com ~/termtrail/exports/termtrail-export-someone
 *
 * It finds every account with that address (capitals ignored), and writes into a NEW folder:
 * `termtrail-export.json` (exportAccount, accountExport.ts) and `files/` (her uploaded photos and
 * documents as stored). It prints counts only, never content. It only reads the database (opened
 * read-only) and refuses one the server has not updated yet. The folder is a full copy of her data
 * outside the server's deletion and backup rules: the tool says to delete it once it is sent.
 */
import Database from "better-sqlite3";
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { env } from "./env.js";
import { pendingMigrations, type DB } from "./db.js";
import { exportAccount, type AccountExport } from "./accountExport.js";

export const EXPORT_FILE = "termtrail-export.json";

export async function runExportAccount(opts: {
  db: DB;
  email: string;
  outDir: string;
  uploadDir: string;
  print: (line: string) => void;
  now?: Date;
}): Promise<number> {
  const { db, print } = opts;
  const email = (opts.email ?? "").trim();
  if (!email || !email.includes("@") || !opts.outDir) {
    print("Usage: exportAccountCli.ts <the address the person signed in with> <a new folder to write the copy to>");
    return 2;
  }
  const missing = pendingMigrations(db);
  if (missing.length) {
    print(`This database is missing ${missing.length} update(s): update the server first (deploy/update.sh). Nothing written.`);
    return 1;
  }
  const outDir = resolve(opts.outDir);
  if (existsSync(outDir) && (!statSync(outDir).isDirectory() || readdirSync(outDir).length > 0)) {
    print("The folder already exists and is not empty: name a new folder. Nothing written.");
    return 1;
  }
  const ids = db.prepare("SELECT id FROM users WHERE lower(email) = lower(?) ORDER BY created_at").pluck().all(email) as string[];
  if (!ids.length) {
    print("No account uses this address. Nothing written.");
    return 1;
  }
  const accounts: AccountExport[] = ids.map((id) => exportAccount(db, id));
  // Only the owner can read the folder: it holds everything of hers.
  mkdirSync(join(outDir, "files"), { recursive: true, mode: 0o700 });
  let copied = 0;
  const notFound: string[] = [];
  for (const name of new Set(accounts.flatMap((a) => a.files))) {
    const from = join(opts.uploadDir, name);
    if (existsSync(from)) {
      copyFileSync(from, join(outDir, "files", name));
      copied++;
    } else {
      notFound.push(name);
    }
  }
  const copy = {
    about: "A copy of everything Termtrail (termtrail.com) keeps about this account, as asked for under Thailand's Personal Data Protection Act (sections 30 and 31). Photos and documents are in the files folder beside this file, by the names listed under files.",
    made_at: (opts.now ?? new Date()).toISOString(),
    accounts,
  };
  writeFileSync(join(outDir, EXPORT_FILE), JSON.stringify(copy, null, 2), { mode: 0o600 });
  const rows = accounts.reduce((n, a) => n + Object.values(a.tables).reduce((m, r) => m + r.length, 0) + a.results.enrollments.length + a.results.passed_courses.length, 0);
  const tables = new Set(accounts.flatMap((a) => Object.keys(a.tables)));
  print(`Wrote ${accounts.length} account(s): ${rows} row(s) in ${tables.size} table(s), and ${copied} file(s), to ${outDir}`);
  if (notFound.length) print(`${notFound.length} file(s) named in her data are not in the upload folder (listed in the JSON, not copied).`);
  print("Still to do by hand:");
  print(`- send ${EXPORT_FILE} and the files folder to the address she signed in with, within 30 days of the request`);
  print(`- then delete the folder (rm -r "${outDir}"): it is a full copy of her data, outside the server's deletion and backup rules`);
  return 0;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const db = new Database(env.dbPath, { fileMustExist: true, readonly: true });
  runExportAccount({ db, email: process.argv[2] ?? "", outDir: process.argv[3] ?? "", uploadDir: env.uploadDir, print: (l) => console.log(l) })
    .then((code) => { process.exitCode = code; })
    .catch((err) => { console.error(err); process.exitCode = 1; })
    .finally(() => { db.close(); });
}
