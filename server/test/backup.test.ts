import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, rmSync, existsSync, readdirSync, mkdirSync, writeFileSync, readFileSync, utimesSync, lutimesSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { filesToPrune, backupNow, backupsAhead, pruneBackups } from "../src/backup.js";

describe("Phase 9 — backup pruning", () => {
  it("keeps the newest N and marks the rest for deletion", () => {
    const files = [
      "studyos-2026-09-01.db",
      "studyos-2026-09-02.db",
      "studyos-2026-09-03.db",
      "other.txt",
    ];
    expect(filesToPrune(files, 2)).toEqual(["studyos-2026-09-01.db"]);
    expect(filesToPrune(files, 14)).toEqual([]);
  });

  it("ignores non-backup files", () => {
    expect(filesToPrune(["notes.md", "studyos.db-wal"], 1)).toEqual([]);
  });
});

describe("Phase 9 — backupNow", () => {
  let dir: string;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("writes a dated copy into a backups/ folder", async () => {
    dir = mkdtempSync(join(tmpdir(), "studyos-bak-"));
    const dbPath = join(dir, "studyos.db");
    const db = new Database(dbPath);
    db.exec("CREATE TABLE t (x); INSERT INTO t VALUES (1);");

    const dest = await backupNow(db, dbPath);
    expect(existsSync(dest)).toBe(true);
    const files = readdirSync(join(dir, "backups"));
    expect(files.some((f) => f.startsWith("studyos-") && f.endsWith(".db"))).toBe(true);
    db.close();
  });

  it("copies only the live rows: nothing deleted earlier and still in the file's free space (a name cleared by migration 066, a note deleted before secure_delete)", async () => {
    dir = mkdtempSync(join(tmpdir(), "studyos-bak-free-"));
    const dbPath = join(dir, "studyos.db");
    // A plain connection (secure_delete off), as before the privacy update and as an older version
    // put back by a roll-back: deleted text stays in the file until it is rebuilt.
    const db = new Database(dbPath);
    db.pragma("journal_mode = WAL");
    expect(db.pragma("secure_delete", { simple: true })).toBe(0);
    db.exec("CREATE TABLE t (x TEXT)");
    const add = db.prepare("INSERT INTO t VALUES (?)");
    for (let i = 0; i < 200; i++) add.run(`${i % 2 ? "LEFTOVER-MARKER" : "kept-row"}-${i}-${"x".repeat(200)}`);
    db.exec("DELETE FROM t WHERE x LIKE 'LEFTOVER-MARKER%'");
    db.pragma("wal_checkpoint(TRUNCATE)");
    expect(readFileSync(dbPath).includes("LEFTOVER-MARKER")).toBe(true); // control: the live file does hold it

    const dest = await backupNow(db, dbPath);
    expect(readFileSync(dest).includes("LEFTOVER-MARKER")).toBe(false);
    const copy = new Database(dest, { readonly: true });
    expect(copy.prepare("SELECT COUNT(*) FROM t").pluck().get()).toBe(100);
    expect(copy.pragma("quick_check", { simple: true })).toBe("ok");
    copy.close();
    // A second backup the same day replaces the first, and leaves no temporary file.
    add.run("added-later");
    expect(await backupNow(db, dbPath)).toBe(dest);
    const again = new Database(dest, { readonly: true });
    expect(again.prepare("SELECT COUNT(*) FROM t").pluck().get()).toBe(101);
    again.close();
    expect(readdirSync(join(dir, "backups"))).toEqual([dest.slice(join(dir, "backups").length + 1)]);
    db.close();
  });
});

