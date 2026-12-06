/**
 * Accounts whose owner never continues past the privacy notice (owner 2026-12-03, after asking how
 * the accounts made before the notice are handled: "we can delete if they don't return after 90 days
 * and send them an email notice to them on day 60"). The privacy policy (section 6) and the notice
 * quote these rules and FOLLOW_UP; server/test/legalPages.test.ts keeps the numbers equal.
 *
 * WHO: an account with no acknowledgement of ANY version of the notice (privacy_notice_acks), that can
 * sign in (on the invite list, when ALLOWED_EMAILS has one: an account that cannot sign in could not
 * act on the email, so it is neither emailed nor deleted, and only the 2-year rule applies to it).
 * An account whose address another account also has, in other capitals (made before sign-in matched
 * addresses that way), is left alone too: signing in reaches only one of them, so the email could
 * not tell her which account it means, and the other would be deleted although she read the notice.
 * The owner's status command counts them.
 *
 * DAY 0: when this server first asked for the notice in production (recorded once in `settings`, never
 * before FOLLOW_UP.from), or the day the account was made, if that is later.
 *
 * DAY 60: ONE email to the account's address (Thai and English, in the order of her app language):
 * sign in and press "I've read this, continue" by <date> to keep the account; otherwise it is deleted
 * after that date. The date is day 90, or 30 days after the email if that is later (an email sent
 * late never shortens the warning), as a day in Bangkok: she has until the end of it.
 *
 * AFTER THAT DATE: the account is deleted with deleteAccount, the same helper as Settings → Delete
 * account, if she still has not acknowledged the notice.
 *
 * FAIL-SAFE: an account is deleted only after an email Cloudflare said was DELIVERED ('sent'). No
 * mail settings → no email → no deletion. A Sign in with Apple "Hide My Email" address (mail.ts
 * isRelayAddress) is never emailed: there "delivered" would mean only that Apple's relay took it, so
 * the account is never deleted by this rule (owner 2026-12-03, Q1: "Never delete these"), and the
 * email's deletion date would not be true for it ("Skip them"). Like an address that is not plain
 * (mail.ts sendsTo), it is marked undeliverable on its day; it goes only by the 2-year rule (or
 * Apple's own deletion). Queued (it may still bounce), bounced, suppressed, or an
 * answer that leaves it unclear whether it went → no deletion by this rule, and no second email (the
 * email says it is the only one). Only a clear "nothing was sent" (a rate limit, no connection, a
 * refusal) is tried again, a day later and after the accounts not yet tried, so one address that
 * keeps failing never holds up the others. It does nothing at all while the notice is not live
 * (noticeState: nobody can acknowledge it), when NOTICE_FOLLOW_UP=off, before FOLLOW_UP.from, when
 * the server's clock looks wrong (nobody has signed in for 45 days: retention.ts clockLooksWrong; or
 * it reads earlier than day 0 or than the last run, or differs from Cloudflare's) or cannot be
 * checked, while the site cannot be reached from outside or does not offer Google sign-in
 * (siteProbe.ts), while Google refuses this site's sign-ins (signInHealth.ts), and after a restore
 * the journal could not fully put right, until the owner checks (deletionJournal.ts,
 * noticeFollowUpCli.ts resume, which then keeps every account already emailed: resumeFollowUp).
 * Every date waits CLOCK_TOLERANCE_MS longer than it says, so a clock
 * up to that far ahead (siteProbe.ts lets it through) never deletes early. At most FOLLOW_UP.perRun emails an hour;
 * anything but a clear answer about one address ends the run until the next hour. After an unclear
 * answer, sending pauses for a day; after FOLLOW_UP.unclearLimit in a row, until the owner resumes it
 * (noticeFollowUpCli.ts resume), so a fault on our side or Cloudflare's costs few accounts their email.
 * Only Cloudflare's clear answer about an email (delivered, queued, bounced, suppressed) resets that
 * count; an address we never send to (mail.ts sendsTo: not plain, or Hide My Email) is marked undeliverable without asking
 * Cloudflare and leaves the count as it is.
 *
 * TIME SHE COULD NOT ACT AFTER THE EMAIL DOES NOT COUNT (privacy policy section 6): besides the hourly
 * run, the server checks every FOLLOW_UP.checkMinutes that students can reach the site (a `check`
 * run: the same gates and site check, then only this), and the time of the last good check or run is
 * kept in `settings`. When one comes more than FOLLOW_UP.lateCheckMinutes after it (the server was
 * down, the site could not be reached from outside, sign-in was refused, the notice was not live, the
 * job was off, held or paused for the clock), and on the first one after the server starts whatever
 * the gap, the date of every email already delivered, not yet reached, moves later by that whole gap;
 * while an emailed account is off the invite list (she cannot sign in), its date moves later by every
 * gap (journalled once a day). Time before the email is not added: the email always gives at least FOLLOW_UP.warningDays from
 * when it is sent, and says so.
 *
 * What is kept: notice_follow_ups (migration 067), one row per account emailed or tried: the state,
 * when it was tried or sent, and the moment after which the account may go. No address, no text. The
 * row goes the moment she acknowledges the notice (privacyNotice.ts ackNotice), and with the account.
 * Every change of its state is also journalled beside the database (deletionJournal.ts: a hash of the
 * id, the state and dates), so a restored backup never sends the email again. Logs and reports are
 * counts only.
 */
