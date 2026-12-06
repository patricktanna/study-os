/**
 * Accounts whose owner never reads the privacy notice (server/src/noticeFollowUp.ts, owner
 * 2026-12-03): one email on day 60, deletion after the date it gives (day 90 at the earliest, never
 * less than 30 days after the email), and every way it must do NOTHING: no mail settings, an email
 * not confirmed delivered (queued, bounced, unclear, interrupted), the notice not live, a wrong or
 * backward clock, the switch off, an account that cannot sign in, and anyone who read it. Never a
 * second email, and one failing address never holds up the others. The Cloudflare answers (mail.ts)
 * are read as the documentation says, and the email names the app's own buttons.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync, writeFileSync } from "node:fs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const uploads = mkdtempSync(join(tmpdir(), "notice-follow-up-"));
process.env.UPLOAD_DIR = uploads;

const { openDb } = await import("../src/db.js");
const { findOrCreateUser } = await import("../src/auth.js");
const { ackNotice } = await import("../src/privacyNotice.js");
const { FOLLOW_UP, deletionDate, followUpEmail, followUpStart, followUpStatus, keepEmailed, runNoticeFollowUp } = await import("../src/noticeFollowUp.js");
const { cloudflareMailer, isPlainAddress, isRelayAddress, mailerFromEnv, readAnswer, sendsTo } = await import("../src/mail.js");
const { RETENTION, runRetention, runNoticeCheck, clockLooksWrong, CLOCK_GUARD_DAYS } = await import("../src/retention.js");
const { googleSignInRefused, noteGoogleSignInError, noteGoogleSignInWorked } = await import("../src/signInHealth.js");
const { KEPT_ON_RESET } = await import("../src/accountReset.js");
const { HAND_HOLD_REASON, hold, keepAddress, printStatus, resume, sendTest } = await import("../src/noticeFollowUpCli.js");
const { DB_TIME_KEY, hashId, journalFile, markDatabaseTime, replayJournal, setJournalPath } = await import("../src/deletionJournal.js");
const { deleteAccount } = await import("../src/accountDelete.js");
const Database = (await import("better-sqlite3")).default;
const { siteProbe, googleAuthError, CLOCK_TOLERANCE_MS } = await import("../src/siteProbe.js");
/** The site answers from outside and the clock agrees (siteProbe.ts): a stand-in, no network. */
const OK_PROBE = async () => ({ ok: true as const });
type Mailer = import("../src/mail.js").Mailer;
type SendOutcome = import("../src/mail.js").SendOutcome;

