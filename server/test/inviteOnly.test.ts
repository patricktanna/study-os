/**
 * While ALLOWED_EMAILS is set, a sign-in by an address not on it creates NO account and changes
 * none (owner 2026-12-02, decision 3: about 806 accounts were made on 1–2 December by people not
 * on the list). Checked through the REAL Google sign-in routes and passport's real Google strategy;
 * only Google's two network calls (code → token, token → profile) are stood in for.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_SECRET = "test-secret";
process.env.IOS_APP_SCHEME = "com.example.app";
process.env.ALLOWED_EMAILS = "invited@example.com, Partner@Example.com";
process.env.SIGNUPS_CLOSED = "";
process.env.BASE_PATH = "";

const express = (await import("express")).default;
const session = (await import("express-session")).default;
const passport = (await import("passport")).default;
const { openDb } = await import("../src/db.js");
const { findOrCreateUser, setupAuth } = await import("../src/auth.js");
const { allowedEmails } = await import("../src/allowlist.js");
const { SqliteSessionStore } = await import("../src/sessionStore.js");
const { challengeFor } = await import("../src/appSignIn.js");
const { deleteAccount } = await import("../src/accountDelete.js");

type Profile = { id: string; displayName: string; emails: { value: string }[]; photos: { value: string }[]; _json: { email_verified: boolean } };
const googleProfile = (email: string, name = "Someone", id = `g-${email}`): Profile =>
  ({ id, displayName: name, emails: [{ value: email }], photos: [{ value: `https://example.test/${id}.png` }], _json: { email_verified: true } });

const db = openDb(":memory:");
const rules = { signupsClosed: false, invited: allowedEmails() };
let server: Server, base = "";
let profile: Profile = googleProfile("nobody@example.com");

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(session({ store: new SqliteSessionStore(db), secret: "test", resave: false, saveUninitialized: false }));
  app.use(passport.initialize());
  app.use(passport.session());
  app.use("/api", setupAuth(db, rules));
  // passport's real Google strategy, with Google's own network calls answered here.
  const google = (passport as unknown as { _strategy(name: string): { _oauth2: { getOAuthAccessToken: unknown }; userProfile: unknown } })._strategy("google");
  google._oauth2.getOAuthAccessToken = (_code: string, _params: unknown, cb: (e: null, at: string, rt: string, p: object) => void) => cb(null, "access", "refresh", {});
  google.userProfile = (_token: string, done: (e: null, p: Profile) => void) => done(null, profile);
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server?.close());
beforeEach(() => {
  rules.signupsClosed = false;
  rules.invited = allowedEmails();
});

const VERIFIER = "a-verifier-only-the-app-web-view-knows-0123456789";
const backFromGoogle = (state?: string) =>
  fetch(`${base}/api/auth/google/callback?code=from-google${state ? `&state=${encodeURIComponent(state)}` : ""}`, { redirect: "manual" });
const n = (t: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n;
const counts = () => ({ users: n("users"), profiles: n("user_profiles"), notifications: n("notification_settings"), sessions: n("sessions") });

describe("a sign-in by an address not on the invite list", () => {
  it("in a browser: refused, told why, and nothing is made", async () => {
    profile = googleProfile("stranger@example.com");
    const before = counts();
    const r = await backFromGoogle();
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("/?signin=not_invited");
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(counts()).toEqual(before);
  });

  it("from the iPhone or Android app: back to the app with not_invited, no code, nothing made", async () => {
    profile = googleProfile("stranger2@example.com");
    const before = counts();
    const r = await backFromGoogle(`app.${challengeFor(VERIFIER)}`);
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("com.example.app://signin?error=not_invited");
    expect(counts()).toEqual(before);
  });

  it("an existing account not on the list (made before the list was set) is refused and not touched at all", async () => {
    const id = findOrCreateUser(db, { email: "early@example.com" });
    db.prepare("UPDATE users SET last_login_at = '2026-12-01T10:00:00.000Z' WHERE id = ?").run(id);
    const row = () => db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    const before = row();
    profile = googleProfile("early@example.com", "A New Name", "g-early");
    const r = await backFromGoogle();
    expect(r.headers.get("location")).toBe("/?signin=not_invited");
    expect(row()).toEqual(before); // name, picture, Google ID and last sign-in all as they were
  });
});

describe("a sign-in by an invited address", () => {
  it("makes the account and signs in, whatever capitals the address arrives in", async () => {
    profile = googleProfile("Invited@Example.COM", "Invited");
    const r = await backFromGoogle();
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("/");
    expect(r.headers.get("set-cookie") ?? "").toContain("connect.sid=");
    expect(db.prepare("SELECT 1 FROM users WHERE lower(email) = 'invited@example.com'").get()).toBeTruthy();
  });

  it("with sign-ups closed and no account yet: refused as before (closed), nothing made", async () => {
    rules.signupsClosed = true;
    profile = googleProfile("partner@example.com", "Partner");
    const before = counts();
    const r = await backFromGoogle();
    expect(r.headers.get("location")).toBe("/?signin=closed");
    expect(counts()).toEqual(before);
    const app = await backFromGoogle(`app.${challengeFor(VERIFIER)}`);
    expect(app.headers.get("location")).toBe("com.example.app://signin?error=signups_closed");
  });

  it("with no list at all, anyone gets an account (local copies, and once the beta opens)", async () => {
    rules.invited = new Set();
    profile = googleProfile("anyone@example.com");
    const r = await backFromGoogle();
    expect(r.headers.get("location")).toBe("/");
    expect(db.prepare("SELECT 1 FROM users WHERE email = 'anyone@example.com'").get()).toBeTruthy();
  });
});

describe("the app's one-time sign-in code", () => {
  it("is refused when the account was deleted after the code was issued", async () => {
    profile = googleProfile("invited@example.com", "Invited");
    const issued = await backFromGoogle(`app.${challengeFor(VERIFIER)}`);
    const code = new URL(issued.headers.get("location")!).searchParams.get("code");
    expect(code).toBeTruthy();
    const id = (db.prepare("SELECT id FROM users WHERE lower(email) = 'invited@example.com'").get() as { id: string }).id;
    await deleteAccount(db, id);
    const r = await fetch(`${base}/api/auth/app/redeem`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, verifier: VERIFIER }) });
    expect(r.status).toBe(403);
    expect(((await r.json()) as { code: string }).code).toBe("BAD_HANDOFF");
    expect(db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE data LIKE ?").get(`%${id}%`)).toEqual({ n: 0 });
  });

  it("still works for an account that exists", async () => {
    profile = googleProfile("partner@example.com", "Partner");
    const issued = await backFromGoogle(`app.${challengeFor(VERIFIER)}`);
    const code = new URL(issued.headers.get("location")!).searchParams.get("code");
    const r = await fetch(`${base}/api/auth/app/redeem`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, verifier: VERIFIER }) });
    expect(r.status).toBe(200);
  });
});

const { googleSignInRefused, noteGoogleSignInWorked } = await import("../src/signInHealth.js");

describe("Google refusing this site's sign-ins (signInHealth.ts), through the real callback", () => {
  const strategy = () => (passport as unknown as { _strategy(name: string): { _oauth2: { getOAuthAccessToken: unknown } } })._strategy("google");

  it("an error typed into the return address (anyone can) is not noted", async () => {
    noteGoogleSignInWorked(db);
    for (const error of ["invalid_client", "unauthorized_client"]) {
      const r = await fetch(`${base}/api/auth/google/callback?error=${error}&error_description=x`, { redirect: "manual" });
      expect(r.headers.get("location")).toBe("/?signin=failed");
    }
    expect(googleSignInRefused(db)).toBeNull();
  });

  it("Google's own answer at the code exchange (a wrong secret) is noted, and the next sign-in that works clears it", async () => {
    const google = strategy();
    const real = google._oauth2.getOAuthAccessToken;
    // What node-oauth hands passport when Google answers 401 at the token address.
    google._oauth2.getOAuthAccessToken = (_code: string, _params: unknown, cb: (e: { statusCode: number; data: string }) => void) =>
      cb({ statusCode: 401, data: '{"error":"invalid_client","error_description":"Unauthorized"}' });
    try {
      const r = await backFromGoogle();
      expect(r.headers.get("location")).toBe("/?signin=failed");
      expect(googleSignInRefused(db)).toMatchObject({ code: "invalid_client" });
    } finally {
      google._oauth2.getOAuthAccessToken = real;
    }
    profile = googleProfile("invited@example.com", "Invited");
    await backFromGoogle();
    expect(googleSignInRefused(db)).toBeNull();
  });
});
