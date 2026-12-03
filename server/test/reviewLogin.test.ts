/**
 * The App Review sign-in (server/src/reviewLogin.ts): one fixed account for Apple's and Google's
 * reviewers, behind an scrypt hash. It must never open a real student's account, must not be
 * guessable by trying, must not be lockable by strangers, works with sign-ups closed and an invite
 * list, never reads the university's lecture content, and never logs the password or its hash.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { format } from "node:util";
import { randomBytes } from "node:crypto";

const lines: string[] = [];
const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
  vi.spyOn(console, m).mockImplementation((...args: unknown[]) => { lines.push(format(...args)); }));

// Sign-ups closed and an invite list that does not name the reviewers: their sign-in works anyway.
process.env.GOOGLE_CLIENT_ID = "";
process.env.SIGNUPS_CLOSED = "true";
process.env.ALLOWED_EMAILS = "someone-else@example.com";
process.env.DEV_LOGIN_CODE = "";
process.env.SHARED_LECTURE_USERS = "*";

const { withReviewEnv } = await import("./helpers/appleFake.js");
const express = (await import("express")).default;
const session = (await import("express-session")).default;
const passport = (await import("passport")).default;
const { openDb } = await import("../src/db.js");
const { findOrCreateUser, setupAuth } = await import("../src/auth.js");
const { onlyInvited } = await import("../src/allowlist.js");
const { SqliteSessionStore, SESSION_USER } = await import("../src/sessionStore.js");
const { createStorePublicRouter } = await import("../src/storePublic.js");
const { canReadSharedLectures } = await import("../src/savedLectures.js");
const { hashReviewPassword, checkReviewLogin, loadReviewAccount } = await import("../src/reviewLogin.js");
const { parseScryptHash, reviewLoginConfig } = await import("../src/storeConfig.js");

const REVIEW_EMAIL = "app-review@termtrail.test";
const NEXT_EMAIL = "play-review@termtrail.test";
const PASSWORD = `review-${randomBytes(12).toString("base64url")}`;
const HASH = hashReviewPassword(PASSWORD);
const restoreReview = withReviewEnv(REVIEW_EMAIL, HASH);

const db = openDb(":memory:");
let server: Server, base = "";
beforeAll(async () => {
  const app = express();
  app.set("trust proxy", true); // each test is its own visitor, by X-Forwarded-For
  app.use(express.json());
  app.use(session({ store: new SqliteSessionStore(db), secret: "test", resave: false, saveUninitialized: false }));
  app.use(passport.initialize());
  app.use(passport.session());
  app.use("/api", onlyInvited());
  app.use("/api", setupAuth(db));
  app.use("/api", createStorePublicRouter(db, { worker: false }));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server?.close();
  restoreReview();
  for (const s of spies) s.mockRestore();
});

let visitor = 0;
const newVisitor = () => `203.0.113.${++visitor}`;
const login = (email: string, password: string, ip: string) =>
  fetch(`${base}/api/auth/review`, { method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": ip }, body: JSON.stringify({ email, password }) });
const cookieOf = (r: Response) => (r.headers.get("set-cookie") ?? "").split(";")[0]!;
const reviewIds = () => db.prepare("SELECT value FROM app_secrets WHERE name GLOB 'review_account_id:*' ORDER BY rowid").pluck().all() as string[];
const reviewId = () => reviewIds()[0];
const sessionsOf = (id: string) => db.prepare(`SELECT COUNT(*) FROM sessions WHERE ${SESSION_USER} = ?`).pluck().get(id) as number;
/** A fresh start: new modules, nothing marked in memory yet. */
const restart = async () => {
  vi.resetModules();
  return {
    review: await import("../src/reviewLogin.js"),
    config: await import("../src/storeConfig.js"),
    lectures: await import("../src/savedLectures.js"),
  };
};