const DAY = 86_400_000;
const START = new Date("2026-12-07T03:00:00Z"); // 10:00 in Bangkok, the day the notice starts
const at = (days: number, from = START) => new Date(from.getTime() + days * DAY);
const SITE = "https://termtrail.com";
/** The next midnight in Bangkok after `d`, as an ISO time. */
const bangkokMidnightAfter = (d: Date) => new Date(Date.parse(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d)}T00:00:00+07:00`) + DAY).toISOString();

afterEach(() => { vi.restoreAllMocks(); setJournalPath(null); });

/** A mailer that records what it was given and answers `answer` (by default: delivered). */
function fakeMailer(answer: (to: string) => SendOutcome = () => ({ outcome: "delivered" })) {
  const sent: { to: string; subject: string; text: string }[] = [];
  const mailer: Mailer = { async send(msg) { sent.push(msg); return answer(msg.to); } };
  return { mailer, sent };
}

/** A fresh database with accounts made before the notice started, last signed in recently (so the clock guard is quiet). */
function setup(emails: string[], made = new Date("2026-12-01T05:00:00Z")) {
  const db = openDb(":memory:");
  // A new database holds the single-user era's account (migration 013): out of the way here.
  db.prepare("DELETE FROM users WHERE id = 'legacy-user-0001'").run();
  const ids = emails.map((email) => {
    const id = findOrCreateUser(db, { email });
    db.prepare("UPDATE users SET created_at = ?, last_login_at = ? WHERE id = ?").run(made.toISOString(), made.toISOString(), id);
    return id;
  });
  return { db, ids };
}
const exists = (db: ReturnType<typeof openDb>, id: string) => !!db.prepare("SELECT 1 FROM users WHERE id = ?").get(id);
const row = (db: ReturnType<typeof openDb>, id: string) =>
  db.prepare("SELECT status, sent_at, delete_after FROM notice_follow_ups WHERE user_id = ?").get(id) as { status: string; sent_at: string | null; delete_after: string | null } | undefined;
/** Someone signs in now and then, so the clock guard (no sign-in for 45 days) stays quiet at `when`. */
const keepClockQuiet = (db: ReturnType<typeof openDb>, when: Date) => {
  const id = findOrCreateUser(db, { email: `clock-${when.getTime()}@example.com` });
  db.prepare("UPDATE users SET created_at = ?, last_login_at = ? WHERE id = ?").run(at(-200, when).toISOString(), at(-1, when).toISOString(), id);
  ackNotice(db, id, "2026-12-07", "th", at(-1, when));
};
/** As if the server had run its checks every few minutes until now (so no time counts as time she could not act). */
const ranHourly = (db: ReturnType<typeof openDb>, now: Date) =>
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('notice:follow-up-last-run', ?)").run(new Date(now.getTime() - FOLLOW_UP.checkMinutes * 60_000).toISOString());
const run = (db: ReturnType<typeof openDb>, now: Date, mailer: Mailer | null, extra: Partial<Parameters<typeof runNoticeFollowUp>[1]> = {}, { hourly = true } = {}) => {
  keepClockQuiet(db, now);
  if (hourly) ranHourly(db, now);
  return runNoticeFollowUp(db, { now, mailer, appUrl: SITE, live: true, clockWrong: clockLooksWrong(db, now), uploadDir: uploads, invited: new Set(), probe: OK_PROBE, ...extra });
};

describe("the numbers", () => {
  it("are 60 and 90 days, at least 30 days' warning, from 7 December 2026; the policy's RETENTION quotes them", () => {
    expect(FOLLOW_UP).toMatchObject({ emailDay: 60, deleteDay: 90, warningDays: 30, from: "2026-12-07" });
    expect(FOLLOW_UP.deleteDay - FOLLOW_UP.emailDay).toBe(FOLLOW_UP.warningDays);
    expect(RETENTION.unreadNoticeEmailDay).toBe(60);
    expect(RETENTION.unreadNoticeDeleteDay).toBe(90);
  });

  it("the last day is day 90 in Bangkok, or 30 days after a late email; the account goes only once that day is over", () => {
    const d = deletionDate(START, at(60));
    expect(d.lastDay).toBe("2027-03-07");
    expect(d.deleteAfter.toISOString()).toBe("2027-03-07T17:00:00.000Z"); // midnight in Bangkok, 8 March
    // Sent late (day 80): 30 days from the email.
    expect(deletionDate(START, at(80)).lastDay).toBe("2027-03-27");
    // Never less than 90 days from day 0, nor 30 from the email, whatever the hour.
    for (const h of [0, 7, 16.99, 17, 23.5]) {
      const day0 = new Date(START.getTime() + h * 3_600_000);
      const sent = at(60, day0);
      const { deleteAfter } = deletionDate(day0, sent);
      expect(deleteAfter.getTime() - day0.getTime()).toBeGreaterThanOrEqual(90 * DAY);
      expect(deleteAfter.getTime() - sent.getTime()).toBeGreaterThanOrEqual(30 * DAY);
    }
    // An email this server sends at 23:55 in Bangkok by a clock up to CLOCK_TOLERANCE_MS behind (the
    // site check lets that through) may really go just after midnight: the 30 days still hold.
    for (const late of [80, 100]) {
      const sent = new Date(Date.parse(bangkokMidnightAfter(at(late))) - 5 * 60_000);
      const { deleteAfter } = deletionDate(START, sent);
      expect(deleteAfter.getTime() - (sent.getTime() + CLOCK_TOLERANCE_MS)).toBeGreaterThanOrEqual(30 * DAY);
    }
  });

  it("day 0 is written once, never before 7 December 2026, and never moved earlier: a clock behind it skips the run", () => {
    const { db } = setup([]);
    const stored = () => db.prepare("SELECT value FROM settings WHERE key = 'notice:follow-up-from'").pluck().get();
    expect(followUpStart(db, new Date("2026-12-04T00:00:00Z"))).toBeNull(); // before 7 December: nothing written
    expect(stored()).toBeUndefined();
    expect(followUpStart(db, START)?.toISOString()).toBe(START.toISOString());
    expect(followUpStart(db, at(30))?.toISOString()).toBe(START.toISOString());
    // The clock goes back (an hour, or to 2001 after a lost battery): skipped, and day 0 stays.
    expect(followUpStart(db, at(-1 / 24))).toBeNull();
    expect(followUpStart(db, new Date("2001-01-01T00:00:00Z"))).toBeNull();
    expect(stored()).toBe(START.toISOString());
    expect(followUpStart(db, at(31))?.toISOString()).toBe(START.toISOString());
    // Written while the clock ran ahead: skipped until real time passes it, never moved earlier.
    const db2 = setup([]).db;
    db2.prepare("INSERT INTO settings (key, value) VALUES ('notice:follow-up-from', ?)").run(at(400).toISOString());
    expect(followUpStart(db2, at(10))).toBeNull();
    expect(followUpStart(db2, at(401))?.toISOString()).toBe(at(400).toISOString());
    // Unreadable, or before 7 December: written as now (never earlier than the notice really started).
    for (const bad of ["garbage", "2026-11-01T00:00:00.000Z"]) {
      const db3 = setup([]).db;
      db3.prepare("INSERT INTO settings (key, value) VALUES ('notice:follow-up-from', ?)").run(bad);
      expect(followUpStart(db3, at(5))?.toISOString()).toBe(at(5).toISOString());
    }
  });
});

describe("the one email and the deletion", () => {
  it("day 59: nothing; day 60: one email with the date; never a second; after the date: the account is gone", async () => {
    const { db, ids: [a] } = setup(["a@example.com"]);
    const { mailer, sent } = fakeMailer();
    expect((await run(db, START, mailer)).emailed).toBe(0); // day 0 recorded
    expect((await run(db, at(59.9), mailer)).emailed).toBe(0);
    const r = await run(db, at(60), mailer);
    expect(r).toMatchObject({ emailed: 1, deleted: 0, undeliverable: 0 });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("a@example.com");
    expect(sent[0].text).toContain("7 มีนาคม 2570");
    expect(sent[0].text).toContain("7 March 2027");
    expect(row(db, a)).toMatchObject({ status: "sent", delete_after: "2027-03-07T17:00:00.000Z" });
    expect((await run(db, at(70), mailer)).emailed).toBe(0);
    expect(sent).toHaveLength(1);
    // The last moment of 7 March in Bangkok, and the clock's margin after it: still there.
    expect((await run(db, new Date("2027-03-07T16:59:59.999Z"), mailer)).deleted).toBe(0);
    expect((await run(db, new Date(Date.parse("2027-03-07T17:00:00.000Z") + CLOCK_TOLERANCE_MS - 1), mailer)).deleted).toBe(0);
    expect(exists(db, a)).toBe(true);
    const gone = await run(db, new Date(Date.parse("2027-03-07T17:00:00.000Z") + CLOCK_TOLERANCE_MS), mailer);
    expect(gone.deleted).toBe(1);
    expect(exists(db, a)).toBe(false);
    expect(row(db, a)).toBeUndefined();
    expect(sent).toHaveLength(1);
  });

  it("reading the notice at any point stops it: no email, or no deletion, and the record of the email goes", async () => {
    const { db, ids: [early, late] } = setup(["early@example.com", "late@example.com"]);
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    ackNotice(db, early, "2026-12-07", "en", at(10));
    await run(db, at(60), mailer);
    expect(sent.map((m) => m.to)).toEqual(["late@example.com"]);
    expect(row(db, late)?.status).toBe("sent");
    ackNotice(db, late, "2026-12-07", "th", at(80));
    expect(row(db, late)).toBeUndefined(); // at that moment, not at the next hourly run
    const r = await run(db, at(200), mailer);
    expect(r.deleted).toBe(0);
    expect(exists(db, early) && exists(db, late)).toBe(true);
    expect(row(db, late)).toBeUndefined();
  });

  it("a record left beside an acknowledgement goes in the next run, even with the switch off", async () => {
    const { db, ids: [a] } = setup(["leftover@example.com"]);
    ackNotice(db, a, "2026-12-07", "th", at(1));
    db.prepare("INSERT INTO notice_follow_ups (user_id, status, started_at) VALUES (?, 'unknown', ?)").run(a, at(0).toISOString());
    await run(db, at(2), null, { off: true });
    expect(row(db, a)).toBeUndefined();
  });

  it("an acknowledgement of any version counts: only accounts that never read one are counted", async () => {
    const { db, ids: [a] } = setup(["older-version@example.com"]);
    ackNotice(db, a, "2026-12-07", "th", at(1), "b".repeat(64)); // an earlier text of the same version
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    await run(db, at(61), mailer);
    expect(sent).toHaveLength(0);
  });

  it("an account made after the notice started counts from the day it was made", async () => {
    const { db } = setup([]);
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    const id = findOrCreateUser(db, { email: "new@example.com" });
    db.prepare("UPDATE users SET created_at = ?, last_login_at = ? WHERE id = ?").run(at(20).toISOString(), at(20).toISOString(), id);
    await run(db, at(79), mailer);
    expect(sent).toHaveLength(0);
    await run(db, at(80), mailer);
    expect(sent).toHaveLength(1);
    expect(row(db, id)?.delete_after).toBe(deletionDate(at(20), at(80)).deleteAfter.toISOString());
  });

  it("puts her app language first", async () => {
    const { db, ids: [th, en] } = setup(["th@example.com", "en@example.com"]);
    db.prepare("UPDATE user_profiles SET ui_lang = 'en' WHERE user_id = ?").run(en);
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    await run(db, at(60), mailer);
    const byTo = Object.fromEntries(sent.map((m) => [m.to, m]));
    expect(byTo["th@example.com"].text.startsWith("สวัสดี")).toBe(true);
    expect(byTo["en@example.com"].text.startsWith("Hello,")).toBe(true);
    expect(byTo["en@example.com"].subject.startsWith("Termtrail: sign in by")).toBe(true);
    expect(byTo["th@example.com"].subject.startsWith("Termtrail: เข้าสู่ระบบภายใน")).toBe(true);
    expect(th).not.toBe(en);
  });
});

describe("it does nothing when it must not", () => {
  it("no mail settings: no email, and so no deletion, however long", async () => {
    const { db, ids: [a] } = setup(["no-mail@example.com"]);
    await run(db, START, null);
    const r = await run(db, at(60), null);
    expect(r).toMatchObject({ emailed: 0, dueNotSent: 1, deleted: 0 });
    expect((await run(db, at(400), null)).deleted).toBe(0);
    expect(exists(db, a)).toBe(true);
    expect(row(db, a)).toBeUndefined();
  });

  it("mail set up late (day 80): the email goes then, and gives 30 days from then", async () => {
    const { db, ids: [a] } = setup(["late-mail@example.com"]);
    await run(db, START, null);
    await run(db, at(70), null);
    const { mailer, sent } = fakeMailer();
    await run(db, at(80), mailer);
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toContain("27 March 2027");
    expect((await run(db, at(105), mailer)).deleted).toBe(0);
    expect((await run(db, new Date(Date.parse("2027-03-27T17:00:00Z") + CLOCK_TOLERANCE_MS), mailer)).deleted).toBe(1);
    expect(exists(db, a)).toBe(false);
  });

  it("only a DELIVERED email leads to a deletion: queued, bounced, suppressed or unclear are kept, and never emailed again", async () => {
    const { db, ids } = setup(["queued@example.com", "bounce@example.com", "suppressed@example.com", "unclear@example.com"]);
    const answers: Record<string, SendOutcome> = {
      "queued@example.com": { outcome: "queued" },
      "bounce@example.com": { outcome: "undeliverable", why: "permanent bounce" },
      "suppressed@example.com": { outcome: "undeliverable", why: "suppressed address" },
      "unclear@example.com": { outcome: "unknown", why: "no answer from Cloudflare" },
    };
    const { mailer, sent } = fakeMailer((to) => answers[to]);
    await run(db, START, mailer);
    // An unclear answer ends the run and pauses sending for a day; the rest go after that.
    for (const h of [0, 1, 2, 3, 4]) await run(db, at(60 + h / 24), mailer);
    for (let d = 61; d <= 500; d += 7) await run(db, at(d), mailer);
    expect(sent.map((m) => m.to).sort()).toEqual(Object.keys(answers).sort()); // each exactly once
    const status = Object.fromEntries(ids.map((id) => [db.prepare("SELECT email FROM users WHERE id = ?").pluck().get(id), row(db, id)?.status]));
    expect(status).toEqual({ "queued@example.com": "unconfirmed", "bounce@example.com": "undeliverable", "suppressed@example.com": "undeliverable", "unclear@example.com": "unknown" });
    for (const id of ids) expect(exists(db, id)).toBe(true);
  });

  it("an unclear answer (no answer in time, Cloudflare failing) is never followed by a second email; sending waits a day", async () => {
    const { db, ids } = setup(["u1@example.com", "u2@example.com", "u3@example.com"]);
    let first: string | null = null;
    const { mailer, sent } = fakeMailer((to) => { first ??= to; return to === first ? { outcome: "unknown", why: "Cloudflare answered 502" } : { outcome: "delivered" }; });
    await run(db, START, mailer);
    expect(await run(db, at(60), mailer)).toMatchObject({ emailed: 0, unknown: 1, dueNotSent: 2, stoppedBecause: "Cloudflare answered 502" });
    expect(await run(db, at(60 + 23 / 24), mailer)).toMatchObject({ emailed: 0, paused: "day", dueNotSent: 2 });
    expect((await run(db, at(61), mailer)).emailed).toBe(2);
    for (let h = 2; h < 48; h++) await run(db, at(60 + h / 24), mailer);
    expect(sent.filter((m) => m.to === first)).toHaveLength(1);
    expect(sent).toHaveLength(3);
    await run(db, at(200), mailer);
    expect(ids.filter((id) => exists(db, id))).toHaveLength(1); // only the unclear one is kept
  });

  it("nothing sent (a rate limit, a refusal): no more that hour; that account waits a day, behind the others", async () => {
    const { db, ids } = setup(["r1@example.com", "r2@example.com", "r3@example.com"]);
    let answer: SendOutcome = { outcome: "retry", why: "rate limit (429)" };
    const { mailer, sent } = fakeMailer(() => answer);
    await run(db, START, mailer);
    const r = await run(db, at(60), mailer);
    expect(r).toMatchObject({ emailed: 0, dueNotSent: 3, stoppedBecause: "rate limit (429)" });
    expect(sent).toHaveLength(1); // stopped after the first
    expect(ids.map((id) => row(db, id)?.status).filter(Boolean)).toEqual(["waiting"]);
    answer = { outcome: "stop", why: "Cloudflare refused the request (401, code 10101)" };
    expect((await run(db, at(60.1), mailer)).stoppedBecause).toMatch(/401/);
    expect(sent[1].to).not.toBe(sent[0].to); // the next account, not the same one again
    answer = { outcome: "delivered" };
    expect((await run(db, at(60.2), mailer)).emailed).toBe(1); // the one not tried yet; the two tried wait a day
    expect((await run(db, at(61.2), mailer)).emailed).toBe(2);
    expect(new Set(sent.map((m) => m.to)).size).toBe(3);
    for (const id of ids) expect(row(db, id)?.status).toBe("sent");
  });

  it("one address that is always refused never holds up the others, and is never deleted", async () => {
    const { db, ids } = setup(Array.from({ length: 4 }, (_, i) => `h${i}@example.com`));
    let bad: string | null = null;
    const { mailer, sent } = fakeMailer((to) => {
      bad ??= to;
      return to === bad ? { outcome: "stop", why: "Cloudflare refused the request (400, code 10001)" } : { outcome: "delivered" };
    });
    await run(db, START, mailer);
    await run(db, at(60), mailer);
    expect((await run(db, at(60 + 1 / 24), mailer)).emailed).toBe(3);
    await run(db, at(61.1), mailer);
    expect(sent.filter((m) => m.to === bad)).toHaveLength(2); // once a day at most
    await run(db, at(200), mailer);
    const left = ids.filter((id) => exists(db, id));
    expect(left).toHaveLength(1);
    expect(db.prepare("SELECT email FROM users WHERE id = ?").pluck().get(left[0])).toBe(bad);
  });

  it("a mailer that throws: it may have gone, so never again and never a deletion", async () => {
    const { db, ids: [a] } = setup(["throws@example.com"]);
    let calls = 0;
    const mailer: Mailer = { send: async () => { calls++; throw new Error("boom"); } };
    await run(db, START, mailer);
    expect(await run(db, at(60), mailer)).toMatchObject({ emailed: 0, unknown: 1 });
    expect(row(db, a)?.status).toBe("unknown");
    await run(db, at(62), mailer);
    expect(calls).toBe(1);
    expect((await run(db, at(500), mailer)).deleted).toBe(0);
    expect(exists(db, a)).toBe(true);
  });

  it("after 3 unclear answers in a row, sending waits for the owner (resume); a clear answer in between starts the count again", async () => {
    const { db } = setup(Array.from({ length: 6 }, (_, i) => `p${i}@example.com`));
    let answer: SendOutcome = { outcome: "unknown", why: "no answer from Cloudflare" };
    const { mailer, sent } = fakeMailer(() => answer);
    await run(db, START, mailer);
    expect((await run(db, at(60), mailer)).unknown).toBe(1);
    answer = { outcome: "delivered" };
    expect((await run(db, at(61), mailer)).emailed).toBe(5); // a clear answer: the count starts again
    expect(followUpStatus(db, at(61), new Set())).toMatchObject({ paused: null, unclearInARow: 0 });

    const two = setup(Array.from({ length: 5 }, (_, i) => `q${i}@example.com`));
    const m2 = fakeMailer(() => ({ outcome: "unknown", why: "Cloudflare answered 503" }));
    await run(two.db, START, m2.mailer);
    for (const d of [60, 61, 62]) {
      const r = await run(two.db, at(d), m2.mailer);
      expect(r.unknown).toBe(1);
      expect(r.paused).toBe(d === 62 ? "owner" : "day"); // the third says: until the owner resumes it
    }
    const paused = await run(two.db, at(70), m2.mailer);
    expect(paused).toMatchObject({ paused: "owner", unknown: 0, dueNotSent: 2 });
    expect(m2.sent).toHaveLength(3); // three accounts lost their email at most, not one an hour
    expect(followUpStatus(two.db, at(70), new Set())).toMatchObject({ paused: "owner", unclearInARow: 3 });
    const lines: string[] = [];
    expect(resume(two.db, (l) => lines.push(l), at(70))).toBe(0);
    expect(lines.join(" ")).toMatch(/Resumed/);
    expect(followUpStatus(two.db, at(70), new Set()).paused).toBeNull();
    expect((await run(two.db, at(70.1), m2.mailer)).unknown).toBe(1);
    expect(sent).toHaveLength(6);
  });

  it("acknowledging while the email is being sent: the record does not come back", async () => {
    const { db, ids: [a] } = setup(["meanwhile@example.com"]);
    const mailer: Mailer = { send: async () => { ackNotice(db, a, "2026-12-07", "th", at(60)); return { outcome: "delivered" }; } };
    await run(db, START, mailer);
    expect((await run(db, at(60), mailer)).emailed).toBe(1);
    expect(row(db, a)).toBeUndefined();
    expect((await run(db, at(200), mailer)).deleted).toBe(0);
    expect(exists(db, a)).toBe(true);
  });

  it("at most FOLLOW_UP.perRun emails a run", async () => {
    const { db } = setup(Array.from({ length: 5 }, (_, i) => `many${i}@example.com`));
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    expect((await run(db, at(60), mailer, { perRun: 2 }))).toMatchObject({ emailed: 2, dueNotSent: 3 });
    expect((await run(db, at(60.05), mailer, { perRun: 2 })).emailed).toBe(2);
    expect((await run(db, at(60.1), mailer, { perRun: 2 })).emailed).toBe(1);
    expect(sent).toHaveLength(5);
  });

  it("time she could not act is added: the notice not live for 50 days moves her date 50 days later", async () => {
    const { db, ids: [a] } = setup(["blocked@example.com"]);
    const { mailer } = fakeMailer();
    await run(db, START, mailer);
    await run(db, at(60), mailer);
    expect(row(db, a)?.delete_after).toBe("2027-03-07T17:00:00.000Z");
    await run(db, at(70), mailer);
    expect(await run(db, at(95), mailer, { live: false }, { hourly: false })).toMatchObject({ skipped: "notice not live" });
    // Live again on day 120: not deleted, the date is 50 days later.
    const back = await run(db, at(120), mailer, {}, { hourly: false });
    expect(back).toMatchObject({ deleted: 0, moved: 1 });
    const due = Date.parse("2027-03-07T17:00:00.000Z") + 50 * DAY;
    expect(row(db, a)?.delete_after).toBe(new Date(due).toISOString());
    expect((await run(db, new Date(due - 60_000), mailer)).deleted).toBe(0);
    expect((await run(db, new Date(due + CLOCK_TOLERANCE_MS), mailer)).deleted).toBe(1);
    expect(exists(db, a)).toBe(false);
  });

  it("the server down for a day moves every date not yet reached by that day; normal hourly runs move nothing", async () => {
    const { db, ids: [a] } = setup(["down@example.com"]);
    const { mailer } = fakeMailer();
    await run(db, START, mailer);
    await run(db, at(60), mailer);
    for (let h = 1; h <= 5; h++) expect((await run(db, at(60 + h / 24), mailer)).moved).toBe(0);
    await run(db, at(80), mailer, {}, { hourly: false }); // the last run was day 60 + 5 h
    expect(row(db, a)?.delete_after).toBe(new Date(Date.parse("2027-03-07T17:00:00.000Z") + at(80).getTime() - at(60 + 5 / 24).getTime()).toISOString());
  });

  it('holds Apple-only accounts while Apple is off or refuses access, adding every blocked interval to their deadline',async()=>{
    const {db,ids:[a]}=setup(['apple-only@example.com']);
    db.prepare("UPDATE users SET apple_sub='test-apple-only',google_id=NULL WHERE id=?").run(a);
    const {mailer,sent}=fakeMailer();
    await run(db,START,mailer,{appleProbe:async()=>false});
    expect(await run(db,at(60),mailer,{appleProbe:async()=>false})).toMatchObject({emailed:0,deleted:0,providerUnavailable:1});
    expect(sent).toHaveLength(0);
    await run(db,at(61),mailer,{appleProbe:async()=>true});
    expect(sent).toHaveLength(1);
    const before=Date.parse(row(db,a)!.delete_after!);
    for(let m=5;m<=180;m+=5)await run(db,new Date(at(61).getTime()+m*60000),mailer,{appleProbe:async()=>false,check:true},{hourly:false});
    expect(Date.parse(row(db,a)!.delete_after!)-before).toBe(3*3600000);
    await run(db,at(100),mailer,{appleProbe:async()=>false});
    expect(exists(db,a)).toBe(true);
    expect(sent).toHaveLength(1);
  });

  it("an emailed account taken off the invite list keeps its time: its date moves later while it cannot sign in", async () => {
    const { db, ids: [a] } = setup(["listed@example.com"]);
    const { mailer } = fakeMailer();
    const listed = new Set(["listed@example.com"]);
    const other = new Set(["someone-else@example.com"]);
    await run(db, START, mailer, { invited: listed });
    await run(db, at(60), mailer, { invited: listed });
    await run(db, at(70), mailer, { invited: listed });
    const before = Date.parse(row(db, a)!.delete_after!);
    // Three hours of checks, every five minutes, while she is off the list.
    for (let m = 5; m <= 180; m += 5) await run(db, new Date(at(70).getTime() + m * 60_000), mailer, { invited: other, check: true }, { hourly: false });
    expect(Date.parse(row(db, a)!.delete_after!) - before).toBe(3 * 3_600_000);
    await run(db, at(95), mailer, { invited: other }); // still off the list on her date: kept
    expect(exists(db, a)).toBe(true);
  });

  it("off the invite list, her date moves at every check but is journalled once a day and never reported as time students could not act", async () => {
    const journal = join(mkdtempSync(join(tmpdir(), "notice-offlist-")), "deletions.journal");
    setJournalPath(journal);
    const { db, ids } = setup(["one@example.com", "two@example.com", "three@example.com"]);
    const { mailer } = fakeMailer();
    const listed = new Set(["one@example.com", "two@example.com", "three@example.com"]);
    const other = new Set(["someone-else@example.com"]);
    await run(db, START, mailer, { invited: listed });
    await run(db, at(60), mailer, { invited: listed });
    const before = ids.map((id) => Date.parse(row(db, id)!.delete_after!));
    const mailLines = () => readFileSync(journal, "utf8").split("\n").filter((l) => l.startsWith("notice-mail")).length;
    const linesBefore = mailLines();
    // Two days of checks every five minutes, all three off the list.
    let moved = 0;
    for (let m = 5; m <= 2 * 24 * 60; m += 5) {
      moved += (await run(db, new Date(at(60).getTime() + m * 60_000), mailer, { invited: other, check: true }, { hourly: false })).moved;
    }
    expect(moved).toBe(0);
    ids.forEach((id, i) => expect(Date.parse(row(db, id)!.delete_after!) - before[i]!).toBe(2 * DAY));
    // At most one line a day for each (the days in Bangkok the checks touched: three), not 576 each.
    expect(mailLines() - linesBefore).toBeLessThanOrEqual(3 * 3);
    expect(mailLines() - linesBefore).toBeGreaterThanOrEqual(3 * 2);
    setJournalPath(null);
  });

  it("a clock that goes back before the last run does nothing", async () => {
    const { db } = setup(["backwards@example.com"]);
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    await run(db, at(61), mailer);
    expect(sent).toHaveLength(1);
    expect(await run(db, at(30), mailer, {}, { hourly: false })).toMatchObject({ skipped: "clock" });
  });

  it("a send interrupted by a crash ('sending') may have gone: never a reason to delete, never sent again", async () => {
    const { db, ids: [a] } = setup(["crash@example.com"]);
    await run(db, START, null);
    db.prepare("INSERT INTO notice_follow_ups (user_id, status, started_at) VALUES (?, 'sending', ?)").run(a, at(60).toISOString());
    const { mailer, sent } = fakeMailer();
    await run(db, at(60.5), mailer);
    expect(row(db, a)?.status).toBe("sending");
    await run(db, at(61.1), mailer);
    expect(row(db, a)?.status).toBe("unknown");
    expect((await run(db, at(500), mailer)).deleted).toBe(0);
    expect(sent).toHaveLength(0);
    expect(exists(db, a)).toBe(true);
  });

  it("the notice not live, the switch off, or a wrong clock: nothing at all (not even day 0)", async () => {
    const { db, ids: [a] } = setup(["quiet@example.com"]);
    const { mailer, sent } = fakeMailer();
    expect(await run(db, at(100), mailer, { live: false })).toMatchObject({ skipped: "notice not live" });
    expect(await run(db, at(100), mailer, { off: true })).toMatchObject({ skipped: "off" });
    expect(await run(db, at(100), mailer, { clockWrong: true })).toMatchObject({ skipped: "clock" });
    expect(sent).toHaveLength(0);
    expect(db.prepare("SELECT COUNT(*) FROM settings WHERE key = 'notice:follow-up-from'").pluck().get()).toBe(0);
    expect(exists(db, a)).toBe(true);
  });

  it("before 7 December 2026 nothing starts; a clock that goes back before day 0 does nothing and moves nothing", async () => {
    const { db, ids: [a] } = setup(["early-clock@example.com"]);
    const { mailer, sent } = fakeMailer();
    expect(await run(db, new Date("2026-12-05T00:00:00Z"), mailer)).toMatchObject({ skipped: "not started" });
    await run(db, at(10), mailer); // day 0 = day 10
    expect(await run(db, at(5), mailer)).toMatchObject({ skipped: "clock" });
    expect((await run(db, at(69.9), mailer)).emailed).toBe(0); // day 0 did not move back to day 5
    expect((await run(db, at(70), mailer)).emailed).toBe(1);
    expect(sent[0].text).toContain("17 March 2027"); // day 10 + 90
    expect(exists(db, a)).toBe(true);
  });

  it("the clock guard is the 2-year rule's: nobody signed in for 45 days", () => {
    const { db } = setup(["guard@example.com"], at(-1));
    expect(clockLooksWrong(db, at(CLOCK_GUARD_DAYS - 2))).toBe(false);
    expect(clockLooksWrong(db, at(CLOCK_GUARD_DAYS + 1))).toBe(true);
    expect(clockLooksWrong(openDb(":memory:"), at(0))).toBe(false);
  });

  it("an account not on the invite list cannot sign in: neither emailed nor deleted, only counted", async () => {
    const { db, ids: [inv, out] } = setup(["invited@example.com", "outside@example.com"]);
    const { mailer, sent } = fakeMailer();
    const invited = new Set(["invited@example.com"]);
    await run(db, START, mailer, { invited });
    const r = await run(db, at(60), mailer, { invited });
    expect(r).toMatchObject({ emailed: 1, notInvited: 1 });
    expect(sent.map((m) => m.to)).toEqual(["invited@example.com"]);
    expect((await run(db, at(200), mailer, { invited })).deleted).toBe(1);
    expect(exists(db, inv)).toBe(false);
    expect(exists(db, out)).toBe(true);
  });
});

describe("through the hourly jobs (retention.ts)", () => {
  it("runs with the mailer it is given, and logs counts only, never an address", async () => {
    const { db, ids: [a] } = setup(["logged@example.com"]);
    const { mailer } = fakeMailer();
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    keepClockQuiet(db, START);
    await runRetention(db, { now: START, mailer, appUrl: SITE, siteProbe: OK_PROBE });
    keepClockQuiet(db, at(60));
    ranHourly(db, at(60));
    const report = await runRetention(db, { now: at(60), mailer, appUrl: SITE, siteProbe: OK_PROBE });
    expect(report.notice.emailed).toBe(1);
    keepClockQuiet(db, at(91));
    ranHourly(db, at(91));
    expect((await runRetention(db, { now: at(91), mailer, appUrl: SITE, siteProbe: OK_PROBE })).notice.deleted).toBe(1);
    expect(exists(db, a)).toBe(false);
    const lines = [...log.mock.calls, ...warn.mock.calls].map((c) => c.join(" ")).join("\n");
    expect(lines).toMatch(/notice emails 1/);
    expect(lines).toMatch(/notice deletions 1/);
    expect(lines).not.toMatch(/@example\.com/);
    expect(lines).not.toContain(a);
  });

  it("warns when emails are due and no mail is set up", async () => {
    const { db } = setup(["unsent@example.com"]);
    vi.spyOn(console, "log").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    keepClockQuiet(db, START);
    await runRetention(db, { now: START, siteProbe: OK_PROBE });
    keepClockQuiet(db, at(61));
    await runRetention(db, { now: at(61), siteProbe: OK_PROBE });
    expect(warn.mock.calls.map((c) => c.join(" ")).join("\n")).toMatch(/1 accounts are due the privacy-notice email, but no mail is set up/);
  });

  it("warns when sending waits for the owner", async () => {
    const { db } = setup(["waits@example.com"]);
    vi.spyOn(console, "log").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    db.prepare("INSERT INTO settings (key, value) VALUES ('notice:follow-up-unclear-count', '3')").run();
    keepClockQuiet(db, START);
    await runRetention(db, { now: START, mailer: fakeMailer().mailer, siteProbe: OK_PROBE });
    keepClockQuiet(db, at(61));
    ranHourly(db, at(61));
    await runRetention(db, { now: at(61), mailer: fakeMailer().mailer, siteProbe: OK_PROBE });
    expect(warn.mock.calls.map((c) => c.join(" ")).join("\n")).toMatch(/paused after 3 unclear answers in a row; 1 accounts are due one/);
  });

  it("is scheduled with the mailer, the site's address and the switch, and checks the site from outside at that address", () => {
    const index = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
    expect(index).toMatch(/scheduleRetention\(db, \{ dbPath: env\.dbPath, uploadDir: env\.uploadDir, logDir: env\.logDir, mailer, mailProblem, appUrl: env\.appUrl, google: googleSignInSettings\(\), noticeFollowUpOff: env\.noticeFollowUpOff \}\)/);
    const retention = readFileSync(new URL("../src/retention.ts", import.meta.url), "utf8");
    const schedule = retention.slice(retention.indexOf("export function scheduleRetention("));
    expect(schedule).toMatch(/const jobs = \{ \.\.\.opts, siteProbe: opts\.siteProbe \?\? siteProbe\(opts\.appUrl \?\? "", opts\.google \?\? null\), session: \{ afterStart: true \} \};/);
    // Google is asked about exactly what the sign-in itself uses (auth.ts).
    const auth = readFileSync(new URL("../src/auth.ts", import.meta.url), "utf8");
    expect(auth).toMatch(/const google = googleSignInSettings\(\);\s*if \(google\.clientId\) \{/);
    expect(auth).toMatch(/clientID: google\.clientId,\s*clientSecret: google\.clientSecret,\s*callbackURL: google\.callbackUrl,/);
    expect(schedule).toMatch(/await runHourly\(db, jobs\)/);
    // Between the hourly runs, the site check every FOLLOW_UP.checkMinutes, never during a run.
    expect(schedule).toMatch(/checking = runNoticeCheck\(db, jobs\)/);
    expect(schedule).toMatch(/setInterval\(check, FOLLOW_UP\.checkMinutes \* 60_000\)\.unref\(\);/);
    expect(schedule).toMatch(/if \(running \|\| checking\) return;/);
    expect(schedule).toMatch(/if \(checking\) await checking; await runHourly\(db, jobs\);/);
    expect(retention).toMatch(/probe: opts\.siteProbe \?\? null,/);
    expect(retention).toMatch(/afterStart: opts\.session\?\.afterStart \?\? false,/);
  });

  it("warns with the real reason when the job is skipped, and says PAUSED on the third unclear answer", async () => {
    const warnings = async (prep: (db: ReturnType<typeof openDb>) => void, opts: Parameters<typeof runRetention>[1]) => {
      const { db } = setup(["w@example.com"]);
      vi.spyOn(console, "log").mockImplementation(() => {});
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      keepClockQuiet(db, START);
      await runRetention(db, { now: START, siteProbe: OK_PROBE });
      prep(db);
      keepClockQuiet(db, opts!.now!);
      ranHourly(db, opts!.now!);
      warn.mockClear();
      const report = await runRetention(db, opts);
      const text = warn.mock.calls.map((c) => c.join(" ")).join("\n");
      vi.restoreAllMocks();
      return { report, text };
    };
    const unreachable = await warnings(() => {}, { now: at(61), siteProbe: async () => ({ ok: false, reason: "unreachable", detail: "the site could not be reached from outside" }) });
    expect(unreachable.report.notice).toMatchObject({ skipped: "unreachable" });
    expect(unreachable.text).toMatch(/no privacy-notice email was sent and no account deleted this hour: the site could not be reached from outside \(siteProbe\.ts\)/);
    const skewed = await warnings(() => {}, { now: at(61), siteProbe: async () => ({ ok: false, reason: "clock", detail: "this server's clock is 12 minutes ahead of Cloudflare's" }) });
    expect(skewed.text).toMatch(/clock looks wrong \(this server's clock is 12 minutes ahead of Cloudflare's\)/);
    // Cloudflare's time unreadable: the clock was not checked, which is not saying it is wrong.
    const unchecked = await warnings(() => {}, { now: at(61), siteProbe: async () => ({ ok: false, reason: "unchecked", detail: "Cloudflare's time could not be read (it answered 403)" }) });
    expect(unchecked.report.notice).toMatchObject({ skipped: "unchecked" });
    expect(unchecked.text).toMatch(/the server's clock could not be checked against Cloudflare's \(Cloudflare's time could not be read \(it answered 403\); siteProbe\.ts\)\. The clock may be right/);
    expect(unchecked.text).not.toMatch(/looks wrong/);
    // Mail settings that are set but wrong: the warning says so, not "no mail is set up".
    const wrongMail = await warnings(() => {}, { now: at(61), siteProbe: OK_PROBE, mailer: null, mailProblem: "MAIL_FROM is not an email address" });
    expect(wrongMail.text).toMatch(/1 accounts are due the privacy-notice email, but the mail settings are wrong \(MAIL_FROM is not an email address\): none is sent/);
    expect(wrongMail.text).not.toMatch(/no mail is set up/);
    const noMail = await warnings(() => {}, { now: at(61), siteProbe: OK_PROBE, mailer: null });
    expect(noMail.text).toMatch(/but no mail is set up \(CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_EMAIL_TOKEN\)/);
    // Held after a restore, and Google refusing the site's sign-ins: said, with what to do.
    const held = await warnings((d) => d.prepare("INSERT INTO settings (key, value) VALUES ('notice:follow-up-restore-hold', 'the journal beside the database (deletions.journal) is missing')").run(), { now: at(61), siteProbe: OK_PROBE });
    expect(held.report.notice).toMatchObject({ skipped: "held" });
    expect(held.text).toMatch(/HELD after a restore: the journal beside the database \(deletions\.journal\) is missing\. Check, then run noticeFollowUpCli\.ts resume/);
    const refused = await warnings((d) => noteGoogleSignInError(d, { name: "TokenError", code: "invalid_client" }, at(60)), { now: at(61), siteProbe: OK_PROBE });
    expect(refused.report.notice).toMatchObject({ skipped: "sign-in" });
    expect(refused.text).toMatch(/Google has refused this site's sign-ins since \S+ \(invalid_client: is GOOGLE_CLIENT_SECRET right\? After fixing it, sign in once yourself; signInHealth\.ts\)\. Until Google accepts this site's sign-ins again, the time counts/);
    // The clock reads earlier than the last run.
    const { db } = setup(["later@example.com"]);
    vi.spyOn(console, "log").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    keepClockQuiet(db, START);
    await runRetention(db, { now: START, siteProbe: OK_PROBE });
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('notice:follow-up-last-run', ?)").run(at(80).toISOString());
    keepClockQuiet(db, at(61));
    await runRetention(db, { now: at(61), siteProbe: OK_PROBE });
    expect(warn.mock.calls.map((c) => c.join(" ")).join("\n")).toMatch(/clock looks wrong \(it reads earlier than the last run\)/);
    vi.restoreAllMocks();

    const third = await warnings((d) => d.prepare("INSERT INTO settings (key, value) VALUES ('notice:follow-up-unclear-count', '2'), ('notice:follow-up-unclear-at', ?)").run(at(50).toISOString()),
      { now: at(61), siteProbe: OK_PROBE, mailer: fakeMailer(() => ({ outcome: "unknown", why: "Cloudflare answered 503" })).mailer });
    expect(third.report.notice).toMatchObject({ unknown: 1, paused: "owner" });
    expect(third.text).toMatch(/sending is PAUSED until you resume it/);
    expect(third.text).not.toMatch(/pauses for a day/);
  });

  it("the record of the email is kept on Reset account, and goes with the account", () => {
    expect(KEPT_ON_RESET).toHaveProperty("notice_follow_ups");
    const sql = readFileSync(new URL("../migrations/067_notice_follow_up.sql", import.meta.url), "utf8");
    expect(sql).toMatch(/user_id\s+TEXT PRIMARY KEY REFERENCES users\(id\) ON DELETE CASCADE/);
    expect(sql).not.toMatch(/email\s+TEXT/i);
  });
});

describe("the owner's status counts", () => {
  it("count, never name", async () => {
    const { db } = setup(["s1@example.com", "s2@example.com"]);
    const { mailer } = fakeMailer();
    await run(db, START, mailer);
    await run(db, at(60), mailer);
    const s = followUpStatus(db, at(61), new Set());
    expect(s).toMatchObject({ started: "2026-12-07", neverRead: 2, notEmailedYet: 0, undeliverable: 0, unconfirmed: 0, unknown: 0, waiting: 0, sending: 0 });
    expect(s.deletionDays).toEqual([["2027-03-07", 2]]);
    expect(JSON.stringify(s)).not.toMatch(/@/);
  });

  it("an account waiting out its day is not counted as due now, and an unreadable day 0 does not make everyone due", async () => {
    const { db, ids: [a] } = setup(["w1@example.com", "w2@example.com"]);
    await run(db, START, null);
    db.prepare("INSERT INTO notice_follow_ups (user_id, status, started_at) VALUES (?, 'waiting', ?)").run(a, at(60.5).toISOString());
    expect(followUpStatus(db, at(61), new Set())).toMatchObject({ notEmailedYet: 2, emailDue: 1, waiting: 1 });
    expect(followUpStatus(db, at(61.6), new Set()).emailDue).toBe(2);
    db.prepare("UPDATE settings SET value = 'garbage' WHERE key = 'notice:follow-up-from'").run();
    expect(followUpStatus(db, at(30), new Set()).emailDue).toBe(0);
    // Past day 60 too: the run would write day 0 as now and email nobody, so status says nobody is
    // due and gives the earliest dates (if the notice went live now), as it does with no day 0 at all.
    for (const stored of ["garbage", "2026-11-01T00:00:00.000Z", null]) {
      if (stored === null) db.prepare("DELETE FROM settings WHERE key = 'notice:follow-up-from'").run();
      else db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('notice:follow-up-from', ?)").run(stored);
      const s = followUpStatus(db, at(69), new Set());
      expect(s).toMatchObject({ started: null, provisional: true, emailDue: 0, notEmailedYet: 2 });
      expect(s.emailDays).toEqual([["2027-04-15", 2]]); // day 69 + 60, in Bangkok
      const lines: string[] = [];
      await printStatus(db, (l) => lines.push(l), at(69), { probe: OK_PROBE });
      expect(lines.join("\n")).toMatch(/Not emailed yet: 2 \(due now: 0\)/);
      expect(lines.join("\n")).toMatch(/falls due on \(at the earliest: if the notice went live today\): 2027-04-15 \(2\)/);
      // ...and the run agrees: nobody is emailed, and day 0 becomes now.
      const copy = new Database(db.serialize()) as unknown as ReturnType<typeof openDb>;
      const { mailer, sent } = fakeMailer();
      await run(copy, at(69), mailer);
      expect(sent).toHaveLength(0);
    }
  });

  it("day 0 is shown as a day in Bangkok: 7 December, not 6", async () => {
    const { db } = setup(["s3@example.com"]);
    db.prepare("INSERT INTO settings (key, value) VALUES ('notice:follow-up-from', '2026-12-06T17:00:00.000Z')").run();
    const lines: string[] = [];
    expect(await printStatus(db, (l) => lines.push(l), at(1), { probe: OK_PROBE })).toBe(0);
    expect(lines.join("\n")).toContain("Day 0 for accounts made before the notice: 2026-12-07");
    expect(lines.join("\n")).not.toMatch(/@/);
  });

  it("says whether the mail settings work and whether the site check passes, never a token", async () => {
    const { db } = setup(["s4@example.com"]);
    const status = async (checks: Parameters<typeof printStatus>[3]) => {
      const lines: string[] = [];
      expect(await printStatus(db, (l) => lines.push(l), at(1), checks)).toBe(0);
      return lines.join("\n");
    };
    const good = { accountId: "0123456789abcdef0123456789abcdef", token: "tok-secret", from: "hello@termtrail.com" };
    expect(await status({ probe: OK_PROBE, mail: good })).toMatch(/Mail is set up/);
    expect(await status({ probe: OK_PROBE, mail: { ...good, token: "" } })).toMatch(/Mail is NOT set up/);
    const wrong = await status({ probe: OK_PROBE, mail: { ...good, token: "tok secret" } });
    expect(wrong).toMatch(/Mail settings are WRONG: CLOUDFLARE_EMAIL_TOKEN has a character no token has/);
    expect(wrong).not.toContain("tok secret");
    expect(await status({ probe: OK_PROBE, mail: { ...good, accountId: "zones" } })).toMatch(/Mail settings are WRONG: CLOUDFLARE_ACCOUNT_ID/);
    expect(await status({ probe: OK_PROBE, mail: good })).toMatch(/The site answers from outside, Google accepts its sign-ins, and the clock agrees/);
    expect(await status({ probe: async () => ({ ok: false, reason: "unreachable", detail: "the site answered 502 from outside" }), mail: good }))
      .toMatch(/The hourly job is doing NOTHING: the site answered 502 from outside/);
  });
});

describe("the email", () => {
  const i18n = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
  const label = (key: string, n: number) => [...i18n.matchAll(new RegExp(`"${key.replace(".", "\\.")}": "([^"]+)"`, "g"))][n][1];

  it("names the notice's own buttons, in both languages", () => {
    const { text } = followUpEmail("2027-03-07", "th", SITE);
    expect(text).toContain(`"${label("notice.continue", 0)}"`);
    expect(text).toContain(`"${label("notice.continue", 1)}"`);
    expect(text).toContain(`"${label("notice.deleteInstead", 0)}"`);
    expect(text).toContain(`"${label("notice.deleteInstead", 1)}"`);
  });

  it("links only to this site's pages and the contact address; no name, no tracking", () => {
    const { text, subject } = followUpEmail("2027-03-07", "en", SITE);
    const links = (text.match(/https?:\/\/[^\s)]+/g) ?? []).map((l) => l.replace(/[.,]$/, ""));
    for (const l of links) expect(l.startsWith(`${SITE}/`) || l === SITE).toBe(true);
    expect(links).toEqual(expect.arrayContaining([`${SITE}/privacy/en/`, `${SITE}/privacy/`, `${SITE}/delete-account/en/`, `${SITE}/delete-account/`]));
    expect(text).toContain("hello@termtrail.com");
    for (const l of links) expect(l).not.toContain("?");
    expect(text).not.toMatch(/utm_|<img/);
    expect(subject.length).toBeLessThan(200);
  });
});

