/**
 * The privacy notice (server/src/privacyNotice.ts; owner 2026-12-02, decision 14): her
 * acknowledgement is stored with version, language and time (the first time only); a version she was
 * not shown is refused; and the SERVER refuses every signed-in route until she has acknowledged the
 * version in force, except what she needs to leave (delete her account, sign out) or to keep her own
 * reminders coming. Run through the real sign-in (dev login, passport, the session store), so the
 * user every request sees is the one deserializeUser loads.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "privacy-notice-"));
mkdirSync(join(root, "uploads"));
process.env.UPLOAD_DIR = join(root, "uploads");
// The dev login (no Google client), and no invite list, whatever the machine's own settings say.
process.env.GOOGLE_CLIENT_ID = "";
process.env.ALLOWED_EMAILS = "";
process.env.SIGNUPS_CLOSED = "";

const express = (await import("express")).default;
const session = (await import("express-session")).default;
const passport = (await import("passport")).default;
const { openDb } = await import("../src/db.js");
const { findOrCreateUser, loadAuthUser, setupAuth, requireAuth } = await import("../src/auth.js");
const { POLICY_VERSION, POLICY_SHA256, NOTICE_EXEMPT, BUILD_POLICY_FILE, noticeGate, noticeState, setNoticeState, createPrivacyNoticeRouter, ackNotice } = await import("../src/privacyNotice.js");
const { createAiConsentRouter, setAiConsent, hasAiConsent, AI_CONSENT_VERSION } = await import("../src/aiConsent.js");
const { createAccountDeleteRouter } = await import("../src/accountDelete.js");
const { SqliteSessionStore, SESSION_COOKIE } = await import("../src/sessionStore.js");

type DB = ReturnType<typeof openDb>;
const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
const rows = (db: DB, u: string) => db.prepare("SELECT version, lang, acked_at FROM privacy_notice_acks WHERE user_id = ?").all(u) as { version: string; lang: string; acked_at: string }[];

describe("the acknowledgement, as stored", () => {
  it("a new account has not acknowledged anything", () => {
    const db = openDb(":memory:");
    const id = findOrCreateUser(db, { email: "new@example.com" });
    expect(loadAuthUser(db, id)).toMatchObject({ notice_ok: 0, notice_seen: null });
  });

  it("an older version only: the notice shows again, and says what she saw before", () => {
    const db = openDb(":memory:");
    const id = findOrCreateUser(db, { email: "old@example.com" });
    ackNotice(db, id, "2026-01-01", "th");
    expect(loadAuthUser(db, id)).toMatchObject({ notice_ok: 0, notice_seen: "2026-01-01" });
    ackNotice(db, id, POLICY_VERSION, "en");
    expect(loadAuthUser(db, id)).toMatchObject({ notice_ok: 1, notice_seen: POLICY_VERSION });
  });

  it("keeps the FIRST time she acknowledged a version", () => {
    const db = openDb(":memory:");
    const id = findOrCreateUser(db, { email: "twice@example.com" });
    ackNotice(db, id, POLICY_VERSION, "th", new Date("2026-12-07T03:00:00Z"));
    ackNotice(db, id, POLICY_VERSION, "en", new Date("2026-12-08T03:00:00Z"));
    expect(rows(db, id)).toEqual([{ version: POLICY_VERSION, lang: "th", acked_at: "2026-12-07T03:00:00.000Z" }]);
  });

  it("counts only for the text she was shown: the same version with other wording asks again", () => {
    const db = openDb(":memory:");
    const id = findOrCreateUser(db, { email: "typo@example.com" });
    ackNotice(db, id, POLICY_VERSION, "th", new Date(), "0".repeat(64)); // an earlier wording of this version
    expect(loadAuthUser(db, id)).toMatchObject({ notice_ok: 0, notice_seen: POLICY_VERSION });
    ackNotice(db, id, POLICY_VERSION, "th");
    expect(loadAuthUser(db, id)).toMatchObject({ notice_ok: 1 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM privacy_notice_acks WHERE user_id = ?").get(id)).toEqual({ n: 2 }); // both records kept, each with its text
  });

  it("goes with the account (ON DELETE CASCADE) and leaves another student's", () => {
    const db = openDb(":memory:");
    const a = findOrCreateUser(db, { email: "a@example.com" });
    const b = findOrCreateUser(db, { email: "b@example.com" });
    ackNotice(db, a, POLICY_VERSION, "th");
    ackNotice(db, b, POLICY_VERSION, "en");
    db.prepare("DELETE FROM users WHERE id = ?").run(a);
    expect(rows(db, a)).toEqual([]);
    expect(rows(db, b)).toHaveLength(1);
  });

  it("stores nothing but the version, the fingerprint of the text, the language and the time (no IP address, no device)", () => {
    const db = openDb(":memory:");
    const columns = (db.prepare("PRAGMA table_info(privacy_notice_acks)").all() as { name: string }[]).map((c) => c.name).sort();
    expect(columns).toEqual(["acked_at", "lang", "text_sha256", "user_id", "version"]);
    // A version is a date; anything else is refused by the table itself.
    const id = findOrCreateUser(db, { email: "x@example.com" });
    const insert = db.prepare("INSERT INTO privacy_notice_acks (user_id, version, text_sha256, lang, acked_at) VALUES (?, ?, ?, ?, 'now')");
    expect(() => insert.run(id, "latest", POLICY_SHA256, "th")).toThrow();
    expect(() => insert.run(id, POLICY_VERSION, POLICY_SHA256, "fr")).toThrow();
    expect(() => insert.run(id, POLICY_VERSION, "short", "th")).toThrow();
    ackNotice(db, id, "latest", "th");
    expect(rows(db, id)).toEqual([]);
  });
});

describe("the notice through the real sign-in, and the gate in front of every signed-in route", () => {
  let db: DB, server: Server, base = "";
  beforeAll(async () => {
    db = openDb(":memory:");
    const app = express();
    app.use(express.json());
    app.use(session({ store: new SqliteSessionStore(db), name: SESSION_COOKIE, secret: "test", resave: false, saveUninitialized: false, cookie: { httpOnly: true, sameSite: "lax", path: "/" } }));
    app.use(passport.initialize());
    app.use(passport.session());
    app.use("/api", setupAuth(db, { signupsClosed: false, invited: new Set() }));
    // The same order as server/src/index.ts.
    app.use("/api", requireAuth);
    app.use("/api", noticeGate());
    app.use("/api", createPrivacyNoticeRouter(db));
    app.use("/api", createAiConsentRouter(db, () => true));
    app.get("/api/today", (_req, res) => res.json({ ok: true }));
    app.post("/api/push/pending", (_req, res) => res.json({ items: [] }));
    app.post("/api/push/unsubscribe", (_req, res) => res.json({ ok: true }));
    app.post("/api/account/reset", (_req, res) => res.json({ ok: true }));
    app.use("/api", createAccountDeleteRouter(db));
    const s = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => s.once("listening", resolve));
    server = s;
    base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  });
  afterAll(() => server?.close());

  const send = (path: string, cookie: string, body?: unknown, method = body === undefined ? "GET" : "POST") =>
    fetch(`${base}${path}`, { method, headers: { cookie, "Content-Type": "application/json" }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
  const signInAs = async (email: string) => {
    const r = await fetch(`${base}/api/auth/dev-login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
    expect(r.status).toBe(200);
    return /connect\.sid=[^;]+/.exec(r.headers.get("set-cookie") ?? "")![0];
  };
  const me = async (cookie: string) => (await send("/api/auth/me", cookie)).json() as Promise<{ id: string; notice_ok: number; notice_seen: string | null }>;

  it("says who she is and that the notice is still to be read", async () => {
    const cookie = await signInAs("first@example.com");
    expect(await me(cookie)).toMatchObject({ notice_ok: 0, notice_seen: null });
  });

  it("refuses every signed-in route until the current notice is acknowledged", async () => {
    const cookie = await signInAs("gate@example.com");
    const r = await send("/api/today", cookie);
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ code: "PRIVACY_NOTICE_REQUIRED" });
    expect((await send("/api/account/reset", cookie, { confirm: true })).status).toBe(403);
    // Signing in, asking who she is and signing out are never behind it.
    expect((await send("/api/auth/me", cookie)).status).toBe(200);
  });

  it("lets her read and acknowledge it, and then everything opens", async () => {
    const cookie = await signInAs("ack@example.com");
    const id = (await me(cookie)).id;
    const before = await send("/api/privacy/notice", cookie);
    expect(before.status).toBe(200);
    expect(await before.json()).toEqual({ version: POLICY_VERSION, live: true, acks: [] });

    const r = await send("/api/privacy/notice", cookie, { version: POLICY_VERSION, sha256: POLICY_SHA256, lang: "en" });
    expect(r.status).toBe(200);
    const body = (await r.json()) as { acked_at: string };
    expect(Date.now() - Date.parse(body.acked_at)).toBeLessThan(60_000);
    expect(rows(db, id)).toEqual([{ version: POLICY_VERSION, lang: "en", acked_at: body.acked_at }]);
    expect(await me(cookie)).toMatchObject({ notice_ok: 1, notice_seen: POLICY_VERSION });
    expect((await send("/api/today", cookie)).status).toBe(200);

    // A second acknowledgement changes nothing: the first time stays.
    await send("/api/privacy/notice", cookie, { version: POLICY_VERSION, sha256: POLICY_SHA256, lang: "th" });
    expect(rows(db, id)).toEqual([{ version: POLICY_VERSION, lang: "en", acked_at: body.acked_at }]);
  });

  it("refuses an acknowledgement of a version she was not shown, or in no language, and stores nothing", async () => {
    const cookie = await signInAs("stale@example.com");
    const id = (await me(cookie)).id;
    const stale = await send("/api/privacy/notice", cookie, { version: "2000-01-01", sha256: POLICY_SHA256, lang: "th" });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ code: "NOTICE_VERSION_CHANGED", version: POLICY_VERSION });
    // The same version, but a page that showed other wording (or does not say which): refused too.
    for (const sha256 of ["0".repeat(64), undefined]) {
      expect((await send("/api/privacy/notice", cookie, { version: POLICY_VERSION, sha256, lang: "th" })).status).toBe(409);
    }
    for (const body of [{ version: POLICY_VERSION, sha256: POLICY_SHA256, lang: "fr" }, { version: POLICY_VERSION }, {}]) {
      expect((await send("/api/privacy/notice", cookie, body)).status).toBe(400);
    }
    // Not JSON (a form posted from another site): never read as an acknowledgement.
    expect((await fetch(`${base}/api/privacy/notice`, { method: "POST", headers: { cookie, "Content-Type": "text/plain" }, body: JSON.stringify({ version: POLICY_VERSION, lang: "th" }) })).status).toBe(400);
    expect(rows(db, id)).toEqual([]);
    expect((await send("/api/today", cookie)).status).toBe(403);
  });

  it("lets her leave without accepting: Delete account works before the notice", async () => {
    const cookie = await signInAs("leaving@example.com");
    const id = (await me(cookie)).id;
    const r = await send("/api/account/delete", cookie, { confirm: true });
    expect(r.status).toBe(200);
    expect(db.prepare("SELECT 1 FROM users WHERE id = ?").get(id)).toBeUndefined();
    expect(await (await send("/api/auth/me", cookie)).json()).toBeNull();
  });

  it("keeps her own reminders reaching her phone, and lets her turn them off", async () => {
    const cookie = await signInAs("pushes@example.com");
    expect((await send("/api/push/pending", cookie, { endpoint: "" })).status).toBe(200);
    expect((await send("/api/push/unsubscribe", cookie, { endpoint: "" })).status).toBe(200);
    expect([...NOTICE_EXEMPT].sort()).toEqual(["/account/delete", "/privacy/notice", "/push/pending", "/push/unsubscribe"]);
  });

  it("shows her only her own acknowledgements", async () => {
    const a = await signInAs("own-a@example.com");
    const b = await signInAs("own-b@example.com");
    await send("/api/privacy/notice", a, { version: POLICY_VERSION, sha256: POLICY_SHA256, lang: "th" });
    expect(((await (await send("/api/privacy/notice", a)).json()) as { acks: unknown[] }).acks).toHaveLength(1);
    expect(((await (await send("/api/privacy/notice", b)).json()) as { acks: unknown[] }).acks).toHaveLength(0);
  });

  it("asks again when the version changes, even after she acknowledged an older one", async () => {
    const cookie = await signInAs("changed@example.com");
    const id = (await me(cookie)).id;
    ackNotice(db, id, "2026-01-01", "th");
    expect(await me(cookie)).toMatchObject({ notice_ok: 0, notice_seen: "2026-01-01" });
    expect((await send("/api/today", cookie)).status).toBe(403);
  });

  it("lets her see and WITHDRAW her AI consent before accepting a new notice, but never give it", async () => {
    const cookie = await signInAs("withdraw@example.com");
    const id = (await me(cookie)).id;
    setAiConsent(db, id, true, AI_CONSENT_VERSION);
    expect((await send("/api/ai/consent", cookie)).status).toBe(200);
    const yes = await send("/api/ai/consent", cookie, { allow: true, version: AI_CONSENT_VERSION, age: "20_or_older" }, "PUT");
    expect(yes.status).toBe(403);
    const no = await send("/api/ai/consent", cookie, { allow: false, version: AI_CONSENT_VERSION }, "PUT");
    expect(no.status).toBe(200);
    expect(hasAiConsent(db, id)).toBe(false);
    expect((await send("/api/today", cookie)).status).toBe(403); // everything else still waits
  });

  it("says which notice is in force when it refuses, so an older page loads the current one", async () => {
    const cookie = await signInAs("which@example.com");
    const r = await send("/api/today", cookie);
    expect(await r.json()).toMatchObject({ code: "PRIVACY_NOTICE_REQUIRED", version: POLICY_VERSION, sha256: POLICY_SHA256 });
    expect(await me(cookie)).toMatchObject({ notice_version: POLICY_VERSION, notice_sha256: POLICY_SHA256 });
  });

  it("in production with an INTERIM text (or an app built for another text): asks nobody and records nothing", async () => {
    const dist = mkdtempSync(join(tmpdir(), "dist-"));
    try {
      const cookie = await signInAs("interim@example.com");
      const id = (await me(cookie)).id;
      for (const state of [
        noticeState({ production: true, clientDist: dist, status: "interim" }),
        noticeState({ production: true, clientDist: dist, status: "final" }), // no stamp: an old build
      ]) {
        expect(state.live).toBe(false);
        setNoticeState(state);
        expect((await send("/api/today", cookie)).status).toBe(200);
        expect(await me(cookie)).toMatchObject({ notice_ok: 1 });
        const r = await send("/api/privacy/notice", cookie, { version: POLICY_VERSION, sha256: POLICY_SHA256, lang: "th" });
        expect(r.status).toBe(503);
        expect(await r.json()).toMatchObject({ code: "NOTICE_NOT_PUBLISHED" });
        expect(rows(db, id)).toEqual([]);
      }
      writeFileSync(join(dist, BUILD_POLICY_FILE), JSON.stringify({ version: POLICY_VERSION, sha256: "0".repeat(64) }));
      expect(noticeState({ production: true, clientDist: dist, status: "final" }).live).toBe(false);
      writeFileSync(join(dist, BUILD_POLICY_FILE), JSON.stringify({ version: POLICY_VERSION, sha256: POLICY_SHA256 }));
      expect(noticeState({ production: true, clientDist: dist, status: "final" }).live).toBe(true);
      expect(noticeState({ production: false, clientDist: dist, status: "interim" }).live).toBe(true);
    } finally {
      setNoticeState({ live: true });
      rmSync(dist, { recursive: true, force: true });
    }
  });

  it("leaves signed-out requests to requireAuth (401, not 403)", async () => {
    expect((await fetch(`${base}/api/today`)).status).toBe(401);
  });
});

describe("the gate in server/src/index.ts", () => {
  const index = read("server/src/index.ts");
  const lines = index.split("\n");
  const at = (code: string) => lines.findIndex((l) => l.trim() === code);

  it("sits directly after requireAuth, so every signed-in route is behind it", () => {
    const auth = at('app.use("/api", requireAuth);');
    const gate = at('app.use("/api", noticeGate());');
    expect(auth).toBeGreaterThan(0);
    expect(gate).toBeGreaterThan(auth);
    const between = lines.slice(auth + 1, gate).filter((l) => /^\s*(app|site)\.(use|get|post|put|patch|delete|all)\(/.test(l));
    expect(between).toEqual([]);
    expect(index).toContain('app.use("/api", createPrivacyNoticeRouter(db));');
  });

  it("has only the known public routes in front of it (a new one is a deliberate decision)", () => {
    const head = lines.slice(0, at('app.use("/api", requireAuth);')).filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
    const before = [...head.matchAll(/\bapp\.(?:use|get|post|put|patch|delete|all)\(\s*("[^"]*"|[\w.]+)/g)].map((m) => m[1]);
    expect(before).toEqual([
      "encryptedOnly", // HSTS, and plain http sent on to https (transport.ts): answers nothing else
      '"/api/line"', // LINE OA webhook: HMAC-SHA256 verified on raw body before express.json() (lineSupport.ts)
      "express.json", "cookieParser", "session", "passport.initialize", "passport.session",
      '"/api"', // markAccount: the X-Account header only (accountHeader.ts, decision 4(a)); answers nothing
      '"/api"', // onlyInvited
      '"/api/health"', '"/cal/:token.ics"', '"/api"' /* no-store */,
      '"/api/dl/:token"', // the Android app's one-time download address: the address is the key (downloadLinks.ts, decision 4(m))
      '"/api/open/lectures"', '"/api"' /* setupAuth: sign-in, me, logout */,
      '"/api"', // storePublic: Sign in with Apple, App Review sign-in, /api/up (storePublic.ts)
    ]);
  });
});
