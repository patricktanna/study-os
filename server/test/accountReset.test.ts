/**
 * Reset account (server/src/accountReset.ts): every row she made or chose is gone, her sign-in
 * stays, another student's rows and shared data are untouched, and her uploaded files are removed
 * from the upload folder only.
 *
 * The tables are read from the database itself: a table with a `user_id` that the fill
 * (helpers/studentData.ts, shared with accountDelete.test.ts) leaves empty, or any new table the
 * fill does not reach and that is not listed as shared, fails the test, so a new user-owned table
 * cannot be forgotten by the reset.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "account-reset-"));
const uploads = join(root, "uploads");
mkdirSync(uploads);
mkdirSync(join(root, "elsewhere"));
process.env.UPLOAD_DIR = uploads;

const express = (await import("express")).default;
const { openDb } = await import("../src/db.js");
const { seedDatabase } = await import("../src/seed.js");
const { findOrCreateUser } = await import("../src/auth.js");
const { createAccountResetRouter, KEPT_ON_RESET } = await import("../src/accountReset.js");
const { studentData, SHARED } = await import("./helpers/studentData.js");

type DB = ReturnType<typeof openDb>;
let db: DB, server: Server, base = "", as = "";
let A = "", B = "";
let data: ReturnType<typeof studentData>;
const tables = () => data.tables();
const withUserId = () => data.withUserId();
const rowsOf = (t: string, u: string) => data.rowsOf(t, u);
const counts = () => data.counts();

let before: Record<string, number>, filled: Record<string, number>;
beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  A = findOrCreateUser(db, { email: "a@example.com", googleId: "google-a" });
  B = findOrCreateUser(db, { email: "b@example.com" });
  db.prepare("INSERT INTO sessions (sid, data, expires) VALUES ('sid-a', ?, ?)").run(JSON.stringify({ passport: { user: A } }), Date.now() + 86_400_000);
  writeFileSync(join(root, "elsewhere", "outside.jpg"), "keep me");
  data = studentData(db, uploads);
  data.shared();
  data.fill(B, "b");
  before = counts();
  data.fill(A, "a");
  filled = counts();
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: { id: string } }).user = { id: as }; next(); });
  app.use("/api", createAccountResetRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => server?.close());

const reset = (body: unknown) => fetch(`${base}/account/reset`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

describe("the fill reaches every student table", () => {
  it("puts a row for her in every table with a user_id", () => {
    const empty = withUserId().filter((t) => rowsOf(t, A) === 0);
    expect(empty).toEqual([]);
  });
  it("adds rows to every table that is not shared (a new table must be added here and to the reset)", () => {
    const untouched = tables().filter((t) => filled[t] === before[t] && !SHARED.has(t));
    // Her profile and notification rows exist from sign-up: the fill changes them instead.
    expect(untouched.sort()).toEqual(["notification_settings", "user_profiles"]);
  });
  it("lists only real tables with a user_id as kept", () => {
    for (const t of Object.keys(KEPT_ON_RESET)) expect(withUserId()).toContain(t);
  });
});

describe("resetting the account", () => {
  it("needs the confirmation in the request", async () => {
    as = A;
    expect((await reset({})).status).toBe(400);
    expect(rowsOf("notes", A)).toBe(1);
  });

  it("empties every table of hers, leaves the other student's rows, and starts her again", async () => {
    as = A;
    const r = await reset({ confirm: true });
    expect(r.status).toBe(200);
    const after = counts();
    for (const t of withUserId()) {
      if (t in KEPT_ON_RESET) expect(rowsOf(t, A), t).toBe(1);
      else if (t === "user_profiles" || t === "notification_settings") expect(rowsOf(t, A), t).toBe(1);
      else expect(rowsOf(t, A), t).toBe(0);
    }
    // Every table is back to what it held before her rows went in: no child row of hers is left,
    // and nothing of the other student's or shared went. Kept tables keep hers; the feed's address is revoked.
    for (const t of tables()) {
      const expected = t in KEPT_ON_RESET ? filled[t] : t === "calendar_feeds_revoked" ? before[t] + 1 : before[t];
      expect(after[t], t).toBe(expected);
    }
    for (const t of withUserId()) expect(rowsOf(t, B), t).toBeGreaterThan(0);
  });

  it("gives her a profile of a brand-new account, so onboarding starts again", () => {
    const fresh = findOrCreateUser(db, { email: "new@example.com" });
    const profile = (u: string) => db.prepare("SELECT faculty_id, program_id, entry_year, target_years, onboarded, entry_term, university_id, trail_target, trail_summers, trail_max, term_reviewed, ui_lang FROM user_profiles WHERE user_id = ?").get(u);
    const notify = (u: string) => db.prepare("SELECT daily_schedule, before_class, before_class_min, exam_reminder, review_reminder, morning_time, push_token FROM notification_settings WHERE user_id = ?").get(u);
    expect(profile(A)).toEqual(profile(fresh));
    expect((profile(A) as { onboarded: number }).onboarded).toBe(0);
    expect(notify(A)).toEqual(notify(fresh));
  });

  it("keeps her sign-in: the same users row, Google link and session", () => {
    expect(db.prepare("SELECT email, google_id FROM users WHERE id = ?").get(A)).toEqual({ email: "a@example.com", google_id: "google-a" });
    expect(db.prepare("SELECT sid FROM sessions WHERE sid = 'sid-a'").get()).toEqual({ sid: "sid-a" });
  });

  it("revokes her calendar address the way Turn off does", () => {
    const hashes = db.prepare("SELECT token_hash FROM calendar_feeds_revoked").all() as { token_hash: string }[];
    expect(hashes.length).toBe(1);
    expect(db.prepare("SELECT 1 FROM calendar_feeds WHERE user_id = ?").get(B)).toBeTruthy();
  });

  it("removes her uploaded files from the upload folder only, and keeps files another note uses", () => {
    for (const f of ["a-photo.jpg", "a-doc.pdf", "a-page.jpg"]) expect(existsSync(join(uploads, f)), f).toBe(false);
    for (const f of ["b-photo.jpg", "b-doc.pdf", "b-page.jpg", "both.jpg"]) expect(existsSync(join(uploads, f)), f).toBe(true);
    expect(existsSync(join(root, "elsewhere", "outside.jpg"))).toBe(true);
  });

  it("can be done again on an account that is already new", async () => {
    as = A;
    expect((await reset({ confirm: true })).status).toBe(200);
    expect(rowsOf("user_profiles", A)).toBe(1);
  });
});
