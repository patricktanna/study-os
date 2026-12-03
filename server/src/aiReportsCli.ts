/**
 * The owner's tool for "Report this AI result" (aiReports.ts), on the Mac that hosts the site, with
 * the server still running:
 *
 *   npm run ai-reports --workspace server -- list | show <id> | done <id> | prune
 *
 * `list` shows each open report (number, date, kind, reason, the start of the AI text and of her
 * comment); `show` one in full; `done` closes (deletes) it; `prune` deletes reports older than 180
 * days. Whose a report is is never printed: no account id, no email. Deleted rows are overwritten
 * (secure_delete) and leave the write-ahead log too. A database the server has not updated yet is
 * refused: this tool never changes the database's structure.
 */
import Database from "better-sqlite3";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { env } from "./env.js";
import { checkpointTruncate, pendingMigrations, type DB } from "./db.js";
import { AI_REPORT_DAYS, closeAiReport, listAiReports, pruneAiReports } from "./aiReports.js";

/** Open the database as deleteAccountCli.ts does: it must exist; foreign keys and secure_delete on. */
export function openReportsDb(path: string): DB {
  const db = new Database(path, { fileMustExist: true });
  db.pragma("foreign_keys = ON");
  db.pragma("secure_delete = ON");
  return db;
}

const USAGE = "Usage: npm run ai-reports --workspace server -- list | show <id> | done <id> | prune";
const oneLine = (text: string | null, max: number) => {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  return [...t].length > max ? `${[...t].slice(0, max).join("")}…` : t;
};

/** Run one command and return what to print. */
export function runAiReportsCli(args: string[], db: DB): string {
  const missing = pendingMigrations(db);
  if (missing.length) return `This database is missing ${missing.length} update(s): update the server first (deploy/update.sh). Nothing changed.`;
  const [command, arg] = args;
  const id = arg !== undefined && /^\d{1,12}$/.test(arg) ? Number(arg) : null;
  const reports = () => listAiReports(db);
  switch (command) {
    case "list": {
      const all = reports();
      if (!all.length) return "No open reports.";
      return [
        `${all.length} open report(s), oldest first (close one with: done <id>):`,
        ...all.flatMap((r) => [
          `#${r.id}  ${r.created_at.slice(0, 10)}  ${r.kind}  ${r.reason}`,
          `    AI text: ${oneLine(r.excerpt, 120)}`,
          ...(r.comment ? [`    Comment: ${oneLine(r.comment, 120)}`] : []),
        ]),
      ].join("\n");
    }
    case "show": {
      const r = id === null ? undefined : reports().find((x) => x.id === id);
      if (!r) return id === null ? USAGE : `No open report #${id}.`;
      return [
        `Report #${r.id}`,
        `Reported: ${r.created_at}`,
        `Kind: ${r.kind}`,
        `Reason: ${r.reason}`,
        `Where: ${r.ref ?? "(not given)"}`,
        "AI text she saw:",
        r.excerpt,
        "Her comment:",
        r.comment ?? "(none)",
      ].join("\n");
    }
    case "done": {
      if (id === null) return USAGE;
      if (!closeAiReport(db, id)) return `No open report #${id}. Nothing deleted.`;
      checkpointTruncate(db);
      return `Report #${id} closed and deleted.`;
    }
    case "prune": {
      const n = pruneAiReports(db);
      if (n) checkpointTruncate(db);
      return `Deleted ${n} report(s) older than ${AI_REPORT_DAYS} days.`;
    }
    default:
      return USAGE;
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const db = openReportsDb(env.dbPath);
  try {
    console.log(runAiReportsCli(process.argv.slice(2), db));
  } finally {
    db.close();
  }
}
