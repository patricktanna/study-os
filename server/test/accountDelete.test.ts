/**
 * Delete account (server/src/accountDelete.ts; owner 2026-12-02, decision 1): every row of hers in
 * every table goes, and the account itself; she is signed out on every device; her files leave the
 * upload folder (and only that folder); nothing in the database names her afterwards, not even in
 * the bytes of the file; the other student and shared data are untouched.
 *
 * It uses the same fill as the Reset test (helpers/studentData.ts), and reads the tables from the
 * database itself, so a table added later is checked without anyone remembering to.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "account-delete-"));
const uploads = join(root, "uploads");
mkdirSync(uploads);
mkdirSync(join(root, "elsewhere"));
process.env.UPLOAD_DIR = uploads;
// The dev login (no Google client), and no invite list, whatever the machine's own settings say.
process.env.GOOGLE_CLIENT_ID = "";
process.env.ALLOWED_EMAILS = "";
process.env.SIGNUPS_CLOSED = "";

const express = (await import("express")).default;
const session = (await import("express-session")).default;
const passport = (await import("passport")).default;
const { openDb, checkpointTruncate } = await import("../src/db.js");
const { seedDatabase } = await import("../src/seed.js");
const { findOrCreateUser, signIn, setupAuth, requireAuth } = await import("../src/auth.js");
const { createAccountDeleteRouter, deleteAccount, deleteAccountRows } = await import("../src/accountDelete.js");
const { serveFeed, emptyFeed } = await import("../src/calendarFeed.js");
const { SqliteSessionStore, SESSION_COOKIE } = await import("../src/sessionStore.js");
const { studentData } = await import("./helpers/studentData.js");

type DB = ReturnType<typeof openDb>;
const listen = async (app: ReturnType<typeof express>) => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  return { server, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
};
const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });

describe("Delete account: one student's account, through the route", () => {
  let db: DB, server: Server, base = "", as = "";
  let A = "", B = "";
  let data: ReturnType<typeof studentData>;
  let beforeHer: Record<string, number>, bBefore: Record<string, number>;
  const her = { email: "ada.delete-me@example.com", googleId: "google-ada-7731", token: "token-a-0123456789abcdef", marker: "MARKER-ADA-NOTE-5521" };

  beforeAll(async () => {
    db = openDb(":memory:");
    seedDatabase(db, { reset: false });
    data = studentData(db, uploads);
    B = findOrCreateUser(db, { email: "b@example.com" });
    data.shared();
    data.fill(B, "b");
    db.prepare("INSERT INTO sessions (sid, data, expires) VALUES ('sid-b', ?, ?)").run(JSON.stringify({ passport: { user: B } }), Date.now() + 86_400_000);
    // A session row that is not JSON at all must not stop a deletion (json_valid in SESSION_USER).
    db.prepare("INSERT INTO sessions (sid, data, expires) VALUES ('sid-junk', 'not json', ?)").run(Date.now() + 86_400_000);
    writeFileSync(join(root, "elsewhere", "outside.jpg"), "keep me");
    // Everything as it was BEFORE her account existed.
    beforeHer = data.counts();
    A = findOrCreateUser(db, { email: her.email, googleId: her.googleId });
    data.fill(A, "a", her.marker);
    // Signed in on two devices.
    for (const sid of ["sid-a-phone", "sid-a-laptop"]) {
      db.prepare("INSERT INTO sessions (sid, data, expires) VALUES (?, ?, ?)").run(sid, JSON.stringify({ cookie: {}, passport: { user: A } }), Date.now() + 86_400_000);
    }
    bBefore = Object.fromEntries(data.withUserId().map((t) => [t, data.rowsOf(t, B)]));
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => { (req as unknown as { user: { id: string } }).user = { id: as }; next(); });
    app.use("/api", createAccountDeleteRouter(db));
    app.get("/cal/:token.ics", serveFeed(db));
    ({ server, base } = await listen(app));
  });
  afterAll(() => server?.close());

  it("ties every user_id column to the account, so nothing can outlive it (ON DELETE CASCADE)", () => {
    for (const t of data.withUserId()) {
      const fks = db.prepare(`PRAGMA foreign_key_list("${t}")`).all() as { from: string; table: string; to: string; on_delete: string }[];
      expect(fks.some((f) => f.from === "user_id" && f.table === "users" && f.to === "id" && f.on_delete === "CASCADE"), t).toBe(true);
    }
    // and nothing points at an account any other way
    for (const t of data.tables()) {
      const fks = db.prepare(`PRAGMA foreign_key_list("${t}")`).all() as { from: string; table: string; on_delete: string }[];
      for (const f of fks.filter((f) => f.table === "users")) expect(`${t}.${f.from} ${f.on_delete}`).toBe(`${t}.user_id CASCADE`);
    }
  });

  it("the fill reaches her in every table with a user_id", () => {
    expect(data.withUserId().filter((t) => data.rowsOf(t, A) === 0)).toEqual([]);
  });

  it("needs the confirmation in a JSON body: nothing else deletes anything", async () => {
    as = A;
    const empty = await post(`${base}/api/account/delete`, {});
    expect(empty.status).toBe(400);
    expect(((await empty.json()) as { code: string }).code).toBe("CONFIRM_REQUIRED");
    // A form on another site can send text/plain, never application/json: refused.
    const plain = await post(`${base}/api/account/delete`, '{"confirm":true}', { "Content-Type": "text/plain" });
    expect(plain.status).toBe(400);
    expect(db.prepare("SELECT 1 FROM users WHERE id = ?").get(A)).toBeTruthy();
    expect(data.rowsOf("notes", A)).toBe(1);
  });

  it("deletes her account when she confirms, and clears this device's sign-in cookie", async () => {
    as = A;
    const r = await post(`${base}/api/account/delete`, { confirm: true });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true });
    expect(r.headers.get("set-cookie") ?? "").toMatch(new RegExp(`^${SESSION_COOKIE.replace(".", "\\.")}=;`));
  });

  it("deletes every row of hers in every table, with no exception, and the account", () => {
    for (const t of data.withUserId()) expect(data.rowsOf(t, A), t).toBe(0);
    expect(db.prepare("SELECT 1 FROM users WHERE id = ?").get(A)).toBeUndefined();
    expect(db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE sid LIKE 'sid-a-%'").get()).toEqual({ n: 0 });
  });

  it("leaves every table as it was before her account existed (child rows without a user_id too)", () => {
    const after = data.counts();
    for (const t of data.tables()) {
      // Her calendar address is revoked (an unlinked hash), and the owner's AI cost row stays, unlinked.
      const expected = t === "calendar_feeds_revoked" || t === "ai_usage" ? beforeHer[t]! + 1 : beforeHer[t];
      expect(after[t], t).toBe(expected);
    }
    expect(db.prepare("SELECT COUNT(*) AS n FROM ai_usage WHERE user_id IS NULL").get()).toEqual({ n: 1 });
  });

  it("leaves nothing in the database that names her", () => {
    expect(data.mentions([A, her.email, her.googleId, her.token, her.marker, "a-photo.jpg", "a-doc.pdf", "a-page.jpg"])).toEqual([]);
  });

  it("leaves the other student untouched: rows, files and sign-in", () => {
    for (const t of data.withUserId()) expect(data.rowsOf(t, B), t).toBe(bBefore[t]);
    for (const f of ["b-photo.jpg", "b-doc.pdf", "b-page.jpg", "both.jpg"]) expect(existsSync(join(uploads, f)), f).toBe(true);
    expect(db.prepare("SELECT sid FROM sessions WHERE sid IN ('sid-b', 'sid-junk') ORDER BY sid").all()).toEqual([{ sid: "sid-b" }, { sid: "sid-junk" }]);
  });

  it("removes her uploaded files from the upload folder only", () => {
    for (const f of ["a-photo.jpg", "a-doc.pdf", "a-page.jpg"]) expect(existsSync(join(uploads, f)), f).toBe(false);
    expect(existsSync(join(root, "elsewhere", "outside.jpg"))).toBe(true);
  });

  it("turns her calendar link into an empty calendar, so subscribed calendars clear her term", async () => {
    const r = await fetch(`${base}/cal/${her.token}.ics`);
    expect(r.status).toBe(200);
    const body = await r.text();
    expect(body).toBe(emptyFeed());
    expect(body).not.toContain("VEVENT");
    // B's link still answers with B's calendar.
    expect((await fetch(`${base}/cal/token-b-0123456789abcdef.ics`)).status).toBe(200);
  });

  it("refuses an account that does not exist, and changes nothing", () => {
    const before = data.counts();
    expect(() => deleteAccountRows(db, "nope")).toThrow(/no such account/);
    expect(() => deleteAccountRows(db, A)).toThrow(/no such account/);
    expect(data.counts()).toEqual(before);
  });

  it("a later sign-in with her address makes a new, empty account: nothing was kept to re-link", () => {
    const again = signIn(db, { email: her.email, googleId: her.googleId }, { signupsClosed: false, invited: new Set() });
    expect("userId" in again).toBe(true);
    const id = (again as { userId: string }).userId;
    expect(id).not.toBe(A);
    expect(db.prepare("SELECT onboarded FROM user_profiles WHERE user_id = ?").get(id)).toEqual({ onboarded: 0 });
    expect(data.rowsOf("notes", id)).toBe(0);
  });
});

describe("Delete account: signed out on every device", () => {
  let db: DB, server: Server, base = "";
  beforeAll(async () => {
    db = openDb(":memory:");
    const app = express();
    app.use(express.json());
    app.use(session({ store: new SqliteSessionStore(db), name: SESSION_COOKIE, secret: "test", resave: false, saveUninitialized: false, cookie: { httpOnly: true, sameSite: "lax", path: "/" } }));
    app.use(passport.initialize());
    app.use(passport.session());
    app.use("/api", setupAuth(db, { signupsClosed: false, invited: new Set() }));
    app.use("/api", requireAuth);
    app.use("/api", createAccountDeleteRouter(db));
    app.get("/api/today", (_req, res) => res.json({ ok: true }));
    ({ server, base } = await listen(app));
  });
  afterAll(() => server?.close());

  const signInAs = async (email: string) => {
    const r = await post(`${base}/api/auth/dev-login`, { email });
    expect(r.status).toBe(200);
    return /connect\.sid=[^;]+/.exec(r.headers.get("set-cookie") ?? "")![0];
  };
  const me = async (cookie: string) => (await fetch(`${base}/api/auth/me`, { headers: { cookie } })).json();

  it("ends her sessions on her other devices too, and nobody else's", async () => {
    const phone = await signInAs("ada@example.com");
    const laptop = await signInAs("ada@example.com");
    const other = await signInAs("other@example.com");
    const id = ((await me(phone)) as { id: string }).id;
    expect(((await me(laptop)) as { id: string }).id).toBe(id);

    const r = await post(`${base}/api/account/delete`, { confirm: true }, { cookie: phone });
    expect(r.status).toBe(200);
    expect(r.headers.get("set-cookie") ?? "").toMatch(/^connect\.sid=;.*Expires=Thu, 01 Jan 1970/);

    expect(await me(phone)).toBeNull();
    expect(await me(laptop)).toBeNull();
    expect((await fetch(`${base}/api/today`, { headers: { cookie: laptop } })).status).toBe(401);
    expect(db.prepare("SELECT 1 FROM users WHERE id = ?").get(id)).toBeUndefined();
    expect((db.prepare("SELECT COUNT(*) AS n FROM sessions").get() as { n: number }).n).toBe(1);
    expect(((await me(other)) as { email: string }).email).toBe("other@example.com");
  });
});

describe("Delete account: no byte of hers stays in the database file", () => {
  it("overwrites her rows (secure_delete) and empties the write-ahead log", async () => {
    const dir = mkdtempSync(join(tmpdir(), "account-delete-bytes-"));
    const files = join(dir, "uploads");
    mkdirSync(files);
    const path = join(dir, "studyos.db");
    const db = openDb(path);
    seedDatabase(db, { reset: false });
    const data = studentData(db, files);
    const markers = { note: "BYTES-MARKER-ADA-NOTE-8812", email: "bytes-marker-ada@example.com" };
    const B = findOrCreateUser(db, { email: "bytes-b@example.com" });
    data.shared();
    data.fill(B, "b", "BYTES-MARKER-BEA-NOTE-4471");
    const A = findOrCreateUser(db, { email: markers.email });
    data.fill(A, "a", markers.note);
    const bytes = () => Buffer.concat([readFileSync(path), existsSync(`${path}-wal`) ? readFileSync(`${path}-wal`) : Buffer.alloc(0)]).toString("latin1");
    checkpointTruncate(db);
    // Control: before the deletion the file does hold her (so the test can see what it looks for).
    for (const m of [A, ...Object.values(markers)]) expect(bytes().includes(m), m).toBe(true);

    await deleteAccount(db, A, { uploadDir: files });

    const after = bytes();
    for (const m of [A, ...Object.values(markers)]) expect(after.includes(m), m).toBe(false);
    expect(after.includes("BYTES-MARKER-BEA-NOTE-4471")).toBe(true);
    db.close();
  });
});

describe("Delete account in the app: the card, the text, the device", () => {
  const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

  it("every delete.* text is there in Thai and in English, and names the app with {app}", () => {
    const i18n = read("client/src/i18n.tsx");
    const keys = [...new Set([...i18n.matchAll(/"(delete\.[\w.]+)":/g)].map((m) => m[1]!))];
    expect(keys.sort()).toEqual(["delete.body", "delete.button", "delete.confirm", "delete.confirmBody", "delete.confirmTitle", "delete.done", "delete.failed", "delete.more", "delete.title"]);
    for (const k of keys) expect(i18n.split(`"${k}":`).length - 1, k).toBe(2);
    for (const line of i18n.split("\n").filter((l) => l.includes('"delete.body":'))) expect(line).toContain("{app}");
    for (const line of i18n.split("\n").filter((l) => l.includes('"delete.confirmBody":'))) expect(line).toContain("{email}");
  });

  it("asks first (ConfirmDialog), sits beside Reset account in Settings, and runs the server first", () => {
    const settings = read("client/src/screens/Settings.tsx");
    expect(settings.indexOf("<ResetAccount />")).toBeGreaterThan(0);
    expect(settings.indexOf("<DeleteAccount />")).toBeGreaterThan(settings.indexOf("<ResetAccount />"));
    const card = settings.slice(settings.indexOf("function DeleteAccount"));
    expect(card).toContain("<ConfirmDialog");
    expect(card).toContain("min-h-11");
    const client = read("client/src/accountDelete.ts");
    // The server deletes first; only then is this device cleared, and the front page opened.
    const order = ['postJSON("/api/account/delete"', "forgetThisDevice(", 'withBase("/?account=deleted")'].map((s) => client.indexOf(s));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});
