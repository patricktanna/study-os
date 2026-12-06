/**
 * "Report this AI result" (server/src/aiReports.ts, aiReportsCli.ts): off until AI_REPORTS=on; a
 * signed-in student's report is checked and kept (20 a day at most); Reset and Delete account remove
 * hers, her copy of her data includes them; reports go after 180 days; the owner's tool closes one
 * and leaves no byte of it in the database file, and never prints whose a report is.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { format } from "node:util";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const lines: string[] = [];
const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
  vi.spyOn(console, m).mockImplementation((...args: unknown[]) => { lines.push(format(...args)); }));

const root = mkdtempSync(join(tmpdir(), "ai-reports-"));
process.env.UPLOAD_DIR = join(root, "uploads");
process.env.GOOGLE_CLIENT_ID = "";
process.env.ALLOWED_EMAILS = "";
process.env.SIGNUPS_CLOSED = "";
process.env.DEV_LOGIN_CODE = "";
delete process.env.AI_REPORTS;

const { setEnv } = await import("./helpers/appleFake.js");
const express = (await import("express")).default;
const session = (await import("express-session")).default;
const passport = (await import("passport")).default;
const { openDb } = await import("../src/db.js");
const { findOrCreateUser, setupAuth } = await import("../src/auth.js");
const { SqliteSessionStore } = await import("../src/sessionStore.js");
const { resetAccount } = await import("../src/accountReset.js");
const { deleteAccount } = await import("../src/accountDelete.js");
const { exportAccount } = await import("../src/accountExport.js");
const { AI_REPORT_KINDS, AI_REPORT_REASONS, AI_REPORTS_PER_DAY, createAiReportsRouter, pruneAiReports } = await import("../src/aiReports.js");
const { openReportsDb, runAiReportsCli } = await import("../src/aiReportsCli.js");

const db = openDb(":memory:");
let server: Server, base = "";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(session({ store: new SqliteSessionStore(db), secret: "test", resave: false, saveUninitialized: false }));
  app.use(passport.initialize());
  app.use(passport.session());
  app.use("/api", setupAuth(db));
  app.use("/api", createAiReportsRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server?.close();
  rmSync(root, { recursive: true, force: true });
  for (const s of spies) s.mockRestore();
});

const signIn = async (email: string) => {
  const r = await fetch(`${base}/api/auth/dev-login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
  expect(r.status).toBe(200);
  const cookie = (r.headers.get("set-cookie") ?? "").split(";")[0]!;
  const me = await (await fetch(`${base}/api/auth/me`, { headers: { cookie } })).json() as { id: string };
  return { cookie, id: me.id };
};
const report = (body: unknown, cookie?: string) =>
  fetch(`${base}/api/ai/reports`, { method: "POST", headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
const valid = { kind: "note_summary", reason: "wrong", excerpt: "สรุปบอกว่า 4P มีห้าข้อ", comment: "ในตำรามีสี่ข้อ", ref: "note:42" };
const rowsOf = (id: string) => db.prepare("SELECT COUNT(*) FROM ai_reports WHERE user_id = ?").pluck().get(id) as number;
const config = async () => (await (await fetch(`${base}/api/auth/config`)).json()) as { aiReports: boolean };

describe("while AI_REPORTS is not on", () => {
  it("the route is 404 and the sign-in page is told it is off", async () => {
    const { cookie, id } = await signIn("off@example.com");
    const r = await report(valid, cookie);
    expect(r.status).toBe(404);
    expect(((await r.json()) as { code: string }).code).toBe("NOT_FOUND");
    expect(rowsOf(id)).toBe(0);
    expect((await config()).aiReports).toBe(false);
  });
});

describe("with AI_REPORTS=on", () => {
  let restore: () => void;
  beforeAll(() => { restore = setEnv({ AI_REPORTS: "on" }); });
  afterAll(() => restore());

  it("keeps a valid report (201) and says so in /api/auth/config", async () => {
    expect((await config()).aiReports).toBe(true);
    const { cookie, id } = await signIn("reporter@example.com");
    const r = await report(valid, cookie);
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ ok: true });
    const rows = db.prepare("SELECT kind, reason, excerpt, comment, ref FROM ai_reports WHERE user_id = ?").all(id);
    expect(rows).toEqual([{ kind: valid.kind, reason: valid.reason, excerpt: valid.excerpt, comment: valid.comment, ref: valid.ref }]);
    // Without the optional fields too.
    expect((await report({ kind: "lecture_quiz", reason: "other", excerpt: "x" }, cookie)).status).toBe(201);
    expect(rowsOf(id)).toBe(2);
  });

  it("refuses an unknown kind or reason, and texts that are too long", async () => {
    const { cookie, id } = await signIn("bad-reports@example.com");
    for (const bad of [
      { ...valid, kind: "chat_reply" }, { ...valid, reason: "boring" }, { ...valid, excerpt: "x".repeat(2001) },
      { ...valid, excerpt: "" }, { ...valid, comment: "x".repeat(1001) }, { ...valid, ref: "Note 42" }, { reason: "wrong", excerpt: "x" },
    ]) {
      const r = await report(bad, cookie);
      expect(r.status).toBe(400);
      expect(((await r.json()) as { code: string }).code).toBe("BAD_REQUEST");
    }
    expect((await report({ ...valid, excerpt: "x".repeat(2000) }, cookie)).status).toBe(201);
    expect(rowsOf(id)).toBe(1);
  });

  it("answers 429 to the 21st report in 24 hours", async () => {
    const { cookie, id } = await signIn("busy-reporter@example.com");
    for (let i = 0; i < AI_REPORTS_PER_DAY; i++) expect((await report({ ...valid, excerpt: `report ${i}` }, cookie)).status).toBe(201);
    const r = await report(valid, cookie);
    expect(r.status).toBe(429);
    expect(((await r.json()) as { code: string }).code).toBe("TOO_MANY");
    expect(rowsOf(id)).toBe(20);
    // Another student is not affected.
    expect((await report(valid, (await signIn("other-reporter@example.com")).cookie)).status).toBe(201);
  });

  it.each([
    { kind: "note_summary", reason: "wrong", excerpt: "Synthetic AI summary: four marketing principles.", ref: "note:43" },
    { kind: "quiz_question", reason: "harmful", excerpt: "Synthetic AI question\nChoice one\nChoice two\nExplanation shown after answering.", ref: "question:44" },
    { kind: "lecture_quiz", reason: "wrong", excerpt: "Synthetic explanation shown on final review.\nCorrect option\nQuestion", ref: "lq:45" },
    { kind: "quiz_marking", reason: "other", excerpt: "↳ answer to question:46\n---\n1/2\nSynthetic feedback only; student answer is not copied.", ref: "question:46" },
  ])("persists the $kind report for developer review without an external delivery step", async body => {
    const { cookie, id } = await signIn(`${body.kind}-coverage@example.test`);
    expect((await report(body, cookie)).status).toBe(201);
    expect(db.prepare("SELECT kind,reason,excerpt,ref FROM ai_reports WHERE user_id=?").all(id)).toEqual([body]);
    const listed = runAiReportsCli(["list"], db);
    expect(listed).toContain(body.excerpt.replace(/\s+/g, " ").slice(0, 30));
    expect(listed).not.toContain(`${body.kind}-coverage@example.test`);
  });

  it("is 401 without a session", async () => {
    const r = await report(valid);
    expect(r.status).toBe(401);
  });
});

describe("her reports and her account", () => {
  const add = (id: string, excerpt: string, at = new Date().toISOString()) =>
    db.prepare("INSERT INTO ai_reports (user_id, kind, reason, excerpt, created_at) VALUES (?, 'quiz_marking', 'harmful', ?, ?)").run(id, excerpt, at);

  it("are in her copy of her data, and Reset and Delete account remove them", async () => {
    const id = findOrCreateUser(db, { email: "lifecycle@example.com" });
    const other = findOrCreateUser(db, { email: "bystander@example.com" });
    add(id, "MARKER-EXPORT-8812");
    add(other, "MARKER-BYSTANDER");
    const copy = exportAccount(db, id);
    expect((copy.tables.ai_reports ?? []).map((r) => r.excerpt)).toEqual(["MARKER-EXPORT-8812"]);
    expect(JSON.stringify(copy)).not.toContain("MARKER-BYSTANDER");
    resetAccount(db, id);
    expect(rowsOf(id)).toBe(0);
    add(id, "after reset");
    await deleteAccount(db, id, { uploadDir: process.env.UPLOAD_DIR });
    expect(rowsOf(id)).toBe(0);
    expect(rowsOf(other)).toBe(1);
  });

  it("are deleted after 180 days, and only then", () => {
    const id = findOrCreateUser(db, { email: "old-reports@example.com" });
    const now = new Date("2027-06-01T00:00:00.000Z");
    const day = 24 * 60 * 60 * 1000;
    add(id, "too old", new Date(now.getTime() - 180 * day - 60_000).toISOString());
    add(id, "not yet", new Date(now.getTime() - 179 * day).toISOString());
    expect(pruneAiReports(db, now)).toBe(1);
    expect(db.prepare("SELECT excerpt FROM ai_reports WHERE user_id = ?").pluck().all(id)).toEqual(["not yet"]);
  });

  it("with the hourly clean-up on, old reports go as the router is made", () => {
    const id = findOrCreateUser(db, { email: "prune-at-start@example.com" });
    add(id, "ancient", new Date(Date.now() - 200 * 24 * 60 * 60 * 1000).toISOString());
    createAiReportsRouter(db, { prune: true });
    expect(rowsOf(id)).toBe(0);
  });
});

describe("the lists and the code", () => {
  it("use exactly the kinds and reasons of the contract", () => {
    expect([...AI_REPORT_KINDS]).toEqual([
      "note_summary", "note_reading", "quiz_question", "quiz_marking", "course_summary",
      "chapter_suggestion", "document_reading", "lecture_summary", "lecture_notes", "ink_reading",
      "lecture_quiz", "mock_question",
    ]);
    expect([...AI_REPORT_REASONS]).toEqual(["wrong", "harmful", "other"]);
  });

  it("never sends anything to AI", () => {
    const src = readFileSync(new URL("../src/aiReports.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/from\s+["']\.\/ai\.js["']/);
    expect(src).not.toMatch(/import\(\s*["']\.\/ai\.js["']\s*\)/);
  });
});

describe("the owner's tool", () => {
  it("closes a report and leaves no byte of it in the database or its log, and never prints whose it is", () => {
    const file = join(root, "reports.db");
    openDb(file).close(); // a database the server has updated
    const db2 = openReportsDb(file);
    const id = findOrCreateUser(db2, { email: "cli-student@example.com" });
    const marker = "MARKER-CLI-REPORT-3fd09a";
    db2.prepare("INSERT INTO ai_reports (user_id, kind, reason, excerpt, comment, created_at) VALUES (?, 'note_summary', 'wrong', ?, 'see page 12', ?)")
      .run(id, `${marker} the summary is wrong`, new Date().toISOString());
    const reportId = db2.prepare("SELECT id FROM ai_reports").pluck().get() as number;
    const list = runAiReportsCli(["list"], db2);
    expect(list).toContain(`#${reportId}`);
    expect(list).toContain(marker);
    expect(list).not.toContain(id);
    expect(list).not.toContain("cli-student@example.com");
    expect(runAiReportsCli(["show", String(reportId)], db2)).not.toContain(id);
    expect(runAiReportsCli(["done", String(reportId)], db2)).toContain("closed and deleted");
    expect(runAiReportsCli(["list"], db2)).toBe("No open reports.");
    db2.close();
    for (const f of [file, `${file}-wal`]) {
      if (existsSync(f)) expect(readFileSync(f).includes(Buffer.from(marker)), f).toBe(false);
    }
  });

  it("refuses a database the server has not updated", () => {
    const file = join(root, "old.db");
    const raw = openDb(file);
    raw.prepare("DELETE FROM _migrations WHERE name = '069_ai_reports.sql'").run();
    raw.close();
    const db3 = openReportsDb(file);
    try {
      expect(runAiReportsCli(["list"], db3)).toMatch(/missing 1 update/);
    } finally {
      db3.close();
    }
  });
});

describe("the logs", () => {
  it("say a report was made, and nothing about whose or what", () => {
    expect(lines.some((l) => l.includes("AI result reported"))).toBe(true);
    for (const line of lines) {
      expect(line).not.toContain("reporter@example.com");
      expect(line).not.toContain(valid.excerpt);
      expect(line).not.toContain(valid.comment);
    }
  });
});
