/** Offline, public-data-only seed. Does not run unrelated migrations or make HTTP requests. */
import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { importOnDemandSnapshot, type OnDemandSnapshot } from './onDemand.js';

const args = process.argv.slice(2);
if (args.length !== 4 || args[0] !== '--db' || args[2] !== '--snapshot' || !isAbsolute(args[1]) || !isAbsolute(args[3])) {
  console.error('Usage: tsx src/onDemandImportCli.ts --db /absolute/app.sqlite --snapshot /absolute/public-snapshot.json');
  process.exitCode = 1;
} else {
  let db: Database.Database | undefined;
  try {
    const snapshot = JSON.parse(readFileSync(args[3], 'utf8')) as OnDemandSnapshot;
    db = new Database(args[1], { fileMustExist: true });
    db.pragma('foreign_keys = ON');
    db.pragma('busy_timeout = 5000');
    const migration = '078_on_demand.sql';
    const apply = db.transaction(() => {
      if (!db!.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='settings'").get()) throw new Error('Not an existing Termtrail database');
      const applied = db!.prepare('SELECT 1 FROM _migrations WHERE name=?').get(migration);
      if (!applied) {
        db!.exec(readFileSync(new URL('../migrations/078_on_demand.sql', import.meta.url), 'utf8'));
        db!.prepare('INSERT INTO _migrations(name,applied_at) VALUES (?,?)').run(migration,new Date().toISOString());
      }
      importOnDemandSnapshot(db!,snapshot);
    });
    apply.immediate();
    console.log(JSON.stringify({status:'imported',entries:snapshot.entries.length,terms:snapshot.terms,lastSuccessAt:snapshot.capturedAt,lastAttemptAt:snapshot.attemptedAt}));
  } catch (error) {
    console.error(`On Demand import failed: ${error instanceof Error ? error.message : 'invalid public snapshot'}`);
    process.exitCode = 1;
  } finally { db?.close(); }
}