import type { DB } from "./db.js";
import { deleteAccount } from "./accountDelete.js";
import { allowedEmails, isInvited } from "./allowlist.js";
import { APP_NAME } from "./brand.js";
import { RESTORE_HOLD_KEY, recordNoticeMail } from "./deletionJournal.js";
import { isRelayAddress, sendsTo, type Mailer, type SendOutcome } from "./mail.js";
import { googleSignInRefused } from "./signInHealth.js";
import {appleSignInAvailable} from './appleId.js';
import { CLOCK_TOLERANCE_MS, type SiteProbe } from "./siteProbe.js";

export const FOLLOW_UP = {
  /** The one email goes on this day after day 0. */
  emailDay: 60,
  /** The account may go after this day... */
  deleteDay: 90,
  /** ...and never less than this long after the email. */
  warningDays: 30,
  /** Day 0 is never before this day (Bangkok): the privacy policy's first version, when the notice starts. */
  from: "2026-12-07",
  /** Emails sent in one run (the jobs run every hour). Cloudflare gives a new account a small daily quota. */
  perRun: 40,
  /** Between the hourly runs, students' access to the site is checked this often. */
  checkMinutes: 5,
  /** A check or run this long after the last good one means time she could not act: the dates move later by it. */
  lateCheckMinutes: 12,
  /** Unclear answers in a row after which sending waits for the owner. */
  unclearLimit: 3,
} as const;

const DAY = 86_400_000;
/** In `settings` (fixed keys written by the server only; students write user_settings). */
const STATE_KEY = "notice:follow-up-from";
const LAST_RUN_KEY = "notice:follow-up-last-run";
const UNCLEAR_COUNT_KEY = "notice:follow-up-unclear-count";
const UNCLEAR_AT_KEY = "notice:follow-up-unclear-at";
/** The day (Bangkok) the dates of emailed accounts off the invite list were last journalled. */
const OFF_LIST_DAY_KEY = "notice:follow-up-off-list-day";
const getSetting = (db: DB, key: string) => db.prepare("SELECT value FROM settings WHERE key = ?").pluck().get(key) as string | undefined;
const setSetting = (db: DB, key: string, value: string) => db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(key, value);

/** Is sending paused after unclear answers? "owner": until resumeFollowUp; "day": for a day after the last one. */
function pauseState(db: DB, now: Date): { paused: "owner" | "day" | null; count: number } {
  const count = Number(getSetting(db, UNCLEAR_COUNT_KEY) ?? 0) || 0;
  if (count >= FOLLOW_UP.unclearLimit) return { paused: "owner", count };
  if (count < 1) return { paused: null, count };
  const at = Date.parse(getSetting(db, UNCLEAR_AT_KEY) ?? "");
  return { paused: Number.isFinite(at) && now.getTime() >= at + DAY ? null : "day", count };
}

/**
 * The owner checked (noticeFollowUpCli.ts resume): Cloudflare after unclear answers, or the database
 * after a restore the journal could not fully put right. Sending and deleting go on at the next run.
 * After such a restore, every account whose email was delivered is KEPT ('kept'): the copy cannot
 * show whether she pressed "I've read this, continue" after it was made (that was in what the
 * restore lost too), and deleting someone who did what the email asked cannot be undone. Kept: never
 * deleted by this rule, never emailed again (the email said it was the only one); the 2-year rule
 * still applies. Journalled, so a later restore keeps them too. Returns how many were kept.
 * `nothingRestored`: the owner says no older database was restored (a hold from the clock, or a
 * journal lost while this database stayed live). This database then knows who read the notice, so
 * the hold is cleared and nobody is kept.
 */
export function resumeFollowUp(db: DB, now = new Date(), opts: { nothingRestored?: boolean } = {}): number {
  let kept: { user_id: string; sent_at: string | null }[] = [];
  db.transaction(() => {
    if (restoreHold(db) && !opts.nothingRestored) {
      kept = db.prepare("SELECT user_id, sent_at FROM notice_follow_ups WHERE status = 'sent'").all() as typeof kept;
      db.prepare("UPDATE notice_follow_ups SET status = 'kept', delete_after = NULL WHERE status = 'sent'").run();
    }
    db.prepare("DELETE FROM settings WHERE key IN (?, ?, ?)").run(UNCLEAR_COUNT_KEY, UNCLEAR_AT_KEY, RESTORE_HOLD_KEY);
  })();
  for (const k of kept) recordNoticeMail(k.user_id, { status: "kept", sentAt: k.sent_at }, now);
  return kept.length;
}
/** What keepEmailed found for the accounts with an address: how many of each. */
export type KeptCount = { found: number; kept: number; read: number; sent: number; sending: number; alreadyKept: number; leftAlone: number };
/**
 * The owner says the notice email was sent to this address (delivered, or still queued) after the
 * restored copy was made (noticeFollowUpCli.ts kept; Cloudflare's Email Sending activity shows it),
 * as the live job would have recorded ('sent' or 'unconfirmed': never emailed again). The copy has no record
 * of it, so the job would email her a second time, and the copy cannot show whether she read the
 * notice since. KEPT, as resumeFollowUp keeps an account emailed before the copy: never emailed again,
 * never deleted by this rule (the 2-year rule still applies). Journalled: a later restore whose
 * journal holds the line keeps her too. Every account with that address, capitals ignored. Only one with no row or a 'waiting'
 * row changes, by the same guard as the job's claim (an email being sent now is never overwritten,
 * and the job never claims a kept account); one that read the notice is not this rule's, and one
 * with an outcome (sent, queued, unclear, undeliverable, kept) is left as it is: a 'sent' row is
 * kept by `resume` after a hold, and changed by nothing else while the job may be deleting.
 */
