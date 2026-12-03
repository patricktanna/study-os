/**
 * A restored older copy of the database never brings back what was deleted or withdrawn since
 * (server/src/deletionJournal.ts), and a deleted account's email or id left in the server's settings
 * lists is flagged until removed (accountDelete.ts). Privacy review, 2026-12-02.
 */
import { describe, it, expect, afterEach } from "vitest";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import type { AddressInfo } from "node:net";
import { openDb, type DB } from "../src/db.js";
import { createCalendarFeedRouter, serveFeed } from "../src/calendarFeed.js";
import { findOrCreateUser } from "../src/auth.js";
import { deleteAccount, entryHash, envListWarning, flagListsNaming, listsNamingDeleted } from "../src/accountDelete.js";
import { DB_TIME_KEY, JOURNAL_DAYS, RESTORE_HOLD_KEY, hashId, journalAhead, journalFile, markDatabaseTime, readJournal, replayJournal, setJournalPath, trimJournal } from "../src/deletionJournal.js";
import { vacuumOnce } from "../src/dbMaintenance.js";
import { AI_CONSENT_VERSION, aiConsent, createAiConsentRouter, setAiConsent } from "../src/aiConsent.js";
import { resetAccount } from "../src/accountReset.js";

const dirs: string[] = [];
const DAY = 86_400_000;
const setting = (db: { prepare: (sql: string) => { pluck: () => { get: (k: string) => unknown } } }, key: string) =>
  db.prepare("SELECT value FROM settings WHERE key = ?").pluck().get(key);
