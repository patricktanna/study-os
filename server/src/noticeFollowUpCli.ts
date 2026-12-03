/**
 * The owner's view of the privacy-notice email and deletion (noticeFollowUp.ts). Run on the Mac that
 * hosts the site, with the server running. `status` only reads the database; `resume` deletes up to
 * three rows of `settings`; `hold` writes one; `kept` writes one row of notice_follow_ups per account
 * with the address; `preview` and `test` do not open it:
 *
 *   cd ~/termtrail/app/server
 *   /opt/homebrew/bin/node --env-file=$HOME/termtrail/termtrail.env ../node_modules/tsx/dist/cli.mjs src/noticeFollowUpCli.ts [status | preview [th|en] | test <your address> | resume [--nothing-restored] | hold ["why"] | kept <address>]
 *
 * status (the default): counts only, never an address: how many accounts have not read the notice,
 *   when their emails fall due, how many were emailed and on which days they may be deleted; whether
 *   the mail settings work and whether the site answers from outside with the right clock
 *   (siteProbe.ts: the hourly job does nothing until it does).
 * preview: the email as it would go out today (an example date), on this terminal only.
 * test <address>: sends that email to the address given (yours), through the same Cloudflare
 *   settings the server uses, after asking; prints what Cloudflare answered. Use it to check the
 *   setup (docs/DEPLOY_SUBPATH.md) before the first real email is due.
 * resume: after the emails paused on unclear answers from Cloudflare (status says so), once `test`
 *   answers "delivered" again; or after a restore the journal could not fully put right (the start
 *   and status say so; docs/DEPLOY_SUBPATH.md "Restoring an older database"), once you have checked:
 *   sending and deleting go on at the next hourly run. It deletes the pause and the hold from
 *   `settings`. `--nothing-restored`: after a hold that named the clock, when no older database was
 *   restored; nobody is kept.
 * hold ["why"]: holds the job as a start does after a restore it could not fully put right, for a
 *   restore it could not see as one: every restore with the journal from the copy on pat-nas, which
 *   may lack the old Mac's last minutes (docs/NAS_BACKUP.md "Getting data back", step 11: run it
 *   before NOTICE_FOLLOW_UP=off comes out). Writes one row of `settings`; a hold already there is
 *   left alone. `resume` then keeps every account already emailed.
 * kept <address>: after a restore, for a student Cloudflare's Email Sending activity shows the notice
 *   email was sent to after the copy was made, delivered or still queued (the copy has no record of
 *   it): KEPT like the
 *   accounts `resume` keeps, so she is not emailed a second time (noticeFollowUp.ts keepEmailed).
 *   Asks for the address again; prints counts only.
 */
import Database from "better-sqlite3";
import { createInterface } from "node:readline/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { env } from "./env.js";
import { pendingMigrations, type DB } from "./db.js";
import { FOLLOW_UP, deletionDate, followUpEmail, followUpStatus, holdFollowUp, keepEmailed, restoreHold, resumeFollowUp } from "./noticeFollowUp.js";
import { journalFile, setJournalPath } from "./deletionJournal.js";
import { isPlainAddress, isRelayAddress, mailerFromEnv, type Mailer } from "./mail.js";
import { siteProbe, type SiteProbe } from "./siteProbe.js";
import { googleSignInSettings } from "./auth.js";

const DAY = 86_400_000;

