/**
 * From Google, Termtrail keeps ONLY each student's email address and Google account ID (owner
 * 2026-12-02). This fails if a name or a profile picture is ever asked for, stored, returned or
 * shown again:
 * - Google is asked for the email scope only, on every path (a browser, and the iPhone and Android
 *   apps' sign-in sheet, state=app.*), and the strategy's own default is the same;
 * - with only what that scope gives (the account ID, the email, whether it is verified) she signs in;
 * - a Google answer that does carry a name and a picture stores neither: not in users, not in the
 *   session, nowhere in the database (checked with the database's own guard removed, so it is the
 *   code that writes nothing), and /api/auth/me answers without the keys;
 * - migration 066 clears every stored name and picture address and keeps them empty whatever writes
 *   to users; after the first start (openDb with secure_delete, then the one-time VACUUM) no byte of
 *   them is left in the file, its write-ahead log or the rebuild's copy; an older version put back
 *   by a roll-back that writes them again makes the next start rebuild the file again;
 * - the app shows the email: no client source loads a Google picture or reads the old fields, and
 *   the account button's letter comes from the email even for an answer that still has them.
 * The dev login: noNameOrPhotoDevLogin.test.ts. Only Google's own network calls are stood in for.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import Database from "better-sqlite3";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_SECRET = "test-secret";
process.env.IOS_APP_SCHEME = "com.example.app";
process.env.ALLOWED_EMAILS = "";
process.env.SIGNUPS_CLOSED = "";
process.env.BASE_PATH = "";

const express = (await import("express")).default;
const session = (await import("express-session")).default;
const passport = (await import("passport")).default;
const { openDb, checkpointTruncate, maintenanceDone } = await import("../src/db.js");
const { setupAuth, GOOGLE_SCOPES } = await import("../src/auth.js");
const { SqliteSessionStore } = await import("../src/sessionStore.js");
const { challengeFor } = await import("../src/appSignIn.js");
const { vacuumOnce, VACUUM_MARK } = await import("../src/dbMaintenance.js");
const { accountEmail, accountInitial } = (await import(new URL("../../client/src/accountInitial.ts", import.meta.url).href)) as {
  accountEmail: (a: unknown) => string;
  accountInitial: (a: unknown) => string;
};

const repo = (rel: string) => new URL(`../../${rel}`, import.meta.url);
const read = (rel: string) => readFileSync(repo(rel), "utf8");
/** Source without its comments: what the code does, not what it says about it. */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const MIGRATION = "066_no_name_or_photo.sql";

// What Google could send. Markers, so any copy of them anywhere is found.
const NAME = "Ada Namemarker-7731";
const GIVEN = "Adagiven-7731";
const FAMILY = "Namefamily-7731";
const PHOTO = "https://lh3.googleusercontent.com/a/PHOTO-MARKER-7731=s96-c";
const MARKERS = [NAME, GIVEN, FAMILY, "PHOTO-MARKER-7731"];
type Userinfo = Record<string, unknown>;
/**
 * The least Google's userinfo answer (https://www.googleapis.com/oauth2/v3/userinfo) carries for the
 * email scope: the account ID, the email and whether it is verified. Not checked against Google: its
 * answer can also carry `picture` (a link to the profile picture) with this scope, which is why the
 * first sign-in test adds one, and why the texts say what is KEPT, not what Google sends.
 */
const emailScopeAnswer = (sub: string, email: string): Userinfo => ({ sub, email, email_verified: true });
/** The same with a name and a picture, as Google sends them when the profile scope is granted. */
const withProfile = (sub: string, email: string): Userinfo => ({ ...emailScopeAnswer(sub, email), name: NAME, given_name: GIVEN, family_name: FAMILY, picture: PHOTO, locale: "th" });