describe("Cloudflare's answers (mail.ts)", () => {
  const ok = (result: object) => ({ success: true, errors: [], result });
  it("only delivered is delivered; queued is not confirmed; a bounce or a suppressed address cannot be; anything unclear is unknown", () => {
    expect(readAnswer(200, ok({ delivered: ["A@Example.com"], queued: [], permanent_bounces: [] }), "a@example.com")).toEqual({ outcome: "delivered" });
    expect(readAnswer(200, ok({ delivered: [], queued: [{ address: "a@example.com" }] }), "a@example.com")).toEqual({ outcome: "queued" });
    expect(readAnswer(200, ok({ permanent_bounces: ["a@example.com"] }), "a@example.com").outcome).toBe("undeliverable");
    expect(readAnswer(200, ok({ suppressed_recipients: ["a@example.com"] }), "a@example.com").outcome).toBe("undeliverable");
    expect(readAnswer(200, ok({ delivered: ["someone-else@example.com"] }), "a@example.com").outcome).toBe("unknown");
    expect(readAnswer(200, ok({}), "a@example.com").outcome).toBe("unknown");
    expect(readAnswer(200, { success: false, errors: [] }, "a@example.com").outcome).toBe("unknown");
    expect(readAnswer(200, null, "a@example.com").outcome).toBe("unknown");
    // A 2xx is never "nothing was sent", whatever codes it also carries.
    expect(readAnswer(200, { success: true, errors: [{ code: 10004 }], result: { delivered: ["a@example.com"] } }, "a@example.com").outcome).toBe("delivered");
    expect(readAnswer(200, { success: false, errors: [{ code: 10004 }] }, "a@example.com").outcome).toBe("unknown");
    expect(readAnswer(202, { success: false, errors: [{ code: 10206 }] }, "a@example.com").outcome).toBe("unknown");
  });
  it("nothing sent: a rate limit or a domain still being set up (later), a refusal (stop); Cloudflare failing: unknown", () => {
    expect(readAnswer(429, null, "a@example.com").outcome).toBe("retry");
    expect(readAnswer(409, { success: false, errors: [{ code: 10206 }] }, "a@example.com").outcome).toBe("retry");
    expect(readAnswer(400, { success: false, errors: [{ code: 10205 }] }, "a@example.com").outcome).toBe("undeliverable");
    for (const status of [500, 502, 503]) expect(readAnswer(status, null, "a@example.com").outcome).toBe("unknown");
    for (const [status, code] of [[401, 10101], [403, 10102], [403, 10204], [403, 10208], [400, 10001]]) {
      expect(readAnswer(status, { success: false, errors: [{ code }] }, "a@example.com").outcome).toBe("stop");
    }
  });
  it("sends only to plain addresses, as Google gives them", () => {
    for (const a of ["a@gmail.com", "first.last+tag@sub.example.co.th", "A_b-1@Example.com"]) expect(isPlainAddress(a)).toBe(true);
    for (const a of ["a.@gmail.com", ".a@x.com", "a..b@x.com", "ก@x.com", "x@y.com, other@z.com", "a@-x.com", "a@x", "legacy@studyos.local", `${"b".repeat(65)}@x.com`]) {
      expect(isPlainAddress(a)).toBe(false);
    }
  });
  it("posts the documented request to the one address, with the token only in the header", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchStub = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(ok({ delivered: ["to@example.com"] })), { status: 200 });
    }) as unknown as typeof fetch;
    const m = cloudflareMailer({ accountId: "0123456789abcdef0123456789ABCDEF", token: "secret-token", from: "hello@termtrail.com", fetch: fetchStub });
    expect(await m.send({ to: "to@example.com", subject: "s", text: "t" })).toEqual({ outcome: "delivered" });
    expect(calls[0].url).toBe("https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/email/sending/send");
    expect(calls[0].init.method).toBe("POST");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer secret-token");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ to: "to@example.com", from: "hello@termtrail.com", subject: "s", text: "t" });
    expect(String(calls[0].init.body)).not.toContain("secret-token");
    // An address that is not plain is never sent.
    expect((await m.send({ to: "x@y.com, other@z.com", subject: "s", text: "t" })).outcome).toBe("undeliverable");
    expect(calls).toHaveLength(1);
    const failing = (err: unknown) => cloudflareMailer({ accountId: "0123456789abcdef0123456789abcdef", token: "t", from: "hello@termtrail.com", fetch: (async () => { throw err; }) as unknown as typeof fetch });
    const outcome = async (err: unknown) => (await failing(err).send({ to: "to@example.com", subject: "s", text: "t" })).outcome;
    // Never reached Cloudflare (no name, no network, refused): nothing was sent, try later.
    for (const code of ["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "UND_ERR_CONNECT_TIMEOUT"]) {
      expect(await outcome(Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error(code), { code }) }))).toBe("retry");
    }
    // Sent, but no answer (a timeout, a dropped connection, anything else): it may have gone.
    expect(await outcome(new DOMException("The operation was aborted due to timeout", "TimeoutError"))).toBe("unknown");
    expect(await outcome(Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error("socket"), { code: "ECONNRESET" }) }))).toBe("unknown");
    expect(await outcome(new Error("offline"))).toBe("unknown");
    // A 200 that cannot be read: unknown.
    const garbled = cloudflareMailer({ accountId: "0123456789abcdef0123456789abcdef", token: "t", from: "hello@termtrail.com", fetch: (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch });
    expect((await garbled.send({ to: "to@example.com", subject: "s", text: "t" })).outcome).toBe("unknown");
  });
  it("no mailer without both settings; a malformed account ID is refused before anything is sent", () => {
    expect(mailerFromEnv({ accountId: "", token: "t", from: "hello@termtrail.com" })).toBeNull();
    expect(mailerFromEnv({ accountId: "0123456789abcdef0123456789abcdef", token: "", from: "hello@termtrail.com" })).toBeNull();
    expect(() => mailerFromEnv({ accountId: "../../zones", token: "t", from: "hello@termtrail.com" })).toThrow(/account ID/);
    expect(() => mailerFromEnv({ accountId: "0123456789abcdef0123456789abcdef", token: "t", from: "not an address" })).toThrow(/MAIL_FROM/);
    // A token a header cannot carry fails at start, not as one unclear send an hour.
    for (const token of ["abc def", "“abc”", "abc\u00a0def"]) {
      expect(() => mailerFromEnv({ accountId: "0123456789abcdef0123456789abcdef", token, from: "hello@termtrail.com" })).toThrow(/CLOUDFLARE_EMAIL_TOKEN/);
    }
  });
});