export async function printStatus(
  db: DB,
  print: (line: string) => void,
  now = new Date(),
  checks: { probe?: SiteProbe; mail?: { accountId: string; token: string; from: string } } = {},
): Promise<number> {
  const missing = pendingMigrations(db);
  if (missing.length) {
    print(`This database is missing ${missing.length} update(s): update the server first (deploy/update.sh).`);
    return 1;
  }
  const s = followUpStatus(db, now);
  print(`Accounts: ${s.accounts}. Never read the privacy notice: ${s.neverRead}${s.notInvited ? ` (${s.notInvited} of them cannot sign in: not on ALLOWED_EMAILS, so they are left alone)` : ""}.`);
  if (s.twins) print(`  ${s.twins} of them share their address with another account (other capitals): left alone, neither emailed nor deleted. Delete or merge one of each pair by hand.`);
  if (s.held) print(`HELD after a restore: ${s.held}. Nothing is sent or deleted by this rule until you check and run \`resume\` (docs/DEPLOY_SUBPATH.md "Restoring an older database"). Before it, run \`kept <address>\` for each address Cloudflare's Email Sending activity shows the notice email was sent to after the copy was made (delivered, or still queued): this copy has no record of those emails, so \`resume\` does not keep those students.`);
  if (s.signInRefused) print(`Google has refused this site's sign-ins since ${s.signInRefused.since} (${s.signInRefused.code}): nothing is sent or deleted by this rule until a Google sign-in works again. Is GOOGLE_CLIENT_SECRET right? Then sign in once yourself.`);
  print(s.started
    ? `Day 0 for accounts made before the notice: ${s.started} (Bangkok; when this server first asked for it).`
    : `The notice has not been asked for in production yet: day 0 will be the day it is (not before ${FOLLOW_UP.from}).`);
  print(`Not emailed yet: ${s.notEmailedYet} (due now: ${s.emailDue}).`);
  if (s.emailDays.length) print(`  Their email falls due on${s.provisional ? " (at the earliest: if the notice went live today)" : ""}: ${s.emailDays.map(([d, n]) => `${d} (${n})`).join(", ")}`);
  if (s.unsendable) print(`  ${s.unsendable} more have an address we never send to (not a plain address, or a Hide My Email one): never emailed, never deleted by this rule.`);
  if (s.waiting) print(`  ${s.waiting} of them: nothing was sent last try (rate limit, no connection, a refusal): tried again a day after.`);
  print(`Emailed and delivered, may be deleted after the day given: ${s.deletionDays.reduce((a, [, n]) => a + n, 0)}`);
  if (s.deletionDays.length) print(`  Last day to read it: ${s.deletionDays.map(([d, n]) => `${d} (${n})`).join(", ")}`);
  const kept = [
    s.unconfirmed && `${s.unconfirmed} queued by Cloudflare but not confirmed delivered`,
    s.undeliverable && `${s.undeliverable} bounced, suppressed, or an address we never send to (not plain, or Hide My Email)`,
    s.unknown && `${s.unknown} unclear whether it went`,
    s.kept && `${s.kept} emailed and kept after a restore, by \`resume\` or \`kept\` (they may have read the notice after the copy was made)`,
  ].filter(Boolean);
  if (kept.length) print(`Not deleted by this rule and not emailed again: ${kept.join("; ")}.`);
  if (s.sending) print(`${s.sending} email(s) being sent now (one left over a day by a crash becomes "unclear").`);
  if (s.paused === "owner") print(`Sending is PAUSED after ${s.unclearInARow} unclear answers from Cloudflare in a row. Check Cloudflare's Email Sending, run \`test\`, then \`resume\`.`);
  else if (s.paused === "day") print("Sending is paused for a day after an unclear answer from Cloudflare; it goes on by itself.");
  const mail = checks.mail ?? { accountId: env.mailAccountId, token: env.mailToken, from: env.mailFrom };
  try {
    print(mailerFromEnv(mail)
      ? "Mail is set up (CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_EMAIL_TOKEN). `test` shows whether Cloudflare delivers."
      : "Mail is NOT set up: no email is sent, so nobody is deleted by this rule.");
  } catch (err) {
    print(`Mail settings are WRONG: ${(err as Error).message}. The server does not start the emails with them: nobody is emailed or deleted by this rule.`);
  }
  const probed = await (checks.probe ?? siteProbe(env.appUrl, googleSignInSettings()))(now);
  print(probed.ok
    ? `The site answers from outside, Google accepts its sign-ins, and the clock agrees with Cloudflare's (${env.appUrl}).`
    : `The hourly job is doing NOTHING: ${probed.detail} (${env.appUrl}; siteProbe.ts).`);
  if (env.noticeFollowUpOff) print("NOTICE_FOLLOW_UP=off: nothing is sent or deleted.");
  return 0;
}

