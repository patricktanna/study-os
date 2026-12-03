/**
 * The database file keeps nothing that was deleted (owner 2026-12-02, decision 4(d)):
 * secure_delete is on for every connection openDb makes, and a one-time VACUUM (dbMaintenance.ts)
 * rebuilds the file so rows deleted BEFORE that leave it too, with a checked copy in backups/
 * first. Each byte test has a control that shows the leftover IS visible without the fix.
 */
import { describe, it, expect } from "vitest";
import Database from "better-sqlite3";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb, checkpointTruncate, maintenanceRecord } from "../src/db.js";
import { vacuumOnce, VACUUM_MARK } from "../src/dbMaintenance.js";
import { runHourly } from "../src/retention.js";

const MARKER = "PRIVATE-MARKER-7c1e0d";
const bytes = (path: string) => Buffer.concat([readFileSync(path), existsSync(`${path}-wal`) ? readFileSync(`${path}-wal`) : Buffer.alloc(0)]);
const quiet = () => undefined;

/** A note with the marker among 50 others, then deleted. */
function deleteAMarkedNote(db: Database.Database, user: string) {
  const add = db.prepare("INSERT INTO notes (user_id, created_at, raw_text) VALUES (?, datetime('now'), ?)");
  for (let i = 0; i < 25; i++) add.run(user, `other note ${i} `.repeat(20));
  const id = add.run(user, `${MARKER} `.repeat(20)).lastInsertRowid;
  for (let i = 25; i < 50; i++) add.run(user, `other note ${i} `.repeat(20));
  db.pragma("wal_checkpoint(TRUNCATE)");
  db.prepare("DELETE FROM notes WHERE id = ?").run(id);
  db.pragma("wal_checkpoint(TRUNCATE)");
}

