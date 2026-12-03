/**
 * A restored older copy of the database never brings back what was deleted or withdrawn since
 * (server/src/deletionJournal.ts), and a deleted account's email or id left in the server's settings
 * lists is flagged until removed (accountDelete.ts). Privacy review, 2026-12-02.
 */
import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import type { AddressInfo } from "node:net";
import { openDb } from "../src/db.js";
import { findOrCreateUser } from "../src/auth.js";
import { deleteAccount, entryHash, envListWarning, flagListsNaming, listsNamingDeleted } from "../src/accountDelete.js";
import { JOURNAL_DAYS, hashId, journalFile, readJournal, replayJournal, setJournalPath } from "../src/deletionJournal.js";
import { AI_CONSENT_VERSION, aiConsent, createAiConsentRouter, setAiConsent } from "../src/aiConsent.js";

const dirs: string[] = [];
const folder = () => { const d = mkdtempSync(join(tmpdir(), "journal-")); dirs.push(d); return d; };
afterEach(() => { setJournalPath(null); for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

describe("the deletions journal", () => {
  it("an account deleted after a backup was taken is deleted again when that backup comes back", async () => {
    const dir = folder();
    const journal = journalFile(join(dir, "studyos.db"));
    setJournalPath(journal);
    const db = openDb(":memory:"); // the journal lives beside the real file; the database itself can be anywhere here
    const id = findOrCreateUser(db, { email: "gone@example.test" });
    db.prepare("INSERT INTO notes (user_id, raw_text, created_at) VALUES (?, 'her note', datetime('now'))").run(id);
    const backup = db.serialize(); // the nightly copy, taken before she deletes her account
    await deleteAccount(db, id, { uploadDir: dir });
    db.close();
    // The journal names nobody: a hash of a random id and a time, nothing else.
    const text = readFileSync(journal, "utf8");
    expect(text).toMatch(new RegExp(`^deleted ${hashId(id)} \\S+\\n$`));
    expect(text).not.toMatch(/gone@example|Gone|her note/);

    // The owner restores the backup: her account is back...
    const restored = new (await import("better-sqlite3")).default(backup);
    restored.pragma("foreign_keys = ON");
    expect(restored.prepare("SELECT COUNT(*) FROM users WHERE id = ?").pluck().get(id)).toBe(1);
    // ...until the server starts (index.ts runs this before it answers anyone).
    const r = await replayJournal(restored, journal, (u) => deleteAccount(restored, u, { uploadDir: dir, journal: false }));
    expect(r).toEqual({ accounts: 1, aiOff: 0 });
    expect(restored.prepare("SELECT COUNT(*) FROM users WHERE id = ?").pluck().get(id)).toBe(0);
    expect(restored.prepare("SELECT COUNT(*) FROM notes WHERE user_id = ?").pluck().get(id)).toBe(0);
    expect(readFileSync(journal, "utf8")).toBe(text); // the replay itself adds no line
  });

  it("an AI withdrawal made after the backup is applied again; a yes given again after it stands", async () => {
    const dir = folder();
    const journal = journalFile(join(dir, "studyos.db"));
    setJournalPath(journal);
    const db = openDb(":memory:");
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
      expect(readFileSync(journal, "utf8").trim().split("\n")).toHaveLength(2);
      const restored = new (await import("better-sqlite3")).default(backup);
      // B said yes again in the restored copy AFTER her withdrawal (a later yes stands).
      setAiConsent(restored, b, true, AI_CONSENT_VERSION, new Date(Date.now() + 60_000));
      const r = await replayJournal(restored, journal, async () => undefined);
      expect(r).toEqual({ accounts: 0, aiOff: 1 });
      expect(aiConsent(restored, a).state).toBe("off");
      expect(aiConsent(restored, b).state).toBe("on");
    } finally {
      server.close();
    }
  });

  it("keeps a line only as long as a backup can be (older lines are dropped from the file)", () => {
    const dir = folder();
    const file = join(dir, "deletions.journal");
    const now = new Date("2027-01-20T00:00:00Z");
    const old = new Date(now.getTime() - (JOURNAL_DAYS + 1) * 86_400_000).toISOString();
    const recent = new Date(now.getTime() - 2 * 86_400_000).toISOString();
    writeFileSync(file, `deleted ${"a".repeat(64)} ${old}\nai-off ${"b".repeat(64)} ${recent}\nnot a line\n`);
    expect(readJournal(file, now)).toEqual([{ kind: "ai-off", hash: "b".repeat(64), at: recent }]);
    expect(readFileSync(file, "utf8")).toBe(`ai-off ${"b".repeat(64)} ${recent}\n`);
  });

  it("is set up and replayed by the server before it listens", () => {
    const index = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
    expect(index).toMatch(/setJournalPath\(journal\);\s*\n\s*const replayed = await replayJournal\(db, journal/);
    expect(index.indexOf("await replayJournal(")).toBeLessThan(index.indexOf("site.listen("));
    expect(readFileSync(new URL("../src/aiConsent.ts", import.meta.url), "utf8")).toMatch(/if \(!body\.data\.allow\) recordAiWithdrawal\(req\.user!\.id\);/);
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
