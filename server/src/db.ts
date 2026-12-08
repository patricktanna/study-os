/**
 * Database access + a tiny migration runner.
 * Migrations are plain .sql files in server/migrations, applied in filename
 * order and recorded in the `_migrations` table so each runs only once.
 */
import Database from "better-sqlite3";
import { readdirSync, readFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

export type DB = Database.Database;

const MIGRATIONS_DIR = fileURLToPath(new URL("../migrations", import.meta.url));

/** Open a SQLite database, apply pragmas, and run any pending migrations. */
export function openDb(dbPath: string): DB {
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  // Deleted rows are overwritten with zeros, so what a student deletes (or a deleted account) does
  // not stay readable in the database file (owner 2026-12-02, decision 4(d)). The privacy policy
  // depends on it: server/test/accountDelete.test.ts checks that no byte of a deleted account is left.
  // BEFORE the migrations, on purpose: what a migration clears (066: the names and picture
  // addresses Google sent) is overwritten too (server/test/noNameOrPhoto.test.ts).
  db.pragma("secure_delete = ON");
  db.pragma("busy_timeout = 5000");
  db.pragma("temp_store = MEMORY");
  if (dbPath !== ":memory:") {
    // 64 MiB page cache in RAM (negative = KiB) so hot tables stay resident on the 200+ MB DB.
    db.pragma("cache_size = -64000");
  }
  runMigrations(db);
  return db;
}

/**
 * Copy the write-ahead log into the database file and empty the log, so older copies of pages
 * that held deleted rows leave the -wal file too. Harmless if another connection is reading
 * (the log is then emptied at a later checkpoint).
 */
export function checkpointTruncate(db: DB): void {
  try { db.pragma("wal_checkpoint(TRUNCATE)"); } catch { /* not a WAL database, or busy: the next one does it */ }
}

/**
 * One-time jobs (the December 2026 storage clean-up: dbMaintenance.ts, storedImages.ts,
 * uploadFiles.ts) record that they ran in the shared `settings` table, as `maintenance:<name>`.
 * No new table: `settings` holds no student's data and is not cleared by `npm run seed`.
 */
export function maintenanceDone(db: DB, name: string): boolean {
  return !!db.prepare("SELECT 1 FROM settings WHERE key = 'maintenance:' || ?").get(name);
}

/** When a one-time job ran, with counts (never a name, email or file name). */
export function maintenanceRecord(db: DB, name: string): ({ done_at: string } & Record<string, unknown>) | null {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'maintenance:' || ?").get(name) as { value: string } | undefined;
  if (!row) return null;
  try { return JSON.parse(row.value); } catch { return null; }
}

export function markMaintenance(db: DB, name: string, detail: Record<string, unknown> = {}, now = new Date()): void {
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('maintenance:' || ?, ?)")
    .run(name, JSON.stringify({ done_at: now.toISOString(), ...detail }));
}

/** Migration files not yet applied to this database (a tool that must not migrate checks this). */
export function pendingMigrations(db: DB): string[] {
  const applied = new Set<string>(
    (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = '_migrations'").get()
      ? db.prepare("SELECT name FROM _migrations").all() as { name: string }[]
      : []).map((r) => r.name),
  );
  return readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort().filter((f) => !applied.has(f));
}

function runMigrations(db: DB): void {
  db.exec(
    `CREATE TABLE IF NOT EXISTS _migrations (
       name TEXT PRIMARY KEY,
       applied_at TEXT NOT NULL
     )`,
  );

  const applied = new Set<string>(
    db.prepare("SELECT name FROM _migrations").all().map((r) => (r as { name: string }).name),
  );

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const record = db.prepare("INSERT INTO _migrations (name, applied_at) VALUES (?, ?)");
  const pending = files.filter((f) => !applied.has(f));
  if (pending.length === 0) return;

  db.pragma("foreign_keys = OFF");
  for (const file of pending) {
    const sql = readFileSync(`${MIGRATIONS_DIR}/${file}`, "utf8");
    const tx = db.transaction(() => {
      db.exec(sql);
      record.run(file, new Date().toISOString());
    });
    tx();
    console.log(`[StudyOS] migration applied: ${file}`);
  }
  db.pragma("foreign_keys = ON");
}