describe("a restored older copy of the database (deletionJournal.ts)", () => {
  type DB = ReturnType<typeof openDb>;
  /** The journal beside a database in a fresh folder, as index.ts sets it up (begun when the server first started). */
  const journalled = () => {
    const file = join(mkdtempSync(join(tmpdir(), "notice-journal-")), "deletions.journal");
    writeFileSync(file, `since ${at(-1).toISOString()}\n`);
    setJournalPath(file);
    return file;
  };
  /** The nightly copy: the database notes when it was live (retention.ts does every hour), then is copied. */
  const nightly = (db: DB, when: Date) => { markDatabaseTime(db, when); return db.serialize(); };
  /** The owner puts back a copy, and the server starts: the journal is replayed before anything runs. */
  const restore = async (copy: Buffer, journal: string, when: Date) => {
    const db = new Database(copy) as unknown as DB;
    db.pragma("foreign_keys = ON");
    const replayed = await replayJournal(db, journal, (id) => deleteAccount(db, id, { uploadDir: uploads, journal: false }), when);
    return { db, replayed };
  };

  it("never sends the email a second time, and still deletes after the date it gave", async () => {
    const journal = journalled();
    const { db, ids: [id] } = setup(["once@example.com"]);
    await run(db, START, null); // day 0
    await run(db, at(59), fakeMailer().mailer);
    const copy = nightly(db, at(59)); // the nightly copy, from before the email
    const first = fakeMailer();
    expect((await run(db, at(60), first.mailer)).emailed).toBe(1);
    const sent = row(db, id!)!;

    const { db: back, replayed } = await restore(copy, journal, at(60.4));
    expect(replayed).toMatchObject({ noticeMails: 1, held: null });
    expect(row(back, id!)).toEqual(sent); // the delivered email and its date are back
    const again = fakeMailer();
    expect((await run(back, at(60.5), again.mailer)).emailed).toBe(0);
    expect(again.sent).toHaveLength(0);
    // After the date in the one email she received, the account goes, as it would have.
    await run(back, new Date(Date.parse(sent.delete_after!) + CLOCK_TOLERANCE_MS), again.mailer);
    expect(exists(back, id!)).toBe(false);
    expect(again.sent).toHaveLength(0);
  });

  it("remembers that she read the notice after the copy was made: not deleted, not emailed", async () => {
    const journal = journalled();
    const { db, ids: [id] } = setup(["reader@example.com"]);
    await run(db, START, null); // day 0
    expect((await run(db, at(60), fakeMailer().mailer)).emailed).toBe(1);
    const copy = nightly(db, at(60)); // emailed, not read yet
    ackNotice(db, id!, "2026-12-07", "en", at(70));

    const { db: back, replayed } = await restore(copy, journal, at(71));
    expect(replayed.noticeAcks).toBeGreaterThanOrEqual(1);
    expect(back.prepare("SELECT version, lang, acked_at FROM privacy_notice_acks WHERE user_id = ?").get(id!))
      .toEqual({ version: "2026-12-07", lang: "en", acked_at: at(70).toISOString() });
    expect(row(back, id!)).toBeUndefined();
    const m = fakeMailer();
    await run(back, at(95), m.mailer);
    expect(exists(back, id!)).toBe(true);
    expect(m.sent).toHaveLength(0);
  });

  it("a send under way when the copy was made (or when the server stopped) comes back as 'unknown': never sent again, never a deletion", async () => {
    const journal = journalled();
    const { db, ids: [id] } = setup(["midway@example.com"]);
    await run(db, START, null); // day 0
    await run(db, at(59), fakeMailer().mailer);
    const before = nightly(db, at(59));
    let during: Buffer | undefined;
    // The server stops during the request: the answer never comes.
    const stopped: Mailer = { send: () => { during = nightly(db, at(60)); return new Promise<SendOutcome>(() => {}); } };
    void run(db, at(60), stopped);
    await vi.waitFor(() => expect(during).toBeDefined());
    for (const copy of [during!, before]) {
      const { db: back } = await restore(copy, journal, at(60.5));
      expect(row(back, id!)?.status).toBe("unknown");
      const m = fakeMailer();
      await run(back, at(61), m.mailer);
      await run(back, at(130), m.mailer);
      expect(m.sent).toHaveLength(0);
      expect(exists(back, id!)).toBe(true);
    }
  });

  it("keeps a date that moved later after the copy (time she could not act)", async () => {
    const journal = journalled();
    const { db, ids: [id] } = setup(["moved@example.com"]);
    await run(db, START, null); // day 0
    await run(db, at(60), fakeMailer().mailer);
    const copy = nightly(db, at(60));
    const first = row(db, id!)!.delete_after!;
    // The server was off for three days.
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('notice:follow-up-last-run', ?)").run(at(62).toISOString());
    expect((await run(db, at(65), null, {}, { hourly: false })).moved).toBe(1);
    const later = row(db, id!)!.delete_after!;
    expect(Date.parse(later) - Date.parse(first)).toBe(3 * DAY);

    const { db: back } = await restore(copy, journal, at(66));
    expect(row(back, id!)?.delete_after).toBe(later);
    await run(back, new Date(Date.parse(first) + 60_000), null);
    expect(exists(back, id!)).toBe(true); // the first date has passed, the moved one has not
  });

  it("never undoes an outcome the copy already holds, and a later date wins", async () => {
    const journal = journalled();
    const { db, ids } = setup(["a@example.com", "b@example.com", "c@example.com", "d@example.com", "e@example.com", "f@example.com"]);
    const [a, b, c, d, e, f] = ids as [string, string, string, string, string, string];
    const t = (n: number) => at(n).toISOString();
    const put = (id: string, status: string, after?: string) => db.prepare(
      "INSERT INTO notice_follow_ups (user_id, status, started_at, sent_at, delete_after) VALUES (?, ?, ?, ?, ?)",
    ).run(id, status, t(60), after ? t(60) : null, after ?? null);
    put(b, "sent", t(90)); put(c, "sending"); put(d, "sent", t(90)); put(e, "unknown");
    ackNotice(db, f, "2026-12-07", "th", at(61));
    setJournalPath(null); // the lines below are written by hand
    const line = (id: string, status: string, after?: string) => `notice-mail ${hashId(id)} ${t(62)} ${status} ${after ? t(60) : "-"} ${after ?? "-"}`;
    writeFileSync(journal, [
      line(a, "waiting"), // the copy has no row: the journal is ahead
      line(b, "sending"), // the copy already has the outcome (the journal's last line was lost)
      line(c, "waiting"), // the copy is mid-send: kept, the run turns it to 'unknown'
      line(d, "sent", t(93)), // a later date wins
      line(e, "sent", t(90)), // an outcome is never changed
      line(f, "sent", t(90)), // she read it: nothing comes back
    ].join("\n") + "\n");
    const { db: back } = await restore(db.serialize(), journal, at(63));
    expect(row(back, a)?.status).toBe("waiting");
    expect(row(back, b)).toEqual({ status: "sent", sent_at: t(60), delete_after: t(90) });
    expect(row(back, c)?.status).toBe("sending");
    expect(row(back, d)?.delete_after).toBe(t(93));
    expect(row(back, e)?.status).toBe("unknown");
    expect(row(back, f)).toBeUndefined();
    // An earlier date never replaces a later one.
    writeFileSync(journal, `${line(d, "sent", t(91))}\n`);
    const { db: back2 } = await restore(back.serialize(), journal, at(64));
    expect(row(back2, d)?.delete_after).toBe(t(93));
  });

  it("the journal names nobody: hashes, times, states and the notice's version only", async () => {
    const journal = journalled();
    const { db, ids: [id] } = setup(["private.person@example.com"]);
    await run(db, START, null); // day 0
    await run(db, at(60), fakeMailer().mailer);
    ackNotice(db, id!, "2026-12-07", "th", at(70));
    const text = readFileSync(journal, "utf8");
    expect(text).not.toMatch(/@|private|person|Termtrail|termtrail/i);
    expect(text).not.toContain(id!);
    const [first, ...lines] = text.trim().split("\n");
    expect(first).toMatch(/^since \S+Z$/); // from when it holds everything: a time, nothing else
    for (const l of lines) {
      expect(l).toMatch(/^(notice-ack [0-9a-f]{64} \S+Z 2026-12-07 [0-9a-f]{64} (th|en)|notice-mail [0-9a-f]{64} \S+Z \w+ (-|\S+Z) (-|\S+Z))$/);
    }
    expect(text).toContain(`notice-mail ${hashId(id!)} ${at(60).toISOString()} sending - -`);
    expect(text).toMatch(new RegExp(`notice-mail ${hashId(id!)} \\S+ sent ${at(60).toISOString()} \\S+Z`));
    expect(text).toContain(`notice-ack ${hashId(id!)} ${at(70).toISOString()} 2026-12-07`);
  });
  it("a copy restored without the journal: one who read the notice after the copy was made is never deleted (owner resumes as told)", async () => {
    const journal = journalled();
    const { db, ids: [alice] } = setup(["alice@example.com"]);
    await run(db, START, null);
    expect((await run(db, at(60), fakeMailer().mailer)).emailed).toBe(1);
    const copy = nightly(db, at(84)); // the NAS copy: she has her email, not yet read the notice
    ackNotice(db, alice!, "2026-12-07", "th", at(85)); // she does what the email asked
    // The mini's disk is lost: the database and the journal with it. The copy comes back without a journal.
    rmSync(journal);
    const { db: back, replayed } = await restore(copy, journal, at(86));
    expect(replayed.held).toMatch(/is missing/);
    expect(row(back, alice!)!.status).toBe("sent"); // the copy cannot know she read it
    // The owner redoes the deletions he knows of (none) and resumes, as the docs say.
    const out: string[] = [];
    expect(resume(back, (l) => out.push(l), at(86))).toBe(0);
    expect(out.join("\n")).toMatch(/1 account\(s\) already emailed are now KEPT/);
    for (const day of [95, 120, 300]) expect(await run(back, at(day), fakeMailer().mailer), `day ${day}`).toMatchObject({ deleted: 0, emailed: 0 });
    expect(exists(back, alice!)).toBe(true);
    // Journalled: a later restore of the same copy (with this journal) keeps her too.
    const { db: again } = await restore(copy, journal, at(301));
    expect(row(again, alice!)).toMatchObject({ status: "kept", delete_after: null });
    expect(await run(again, at(300), fakeMailer().mailer)).toMatchObject({ deleted: 0 });
    expect(exists(again, alice!)).toBe(true);
  });
});