describe("the hash", () => {
  it("round-trips: scrypt N=16384 r=8 p=1, a 16-byte salt, a 64-byte key", async () => {
    expect(HASH).toMatch(/^scrypt\.16384\.8\.1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    const parsed = parseScryptHash(HASH)!;
    expect(parsed).toMatchObject({ N: 16384, r: 8, p: 1 });
    expect(parsed.salt.length).toBe(16);
    expect(parsed.hash.length).toBe(64);
    const cfg = reviewLoginConfig()!;
    expect(await checkReviewLogin(cfg, REVIEW_EMAIL, PASSWORD)).toBe(true);
    expect(await checkReviewLogin(cfg, ` ${REVIEW_EMAIL.toUpperCase()} `, PASSWORD)).toBe(true);
    expect(await checkReviewLogin(cfg, REVIEW_EMAIL, `${PASSWORD}x`)).toBe(false);
    expect(await checkReviewLogin(cfg, "other@termtrail.test", PASSWORD)).toBe(false);
  });

  it("refuses other costs, lengths and prefixes", () => {
    const [, , , , salt, key] = HASH.split(".");
    const b = (n: number) => randomBytes(n).toString("base64url");
    for (const bad of [
      `scrypt.131072.8.1.${salt}.${key}`, `scrypt.16384.16.1.${salt}.${key}`, `scrypt.16384.8.4.${salt}.${key}`,
      `scrypt.1024.8.1.${salt}.${key}`, `scrypt.16384.8.1.${b(8)}.${key}`, `scrypt.16384.8.1.${salt}.${b(16)}`,
      `scrypt.16384.8.1.${salt}.${b(65)}`, `bcrypt.16384.8.1.${salt}.${key}`, `scrypt2.16384.8.1.${salt}.${key}`,
      `scrypt.16384.8.1.${salt}`, `scrypt.16384.8.1.${salt}.${key}.extra`, `scrypt.16384.8.1.${salt}.${key}=`, "",
    ]) {
      expect(parseScryptHash(bad), bad.slice(0, 30)).toBeNull();
    }
    expect(parseScryptHash(`scrypt.65536.8.1.${salt}.${key}`)).not.toBeNull();
  });
});

describe("POST /api/auth/review", () => {
  it("signs in with the right details, past closed sign-ups and an invite list, and the session passes onlyInvited", async () => {
    const r = await login(REVIEW_EMAIL, PASSWORD, newVisitor());
    expect(r.status).toBe(200);
    const cookie = cookieOf(r);
    expect(cookie).toMatch(/^connect\.sid=/);
    const meRes = await fetch(`${base}/api/auth/me`, { headers: { cookie } });
    expect(meRes.status).toBe(200);
    const who = await meRes.json() as { id: string; email: string };
    expect(who.email).toBe(REVIEW_EMAIL);
    expect(reviewIds()).toEqual([who.id]);
  });

  it("gives the same answer to a wrong email and a wrong password", async () => {
    const wrongEmail = await login("not-the-reviewer@termtrail.test", PASSWORD, newVisitor());
    const wrongPassword = await login(REVIEW_EMAIL, "not-the-password-at-all", newVisitor());
    expect(wrongEmail.status).toBe(403);
    expect(wrongPassword.status).toBe(403);
    const a = await wrongEmail.json(), b = await wrongPassword.json();
    expect(a).toEqual(b);
    expect(a).toMatchObject({ code: "BAD_LOGIN" });
    expect(wrongEmail.headers.get("set-cookie")).toBeNull();
  });

  it("stops one visitor at the 6th wrong try", async () => {
    const ip = newVisitor();
    for (let i = 0; i < 5; i++) expect((await login(REVIEW_EMAIL, `wrong-${i}`, ip)).status).toBe(403);
    const sixth = await login(REVIEW_EMAIL, "wrong-6", ip);
    expect(sixth.status).toBe(429);
    expect(((await sixth.json()) as { code: string }).code).toBe("TOO_MANY");
    // Even the right password waits now.
    expect((await login(REVIEW_EMAIL, PASSWORD, ip)).status).toBe(429);
  });

  it("counts tries sent together before working out the hash", async () => {
    const ip = newVisitor();
    const answers = await Promise.all(Array.from({ length: 6 }, (_, i) => login(REVIEW_EMAIL, `parallel-${i}`, ip)));
    const statuses = answers.map((r) => r.status);
    expect(statuses.filter((s) => s === 403).length).toBeLessThanOrEqual(5);
    expect(statuses.every((s) => s === 403 || s === 429)).toBe(true);
    expect(statuses.filter((s) => s === 429).length).toBeGreaterThanOrEqual(1);
  });

  it("cannot be locked by strangers: right details work after 40 wrong tries from other visitors", async () => {
    for (let i = 0; i < 40; i++) await login(REVIEW_EMAIL, `stranger-${i}`, `198.51.100.${i + 1}`);
    const r = await login(REVIEW_EMAIL, PASSWORD, newVisitor());
    expect(r.status).toBe(200);
    // Counts only: the warning says how many, never who.
    expect(lines.some((l) => /review: \d+ wrong tries in the last hour/.test(l))).toBe(true);
  });

  it("refuses an address that belongs to a real account, with the wrong-password answer", async () => {
    const real = "real-student@example.com";
    findOrCreateUser(db, { email: real, googleId: "google-real-5512" });
    const restore = withReviewEnv(real, HASH);
    try {
      const r = await login(real, PASSWORD, newVisitor());
      expect(r.status).toBe(403);
      expect(await r.json()).toMatchObject({ code: "BAD_LOGIN" });
      expect(r.headers.get("set-cookie")).toBeNull();
    } finally {
      restore();
    }
  });

  it("is 404 while the review sign-in is off", async () => {
    const restore = withReviewEnv(undefined, undefined);
    try {
      const r = await login(REVIEW_EMAIL, PASSWORD, newVisitor());
      expect(r.status).toBe(404);
      expect(((await r.json()) as { code: string }).code).toBe("NOT_FOUND");
    } finally {
      restore();
    }
  });
});

describe("the review account", () => {
  it("never reads the university's lecture content, even with SHARED_LECTURE_USERS=*", () => {
    const id = reviewId()!;
    expect(id).toBeTruthy();
    expect(canReadSharedLectures(id)).toBe(false);
    expect(canReadSharedLectures(findOrCreateUser(db, { email: "any-student@example.com" }))).toBe(true);
  });

  it("is signed out at start-up while the review sign-in is off, and stays marked", async () => {
    const id = reviewId()!;
    const r = await login(REVIEW_EMAIL, PASSWORD, newVisitor());
    expect(r.status).toBe(200);
    expect(sessionsOf(id)).toBeGreaterThan(0);
    const fresh = await restart();
    expect(fresh.config.isReviewAccountId(id)).toBe(false);
    const restore = withReviewEnv(undefined, undefined);
    try {
      fresh.review.loadReviewAccount(db);
      expect(sessionsOf(id)).toBe(0);
      expect(fresh.config.isReviewAccountId(id)).toBe(true);
      expect(fresh.lectures.canReadSharedLectures(id)).toBe(false);
      expect(lines.some((l) => l.includes("review login off: review account signed out"))).toBe(true);
    } finally {
      restore();
    }
    // The module this file started with works the same way.
    loadReviewAccount(db);
  });
});

describe("a new review address (review fix 2026-12-03: every earlier review account stays one)", () => {
  let first = "", second = "";

  it("keeps the earlier account marked after a restart, so it never reads the lecture content", async () => {
    first = reviewId()!;
    expect((await login(REVIEW_EMAIL, PASSWORD, newVisitor())).status).toBe(200);
    const restore = withReviewEnv(NEXT_EMAIL, HASH);
    try {
      const r = await login(NEXT_EMAIL, PASSWORD, newVisitor());
      expect(r.status).toBe(200);
      second = ((await (await fetch(`${base}/api/auth/me`, { headers: { cookie: cookieOf(r) } })).json()) as { id: string }).id;
      expect(second).not.toBe(first);
      expect(reviewIds()).toEqual([first, second]);
      const fresh = await restart();
      fresh.review.loadReviewAccount(db);
      for (const id of [first, second]) {
        expect(fresh.config.isReviewAccountId(id)).toBe(true);
        expect(fresh.lectures.canReadSharedLectures(id)).toBe(false);
      }
    } finally {
      restore();
    }
  });

  it("signs both accounts out when the review sign-in is off at start-up", async () => {
    expect(sessionsOf(first)).toBeGreaterThan(0);
    expect(sessionsOf(second)).toBeGreaterThan(0);
    const fresh = await restart();
    const restore = withReviewEnv(undefined, undefined);
    try {
      fresh.review.loadReviewAccount(db);
      expect(sessionsOf(first)).toBe(0);
      expect(sessionsOf(second)).toBe(0);
      expect(fresh.config.isReviewAccountId(first)).toBe(true);
      expect(fresh.config.isReviewAccountId(second)).toBe(true);
    } finally {
      restore();
    }
  });

  it("forgets a deleted review account's row and keeps the others", async () => {
    db.prepare("DELETE FROM users WHERE id = ?").run(second);
    const fresh = await restart();
    fresh.review.loadReviewAccount(db);
    expect(reviewIds()).toEqual([first]);
    expect(fresh.config.isReviewAccountId(second)).toBe(false);
    expect(fresh.config.isReviewAccountId(first)).toBe(true);
  });

  it("still reads the older single review_account_id row", async () => {
    const older = findOrCreateUser(db, { email: "older-review@termtrail.test" });
    db.prepare("INSERT INTO app_secrets (name, value) VALUES ('review_account_id', ?)").run(older);
    try {
      const fresh = await restart();
      expect(fresh.review.storedReviewAccountIds(db)).toEqual(expect.arrayContaining([first, older]));
      fresh.review.loadReviewAccount(db);
      expect(fresh.config.isReviewAccountId(older)).toBe(true);
      expect(fresh.lectures.canReadSharedLectures(older)).toBe(false);
    } finally {
      db.prepare("DELETE FROM app_secrets WHERE name = 'review_account_id'").run();
    }
  });
});

describe("the logs", () => {
  it("never hold the password, its hash or the address", () => {
    expect(lines.some((l) => l.includes("review: signed in"))).toBe(true);
    for (const line of lines) {
      expect(line).not.toContain(PASSWORD);
      expect(line).not.toContain(HASH);
      expect(line).not.toContain(HASH.split(".")[5]!);
      expect(line).not.toContain(REVIEW_EMAIL);
      expect(line).not.toContain(NEXT_EMAIL);
    }
  });
});