// The code alone: the database's guard (migration 066's triggers) is removed from this database.
const db = openDb(":memory:");
db.exec("DROP TRIGGER users_no_name_or_photo_insert; DROP TRIGGER users_no_name_or_photo_update;");
let server: Server, base = "";
let answer: Userinfo = emailScopeAnswer("1", "nobody@example.com");
const asked: string[] = [];
type GoogleStrategy = {
  _scope: unknown;
  _oauth2: { getOAuthAccessToken: unknown; get: unknown };
};
let google: GoogleStrategy;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(session({ store: new SqliteSessionStore(db), secret: "test", resave: false, saveUninitialized: false }));
  app.use(passport.initialize());
  app.use(passport.session());
  app.use("/api", setupAuth(db, { signupsClosed: false, invited: new Set() }));
  // passport's real Google strategy and its real profile parsing; only Google's two network calls
  // (code → token, token → userinfo) are answered here.
  google = (passport as unknown as { _strategy(name: string): GoogleStrategy })._strategy("google");
  google._oauth2.getOAuthAccessToken = (_code: string, _params: unknown, cb: (e: null, at: string, rt: string, p: object) => void) => cb(null, "access", "refresh", {});
  google._oauth2.get = (url: string, _token: string, cb: (e: null, body: string) => void) => { asked.push(url); cb(null, JSON.stringify(answer)); };
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server?.close());

const VERIFIER = "a-verifier-only-the-app-web-view-knows-0123456789";
const backFromGoogle = (state?: string) =>
  fetch(`${base}/api/auth/google/callback?code=from-google${state ? `&state=${encodeURIComponent(state)}` : ""}`, { redirect: "manual" });
const cookieOf = (r: Response) => (r.headers.get("set-cookie") ?? "").split(";")[0]!;
const me = async (cookie: string) => {
  const r = await fetch(`${base}/api/auth/me`, { headers: { cookie } });
  const text = await r.text();
  return { text, json: JSON.parse(text) as Record<string, unknown> | null };
};
const row = (email: string) => db.prepare("SELECT * FROM users WHERE email = ?").get(email) as Record<string, unknown> | undefined;
const anywhere = (bytes: Buffer) => MARKERS.filter((m) => bytes.includes(m));

/** Nothing of the name or picture, in her row, her session, her /api/auth/me answer, or anywhere in the database. */
async function expectNothingKept(email: string, cookie: string) {
  const mine = row(email)!;
  expect(mine).toBeTruthy();
  expect({ name: mine.name, avatar_url: mine.avatar_url }).toEqual({ name: null, avatar_url: null });
  expect(anywhere(Buffer.from(JSON.stringify(mine)))).toEqual([]);
  // The session holds her account ID and nothing else of her (passport's serializeUser).
  const sessions = db.prepare("SELECT data FROM sessions").pluck().all() as string[];
  const hers = sessions.map((d) => JSON.parse(d) as { passport?: unknown }).filter((d) => JSON.stringify(d.passport) === JSON.stringify({ user: mine.id }));
  expect(hers.length).toBeGreaterThan(0);
  for (const s of sessions) expect(anywhere(Buffer.from(s))).toEqual([]);
  const who = await me(cookie);
  expect(who.json).toMatchObject({ id: mine.id, email });
  expect(Object.keys(who.json!)).not.toContain("name");
  expect(Object.keys(who.json!)).not.toContain("avatar_url");
  expect(anywhere(Buffer.from(who.text))).toEqual([]);
  expect(anywhere(db.serialize())).toEqual([]);
}