export function keepEmailed(db: DB, address: string, now = new Date()): KeptCount {
  const out: KeptCount = { found: 0, kept: 0, read: 0, sent: 0, sending: 0, alreadyKept: 0, leftAlone: 0 };
  const kept: string[] = [];
  const nowIso = now.toISOString();
  db.transaction(() => {
    const ids = db.prepare("SELECT id FROM users WHERE lower(email) = lower(?) ORDER BY created_at").pluck().all(address.trim()) as string[];
    out.found = ids.length;
    for (const id of ids) {
      if (db.prepare("SELECT 1 FROM privacy_notice_acks WHERE user_id = ?").get(id)) { out.read++; continue; }
      const status = db.prepare("SELECT status FROM notice_follow_ups WHERE user_id = ?").pluck().get(id) as string | undefined;
      if (status === undefined || status === "waiting") {
        const changed = db.prepare(
          `INSERT INTO notice_follow_ups (user_id, status, started_at) VALUES (?, 'kept', ?)
           ON CONFLICT(user_id) DO UPDATE SET status = 'kept', sent_at = NULL, delete_after = NULL WHERE status = 'waiting'`,
        ).run(id, nowIso).changes;
        if (changed) { kept.push(id); out.kept++; } else out.sending++;
      } else if (status === "sending") out.sending++;
      else if (status === "sent") out.sent++;
      else if (status === "kept") out.alreadyKept++;
      else out.leftAlone++;
    }
  }).immediate(); // the write lock first: the running server's job cannot change a row between the read and the write
  for (const id of kept) recordNoticeMail(id, { status: "kept" }, now);
  return out;
}
/** Why the job waits for the owner after a restore (deletionJournal.ts), or null. */
export function restoreHold(db: DB): string | null {
  return getSetting(db, RESTORE_HOLD_KEY) ?? null;
}
/**
 * The owner holds the job by hand (noticeFollowUpCli.ts hold): after a restore the start could not
 * see as incomplete, above all one whose journal is the copy from pat-nas, made some time before the
 * old Mac stopped. What happened in between is in neither, so a student who read the notice then
 * looks as if she never did. Held like a hold found at the start: nothing is sent or deleted by this
 * rule, and `resume` then keeps every account already emailed. A hold already there is left as it
 * is (false). The start never clears a hold, so one set before the first start stays.
 */
export function holdFollowUp(db: DB, reason: string, now = new Date()): boolean {
  if (restoreHold(db)) return false;
  setSetting(db, RESTORE_HOLD_KEY, `held by hand at ${now.toISOString().slice(0, 16).replace("T", " ")} UTC: ${reason}`);
  return true;
}
const bangkokDay = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(ms);
const startOfBangkokDay = (day: string) => Date.parse(`${day}T00:00:00+07:00`);

/**
 * Day 0 for the accounts made before the notice: written into `settings` the first time this runs with
 * the notice live, then read. It is never moved earlier: a clock that reads earlier than it (or than
 * FOLLOW_UP.from) is behind, and the run is skipped (null) until the clock passes it again. A value
 * that is missing, unreadable or before FOLLOW_UP.from is written as now, which is never earlier
 * than when the notice really started.
 */
export function followUpStart(db: DB, now: Date): Date | null {
  const floor = startOfBangkokDay(FOLLOW_UP.from);
  if (now.getTime() < floor) return null;
  const raw = db.prepare("SELECT value FROM settings WHERE key = ?").pluck().get(STATE_KEY) as string | undefined;
  const stored = raw === undefined ? NaN : Date.parse(raw);
  if (Number.isFinite(stored) && stored >= floor) return stored <= now.getTime() ? new Date(stored) : null;
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(STATE_KEY, now.toISOString());
  return new Date(now.getTime());
}

/**
 * The last day she has (a day in Bangkok, YYYY-MM-DD), and the moment after which the account may go.
 * The 30 days are counted from CLOCK_TOLERANCE_MS after `sentAt`: a clock that far behind still gives
 * her 30 full days.
 */