describe("the site check (siteProbe.ts)", () => {
  type Call = { url: string; init: RequestInit };
  const NOW = new Date("2027-02-05T03:00:00Z");
  /** What this server's Google sign-in uses (auth.ts googleSignInSettings); made up. */
  const GOOGLE = { clientId: "123-abc.apps.googleusercontent.com", clientSecret: "made-up-secret", callbackUrl: "https://termtrail.com/api/auth/google/callback", scope: ["email"] };
  /** Google's error page, as it answered on 2026-12-03 for an unknown client and for a return address it does not have. */
  const errorPage = (name: string) => `https://accounts.google.com/signin/oauth/error?authError=${Buffer.concat([Buffer.from([0x0a, name.length]), Buffer.from(name), Buffer.from([0x12, 0x03, 0x41, 0x42, 0x43])]).toString("base64url")}&flowName=GeneralOAuthFlow&client_id=123`;
  /**
   * A stand-in for fetch: health answers `status` with `health` (this app's answer by default), the
   * sign-in settings `config` (Google offered), Cloudflare's trace gives `ts` (seconds); Google's
   * sign-in start sends `authTo` (its sign-in page by default) with `authStatus`, and its token
   * address answers `token` with `tokenStatus` (by default "no such code": the ID and secret are right).
   */
  const fake = (o: {
    status?: number; ts?: number | null; fail?: "health" | "config" | "trace" | "auth" | "token"; traceStatus?: number; health?: string; config?: string; configStatus?: number;
    authTo?: string | null; authStatus?: number; token?: string; tokenStatus?: number;
  } = {}) => {
    const calls: Call[] = [];
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (url.startsWith("https://accounts.google.com/")) {
        if (o.fail === "auth") throw new TypeError("fetch failed");
        const to = o.authTo === undefined ? "https://accounts.google.com/v3/signin/identifier?opparams=%253F&client_id=123&o2v=2&service=lso" : o.authTo;
        return new Response(null, { status: o.authStatus ?? 302, headers: to === null ? {} : { location: to } });
      }
      if (url.startsWith("https://oauth2.googleapis.com/")) {
        if (o.fail === "token") throw new TypeError("fetch failed");
        return new Response(o.token ?? '{"error":"invalid_grant","error_description":"Malformed auth code."}', { status: o.tokenStatus ?? 400 });
      }
      if (url.endsWith("/api/health")) {
        if (o.fail === "health") throw new TypeError("fetch failed");
        return new Response(o.health ?? '{"ok":true,"app":"StudyOS","phase":78}', { status: o.status ?? 200 });
      }
      if (url.endsWith("/api/auth/config")) {
        if (o.fail === "config") throw new TypeError("fetch failed");
        return new Response(o.config ?? '{"google":true,"devLogin":false,"googleClientId":"123.apps.googleusercontent.com"}', { status: o.configStatus ?? 200 });
      }
      if (o.fail === "trace") throw new TypeError("fetch failed");
      const ts = o.ts === undefined ? NOW.getTime() / 1000 : o.ts;
      return new Response(`fl=1\nh=termtrail.com\n${ts === null ? "" : `ts=${ts.toFixed(3)}\n`}visit_scheme=https\n`, { status: o.traceStatus ?? 200 });
    }) as unknown as typeof fetch;
    return { f, calls };
  };

  it("asks the site's own health and sign-in settings addresses, Cloudflare's trace on the same host, then Google's two sign-in addresses; follows no redirect, gives up after 15 s", async () => {
    const { f, calls } = fake();
    expect(await siteProbe("https://termtrail.com/", GOOGLE, f)(NOW)).toEqual({ ok: true });
    expect(calls.map((c) => c.url.split("?")[0])).toEqual([
      "https://termtrail.com/api/health", "https://termtrail.com/api/auth/config", "https://termtrail.com/cdn-cgi/trace",
      "https://accounts.google.com/o/oauth2/v2/auth", "https://oauth2.googleapis.com/token",
    ]);
    for (const c of calls) expect(c.init.signal).toBeInstanceOf(AbortSignal);
    for (const c of calls.slice(0, 3)) {
      expect(c.init.redirect).toBe("error");
      expect(c.init.body).toBeUndefined();
      expect(c.init.method ?? "GET").toBe("GET");
    }
    // The start of a sign-in, as a student's browser opens it, with this server's own settings: Google's answer is read, not followed.
    const start = new URL(calls[3]!.url);
    expect(calls[3]!.init.redirect).toBe("manual");
    expect(calls[3]!.init.method ?? "GET").toBe("GET");
    expect(Object.fromEntries(start.searchParams)).toEqual({ client_id: GOOGLE.clientId, redirect_uri: GOOGLE.callbackUrl, response_type: "code", scope: "email", state: "termtrail-site-check" });
    // The ID and secret, with a made-up code; the secret goes only here.
    expect(calls[4]!.init.method).toBe("POST");
    expect(calls[4]!.init.redirect).toBe("error");
    expect(Object.fromEntries(new URLSearchParams(String(calls[4]!.init.body)))).toEqual({
      grant_type: "authorization_code", code: "termtrail-site-check", client_id: GOOGLE.clientId, client_secret: GOOGLE.clientSecret, redirect_uri: GOOGLE.callbackUrl,
    });
    for (const c of calls.slice(0, 4)) expect(`${c.url} ${String(c.init.body ?? "")}`).not.toContain(GOOGLE.clientSecret);
    // Under a sub-path the health address follows APP_URL; the trace is always at the host's root.
    const sub = fake();
    await siteProbe("https://amsima.com/termtrail", GOOGLE, sub.f)(NOW);
    expect(sub.calls.map((c) => c.url).slice(0, 3)).toEqual(["https://amsima.com/termtrail/api/health", "https://amsima.com/termtrail/api/auth/config", "https://amsima.com/cdn-cgi/trace"]);
  });

  it("Google not accepting this site's sign-ins, or not answering in a way that can be read, is 'sign-in' (and says which)", async () => {
    const probe = (o: Parameters<typeof fake>[0], google: typeof GOOGLE | null = GOOGLE) => siteProbe(SITE, google, fake(o).f)(NOW);
    // Its error page, never coming back to this server: a return address it does not have, a client it does not know.
    expect(await probe({ authTo: errorPage("redirect_uri_mismatch") })).toEqual({ ok: false, reason: "sign-in", detail: `Google refuses sign-ins that return to ${GOOGLE.callbackUrl}: it is not one of the client's Authorized redirect URIs (redirect_uri_mismatch)` });
    for (const code of ["invalid_client", "deleted_client"]) {
      expect(await probe({ authTo: errorPage(code) })).toEqual({ ok: false, reason: "sign-in", detail: `Google does not accept this site's client (${code}): GOOGLE_CLIENT_ID is wrong, or the client was deleted or disabled` });
    }
    expect(await probe({ authTo: errorPage("access_denied") })).toMatchObject({ reason: "sign-in", detail: "Google shows its error page instead of the sign-in (access_denied)" });
    expect(await probe({ authTo: "https://accounts.google.com/signin/oauth/error/v2?x=1" })).toMatchObject({ reason: "sign-in", detail: "Google shows its error page instead of the sign-in (no reason given)" });
    // A wrong secret, or a client deleted since: refused at the token address.
    for (const error of ["invalid_client", "unauthorized_client", "deleted_client"]) {
      expect(await probe({ token: `{"error":"${error}","error_description":"x"}`, tokenStatus: 401 })).toEqual({ ok: false, reason: "sign-in", detail: `Google refuses this site's client ID and secret (${error}): is GOOGLE_CLIENT_SECRET right, and does the client still exist?` });
    }
    // Not set up here at all.
    expect(await probe({}, null)).toEqual({ ok: false, reason: "sign-in", detail: "Google sign-in is not set up on this server (GOOGLE_CLIENT_ID)" });
    expect(await probe({}, { ...GOOGLE, clientSecret: "" })).toEqual({ ok: false, reason: "sign-in", detail: "GOOGLE_CLIENT_SECRET is not set, so Google refuses every sign-in" });
    // Anything that is not clearly "yes" holds the run: never taken as a yes.
    for (const o of [
      { fail: "auth" as const }, { fail: "token" as const }, { authStatus: 200, authTo: null }, { authStatus: 500, authTo: null }, { authTo: null },
      { authTo: "https://evil.example/v3/signin/identifier" }, { authTo: "http://accounts.google.com/v3/signin/identifier" }, { authTo: "not an address" },
      { tokenStatus: 500, token: "<html>" }, { tokenStatus: 200, token: '{"access_token":"x"}' }, { tokenStatus: 400, token: '{"error":"invalid_request"}' }, { tokenStatus: 429, token: '{"error":"rate_limit_exceeded"}' },
    ]) {
      expect(await probe(o), JSON.stringify(o)).toMatchObject({ ok: false, reason: "sign-in" });
    }
  });

  it("reads the error's name from Google's error page as Google wrote it on 2026-12-03", () => {
    // Copied from Google's answers that day (an unknown client; a return address not registered).
    expect(googleAuthError("Cg5pbnZhbGlkX2NsaWVudBIfVGhlIE9BdXRoIGNsaWVudCB3YXMgbm90IGZvdW5kLiCRAw")).toBe("invalid_client");
    expect(googleAuthError("ChVyZWRpcmVjdF91cmlfbWlzbWF0Y2gShgMK4LiE4Li44LiT4Lil4LiH4LiK4Li34LmI4Lit")).toBe("redirect_uri_mismatch");
    for (const bad of ["", "not base64 !", Buffer.from("hello").toString("base64url"), Buffer.from([0x0a, 0x03, 0x41, 0x42, 0x43]).toString("base64url")]) expect(googleAuthError(bad)).toBeNull();
  });

  it("refuses anything but a plain https APP_URL, without asking anyone", async () => {
    for (const url of ["http://localhost:3100", "http://termtrail.com", "https://user:pw@termtrail.com", "not an address", ""]) {
      const { f, calls } = fake();
      const r = await siteProbe(url, GOOGLE, f)(NOW);
      expect(r).toMatchObject({ ok: false, reason: "unreachable" });
      expect(calls).toHaveLength(0);
    }
  });

  it("the site not answering, or answering an error, is 'unreachable'", async () => {
    expect(await siteProbe(SITE, GOOGLE, fake({ fail: "health" }).f)(NOW)).toMatchObject({ ok: false, reason: "unreachable", detail: "the site could not be reached from outside" });
    expect(await siteProbe(SITE, GOOGLE, fake({ status: 502 }).f)(NOW)).toMatchObject({ ok: false, reason: "unreachable", detail: "the site answered 502 from outside" });
    expect(await siteProbe(SITE, GOOGLE, fake({ status: 530 }).f)(NOW)).toMatchObject({ ok: false, reason: "unreachable" });
  });

  it("an answer that is not this app's, or a site that does not offer Google sign-in, is 'unreachable'", async () => {
    const not = "the site's address answers from outside, but not with this app";
    // A page Cloudflare (or anything else) puts in the app's place, even with a 200.
    for (const health of ["<html>Please wait</html>", '{"ok":true}', '{"ok":false,"app":"StudyOS"}', "[]", ""]) {
      expect(await siteProbe(SITE, GOOGLE, fake({ health }).f)(NOW)).toEqual({ ok: false, reason: "unreachable", detail: not });
    }
    const noGoogle = "the site does not offer Google sign-in, the only way an emailed student can sign in (GOOGLE_CLIENT_ID)";
    for (const config of ['{"google":false,"devLogin":true,"googleClientId":null}', '{"google":true,"googleClientId":""}', '{"google":true}']) {
      expect(await siteProbe(SITE, GOOGLE, fake({ config }).f)(NOW)).toEqual({ ok: false, reason: "unreachable", detail: noGoogle });
    }
    expect(await siteProbe(SITE, GOOGLE, fake({ config: "<html>" }).f)(NOW)).toMatchObject({ ok: false, reason: "unreachable", detail: `${not} (sign-in settings)` });
    expect(await siteProbe(SITE, GOOGLE, fake({ configStatus: 503 }).f)(NOW)).toMatchObject({ ok: false, reason: "unreachable", detail: "the site answered 503 from outside (sign-in settings)" });
    expect(await siteProbe(SITE, GOOGLE, fake({ fail: "config" }).f)(NOW)).toMatchObject({ ok: false, reason: "unreachable" });
  });

  it("this server's clock more than 10 minutes from Cloudflare's is 'clock'; Cloudflare's time unreadable is 'unchecked'", async () => {
    const off = (ms: number) => siteProbe(SITE, GOOGLE, fake({ ts: (NOW.getTime() - ms) / 1000 }).f)(NOW);
    expect(await off(CLOCK_TOLERANCE_MS - 30_000)).toEqual({ ok: true });
    expect(await off(-(CLOCK_TOLERANCE_MS - 30_000))).toEqual({ ok: true });
    expect(await off(CLOCK_TOLERANCE_MS + 60_000)).toMatchObject({ ok: false, reason: "clock", detail: "this server's clock is 11 minutes ahead of Cloudflare's" });
    expect(await off(-(CLOCK_TOLERANCE_MS + 60_000))).toMatchObject({ ok: false, reason: "clock", detail: "this server's clock is 11 minutes behind Cloudflare's" });
    expect(await off(30 * DAY)).toMatchObject({ ok: false, reason: "clock" }); // ahead, but well under 45 days
    expect(await siteProbe(SITE, GOOGLE, fake({ ts: null }).f)(NOW)).toEqual({ ok: false, reason: "unchecked", detail: "Cloudflare's time could not be read" });
    expect(await siteProbe(SITE, GOOGLE, fake({ fail: "trace" }).f)(NOW)).toEqual({ ok: false, reason: "unchecked", detail: "Cloudflare's time could not be read" });
    expect(await siteProbe(SITE, GOOGLE, fake({ traceStatus: 403 }).f)(NOW)).toEqual({ ok: false, reason: "unchecked", detail: "Cloudflare's time could not be read (it answered 403)" });
  });

  it("a run while the site cannot be reached does nothing and writes nothing; the next run adds the whole gap to the dates of emails sent", async () => {
    const { db, ids: [id] } = setup(["gap@example.com"]);
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    await run(db, at(60), mailer);
    const first = row(db, id!)!.delete_after!;
    const lastRun = () => db.prepare("SELECT value FROM settings WHERE key = 'notice:follow-up-last-run'").pluck().get();
    const before = lastRun();
    const down = async () => ({ ok: false as const, reason: "unreachable" as const, detail: "the site could not be reached from outside" });
    // Three days of hourly runs while the tunnel is down: skipped, nothing written.
    for (let h = 1; h <= 72; h += 12) {
      const r = await run(db, at(60 + h / 24), mailer, { probe: down }, { hourly: false });
      expect(r).toMatchObject({ skipped: "unreachable", emailed: 0, deleted: 0, moved: 0 });
    }
    expect(lastRun()).toBe(before);
    expect(row(db, id!)!.delete_after).toBe(first);
    // Back: the three days count as time she could not act.
    const back = await run(db, at(63), mailer, {}, { hourly: false });
    expect(back.moved).toBe(1);
    expect(Date.parse(row(db, id!)!.delete_after!) - Date.parse(first)).toBe(3 * DAY);
    expect(sent).toHaveLength(1);
  });

  it("a clock that disagrees with Cloudflare's, or no check at all, does nothing: no email, no deletion, no day 0", async () => {
    const { db, ids: [id] } = setup(["skew@example.com"]);
    const { mailer, sent } = fakeMailer();
    const skew = async () => ({ ok: false as const, reason: "clock" as const, detail: "this server's clock is 40 minutes ahead of Cloudflare's" });
    expect(await run(db, START, mailer, { probe: skew })).toMatchObject({ skipped: "clock", detail: "this server's clock is 40 minutes ahead of Cloudflare's" });
    expect(db.prepare("SELECT COUNT(*) FROM settings WHERE key = 'notice:follow-up-from'").pluck().get()).toBe(0);
    await run(db, START, mailer);
    await run(db, at(60), mailer);
    expect(sent).toHaveLength(1);
    expect(await run(db, at(95), mailer, { probe: null })).toMatchObject({ skipped: "unreachable", deleted: 0 });
    expect(exists(db, id!)).toBe(true);
  });
});

