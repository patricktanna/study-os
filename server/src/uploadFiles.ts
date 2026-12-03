/**
 * The ONE place that knows which rows point at an uploaded file (owner 2026-12-02, decision 4(b)).
 * Files live in the upload folder (env.uploadDir) and rows name them as `/api/uploads/<file name>`
 * in UPLOAD_COLUMNS. Everything that deletes an upload goes through here: deleting a note, a photo,
 * a document, Reset and Delete account, and the daily sweep of files no row uses.
 *
 * Files are always removed by file name only, from the upload folder only, and never while any
 * row still names them.
 *
 * A NEW column that stores an upload address must be added to UPLOAD_COLUMNS and to
 * referencedUploadNames / uploadsOfUser / isUploadUsed below: server/test/uploadFiles.test.ts reads
 * every column of the database and fails until it is.
 */
import { existsSync, lstatSync, readdirSync, unlinkSync } from "node:fs";
import { unlink } from "node:fs/promises";
import { basename, join } from "node:path";
import { maintenanceRecord, markMaintenance, type DB } from "./db.js";
import { env } from "./env.js";

export const UPLOAD_PREFIX = "/api/uploads/";
export const UPLOAD_COLUMNS = ["notes.image_paths", "materials.file_path", "material_pages.image_path"] as const;

/** A file is swept only once nothing has used it for a day (an upload still being read is younger). */
export const SWEEP_MIN_AGE_MS = 24 * 60 * 60 * 1000;

/** The file name in a stored address, or null for anything that is not one ("", ".", ".."). */
export function uploadName(path: unknown): string | null {
  if (typeof path !== "string") return null;
  const name = basename(path);
  return name && name !== "." && name !== ".." ? name : null;
}

/**
 * The file names in a note's image_paths: a JSON list of addresses. A damaged value is searched
 * for upload addresses instead, so its files are still counted as used (never swept by mistake).
 */
