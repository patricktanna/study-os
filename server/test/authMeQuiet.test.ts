/**
 * "Who am I?" leaves no trace in the logs (owner 2026-12-02, decision 4(j)). The iPhone app used to
 * log a line, with an account-id prefix, every time it asked; the match also caught LINE's and
 * Facebook's in-app browsers. Here every kind of device asks, signed in and signed out, through the
 * real session and passport, and nothing at all is written to the console.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

vi.stubEnv("GOOGLE_CLIENT_ID", "");
vi.stubEnv("ALLOWED_EMAILS", "");
vi.stubEnv("SIGNUPS_CLOSED", "");
vi.stubEnv("DEV_LOGIN_CODE", "");

const express = (await import("express")).default;
const session = (await import("express-session")).default;
const passport = (await import("passport")).default;
const { openDb } = await import("../src/db.js");
const { setupAuth } = await import("../src/auth.js");
const { SqliteSessionStore } = await import("../src/sessionStore.js");

const AGENTS = {
  "iPhone app (web view)": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  "LINE in-app browser": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.19.1",
  "iPhone Safari": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  "Android app (web view)": "Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36",
  "desktop Chrome": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

const db = openDb(":memory:");
let server: Server, base = "", cookie = "";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(session({ store: new SqliteSessionStore(db), secret: "test", resave: false, saveUninitialized: false }));
  app.use(passport.initialize());
  app.use(passport.session());
  app.use("/api", setupAuth(db, { signupsClosed: false, invited: new Set() }));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const login = await fetch(`${base}/api/auth/dev-login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "quiet@example.com" }) });
  expect(login.status).toBe(200);
  cookie = (login.headers.get("set-cookie") ?? "").split(";")[0]!;
  expect(cookie).toMatch(/^connect\.sid=/);
});
afterAll(() => { server?.close(); vi.unstubAllEnvs(); });

describe("asking who is signed in", () => {
  it("answers every device, signed in or not, and writes nothing to the logs", async () => {
    const said = (["log", "info", "warn", "error", "debug"] as const).map((level) => vi.spyOn(console, level).mockImplementation(() => {}));
    try {
      for (const [device, ua] of Object.entries(AGENTS)) {
        const me = await fetch(`${base}/api/auth/me`, { headers: { "user-agent": ua, cookie } });
        expect(me.status, device).toBe(200);
        expect(((await me.json()) as { email?: string } | null)?.email, device).toBe("quiet@example.com");
        // Signed out, with a cookie that names no session (what the iPhone app sent when it was stuck).
        const nobody = await fetch(`${base}/api/auth/me`, { headers: { "user-agent": ua, cookie: "connect.sid=s%3Afake.signature" } });
        expect(nobody.status, device).toBe(200);
        expect(await nobody.json(), device).toBeNull();
      }
      for (const spy of said) expect(spy, spy.getMockName()).not.toHaveBeenCalled();
    } finally {
      for (const spy of said) spy.mockRestore();
    }
  });
});
