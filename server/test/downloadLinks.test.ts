/**
 * One-time download addresses for the Android app (server/src/downloadLinks.ts, owner 2026-12-02,
 * decision 4(m)): Android's download manager, another app, fetches a file of hers from an address
 * that works once, for two minutes, for that one file, with no session; never with her sign-in.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "download-links-"));
process.env.UPLOAD_DIR = join(root, "uploads");

const express = (await import("express")).default;
const { openDb } = await import("../src/db.js");
const { seedDatabase } = await import("../src/seed.js");
const { findOrCreateUser, requireAuth } = await import("../src/auth.js");
const { createStudyPlanRouter } = await import("../src/studyplan.js");
const { resetAccount } = await import("../src/accountReset.js");
const { deleteAccount } = await import("../src/accountDelete.js");
const { createDownloadLinks, createDownloadRouter, serveDownload, DOWNLOADS, DOWNLOAD_TTL_MS, isDownloadKind } = await import("../src/downloadLinks.js");

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

describe("the one-time addresses themselves", () => {
  const now = 1_800_000_000_000;

  it("are 43 random base64url characters, never the same twice", () => {
    const links = createDownloadLinks();
    const a = links.issue("u1", "studyplan.ics", now), b = links.issue("u1", "studyplan.ics", now);
    expect(a).toMatch(TOKEN);
    expect(b).toMatch(TOKEN);
    expect(a).not.toBe(b);
  });

  it("work once: the first look spends it, right or wrong", () => {
    const links = createDownloadLinks();
    const t = links.issue("u1", "studyplan.ics", now);
    expect(links.take(t, now)).toEqual({ userId: "u1", kind: "studyplan.ics" });
    expect(links.take(t, now)).toBeNull();
    // A late look at an expired one spends it too.
    const late = links.issue("u1", "studyplan.ics", now);
    expect(links.take(late, now + DOWNLOAD_TTL_MS)).toBeNull();
    expect(links.take(late, now)).toBeNull();
  });

  it("work for two minutes", () => {
    const links = createDownloadLinks();
    const t = links.issue("u1", "studyplan.ics", now);
    expect(links.take(t, now + DOWNLOAD_TTL_MS - 1)).toEqual({ userId: "u1", kind: "studyplan.ics" });
    const u = links.issue("u1", "studyplan.ics", now);
    expect(links.take(u, now + DOWNLOAD_TTL_MS)).toBeNull();
    expect(DOWNLOAD_TTL_MS).toBe(2 * 60 * 1000);
  });

  it("a peek (HEAD) does not spend it", () => {
    const links = createDownloadLinks();
    const t = links.issue("u1", "studyplan.ics", now);
    expect(links.peek(t, now)).toEqual({ userId: "u1", kind: "studyplan.ics" });
    expect(links.take(t, now)).toEqual({ userId: "u1", kind: "studyplan.ics" });
    expect(links.take(t, now)).toBeNull();
    expect(links.peek(t, now)).toBeNull();
  });

  it("refuse anything that is not one of their own shape", () => {
    const links = createDownloadLinks();
    const t = links.issue("u1", "studyplan.ics", now);
    for (const bad of ["", t.slice(1), t + "x", t + "=", `${t.slice(0, 42)}!`, "a".repeat(500), null, undefined, 42, {}]) {
      expect(links.take(bad, now)).toBeNull();
    }
    expect(links.take(t, now)).not.toBeNull(); // none of those spent the real one
  });

  it("keep at most five open per account, and a bounded number in all", () => {
    const links = createDownloadLinks(DOWNLOAD_TTL_MS, 8, 5);
    const first = links.issue("u1", "studyplan.ics", now);
    const others = links.issue("u2", "studyplan.ics", now);
    for (let i = 0; i < 5; i++) links.issue("u1", "studyplan.ics", now);
    expect(links.take(first, now)).toBeNull(); // her sixth pushed out her first
    expect(links.take(others, now)).not.toBeNull(); // not anyone else's
    for (let i = 0; i < 20; i++) links.issue(`flood-${i}`, "studyplan.ics", now);
    expect(links.size).toBeLessThanOrEqual(8);
  });

  it("can forget everything of one account", () => {
    const links = createDownloadLinks();
    const hers = links.issue("u1", "studyplan.ics", now), theirs = links.issue("u2", "studyplan.ics", now);
    links.forgetUser("u1");
    expect(links.take(hers, now)).toBeNull();
    expect(links.take(theirs, now)).not.toBeNull();
  });

  it("are only ever made for a kind of file the server knows", () => {
    expect(isDownloadKind("studyplan.ics")).toBe(true);
    for (const bad of ["__proto__", "toString", "constructor", "hasOwnProperty", "../x", "", null, 1]) expect(isDownloadKind(bad)).toBe(false);
    expect(() => createDownloadLinks().issue("u1", "__proto__" as never)).toThrow();
  });
});

describe("the routes", () => {
  type DB = ReturnType<typeof openDb>;
  let db: DB, server: Server, base = "";
  let A = "", B = "", C = "", NOPLAN = "";
  const links = createDownloadLinks();

  const addPlan = (userId: string, words: string) => {
    const course = (db.prepare("SELECT code FROM courses ORDER BY code LIMIT 1").get() as { code: string }).code;
    const plan = db.prepare("INSERT INTO study_plans (status, generated_at, settings_json, user_id) VALUES ('active', datetime('now'), '{}', ?)").run(userId).lastInsertRowid;
    db.prepare("INSERT INTO study_tasks (plan_id, course_code, date, task_type, description, minutes) VALUES (?, ?, '2027-03-01', 'read', ?, 60)").run(plan, course, words);
  };
  const as = (user: string | null, init: RequestInit = {}) => ({ ...init, headers: { ...(init.headers as Record<string, string>), ...(user ? { "x-test-user": user } : {}) } });
  const ask = async (user: string, kind: unknown = "studyplan.ics") =>
    fetch(`${base}/api/downloads`, as(user, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind }) }));
  const pathFor = async (user: string) => {
    const r = await ask(user);
    expect(r.status).toBe(200);
    return ((await r.json()) as { path: string }).path;
  };

  beforeAll(async () => {
    db = openDb(":memory:");
    seedDatabase(db, { reset: false });
    A = findOrCreateUser(db, { email: "a@example.com" });
    B = findOrCreateUser(db, { email: "b@example.com" });
    C = findOrCreateUser(db, { email: "c@example.com" });
    NOPLAN = findOrCreateUser(db, { email: "n@example.com" });
    addPlan(A, "A-PLAN-MARKER read chapter 1");
    addPlan(B, "B-PLAN-MARKER read chapter 9");
    addPlan(C, "C-PLAN-MARKER read chapter 4");
    const app = express();
    app.use(express.json());
    // Public, as in index.ts: before anyone is signed in.
    app.get("/api/dl/:token", serveDownload(db, links));
    app.use((req, _res, next) => {
      const u = req.get("x-test-user");
      if (u) (req as unknown as { user: { id: string } }).user = { id: u };
      next();
    });
    app.use("/api", requireAuth);
    app.use("/api", createDownloadRouter(db, links));
    app.use("/api", createStudyPlanRouter(db));
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => server?.close());
  beforeEach(() => vi.restoreAllMocks());

  it("asking for one needs her sign-in", async () => {
    const r = await fetch(`${base}/api/downloads`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "studyplan.ics" }) });
    expect(r.status).toBe(401);
  });

  it("only for a kind of file the server knows, and only as JSON", async () => {
    for (const kind of ["nope", "__proto__", "toString", null, 3]) {
      const r = await ask(A, kind);
      expect(r.status).toBe(400);
      expect(((await r.json()) as { code: string }).code).toBe("BAD_KIND");
    }
    const form = await fetch(`${base}/api/downloads`, as(A, { method: "POST", headers: { "content-type": "text/plain" }, body: '{"kind":"studyplan.ics"}' }));
    expect(form.status).toBe(400);
  });

  it("nothing to save says so, rather than handing out an address that fails", async () => {
    const r = await ask(NOPLAN);
    expect(r.status).toBe(404);
    expect(((await r.json()) as { code: string }).code).toBe("NOTHING_TO_SAVE");
  });

  it("the download manager gets exactly her file, once, with no session and no cookie set", async () => {
    const log = vi.spyOn(console, "log"), err = vi.spyOn(console, "error"), warn = vi.spyOn(console, "warn");
    const r = await ask(A);
    const { path, name } = (await r.json()) as { path: string; name: string };
    expect(path).toMatch(/^\/api\/dl\/[A-Za-z0-9_-]{43}$/);
    expect(name).toBe("studyos-plan.ics");

    const own = await (await fetch(`${base}/api/studyplan/ics`, as(A))).arrayBuffer();
    const got = await fetch(base + path); // no cookie, no user: what the download manager sends
    expect(got.status).toBe(200);
    const body = Buffer.from(await got.arrayBuffer());
    expect(body.equals(Buffer.from(own))).toBe(true);
    expect(body.toString()).toContain("A-PLAN-MARKER");
    expect(body.toString()).not.toContain("B-PLAN-MARKER");
    expect(got.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(got.headers.get("content-disposition")).toBe('attachment; filename="studyos-plan.ics"');
    expect(got.headers.get("content-length")).toBe(String(body.length));
    expect(got.headers.get("cache-control")).toBe("no-store");
    expect(got.headers.get("referrer-policy")).toBe("no-referrer");
    expect(got.headers.get("x-content-type-options")).toBe("nosniff");
    expect(got.headers.get("set-cookie")).toBeNull();
    expect(got.headers.get("etag")).toBeNull();

    const again = await fetch(base + path);
    expect(again.status).toBe(404);
    expect(again.headers.get("content-type")).toMatch(/^text\/plain/);
    expect(await again.text()).toBe("not found");

    // Nothing was logged, so the address (the key) never reaches a log.
    for (const spy of [log, err, warn]) expect(spy).not.toHaveBeenCalled();
  });

  it("a conditional request still gets the file, not a 304 that spends the address", async () => {
    const path = await pathFor(A);
    const got = await fetch(base + path, { headers: { "if-none-match": "*", "if-modified-since": new Date().toUTCString() } });
    expect(got.status).toBe(200);
    expect(await got.text()).toContain("A-PLAN-MARKER");
  });

  it("HEAD looks without spending it, and carries no body", async () => {
    const path = await pathFor(A);
    const head = await fetch(base + path, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(head.headers.get("content-disposition")).toBe('attachment; filename="studyos-plan.ics"');
    expect(await head.text()).toBe("");
    expect((await fetch(base + path)).status).toBe(200);
    expect((await fetch(base + path)).status).toBe(404);
    expect((await fetch(base + path, { method: "HEAD" })).status).toBe(404);
  });

  it("an unknown or malformed address answers nothing", async () => {
    for (const p of ["/api/dl/" + "a".repeat(43), "/api/dl/short", "/api/dl/" + "a".repeat(44)]) {
      const r = await fetch(base + p);
      expect(r.status).toBe(404);
      expect(await r.text()).toBe("not found");
    }
  });

  it("another account's session does not change whose file an address gives", async () => {
    const path = await pathFor(A);
    const r = await fetch(base + path, as(B));
    expect(await r.text()).toContain("A-PLAN-MARKER");
  });

  it("after her plan is archived, or her account Reset, the address she was given answers nothing", async () => {
    const archived = await pathFor(C);
    db.prepare("UPDATE study_plans SET status = 'archived' WHERE user_id = ?").run(C);
    expect((await fetch(base + archived)).status).toBe(404);

    addPlan(C, "C-PLAN-MARKER again");
    const reset = await pathFor(C);
    resetAccount(db, C);
    expect((await fetch(base + reset)).status).toBe(404);
  });

  it("after her account is deleted, the address she was given answers nothing", async () => {
    const path = await pathFor(B);
    await deleteAccount(db, B, { uploadDir: join(root, "uploads"), checkpoint: false });
    expect(db.prepare("SELECT 1 FROM users WHERE id = ?").get(B)).toBeUndefined();
    const r = await fetch(base + path);
    expect(r.status).toBe(404);
    expect(await r.text()).not.toContain("B-PLAN-MARKER");
  });

  it("a failure is logged without the address or anything of hers", async () => {
    const path = await pathFor(A);
    const token = path.slice("/api/dl/".length);
    const builder = DOWNLOADS["studyplan.ics"];
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    DOWNLOADS["studyplan.ics"] = () => { throw new Error("disk on fire"); };
    try {
      const r = await fetch(base + path);
      expect(r.status).toBe(500);
      expect(await r.text()).toBe("error");
    } finally {
      DOWNLOADS["studyplan.ics"] = builder;
    }
    expect(err).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(err.mock.calls);
    expect(logged).toContain("disk on fire");
    expect(logged).not.toContain(token);
    expect(logged).not.toContain(A);
    expect((await fetch(base + path)).status).toBe(404); // spent all the same
  });
});