export function resume(db: DB, print: (line: string) => void, now = new Date(), opts: { nothingRestored?: boolean } = {}): number {
  const missing = pendingMigrations(db);
  if (missing.length) { print(`This database is missing ${missing.length} update(s): update the server first (deploy/update.sh).`); return 1; }
  const before = followUpStatus(db, now);
  if (!before.paused && !before.held) { print("Sending is not paused or held: nothing to do."); return 0; }
  const kept = resumeFollowUp(db, now, opts);
  if (before.held && opts.nothingRestored) {
    print("Resumed: you say no older database was restored, so this one knows who read the notice and nobody is kept. The emails, and the deletions after them, go on at the next hourly run (the time held is added to every emailed account's date). If the hold named the clock and the clock was ahead and is now right, a start may hold again until the first hourly run that finds the clock agreeing with Cloudflare's (it dates the journal's first line now): run this again then.");
    return 0;
  }
  print(before.held
    ? `Resumed after the restore. ${kept} account(s) already emailed are now KEPT: the copy cannot show whether they read the notice after it was made, so this rule will never delete them or email them again (the 2-year rule still applies). For the others the emails, and the deletions after them, go on at the next hourly run. Redo by hand the deletions you know of (docs/DEPLOY_SUBPATH.md "Restoring an older database").`
    : "Resumed: the privacy-notice emails go on at the next hourly run.");
  return 0;
}

/** What a hold set by hand says when no reason is given. */
export const HAND_HOLD_REASON = "the journal put in place may not hold what happened after its copy was made (a student who read the notice then would look as if she never did)";

export function hold(db: DB, print: (line: string) => void, now = new Date(), reason = ""): number {
  const missing = pendingMigrations(db);
  if (missing.length) { print(`This database is missing ${missing.length} update(s): start the server once first, or update it (deploy/update.sh).`); return 1; }
  const why = reason.replace(/\s+/g, " ").trim().slice(0, 300) || HAND_HOLD_REASON;
  const already = restoreHold(db);
  if (already) { print(`Already HELD: ${already}. Nothing changed.`); return 0; }
  holdFollowUp(db, why, now);
  print("HELD: from the next hourly run nothing is sent or deleted by this rule, even once NOTICE_FOLLOW_UP=off is taken out, until you run `resume`. Redo the deletions you know of; then `resume` KEEPS every account already emailed in this copy (never deleted by this rule, never emailed again; the 2-year rule still applies). A student emailed after the copy was made (Cloudflare's Email Sending activity shows who) has no record of it here: run `kept <her address>` for each before `resume`, or she gets the notice email again, with a date no earlier than her first. `status` shows the hold.");
  return 0;
}

export async function keepAddress(opts: { db: DB; address: string; ask: (q: string) => Promise<string>; print: (line: string) => void; now?: Date }): Promise<number> {
  const { db, print } = opts;
  const address = opts.address.trim();
  if (!address.includes("@")) { print("Usage: noticeFollowUpCli.ts kept <an address Cloudflare's Email Sending activity shows the notice email was sent to>"); return 2; }
  const missing = pendingMigrations(db);
  if (missing.length) { print(`This database is missing ${missing.length} update(s): start the server once first, or update it (deploy/update.sh).`); return 1; }
  const found = db.prepare("SELECT COUNT(*) FROM users WHERE lower(email) = lower(?)").pluck().get(address) as number;
  if (!found) { print("No account has that address (capitals ignored): nothing changed. Check it against Cloudflare's Email Sending activity."); return 1; }
  const typed = (await opts.ask(`${found} account(s) have that address (capitals ignored). Only for an address Cloudflare's Email Sending activity shows the notice email was SENT to (delivered, or still queued) after the copy was made: this rule will never email it again or delete it. Type the address again: `)).trim();
  if (typed.toLowerCase() !== address.toLowerCase()) { print("Nothing changed."); return 1; }
  const r = keepEmailed(db, address, opts.now ?? new Date());
  if (r.kept) print(`KEPT: ${r.kept} account(s) with that address: never emailed again and never deleted by this rule (the 2-year rule still applies). Journalled: a later restore whose journal holds this keeps them too.`);
  if (r.read) print(`${r.read} read the notice: this rule does not apply to them.`);
  if (r.sent) print(`${r.sent} already emailed in this copy, nothing changed: while the job is HELD after a restore, \`resume\` keeps them.`);
  if (r.sending) print(`${r.sending} with a send under way, or left unfinished (by a crash, or in the restored copy): it may have gone, so this rule never emails it again or deletes it (the job marks it "unclear" a day after the send began; after a restore, once you run \`resume\`). Nothing changed.`);
  if (r.alreadyKept) print(`${r.alreadyKept} already kept.`);
  if (r.leftAlone) print(`${r.leftAlone} already never emailed again nor deleted by this rule (queued, unclear or undeliverable): nothing changed.`);
  return 0;
}