describe("two accounts with one address in different capitals", () => {
  it("are left alone (no email, no deletion) and counted, while everyone else goes on", async () => {
    const { db, ids: [twin, other] } = setup(["Twin@Example.com", "solo@example.com"]);
    // Made before sign-in matched addresses whatever their capitals.
    const second = "twin-second-0001";
    db.prepare("INSERT INTO users (id, email, created_at, last_login_at) VALUES (?, 'twin@example.com', ?, ?)").run(second, "2026-12-01T05:00:00.000Z", "2026-12-01T05:00:00.000Z");
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    const r = await run(db, at(60), mailer);
    expect(r).toMatchObject({ emailed: 1, twins: 2 });
    expect(sent.map((m) => m.to)).toEqual(["solo@example.com"]);
    expect(followUpStatus(db, at(60), new Set())).toMatchObject({ twins: 2, notEmailedYet: 0 });
    const lines: string[] = [];
    await printStatus(db, (l) => lines.push(l), at(60), { probe: OK_PROBE });
    expect(lines.join("\n")).toMatch(/2 of them share their address with another account/);
    expect(lines.join("\n")).not.toMatch(/@/);
    await run(db, at(200), mailer);
    expect([twin, second].every((id) => exists(db, id!))).toBe(true);
    expect(exists(db, other!)).toBe(false);
    // One of them reads the notice: the other is still left alone (the pair is the owner's to sort out).
    ackNotice(db, twin!, "2026-12-07", "th", at(201));
    expect((await run(db, at(202), mailer)).twins).toBe(1);
    expect(sent).toHaveLength(1);
  });
});

describe("an address we never send to", () => {
  it("is marked undeliverable without a request, and leaves the count of unclear answers as it was", async () => {
    const { db, ids: [odd] } = setup(["odd address@example.com"]);
    db.prepare("INSERT INTO settings (key, value) VALUES ('notice:follow-up-unclear-count', '2'), ('notice:follow-up-unclear-at', ?)").run(at(50).toISOString());
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    const r = await run(db, at(60), mailer);
    expect(r).toMatchObject({ undeliverable: 1, emailed: 0, unknown: 0 });
    expect(sent).toHaveLength(0);
    expect(row(db, odd!)?.status).toBe("undeliverable");
    expect(db.prepare("SELECT value FROM settings WHERE key = 'notice:follow-up-unclear-count'").pluck().get()).toBe("2");
    expect((await run(db, at(200), mailer)).deleted).toBe(0);
    expect(exists(db, odd!)).toBe(true);
  });

  it("is never counted as due: not without mail settings, not while sending is paused, not over the limit, and not in status", async () => {
    for (const how of ["no mail", "paused", "limit"] as const) {
      const { db, ids: [odd, plain] } = setup(["legacy@studyos.local", "plain@example.com"]);
      await run(db, START, null);
      if (how === "paused") db.prepare("INSERT INTO settings (key, value) VALUES ('notice:follow-up-unclear-count', '3')").run();
      const s = followUpStatus(db, at(61), new Set());
      expect(s).toMatchObject({ emailDue: 1, notEmailedYet: 1, unsendable: 1 });
      expect(s.emailDays).toEqual([["2027-02-05", 1]]);
      const { mailer, sent } = fakeMailer();
      const r = await run(db, at(61), how === "no mail" ? null : mailer, how === "limit" ? { perRun: 0 } : {});
      expect(r).toMatchObject({ dueNotSent: 1, undeliverable: 1, emailed: 0 });
      expect(sent).toHaveLength(0);
      expect(row(db, odd!)?.status).toBe("undeliverable");
      expect(row(db, plain!)).toBeUndefined();
      expect(followUpStatus(db, at(61), new Set())).toMatchObject({ emailDue: 1, unsendable: 0, undeliverable: 1 });
    }
  });
});

describe("a Hide My Email address (owner 2026-12-03, Q1: \"Never delete these\", then \"Skip them\")", () => {
  it("is Apple's relay domains exactly, in any capitals; nothing else", () => {
    for (const a of ["abc123@privaterelay.appleid.com", " Someone@PrivateRelay.AppleID.com ", "x.y@private.icloud.com", "X@PRIVATE.ICLOUD.COM"]) expect(isRelayAddress(a), a).toBe(true);
    for (const a of ["a@gmail.com", "a@icloud.com", "a@appleid.com", "a@sub.privaterelay.appleid.com", "a@privaterelay.appleid.com.evil.example", "privaterelay.appleid.com", "@privaterelay.appleid.com", ""]) {
      expect(isRelayAddress(a), a).toBe(false);
    }
  });

  it("is never emailed: marked undeliverable on its day, like an address that is not plain, and never deleted by this rule", async () => {
    const { db, ids: [relay, other, plain] } = setup(["Someone@PrivateRelay.AppleID.com", "x@private.icloud.com", "plain@example.com"]);
    const { mailer, sent } = fakeMailer(); // Cloudflare would say delivered for every address
    await run(db, START, mailer);
    expect(followUpStatus(db, at(59), new Set())).toMatchObject({ notEmailedYet: 1, unsendable: 2 });
    const r = await run(db, at(60), mailer);
    expect(r).toMatchObject({ emailed: 1, unconfirmed: 0, undeliverable: 2, unknown: 0, deleted: 0 });
    expect(row(db, relay!)).toEqual({ status: "undeliverable", sent_at: null, delete_after: null });
    expect(row(db, other!)).toEqual({ status: "undeliverable", sent_at: null, delete_after: null });
    expect(row(db, plain!)?.status).toBe("sent");
    for (let d = 61; d <= 700; d += 7) await run(db, at(d), mailer);
    expect(sent.map((m) => m.to)).toEqual(["plain@example.com"]); // never a relay address
    expect(exists(db, plain!)).toBe(false); // the plain address went after its date
    expect(exists(db, relay!)).toBe(true);
    expect(exists(db, other!)).toBe(true);
    expect(followUpStatus(db, at(700), new Set())).toMatchObject({ undeliverable: 2, unconfirmed: 0, unsendable: 0 });
    // No mail settings are needed to mark it (no request is made), as for an address that is not plain.
    const { db: bare, ids: [r2, p2] } = setup(["abc@privaterelay.appleid.com", "plain@example.com"]);
    await run(bare, START, null);
    expect(await run(bare, at(60), null)).toMatchObject({ emailed: 0, undeliverable: 1, dueNotSent: 1 });
    expect(row(bare, r2!)?.status).toBe("undeliverable");
    expect(row(bare, p2!)).toBeUndefined();
  });

  it("a row that says 'sent' (put back by a journal, or written before the address was a relay one) never leads to a deletion", async () => {
    const { db, ids: [relay, plain] } = setup(["abc@privaterelay.appleid.com", "plain@example.com"]);
    await run(db, START, null);
    for (const id of [relay!, plain!]) {
      db.prepare("INSERT INTO notice_follow_ups (user_id, status, started_at, sent_at, delete_after) VALUES (?, 'sent', ?, ?, ?)")
        .run(id, at(60).toISOString(), at(60).toISOString(), at(90).toISOString());
    }
    // \`status\` counts only the plain one as one that may be deleted, as the run does.
    expect(followUpStatus(db, at(100), new Set()).deletionDays.reduce((a, [, n]) => a + n, 0)).toBe(1);
    const r = await run(db, at(120), null);
    expect(r.deleted).toBe(1);
    expect(exists(db, plain!)).toBe(false);
    expect(exists(db, relay!)).toBe(true);
  });

  it("the owner's test email refuses a relay address, and the mailer never sends to one", async () => {
    const lines: string[] = [];
    const { mailer, sent } = fakeMailer();
    const code = await sendTest({ to: "me@privaterelay.appleid.com", mailer, ask: async () => "me@privaterelay.appleid.com", print: (l) => lines.push(l), now: START });
    expect(code).toBe(2);
    expect(lines).toEqual(["That is a Hide My Email address: the privacy-notice email is never sent to one (owner 2026-12-03). Test with your own ordinary address."]);
    expect(sent).toEqual([]);
    lines.length = 0;
    await sendTest({ to: "me@example.com", mailer, ask: async () => "me@example.com", print: (l) => lines.push(l), now: START });
    expect(lines).toEqual(["Cloudflare delivered it. Check the inbox (and spam)."]);
    let requests = 0;
    const m = cloudflareMailer({ accountId: "0123456789abcdef0123456789abcdef", token: "t", from: "hello@termtrail.com", fetch: (async () => { requests++; return new Response("{}"); }) as unknown as typeof fetch });
    for (const to of ["a@privaterelay.appleid.com", "B@Private.iCloud.com"]) {
      expect(await m.send({ to, subject: "s", text: "t" })).toEqual({ outcome: "undeliverable", why: "a Hide My Email address (never emailed)" });
    }
    expect(requests).toBe(0);
    for (const a of ["a@privaterelay.appleid.com", "legacy@studyos.local", "not an address"]) expect(sendsTo(a), a).toBe(false);
    for (const a of ["a@icloud.com", "a@gmail.com"]) expect(sendsTo(a), a).toBe(true); // iCloud+ aliases cannot be told apart: ordinary
  });
});