describe("Google is asked for the email scope only", () => {
  it("is the scope list, and nothing can add to it", () => {
    expect(GOOGLE_SCOPES).toEqual(["email"]);
    expect(Object.isFrozen(GOOGLE_SCOPES)).toBe(true);
    // The strategy's own default, for any authenticate() call that names no scope.
    expect(google._scope).toEqual(["email"]);
  });

  it("in a browser", async () => {
    const r = await fetch(`${base}/api/auth/google`, { redirect: "manual" });
    expect(r.status).toBe(302);
    const to = new URL(r.headers.get("location")!);
    expect(to.hostname).toBe("accounts.google.com");
    expect(to.searchParams.get("scope")).toBe("email");
    expect(to.searchParams.has("include_granted_scopes")).toBe(false); // nothing granted earlier comes along
  });

  it("from the iPhone or Android app (state=app.*)", async () => {
    const challenge = challengeFor(VERIFIER);
    const r = await fetch(`${base}/api/auth/google?app=${challenge}`, { redirect: "manual" });
    expect(r.status).toBe(302);
    const to = new URL(r.headers.get("location")!);
    expect(to.searchParams.get("scope")).toBe("email");
    expect(to.searchParams.get("state")).toBe(`app.${challenge}`);
  });

  it("is the only scope auth.ts names, and it reads no name or picture from Google's answer", () => {
    const auth = code(read("server/src/auth.ts"));
    // The strategy's default, the /auth/google route, and googleSignInSettings (which siteProbe.ts asks Google about).
    expect(auth.match(/scope:/g)).toHaveLength(3);
    expect(auth.match(/scope: \[\.\.\.GOOGLE_SCOPES\]/g)).toHaveLength(2);
    expect(auth.match(/scope: GOOGLE_SCOPES \}/g)).toHaveLength(1);
    expect(auth).not.toMatch(/"profile"|userinfo\.profile|"openid"/);
    expect(auth).not.toMatch(/displayName|\.photos|\.picture|given_?[Nn]ame|family_?[Nn]ame|avatar/);
  });
});

describe("a Google sign-in stores no name and no picture (the code alone, without the database's guard)", () => {
  it("signs her in with only what the email scope gives: the account ID and the verified email", async () => {
    answer = emailScopeAnswer("110000000000000000001", "only.email@example.com");
    const r = await backFromGoogle();
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("/");
    expect(asked.at(-1)).toBe("https://www.googleapis.com/oauth2/v3/userinfo");
    expect(row("only.email@example.com")).toMatchObject({ google_id: "110000000000000000001", name: null, avatar_url: null });
    expect((await me(cookieOf(r))).json).toMatchObject({ email: "only.email@example.com" });
  });

  it("Google's answer to the email scope can also carry a picture link: it is not kept", async () => {
    answer = { ...emailScopeAnswer("110000000000000000005", "email.and.picture@example.com"), picture: PHOTO };
    const r = await backFromGoogle();
    expect(r.headers.get("location")).toBe("/");
    await expectNothingKept("email.and.picture@example.com", cookieOf(r));
  });

  it("in a browser: Google's answer has a name and a picture; neither is stored, kept in the session or returned", async () => {
    answer = withProfile("110000000000000000002", "ada.browser@example.com");
    const r = await backFromGoogle();
    expect(r.headers.get("location")).toBe("/");
    await expectNothingKept("ada.browser@example.com", cookieOf(r));
  });

  it("at her next sign-in (the existing-account path) neither is stored either", async () => {
    answer = withProfile("110000000000000000002", "ada.browser@example.com");
    const r = await backFromGoogle();
    expect(r.headers.get("location")).toBe("/");
    await expectNothingKept("ada.browser@example.com", cookieOf(r));
  });

  it("from the iPhone or Android app: the one-time code's session has neither", async () => {
    answer = withProfile("110000000000000000003", "ada.app@example.com");
    const issued = await backFromGoogle(`app.${challengeFor(VERIFIER)}`);
    const back = new URL(issued.headers.get("location")!);
    expect(back.protocol).toBe("com.example.app:");
    const code = back.searchParams.get("code");
    expect(code).toBeTruthy();
    expect(anywhere(Buffer.from(back.href))).toEqual([]);
    const r = await fetch(`${base}/api/auth/app/redeem`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, verifier: VERIFIER }) });
    expect(r.status).toBe(200);
    await expectNothingKept("ada.app@example.com", cookieOf(r));
  });

  it("a name or address still in a database from before is never returned", async () => {
    // As if migration 066 had not run here (this database has no guard).
    db.prepare("INSERT INTO users (id, email, name, avatar_url, created_at) VALUES ('old-u', 'old.student@example.com', ?, ?, datetime('now'))").run(NAME, PHOTO);
    answer = withProfile("110000000000000000004", "old.student@example.com");
    const r = await backFromGoogle();
    expect(r.headers.get("location")).toBe("/");
    const who = await me(cookieOf(r));
    expect(who.json).toMatchObject({ id: "old-u", email: "old.student@example.com" });
    expect(Object.keys(who.json!)).not.toContain("name");
    expect(Object.keys(who.json!)).not.toContain("avatar_url");
    expect(anywhere(Buffer.from(who.text))).toEqual([]);
    db.prepare("DELETE FROM users WHERE id = 'old-u'").run();
  });
});

