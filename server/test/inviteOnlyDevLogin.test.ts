/**
 * The dev login (local copies, and a trial site with an access code) obeys the invite list too:
 * an address not on ALLOWED_EMAILS gets 403 NOT_INVITED, and no account or session is made
 * (owner 2026-12-02, decision 3).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

process.env.GOOGLE_CLIENT_ID = "";
process.env.ALLOWED_EMAILS = "invited@example.com";
process.env.SIGNUPS_CLOSED = "";
process.env.DEV_LOGIN_CODE = "";

const express = (await import("express")).default;
const session = (await import("express-session")).default;
const passport = (await import("passport")).default;
const { openDb } = await import("../src/db.js");
const { findOrCreateUser, setupAuth } = await import("../src/auth.js");
const { SqliteSessionStore } = await import("../src/sessionStore.js");

const db = openDb(":memory:");
let server: Server, base = "";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(session({ store: new SqliteSessionStore(db), secret: "test", resave: false, saveUninitialized: false }));
  app.use(passport.initialize());
  app.use(passport.session());
  app.use("/api", setupAuth(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server?.close());

const devLogin = (email: string) => fetch(`${base}/api/auth/dev-login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
const n = (t: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n;

describe("the dev login with an invite list", () => {
  it("refuses an address not on the list, and makes no account and no session", async () => {
    const users = n("users"), sessions = n("sessions");
    const r = await devLogin("stranger@example.com");
    expect(r.status).toBe(403);
    expect(((await r.json()) as { code: string }).code).toBe("NOT_INVITED");
    expect(n("users")).toBe(users);
    expect(n("sessions")).toBe(sessions);
  });

  it("does not touch an existing account that is not on the list", async () => {
    const id = findOrCreateUser(db, { email: "early@example.com" });
    const before = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    expect((await devLogin("early@example.com")).status).toBe(403);
    expect(db.prepare("SELECT * FROM users WHERE id = ?").get(id)).toEqual(before);
  });

  it("signs in an invited address", async () => {
    const r = await devLogin("Invited@Example.com");
    expect(r.status).toBe(200);
    expect(n("sessions")).toBe(1);
  });
});