describe("the checks between the hourly runs (every FOLLOW_UP.checkMinutes)", () => {
  /** A delivered email at day 60; the run after it was the last good one. */
  const emailed = async () => {
    const { db, ids: [id] } = setup(["checked@example.com"]);
    const { mailer } = fakeMailer();
    await run(db, START, mailer);
    await run(db, at(60), mailer);
    return { db, id: id!, mailer, first: Date.parse(row(db, id!)!.delete_after!) };
  };
  const check = (db: ReturnType<typeof openDb>, now: Date, extra: Partial<Parameters<typeof runNoticeFollowUp>[1]> = {}) =>
    run(db, now, null, { check: true, ...extra }, { hourly: false });
  const mins = (n: number) => new Date(at(60).getTime() + n * 60_000);

  it("are 5 minutes apart; a gap of up to 12 minutes adds nothing, a longer one adds all of it", async () => {
    expect(FOLLOW_UP).toMatchObject({ checkMinutes: 5, lateCheckMinutes: 12 });
    const { db, id, first } = await emailed();
    for (let m = 5; m <= 60; m += 5) expect((await check(db, mins(m))).moved).toBe(0);
    expect((await check(db, mins(72))).moved).toBe(0); // 12 minutes: a check or two missed
    expect(Date.parse(row(db, id)!.delete_after!)).toBe(first);
    // The tunnel was down for 20 minutes between two hourly runs: the hourly runs alone never saw it.
    expect((await check(db, mins(92))).moved).toBe(1);
    expect(Date.parse(row(db, id)!.delete_after!) - first).toBe(20 * 60_000);
  });

  it("send nothing and delete nothing, even when an email or a deletion is due", async () => {
    const { db, id, first } = await emailed();
    const { db: other } = setup(["due@example.com"]);
    await run(other, START, null);
    const { mailer, sent } = fakeMailer();
    expect(await run(other, at(61), mailer, { check: true })).toMatchObject({ emailed: 0, dueNotSent: 0 });
    expect(sent).toHaveLength(0);
    expect(await check(db, new Date(first + CLOCK_TOLERANCE_MS + 60_000), {}).then((r) => r.deleted)).toBe(0);
    expect(exists(db, id)).toBe(true);
  });

  it("do nothing at all while the site cannot be reached, so the next good one adds the whole time", async () => {
    const { db, id, first } = await emailed();
    const down = async () => ({ ok: false as const, reason: "unreachable" as const, detail: "the site could not be reached from outside" });
    for (let m = 5; m <= 30; m += 5) expect(await check(db, mins(m), { probe: down })).toMatchObject({ skipped: "unreachable", moved: 0 });
    expect((await check(db, mins(35))).moved).toBe(1);
    expect(Date.parse(row(db, id)!.delete_after!) - first).toBe(35 * 60_000);
  });

  it("the first one after the server starts adds the time since the last, however short", async () => {
    const { db, id, first } = await emailed();
    await check(db, mins(5));
    // A restart: stopped for 3 minutes.
    expect((await check(db, mins(9), { afterStart: true })).moved).toBe(1);
    expect(Date.parse(row(db, id)!.delete_after!) - first).toBe(4 * 60_000);
  });

  it("runNoticeCheck (what the scheduler calls) is quiet unless a date moved, and clears 'after start' once one passed", async () => {
    const { db } = await emailed();
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const session = { afterStart: true };
    const down = async () => ({ ok: false as const, reason: "unreachable" as const, detail: "down" });
    keepClockQuiet(db, mins(3));
    expect((await runNoticeCheck(db, { now: mins(3), siteProbe: down, session })).skipped).toBe("unreachable");
    expect(session.afterStart).toBe(true); // nothing passed yet
    expect((await runNoticeCheck(db, { now: mins(6), siteProbe: OK_PROBE, session })).moved).toBe(1);
    expect(session.afterStart).toBe(false);
    expect(log.mock.calls.map((c) => c.join(" ")).join("\n")).toMatch(/notice check \S+: notice dates moved later 1 \(time students could not act\)/);
    log.mockClear();
    expect((await runNoticeCheck(db, { now: mins(11), siteProbe: OK_PROBE, session })).moved).toBe(0);
    expect(log).not.toHaveBeenCalled();
  });
});

