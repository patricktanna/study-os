/**
 * How long things are kept (server/src/retention.ts; owner 2026-12-02, decisions 4(f), 5, 6, 9):
 * AI cost records 90 days, revoked calendar addresses 180 days, accounts unused for 2 years.
 * Backups and logs have their own tests (backup.test.ts, logRetention.test.ts).
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "retention-"));
const uploads = join(root, "uploads");
mkdirSync(uploads);
process.env.UPLOAD_DIR = uploads;

const express = (await import("express")).default;
const { openDb } = await import("../src/db.js");
const { seedDatabase } = await import("../src/seed.js");
const { findOrCreateUser } = await import("../src/auth.js");
const { RETENTION, pruneAiUsage, deleteUnusedAccounts, runRetention } = await import("../src/retention.js");
const { pruneRevokedFeeds, serveFeed, REVOKED_FEED_DAYS } = await import("../src/calendarFeed.js");
const { BACKUP_MAX_AGE_MS } = await import("../src/backup.js");
const { studentData } = await import("./helpers/studentData.js");
const { DB_TIME_KEY, JOURNAL_DAYS, RESTORE_HOLD_KEY, journalFile } = await import("../src/deletionJournal.js");

const DAY = 86_400_000;
const now = new Date();
const ago = (days: number) => new Date(now.getTime() - days * DAY);
/** The form SQLite's datetime('now') writes: "YYYY-MM-DD HH:MM:SS". */
const sqlTime = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");

describe("the numbers the privacy policy quotes", () => {
  it("are these, and the jobs use them", () => {
    expect(RETENTION).toEqual({ aiUsageDays: 90, revokedFeedDays: 180, unusedAccountYears: 2, logDays: 90, backupDays: 14, unreadNoticeEmailDay: 60, unreadNoticeDeleteDay: 90 });
    expect(REVOKED_FEED_DAYS).toBe(RETENTION.revokedFeedDays);
    expect(BACKUP_MAX_AGE_MS).toBeLessThanOrEqual(RETENTION.backupDays * DAY);
  });
  it("run every hour in production", () => {
    const index = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
    expect(index).toMatch(/if \(isProd\) scheduleRetention\(db, \{ dbPath: env\.dbPath, uploadDir: env\.uploadDir, logDir: env\.logDir, mailer, mailProblem, appUrl: env\.appUrl, google: googleSignInSettings\(\), noticeFollowUpOff: env\.noticeFollowUpOff \}\)/);
  });
});

describe("AI cost records", () => {
  it("are deleted after 90 days, whatever form their date is in; an unreadable date goes too", () => {
    const db = openDb(":memory:");
    const add = (created: string) => db.prepare("INSERT INTO ai_usage (created_at, model, purpose) VALUES (?, 'm', 'p')").run(created);
    add(ago(89).toISOString());
    add(ago(91).toISOString());
    add(sqlTime(ago(10)));
    add(sqlTime(ago(100)));
    add("not a date");
    expect(pruneAiUsage(db, now)).toBe(3);
    expect((db.prepare("SELECT created_at FROM ai_usage ORDER BY id").all() as { created_at: string }[]).map((r) => r.created_at))
      .toEqual([ago(89).toISOString(), sqlTime(ago(10))]);
  });
});