const folder = () => { const d = mkdtempSync(join(tmpdir(), "journal-")); dirs.push(d); return d; };
afterEach(() => { setJournalPath(null); for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

describe("the deletions journal", () => {
  it("an account deleted after a backup was taken is deleted again when that backup comes back", async () => {
    const dir = folder();
    const journal = journalFile(join(dir, "studyos.db"));
    setJournalPath(journal);
    const db = openDb(":memory:"); // the journal lives beside the real file; the database itself can be anywhere here
    // The server starts (index.ts): the journal is begun, and the database notes that it is live.
    expect((await replayJournal(db, journal, async () => undefined)).held).toBeNull();
    const id = findOrCreateUser(db, { email: "gone@example.test" });
    db.prepare("INSERT INTO notes (user_id, raw_text, created_at) VALUES (?, 'her note', datetime('now'))").run(id);
    const backup = db.serialize(); // the nightly copy, taken before she deletes her account
    await deleteAccount(db, id, { uploadDir: dir });
    db.close();
    // The journal names nobody: a hash of a random id and a time, nothing else (its first line: from when it holds everything).
    const text = readFileSync(journal, "utf8");
    expect(text).toMatch(new RegExp(`^since \\S+Z\\ndeleted ${hashId(id)} \\S+\\n$`));
    expect(text).not.toMatch(/gone@example|Gone|her note/);

    // The owner restores the backup: her account is back...
    const restored = new (await import("better-sqlite3")).default(backup);
    restored.pragma("foreign_keys = ON");
    expect(restored.prepare("SELECT COUNT(*) FROM users WHERE id = ?").pluck().get(id)).toBe(1);
    // ...until the server starts (index.ts runs this before it answers anyone).
    const r = await replayJournal(restored, journal, (u) => deleteAccount(restored, u, { uploadDir: dir, journal: false }));
    expect(r).toEqual({ accounts: 1, aiOff: 0, noticeAcks: 0, noticeMails: 0, feedsOff: 0, held: null });
    expect(restored.prepare("SELECT COUNT(*) FROM users WHERE id = ?").pluck().get(id)).toBe(0);
    expect(restored.prepare("SELECT COUNT(*) FROM notes WHERE user_id = ?").pluck().get(id)).toBe(0);
    expect(readFileSync(journal, "utf8")).toBe(text); // the replay itself adds no line
  });

  it("an AI withdrawal made after the backup is applied again; a yes given again after it stands", async () => {
    const dir = folder();
    const journal = journalFile(join(dir, "studyos.db"));
    setJournalPath(journal);
    const db = openDb(":memory:");
    await replayJournal(db, journal, async () => undefined); // the server starts
    const a = findOrCreateUser(db, { email: "a@example.test" });
    const b = findOrCreateUser(db, { email: "b@example.test" });
    const app = express();
    app.use(express.json(), (req, _res, next) => { (req as { user?: unknown }).user = { id: req.get("x-user") }; next(); });
    app.use(createAiConsentRouter(db, () => true));
    const server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    const put = (u: string, allow: boolean) => fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/ai/consent`, {
      method: "PUT", headers: { "content-type": "application/json", "x-user": u }, body: JSON.stringify({ allow, version: AI_CONSENT_VERSION, ...(allow && { age: "20_or_older" }) }),
    });
    try {
      for (const u of [a, b]) expect((await put(u, true)).status).toBe(200);
      const backup = db.serialize(); // both say yes in this copy
      for (const u of [a, b]) expect((await put(u, false)).status).toBe(200); // both withdraw: journaled
      expect(readFileSync(journal, "utf8").trim().split("\n").filter((l) => !l.startsWith("since "))).toHaveLength(2);
      const restored = new (await import("better-sqlite3")).default(backup);
      // B said yes again in the restored copy AFTER her withdrawal (a later yes stands).
      setAiConsent(restored, b, true, AI_CONSENT_VERSION, new Date(Date.now() + 60_000));
      const r = await replayJournal(restored, journal, async () => undefined);
      expect(r).toEqual({ accounts: 0, aiOff: 1, noticeAcks: 0, noticeMails: 0, feedsOff: 0, held: null });
      expect(aiConsent(restored, a).state).toBe("off");
      expect(aiConsent(restored, b).state).toBe("on");
    } finally {
      server.close();
    }
  });

  it("a Reset after a yes to AI: a backup from before it comes back with AI off; a yes given after the Reset stands; a Reset without a yes writes no line", async () => {
    const dir = folder();
    const journal = journalFile(join(dir, "studyos.db"));
    setJournalPath(journal);
    const db = openDb(":memory:");
    await replayJournal(db, journal, async () => undefined); // the server starts
    const a = findOrCreateUser(db, { email: "reset-a@example.test" });
    const b = findOrCreateUser(db, { email: "reset-b@example.test" });
    const never = findOrCreateUser(db, { email: "reset-never@example.test" });
    const t0 = Date.now();
    for (const u of [a, b]) setAiConsent(db, u, true, AI_CONSENT_VERSION, new Date(t0 - 60_000), "20_or_older");
    const backup = db.serialize(); // both say yes in this copy
    const lines = () => readFileSync(journal, "utf8").trim().split("\n").filter((l) => !l.startsWith("since "));
    for (const u of [a, b, never]) resetAccount(db, u, new Date(t0));
    expect(lines()).toEqual([`ai-off ${hashId(a)} ${new Date(t0).toISOString()}`, `ai-off ${hashId(b)} ${new Date(t0).toISOString()}`]); // none for the one who never said yes
    for (const u of [a, b]) expect(aiConsent(db, u).state).toBe("ask"); // she is asked again, as a new account
    const restored = new (await import("better-sqlite3")).default(backup);
    // B said yes again AFTER her Reset (in the copy here, as if the live database had it): it stands.
    setAiConsent(restored, b, true, AI_CONSENT_VERSION, new Date(t0 + 60_000), "20_or_older");
    const r = await replayJournal(restored, journal, async () => undefined);
    expect(r).toMatchObject({ accounts: 0, aiOff: 1 });
    expect(aiConsent(restored, a).state).toBe("off");
    expect(aiConsent(restored, b).state).toBe("on");
    expect(aiConsent(restored, never).state).toBe("ask");
  });

  it("a no in the app to a yes stored while the clock was ahead is still undone in an older copy (owner 2026-12-03: \"Fix it first\")", async () => {
    const dir = folder();
    const journal = journalFile(join(dir, "studyos.db"));
    setJournalPath(journal);
    const db = openDb(":memory:");
    await replayJournal(db, journal, async () => undefined); // the server starts
    const ahead = findOrCreateUser(db, { email: "no-ahead@example.test" });
    const never = findOrCreateUser(db, { email: "no-never@example.test" });
    const t0 = Date.now();
    const yesAt = new Date(t0 + 3_600_000); // the clock was an hour ahead when she said yes
    setAiConsent(db, ahead, true, AI_CONSENT_VERSION, yesAt, "20_or_older");
    const backup = db.serialize(); // her yes is in this copy
    const app = express();
    app.use(express.json(), (req, _res, next) => { (req as { user?: unknown }).user = { id: req.get("x-user") }; next(); });
    app.use(createAiConsentRouter(db, () => true));
    const server = app.listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    const no = (u: string) => fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/ai/consent`, {
      method: "PUT", headers: { "content-type": "application/json", "x-user": u }, body: JSON.stringify({ allow: false, version: AI_CONSENT_VERSION }),
    });
    try {
      expect((await no(ahead)).status).toBe(200);
      expect((await no(never)).status).toBe(200); // a no without a yes before it: a plain line, as before
    } finally {
      server.close();
    }
    const lines = readFileSync(journal, "utf8").trim().split("\n").filter((l) => l && !l.startsWith("since "));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(new RegExp(`^ai-off ${hashId(ahead)} \\S+ ${new Date(yesAt.getTime() + 1).toISOString()}$`));
    expect(lines[1]).toMatch(new RegExp(`^ai-off ${hashId(never)} \\S+$`));
    const restored = new Database(backup);
    expect(await replayJournal(restored, journal, async () => undefined)).toMatchObject({ aiOff: 1 });
    expect(aiConsent(restored, ahead).state).toBe("off");
  });

  it("a Reset that fails writes no AI line; a yes stored while the clock was ahead is still undone in an older copy", async () => {
    const dir = folder();
    const journal = journalFile(join(dir, "studyos.db"));
    setJournalPath(journal);
    const db = openDb(":memory:");
    await replayJournal(db, journal, async () => undefined); // the server starts
    const failed = findOrCreateUser(db, { email: "reset-failed@example.test" });
    const ahead = findOrCreateUser(db, { email: "reset-ahead@example.test" });
    const t0 = Date.now();
    setAiConsent(db, failed, true, AI_CONSENT_VERSION, new Date(t0 - 60_000), "20_or_older");
    setAiConsent(db, ahead, true, AI_CONSENT_VERSION, new Date(t0 + 3_600_000), "20_or_older"); // the clock was an hour ahead
    const lines = () => readFileSync(journal, "utf8").trim().split("\n").filter((l) => l && !l.startsWith("since "));
    // The Reset fails at its last step and rolls back: nothing is journalled, and her yes stands at every start.
    db.exec("CREATE TEMP TRIGGER boom BEFORE UPDATE OF data_epoch ON users BEGIN SELECT RAISE(ABORT, 'boom'); END");
    expect(() => resetAccount(db, failed, new Date(t0))).toThrow(/boom/);
    db.exec("DROP TRIGGER boom");
    expect(lines()).toEqual([]);
    expect(await replayJournal(db, journal, async () => undefined)).toMatchObject({ aiOff: 0 });
    expect(aiConsent(db, failed).state).toBe("on");
    // Her yes is dated an hour after the Reset: the line carries a time just after that yes.
    const backup = db.serialize();
    resetAccount(db, ahead, new Date(t0));
    expect(lines()).toEqual([`ai-off ${hashId(ahead)} ${new Date(t0).toISOString()} ${new Date(t0 + 3_600_001).toISOString()}`]);
    expect(journalAhead(journal, new Date(t0))).toBe(0); // dated now: not a line written while the clock was ahead
    const restored = new Database(backup);
    expect(await replayJournal(restored, journal, async () => undefined)).toMatchObject({ aiOff: 1 });
    expect(aiConsent(restored, ahead).state).toBe("off");
    expect(aiConsent(restored, failed).state).toBe("on");
  });

  it("a calendar link turned off or replaced after the backup is turned off again when it comes back; one made since must be made again", async () => {
    const dir = folder();
    const journal = journalFile(join(dir, "studyos.db"));
    setJournalPath(journal);
    const db = openDb(":memory:");
    await replayJournal(db, journal, async () => undefined); // the server starts
    const off = findOrCreateUser(db, { email: "off@example.test" });
    const renewed = findOrCreateUser(db, { email: "renewed@example.test" });
    const kept = findOrCreateUser(db, { email: "kept@example.test" });
    const mount = async (on: DB) => {
      const app = express();
      app.get("/cal/:token.ics", serveFeed(on));
      app.use(express.json(), (req, _res, next) => { (req as { user?: unknown }).user = { id: req.get("x-user") }; next(); });
      app.use("/api", createCalendarFeedRouter(on));
      const server = app.listen(0, "127.0.0.1");
      await new Promise((r) => server.once("listening", r));
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      const call = async (method: string, path: string, u: string) =>
        (await (await fetch(base + path, { method, headers: { "x-user": u } })).json()) as { url: string | null };
      const feed = async (url: string) => { const r = await fetch(base + new URL(url).pathname); return { status: r.status, body: await r.text() }; };
      return { server, call, feed };
    };
    const live = await mount(db);
    try {
      const first = { off: (await live.call("POST", "/api/calendar-feed", off)).url!, renewed: (await live.call("POST", "/api/calendar-feed", renewed)).url!, kept: (await live.call("POST", "/api/calendar-feed", kept)).url! };
      const backup = db.serialize(); // all three links work in this copy
      await live.call("DELETE", "/api/calendar-feed", off); // "Turn off"
      const second = (await live.call("POST", "/api/calendar-feed/reset", renewed)).url!; // "Make a new link"
      // Journalled as the SHA-256 of the old address only: no address, and no account.
      const lines = readFileSync(journal, "utf8").trim().split("\n").filter((l) => !l.startsWith("since "));
      const tokenOf = (url: string) => new URL(url).pathname.replace(/^\/cal\/|\.ics$/g, "");
      expect(lines.map((l) => l.split(" ").slice(0, 2).join(" "))).toEqual([first.off, first.renewed].map((u) => `feed-off ${hashId(tokenOf(u))}`));
      for (const t of [first.off, first.renewed, second].map(tokenOf)) expect(readFileSync(journal, "utf8")).not.toContain(t);
      expect(readFileSync(journal, "utf8")).not.toContain(hashId(off));

      const restored = new Database(backup);
      restored.pragma("foreign_keys = ON");
      const r = await replayJournal(restored, journal, async () => undefined);
      expect(r).toEqual({ accounts: 0, aiOff: 0, noticeAcks: 0, noticeMails: 0, feedsOff: 2, held: null });
      const back = await mount(restored);
      try {
        // The two old addresses answer an empty calendar again (subscribed apps clear their copy)...
        for (const u of [first.off, first.renewed]) {
          const f = await back.feed(u);
          expect(f.status).toBe(200);
          expect(f.body).not.toContain("BEGIN:VEVENT");
          expect(f.body).toContain("BEGIN:VCALENDAR");
        }
        expect((await back.call("GET", "/api/calendar-feed", off)).url).toBeNull();
        // ...the link made after the copy is not in it: she makes a new one in Settings...
        expect((await back.call("GET", "/api/calendar-feed", renewed)).url).toBeNull();
        expect((await back.feed(second)).status).toBe(404);
        // ...and a link nobody touched still works.
        expect((await back.call("GET", "/api/calendar-feed", kept)).url).toBe(first.kept);
        // A second start changes nothing more.
        expect((await replayJournal(restored, journal, async () => undefined)).feedsOff).toBe(0);
      } finally {
        back.server.close();
      }
    } finally {
      live.server.close();
    }
  });

  it("an account deleted with a calendar link: at the restore her old address keeps the time it was turned off, and the replay adds no line", async () => {
    const dir = folder();
    const journal = journalFile(join(dir, "studyos.db"));
    setJournalPath(journal);
    const db = openDb(":memory:");
    await replayJournal(db, journal, async () => undefined);
    const id = findOrCreateUser(db, { email: "gone-with-link@example.test" });
    const token = "t".repeat(32);
    db.prepare("INSERT INTO calendar_feeds (user_id, token) VALUES (?, ?)").run(id, token);
    const backup = db.serialize(); // her link works in this copy
    const tenDaysAgo = new Date(Date.now() - 10 * DAY);
    // She deleted her account ten days ago: her address was turned off then, and journalled.
    const realNow = Date.now;
    Date.now = () => tenDaysAgo.getTime();
    try { await deleteAccount(db, id, { uploadDir: dir }); } finally { Date.now = realNow; }
    // (The journal's times are what matters: rewrite them to ten days ago, as if written then.)
    const text = readFileSync(journal, "utf8").replace(/ \d{4}-\d{2}-\d{2}T[\d:.]+Z/g, ` ${tenDaysAgo.toISOString()}`).replace(/^since \S+/, `since ${new Date(Date.now() - 11 * DAY).toISOString()}`);
    writeFileSync(journal, text);
    expect(text.split("\n").filter((l) => /^(feed-off|deleted) /.test(l)).map((l) => l.split(" ")[0])).toEqual(["feed-off", "deleted"]);

    const restored = new Database(backup);
    restored.pragma("foreign_keys = ON");
    const r = await replayJournal(restored, journal, (u) => deleteAccount(restored, u, { uploadDir: dir, journal: false }));
    expect(r).toMatchObject({ accounts: 1, feedsOff: 1 });
    const revokedAt = restored.prepare("SELECT revoked_at FROM calendar_feeds_revoked WHERE token_hash = ?").pluck().get(hashId(token)) as string;
    expect(revokedAt).toBe(tenDaysAgo.toISOString().slice(0, 19).replace("T", " "));
    expect(readFileSync(journal, "utf8")).toBe(text); // no new line, so nothing is kept longer than promised

    // A deletion journalled before calendar links were (no feed-off line): deleting her again turns
    // her address off, and still writes nothing.
    const older = new Database(backup);
    older.pragma("foreign_keys = ON");
    const onlyDeleted = text.split("\n").filter((l) => !l.startsWith("feed-off ")).join("\n");
    writeFileSync(journal, onlyDeleted);
    expect(await replayJournal(older, journal, (u) => deleteAccount(older, u, { uploadDir: dir, journal: false }))).toMatchObject({ accounts: 1, feedsOff: 0 });
    expect(older.prepare("SELECT COUNT(*) FROM calendar_feeds_revoked WHERE token_hash = ?").pluck().get(hashId(token))).toBe(1);
    expect(readFileSync(journal, "utf8")).toBe(onlyDeleted);
  });

  it("keeps a line only as long as a backup can be (older lines are dropped from the file)", () => {
    const dir = folder();
    const file = join(dir, "deletions.journal");
    const now = new Date("2027-01-20T00:00:00Z");
    const old = new Date(now.getTime() - (JOURNAL_DAYS + 1) * 86_400_000).toISOString();
    const recent = new Date(now.getTime() - 2 * 86_400_000).toISOString();
    const h = "c".repeat(64);
    const good = [
      `ai-off ${"b".repeat(64)} ${recent}`,
      `notice-ack ${h} ${recent} 2026-12-07 ${"d".repeat(64)} th`,
      `notice-mail ${h} ${recent} sent ${recent} ${recent}`,
      `notice-mail ${h} ${recent} unknown - -`,
      `ai-off ${"e".repeat(64)} ${recent} ${old}`, // dated now since, with the time it was written
    ];
    const bad = [
      "not a line",
      `deleted ${"a".repeat(64)} ${recent} extra`,
      `notice-ack ${h} ${recent} 2026-12-07 nothex th`,
      `notice-ack ${h} ${recent} 7-12-2026 ${"d".repeat(64)} th`,
      `notice-ack ${h} ${recent} 2026-12-07 ${"d".repeat(64)} fr`,
      `notice-mail ${h} ${recent} sent - -`, // delivered needs both dates
      `notice-mail ${h} ${recent} unknown ${recent} ${recent}`, // and only delivered has them
      `notice-mail ${h} ${recent} bogus - -`,
      `notice-mail ${h} ${recent} sent ${recent} someday`,
      `notice-mail ${h} ${recent} waiting -`,
      `ai-off ${"e".repeat(64)} ${recent} someday`,
      `ai-off ${"e".repeat(64)} ${recent} ${recent} ${recent}`,
    ];
    writeFileSync(file, [`deleted ${"a".repeat(64)} ${old}`, good[0], ...bad, ...good.slice(1)].join("\n") + "\n");
    expect(readJournal(file, now).map((e) => [e.kind, e.hash, e.at, ...e.rest].join(" "))).toEqual(good);
    // A line was dropped: the first line now says from when the file holds everything.
    const window = new Date(now.getTime() - JOURNAL_DAYS * DAY).toISOString();
    expect(readFileSync(file, "utf8")).toBe(`since ${window}\n${good.map((l) => `${l}\n`).join("")}`);
    // Read again: kept as it is (the first line is not a line to drop).
    expect(readJournal(file, now)).toHaveLength(good.length);
    expect(readFileSync(file, "utf8")).toBe(`since ${window}\n${good.map((l) => `${l}\n`).join("")}`);
  });

  it("is set up and replayed by the server before it listens", () => {
    const index = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
    expect(index).toMatch(/setJournalPath\(journal\);\s*\n\s*const replayed = await replayJournal\(db, journal/);
    expect(index.indexOf("await replayJournal(")).toBeLessThan(index.indexOf("site.listen("));
    // Before anything copies the database: the one-time rebuild keeps a copy in backups/.
    expect(index.indexOf("await replayJournal(")).toBeLessThan(index.indexOf("vacuumOnce(db, env.dbPath);"));
    expect(index).toMatch(/if \(replayed\.held\) \{\s*console\.warn\(`\[StudyOS\] WARNING: \$\{replayed\.held\}\. The privacy-notice emails and deletions are HELD/);
    expect(readFileSync(new URL("../src/aiConsent.ts", import.meta.url), "utf8")).toMatch(/if \(!body\.data\.allow\) recordAiWithdrawal\(req\.user!\.id, now, endedYes\?\.granted_at\);/);
  });

  it("is written by every tool that deletes or records outside the server (the owner's email-request deletion)", () => {
    const src = new URL("../src/", import.meta.url);
    const files = readdirSync(src).filter((f) => f.endsWith(".ts"));
    // A tool run on its own (a main block) that deletes accounts, records a reading or runs the jobs
    // must journal like the server, or a restored backup brings the change back.
    const writes = /\b(runDeleteAccount|deleteAccount|ackNotice|runNoticeFollowUp|runRetention|runHourly|recordAiWithdrawal|resumeFollowUp|resume|keepEmailed|keepAddress|holdFollowUp|hold)\(/;
    const tools = files.filter((f) => {
      const text = readFileSync(new URL(f, src), "utf8");
      return /process\.argv\[1\]/.test(text) && writes.test(text.slice(text.indexOf("process.argv[1]")));
    });
    expect(tools).toEqual(["deleteAccountCli.ts", "noticeFollowUpCli.ts"]);
    for (const f of tools) {
      const main = readFileSync(new URL(f, src), "utf8");
      const block = main.slice(main.indexOf("process.argv[1]"));
      expect(block).toMatch(/setJournalPath\(journalFile\(env\.dbPath\)\);/);
      expect(block.indexOf("setJournalPath(")).toBeLessThan(block.search(writes));
      // Before every command's branch, not only the first that writes (`kept` journals too).
      const branch = block.indexOf("if (command");
      if (branch >= 0) expect(block.indexOf("setJournalPath(")).toBeLessThan(branch);
    }
  });

  it("a copy from before the one-time rebuild: the rebuild's own copy, made at that start, already has the journal done again", async () => {
    const dir = folder();
    const path = join(dir, "studyos.db");
    const journal = journalFile(path);
    setJournalPath(journal);
    const db = openDb(path); // never rebuilt: no mark, as every copy made before the rebuild
    await replayJournal(db, journal, async () => undefined); // the server starts
    const id = findOrCreateUser(db, { email: "rebuilt@example.test" });
    db.prepare("INSERT INTO notes (user_id, raw_text, created_at) VALUES (?, 'MARK-REBUILT', datetime('now'))").run(id);
    db.pragma("wal_checkpoint(TRUNCATE)");
    copyFileSync(path, join(dir, "copy.db")); // the owner's copy
    await deleteAccount(db, id, { uploadDir: dir });
    db.close();
    // He puts the copy back and starts the server: index.ts does the journal, then the rebuild.
    for (const f of ["studyos.db-wal", "studyos.db-shm"]) rmSync(join(dir, f), { force: true });
    copyFileSync(join(dir, "copy.db"), path);
    rmSync(join(dir, "copy.db"));
    const back = openDb(path);
    expect((await replayJournal(back, journal, (u) => deleteAccount(back, u, { uploadDir: dir, journal: false }))).accounts).toBe(1);
    expect(vacuumOnce(back, path, { log: () => undefined })).toBe("done");
    back.close();
    const copies = readdirSync(join(dir, "backups")).filter((f) => f.startsWith("before-vacuum-"));
    expect(copies).toHaveLength(1);
    const copy = new Database(join(dir, "backups", copies[0]!), { readonly: true });
    expect(copy.prepare("SELECT COUNT(*) FROM users WHERE id = ?").pluck().get(id)).toBe(0);
    copy.close();
    expect(readFileSync(join(dir, "backups", copies[0]!)).includes("MARK-REBUILT")).toBe(false);
  });
});

describe("what a restore can put right (the time the database was last live, the journal's first line)", () => {
  const H = new Date("2027-02-01T03:00:00Z");
  const days = (n: number) => new Date(H.getTime() + n * DAY);
  const line = (kind: string, id: string, at: Date) => `${kind} ${hashId(id)} ${at.toISOString()}\n`;
  /** A database with one account, last live at `live` (or never noted). */
  const copyLiveAt = (live: Date | null) => {
    const db = openDb(":memory:");
    const id = findOrCreateUser(db, { email: `copy-${live?.getTime() ?? "old"}@example.test` });
    if (live) markDatabaseTime(db, live);
    return { db, id };
  };
  const replay = (db: ReturnType<typeof openDb>, file: string, now: Date) =>
    replayJournal(db, file, (u) => deleteAccount(db, u, { uploadDir: folder(), journal: false }), now);

  it("lines written while the clock was ahead: a start does them again as they are (it cannot check the clock); only a checked trim dates them now", async () => {
    // The clock was 3 days ahead from day 9 to day 10, when it was set right. She deleted her account
    // (really on day 9.5) and AI was turned off for another (day 9.6); the journal was trimmed then too.
    const file = join(folder(), "deletions.journal");
    const { db, id } = copyLiveAt(days(9));
    const other = findOrCreateUser(db, { email: "ahead-other@example.test" });
    const text = `since ${days(12).toISOString()}\n${line("deleted", id, days(12.5))}${line("ai-off", other, days(12.6))}`;
    writeFileSync(file, text);
    expect(journalAhead(file, days(10))).toBe(3);
    expect(journalAhead(file, days(13))).toBe(0);
    // Not checked (readJournal, and the trim without clockChecked): nothing moves.
    expect(readJournal(file, days(10))).toHaveLength(2);
    expect(trimJournal(file, days(10))).toEqual({ lines: 2, redated: 0 });
    expect(readFileSync(file, "utf8")).toBe(text);
    // The copy of day 9 put back on day 10: the start does the deletion again, holds for the clock
    // (its first line is after now), and dates nothing now.
    const r = await replay(db, file, days(10));
    expect(r.accounts).toBe(1);
    expect(r.held).toMatch(/after this server's time now: this server's clock is wrong/);
    expect(readFileSync(file, "utf8")).toBe(text);
    // The hourly job, with the clock checked: every one of them is dated now, kept 15 days from now.
    expect(trimJournal(file, days(10), { clockChecked: true })).toEqual({ lines: 2, redated: 3 });
    // The AI withdrawal keeps the time it was written beside the new one.
    expect(readFileSync(file, "utf8")).toBe(`since ${days(10).toISOString()}\n${line("deleted", id, days(10))}ai-off ${hashId(other)} ${days(10).toISOString()} ${days(12.6).toISOString()}\n`);
    expect(journalAhead(file, days(10))).toBe(0);
    expect(trimJournal(file, days(10 + JOURNAL_DAYS) , { clockChecked: true }).lines).toBe(2);
    expect(trimJournal(file, days(10 + JOURNAL_DAYS + 0.01), { clockChecked: true }).lines).toBe(0);
  });

  it("an AI withdrawal written while the clock was ahead, dated now since, still undoes the yes she gave just before it", async () => {
    // The clock ran 3 days ahead on day 9: she said yes (stored as day 12.5), the copy was made
    // (live at day 12.55 by that clock), then she said no (journalled as day 12.6). The clock was set
    // right on day 10, and the hourly job dated the line day 10.
    const file = join(folder(), "deletions.journal");
    const { db } = copyLiveAt(days(12.55));
    const her = findOrCreateUser(db, { email: "fast-yes@example.test" });
    setAiConsent(db, her, true, AI_CONSENT_VERSION, days(12.5));
    const again = findOrCreateUser(db, { email: "fast-yes-again@example.test" });
    setAiConsent(db, again, true, AI_CONSENT_VERSION, days(12.65)); // a yes given after her no (same wrong clock)
    writeFileSync(file, `since ${days(8).toISOString()}\n${line("ai-off", her, days(12.6))}${line("ai-off", again, days(12.6))}`);
    expect(trimJournal(file, days(10), { clockChecked: true })).toEqual({ lines: 2, redated: 2 });
    const kept = (u: string) => `ai-off ${hashId(u)} ${days(10).toISOString()} ${days(12.6).toISOString()}\n`;
    expect(readFileSync(file, "utf8")).toBe(`since ${days(8).toISOString()}\n${kept(her)}${kept(again)}`);
    // Put back on day 10.5: compared with the time the line was written, her yes is older: AI off.
    const r = await replay(db, file, days(10.5));
    expect(r).toMatchObject({ aiOff: 1, held: null });
    expect(aiConsent(db, her).state).toBe("off");
    expect(aiConsent(db, her).withdrawn_at).toBe(days(12.6).toISOString());
    // The yes given after the no stands.
    expect(aiConsent(db, again).state).toBe("on");
    // Kept 15 days from the day it was dated now, not from the time it was written.
    expect(trimJournal(file, days(10 + JOURNAL_DAYS)).lines).toBe(2);
    expect(trimJournal(file, days(10 + JOURNAL_DAYS + 0.01)).lines).toBe(0);
    // Dated now a second time (the clock ran ahead again), it keeps the time it was first written.
    writeFileSync(file, `ai-off ${hashId(her)} ${days(12).toISOString()} ${days(12.6).toISOString()}\n`);
    expect(trimJournal(file, days(10), { clockChecked: true })).toEqual({ lines: 1, redated: 1 });
    expect(readFileSync(file, "utf8")).toBe(kept(her));
  });

  it("after the server was stopped, a line older than 15 days by the clock is still done again for a copy that needs it", async () => {
    // Copy made at H; she deleted her account a day later; the server ran until day 13.9, was then
    // stopped (backups are not pruned while it is), and the copy is put back on day 16.2.
    const file = join(folder(), "deletions.journal");
    const { db, id } = copyLiveAt(H);
    writeFileSync(file, `since ${days(-2).toISOString()}\n${line("deleted", id, days(1))}`);
    const r = await replay(db, file, days(16.2));
    expect(r).toMatchObject({ accounts: 1, held: null });
    expect(db.prepare("SELECT COUNT(*) FROM users WHERE id = ?").pluck().get(id)).toBe(0);
    expect(setting(db, DB_TIME_KEY)).toBe(days(16.2).toISOString());
    // The next hourly run, with the database live again, drops it (15 days by the clock).
    expect(readJournal(file, days(16.3))).toHaveLength(0);
  });

  it("a copy older than the journal reaches is said, and holds the privacy-notice job; what it can, it still does", async () => {
    const file = join(folder(), "deletions.journal");
    const { db, id } = copyLiveAt(H);
    // The server ran on: by day 20 the hourly runs had dropped every line before day 5.
    writeFileSync(file, `since ${days(5).toISOString()}\n${line("deleted", id, days(6))}`);
    const r = await replay(db, file, days(20));
    expect(r.accounts).toBe(1);
    expect(r.held).toMatch(/^this copy of the database was last live at 2027-02-01 03:00 UTC, before the journal beside it begins \(2027-02-06 03:00 UTC\), so what was done in between may be undone$/);
    expect(setting(db, RESTORE_HOLD_KEY)).toMatch(/before the journal beside it begins .* \(found at the start at 2027-02-21 03:00 UTC\)$/);
  });

  it("a journal that is missing, or a copy from before this version, holds it too; the first start of this version and a normal restart do not", async () => {
    // The journal is gone (a copy put back on another disk): held, and the journal is begun again.
    const missing = join(folder(), "deletions.journal");
    const a = copyLiveAt(H);
    expect((await replay(a.db, missing, days(3))).held).toMatch(/^the journal beside the database \(deletions\.journal\) is missing/);
    expect(readFileSync(missing, "utf8")).toBe(`since ${days(3).toISOString()}\n`);
    // A copy from before the database noted its time, with a journal this version began: held.
    const begun = join(folder(), "deletions.journal");
    writeFileSync(begun, `since ${days(-1).toISOString()}\n`);
    const b = copyLiveAt(null);
    expect((await replay(b.db, begun, days(3))).held).toMatch(/^this copy of the database is from before the journal beside it was begun/);
    // The first start of this version: no time noted, no journal (or one from before, without its
    // first line): nothing to put right, the journal is begun (a file from before is kept as it is,
    // from 15 days back), and the database notes its time.
    const fresh = join(folder(), "deletions.journal");
    const c = copyLiveAt(null);
    expect((await replay(c.db, fresh, days(3))).held).toBeNull();
    expect(readFileSync(fresh, "utf8")).toBe(`since ${days(3).toISOString()}\n`);
    expect(setting(c.db, DB_TIME_KEY)).toBe(days(3).toISOString());
    expect(setting(c.db, RESTORE_HOLD_KEY)).toBeUndefined();
    const older = join(folder(), "deletions.journal");
    const d = copyLiveAt(null);
    writeFileSync(older, line("ai-off", "someone", days(1)));
    expect((await replay(d.db, older, days(3))).held).toBeNull();
    expect(readFileSync(older, "utf8")).toBe(`since ${days(3 - JOURNAL_DAYS).toISOString()}\n${line("ai-off", "someone", days(1))}`);
    // A normal restart: live an hour ago, the journal begun long before.
    const e = copyLiveAt(days(2.96));
    expect((await replay(e.db, older, days(3))).held).toBeNull();
    // The same copy restarted the day the journal was begun again (it was deleted while running): fine
    // as long as the database was live after the journal began.
    const again = join(folder(), "deletions.journal");
    writeFileSync(again, `since ${days(2.5).toISOString()}\n`);
    expect((await replay(copyLiveAt(days(2.9)).db, again, days(3))).held).toBeNull();
    expect((await replay(copyLiveAt(days(2.4)).db, again, days(3))).held).toMatch(/before the journal beside it begins/);
  });

  it("a journal deleted while the server runs is begun again at the next line, saying from when", async () => {
    const dir = folder();
    const file = join(dir, "deletions.journal");
    setJournalPath(file);
    const db = openDb(":memory:");
    const id = findOrCreateUser(db, { email: "again@example.test" });
    expect(existsSync(file)).toBe(false);
    await deleteAccount(db, id, { uploadDir: dir });
    expect(readFileSync(file, "utf8")).toMatch(new RegExp(`^since \\S+Z\\ndeleted ${hashId(id)} \\S+Z\\n$`));
  });
});

describe("a deleted account left in the server's settings lists", () => {
  it("is flagged (names of lists and hashes only) and warned about until removed; then the flag clears", async () => {
    const db = openDb(":memory:");
    const id = findOrCreateUser(db, { email: "Listed@Example.test" });
    const env = { ALLOWED_EMAILS: "other@example.test, listed@example.test", SHARED_LECTURE_USERS: `x,${id}`, ADMIN_EMAILS: "" } as NodeJS.ProcessEnv;
    expect(flagListsNaming(db, { id, email: "Listed@Example.test" }, env).sort()).toEqual(["ALLOWED_EMAILS", "SHARED_LECTURE_USERS"]);
    const stored = db.prepare("SELECT value FROM settings WHERE key = 'maintenance:env-lists-name-deleted'").pluck().get() as string;
    expect(stored).not.toMatch(/listed@example|Listed/); // hashes, never the address
    expect(stored).not.toContain(id);
    expect(listsNamingDeleted(db, env)).toEqual([{ list: "ALLOWED_EMAILS", entry: "listed@example.test" }, { list: "SHARED_LECTURE_USERS", entry: id }]);
    // The owner removes the address but not yet the id:
    const fixed = { ...env, ALLOWED_EMAILS: "other@example.test" };
    expect(listsNamingDeleted(db, fixed)).toEqual([{ list: "SHARED_LECTURE_USERS", entry: id }]);
    // ...then the id too: nothing left, and the flag is gone.
    expect(listsNamingDeleted(db, { ...fixed, SHARED_LECTURE_USERS: "x" })).toEqual([]);
    expect(db.prepare("SELECT COUNT(*) FROM settings WHERE key = 'maintenance:env-lists-name-deleted'").pluck().get()).toBe(0);
  });

  it("is stored only as a hash KEYED with SESSION_SECRET (not in the database), so a copy of the database cannot be checked against guessed addresses", () => {
    const db = openDb(":memory:");
    const id = findOrCreateUser(db, { email: "guess.me@example.test" });
    const env = { ALLOWED_EMAILS: "guess.me@example.test" } as NodeJS.ProcessEnv;
    flagListsNaming(db, { id, email: "guess.me@example.test" }, env, "secret-one");
    const stored = db.prepare("SELECT value FROM settings WHERE key = 'maintenance:env-lists-name-deleted'").pluck().get() as string;
    // Not the plain SHA-256 anyone could compute from a guessed address.
    expect(stored).not.toContain(createHash("sha256").update("guess.me@example.test").digest("hex"));
    expect(stored).toContain(entryHash("guess.me@example.test", "secret-one"));
    expect(entryHash("guess.me@example.test", "secret-one")).not.toBe(entryHash("guess.me@example.test", "secret-two"));
    expect(listsNamingDeleted(db, env, "secret-one")).toEqual([{ list: "ALLOWED_EMAILS", entry: "guess.me@example.test" }]);
    // SESSION_SECRET changed: the flag cannot be checked; it is dropped and the warning says so once.
    expect(envListWarning(db, env, "secret-two")).toMatch(/1 reminder\(s\) .* another SESSION_SECRET .* by hand/);
    expect(envListWarning(db, env, "secret-two")).toBeNull();
  });

  it("is checked on every way an account is deleted (deleteAccount), and warned about at start", async () => {
    const db = openDb(":memory:");
    const id = findOrCreateUser(db, { email: "invited@example.test" });
    const before = process.env.ALLOWED_EMAILS;
    process.env.ALLOWED_EMAILS = "invited@example.test";
    try {
      await deleteAccount(db, id, { uploadDir: folder(), journal: false });
      expect(envListWarning(db)).toMatch(/1 entry in ALLOWED_EMAILS \(termtrail\.env\) name a DELETED account/);
    } finally {
      if (before === undefined) delete process.env.ALLOWED_EMAILS; else process.env.ALLOWED_EMAILS = before;
    }
    expect(envListWarning(db)).toBeNull(); // removed from the list (here: the variable): no warning
    expect(readFileSync(new URL("../src/index.ts", import.meta.url), "utf8")).toMatch(/const lists = envListWarning\(db\);/);
  });
});