describe("Google refusing this site's sign-ins (signInHealth.ts)", () => {
  it("is noted for this site's settings errors only, holds the job (time she could not act), and clears at the next sign-in that works", async () => {
    const { db, ids: [id] } = setup(["google@example.com"]);
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    await run(db, at(60), mailer);
    const first = Date.parse(row(db, id!)!.delete_after!);
    // Not this site's settings: a student pressing Cancel, an expired code, Google unreachable.
    for (const err of [{ name: "TokenError", code: "invalid_grant" }, { name: "AuthorizationError", code: "access_denied" }, new Error("ETIMEDOUT"), null]) noteGoogleSignInError(db, err, at(70));
    // An error named in the return address (passport's AuthorizationError): anyone can type one.
    for (const code of ["invalid_client", "unauthorized_client"]) noteGoogleSignInError(db, { name: "AuthorizationError", code }, at(70));
    noteGoogleSignInError(db, { code: "invalid_client" }, at(70)); // not passport's answer from Google either
    expect(googleSignInRefused(db)).toBeNull();
    noteGoogleSignInError(db, { name: "TokenError", code: "invalid_client" }, at(70));
    noteGoogleSignInError(db, { name: "TokenError", code: "unauthorized_client" }, at(71)); // the first is kept
    expect(googleSignInRefused(db)).toEqual({ since: at(70).toISOString(), code: "invalid_client" });
    expect(db.prepare("SELECT value FROM settings WHERE key = 'auth:google-refused-since'").pluck().get()).not.toMatch(/@/);
    const lines: string[] = [];
    await printStatus(db, (l) => lines.push(l), at(80), { probe: OK_PROBE });
    expect(lines.join("\n")).toMatch(/Google has refused this site's sign-ins since \S+ \(invalid_client\): nothing is sent or deleted/);
    // While it lasts, nothing is written, so the time counts.
    expect(await run(db, at(95), mailer, {}, { hourly: false })).toMatchObject({ skipped: "sign-in", deleted: 0 });
    expect(exists(db, id!)).toBe(true);
    noteGoogleSignInWorked(db);
    expect(googleSignInRefused(db)).toBeNull();
    expect((await run(db, at(96), mailer, {}, { hourly: false })).moved).toBe(1);
    expect(Date.parse(row(db, id!)!.delete_after!) - first).toBe(at(96).getTime() - at(60).getTime());
    expect(sent).toHaveLength(1);
  });

  it("is noted where Google's answer comes back (auth.ts)", () => {
    const auth = readFileSync(new URL("../src/auth.ts", import.meta.url), "utf8");
    const callback = auth.slice(auth.indexOf('router.get("/auth/google/callback"'));
    expect(callback).toMatch(/passport\.authenticate\("google", \(err: unknown, user: Express\.User \| false, info\?: \{ message\?: string \}\) => \{\s*\/\/[^\n]*\n\s*if \(err\) noteGoogleSignInError\(db, err\);\s*else if \(user\) noteGoogleSignInWorked\(db\);/);
  });
});

describe("after a restore the journal could not fully put right (deletionJournal.ts)", () => {
  it("a clock far ahead for an hourly run neither dates the database nor moves the journal's start, so no later start looks like a restore", async () => {
    const dbPath = join(mkdtempSync(join(tmpdir(), "notice-clock-")), "studyos.db");
    const db = openDb(dbPath);
    const journal = journalFile(dbPath);
    setJournalPath(journal);
    const start = at(10);
    const replay = (when: Date) => replayJournal(db, journal, (id) => deleteAccount(db, id, { uploadDir: uploads, journal: false }), when);
    expect((await replay(start)).held).toBeNull(); // the server starts: the journal is begun
    const dbTime = () => db.prepare("SELECT value FROM settings WHERE key = ?").pluck().get(DB_TIME_KEY);
    // One hourly run with the clock 30 days ahead (before the Mac set it right): the site check says so.
    const ahead = at(40);
    keepClockQuiet(db, ahead);
    const clockProbe = async () => ({ ok: false as const, reason: "clock" as const, detail: "this server's clock is 43200 minutes ahead of Cloudflare's" });
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(Date, "now").mockReturnValue(Date.now()); // each run takes no time: the database's time is exactly its `now`
    expect((await runRetention(db, { now: ahead, dbPath, siteProbe: clockProbe })).notice.skipped).toBe("clock");
    expect(readFileSync(journal, "utf8").split("\n")[0]).toBe(`since ${start.toISOString()}`);
    expect(dbTime()).toBe(start.toISOString());
    // Set right: the next hourly run, then a deploy a few days later, is not held.
    const fixed = new Date(start.getTime() + 3_600_000);
    keepClockQuiet(db, fixed);
    await runRetention(db, { now: fixed, dbPath, siteProbe: OK_PROBE });
    expect(dbTime()).toBe(fixed.toISOString());
    expect((await replay(at(13))).held).toBeNull();
    vi.restoreAllMocks();
    // A journal that begins after the clock's time anyway (the job was not running then) is said to be the clock, not a restore.
    writeFileSync(journal, `since ${at(33).toISOString()}\n`);
    expect((await replay(at(14))).held).toMatch(/^the journal beside the database begins at .*, after this server's time now: this server's clock is wrong, or was when the journal was last trimmed.*if you did not restore an older database, nothing was lost: fix the clock and run noticeFollowUpCli\.ts resume --nothing-restored, which keeps nobody$/);
    db.close();
  });

  it("nothing is sent or deleted until the owner resumes; the time counts; status and resume say so", async () => {
    const { db, ids: [id] } = setup(["held@example.com"]);
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    await run(db, at(60), mailer);
    const first = Date.parse(row(db, id!)!.delete_after!);
    db.prepare("INSERT INTO settings (key, value) VALUES ('notice:follow-up-restore-hold', 'the journal beside the database (deletions.journal) is missing, so what was done since this copy was made may be undone')").run();
    const lastRun = () => db.prepare("SELECT value FROM settings WHERE key = 'notice:follow-up-last-run'").pluck().get();
    const before = lastRun();
    expect(await run(db, at(95), mailer, {}, { hourly: false })).toMatchObject({ skipped: "held", deleted: 0, emailed: 0 });
    expect(await run(db, at(95), mailer, { check: true }, { hourly: false })).toMatchObject({ skipped: "held" });
    expect(lastRun()).toBe(before);
    expect(exists(db, id!)).toBe(true);
    const lines: string[] = [];
    await printStatus(db, (l) => lines.push(l), at(95), { probe: OK_PROBE });
    expect(lines.join("\n")).toMatch(/HELD after a restore: the journal beside the database \(deletions\.journal\) is missing/);
    expect(followUpStatus(db, at(95), new Set()).held).toMatch(/is missing/);
    const out: string[] = [];
    expect(resume(db, (l) => out.push(l), at(95))).toBe(0);
    expect(out.join("\n")).toMatch(/Resumed after the restore\. 1 account\(s\) already emailed are now KEPT: .*never delete them or email them again \(the 2-year rule still applies\)/);
    expect(followUpStatus(db, at(95), new Set()).held).toBeNull();
    // Emailed before the restore: the copy cannot show whether she read the notice since, so she is kept.
    expect(row(db, id!)).toMatchObject({ status: "kept", delete_after: null });
    expect(Date.parse(row(db, id!)!.sent_at!)).toBeLessThan(first);
    expect(followUpStatus(db, at(95), new Set()).kept).toBe(1);
    const status: string[] = [];
    await printStatus(db, (l) => status.push(l), at(95), { probe: OK_PROBE });
    expect(status.join("\n")).toMatch(/1 emailed and kept after a restore, by `resume` or `kept`/);
    for (const day of [96, 120, 200]) expect(await run(db, at(day), mailer), `day ${day}`).toMatchObject({ deleted: 0, emailed: 0 });
    expect(exists(db, id!)).toBe(true);
    expect(sent).toHaveLength(1);
  });

  it("a hold when nothing was restored (the clock): resume --nothing-restored keeps nobody, and the deletion goes on", async () => {
    const { db, ids: [id] } = setup(["clockhold@example.com"]);
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    await run(db, at(60), mailer);
    const due = Date.parse(row(db, id!)!.delete_after!);
    db.prepare("INSERT INTO settings (key, value) VALUES ('notice:follow-up-restore-hold', 'the journal beside the database begins at 2027-03-01 00:00 UTC, after this server''s time now: this server''s clock is wrong')").run();
    expect(await run(db, at(70), mailer, {}, { hourly: false })).toMatchObject({ skipped: "held" });
    const out: string[] = [];
    expect(resume(db, (l) => out.push(l), at(70), { nothingRestored: true })).toBe(0);
    expect(out.join("\n")).toMatch(/nobody is kept/);
    expect(followUpStatus(db, at(70), new Set()).held).toBeNull();
    expect(row(db, id!)!.status).toBe("sent");
    // The time held is added to her date like any time she could not act; then she is deleted.
    expect(Date.parse(row(db, id!)!.delete_after!)).toBeGreaterThanOrEqual(due);
    let deleted = 0;
    for (const day of [96, 120]) deleted += (await run(db, at(day), mailer)).deleted;
    expect(deleted).toBe(1);
    expect(exists(db, id!)).toBe(false);
    expect(sent).toHaveLength(1);
  });

  it("a hold set by hand (a journal copy from pat-nas made before the old Mac stopped) outlives the start, holds like a start's, and resume keeps the emailed", async () => {
    const { db, ids: [emailed, fresh] } = setup(["handhold@example.com", "handhold-new@example.com"]);
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    // Only the first is due at day 60: the second account is made later.
    db.prepare("UPDATE users SET created_at = ? WHERE id = ?").run(at(30).toISOString(), fresh);
    await run(db, at(60), mailer);
    expect(row(db, emailed!)!.status).toBe("sent");
    expect(row(db, fresh!)).toBeUndefined();
    // The restored copy's start finds nothing to hold for: the journal begins before the copy was last live.
    const journal = join(mkdtempSync(join(tmpdir(), "notice-handhold-")), "deletions.journal");
    writeFileSync(journal, `since ${at(40).toISOString()}\n`);
    markDatabaseTime(db, at(61));
    const start = () => replayJournal(db, journal, (id) => deleteAccount(db, id, { uploadDir: uploads, journal: false }), at(61.5));
    // The owner holds it by hand (before or after that start: the start never clears a hold).
    const out: string[] = [];
    expect(hold(db, (l) => out.push(l), at(61))).toBe(0);
    expect(out.join("\n")).toMatch(/^HELD: from the next hourly run nothing is sent or deleted by this rule, even once NOTICE_FOLLOW_UP=off is taken out, until you run `resume`\..*`resume` KEEPS every account already emailed/);
    const reason = `held by hand at ${at(61).toISOString().slice(0, 16).replace("T", " ")} UTC: ${HAND_HOLD_REASON}`;
    expect(followUpStatus(db, at(61), new Set()).held).toBe(reason);
    expect((await start()).held).toBeNull();
    expect(followUpStatus(db, at(62), new Set()).held).toBe(reason);
    // A second hold changes nothing.
    const again: string[] = [];
    expect(hold(db, (l) => again.push(l), at(63), "something else")).toBe(0);
    expect(again).toEqual([`Already HELD: ${reason}. Nothing changed.`]);
    expect(followUpStatus(db, at(63), new Set()).held).toBe(reason);
    // Held like a start's hold: nothing is sent or deleted, not even at the first one's deletion day.
    for (const day of [62, 70, 95]) expect(await run(db, at(day), mailer, {}, { hourly: false }), `day ${day}`).toMatchObject({ skipped: "held", emailed: 0, deleted: 0 });
    expect(exists(db, emailed!)).toBe(true);
    expect(sent).toHaveLength(1);
    const status: string[] = [];
    await printStatus(db, (l) => status.push(l), at(95), { probe: OK_PROBE });
    expect(status.join("\n")).toContain(`HELD after a restore: ${reason}.`);
    // resume: the emailed account is kept (she may have read the notice in the time neither copy holds); the other goes on.
    const resumed: string[] = [];
    expect(resume(db, (l) => resumed.push(l), at(95))).toBe(0);
    expect(resumed.join("\n")).toMatch(/1 account\(s\) already emailed are now KEPT/);
    expect(row(db, emailed!)).toMatchObject({ status: "kept", delete_after: null });
    for (const day of [96, 120, 200]) await run(db, at(day), mailer);
    expect(exists(db, emailed!)).toBe(true);
    expect(sent.length).toBe(2); // the other account's one email
  });

  it("a hand hold carries the owner's reason on one line, and needs a database the server has updated", () => {
    const { db } = setup([]);
    expect(hold(db, () => {}, at(61), "  copy made\n  2 hours before   the stop ")).toBe(0);
    expect(followUpStatus(db, at(61), new Set()).held).toMatch(/UTC: copy made 2 hours before the stop$/);
    const old = openDb(":memory:");
    old.prepare("DELETE FROM _migrations WHERE rowid = (SELECT MAX(rowid) FROM _migrations)").run();
    const out: string[] = [];
    expect(hold(old, (l) => out.push(l), at(61))).toBe(1);
    expect(out.join("\n")).toMatch(/missing 1 update\(s\)/);
    expect(followUpStatus(old, at(61), new Set()).held).toBeNull();
  });

  it("kept <address>: a student emailed after the copy (no record of it here) is not emailed again, nor deleted, and a later restore keeps her", async () => {
    const journal = join(mkdtempSync(join(tmpdir(), "notice-kept-")), "deletions.journal");
    writeFileSync(journal, `since ${at(-1).toISOString()}\n`);
    setJournalPath(journal);
    const { db, ids: [late, other] } = setup(["Late.Email@example.com", "other@example.com"]);
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    // The restored copy is from before her email: no row for either. The owner holds the job, then keeps her.
    expect(row(db, late!)).toBeUndefined();
    expect(hold(db, () => {}, at(61))).toBe(0);
    const copy = db.serialize(); // a copy from before the `kept`, for the later restore below
    const out: string[] = [];
    const asked: string[] = [];
    // The address in other capitals, typed again in others still: the same account.
    expect(await keepAddress({ db, address: "late.email@EXAMPLE.com", ask: async (q) => { asked.push(q); return "LATE.email@example.com"; }, print: (l) => out.push(l), now: at(61) })).toBe(0);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatch(/^1 account\(s\) have that address \(capitals ignored\)\. Only for an address Cloudflare's Email Sending activity shows the notice email was SENT to \(delivered, or still queued\) after the copy was made/);
    expect(out).toEqual(["KEPT: 1 account(s) with that address: never emailed again and never deleted by this rule (the 2-year rule still applies). Journalled: a later restore whose journal holds this keeps them too."]);
    expect([...asked, ...out].join("\n")).not.toMatch(/@/); // counts only, never the address
    expect(row(db, late!)).toEqual({ status: "kept", sent_at: null, delete_after: null });
    expect(row(db, other!)).toBeUndefined();
    expect(followUpStatus(db, at(61), new Set()).kept).toBe(1);
    const lines = readFileSync(journal, "utf8").trim().split("\n");
    expect(lines.at(-1)).toBe(`notice-mail ${hashId(late!)} ${at(61).toISOString()} kept - -`);
    // Again: nothing changes, and nothing more is journalled.
    const again: string[] = [];
    expect(await keepAddress({ db, address: "late.email@example.com", ask: async () => "late.email@example.com", print: (l) => again.push(l), now: at(62) })).toBe(0);
    expect(again).toEqual(["1 already kept."]);
    expect(readFileSync(journal, "utf8").trim().split("\n")).toHaveLength(lines.length);
    // resume: the other account is emailed once and deleted after her date; the kept one never is.
    expect(resume(db, () => {}, at(62))).toBe(0);
    for (const day of [62, 70, 95, 120, 200]) await run(db, at(day), mailer);
    expect(sent.map((m) => m.to)).toEqual(["other@example.com"]);
    expect(exists(db, late!)).toBe(true);
    expect(exists(db, other!)).toBe(false);
    expect(row(db, late!)!.status).toBe("kept");
    // A later restore of the copy from before the `kept` puts it back from the journal.
    const back = new Database(copy) as unknown as ReturnType<typeof openDb>;
    back.pragma("foreign_keys = ON");
    setJournalPath(null);
    await replayJournal(back, journal, (id) => deleteAccount(back, id, { uploadDir: uploads, journal: false }), at(201));
    expect(row(back, late!)).toMatchObject({ status: "kept", delete_after: null });
  });

  it("kept <address> changes only an account with no email record or one still waiting, and nothing without the address typed again", async () => {
    const { db, ids } = setup(["none@example.com", "wait@example.com", "sent@example.com", "sending@example.com", "queued@example.com", "unknown@example.com", "bounced@example.com", "read@example.com", "twin@example.com"]);
    const [none, wait, sentId, sending, queued, unknown, bounced, read, twinA] = ids as string[];
    // Made before sign-in matched addresses whatever their capitals.
    const twinB = "kept-twin-0001";
    db.prepare("INSERT INTO users (id, email, created_at, last_login_at) VALUES (?, 'TWIN@example.com', ?, ?)").run(twinB, "2026-12-01T05:00:00.000Z", "2026-12-01T05:00:00.000Z");
    const journal = join(mkdtempSync(join(tmpdir(), "notice-kept-only-")), "deletions.journal");
    writeFileSync(journal, `since ${at(-1).toISOString()}\n`);
    setJournalPath(journal);
    const put = (id: string, status: string, sentAt: string | null = null, after: string | null = null) =>
      db.prepare("INSERT INTO notice_follow_ups (user_id, status, started_at, sent_at, delete_after) VALUES (?, ?, ?, ?, ?)").run(id, status, at(60).toISOString(), sentAt, after);
    put(wait!, "waiting");
    put(sentId!, "sent", at(60).toISOString(), at(91).toISOString());
    put(sending!, "sending");
    put(queued!, "unconfirmed");
    put(unknown!, "unknown");
    put(bounced!, "undeliverable");
    ackNotice(db, read!, "2026-12-07", "th", at(10));
    const keep = async (address: string, typed = address) => {
      const out: string[] = [];
      const code = await keepAddress({ db, address, ask: async () => typed, print: (l) => out.push(l), now: at(61) });
      return { code, out: out.join("\n") };
    };
    // Typed again wrong, or not an address, or nobody has it: nothing changes.
    expect(await keep("none@example.com", "nope@example.com")).toEqual({ code: 1, out: "Nothing changed." });
    expect(row(db, none!)).toBeUndefined();
    expect((await keep("none")).code).toBe(2);
    expect(await keep("nobody@example.com")).toEqual({ code: 1, out: "No account has that address (capitals ignored): nothing changed. Check it against Cloudflare's Email Sending activity." });
    // No record, or nothing sent yet ('waiting'): kept.
    expect((await keep("none@example.com")).out).toMatch(/^KEPT: 1 account/);
    expect((await keep("wait@example.com")).out).toMatch(/^KEPT: 1 account/);
    expect(row(db, none!)).toEqual({ status: "kept", sent_at: null, delete_after: null });
    expect(row(db, wait!)).toEqual({ status: "kept", sent_at: null, delete_after: null });
    // An email already in this copy, one being sent now, or an outcome: left as it is.
    expect((await keep("sent@example.com")).out).toBe("1 already emailed in this copy, nothing changed: while the job is HELD after a restore, `resume` keeps them.");
    expect(row(db, sentId!)).toMatchObject({ status: "sent", delete_after: at(91).toISOString() });
    expect((await keep("sending@example.com")).out).toBe("1 with a send under way, or left unfinished (by a crash, or in the restored copy): it may have gone, so this rule never emails it again or deletes it (the job marks it \"unclear\" a day after the send began; after a restore, once you run `resume`). Nothing changed.");
    expect(row(db, sending!)!.status).toBe("sending");
    for (const [address, id, status] of [["queued@example.com", queued, "unconfirmed"], ["unknown@example.com", unknown, "unknown"], ["bounced@example.com", bounced, "undeliverable"]] as const) {
      expect((await keep(address)).out, address).toBe("1 already never emailed again nor deleted by this rule (queued, unclear or undeliverable): nothing changed.");
      expect(row(db, id!)!.status).toBe(status);
    }
    // Read the notice: not this rule's.
    expect((await keep("read@example.com")).out).toBe("1 read the notice: this rule does not apply to them.");
    expect(row(db, read!)).toBeUndefined();
    // Two accounts with the address in other capitals: both kept (the rule leaves them alone anyway).
    expect((await keep("Twin@Example.com")).out).toMatch(/^KEPT: 2 account/);
    expect(row(db, twinA!)!.status).toBe("kept");
    expect(row(db, twinB)!.status).toBe("kept");
    // Journalled only for the accounts it kept: a stray line would make a later restore keep the others.
    const keptLines = readFileSync(journal, "utf8").trim().split("\n").filter((l) => l.startsWith("notice-mail "));
    expect(keptLines.every((l) => / kept - -$/.test(l))).toBe(true);
    expect(keptLines.map((l) => l.split(" ")[1]).sort()).toEqual([none, wait, twinA, twinB].map((id) => hashId(id!)).sort());
    // A database the server has not updated: refused before anything is asked.
    const old = openDb(":memory:");
    old.prepare("DELETE FROM _migrations WHERE rowid = (SELECT MAX(rowid) FROM _migrations)").run();
    let asked = false;
    const out: string[] = [];
    expect(await keepAddress({ db: old, address: "x@example.com", ask: async () => { asked = true; return "x@example.com"; }, print: (l) => out.push(l) })).toBe(1);
    expect(asked).toBe(false);
    expect(out.join("\n")).toMatch(/missing 1 update\(s\)/);
  });

  it("a kept account is never claimed by the hourly job, even outside a hold", async () => {
    const { db, ids: [id] } = setup(["kept-unheld@example.com"]);
    const { mailer, sent } = fakeMailer();
    await run(db, START, mailer);
    expect(keepEmailed(db, "kept-unheld@example.com", at(59))).toMatchObject({ found: 1, kept: 1 });
    for (const day of [60, 61, 95, 200]) expect(await run(db, at(day), mailer), `day ${day}`).toMatchObject({ emailed: 0, deleted: 0 });
    expect(sent).toHaveLength(0);
    expect(exists(db, id!)).toBe(true);
  });

  it("an account kept while the hourly run is sending to another is not claimed by that run (the claim's guard)", async () => {
    const { db, ids } = setup(["race-a@example.com", "race-b@example.com"]);
    await run(db, START, fakeMailer().mailer);
    // Both are due at day 60. While the run waits on Cloudflare for the first, the owner keeps the other.
    const sent: string[] = [];
    const mailer: Mailer = {
      async send(msg) {
        sent.push(msg.to);
        if (sent.length === 1) expect(keepEmailed(db, msg.to === "race-a@example.com" ? "race-b@example.com" : "race-a@example.com", at(60))).toMatchObject({ kept: 1 });
        return { outcome: "delivered" };
      },
    };
    for (const day of [60, 61, 95, 200]) await run(db, at(day), mailer);
    expect(sent).toHaveLength(1);
    const other = ids[sent[0] === "race-a@example.com" ? 1 : 0]!;
    expect(row(db, other)).toEqual({ status: "kept", sent_at: null, delete_after: null });
    expect(exists(db, other)).toBe(true);
  });

  it("resume after unclear answers alone keeps nobody", async () => {
    const { db, ids: [id] } = setup(["paused@example.com"]);
    const { mailer } = fakeMailer();
    await run(db, START, mailer);
    await run(db, at(60), mailer);
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('notice:follow-up-unclear-count', '3')").run();
    expect(resume(db, () => {}, at(61))).toBe(0);
    expect(row(db, id!)!.status).toBe("sent");
  });
});