describe("migration 066: the names and picture addresses already stored", () => {
  it("leaves no row with a name or picture address, and keeps them empty whatever writes to users", () => {
    const fresh = openDb(":memory:");
    const filled = () => fresh.prepare("SELECT COUNT(*) FROM users WHERE COALESCE(name, '') <> '' OR COALESCE(avatar_url, '') <> ''").pluck().get();
    expect(fresh.prepare("SELECT COUNT(*) FROM users").pluck().get()).toBeGreaterThan(0); // migration 013's account
    expect(filled()).toBe(0);
    // An older version of the code (a roll-back) would still write them: they do not stay.
    fresh.prepare("INSERT INTO users (id, email, name, avatar_url, google_id, created_at) VALUES ('rb', 'rb@example.com', ?, ?, 'g-rb', datetime('now'))").run(NAME, PHOTO);
    fresh.prepare("UPDATE users SET name = ?, avatar_url = ?, last_login_at = datetime('now') WHERE id = 'rb'").run(NAME, PHOTO);
    fresh.prepare("UPDATE users SET name = '', avatar_url = '' WHERE id = 'rb'").run();
    expect(filled()).toBe(0);
    expect(fresh.prepare("SELECT email, google_id FROM users WHERE id = 'rb'").get()).toEqual({ email: "rb@example.com", google_id: "g-rb" });
    fresh.close();
  });

  it("makes the one-time rebuild run after it (it removes that job's mark)", () => {
    const sql = read(`server/migrations/${MIGRATION}`);
    expect(sql).toContain(`DELETE FROM settings WHERE key = 'maintenance:${VACUUM_MARK}';`);
    expect(sql).toMatch(/UPDATE users SET name = NULL, avatar_url = NULL/);
    // Both triggers remove it too (an older version's write: the roll-back case below).
    expect(sql.match(new RegExp(`BEGIN\\s+UPDATE users SET name = NULL, avatar_url = NULL WHERE id = NEW\\.id;\\s+DELETE FROM settings WHERE key = 'maintenance:${VACUUM_MARK}';\\s+END;`, "g"))).toHaveLength(2);
  });

  it("no later migration writes a name or picture address, or marks the rebuild done", () => {
    // What matters is what comes after 066, not that it stays the newest file. (A later migration
    // that rebuilds `users` without the triggers fails the test above, which runs every migration.)
    // The one allowed later change: dropping the columns, after dropping the triggers (test below).
    const files = readdirSync(repo("server/migrations")).filter((f) => f.endsWith(".sql")).sort();
    expect(files).toContain(MIGRATION);
    for (const f of files.filter((f) => f > MIGRATION)) {
      const sql = read(`server/migrations/${f}`).replace(/--.*$/gm, "");
      expect(sql, f).not.toMatch(/\bINSERT\s+(OR\s+\w+\s+)?INTO\s+users\b[^;]*\b(name|avatar_url)\b/i);
      expect(sql, f).not.toMatch(/\bUPDATE\s+(OR\s+\w+\s+)?users\s+SET\b[^;]*\b(name|avatar_url)\s*=(?!\s*NULL\b)/i);
      expect(sql, f).not.toContain(`maintenance:${VACUUM_MARK}`);
    }
  });

  it("a later migration can drop the columns only after dropping the triggers (otherwise the server cannot start)", () => {
    const fresh = openDb(":memory:");
    expect(() => fresh.exec("ALTER TABLE users DROP COLUMN name")).toThrow(/no such column: NEW\.name/);
    fresh.exec(`DROP TRIGGER users_no_name_or_photo_insert; DROP TRIGGER users_no_name_or_photo_update;
                ALTER TABLE users DROP COLUMN name; ALTER TABLE users DROP COLUMN avatar_url;`);
    const columns = (fresh.prepare("PRAGMA table_info(users)").all() as { name: string }[]).map((c) => c.name);
    expect(columns).toContain("email");
    expect(columns).not.toContain("name");
    expect(columns).not.toContain("avatar_url");
    fresh.close();
  });

  it("runs before the rebuild at start-up: openDb (secure_delete, then the migrations), then the VACUUM, then the server answers", () => {
    const dbTs = code(read("server/src/db.ts"));
    const open = dbTs.slice(dbTs.indexOf("export function openDb"));
    expect(open.indexOf('db.pragma("secure_delete = ON")')).toBeGreaterThan(0);
    expect(open.indexOf("runMigrations(db)")).toBeGreaterThan(open.indexOf('db.pragma("secure_delete = ON")'));
    const index = code(read("server/src/index.ts"));
    const at = (s: string) => { const i = index.indexOf(s); expect(i, s).toBeGreaterThan(0); return i; };
    expect(at("const db = openDb(env.dbPath);")).toBeLessThan(at("vacuumOnce(db, env.dbPath);"));
    expect(at("vacuumOnce(db, env.dbPath);")).toBeLessThan(at("site.listen("));
  });

  it("no byte of a name or picture address is left in the file, its write-ahead log or the rebuild's copy after the first start", () => {
    const dir = mkdtempSync(join(tmpdir(), "no-name-bytes-"));
    try {
      const path = join(dir, "studyos.db");
      const bytes = () => Buffer.concat([readFileSync(path), existsSync(`${path}-wal`) ? readFileSync(`${path}-wal`) : Buffer.alloc(0)]);
      openDb(path).close();
      // The live database as it is before this update: no migration 066, no guard, and (the worst
      // case) a rebuild already done, with sign-ins that rewrote each name and address several
      // times on a plain connection (no secure_delete), leaving old copies in the file's free space.
      const old = new Database(path);
      old.pragma("journal_mode = WAL");
      expect(old.pragma("secure_delete", { simple: true })).toBe(0);
      old.exec(`DROP TRIGGER users_no_name_or_photo_insert; DROP TRIGGER users_no_name_or_photo_update;
                DELETE FROM _migrations WHERE name = '${MIGRATION}';`);
      old.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('maintenance:' || ?, '{}')").run(VACUUM_MARK);
      old.prepare("UPDATE users SET name = 'NAME-MARKER-legacy' WHERE id = 'legacy-user-0001'").run();
      const add = old.prepare("INSERT INTO users (id, email, name, avatar_url, google_id, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'))");
      const signInAgain = old.prepare("UPDATE users SET name = ?, avatar_url = ?, last_login_at = datetime('now') WHERE id = ?");
      for (let i = 0; i < 60; i++) add.run(`u-${i}`, `student${i}@example.com`, `NAME-MARKER-${i}-v0`, `https://lh3.googleusercontent.com/a/PHOTO-MARKER-${i}-v0`, `g-${i}`);
      for (let v = 1; v <= 3; v++) {
        for (let i = 0; i < 60; i++) signInAgain.run(`NAME-MARKER-${i}-v${v}${"x".repeat(v * 9)}`, `https://lh3.googleusercontent.com/a/PHOTO-MARKER-${i}-v${v}${"y".repeat(v * 9)}`, `u-${i}`);
      }
      old.pragma("wal_checkpoint(TRUNCATE)");
      old.close();
      // Control: the file does hold them, current and older copies (so the test can see what it looks for).
      for (const m of ["NAME-MARKER-legacy", "NAME-MARKER-7-v0", "NAME-MARKER-7-v3", "PHOTO-MARKER-7-v0", "PHOTO-MARKER-7-v3"]) expect(bytes().includes(m), m).toBe(true);

      // The first start after the update: openDb (secure_delete, then the migrations), then the rebuild.
      const db2 = openDb(path);
      expect(db2.prepare("SELECT COUNT(*) FROM users WHERE COALESCE(name, '') <> '' OR COALESCE(avatar_url, '') <> ''").pluck().get()).toBe(0);
      expect(db2.prepare("SELECT COUNT(*) FROM users WHERE email LIKE 'student%@example.com' AND google_id IS NOT NULL").pluck().get()).toBe(60);
      expect(maintenanceDone(db2, VACUUM_MARK)).toBe(false); // so it runs again, now
      expect(vacuumOnce(db2, path, { log: () => undefined })).toBe("done");
      checkpointTruncate(db2);
      const after = bytes();
      expect(["NAME-MARKER-", "PHOTO-MARKER-"].filter((m) => after.includes(m))).toEqual([]);
      const copies = readdirSync(join(dir, "backups"));
      expect(copies).toHaveLength(1);
      expect(statSync(join(dir, "backups", copies[0]!)).size).toBeGreaterThan(0);
      const copy = readFileSync(join(dir, "backups", copies[0]!));
      expect(["NAME-MARKER-", "PHOTO-MARKER-"].filter((m) => copy.includes(m))).toEqual([]);
      db2.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("after a roll-back to the older code, which writes names again without secure_delete, the next start rebuilds the file again and no byte is left", () => {
    const dir = mkdtempSync(join(tmpdir(), "no-name-rollback-"));
    try {
      const path = join(dir, "studyos.db");
      const bytes = () => Buffer.concat([readFileSync(path), existsSync(`${path}-wal`) ? readFileSync(`${path}-wal`) : Buffer.alloc(0)]);
      const left = () => { const b = bytes(); return ["RB-NAME-", "RB-PHOTO-"].filter((m) => b.includes(m)); };
      // The first start of this version: migration 066, then the rebuild, which records that it ran.
      const first = openDb(path);
      expect(vacuumOnce(first, path, { log: () => undefined, now: new Date("2026-12-07T01:00:00Z") })).toBe("done");
      expect(maintenanceDone(first, VACUUM_MARK)).toBe(true);
      first.close();

      // update.sh's roll-back puts the older code back: a plain connection (no secure_delete), which
      // asks Google for the profile scope and writes the name and picture address at every sign-in
      // (its findOrCreateUser, both statements as they were).
      const old = new Database(path);
      old.pragma("journal_mode = WAL");
      expect(old.pragma("secure_delete", { simple: true })).toBe(0);
      const create = old.prepare(`INSERT INTO users (id, email, name, avatar_url, google_id, referral_code, created_at, last_login_at)
                                  VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`);
      const signIn = old.prepare("UPDATE users SET name = ?, avatar_url = ?, google_id = COALESCE(google_id, ?), last_login_at = datetime('now') WHERE id = ?");
      for (let i = 0; i < 60; i++) create.run(`rb-${i}`, `rb${i}@example.com`, `RB-NAME-${i}-v0`, `https://lh3.googleusercontent.com/a/RB-PHOTO-${i}-v0`, `g-rb-${i}`, `rb${i}`);
      for (let v = 1; v <= 3; v++) {
        for (let i = 0; i < 60; i++) signIn.run(`RB-NAME-${i}-v${v}${"x".repeat(v * 9)}`, `https://lh3.googleusercontent.com/a/RB-PHOTO-${i}-v${v}${"y".repeat(v * 9)}`, `g-rb-${i}`, `rb-${i}`);
      }
      old.pragma("wal_checkpoint(TRUNCATE)");
      // The triggers emptied every value, and removed the rebuild's mark.
      expect(old.prepare("SELECT COUNT(*) FROM users WHERE COALESCE(name, '') <> '' OR COALESCE(avatar_url, '') <> ''").pluck().get()).toBe(0);
      expect(old.prepare("SELECT COUNT(*) FROM settings WHERE key = 'maintenance:' || ?").pluck().get(VACUUM_MARK)).toBe(0);
      old.close();
      // Control: without secure_delete the emptied text is still in the file (what the rebuild is for).
      expect(left().length).toBeGreaterThan(0);

      // The next start of this version (the deploy again): no migration left to run, but the rebuild runs again.
      const db2 = openDb(path);
      expect(maintenanceDone(db2, VACUUM_MARK)).toBe(false);
      expect(vacuumOnce(db2, path, { log: () => undefined, now: new Date("2026-12-08T01:00:00Z") })).toBe("done");
      checkpointTruncate(db2);
      expect(left()).toEqual([]);
      expect(db2.prepare("SELECT COUNT(*) FROM users WHERE email LIKE 'rb%@example.com' AND google_id LIKE 'g-rb-%'").pluck().get()).toBe(60);
      for (const f of readdirSync(join(dir, "backups"))) {
        const copy = readFileSync(join(dir, "backups", f));
        expect(["RB-NAME-", "RB-PHOTO-"].filter((m) => copy.includes(m)), f).toEqual([]);
      }
      db2.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("the app shows her email, never a Google picture", () => {
  const TEXT = /\.(tsx?|jsx?|mjs|html|css|json|webmanifest|swift|plist|java|kt|xml)$/;
  const walk = (rel: string): string[] => {
    const dir = repo(rel);
    if (!existsSync(dir)) return [];
    return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? (e.name === "node_modules" || e.name === "build" || e.name === "dist" ? [] : walk(`${rel}/${e.name}`)) : TEXT.test(e.name) ? [`${rel}/${e.name}`] : []);
  };
  const clientFiles = [...walk("client/src"), ...walk("client/public"), "client/index.html"];
  const appFiles = [...walk("native/ios/App/App"), ...walk("native/android/app/src/main")];

  it("no page or app file loads anything from Google's picture servers", () => {
    expect(clientFiles.length).toBeGreaterThan(50);
    for (const f of [...clientFiles, ...appFiles]) expect(read(f), f).not.toMatch(/googleusercontent|ggpht\.com/i);
  });

  it("no client source reads the old name or picture fields", () => {
    for (const f of walk("client/src")) {
      const text = read(f);
      expect(text, f).not.toMatch(/avatar|displayName|\bphotoURL\b/i);
      expect(code(text), f).not.toMatch(/\b(account|user|u|me)\??\.name\b/);
    }
    const app = read("client/src/App.tsx");
    const userType = app.slice(app.indexOf("type User = {"), app.indexOf("};", app.indexOf("type User = {")));
    expect(userType).not.toMatch(/\bname\b\s*:/);
    const account = read("client/src/components/Account.tsx");
    expect(account).toMatch(/export type Account = \{ id: string; email: string \};/);
    expect(code(account)).not.toMatch(/<img\b/);
    expect(account).toContain("accountInitial(account)");
    expect(account).toContain("const who = accountEmail(account);");
  });

  it("the account button's letter, its label and the menu come from the email, even in an answer that still has a name and a picture", () => {
    const cached = { id: "u1", email: "somchai.k@example.com", name: "Old Name", avatar_url: PHOTO, plan: "free" };
    expect(accountInitial(cached)).toBe("S");
    expect(accountEmail(cached)).toBe("somchai.k@example.com");
    expect(accountInitial({ email: "  ann@example.com" })).toBe("A");
    expect(accountInitial({ email: "6512345678@rumail.ru.ac.th" })).toBe("6");
    expect(accountInitial(null)).toBe("?");
    expect(accountInitial({ name: "Old Name" })).toBe("?");
    expect(accountEmail({ name: "Old Name", avatar_url: PHOTO })).toBe("");
  });

  it("the dev login has no name box, and no script sends a name to it", () => {
    expect(read("client/src/screens/Login.tsx")).not.toMatch(/name_optional|devName/);
    expect(read("client/src/i18n.tsx")).not.toMatch(/"auth\.name_optional"/);
    for (const f of [...walk("scripts"), ...walk("native/scripts")]) {
      for (const line of read(f).split("\n").filter((l) => l.includes("dev-login"))) expect(line, f).not.toMatch(/\bname\s*:/);
    }
  });
});