describe("secure_delete", () => {
  it("is on for every database openDb opens", () => {
    const db = openDb(":memory:");
    expect(db.pragma("secure_delete", { simple: true })).toBe(1);
    db.close();
  });

  it("a deleted row leaves no bytes in the file (and without it, it would)", () => {
    const dir = mkdtempSync(join(tmpdir(), "secure-delete-"));
    try {
      const on = openDb(join(dir, "on.db"));
      const user = (on.prepare("INSERT INTO users (id, email, created_at) VALUES ('u1', 'u@example.test', datetime('now')) RETURNING id").get() as { id: string }).id;
      deleteAMarkedNote(on, user);
      expect(bytes(join(dir, "on.db")).includes(MARKER)).toBe(false);
      on.close();

      // Control: the same with a plain connection (secure_delete off), as before this change.
      const plainPath = join(dir, "off.db");
      openDb(plainPath).close(); // tables
      const off = new Database(plainPath);
      off.pragma("journal_mode = WAL");
      expect(off.pragma("secure_delete", { simple: true })).toBe(0);
      off.prepare("INSERT INTO users (id, email, created_at) VALUES ('u1', 'u@example.test', datetime('now'))").run();
      deleteAMarkedNote(off, "u1");
      expect(bytes(plainPath).includes(MARKER)).toBe(true);
      off.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("the one-time VACUUM", () => {
  /** A database whose file still holds a row deleted before secure_delete was on. */
  function oldDatabase(dir: string) {
    const path = join(dir, "studyos.db");
    openDb(path).close();
    const before = new Database(path);
    before.pragma("journal_mode = WAL");
    before.prepare("INSERT INTO users (id, email, created_at) VALUES ('u1', 'u@example.test', datetime('now'))").run();
    deleteAMarkedNote(before, "u1");
    before.close();
    expect(bytes(path).includes(MARKER)).toBe(true); // the leftover is really there
    return path;
  }

  it("rebuilds the file once, after a checked copy in backups/, keeping every row and its order", () => {
    const dir = mkdtempSync(join(tmpdir(), "vacuum-"));
    try {
      const path = oldDatabase(dir);
      const db = openDb(path);
      const counts = () => Object.fromEntries((db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").pluck().all() as string[])
        .map((t) => [t, (db.prepare(`SELECT COUNT(*) n FROM "${t}"`).get() as { n: number }).n]));
      const programs = db.prepare("SELECT id FROM programs ORDER BY rowid").pluck().all();
      const before = counts();
      const lines: string[] = [];

      expect(vacuumOnce(db, path, { log: (l) => lines.push(l) })).toBe("done");
      expect(lines.join("\n")).toMatch(/one-time database clean-up done: .* check ok/);
      expect(bytes(path).includes(MARKER)).toBe(false);
      const after = counts();
      delete after.settings; delete before.settings; // the record that it ran
      expect(after).toEqual(before);
      expect(db.prepare("SELECT id FROM programs ORDER BY rowid").pluck().all()).toEqual(programs);
      expect(maintenanceRecord(db, VACUUM_MARK)).toMatchObject({ quick_check: "ok" });

      const copies = readdirSync(join(dir, "backups"));
      expect(copies).toHaveLength(1);
      expect(copies[0]).toMatch(/^before-vacuum-.+\.db$/); // no "studyos-" prefix: deleted at 14 days like any file there
      const copy = new Database(join(dir, "backups", copies[0]), { readonly: true });
      expect(copy.pragma("quick_check", { simple: true })).toBe("ok");
      expect((copy.prepare("SELECT COUNT(*) n FROM notes").get() as { n: number }).n).toBe(before.notes);
      copy.close();
      expect(readFileSync(join(dir, "backups", copies[0])).includes(MARKER)).toBe(false);

      expect(vacuumOnce(db, path, { log: quiet })).toBe("already");
      expect(readdirSync(join(dir, "backups"))).toHaveLength(1);
      checkpointTruncate(db);
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("changes nothing without room, when the database is busy, or for a database in memory", () => {
    const dir = mkdtempSync(join(tmpdir(), "vacuum-full-"));
    try {
      const path = oldDatabase(dir);
      const db = openDb(path);
      const lines: string[] = [];
      expect(vacuumOnce(db, path, { freeBytes: () => 0, log: (l) => lines.push(l) })).toBe("no-space");
      expect(lines.join("\n")).toMatch(/skipped: 0 MB free/);
      expect(maintenanceRecord(db, VACUUM_MARK)).toBeNull();
      expect(existsSync(join(dir, "backups"))).toBe(false);
      // Busy (a read still running on the connection): it says so and never throws, so the server still starts.
      const reading = db.prepare("SELECT id FROM programs").iterate();
      reading.next();
      expect(vacuumOnce(db, path, { log: (l) => lines.push(l) })).toBe("failed");
      expect(lines.join("\n")).toMatch(/one-time database clean-up failed .* it is tried again within the hour and at the next start/);
      expect(maintenanceRecord(db, VACUUM_MARK)).toBeNull();
      expect(existsSync(join(dir, "backups")) ? readdirSync(join(dir, "backups")) : []).toEqual([]);
      reading.return?.();
      // The rebuild itself fails AFTER the checked copy was made (a disk error): the copy of a
      // rebuild that did not happen is not kept, so hourly tries cannot fill the disk.
      const failing = new Proxy(db, {
        get(target, key) {
          if (key === "exec") return (sql: string) => { if (sql === "VACUUM") throw new Error("disk I/O error"); return target.exec(sql); };
          const value = Reflect.get(target, key);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      expect(vacuumOnce(failing, path, { log: (l) => lines.push(l) })).toBe("failed");
      expect(lines.at(-1)).toMatch(/failed \(disk I\/O error\)/);
      expect(existsSync(join(dir, "backups"))).toBe(true); // the copy was made, then removed
      expect(readdirSync(join(dir, "backups"))).toEqual([]);
      expect(maintenanceRecord(db, VACUUM_MARK)).toBeNull();
      expect(bytes(path).includes(MARKER)).toBe(true); // nothing changed
      db.close();
      const memory = openDb(":memory:");
      expect(vacuumOnce(memory, ":memory:", { log: quiet })).toBe("in-memory");
      memory.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("if it could not run at start, the hourly run does it, without a restart", async () => {
    const dir = mkdtempSync(join(tmpdir(), "vacuum-hourly-"));
    const log = console.log;
    console.log = quiet; // the retention line and the clean-up's own line
    try {
      const path = oldDatabase(dir);
      const db = openDb(path);
      expect(vacuumOnce(db, path, { freeBytes: () => 0, log: quiet })).toBe("no-space"); // the start
      // Still no room an hour later: nothing changes, nothing is left in backups/.
      await runHourly(db, { dbPath: path, freeBytes: () => 0 });
      expect(maintenanceRecord(db, VACUUM_MARK)).toBeNull();
      expect(bytes(path).includes(MARKER)).toBe(true);
      // Room again: the next hourly run rebuilds the file.
      await runHourly(db, { dbPath: path });
      expect(maintenanceRecord(db, VACUUM_MARK)).toMatchObject({ quick_check: "ok" });
      checkpointTruncate(db);
      expect(bytes(path).includes(MARKER)).toBe(false);
      expect(readdirSync(join(dir, "backups")).filter((f) => f.startsWith("before-vacuum-"))).toHaveLength(1);
      // Once done, an hourly run does not rebuild it again.
      await runHourly(db, { dbPath: path });
      expect(readdirSync(join(dir, "backups")).filter((f) => f.startsWith("before-vacuum-"))).toHaveLength(1);
      db.close();
      // It is the hourly run production schedules.
      const retention = readFileSync(new URL("../src/retention.ts", import.meta.url), "utf8");
      expect(retention).toMatch(/try \{ if \(checking\) await checking; await runHourly\(db, jobs\); \}/);
      const hourly = retention.slice(retention.indexOf("export async function runHourly"));
      expect(hourly.slice(0, hourly.indexOf("return runRetention(db, opts);"))).toMatch(/vacuumOnce\(db, opts\.dbPath/);
    } finally {
      console.log = log;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