describe("backups are kept 14 days at most (owner 2026-12-02, decision 9)", () => {
  const DAY = 86_400_000;
  const now = Date.now();
  const age = (path: string, days: number) => { const t = new Date(now - days * DAY); utimesSync(path, t, t); };
  const dated = (days: number) => `studyos-${new Date(now - days * DAY).toISOString().slice(0, 10)}.db`;
  const setup = () => {
    const data = mkdtempSync(join(tmpdir(), "studyos-prune-"));
    const backups = join(data, "backups");
    mkdirSync(backups);
    return { data, backups };
  };

  it("deletes every file 14 days old or older, whatever its name, inside folders too", () => {
    const { backups } = setup();
    mkdirSync(join(backups, "old"));
    const files: Record<string, number> = { "before-import.db": 20, "pre-vacuum.sqlite": 15, "old/nested.db": 30, [dated(14)]: 14, "notes.txt": 1 };
    for (let d = 0; d <= 13; d++) files[dated(d)] = d;
    for (const [f, days] of Object.entries(files)) { writeFileSync(join(backups, f), "x"); age(join(backups, f), days); }
    const gone = pruneBackups(backups, now).map((p) => p.slice(backups.length + 1)).sort();
    expect(gone).toEqual(["before-import.db", "old/nested.db", "pre-vacuum.sqlite", dated(14)].sort());
    expect(readdirSync(backups).filter((f) => f.startsWith("studyos-")).length).toBe(14);
    expect(existsSync(join(backups, "notes.txt"))).toBe(true);
    expect(existsSync(join(backups, "old"))).toBe(true); // folders stay
  });

  it("keeps only the newest 14 daily copies, even when all are recent", () => {
    const { backups } = setup();
    for (let d = 0; d < 20; d++) writeFileSync(join(backups, dated(d)), "x");
    pruneBackups(backups, now);
    expect(readdirSync(backups).sort()).toEqual(Array.from({ length: 14 }, (_, d) => dated(d)).sort());
  });

  it("never deletes the live database or anything outside the backups folder; a link goes as a link", () => {
    const { data, backups } = setup();
    const live = join(data, "studyos.db");
    for (const f of [live, `${live}-wal`, join(data, "other.db")]) { writeFileSync(f, "live"); age(f, 30); }
    symlinkSync(live, join(backups, "link-to-live.db"));
    const t = new Date(now - 30 * DAY);
    lutimesSync(join(backups, "link-to-live.db"), t, t);
    pruneBackups(backups, now, live);
    expect(existsSync(join(backups, "link-to-live.db"))).toBe(false);
    for (const f of [live, `${live}-wal`, join(data, "other.db")]) expect(readFileSync(f, "utf8"), f).toBe("live");
    // Even the live database itself, if it were inside the backups folder, is never deleted.
    const inside = join(backups, "live-inside.db");
    for (const f of [inside, `${inside}-wal`, `${inside}-shm`]) { writeFileSync(f, "live"); age(f, 30); }
    pruneBackups(backups, now, inside);
    for (const f of [inside, `${inside}-wal`, `${inside}-shm`]) expect(existsSync(f), f).toBe(true);
  });

  it("with the clock checked, deletes what was made while it was ahead: a file changed over an hour ahead, a daily copy named after today in Bangkok", () => {
    const { backups } = setup();
    const bangkok = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
    const named = (ms: number) => `studyos-${bangkok(ms)}.db`;
    const ahead = (path: string, ms: number) => { const t = new Date(now + ms); utimesSync(path, t, t); };
    // Today's copy, and one changed 30 minutes ahead (within the hour two checks can be apart): kept.
    writeFileSync(join(backups, named(now)), "x");
    writeFileSync(join(backups, "slightly-ahead.db"), "x");
    ahead(join(backups, "slightly-ahead.db"), 30 * 60_000);
    // Changed two hours ahead (any name), and a daily copy named tomorrow: deleted, even though by
    // the earlier of their two times they look new.
    writeFileSync(join(backups, "hand-copy.db"), "x");
    ahead(join(backups, "hand-copy.db"), 2 * 3_600_000);
    writeFileSync(join(backups, named(now + DAY)), "x");
    writeFileSync(join(backups, named(now + 400 * DAY)), "x");
    expect(backupsAhead(backups, now).map((p) => p.slice(backups.length + 1)).sort()).toEqual(["hand-copy.db", named(now + DAY), named(now + 400 * DAY)].sort());
    // Not checked (a start, or Cloudflare unreachable): this clock may be the one behind, and those
    // are then the newest copies. They stay.
    expect(pruneBackups(backups, now)).toEqual([]);
    const gone = pruneBackups(backups, now, undefined, { clockChecked: true }).map((p) => p.slice(backups.length + 1)).sort();
    expect(gone).toEqual(["hand-copy.db", named(now + DAY), named(now + 400 * DAY)].sort());
    expect(readdirSync(backups).sort()).toEqual([named(now), "slightly-ahead.db"].sort());
  });

  it("a clock 20 days behind at a start deletes nothing (a power cut must not wipe the backups)", () => {
    const { backups } = setup();
    for (let d = 0; d < 14; d++) writeFileSync(join(backups, dated(d)), "x");
    writeFileSync(join(backups, "before-vacuum-x.db"), "x");
    const behind = now - 20 * DAY;
    expect(pruneBackups(backups, behind)).toEqual([]);
    expect(readdirSync(backups)).toHaveLength(15);
  });

  it("a daily copy named after today does not take one of the 14 places", () => {
    const { backups } = setup();
    for (let d = 0; d < 14; d++) writeFileSync(join(backups, dated(d)), "x");
    const future = `studyos-${new Date(now + 30 * DAY).toISOString().slice(0, 10)}.db`;
    writeFileSync(join(backups, future), "x");
    pruneBackups(backups, now);
    expect(readdirSync(backups).sort()).toEqual([...Array.from({ length: 14 }, (_, d) => dated(d)), future].sort());
    pruneBackups(backups, now, undefined, { clockChecked: true });
    expect(readdirSync(backups).sort()).toEqual(Array.from({ length: 14 }, (_, d) => dated(d)).sort());
  });

  it("is applied by every backup", async () => {
    const { data, backups } = setup();
    const handMade = join(backups, "before-the-move.db");
    writeFileSync(handMade, "x");
    age(handMade, 20);
    const dbPath = join(data, "studyos.db");
    const db = new Database(dbPath);
    db.exec("CREATE TABLE t (x)");
    const dest = await backupNow(db, dbPath);
    expect(existsSync(dest)).toBe(true);
    expect(existsSync(handMade)).toBe(false);
    db.close();
  });
});