describe("revoked calendar addresses", () => {
  let server: Server, base = "";
  const db = openDb(":memory:");
  const revoke = (token: string, days: number) =>
    db.prepare("INSERT INTO calendar_feeds_revoked (token_hash, revoked_at) VALUES (?, ?)").run(createHash("sha256").update(token).digest("hex"), sqlTime(ago(days)));
  const young = "revoked-179-days-0123456789abc", old = "revoked-181-days-0123456789abc";
  beforeAll(async () => {
    revoke(young, 179);
    revoke(old, 181);
    const app = express();
    app.get("/cal/:token.ics", serveFeed(db));
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => server?.close());

  it("answer an empty calendar up to 180 days, then their hash is deleted and the address is unknown", async () => {
    expect((await fetch(`${base}/cal/${young}.ics`)).status).toBe(200);
    // What is served and what is kept never differ: older than 180 days is already not served.
    expect((await fetch(`${base}/cal/${old}.ics`)).status).toBe(404);
    expect(pruneRevokedFeeds(db, now)).toBe(1);
    expect(db.prepare("SELECT COUNT(*) AS n FROM calendar_feeds_revoked").get()).toEqual({ n: 1 });
    expect((await fetch(`${base}/cal/${young}.ics`)).status).toBe(200);
    expect((await fetch(`${base}/cal/${old}.ics`)).status).toBe(404);
  });
});

describe("accounts nobody has signed in to for two years", () => {
  const db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  const data = studentData(db, uploads);
  data.shared();
  const make = (email: string) => findOrCreateUser(db, { email });
  const A = make("a-two-years-and-a-day@example.com");
  const B = make("b-two-years-less-a-day@example.com");
  const C = make("c-never-signed-in@example.com");
  const D = make("d-old-sign-in-live-session@example.com");
  const E = make("e-recent@example.com");
  const twoYears = (days: number) => { const d = new Date(now.getTime()); d.setUTCFullYear(d.getUTCFullYear() - 2); return new Date(d.getTime() + days * DAY); };
  beforeAll(() => {
    data.fill(A, "a");
    data.fill(C, "c");
    db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(twoYears(-1).toISOString(), A);
    db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(twoYears(1).toISOString(), B);
    // Never signed in after it was made: its creation counts, in SQLite's own date form.
    db.prepare("UPDATE users SET last_login_at = NULL, created_at = ? WHERE id = ?").run(sqlTime(ago(3 * 365)), C);
    db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(ago(3 * 365).toISOString(), D);
    db.prepare("INSERT INTO sessions (sid, data, expires) VALUES ('sid-d', ?, ?)").run(JSON.stringify({ passport: { user: D } }), now.getTime() + DAY);
    db.prepare("INSERT INTO sessions (sid, data, expires) VALUES ('sid-a-old', ?, ?)").run(JSON.stringify({ passport: { user: A } }), now.getTime() - DAY);
  });

  it("are deleted with everything in them and their files; the others stay", async () => {
    expect(await deleteUnusedAccounts(db, now, uploads)).toEqual({ deleted: 2 });
    const ids = (db.prepare("SELECT id FROM users").all() as { id: string }[]).map((r) => r.id);
    expect(ids).not.toContain(A);
    expect(ids).not.toContain(C);
    for (const kept of [B, D, E]) expect(ids).toContain(kept);
    for (const t of data.withUserId()) for (const gone of [A, C]) expect(data.rowsOf(t, gone), t).toBe(0);
    expect(data.mentions([A, C, "a-two-years-and-a-day@example.com", "c-never-signed-in@example.com"])).toEqual([]);
    for (const f of ["a-photo.jpg", "a-doc.pdf", "c-photo.jpg", "c-page.jpg"]) expect(existsSync(join(uploads, f)), f).toBe(false);
  });

  it("pause when nobody at all has signed in for over 45 days (a wrong clock must not delete everyone)", async () => {
    const quiet = openDb(":memory:");
    const id = findOrCreateUser(quiet, { email: "quiet@example.com" });
    quiet.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(ago(3 * 365).toISOString(), id);
    quiet.prepare("UPDATE users SET last_login_at = ? WHERE id != ?").run(ago(46).toISOString(), id);
    expect(await deleteUnusedAccounts(quiet, now)).toEqual({ deleted: 0, skipped: "clock" });
    expect(quiet.prepare("SELECT 1 FROM users WHERE id = ?").get(id)).toBeTruthy();
    // A clock three years fast looks the same.
    expect(await deleteUnusedAccounts(db, new Date(now.getTime() + 3 * 365 * DAY))).toEqual({ deleted: 0, skipped: "clock" });
  });
});

describe("the hourly run", () => {
  it("carries on past a job that fails, and reports it", async () => {
    const dir = mkdtempSync(join(tmpdir(), "retention-run-"));
    const db = openDb(":memory:");
    db.prepare("INSERT INTO ai_usage (created_at, model, purpose) VALUES (?, 'm', 'p')").run(ago(200).toISOString());
    db.prepare("INSERT INTO calendar_feeds_revoked (token_hash, revoked_at) VALUES ('h', ?)").run(sqlTime(ago(200)));
    const backups = join(dir, "backups");
    mkdirSync(backups);
    writeFileSync(join(backups, "studyos-2020-01-01.db"), "x");
    chmodSync(backups, 0o500); // nothing can be deleted in it
    try {
      const report = await runRetention(db, { now, dbPath: join(dir, "studyos.db"), uploadDir: uploads, logDir: join(dir, "no-such-folder") });
      expect(report.failed).toEqual(["logs"]);
      expect(report.aiRecords).toBe(1);
      expect(report.calendarHashes).toBe(1);
    } finally {
      chmodSync(backups, 0o700);
    }
  });
});

describe("the deletions journal (the scrambled account ids kept 15 days)", () => {
  // The run measures from the time each job runs (`now` plus the time the run has taken): no time
  // passes here unless a test says so.
  beforeEach(() => { vi.spyOn(Date, "now").mockReturnValue(now.getTime()); });
  afterEach(() => { vi.restoreAllMocks(); });
  type Probe = { ok: true } | { ok: false; reason: "unreachable" | "clock" | "unchecked" | "sign-in"; detail: string };
  const probeOf = (r: Probe) => { const p = { calls: 0, at: [] as Date[], fn: async (t: Date) => { p.calls++; p.at.push(t); return r; } }; return p; };
  const dbTime = (db: ReturnType<typeof openDb>) => db.prepare("SELECT value FROM settings WHERE key = ?").pluck().get(DB_TIME_KEY);

  it("loses a line once it is 15 days old at the hourly run, without a restart", async () => {
    expect(JOURNAL_DAYS).toBe(15);
    const dir = mkdtempSync(join(tmpdir(), "retention-journal-"));
    const dbPath = join(dir, "studyos.db");
    const journal = journalFile(dbPath);
    const line = (kind: string, at: Date) => `${kind} ${createHash("sha256").update(kind + at.toISOString()).digest("hex")} ${at.toISOString()}\n`;
    writeFileSync(journal, line("deleted", ago(16)) + line("ai-off", ago(16)) + line("deleted", ago(14)));
    const report = await runRetention(openDb(":memory:"), { now, dbPath });
    expect(report.failed).toEqual([]);
    expect(report.journalLines).toBe(1);
    // The first line now says from when the file holds everything: a time, nothing else.
    expect(readFileSync(journal, "utf8")).toBe(`since ${ago(15).toISOString()}\n${line("deleted", ago(14))}`);
    // A day later (a fake clock, the same running server): the last line goes too.
    const later = new Date(now.getTime() + 2 * DAY);
    expect((await runRetention(openDb(":memory:"), { now: later, dbPath })).journalLines).toBe(0);
    expect(readFileSync(journal, "utf8")).toBe(`since ${new Date(later.getTime() - 15 * DAY).toISOString()}\n`);
  });

  it("the hourly job deletes a backup dated after now only when the clock agrees with Cloudflare's", async () => {
    const dir = mkdtempSync(join(tmpdir(), "retention-ahead-"));
    const dbPath = join(dir, "studyos.db");
    mkdirSync(join(dir, "backups"));
    const ahead = join(dir, "backups", "made-ahead.db");
    const put = () => { writeFileSync(ahead, "x"); const t = new Date(now.getTime() + 3 * DAY); utimesSync(ahead, t, t); };
    put();
    const probe = (r: { ok: true } | { ok: false; reason: "unreachable" | "clock" | "unchecked" | "sign-in"; detail: string }) => async () => r;
    // The clock is the one behind, or cannot be checked: the copy stays.
    for (const r of [{ ok: false as const, reason: "clock" as const, detail: "behind" }, { ok: false as const, reason: "unchecked" as const, detail: "no time" }, { ok: false as const, reason: "unreachable" as const, detail: "down" }]) {
      expect((await runRetention(openDb(":memory:"), { now, dbPath, siteProbe: probe(r) })).backups).toBe(0);
      expect(existsSync(ahead)).toBe(true);
    }
    expect((await runRetention(openDb(":memory:"), { now, dbPath })).backups).toBe(0); // no probe at all
    // The clock agrees (sign-in is checked after it): made while the clock was ahead, deleted.
    expect((await runRetention(openDb(":memory:"), { now, dbPath, siteProbe: probe({ ok: false, reason: "sign-in", detail: "x" }) })).backups).toBe(1);
    expect(existsSync(ahead)).toBe(false);
    put();
    expect((await runRetention(openDb(":memory:"), { now, dbPath, siteProbe: probe({ ok: true }) })).backups).toBe(1);
    expect(existsSync(ahead)).toBe(false);
  }, 20_000); // Creates multiple fully migrated databases; allow for concurrent test workers.

  it("dates now the lines written while the clock was ahead, once it agrees with Cloudflare's, and never otherwise", async () => {
    const dir = mkdtempSync(join(tmpdir(), "retention-journal-ahead-"));
    const dbPath = join(dir, "studyos.db");
    const journal = journalFile(dbPath);
    const h = (c: string) => createHash("sha256").update(c).digest("hex");
    const iso = (d: Date) => d.toISOString();
    const ahead = new Date(now.getTime() + 3 * DAY);
    // Written during this run (a few minutes on): not "ahead", left alone.
    const soon = new Date(now.getTime() + 5 * 60_000);
    // `written`: an ai-off line dated now keeps the time it was written beside it.
    const text = (a: Date, s: Date = a, written?: Date) => `since ${iso(s)}\ndeleted ${h("a")} ${iso(ago(1))}\nai-off ${h("b")} ${iso(a)}${written ? ` ${iso(written)}` : ""}\n`
      + `notice-ack ${h("c")} ${iso(a)} 2026-12-07 ${h("v")} th\nfeed-off ${h("f")} ${iso(a)}\ndeleted ${h("d")} ${iso(soon)}\n`;
    const probe = probeOf;
    // The clock is the one behind: the journal is left as it is (and the database's time not noted).
    // It cannot be checked: trimmed by this clock, every time as it is.
    for (const r of [{ ok: false as const, reason: "clock" as const, detail: "behind" }, { ok: false as const, reason: "unchecked" as const, detail: "no time" }, { ok: false as const, reason: "unreachable" as const, detail: "down" }]) {
      writeFileSync(journal, text(ahead));
      const report = await runRetention(openDb(":memory:"), { now, dbPath, siteProbe: probe(r).fn });
      expect(report.failed).toEqual([]);
      expect(report.journalRedated).toBe(0);
      expect(report.journalLines).toBe(r.reason === "clock" ? 0 : 5);
      expect(report.journalSkipped).toBe(r.reason === "clock" ? "this server's clock disagrees with Cloudflare's" : undefined);
      expect(readFileSync(journal, "utf8")).toBe(text(ahead));
    }
    writeFileSync(journal, text(ahead));
    expect((await runRetention(openDb(":memory:"), { now, dbPath })).journalRedated).toBe(0); // no probe at all
    expect(readFileSync(journal, "utf8")).toBe(text(ahead));
    // The clock agrees (the sign-in is checked after it): those lines, and the first line, are dated
    // now, never earlier; the line from this run and the real one are left alone. Asked once a run,
    // even with a backup dated ahead too.
    mkdirSync(join(dir, "backups"));
    for (const r of [{ ok: true as const }, { ok: false as const, reason: "sign-in" as const, detail: "x" }]) {
      writeFileSync(journal, text(ahead));
      const made = join(dir, "backups", "made-ahead.db");
      writeFileSync(made, "x");
      utimesSync(made, ahead, ahead);
      const p = probe(r);
      const report = await runRetention(openDb(":memory:"), { now, dbPath, siteProbe: p.fn });
      expect(report.failed).toEqual([]);
      expect(report.journalRedated).toBe(4);
      expect(report.backups).toBe(1);
      expect(p.calls).toBe(1);
      expect(readFileSync(journal, "utf8")).toBe(text(now, now, ahead));
    }
    // Nothing ahead: Cloudflare is still asked once (is the clock right to trim by?), and nothing is dated now.
    const quiet = probe({ ok: true });
    expect((await runRetention(openDb(":memory:"), { now, dbPath, siteProbe: quiet.fn })).journalRedated).toBe(0);
    expect(quiet.calls).toBe(1);
    expect(readFileSync(journal, "utf8")).toBe(text(now, now, ahead));
    // Kept 15 days from now, not from the wrong time (nor from when it really happened, which is earlier).
    const at = (ms: number) => new Date(now.getTime() + ms);
    expect((await runRetention(openDb(":memory:"), { now: at(JOURNAL_DAYS * DAY - 60_000), dbPath })).journalLines).toBe(4);
    expect((await runRetention(openDb(":memory:"), { now: at(JOURNAL_DAYS * DAY + 60_000), dbPath })).journalLines).toBe(1);
  }, 20_000); // Creates multiple fully migrated databases; allow for concurrent test workers.

  it("is not trimmed, nor the database's time noted, while the clock is wrong, though the notice job did not check it (off, held, not live)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "retention-journal-clock-"));
    const dbPath = join(dir, "studyos.db");
    const journal = journalFile(dbPath);
    const line = (kind: string, at: Date) => `${kind} ${createHash("sha256").update(kind + at.toISOString()).digest("hex")} ${at.toISOString()}\n`;
    const text = `since ${ago(20).toISOString()}\n${line("deleted", ago(16))}${line("deleted", ago(14))}`;
    const trimmed = `since ${ago(15).toISOString()}\n${line("deleted", ago(14))}`;
    // The notice job off, held (a restore), or not started yet: it stops before its own check. (From
    // its first day the plain case asks the same check, once, and finds the clock wrong too.)
    for (const state of ["off", "held", "plain"] as const) {
      writeFileSync(journal, text);
      const db = openDb(":memory:");
      if (state === "held") db.prepare("INSERT INTO settings (key, value) VALUES (?, 'a restore')").run(RESTORE_HOLD_KEY);
      const wrong = probeOf({ ok: false, reason: "clock", detail: "3 days ahead" });
      const report = await runRetention(db, { now, dbPath, siteProbe: wrong.fn, noticeFollowUpOff: state === "off" });
      expect(state === "off" ? report.notice.skipped === "off" : ["held", "not started", "notice not live", "clock"].includes(report.notice.skipped ?? "")).toBe(true);
      expect(wrong.calls).toBe(1);
      expect(report.journalSkipped).toBe("this server's clock disagrees with Cloudflare's");
      expect(readFileSync(journal, "utf8")).toBe(text);
      expect(dbTime(db)).toBeUndefined();
    }
    // The clock cannot be checked, and nothing else says it is wrong: trimmed by this clock.
    for (const site of [probeOf({ ok: false, reason: "unreachable", detail: "down" }).fn, undefined]) {
      writeFileSync(journal, text);
      const db = openDb(":memory:");
      const report = await runRetention(db, { now, dbPath, siteProbe: site });
      expect(report.journalSkipped).toBeUndefined();
      expect(readFileSync(journal, "utf8")).toBe(trimmed);
      expect(dbTime(db)).toBe(now.toISOString());
    }
    // Nobody has signed in for weeks (clockLooksWrong, which also pauses the 2-year rule): only a
    // check against Cloudflare's lets the journal be trimmed (a clock 60 days ahead would drop it all).
    const quiet = () => {
      const db = openDb(":memory:");
      findOrCreateUser(db, { email: "long-gone@example.test" });
      db.prepare("UPDATE users SET created_at = ?, last_login_at = ?").run(ago(60).toISOString(), ago(60).toISOString());
      return db;
    };
    for (const site of [probeOf({ ok: false, reason: "unreachable", detail: "down" }).fn, probeOf({ ok: false, reason: "unchecked", detail: "no time" }).fn, undefined]) {
      writeFileSync(journal, text);
      const db = quiet();
      const report = await runRetention(db, { now, dbPath, siteProbe: site });
      expect(report.clockSkipped).toBe(true);
      expect(report.journalSkipped).toMatch(/^nobody has signed in for weeks/);
      expect(readFileSync(journal, "utf8")).toBe(text);
      expect(dbTime(db)).toBeUndefined();
    }
    for (const r of [{ ok: true as const }, { ok: false as const, reason: "sign-in" as const, detail: "x" }]) {
      writeFileSync(journal, text);
      const db = quiet();
      const report = await runRetention(db, { now, dbPath, siteProbe: probeOf(r).fn });
      expect(report.clockSkipped).toBe(true);
      expect(report.journalSkipped).toBeUndefined();
      expect(readFileSync(journal, "utf8")).toBe(trimmed);
      expect(dbTime(db)).toBe(now.toISOString());
    }
  }, 20_000); // This matrix creates many fully migrated databases; allow for concurrent planner audits.

  it("measures from the time the journal job runs, not when the run began (a run can take minutes)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "retention-journal-late-"));
    const dbPath = join(dir, "studyos.db");
    const journal = journalFile(dbPath);
    const h = (c: string) => createHash("sha256").update(c).digest("hex");
    const iso = (d: Date) => d.toISOString();
    const at = (ms: number) => new Date(now.getTime() + ms);
    const MIN = 60_000;
    // Written while this run was busy (10.5 minutes on), and one written while the clock was 3 days ahead.
    writeFileSync(journal, `since ${iso(ago(1))}\ndeleted ${h("late")} ${iso(at(10.5 * MIN))}\nai-off ${h("ahead")} ${iso(at(3 * DAY))}\n`);
    const db = openDb(":memory:");
    const site = probeOf({ ok: true });
    // The run begins at `now`; every later look at the clock finds 11 minutes gone.
    let looks = 0;
    vi.mocked(Date.now).mockImplementation(() => now.getTime() + (looks++ ? 11 * MIN : 0));
    const report = await runRetention(db, { now, dbPath, siteProbe: site.fn });
    expect(report.failed).toEqual([]);
    // The site check is given the time it is made, so it measures the clock, not the run's length.
    expect(site.at.map(iso)).toEqual([iso(at(11 * MIN))]);
    // The line written during the run is not "ahead": left as it is, never dated before it was written.
    expect(report.journalRedated).toBe(1);
    expect(readFileSync(journal, "utf8")).toBe(`since ${iso(ago(1))}\ndeleted ${h("late")} ${iso(at(10.5 * MIN))}\nai-off ${h("ahead")} ${iso(at(11 * MIN))} ${iso(at(3 * DAY))}\n`);
    expect(dbTime(db)).toBe(iso(at(11 * MIN)));
  });

  it("is trimmed by the hourly job, which index.ts runs in production", () => {
    const retention = readFileSync(new URL("../src/retention.ts", import.meta.url), "utf8");
    // ...and notes every hour that the database was live, so a copy of it says what the journal must put right.
    // Not while the notice job has just found the clock wrong against Cloudflare's.
    expect(retention).toMatch(/job\("deletions journal", async \(\) => \{\s*const said = report\.notice\.skipped === "clock" && !report\.clockSkipped \? "wrong" : await clock\(\);\s*if \(said === "wrong" \|\| \(said === "unchecked" && report\.clockSkipped\)\) \{[\s\S]*?return;\s*\}\s*const at = current\(\);\s*markDatabaseTime\(db, at\);\s*const file = journalFile\(dbPath\);\s*const ahead = journalAhead\(file, at\);\s*const tidy = trimJournal\(file, at, \{ clockChecked: ahead > 0 && said === "agrees" \}\);/);
    // The notice job's site check is the same one, made once a run.
    expect(retention).toMatch(/runNoticeFollowUp\(db, \{ \.\.\.noticeOptions\(db, opts, now\), probe: probeOnce \}\)/);
  });
});
