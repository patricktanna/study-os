/**
 * Promises the privacy policy makes about signing in and the technical records, each checked
 * through the real code (privacy findings, 2026-12-03):
 * - section 2: a Google account whose email Google has not verified cannot sign in, and nothing is made;
 * - section 2: Google is asked for the "email" scope only (no name or picture: noNameOrPhoto.test.ts);
 * - sections 2, 6 and 9: the sign-in cookie is Secure (production), HttpOnly, 30 days;
 * - section 6: the server's record of the sign-in is deleted at sign-out;
 * - section 6: records of sent notifications are deleted after 7 days.
 * Only Google's own network calls are stood in for (as in inviteOnly.test.ts).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync, readdirSync } from "node:fs";

process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_SECRET = "test-secret";
process.env.ALLOWED_EMAILS = "";
process.env.SIGNUPS_CLOSED = "";
process.env.BASE_PATH = "";

const express = (await import("express")).default;
const session = (await import("express-session")).default;
const passport = (await import("passport")).default;
const { openDb } = await import("../src/db.js");
const { setupAuth } = await import("../src/auth.js");
const { SqliteSessionStore, SESSION_COOKIE, SESSION_MAX_AGE_MS, sessionCookie } = await import("../src/sessionStore.js");
const { PUSH_RECORD_DAYS, pruneSentPushes, VAPID_DEFAULT_SUBJECT } = await import("../src/push.js");
const { CONTACT_EMAIL } = (await import(new URL("../../client/src/legal/policy.ts", import.meta.url).href)) as { CONTACT_EMAIL: string };

type Profile = { id: string; displayName: string; emails: { value: string }[]; photos: { value: string }[]; _json: { email_verified?: boolean } };
const googleProfile = (email: string, verified: boolean | undefined): Profile =>
  ({ id: `g-${email}`, displayName: "Someone", emails: [{ value: email }], photos: [{ value: "https://example.test/p.png" }], _json: verified === undefined ? {} : { email_verified: verified } });

const db = openDb(":memory:");
let server: Server, base = "";
let profile: Profile = googleProfile("someone@example.com", true);

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(session({ store: new SqliteSessionStore(db), name: SESSION_COOKIE, secret: "test", resave: false, saveUninitialized: false, cookie: sessionCookie(false, "") }));
  app.use(passport.initialize());
  app.use(passport.session());
  app.use("/api", setupAuth(db, { signupsClosed: false, invited: new Set() }));
  const google = (passport as unknown as { _strategy(name: string): { _oauth2: { getOAuthAccessToken: unknown }; userProfile: unknown } })._strategy("google");
  google._oauth2.getOAuthAccessToken = (_code: string, _params: unknown, cb: (e: null, at: string, rt: string, p: object) => void) => cb(null, "access", "refresh", {});
  google.userProfile = (_token: string, done: (e: null, p: Profile) => void) => done(null, profile);
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server?.close());

const backFromGoogle = () => fetch(`${base}/api/auth/google/callback?code=from-google`, { redirect: "manual" });
const users = () => db.prepare("SELECT COUNT(*) FROM users").pluck().get() as number;
const sessions = () => db.prepare("SELECT COUNT(*) FROM sessions").pluck().get() as number;

describe("signing in with Google", () => {
  it("refuses an email address Google has not verified, and makes nothing", async () => {
    profile = googleProfile("unverified@example.com", false);
    const before = { users: users(), sessions: sessions() };
    const r = await backFromGoogle();
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("/?signin=failed");
    expect(r.headers.get("set-cookie")).toBeNull();
    expect({ users: users(), sessions: sessions() }).toEqual(before);
    expect(db.prepare("SELECT 1 FROM users WHERE email = 'unverified@example.com'").get()).toBeUndefined();
  });

  it("asks Google for the email scope only: not the profile, contacts, Gmail or Drive", async () => {
    const r = await fetch(`${base}/api/auth/google`, { redirect: "manual" });
    expect(r.status).toBe(302);
    const to = new URL(r.headers.get("location")!);
    expect(to.hostname).toBe("accounts.google.com");
    expect(to.searchParams.get("scope")!.split(" ")).toEqual(["email"]);
  });

  it("deletes the server's record of the sign-in when she signs out", async () => {
    profile = googleProfile("signs.out@example.com", true);
    const r = await backFromGoogle();
    expect(r.headers.get("location")).toBe("/");
    const cookie = (r.headers.get("set-cookie") ?? "").split(";")[0]!;
    const id = db.prepare("SELECT id FROM users WHERE email = 'signs.out@example.com'").pluck().get() as string;
    const hers = () => db.prepare("SELECT COUNT(*) FROM sessions WHERE data LIKE ?").pluck().get(`%${id}%`) as number;
    expect(hers()).toBe(1);
    const out = await fetch(`${base}/api/auth/logout`, { method: "POST", headers: { cookie } });
    expect(out.status).toBe(200);
    expect(hers()).toBe(0);
    // The old cookie no longer signs anyone in.
    expect(await (await fetch(`${base}/api/auth/me`, { headers: { cookie } })).json()).toBeNull();
  });
});

describe("the sign-in cookie", () => {
  it("is Secure in production, HttpOnly, SameSite=Lax, 30 days, kept to the app's path", () => {
    expect(SESSION_MAX_AGE_MS).toBe(30 * 24 * 60 * 60 * 1000);
    expect(sessionCookie(true, "")).toEqual({ secure: true, httpOnly: true, maxAge: SESSION_MAX_AGE_MS, sameSite: "lax", path: "/" });
    expect(sessionCookie(true, "/termtrail").path).toBe("/termtrail");
    expect(sessionCookie(false, "").secure).toBe(false); // plain http on a developer's machine
  });

  it("is what the server uses", () => {
    const index = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
    expect(index).toMatch(/cookie: sessionCookie\(isProd, env\.basePath\),/);
    expect(index).toMatch(/name: SESSION_COOKIE,/);
  });
});

describe("records of sent notifications (web push)", () => {
  it("are deleted 7 days after they were sent, by the clock it is given", () => {
    expect(PUSH_RECORD_DAYS).toBe(7);
    const now = new Date("2026-12-20T05:00:00.000Z");
    const at = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 19).replace("T", " ");
    db.prepare("INSERT INTO users (id, email, created_at) VALUES ('push-u', 'push@example.com', datetime('now'))").run();
    const reminder = Number(db.prepare("INSERT INTO reminders (user_id, kind, title, date) VALUES ('push-u', 'reminder', 'r', '2026-12-01')").run().lastInsertRowid);
    for (const [date, days] of [["2026-12-01", 8], ["2026-12-02", 7.5], ["2026-12-14", 6], ["2026-12-19", 0]] as const) {
      db.prepare("INSERT INTO reminder_pushes (reminder_id, date, sent_at) VALUES (?, ?, ?)").run(reminder, date, at(days));
    }
    expect(pruneSentPushes(db, now)).toBe(2);
    expect(db.prepare("SELECT date FROM reminder_pushes ORDER BY date").pluck().all()).toEqual(["2026-12-14", "2026-12-19"]);
  });

  it("are pruned at every round of the scheduler", () => {
    expect(readFileSync(new URL("../src/push.ts", import.meta.url), "utf8")).toMatch(/pruneSentPushes\(db, now\);\n\s*return accepted;/);
  });
});

describe("the contact address push services see", () => {
  it("is the policy's contact address unless VAPID_SUBJECT says otherwise", () => {
    expect(VAPID_DEFAULT_SUBJECT).toBe(`mailto:${CONTACT_EMAIL}`);
  });
});

describe("internet addresses (privacy policy section 2: not stored in the database or the logs)", () => {
  const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  const files = readdirSync(new URL("../src/", import.meta.url)).filter((f) => f.endsWith(".ts"));

  it("are read in two places only: the access-code guard and the App Review sign-in guard, each keeping a count in memory and never logging or storing it", () => {
    const readers = files.filter((f) => /\breq\.ips?\b|remoteAddress|x-forwarded-for|cf-connecting-ip|true-client-ip/i.test(src(f).replace(/^\s*(\*|\/\/).*$/gm, "")));
    expect(readers).toEqual(["auth.ts", "reviewLogin.ts"]);
    for (const f of readers) {
      const text = src(f);
      expect(text.match(/req\.ip\b/g), f).toHaveLength(1);
      expect(text, f).toMatch(/const who = req\.ip \?\? "unknown";/);
      // `who` goes only to the in-memory guard: never into a log line or a database statement.
      const uses = text.split("\n").filter((l) => /\bwho\b/.test(l));
      for (const l of uses) expect(l, `${f}: ${l.trim()}`).not.toMatch(/console\.|prepare\(|\.run\(|INSERT|UPDATE/);
    }
  });

  it("have no column in the database", () => {
    const db = openDb(":memory:");
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").pluck().all() as string[];
    const columns = tables.flatMap((t) => (db.prepare(`PRAGMA table_info("${t}")`).all() as { name: string }[]).map((c) => `${t}.${c.name}`));
    expect(columns.filter((c) => /(^|[._])(ip|ip_?addr(ess)?|remote_?addr(ess)?|user_?agent)$/i.test(c))).toEqual([]);
  });
});
