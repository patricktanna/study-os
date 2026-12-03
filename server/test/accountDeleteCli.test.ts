/**
 * The owner's tool for a deletion asked for by email (server/src/deleteAccountCli.ts): it asks for
 * the address again, deletes every account with that address (capitals ignored), prints counts
 * and never content, and refuses a database the server has not updated.
 */
import { describe, it, expect } from "vitest";
import { existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "delete-cli-"));
const uploads = join(root, "uploads");
mkdirSync(uploads);
process.env.UPLOAD_DIR = uploads;
process.env.ALLOWED_EMAILS = "someone@example.com, other@example.com";
process.env.SHARED_LECTURE_USERS = "";

const { openDb } = await import("../src/db.js");
const { seedDatabase } = await import("../src/seed.js");
const { findOrCreateUser } = await import("../src/auth.js");
const { runDeleteAccount } = await import("../src/deleteAccountCli.js");
const { studentData } = await import("./helpers/studentData.js");

const db = openDb(":memory:");
seedDatabase(db, { reset: false });
const data = studentData(db, uploads);
data.shared();
const A = findOrCreateUser(db, { email: "Someone@Example.com" });
// An older account that differs only in capitals (made before addresses were matched that way).
db.prepare("INSERT INTO users (id, email, created_at) VALUES ('older-case-variant', 'someone@example.com', '2026-11-01T00:00:00.000Z')").run();
const B = findOrCreateUser(db, { email: "other@example.com" });
data.fill(A, "a", "CLI-PRIVATE-NOTE-TEXT");
data.fill(B, "b");

const run = async (email: string, typed: string) => {
  const lines: string[] = [];
  const code = await runDeleteAccount({ db, email, ask: async () => typed, print: (l) => lines.push(l), uploadDir: uploads });
  return { code, out: lines.join("\n") };
};
const exists = (id: string) => !!db.prepare("SELECT 1 FROM users WHERE id = ?").get(id);

describe("deleting an account asked for by email", () => {
  it("deletes nothing when the address typed again does not match", async () => {
    const { code, out } = await run("someone@example.com", "someone@example.org");
    expect(code).toBe(1);
    expect(out).toContain("Nothing deleted.");
    expect(exists(A) && exists("older-case-variant")).toBe(true);
  });

  it("refuses a database the server has not updated, and deletes nothing", async () => {
    const last = (db.prepare("SELECT name FROM _migrations ORDER BY name DESC LIMIT 1").get() as { name: string }).name;
    const at = (db.prepare("SELECT applied_at FROM _migrations WHERE name = ?").get(last) as { applied_at: string }).applied_at;
    db.prepare("DELETE FROM _migrations WHERE name = ?").run(last);
    try {
      const { code, out } = await run("someone@example.com", "someone@example.com");
      expect(code).toBe(1);
      expect(out).toMatch(/update the server first/);
      expect(exists(A)).toBe(true);
    } finally {
      db.prepare("INSERT INTO _migrations (name, applied_at) VALUES (?, ?)").run(last, at);
    }
  });

  it("deletes every account with the address, whatever its capitals, and their files; prints no content", async () => {
    const { code, out } = await run("SOMEONE@example.com", "someone@EXAMPLE.com");
    expect(code).toBe(0);
    expect(out).toContain("2 account(s) use this address");
    expect(out).toContain("Deleted 2 account(s)");
    expect(exists(A)).toBe(false);
    expect(exists("older-case-variant")).toBe(false);
    expect(exists(B)).toBe(true);
    for (const f of ["a-photo.jpg", "a-doc.pdf", "a-page.jpg"]) expect(existsSync(join(uploads, f)), f).toBe(false);
    expect(existsSync(join(uploads, "b-photo.jpg"))).toBe(true);
    // Counts only: never her note's text or title.
    expect(out).not.toContain("CLI-PRIVATE-NOTE-TEXT");
    expect(out).not.toContain("note a");
    // It says what it cannot do itself: the address is still on the invite list.
    expect(out).toContain("ALLOWED_EMAILS");
    // ...and the testers' lists outside the app, which the delete page promises to clear.
    expect(out).toMatch(/TestFlight, the Play Console testers and the Google project's test users/);
    expect(out).not.toContain("other@example.com");
  });

  it("says so when no account has the address", async () => {
    expect((await run("nobody@example.com", "nobody@example.com")).out).toContain("No account uses this address");
  });
});