export function namesInImageList(value: unknown): string[] {
  if (typeof value !== "string" || !value) return [];
  try {
    const list = JSON.parse(value);
    if (Array.isArray(list)) return list.map(uploadName).filter((n): n is string => !!n);
  } catch { /* damaged: searched below */ }
  return [...value.matchAll(/\/api\/uploads\/([^"'\s,\]\\]+)/g)].map((m) => uploadName(m[1])).filter((n): n is string => !!n);
}

/** Every upload file name some row names. */
export function referencedUploadNames(db: DB): Set<string> {
  const names = new Set<string>();
  for (const value of db.prepare("SELECT image_paths FROM notes WHERE image_paths IS NOT NULL").pluck().all()) {
    for (const n of namesInImageList(value)) names.add(n);
  }
  const paths = db.prepare(
    "SELECT file_path FROM materials WHERE file_path IS NOT NULL UNION SELECT image_path FROM material_pages WHERE image_path IS NOT NULL",
  ).pluck().all();
  for (const p of paths) { const n = uploadName(p); if (n) names.add(n); }
  return names;
}

/**
 * A safety net for the sweep: upload addresses found anywhere ELSE in the database (any text or blob
 * column outside UPLOAD_COLUMNS: a column added later that stores pictures inside JSON or Markdown,
 * say). The sweep keeps those files and the server log names the columns (never a file name), so a
 * forgotten column costs a warning, not a student's pictures. server/test/uploadFiles.test.ts keeps
 * a realistic database free of such mentions.
 */
export function uploadNamesElsewhere(db: DB): { names: Set<string>; columns: string[] } {
  const registered = new Set<string>(UPLOAD_COLUMNS);
  const names = new Set<string>();
  const columns: string[] = [];
  const quote = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").pluck().all() as string[];
  for (const t of tables) {
    for (const c of db.prepare(`PRAGMA table_info(${quote(t)})`).all() as { name: string; type: string }[]) {
      if (registered.has(`${t}.${c.name}`) || /^(INTEGER|INT|REAL|NUMERIC|BOOLEAN|DOUBLE|FLOAT)\b/i.test(c.type)) continue;
      const values = db.prepare(`SELECT ${quote(c.name)} FROM ${quote(t)} WHERE instr(${quote(c.name)}, '/api/uploads/') > 0`).pluck().all();
      let found = false;
      for (const v of values) {
        const text = Buffer.isBuffer(v) ? v.toString("latin1") : String(v);
        for (const m of text.matchAll(/\/api\/uploads\/([^"'\s,\]\\)<>]+)/g)) {
          const n = uploadName(m[1]);
          if (n) { names.add(n); found = true; }
        }
      }
      if (found) columns.push(`${t}.${c.name}`);
    }
  }
  return { names, columns };
}

/** Does any row still name this file? The same reading as referencedUploadNames, for one name. */
export function isUploadUsed(db: DB, name: string): boolean {
  const lists = db.prepare("SELECT image_paths FROM notes WHERE instr(image_paths, ?) > 0").pluck().all(name);
  if (lists.some((value) => namesInImageList(value).includes(name))) return true;
  const paths = db.prepare(
    "SELECT file_path FROM materials WHERE instr(file_path, @n) > 0 UNION ALL SELECT image_path FROM material_pages WHERE instr(image_path, @n) > 0",
  ).pluck().all({ n: name });
  return paths.some((p) => uploadName(p) === name);
}

/** Her uploaded files (note photos, documents and their page images), as `/api/uploads/<name>`. */
export function uploadsOfUser(db: DB, userId: string): string[] {
  const names = new Set<string>();
  for (const value of db.prepare("SELECT image_paths FROM notes WHERE user_id = ?").pluck().all(userId)) {
    for (const n of namesInImageList(value)) names.add(n);
  }
  const paths = db.prepare(
    `SELECT file_path FROM materials WHERE user_id = @u
     UNION SELECT p.image_path FROM material_pages p JOIN materials m ON m.id = p.material_id WHERE m.user_id = @u`,
  ).pluck().all({ u: userId });
  for (const p of paths) { const n = uploadName(p); if (n) names.add(n); }
  return [...names].map((n) => UPLOAD_PREFIX + n);
}

/** A document's files: the file itself and its page images, as `/api/uploads/<name>`. */
export function uploadsOfMaterial(db: DB, materialId: number): string[] {
  const paths = db.prepare(
    "SELECT file_path FROM materials WHERE id = @id UNION SELECT image_path FROM material_pages WHERE material_id = @id",
  ).pluck().all({ id: materialId });
  return paths.map(uploadName).filter((n): n is string => !!n).map((n) => UPLOAD_PREFIX + n);
}

/** Remove the files, by file name only, from the upload folder (never anywhere else). */
export async function removeUploads(paths: string[], root = env.uploadDir): Promise<void> {
  await Promise.allSettled(paths.map((p) => {
    const name = uploadName(p);
    return name ? unlink(join(root, name)) : Promise.resolve();
  }));
}

/** Remove those of the files that no row names any more. Returns how many it tried to remove. */
export async function removeUnusedUploads(db: DB, paths: string[], root = env.uploadDir): Promise<number> {
  const gone = paths.filter((p) => { const n = uploadName(p); return !!n && !isUploadUsed(db, n); });
  await removeUploads(gone, root);
  return gone.length;
}

/**
 * A document's page images are named mat_<id>_p<page>.jpg. Remove every one of them, including
 * those a reading that stopped half way left without a row.
 */
export function removeMaterialPageImages(root: string, materialId: number): number {
  if (!Number.isInteger(materialId) || materialId <= 0) return 0;
  const pattern = new RegExp(`^mat_${materialId}_p\\d+\\.jpg$`);
  let removed = 0;
  let names: string[] = [];
  try { names = readdirSync(root); } catch { return 0; }
  for (const name of names) {
    if (!pattern.test(name)) continue;
    try { unlinkSync(join(root, name)); removed++; } catch { /* gone already */ }
  }
  return removed;
}

export type SweepResult = {
  mode: "swept" | "first-look" | "skipped";
  reason?: string;
  /** Columns outside UPLOAD_COLUMNS that name upload files (their files were kept): see uploadNamesElsewhere. */
  unregistered?: string[];
  /** How many files were (or, on a first look, would be) removed. */
  removed: number;
  bytes: number;
  /** The file names, for tests only: never logged. */
  names: string[];
};

/**
 * Remove the files in the upload folder that no row names and that nothing has touched for a day
 * (a file still being read, or written before its row, is younger). Synchronous, so no request
 * runs in between. Deletes nothing, and says why, when the folder and the database do not look
 * like a pair: no folder; files but no row naming any (a wrong or empty database?); rows naming
 * files of which none is here (a wrong folder?). Never touches folders, links or hidden files.
 */
/** When a file was last written or changed: the later of the two, so a file restored with an old date is still new. */
const lastTouchedDefault = (st: { mtimeMs: number; ctimeMs: number }) => Math.max(st.mtimeMs, st.ctimeMs);
type LastTouched = (st: { mtimeMs: number; ctimeMs: number }) => number;

export function sweepUnusedUploads(
  db: DB,
  opts: { root: string; now?: number; minAgeMs?: number; dryRun?: boolean; lastTouched?: LastTouched },
): SweepResult {
  const { root, now = Date.now(), minAgeMs = SWEEP_MIN_AGE_MS, dryRun = false, lastTouched = lastTouchedDefault } = opts;
  const result: SweepResult = { mode: dryRun ? "first-look" : "swept", removed: 0, bytes: 0, names: [] };
  const skip = (reason: string): SweepResult => ({ mode: "skipped", reason, removed: 0, bytes: 0, names: [] });
  if (!existsSync(root)) return skip("no upload folder");
  const used = referencedUploadNames(db);
  const files = readdirSync(root, { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith("."));
  if (used.size === 0 && files.length > 0) return skip("files in the folder but no row names any (is this the right database?)");
  if (used.size > 0 && ![...used].some((n) => existsSync(join(root, n)))) {
    return skip("none of the files the database names is in this folder (is this the right folder?)");
  }
  // Files named anywhere else are kept too (a column missing from UPLOAD_COLUMNS), and reported.
  const elsewhere = uploadNamesElsewhere(db);
  if (elsewhere.columns.length) result.unregistered = elsewhere.columns;
  for (const entry of files) {
    if (used.has(entry.name) || elsewhere.names.has(entry.name)) continue;
    const path = join(root, entry.name);
    let st;
    try { st = lstatSync(path); } catch { continue; }
    if (!st.isFile()) continue;
    if (now - lastTouched(st) < minAgeMs) continue;
    if (!dryRun) {
      try { unlinkSync(path); } catch { continue; }
    }
    result.removed++;
    result.bytes += st.size;
    result.names.push(entry.name);
  }
  return result;
}

export const SWEEP_FIRST_LOOK = "upload-sweep-first-look";

/**
 * The sweep as the server runs it (hourly, retention.ts). For the first day after this is
 * deployed it only counts what it would remove (recorded in `settings`, said in the log), so the
 * owner can stop it (UPLOAD_SWEEP=off) before anything goes; then it removes. UPLOAD_SWEEP=off is
 * for restoring an older database, whose rows do not know about newer files.
 */
export function runUploadSweep(
  db: DB,
  root: string,
  now = new Date(),
  opts: { off?: boolean; lastTouched?: LastTouched } = {},
): SweepResult {
  const { off = process.env.UPLOAD_SWEEP === "off", lastTouched } = opts;
  if (off) return { mode: "skipped", reason: "UPLOAD_SWEEP=off", removed: 0, bytes: 0, names: [] };
  const firstLook = maintenanceRecord(db, SWEEP_FIRST_LOOK);
  const lookedAt = firstLook ? Date.parse(String(firstLook.done_at)) : NaN;
  if (!Number.isFinite(lookedAt) || now.getTime() - lookedAt < SWEEP_MIN_AGE_MS) {
    const r = sweepUnusedUploads(db, { root, now: now.getTime(), dryRun: true, lastTouched });
    if (!Number.isFinite(lookedAt) && r.mode !== "skipped") markMaintenance(db, SWEEP_FIRST_LOOK, { would_remove: r.removed, bytes: r.bytes }, now);
    return r;
  }
  return sweepUnusedUploads(db, { root, now: now.getTime(), lastTouched });
}

/** For uploads.ts: is this address one of her notes' photos, documents or page images? */
export const OWNED_UPLOAD_SQL = `SELECT 1 FROM notes n, json_each(CASE WHEN json_valid(n.image_paths) THEN n.image_paths ELSE '[]' END) img
    WHERE n.user_id = @user AND img.value = @path
  UNION ALL SELECT 1 FROM materials m WHERE m.user_id = @user AND m.file_path = @path
  UNION ALL SELECT 1 FROM material_pages p JOIN materials m ON m.id = p.material_id WHERE m.user_id = @user AND p.image_path = @path
  LIMIT 1`;
