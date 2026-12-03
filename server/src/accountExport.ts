/**
 * A full copy of a student's data (PDPA s.30 and s.31; owner 2026-12-02, decision 10: "a JSON file
 * sent by email within 30 days"). The owner makes it with `exportAccountCli.ts` for a request by
 * email; the privacy policy (section 7) promises it.
 *
 * exportAccount(db, userId) finds her rows the way deleteAccount finds them, so nothing Delete
 * account removes is left out of the copy:
 * - every table with a `user_id`, read from the database itself (tablesWithUserId), so a table
 *   added later is in the copy without anyone remembering to add it;
 * - the rows that hang off hers without a `user_id` (a note's sketch pages, a document's pages, a
 *   flashcard's reviews…), found through the database's own foreign keys;
 * - her results through results.ts (the only file that reads them);
 * - the list of her uploaded files (uploadsOfUser), which the tool copies beside the JSON.
 * Left out on purpose: the secret part of her sign-in sessions (a session id works like a
 * password); only when each one expires is in the copy.
 * server/test/accountExport.test.ts fills every table and checks that every row Delete account
 * would remove is in the copy, and that nothing of another student is.
 */
import type { DB } from "./db.js";
import { tablesWithUserId } from "./accountDelete.js";
import { resultRecords } from "./results.js";
import { uploadName, uploadsOfUser } from "./uploadFiles.js";
import { SESSION_USER } from "./sessionStore.js";

type Row = Record<string, unknown>;

export interface AccountExport {
  /** Her account: email, Google ID, account ID, dates, plan. Never a name or picture address: none is kept. */
  account: Row;
  /** Each signed-in device: when its sign-in expires (never the session id itself). */
  sign_ins: { expires: string }[];
  /** Every table that holds something of hers, with her rows (BLOBs as { base64 }). */
  tables: Record<string, Row[]>;
  /** Her results, as stored (results.ts). */
  results: ReturnType<typeof resultRecords>;
  /** Her uploaded files, by file name (the tool copies them into files/). */
  files: string[];
}

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

/** A row as JSON can carry it: a BLOB becomes { base64 }. */
function plain(row: Row): Row {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Buffer.isBuffer(v) ? { base64: v.toString("base64") } : v]));
}

/** The primary-key column a foreign key points at when it names none. */
function primaryKey(db: DB, table: string): string {
  const cols = db.prepare(`PRAGMA table_info(${quote(table)})`).all() as { name: string; pk: number }[];
  return cols.find((c) => c.pk === 1)?.name ?? "rowid";
}

/** How to tell a table's rows apart: rowid, or for a WITHOUT ROWID table the whole row. */
function rowKey(db: DB, table: string): { select: string; key: (r: Row) => unknown } {
  const sql = (db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?").pluck().get(table) as string | undefined) ?? "";
  return /WITHOUT\s+ROWID/i.test(sql)
    ? { select: `NULL AS __rowid, *`, key: (r) => JSON.stringify(r) }
    : { select: `rowid AS __rowid, *`, key: (r) => r.__rowid };
}

/**
 * The users columns that are no longer used (owner 2026-12-02: no name or picture from Google).
 * Always empty since migration 066; left out of the copy so it never shows them.
 */
const UNUSED_ACCOUNT_COLUMNS = new Set(["name", "avatar_url"]);

/**
 * The users columns kept only to end her Sign in with Apple link when the account is deleted
 * (migration 068): the refresh token works like a password and the client id is the app's, not
 * hers. Left out of the copy. Her Apple account ID (apple_sub) stays in it: it is hers.
 */
const SECRET_ACCOUNT_COLUMNS = new Set(["apple_refresh_token", "apple_client"]);

/** Everything of hers. Throws when there is no such account. */
export function exportAccount(db: DB, userId: string): AccountExport {
  const stored = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as Row | undefined;
  if (!stored) throw new Error("no such account");
  const account = Object.fromEntries(Object.entries(stored).filter(([k]) => !UNUSED_ACCOUNT_COLUMNS.has(k) && !SECRET_ACCOUNT_COLUMNS.has(k)));
  const sign_ins = (db.prepare(`SELECT expires FROM sessions WHERE ${SESSION_USER} = ? ORDER BY expires`).pluck().all(userId) as number[])
    .map((ms) => ({ expires: new Date(ms).toISOString() }));

  // Her rows in every table with a user_id (results come from results.ts below).
  const mine = new Map<string, Row[]>();
  const withUserId = new Set(tablesWithUserId(db));
  for (const t of withUserId) {
    if (t === "enrollments" || t === "passed_courses") continue;
    const rows = (db.prepare(`SELECT ${rowKey(db, t).select} FROM ${quote(t)} WHERE user_id = ?`).all(userId) as Row[]);
    if (rows.length) mine.set(t, rows);
  }
  // The rows that hang off hers, by the database's own foreign keys, until nothing new is found.
  const all = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").pluck().all() as string[])
    .filter((t) => !withUserId.has(t) && t !== "users" && t !== "sessions");
  const parents = new Map<string, Row[]>([["users", [account]], ...mine]);
  for (let grew = true; grew;) {
    grew = false;
    for (const t of all) {
      // One entry per foreign key: a key of several columns (attempt_id, question_id) must match on
      // ALL of them, or another student's row sharing one column would come along.
      const list = db.prepare(`PRAGMA foreign_key_list(${quote(t)})`).all() as { id: number; table: string; from: string; to: string | null }[];
      const keys = [...new Set(list.map((k) => k.id))].map((id) => list.filter((k) => k.id === id));
      const id = rowKey(db, t);
      const found = new Map<unknown, Row>((parents.get(t) ?? []).map((r) => [id.key(r), r]));
      const before = found.size;
      for (const cols of keys) {
        const parentRows = parents.get(cols[0]!.table);
        if (!parentRows?.length) continue;
        const pairs = cols.map((k) => ({ from: k.from, to: k.to ?? primaryKey(db, k.table) }));
        const where = pairs.map((p) => `${quote(p.from)} = ?`).join(" AND ");
        const select = db.prepare(`SELECT ${id.select} FROM ${quote(t)} WHERE ${where}`);
        const seen = new Set<string>();
        for (const parent of parentRows) {
          const values = pairs.map((p) => parent[p.to]);
          if (values.some((v) => v === null || v === undefined)) continue;
          const asked = JSON.stringify(values);
          if (seen.has(asked)) continue;
          seen.add(asked);
          for (const r of select.all(...values) as Row[]) found.set(id.key(r), r);
        }
      }
      if (found.size > before) {
        parents.set(t, [...found.values()]);
        grew = true;
      }
    }
  }
  const tables: Record<string, Row[]> = {};
  for (const [t, rows] of [...parents].filter(([t]) => t !== "users").sort(([a], [b]) => a.localeCompare(b))) {
    tables[t] = rows.map(({ __rowid, ...rest }) => plain(rest));
  }
  const files = uploadsOfUser(db, userId).map(uploadName).filter((n): n is string => !!n).sort();
  return { account: plain(account), sign_ins, tables, results: resultRecords(db, userId), files };
}