export function deletionDate(day0: Date, sentAt: Date): { lastDay: string; deleteAfter: Date } {
  const earliest = Math.max(day0.getTime() + FOLLOW_UP.deleteDay * DAY, sentAt.getTime() + CLOCK_TOLERANCE_MS + FOLLOW_UP.warningDays * DAY);
  const lastDay = bangkokDay(earliest);
  return { lastDay, deleteAfter: new Date(startOfBangkokDay(lastDay) + DAY) };
}

function longDate(day: string, lang: "th" | "en"): string {
  return new Intl.DateTimeFormat(lang === "th" ? "th-TH-u-ca-buddhist" : "en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Bangkok",
  }).format(startOfBangkokDay(day) + DAY / 2);
}

/**
 * The email. Plain text, Thai and English (her app language first). The button names are the app's
 * own (i18n.tsx notice.continue / notice.deleteInstead: noticeFollowUp.test.ts checks them).
 */
export function followUpEmail(lastDay: string, firstLang: "th" | "en", appUrl: string): { subject: string; text: string } {
  const site = appUrl.replace(/\/+$/, "");
  const host = site.replace(/^https?:\/\//, "");
  const th = longDate(lastDay, "th");
  const en = longDate(lastDay, "en");
  const thai = [
    "สวัสดี",
    "",
    `มีบัญชี ${APP_NAME} (${host}) ที่เข้าสู่ระบบด้วยอีเมลนี้ ตอนนี้ ${APP_NAME} ขอให้ทุกคนอ่านประกาศความเป็นส่วนตัวหนึ่งครั้งก่อนใช้งานต่อ และบัญชีนี้ยังไม่ได้อ่าน`,
    "",
    `ถ้าต้องการเก็บบัญชีไว้ ให้เข้าสู่ระบบที่ ${site} ภายในวันที่ ${th} แล้วกด "อ่านแล้ว ไปต่อ" ในประกาศ`,
    "",
    `ถ้าไม่ทำอะไร บัญชีนี้และทุกอย่างในบัญชีจะถูกลบหลังวันที่ ${th} (เวลาประเทศไทย) ไม่ต้องตอบอีเมลนี้`,
    "",
    `ถ้าต้องการลบบัญชีเลย ให้เข้าสู่ระบบแล้วเลือก "ไม่อยากใช้ต่อ? ลบบัญชีของฉัน" ในประกาศ หรืออ่านวิธีลบบัญชีที่ ${site}/delete-account/`,
    "",
    `นโยบายความเป็นส่วนตัว: ${site}/privacy/`,
    "มีคำถาม ตอบกลับอีเมลนี้ หรือเขียนถึง hello@termtrail.com",
    "",
    "เราส่งอีเมลเรื่องนี้เพียงฉบับเดียว",
    "",
    `${APP_NAME} เป็นแอปอิสระ มหาวิทยาลัยรามคำแหงไม่ได้จัดทำ ดูแล หรือรับรองแอปนี้`,
  ];
  const english = [
    "Hello,",
    "",
    `There is a ${APP_NAME} account (${host}) that signs in with this email address. ${APP_NAME} now asks everyone to read its privacy notice once before going on, and this account has not done so yet.`,
    "",
    `To keep the account, sign in at ${site} by ${en} and press "I've read this, continue" on the notice.`,
    "",
    `If you do nothing, the account and everything in it will be deleted after ${en} (Thailand time). You don't need to reply.`,
    "",
    `To delete it now instead, sign in and choose "Don't want to continue? Delete my account" on the notice, or read how at ${site}/delete-account/en/.`,
    "",
    `Privacy policy: ${site}/privacy/en/`,
    "Questions: reply to this email, or write to hello@termtrail.com.",
    "",
    "This is the only email we send about this.",
    "",
    `${APP_NAME} is an independent app. Ramkhamhaeng University does not make, run or endorse it.`,
  ];
  const subjects = {
    th: `${APP_NAME}: เข้าสู่ระบบภายใน ${th} เพื่อเก็บบัญชีไว้`,
    en: `${APP_NAME}: sign in by ${en} to keep your account`,
  };
  const order = firstLang === "en" ? [english, thai] : [thai, english];
  return {
    subject: firstLang === "en" ? `${subjects.en} / ${subjects.th}` : `${subjects.th} / ${subjects.en}`,
    text: `${order[0].join("\n")}\n\n----------\n\n${order[1].join("\n")}\n`,
  };
}

export interface FollowUpReport {
  /** Apple-only accounts held because their provider is unavailable or not verified. */
  providerUnavailable?:number;
  /**
   * Why nothing was done this run, if so: "clock", it looks wrong; "unchecked", Cloudflare's time could
   * not be read; "unreachable", students could not reach the site or start a Google sign-in;
   * "sign-in", Google refuses this site's sign-ins (signInHealth.ts); "held", a restore the journal
   * could not fully put right waits for the owner (deletionJournal.ts).
   */
  skipped?: "off" | "notice not live" | "not started" | "clock" | "unchecked" | "unreachable" | "sign-in" | "held";
  /** For "clock", "unchecked", "unreachable", "sign-in" and "held": what exactly (never an address). */
  detail?: string;
  /** Sending paused after unclear answers: for a day, or until the owner resumes it. Deletions go on. */
  paused?: "day" | "owner";
  /**
   * Dates moved later this run because students could not act (a late run or check). The dates of
   * emailed accounts off the invite list also move at every check; they are not counted here.
   */
  moved: number;
  /** Emails Cloudflare delivered this run ('sent': these can lead to a deletion). */
  emailed: number;
  /** Emails Cloudflare queued this run (not delivered yet): those accounts are kept and not emailed again. */
  unconfirmed: number;
  /** Emails that cannot reach the address this run (bounce, suppressed, an address we never send to: mail.ts sendsTo). */
  undeliverable: number;
  /** Sends whose outcome is unclear this run (they may have gone): kept and not emailed again. */
  unknown: number;
  /** Accounts deleted this run. */
  deleted: number;
  /** Accounts due an email that this run did not send: no mail settings, the per-run limit, a stop, or nothing sent (tried again a day later). */
  dueNotSent: number;
  /** Why sending stopped early, if it did (rate limit, settings, Cloudflare): no address in it. */
  stoppedBecause?: string;
  /** Accounts that never acknowledged the notice and cannot sign in (not on the invite list): left alone. */
  notInvited: number;
  /** Accounts that never acknowledged the notice whose address another account has in other capitals: left alone. */
  twins: number;
}

type Candidate = {
  apple_only:number;
  id: string;
  email: string;
  ui_lang: string | null;
  day0: number; // julian day
  status: string | null;
  started_at: string | null;
  sent_at: string | null;
  delete_after: string | null;
  /** Accounts with this address in any capitals (1: only this one). */
  same_address: number;
};

const julianToMs = (jd: number) => (jd - 2440587.5) * DAY;

/** One run (retention.ts runs it every hour in production). See the top of this file. */
export async function runNoticeFollowUp(db: DB, opts: {
  now: Date;
  mailer: Mailer | null;
  appUrl: string;
  /** Is the notice asked for and recorded on this server (privacyNotice.ts noticeLive)? */
  live: boolean;
  /** From retention.ts clockLooksWrong. */
  clockWrong: boolean;
  /** NOTICE_FOLLOW_UP=off */
  off?: boolean;
  uploadDir?: string;
  invited?: Set<string>;
  perRun?: number;
  /**
   * Can students reach the site, and is the clock right (siteProbe.ts)? Asked before anything is
   * written; null: the run does nothing (production passes the real one, tests a stand-in).
   */
  probe: SiteProbe | null;
  /** Tests may supply provider health; production checks Apple's own token endpoint. */
  appleProbe?:()=>Promise<boolean>;
  /** Only check that students can reach the site, and add the time they could not (every FOLLOW_UP.checkMinutes): no email, no deletion. */
  check?: boolean;
  /** The first check or run since the server started: the whole gap since the last one counts, however short. */
  afterStart?: boolean;
}): Promise<FollowUpReport> {
  const report: FollowUpReport = { emailed: 0, unconfirmed: 0, undeliverable: 0, unknown: 0, deleted: 0, dueNotSent: 0, notInvited: 0, twins: 0, moved: 0 };
  // She came back and read it: nothing of this is kept (ackNotice already removes it; this catches any left).
  db.prepare("DELETE FROM notice_follow_ups WHERE user_id IN (SELECT user_id FROM privacy_notice_acks)").run();
  if (opts.off) return { ...report, skipped: "off" };
  if (!opts.live) return { ...report, skipped: "notice not live" };
  if (opts.clockWrong) return { ...report, skipped: "clock", detail: "nobody at all has signed in for weeks (retention.ts clockLooksWrong)" };
  const now = opts.now;
  const nowIso = now.toISOString();
  if (now.getTime() < startOfBangkokDay(FOLLOW_UP.from)) return { ...report, skipped: "not started" };
  // Nothing below may run after a restore the journal could not fully put right, while Google refuses
  // this site's sign-ins, while students cannot reach the site, or while the clock disagrees with
  // Cloudflare's: not even the time of this run is written, so the next run counts the whole gap.
  const held = restoreHold(db);
  if (held) return { ...report, skipped: "held", detail: held };
  const refused = googleSignInRefused(db);
  if (refused) return { ...report, skipped: "sign-in", detail: `Google has refused this site's sign-ins since ${refused.since} (${refused.code}: is GOOGLE_CLIENT_SECRET right? After fixing it, sign in once yourself; signInHealth.ts)` };
  const probed = opts.probe ? await opts.probe(now) : { ok: false as const, reason: "unreachable" as const, detail: "the site was not checked" };
  if (!probed.ok) return { ...report, skipped: probed.reason, detail: probed.detail };
  const last = Date.parse(getSetting(db, LAST_RUN_KEY) ?? "");
  if (Number.isFinite(last) && last > now.getTime() + 5 * 60_000) return { ...report, skipped: "clock", detail: "it reads earlier than the last run" };
  const start = followUpStart(db, now);
  if (!start) return { ...report, skipped: "clock", detail: "it reads earlier than day 0" };
  const list = opts.invited ?? allowedEmails();

  const neverRead = () => db.prepare(
    `SELECT u.id, u.email, (u.apple_sub IS NOT NULL AND u.google_id IS NULL) AS apple_only, p.ui_lang, f.status, f.started_at, f.sent_at, f.delete_after,
            MAX(julianday(@start), COALESCE(julianday(u.created_at), julianday(@start))) AS day0,
            (SELECT COUNT(*) FROM users t WHERE lower(t.email) = lower(u.email)) AS same_address
     FROM users u
     LEFT JOIN user_profiles p ON p.user_id = u.id
     LEFT JOIN notice_follow_ups f ON f.user_id = u.id
     WHERE NOT EXISTS (SELECT 1 FROM privacy_notice_acks a WHERE a.user_id = u.id)
     ORDER BY f.status IS NOT NULL, julianday(f.started_at), day0, u.id`,
  ).all({ start: start.toISOString() }) as Candidate[];
  const stillNeverRead = (id: string) =>
    !db.prepare("SELECT 1 FROM privacy_notice_acks WHERE user_id = ?").get(id) && !!db.prepare("SELECT 1 FROM users WHERE id = ?").get(id);

  let candidates = neverRead();
  let appleAvailable=true;
  if(candidates.some(c=>c.apple_only)){
    try{appleAvailable=await (opts.appleProbe??(()=>appleSignInAvailable(opts.appUrl)))();}catch{appleAvailable=false;}
  }
  const providerAvailable=(c:Candidate)=>!c.apple_only||appleAvailable;
  if(!appleAvailable)report.providerUnavailable=candidates.filter(c=>c.apple_only).length;

  // Time she could not act does not count: a late check or run (or the first since the server
  // started) moves every date not yet reached later by the whole gap; an emailed account off the
  // invite list has its date moved later by every gap.
  const gap = Number.isFinite(last) ? Math.max(0, now.getTime() - last) : 0;
  const late = opts.afterStart ? gap > 0 : gap > FOLLOW_UP.lateCheckMinutes * 60_000;
  const movedRows: Candidate[] = [];
  const offList: Candidate[] = [];
  const today = bangkokDay(now.getTime());
  const journalOffList = getSetting(db, OFF_LIST_DAY_KEY) !== today;
  db.transaction(() => {
    const move = db.prepare("UPDATE notice_follow_ups SET delete_after = ? WHERE user_id = ? AND status = 'sent'");
    for (const c of candidates) {
      if (c.status !== "sent" || !c.delete_after || !(Date.parse(c.delete_after) > last)) continue;
      if (!late && isInvited(c.email, list) && providerAvailable(c)) continue;
      c.delete_after = new Date(Date.parse(c.delete_after) + gap).toISOString();
      move.run(c.delete_after, c.id);
      if (late) { movedRows.push(c); report.moved++; } else offList.push(c);
    }
    setSetting(db, LAST_RUN_KEY, nowIso);
    if (offList.length && journalOffList) setSetting(db, OFF_LIST_DAY_KEY, today);
  })();
  // Off the invite list, her date moves at every check but is journalled once a day (not a line every
  // few minutes for as long as she is off it): a restore that uses the journal then adds the whole
  // gap since the copy's last check anyway (afterStart), which covers that day.
  for (const c of [...movedRows, ...(journalOffList ? offList : [])]) {
    recordNoticeMail(c.id, { status: "sent", sentAt: c.sent_at, deleteAfter: c.delete_after }, now);
  }
  if (opts.check) return report;

  // A send that a crash left unfinished may have gone: never sent again, never a reason to delete.
  const unfinished = db.prepare("SELECT user_id FROM notice_follow_ups WHERE status = 'sending' AND julianday(started_at) < julianday(?) - 1")
    .pluck().all(nowIso) as string[];
  for (const id of unfinished) {
    if (db.prepare("UPDATE notice_follow_ups SET status = 'unknown' WHERE user_id = ? AND status = 'sending'").run(id).changes) {
      recordNoticeMail(id, { status: "unknown" }, now);
    }
  }
  for (const c of candidates) if (unfinished.includes(c.id) && c.status === "sending") c.status = "unknown";

  report.notInvited = candidates.filter((c) => !isInvited(c.email, list)).length;
  candidates = candidates.filter((c) => isInvited(c.email, list));
  candidates = candidates.filter(providerAvailable);
  report.twins = candidates.filter((c) => c.same_address > 1).length;
  candidates = candidates.filter((c) => c.same_address <= 1);

  // After the date in her email (which Cloudflare delivered), and still not read: the account goes,
  // CLOCK_TOLERANCE_MS after it (a clock that far ahead passes the site check).
  for (const c of candidates) {
    if (c.status !== "sent" || !c.delete_after || !(Date.parse(c.delete_after) + CLOCK_TOLERANCE_MS <= now.getTime())) continue;
    // Never for a Hide My Email address, whatever its row says (one written as 'sent' before the
    // address became a relay one, or put back by a journal): it is never emailed, and delivery there
    // is never confirmed.
    if (isRelayAddress(c.email)) continue;
    if (!stillNeverRead(c.id)) continue; // read it a moment ago (no await between this check and the delete)
    try {
      await deleteAccount(db, c.id, { uploadDir: opts.uploadDir, checkpoint: false });
      report.deleted++;
    } catch (err) {
      console.error("[StudyOS] notice follow-up: an account could not be deleted:", err);
    }
  }

  // Day 60: the one email. Accounts never tried come first; one where nothing was sent waits a day.
  const due = candidates.filter((c) =>
    julianToMs(c.day0) + FOLLOW_UP.emailDay * DAY <= now.getTime() &&
    (c.status === null || (c.status === "waiting" && !!c.started_at && Date.parse(c.started_at) + DAY <= now.getTime())));
  const limit = opts.perRun ?? FOLLOW_UP.perRun;
  let sent = 0;
  const pause = pauseState(db, now);
  if (pause.paused) report.paused = pause.paused;
  let unclearInARow = pause.count;
  const noteAnswer = (unclear: boolean) => {
    const next = unclear ? unclearInARow + 1 : 0;
    if (next !== unclearInARow || unclear) {
      setSetting(db, UNCLEAR_COUNT_KEY, String(next));
      if (unclear) setSetting(db, UNCLEAR_AT_KEY, nowIso);
    }
    unclearInARow = next;
    // What the warning says comes from here: for a day, or (at the limit) until the owner resumes it.
    if (unclear) report.paused = next >= FOLLOW_UP.unclearLimit ? "owner" : "day";
  };
  // Every change of state is also journalled (deletionJournal.ts), so a restored backup never sends it again.
  const settle = (id: string, status: string, dates?: { sentAt: string; deleteAfter: string }) => {
    const changed = dates
      ? db.prepare("UPDATE notice_follow_ups SET status = ?, sent_at = ?, delete_after = ? WHERE user_id = ? AND status = 'sending'")
        .run(status, dates.sentAt, dates.deleteAfter, id).changes
      : db.prepare("UPDATE notice_follow_ups SET status = ? WHERE user_id = ? AND status = 'sending'").run(status, id).changes;
    if (changed) recordNoticeMail(id, { status, ...dates }, now);
  };
  for (const c of due) {
    if (!sendsTo(c.email)) {
      // An address we never send to (mail.ts sendsTo: not plain, or Hide My Email, owner 2026-12-03
      // "Skip them"): no request, so no answer from Cloudflare, and the
      // count of unclear answers stays as it is; no mail settings, pause or limit is needed for it.
      // Never emailed, never deleted by this rule.
      if (!stillNeverRead(c.id)) continue;
      const marked = db.prepare(
        `INSERT INTO notice_follow_ups (user_id, status, started_at) VALUES (?, 'undeliverable', ?)
         ON CONFLICT(user_id) DO UPDATE SET status = 'undeliverable', started_at = excluded.started_at WHERE status = 'waiting'`,
      ).run(c.id, nowIso).changes;
      if (marked) {
        recordNoticeMail(c.id, { status: "undeliverable" }, now);
        report.undeliverable++;
      }
      continue;
    }
    if (!opts.mailer || report.paused || report.stoppedBecause || sent >= limit) { report.dueNotSent++; continue; }
    if (!stillNeverRead(c.id)) continue;
    const { lastDay, deleteAfter } = deletionDate(new Date(julianToMs(c.day0)), now);
    const mail = followUpEmail(lastDay, c.ui_lang === "en" ? "en" : "th", opts.appUrl);
    // Written BEFORE the request: a crash during it leaves 'sending', which is never a reason to delete.
    const claimed = db.prepare(
      `INSERT INTO notice_follow_ups (user_id, status, started_at) VALUES (?, 'sending', ?)
       ON CONFLICT(user_id) DO UPDATE SET status = 'sending', started_at = excluded.started_at WHERE status = 'waiting'`,
    ).run(c.id, nowIso).changes;
    if (claimed !== 1) continue;
    recordNoticeMail(c.id, { status: "sending" }, now);
    sent++;
    let result: SendOutcome;
    try { result = await opts.mailer.send({ to: c.email, ...mail }); } catch { result = { outcome: "unknown", why: "the mailer failed" }; }
    // Only UPDATEs from here: if she acknowledged meanwhile, her row is gone and stays gone.
    switch (result.outcome) {
      case "delivered":
        settle(c.id, "sent", { sentAt: nowIso, deleteAfter: deleteAfter.toISOString() });
        report.emailed++;
        noteAnswer(false);
        break;
      case "queued":
        settle(c.id, "unconfirmed");
        report.unconfirmed++;
        noteAnswer(false);
        break;
      case "undeliverable":
        settle(c.id, "undeliverable");
        report.undeliverable++;
        noteAnswer(false);
        break;
      case "unknown":
        // It may have gone: never again, never a deletion. Something may be wrong (here or at
        // Cloudflare): no more today, and none at all after FOLLOW_UP.unclearLimit in a row.
        settle(c.id, "unknown");
        report.unknown++;
        report.stoppedBecause = result.why;
        noteAnswer(true);
        break;
      default:
        // Nothing went: tried again a day later, after the others; no more this run.
        settle(c.id, "waiting");
        report.stoppedBecause = result.why;
        report.dueNotSent++;
    }
  }
  return report;
}

/**
 * Counts for the owner's status command (noticeFollowUpCli.ts): never an address. Day 0 as the run
 * reads it (followUpStart), without writing it: missing, unreadable or before FOLLOW_UP.from, it is
 * not known yet, nothing is due, and the dates given are the earliest (if the notice went live now).
 */
export function followUpStatus(db: DB, now: Date, invited: Set<string> = allowedEmails()) {
  const startRaw = db.prepare("SELECT value FROM settings WHERE key = ?").pluck().get(STATE_KEY) as string | undefined;
  const floor = startOfBangkokDay(FOLLOW_UP.from);
  const storedMs = startRaw === undefined ? NaN : Date.parse(startRaw);
  const startMs = Number.isFinite(storedMs) && storedMs >= floor ? storedMs : NaN;
  const day0Iso = new Date(Number.isFinite(startMs) ? startMs : Math.max(now.getTime(), floor)).toISOString();
  const rows = db.prepare(
    `SELECT u.email, f.status, f.started_at, f.delete_after,
            MAX(julianday(@start), COALESCE(julianday(u.created_at), julianday(@start))) AS day0,
            (SELECT COUNT(*) FROM users t WHERE lower(t.email) = lower(u.email)) AS same_address
     FROM users u LEFT JOIN notice_follow_ups f ON f.user_id = u.id
     WHERE NOT EXISTS (SELECT 1 FROM privacy_notice_acks a WHERE a.user_id = u.id)`,
  ).all({ start: day0Iso }) as { email: string; status: string | null; started_at: string | null; delete_after: string | null; day0: number; same_address: number }[];
  const invitedRows = rows.filter((r) => isInvited(r.email, invited));
  // As the run does: an address another account has in other capitals is left alone, and one we never
  // send to (mail.ts) is marked undeliverable on its day, never due.
  const canSignIn = invitedRows.filter((r) => r.same_address <= 1);
  const sendable = (r: (typeof rows)[number]) => sendsTo(r.email);
  const notYet = (r: (typeof rows)[number]) => r.status === null || r.status === "waiting";
  const canTry = (r: (typeof rows)[number]) =>
    r.status === null || (r.status === "waiting" && !!r.started_at && Date.parse(r.started_at) + DAY <= now.getTime());
  const byDay = (pick: (r: (typeof rows)[number]) => string | null) => {
    const m = new Map<string, number>();
    for (const r of canSignIn) { const d = pick(r); if (d) m.set(d, (m.get(d) ?? 0) + 1); }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  };
  const count = (status: string) => canSignIn.filter((r) => r.status === status).length;
  const started = Number.isFinite(startMs) ? bangkokDay(startMs) : null;
  const pause = pauseState(db, now);
  return {
    accounts: (db.prepare("SELECT COUNT(*) FROM users").pluck().get() as number),
    /** Day 0, as a day in Bangkok. */
    started,
    neverRead: rows.length,
    notInvited: rows.length - invitedRows.length,
    /** Never read it, on the invite list, but another account has the address in other capitals: left alone. */
    twins: invitedRows.length - canSignIn.length,
    /** Day 0 is not known yet: the dates in emailDays are the earliest, and none is due. */
    provisional: !Number.isFinite(startMs),
    notEmailedYet: canSignIn.filter((r) => notYet(r) && sendable(r)).length,
    /** Never read it, can sign in, but the address is one we never send to (not plain, or Hide My Email): marked undeliverable on its day. */
    unsendable: canSignIn.filter((r) => r.status === null && !sendable(r)).length,
    emailDue: Number.isFinite(startMs)
      ? canSignIn.filter((r) => sendable(r) && canTry(r) && julianToMs(r.day0) + FOLLOW_UP.emailDay * DAY <= now.getTime()).length
      : 0,
    emailDays: byDay((r) => (notYet(r) && sendable(r) ? bangkokDay(julianToMs(r.day0) + FOLLOW_UP.emailDay * DAY) : null)),
    waiting: count("waiting"),
    sending: count("sending"),
    unconfirmed: count("unconfirmed"),
    unknown: count("unknown"),
    undeliverable: count("undeliverable"),
    /** Delivered before a restore that may have lost her "I've read this": kept by the owner's resume. */
    kept: count("kept"),
    // As the run does: never a Hide My Email address, whatever its row says.
    deletionDays: byDay((r) => (r.status === "sent" && r.delete_after && !isRelayAddress(r.email) ? bangkokDay(Date.parse(r.delete_after) - DAY) : null)),
    /** Sending paused after unclear answers ("owner": until `resume`). */
    paused: pause.paused,
    unclearInARow: pause.count,
    /** A restore the journal could not fully put right: nothing is sent or deleted until `resume`. */
    held: restoreHold(db),
    /** Google refuses this site's sign-ins (signInHealth.ts): nothing is sent or deleted until one works. */
    signInRefused: googleSignInRefused(db),
  };
}