export function printPreview(print: (line: string) => void, lang: "th" | "en", now = new Date()): number {
  const { lastDay } = deletionDate(new Date(now.getTime() - FOLLOW_UP.emailDay * DAY), now);
  const mail = followUpEmail(lastDay, lang, env.appUrl);
  print(`From: ${env.mailFrom}`);
  print(`Subject: ${mail.subject}`);
  print("");
  print(mail.text);
  return 0;
}

export async function sendTest(opts: { to: string; mailer: Mailer | null; ask: (q: string) => Promise<string>; print: (line: string) => void; now?: Date }): Promise<number> {
  const { print } = opts;
  if (!isPlainAddress(opts.to)) { print("Usage: noticeFollowUpCli.ts test <your own email address>"); return 2; }
  if (isRelayAddress(opts.to)) {
    print("That is a Hide My Email address: the privacy-notice email is never sent to one (owner 2026-12-03). Test with your own ordinary address.");
    return 2;
  }
  if (!opts.mailer) { print("Mail is not set up: set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_EMAIL_TOKEN first (docs/DEPLOY_SUBPATH.md)."); return 1; }
  const now = opts.now ?? new Date();
  const { lastDay } = deletionDate(new Date(now.getTime() - FOLLOW_UP.emailDay * DAY), now);
  const mail = followUpEmail(lastDay, "th", env.appUrl);
  const typed = (await opts.ask(`Send the test email to ${opts.to}? Type the address again: `)).trim();
  if (typed.toLowerCase() !== opts.to.toLowerCase()) { print("Nothing sent."); return 1; }
  const result = await opts.mailer.send({ to: opts.to, subject: `[TEST] ${mail.subject}`, text: mail.text });
  print(result.outcome === "delivered" ? "Cloudflare delivered it. Check the inbox (and spam)."
    : result.outcome === "queued" ? "Cloudflare queued it: not delivered yet (a real email answered like this would not lead to a deletion). Check the inbox later."
    : `Not delivered: ${result.outcome}, ${result.why}.`);
  return result.outcome === "delivered" ? 0 : 1;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [command = "status", arg = ""] = process.argv.slice(2);
  const print = (l: string) => console.log(l);
  // `resume` keeps the accounts already emailed after a restore, and journals it like the server.
  setJournalPath(journalFile(env.dbPath));
  let run: () => Promise<number>;
  if (command === "status") {
    run = async () => {
      const db = new Database(env.dbPath, { fileMustExist: true, readonly: true });
      try { return await printStatus(db, print); } finally { db.close(); }
    };
  } else if (command === "resume" && (arg === "" || arg === "--nothing-restored")) {
    run = async () => {
      const db = new Database(env.dbPath, { fileMustExist: true });
      db.pragma("busy_timeout = 5000");
      try { return resume(db, print, new Date(), { nothingRestored: arg === "--nothing-restored" }); } finally { db.close(); }
    };
  } else if (command === "hold") {
    run = async () => {
      const db = new Database(env.dbPath, { fileMustExist: true });
      db.pragma("busy_timeout = 5000");
      try { return hold(db, print, new Date(), process.argv.slice(3).join(" ")); } finally { db.close(); }
    };
  } else if (command === "kept" && arg) {
    run = async () => {
      const db = new Database(env.dbPath, { fileMustExist: true });
      db.pragma("busy_timeout = 5000");
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      try { return await keepAddress({ db, address: arg, ask: (q) => rl.question(q), print }); } finally { rl.close(); db.close(); }
    };
  } else if (command === "preview") {
    run = async () => printPreview(print, arg === "en" ? "en" : "th");
  } else if (command === "test") {
    run = async () => {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      try {
        let mailer: Mailer | null = null;
        try { mailer = mailerFromEnv({ accountId: env.mailAccountId, token: env.mailToken, from: env.mailFrom }); }
        catch (err) { print(`Mail settings: ${(err as Error).message}`); return 1; }
        return await sendTest({ to: arg, mailer, ask: (q) => rl.question(q), print });
      } finally { rl.close(); }
    };
  } else {
    run = async () => { print("Usage: noticeFollowUpCli.ts [status | preview [th|en] | test <your address> | resume [--nothing-restored] | hold [why] | kept <address>]"); return 2; };
  }
  run().then((code) => { process.exitCode = code; }).catch((err) => { console.error(err); process.exitCode = 1; });
}
