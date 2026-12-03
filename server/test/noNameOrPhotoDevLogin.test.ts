/**
 * The dev login (local copies, and a trial site with an access code) keeps no name either (owner
 * 2026-12-02: only the email address and, from Google, the Google account ID). A name sent with it,
 * as the old sign-in page's "Name (optional)" box did, is ignored; neither the answer nor
 * /api/auth/me has a name or picture key. The Google paths: noNameOrPhoto.test.ts.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

process.env.GOOGLE_CLIENT_ID = "";
process.env.ALLOWED_EMAILS = "";
process.env.SIGNUPS_CLOSED = "";
process.env.DEV_LOGIN_CODE = "";

const express = (await import("express")).default;
const session = (await import("express-session")).default;
const passport = (await import("passport")).default;
const { openDb } = await import("../src/db.js");
const { setupAuth } = await import("../src/auth.js");
const { SqliteSessionStore } = await import("../src/sessionStore.js");

const NAME = "Dev Namemarker-5512";
// The code alone: the database's guard (migration 066's triggers) is removed here.
const db = openDb(":memory:");
db.exec("DROP TRIGGER users_no_name_or_photo_insert; DROP TRIGGER users_no_name_or_photo_update;");
let server: Server, base = "";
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
});
afterAll(() => server?.close());

describe("the dev login keeps no name", () => {
  for (const [what, body] of [
    ["with a name sent", { email: "dev.student@example.com", name: NAME, avatar: "https://lh3.googleusercontent.com/a/DEV-PHOTO-5512" }],
    ["without one (it used to make one from the email)", { email: "plain.student@example.com" }],
  ] as const) {
    it(what, async () => {
      const r = await fetch(`${base}/api/auth/dev-login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      expect(r.status).toBe(200);
      const answer = await r.json() as Record<string, unknown>;
      expect(answer).toMatchObject({ email: body.email });
      expect(Object.keys(answer)).not.toContain("name");
      expect(Object.keys(answer)).not.toContain("avatar_url");
      expect(db.prepare("SELECT name, avatar_url FROM users WHERE email = ?").get(body.email)).toEqual({ name: null, avatar_url: null });
      const cookie = (r.headers.get("set-cookie") ?? "").split(";")[0]!;
      const me = await (await fetch(`${base}/api/auth/me`, { headers: { cookie } })).json() as Record<string, unknown>;
      expect(me).toMatchObject({ email: body.email });
      expect(Object.keys(me)).not.toContain("name");
      expect(Object.keys(me)).not.toContain("avatar_url");
      for (const marker of [NAME, "DEV-PHOTO-5512", body.email.split("@")[0]!]) {
        // The email's first part is in the email itself; it must not ALSO be stored as a name.
        const asName = db.prepare("SELECT COUNT(*) FROM users WHERE name = ? OR avatar_url LIKE ?").pluck().get(marker, `%${marker}%`);
        expect(asName, marker).toBe(0);
      }
      expect(db.serialize().includes(NAME)).toBe(false);
      expect(db.serialize().includes("DEV-PHOTO-5512")).toBe(false);
    });
  }
});
