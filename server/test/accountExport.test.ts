/**
 * A full copy of her data (server/src/accountExport.ts, exportAccountCli.ts; privacy policy section
 * 7, PDPA s.30 and s.31): every row Delete account would remove is in the copy (so a table added
 * later cannot be missed), her results come through results.ts, her files are copied beside the
 * JSON, the session ids are not in it, and nothing of another student is.
 */
import { describe, it, expect } from "vitest";
import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "account-export-"));
const uploads = join(root, "uploads");
mkdirSync(uploads);
process.env.UPLOAD_DIR = uploads;
process.env.ALLOWED_EMAILS = "";

const { openDb } = await import("../src/db.js");
const { seedDatabase } = await import("../src/seed.js");
const { findOrCreateUser } = await import("../src/auth.js");
const { deleteAccountRows } = await import("../src/accountDelete.js");
const { exportAccount } = await import("../src/accountExport.js");
const { runExportAccount, EXPORT_FILE } = await import("../src/exportAccountCli.js");
const { studentData } = await import("./helpers/studentData.js");

const db = openDb(":memory:");
seedDatabase(db, { reset: false });
const data = studentData(db, uploads);
data.shared();
const A = findOrCreateUser(db, { email: "Ada.Export@example.com" });
const B = findOrCreateUser(db, { email: "other@example.com" });
data.fill(A, "a", "MARKER-ADA-EXPORT-4417");
data.fill(B, "b", "MARKER-OTHER-STUDENT-9902");
// A sign-in of hers: its id is a secret and must not be in the copy.
db.prepare("INSERT INTO sessions (sid, data, expires) VALUES ('SECRET-SESSION-ID-ADA', ?, ?)").run(JSON.stringify({ passport: { user: A } }), Date.now() + 86_400_000);

describe("a copy of her data", () => {
  const copy = exportAccount(db, A);
  const text = JSON.stringify(copy);

  it("holds every row Delete account would remove, table by table (read from the database itself)", () => {
    const before = data.counts();
    const twin = new Database(db.serialize());
    twin.pragma("foreign_keys = ON");
    deleteAccountRows(twin, A);
    const removed = Object.fromEntries(Object.entries(before).flatMap(([t, n]) => {
      const left = (twin.prepare(`SELECT COUNT(*) FROM "${t}"`).pluck().get() as number);
      return left < n ? [[t, n - left]] : [];
    }));
    twin.close();
    expect(Object.keys(removed).length).toBeGreaterThan(30); // the fill reaches every table a student fills
    for (const [t, n] of Object.entries(removed)) {
      if (t === "users") continue; // her account: copy.account
      if (t === "sessions") { expect(copy.sign_ins, t).toHaveLength(n); continue; }
      if (t === "enrollments" || t === "passed_courses") { expect(copy.results[t], t).toHaveLength(n); continue; }
      expect(copy.tables[t]?.length ?? 0, `${t}: ${n} row(s) of hers are deleted with her account but missing from her copy`).toBe(n);
    }
    // ai_usage is unlinked by Delete (not deleted): a row still linked to her is in the copy too.
    expect(copy.tables.ai_usage).toHaveLength(1);
  });

  it("holds every table with a user_id where she has rows", () => {
    for (const t of data.withUserId()) {
      const n = data.rowsOf(t, A);
      if (!n) continue;
      const got = t === "enrollments" || t === "passed_courses" ? copy.results[t].length : copy.tables[t]?.length ?? 0;
      expect(got, t).toBe(n);
    }
  });

  it("is hers only: her account, her text, her files; nothing of the other student; no session id", () => {
    expect(copy.account).toMatchObject({ id: A, email: "Ada.Export@example.com" });
    // No name or picture address is kept (owner 2026-12-02), so the copy has neither key.
    expect(Object.keys(copy.account)).not.toContain("name");
    expect(Object.keys(copy.account)).not.toContain("avatar_url");
    expect(text).toContain("MARKER-ADA-EXPORT-4417");
    expect(text).not.toContain("MARKER-OTHER-STUDENT-9902");
    expect(text).not.toContain(B);
    expect(text).not.toContain("other@example.com");
    expect(text).not.toContain("SECRET-SESSION-ID-ADA");
    expect(copy.sign_ins).toHaveLength(1);
    expect(copy.files).toEqual(expect.arrayContaining(["a-photo.jpg", "a-doc.pdf", "a-page.jpg", "both.jpg"]));
    expect(copy.files).not.toContain("b-photo.jpg");
    // A BLOB (the ink of a lecture mark) travels as base64.
    expect(copy.tables.lecture_annotations?.[0]?.png).toEqual({ base64: Buffer.from([0]).toString("base64") });
  });
});

describe("the owner's tool for a request by email", () => {
  const run = async (email: string, outDir: string) => {
    const lines: string[] = [];
    const code = await runExportAccount({ db, email, outDir, uploadDir: uploads, print: (l) => lines.push(l) });
    return { code, out: lines.join("\n") };
  };

  it("writes the JSON and her files into a new folder only the owner can read, and prints no content", async () => {
    const out = join(root, "export-ada");
    const { code, out: printed } = await run("ADA.export@example.com", out);
    expect(code).toBe(0);
    const file = JSON.parse(readFileSync(join(out, EXPORT_FILE), "utf8")) as { accounts: { account: { id: string } }[] };
    expect(file.accounts.map((a) => a.account.id)).toEqual([A]);
    expect(readdirSync(join(out, "files")).sort()).toEqual(["a-doc.pdf", "a-page.jpg", "a-photo.jpg", "both.jpg"]);
    expect(statSync(join(out, EXPORT_FILE)).mode & 0o077).toBe(0);
    expect(statSync(join(out, "files")).mode & 0o077).toBe(0);
    expect(printed).not.toContain("MARKER-ADA-EXPORT-4417");
    expect(printed).toMatch(/within 30 days/);
    expect(printed).toMatch(/then delete the folder/);
  });

  it("never writes into a folder that already holds something, and says so when no account has the address", async () => {
    const used = join(root, "used");
    mkdirSync(used);
    writeFileSync(join(used, "keep.txt"), "x");
    expect((await run("ada.export@example.com", used)).code).toBe(1);
    expect(existsSync(join(used, EXPORT_FILE))).toBe(false);
    const none = await run("nobody@example.com", join(root, "none"));
    expect(none.out).toContain("No account uses this address");
    expect(existsSync(join(root, "none"))).toBe(false);
  });

  it("is listed as an npm script beside delete-account", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { scripts: Record<string, string> };
    expect(pkg.scripts["export-account"]).toBe("tsx src/exportAccountCli.ts");
  });
});
