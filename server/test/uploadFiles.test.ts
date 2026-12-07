/**
 * Uploaded files (owner 2026-12-02, decision 4(b); server/src/uploadFiles.ts and materials.ts):
 * a refused upload leaves no file; deleting a document deletes its file, its page images and
 * what was made from it alone; one registry knows every column that names an upload (a new one
 * fails here until it is added); the sweep deletes files no row uses, only once they are a day
 * old, and refuses to run when the folder and the database do not look like a pair.
 * Also: uploads are served to their owner only, and chapters only to theirs.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

const uploads = mkdtempSync(join(tmpdir(), "upload-files-"));
process.env.UPLOAD_DIR = uploads;
delete process.env.DEEPSEEK_API_KEY;

const express = (await import("express")).default;
const { openDb, maintenanceRecord } = await import("../src/db.js");
const { findOrCreateUser } = await import("../src/auth.js");
const { createMaterialsRouter } = await import("../src/materials.js");
const { createUploadsRouter } = await import("../src/uploads.js");
const uf = await import("../src/uploadFiles.js");
const { withGps } = await import("./helpers/gpsPhoto.js");

/** A real PDF of `count` blank pages (pdf.js checks the page tree, so the pages must exist). */
function pdfOf(count: number): Buffer {
  const pages = Array.from({ length: count }, (_, i) => `${i + 3} 0 R`).join(" ");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages}] /Count ${count} >>`,
    ...Array.from({ length: count }, () => "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 10 10] >>"),
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const db = openDb(":memory:");
let server: Server, base = "", A = "", B = "";
beforeAll(async () => {
  A = findOrCreateUser(db, { email: "a@example.test" });
  B = findOrCreateUser(db, { email: "b@example.test" });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: { id: string } }).user = { id: req.header("x-user") ?? A }; next(); });
  app.use("/api/uploads", createUploadsRouter(db, uploads));
  app.use("/api", createMaterialsRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => { server?.close(); db.close(); rmSync(uploads, { recursive: true, force: true }); });

const files = () => new Set(readdirSync(uploads));
const newFiles = (before: Set<string>) => [...files()].filter((f) => !before.has(f));
async function upload(fields: Record<string, string>, file?: { buf: Buffer; name: string }, user = A) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  if (file) form.append("file", new Blob([new Uint8Array(file.buf)]), file.name);
  return fetch(`${base}/materials/upload`, { method: "POST", body: form, headers: { "x-user": user } });
}

describe("a refused upload leaves nothing behind", () => {
  const course = { course_code: "ACC1101" };
  const cases: { name: string; fields: Record<string, string>; file?: { buf: Buffer; name: string }; status: number; code?: string }[] = [
    { name: "no course", fields: {}, file: { buf: pdfOf(1), name: "a.pdf" }, status: 400 },
    { name: "no file", fields: course, status: 400 },
    { name: "an unknown course", fields: { course_code: "NOPE9999" }, file: { buf: pdfOf(1), name: "a.pdf" }, status: 404 },
    { name: "a wrong kind", fields: { ...course, material_kind: "x" }, file: { buf: pdfOf(1), name: "a.pdf" }, status: 400 },
    { name: "a web page", fields: course, file: { buf: Buffer.from("<script>alert(1)</script>"), name: "page.html" }, status: 415, code: "UPLOAD_TYPE" },
    { name: "a HEIC that is not a picture", fields: course, file: { buf: Buffer.from("random bytes"), name: "x.heic" }, status: 415, code: "IMAGE_UNREADABLE" },
    { name: "a PDF that is not a PDF", fields: course, file: { buf: Buffer.from("not a pdf"), name: "a.pdf" }, status: 400, code: "PDF_UNREADABLE" },
    { name: "a PDF of 501 pages", fields: course, file: { buf: pdfOf(501), name: "long.pdf" }, status: 400, code: "PDF_TOO_LONG" },
  ];
  for (const c of cases) {
    it(c.name, async () => {
      const before = files();
      const r = await upload(c.fields, c.file);
      expect(r.status).toBe(c.status);
      const body = (await r.json()) as { code?: string; pages?: number; max?: number };
      if (c.code) expect(body.code).toBe(c.code);
      if (c.code === "PDF_TOO_LONG") expect(body).toMatchObject({ pages: 501, max: 500 });
      expect(newFiles(before)).toEqual([]);
      expect((db.prepare("SELECT COUNT(*) n FROM materials").get() as { n: number }).n).toBe(0);
    });
  }

  it("a photo renamed .txt (it would be kept with its GPS as 'text')", async () => {
    const before = files();
    const r = await upload(course, { buf: await withGps("jpeg"), name: "notes.txt" });
    expect(r.status).toBe(415);
    expect(((await r.json()) as { code: string }).code).toBe("TEXT_UNREADABLE");
    expect(newFiles(before)).toEqual([]);
  });

  it("an accepted file is stored under a name of ours, never hers", async () => {
    const before = files();
    const r = await upload(course, { buf: Buffer.from("บทที่ 1 การตลาด\n", "utf8"), name: "my private name.txt" });
    expect(r.status).toBe(201);
    const added = newFiles(before);
    expect(added).toHaveLength(1);
    expect(added[0]).toMatch(/^mat_[0-9a-f-]{36}\.txt$/);
    expect(readFileSync(join(uploads, added[0]), "utf8")).toBe("บทที่ 1 การตลาด\n");
    db.prepare("DELETE FROM materials").run();
  });
});

describe("deleting a document", () => {
  it("deletes its file, its page images (leftovers too) and the questions made from it alone", async () => {
    const r = await upload({ course_code: "ACC1101", material_kind: "past_exam" }, { buf: pdfOf(1), name: "exam.pdf" });
    expect(r.status).toBe(201);
    const id = ((await r.json()) as { id: number }).id;
    const { file_path } = db.prepare("SELECT file_path FROM materials WHERE id = ?").get(id) as { file_path: string };
    for (const n of [1, 2]) {
      writeFileSync(join(uploads, `mat_${id}_p${n}.jpg`), "page");
      db.prepare("INSERT INTO material_pages (material_id, page_num, image_path, created_at) VALUES (?, ?, ?, datetime('now'))").run(id, n, `/api/uploads/mat_${id}_p${n}.jpg`);
    }
    writeFileSync(join(uploads, `mat_${id}_p9.jpg`), "left by a reading that stopped");
    const other = Number(db.prepare("INSERT INTO materials (user_id, course_code, filename, file_type, file_path, created_at) VALUES (?, 'ACC1101', 'o', 'text', '/api/uploads/other-a.txt', datetime('now'))").run(A).lastInsertRowid);
    writeFileSync(join(uploads, "other-a.txt"), "x");
    const chapter = Number(db.prepare("INSERT INTO chapters (user_id, course_code, name, created_at) VALUES (?, 'ACC1101', 'ch', datetime('now'))").run(A).lastInsertRowid);
    db.prepare("INSERT INTO material_chunks (chapter_id, material_id, start_page, end_page, content_text, created_at) VALUES (?, ?, 1, 1, 't', datetime('now'))").run(chapter, id);
    const q = (ref: string | null, source = "ai_generated", user = A) =>
      Number(db.prepare("INSERT INTO questions (user_id, course_code, question, source, source_ref, chapter_id) VALUES (?, 'ACC1101', 'q', ?, ?, ?)").run(user, source, ref, chapter).lastInsertRowid);
    const parsed = q(JSON.stringify({ material_id: id, filename: "exam.pdf" }), "past_exam");
    const single = q(JSON.stringify({ material_ids: [id], source_page: 1 }));
    const two = q(JSON.stringify({ material_ids: [id, other] }));
    const broken = q("not json");
    const theirs = q(JSON.stringify({ material_ids: [id] }), "ai_generated", B);
    for (const qid of [parsed, single, two]) {
      db.prepare("INSERT INTO attempts (user_id, question_id, created_at) VALUES (?, ?, datetime('now'))").run(A, qid);
      const card = Number(db.prepare("INSERT INTO flashcards (user_id, question_id, next_review_date) VALUES (?, ?, '2026-12-01')").run(A, qid).lastInsertRowid);
      db.prepare("INSERT INTO review_history (flashcard_id, confidence, old_easiness, new_easiness, old_interval, new_interval, reviewed_at) VALUES (?, 3, 2.5, 2.5, 1, 2, datetime('now'))").run(card);
    }
    const bMat = Number(db.prepare("INSERT INTO materials (user_id, course_code, filename, file_type, file_path, created_at) VALUES (?, 'ACC1101', 'b', 'text', '/api/uploads/b-doc.txt', datetime('now'))").run(B).lastInsertRowid);
    writeFileSync(join(uploads, "b-doc.txt"), "x");

    expect((await fetch(`${base}/materials/${id}`, { method: "DELETE", headers: { "x-user": B } })).status).toBe(404);
    expect(existsSync(join(uploads, basename(file_path)))).toBe(true);

    const del = await fetch(`${base}/materials/${id}`, { method: "DELETE" });
    expect(del.status).toBe(200);
    expect(existsSync(join(uploads, basename(file_path)))).toBe(false);
    for (const n of [1, 2, 9]) expect(existsSync(join(uploads, `mat_${id}_p${n}.jpg`))).toBe(false);
    const ids = (db.prepare("SELECT id FROM questions ORDER BY id").pluck().all() as number[]);
    expect(ids).toEqual([two, broken, theirs].sort((x, y) => x - y));
    expect(db.prepare("SELECT question_id FROM attempts").pluck().all()).toEqual([two]);
    expect(db.prepare("SELECT question_id FROM flashcards").pluck().all()).toEqual([two]);
    expect((db.prepare("SELECT COUNT(*) n FROM review_history").get() as { n: number }).n).toBe(1);
    expect(db.prepare("SELECT COUNT(*) n FROM material_pages WHERE material_id = ?").get(id)).toEqual({ n: 0 });
    expect(db.prepare("SELECT COUNT(*) n FROM material_chunks WHERE material_id = ?").get(id)).toEqual({ n: 0 });
    expect(db.prepare("SELECT id FROM chapters WHERE id = ?").get(chapter)).toEqual({ id: chapter }); // chapters belong to the course
    expect(existsSync(join(uploads, "other-a.txt")) && existsSync(join(uploads, "b-doc.txt"))).toBe(true);
    expect(db.prepare("SELECT id FROM materials WHERE id = ?").get(bMat)).toEqual({ id: bMat });
  });
});

describe("one registry of every column that names an upload", () => {
  /** Columns that look like they could name a file but do not, and why. */
  const NOT_UPLOAD: Record<string, string> = {
    "materials.filename": "her original file name, shown only",
    "materials.file_type": "pdf, image or text",
    "materials.file_size": "a number",
    "materials.upload_status": "a state",
    "notes.handwriting_image_index": "a position in image_paths",
    "sketch_pages.image_index": "a position in image_paths",
    "lecture_annotations.png": "a picture kept IN the row (cleaned on write: storedImages.ts)",
    "lecture_annotations.drawing": "Apple PencilKit data, not a picture",
    "line_support_contacts.profile_fetched_at": "ISO timestamp of last LINE display-name lookup (not a file)",
  };
  it("every column whose name or type says file, path, image, photo or blob is listed", () => {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").pluck().all() as string[];
    const suspects: string[] = [];
    for (const t of tables) {
      for (const c of db.prepare(`PRAGMA table_info("${t}")`).all() as { name: string; type: string }[]) {
        if (/path|file|image|photo|upload|png|picture|attachment/i.test(c.name) || /blob/i.test(c.type)) suspects.push(`${t}.${c.name}`);
      }
    }
    const unknown = suspects.filter((c) => !(uf.UPLOAD_COLUMNS as readonly string[]).includes(c) && !(c in NOT_UPLOAD));
    expect(unknown, "a new column names a file: add it to UPLOAD_COLUMNS (uploadFiles.ts) or to NOT_UPLOAD here with a reason").toEqual([]);
  });

  it("every listed column is read by the registry, the per-user list and the one-file check", () => {
    const u = findOrCreateUser(db, { email: "reg@example.test" });
    const mat = Number(db.prepare("INSERT INTO materials (user_id, course_code, filename, file_type, file_path, created_at) VALUES (?, 'ACC1101', 'f', 'pdf', '/api/uploads/reg-materials.file_path.pdf', datetime('now'))").run(u).lastInsertRowid);
    db.prepare("INSERT INTO material_pages (material_id, page_num, image_path, created_at) VALUES (?, 1, '/api/uploads/reg-material_pages.image_path.jpg', datetime('now'))").run(mat);
    db.prepare("INSERT INTO notes (user_id, created_at, image_paths) VALUES (?, datetime('now'), '[\"/api/uploads/reg-notes.image_paths.jpg\"]')").run(u);
    db.prepare("INSERT INTO notes (user_id, created_at, image_paths) VALUES (?, datetime('now'), 'damaged /api/uploads/reg-damaged.jpg')").run(u);
    const names = uf.referencedUploadNames(db);
    const mine = uf.uploadsOfUser(db, u).map((p) => basename(p));
    for (const col of [...uf.UPLOAD_COLUMNS, "damaged"]) {
      const name = [...names].find((n) => n.startsWith(`reg-${col}`));
      expect(name, col).toBeDefined();
      expect(mine, col).toContain(name);
      expect(uf.isUploadUsed(db, name!), col).toBe(true);
    }
    expect(uf.isUploadUsed(db, "reg-notes.jpg")).toBe(false); // only whole names count
    db.prepare("DELETE FROM notes WHERE user_id = ?").run(u);
    db.prepare("DELETE FROM materials WHERE user_id = ?").run(u);
  });
});

describe("the sweep of files no row uses", () => {
  const DAY = 86_400_000;
  const now = Date.now();
  const age = (path: string, days: number) => { const t = (now - days * DAY) / 1000; utimesSync(path, t, t); };
  /** A file's date as set here (utimes): what the sweep reads is the later of that and its last change. */
  const byDate = (st: { mtimeMs: number }) => st.mtimeMs;

  function setUp() {
    const root = mkdtempSync(join(tmpdir(), "sweep-"));
    const d = openDb(":memory:");
    const u = findOrCreateUser(d, { email: "s@example.test" });
    const mat = Number(d.prepare("INSERT INTO materials (user_id, course_code, filename, file_type, file_path, created_at) VALUES (?, 'ACC1101', 'f', 'pdf', '/api/uploads/used-doc.pdf', datetime('now'))").run(u).lastInsertRowid);
    d.prepare("INSERT INTO material_pages (material_id, page_num, image_path, created_at) VALUES (?, 1, '/api/uploads/used-page.jpg', datetime('now'))").run(mat);
    d.prepare("INSERT INTO notes (user_id, created_at, image_paths) VALUES (?, datetime('now'), '[\"/api/uploads/used-photo.jpg\"]')").run(u);
    for (const f of ["used-doc.pdf", "used-page.jpg", "used-photo.jpg", "old-orphan.jpg", "new-orphan.jpg", ".hidden"]) writeFileSync(join(root, f), "x");
    for (const f of ["used-doc.pdf", "used-page.jpg", "used-photo.jpg", "old-orphan.jpg", ".hidden"]) age(join(root, f), 2);
    // Fix the fixture clock too: migrations may take over a second on a busy machine.
    utimesSync(join(root, "new-orphan.jpg"), now / 1000, now / 1000);
    mkdirSync(join(root, "folder"));
    const sibling = mkdtempSync(join(tmpdir(), "sweep-sibling-"));
    writeFileSync(join(sibling, "outside.jpg"), "x");
    age(join(sibling, "outside.jpg"), 2);
    symlinkSync(join(sibling, "outside.jpg"), join(root, "link.jpg"));
    return { root, d, sibling };
  }

  it("removes only files no row names that are a day old; never folders, links or hidden files", () => {
    const { root, d, sibling } = setUp();
    const r = uf.sweepUnusedUploads(d, { root, now, lastTouched: byDate });
    expect(r).toMatchObject({ mode: "swept", removed: 1, names: ["old-orphan.jpg"] });
    expect(readdirSync(root).sort()).toEqual([".hidden", "folder", "link.jpg", "new-orphan.jpg", "used-doc.pdf", "used-page.jpg", "used-photo.jpg"]);
    expect(existsSync(join(sibling, "outside.jpg"))).toBe(true);
  });

  it("deletes nothing when the folder and the database do not look like a pair", () => {
    const { root, d } = setUp();
    const empty = openDb(":memory:");
    expect(uf.sweepUnusedUploads(empty, { root, now, lastTouched: byDate })).toMatchObject({ mode: "skipped", removed: 0 });
    const elsewhere = mkdtempSync(join(tmpdir(), "sweep-wrong-"));
    writeFileSync(join(elsewhere, "someone.jpg"), "x");
    age(join(elsewhere, "someone.jpg"), 2);
    expect(uf.sweepUnusedUploads(d, { root: elsewhere, now, lastTouched: byDate })).toMatchObject({ mode: "skipped", removed: 0 });
    expect(existsSync(join(elsewhere, "someone.jpg"))).toBe(true);
    expect(uf.sweepUnusedUploads(d, { root: join(root, "missing"), now })).toMatchObject({ mode: "skipped" });
    // A damaged photo list still protects the files it names.
    d.prepare("UPDATE notes SET image_paths = 'oops /api/uploads/used-photo.jpg'").run();
    uf.sweepUnusedUploads(d, { root, now, lastTouched: byDate });
    expect(existsSync(join(root, "used-photo.jpg"))).toBe(true);
  });

  it("a file just copied in with an old date (a restore) counts as new", () => {
    const { root, d } = setUp();
    expect(uf.sweepUnusedUploads(d, { root, now })).toMatchObject({ mode: "swept", removed: 0 });
    expect(existsSync(join(root, "old-orphan.jpg"))).toBe(true);
  });

  it("only counts on its first day, then removes; UPLOAD_SWEEP=off stops it", () => {
    const { root, d } = setUp();
    const opts = { lastTouched: byDate };
    const first = uf.runUploadSweep(d, root, new Date(now), opts);
    expect(first).toMatchObject({ mode: "first-look", removed: 1 });
    expect(existsSync(join(root, "old-orphan.jpg"))).toBe(true);
    expect(maintenanceRecord(d, uf.SWEEP_FIRST_LOOK)).toMatchObject({ would_remove: 1 });
    expect(uf.runUploadSweep(d, root, new Date(now + 12 * 3600_000), opts)).toMatchObject({ mode: "first-look" });
    expect(existsSync(join(root, "old-orphan.jpg"))).toBe(true);
    expect(uf.runUploadSweep(d, root, new Date(now + DAY + 1000), { ...opts, off: true })).toMatchObject({ mode: "skipped", reason: "UPLOAD_SWEEP=off" });
    expect(existsSync(join(root, "old-orphan.jpg"))).toBe(true);
    expect(uf.runUploadSweep(d, root, new Date(now + DAY + 1000), { ...opts, off: false })).toMatchObject({ mode: "swept", removed: 2 });
    expect(existsSync(join(root, "old-orphan.jpg")) || existsSync(join(root, "new-orphan.jpg"))).toBe(false);
  });

  it("runs from the hourly retention job", () => {
    const source = readFileSync(new URL("../src/retention.ts", import.meta.url), "utf8");
    expect(source).toMatch(/runUploadSweep\(db, uploadDir, now\)/);
    expect(source).toMatch(/cleanStoredImagesOnce\(db, uploadDir\)/);
  });
});

describe("uploads are hers only", () => {
  it("serves her files to her, to nobody else, and a damaged note does not break the rest", async () => {
    const photo = await withGps("jpeg");
    writeFileSync(join(uploads, "own-photo.jpg"), photo);
    writeFileSync(join(uploads, "own-doc.pdf"), pdfOf(1));
    writeFileSync(join(uploads, "own-page.jpg"), "p");
    db.prepare("INSERT INTO notes (user_id, created_at, image_paths) VALUES (?, datetime('now'), '[\"/api/uploads/own-photo.jpg\"]')").run(A);
    db.prepare("INSERT INTO notes (user_id, created_at, image_paths) VALUES (?, datetime('now'), 'not json')").run(A);
    const mat = Number(db.prepare("INSERT INTO materials (user_id, course_code, filename, file_type, file_path, created_at) VALUES (?, 'ACC1101', 'd', 'pdf', '/api/uploads/own-doc.pdf', datetime('now'))").run(A).lastInsertRowid);
    db.prepare("INSERT INTO material_pages (material_id, page_num, image_path, created_at) VALUES (?, 1, '/api/uploads/own-page.jpg', datetime('now'))").run(mat);
    for (const name of ["own-photo.jpg", "own-doc.pdf", "own-page.jpg"]) {
      const mine = await fetch(`${base}/uploads/${name}`);
      expect(mine.status, name).toBe(200);
      expect(mine.headers.get("cache-control")).toBe("private, no-store");
      expect(mine.headers.get("x-content-type-options")).toBe("nosniff");
      expect((await fetch(`${base}/uploads/${name}`, { headers: { "x-user": B } })).status, name).toBe(404);
    }
    // A web page stored as "text" before uploads were limited is only ever downloaded, never shown as a page.
    writeFileSync(join(uploads, "mat_old_page.html"), "<script>alert(1)</script>");
    db.prepare("INSERT INTO materials (user_id, course_code, filename, file_type, file_path, created_at) VALUES (?, 'ACC1101', 'page.html', 'text', '/api/uploads/mat_old_page.html', datetime('now'))").run(A);
    const page = await fetch(`${base}/uploads/mat_old_page.html`);
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toBe("application/octet-stream");
    expect(page.headers.get("content-disposition")).toMatch(/^attachment/);
    expect((await fetch(`${base}/uploads/own-photo.jpg`)).headers.get("content-type")).toBe("image/jpeg");
    expect((await fetch(`${base}/uploads/..%2Fown-photo.jpg`)).status).toBe(404);
    expect((await fetch(`${base}/uploads/nobody.jpg`)).status).toBe(404);
  });
});

describe("chapters are hers only", () => {
  it("another account cannot delete her chapter's text or attach pages to it; deleting hers keeps the questions and tasks", async () => {
    const mat = Number(db.prepare("INSERT INTO materials (user_id, course_code, filename, file_type, file_path, created_at) VALUES (?, 'ACC1101', 'c', 'text', '/api/uploads/ch.txt', datetime('now'))").run(A).lastInsertRowid);
    const chapter = Number(db.prepare("INSERT INTO chapters (user_id, course_code, name, created_at) VALUES (?, 'ACC1101', 'ch', datetime('now'))").run(A).lastInsertRowid);
    db.prepare("INSERT INTO material_chunks (chapter_id, material_id, start_page, end_page, content_text, created_at) VALUES (?, ?, 1, 1, 't', datetime('now'))").run(chapter, mat);
    const bMat = Number(db.prepare("INSERT INTO materials (user_id, course_code, filename, file_type, file_path, created_at) VALUES (?, 'ACC1101', 'b', 'text', '/api/uploads/bch.txt', datetime('now'))").run(B).lastInsertRowid);
    db.prepare("INSERT INTO material_pages (material_id, page_num, extracted_text, created_at) VALUES (?, 1, 'B text', datetime('now'))").run(bMat);

    expect((await fetch(`${base}/chapters/${chapter}`, { method: "DELETE", headers: { "x-user": B } })).status).toBe(404);
    expect(db.prepare("SELECT COUNT(*) n FROM material_chunks WHERE chapter_id = ?").get(chapter)).toEqual({ n: 1 });
    const assign = await fetch(`${base}/chapters/assign-pages`, {
      method: "POST", headers: { "x-user": B, "content-type": "application/json" },
      body: JSON.stringify({ material_id: bMat, assignments: [{ chapter_id: chapter, start_page: 1, end_page: 1 }] }),
    });
    expect(assign.status).toBe(404);
    expect(db.prepare("SELECT COUNT(*) n FROM material_chunks WHERE chapter_id = ?").get(chapter)).toEqual({ n: 1 });

    const q = Number(db.prepare("INSERT INTO questions (user_id, course_code, question, chapter_id) VALUES (?, 'ACC1101', 'q', ?)").run(A, chapter).lastInsertRowid);
    const plan = Number(db.prepare("INSERT INTO study_plans (user_id, generated_at, settings_json) VALUES (?, datetime('now'), '{}')").run(A).lastInsertRowid);
    const task = Number(db.prepare("INSERT INTO study_tasks (plan_id, course_code, date, task_type, chapter_id, description, minutes) VALUES (?, 'ACC1101', '2026-12-01', 'read', ?, 'read', 30)").run(plan, chapter).lastInsertRowid);
    expect((await fetch(`${base}/chapters/${chapter}`, { method: "DELETE" })).status).toBe(200);
    expect(db.prepare("SELECT chapter_id FROM questions WHERE id = ?").get(q)).toEqual({ chapter_id: null });
    expect(db.prepare("SELECT chapter_id FROM study_tasks WHERE id = ?").get(task)).toEqual({ chapter_id: null });
    expect(db.prepare("SELECT COUNT(*) n FROM chapters WHERE id = ?").get(chapter)).toEqual({ n: 0 });
  });
});

describe("the words the student reads", () => {
  it("each new text is in Thai and English", () => {
    const i18n = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of ["notes.deleteMessage", "notes.photoUnreadable", "lib.deleteDocMsg", "lib.pickFile", "lib.uploadType", "lib.imageUnreadable",
      "lib.pdfUnreadable", "lib.pdfTooLong", "lib.textUnreadable", "lib.fileTooLarge"]) {
      expect(i18n.split(`"${key}":`).length - 1, key).toBe(2);
    }
    // The delete dialogs say what really goes (they used to promise chapters went with a document).
    expect(i18n).toMatch(/"lib\.deleteDocMsg": "The file, its page pictures, the text read from it, and the exam and quiz questions made only from it are deleted too\. Your chapters stay\./);
    const notes = readFileSync(new URL("../../client/src/screens/Notes.tsx", import.meta.url), "utf8");
    const lecture = readFileSync(new URL("../../client/src/components/PersonalLectureNotes.tsx", import.meta.url), "utf8");
    for (const src of [notes, lecture]) expect(src).toMatch(/title=\{t\("notes\.deleteTitle"\)\}\s*message=\{t\("notes\.deleteMessage"\)\}/);
    const library = readFileSync(new URL("../../client/src/screens/Library.tsx", import.meta.url), "utf8");
    expect(library).toMatch(/aria-label=\{t\("lib\.pickFile"\)\}/);
    expect(library).not.toMatch(/accept="[^"]*heic/i);
  });
});

describe("an upload named anywhere else is never swept (a column missing from the registry)", () => {
  it("a realistic database (every table a student fills) names uploads only in UPLOAD_COLUMNS", async () => {
    const { studentData } = await import("./helpers/studentData.js");
    const { seedDatabase } = await import("../src/seed.js");
    const d = openDb(":memory:");
    seedDatabase(d, { reset: false });
    const dir = mkdtempSync(join(tmpdir(), "uploads-elsewhere-"));
    const data = studentData(d, dir);
    data.shared();
    data.fill(findOrCreateUser(d, { email: "fill@example.test" }), "f");
    expect(uf.referencedUploadNames(d).size).toBeGreaterThan(0); // the fill does store uploads
    expect(uf.uploadNamesElsewhere(d).columns, "a column names an upload: add it to UPLOAD_COLUMNS (uploadFiles.ts)").toEqual([]);
    d.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("the sweep keeps a file a NEW column names inside JSON, and reports the column (never the file name)", () => {
    const d = openDb(":memory:");
    const dir = mkdtempSync(join(tmpdir(), "uploads-gallery-"));
    const u = findOrCreateUser(d, { email: "gallery@example.test" });
    d.prepare("INSERT INTO notes (user_id, created_at, image_paths) VALUES (?, datetime('now'), ?)").run(u, JSON.stringify(["/api/uploads/registered.jpg"]));
    d.exec("CREATE TABLE gallery (id INTEGER PRIMARY KEY, blocks_json TEXT)");
    d.prepare("INSERT INTO gallery (blocks_json) VALUES (?)").run(JSON.stringify([{ type: "image", src: "/api/uploads/in-json.jpg" }]));
    for (const n of ["registered.jpg", "in-json.jpg", "orphan.jpg"]) writeFileSync(join(dir, n), "x");
    const old = Date.now() + 2 * uf.SWEEP_MIN_AGE_MS;
    const r = uf.sweepUnusedUploads(d, { root: dir, now: old });
    expect(r.names).toEqual(["orphan.jpg"]);
    expect(r.unregistered).toEqual(["gallery.blocks_json"]);
    expect(readdirSync(dir).sort()).toEqual(["in-json.jpg", "registered.jpg"]);
    expect(readFileSync(new URL("../src/retention.ts", import.meta.url), "utf8")).toMatch(/r\.unregistered\?\.length/);
    d.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("upload addresses are built only where the registry knows them (a new place must be reviewed)", () => {
    const dir = new URL("../src/", import.meta.url);
    const builders = readdirSync(dir).filter((f) => f.endsWith(".ts"))
      .filter((f) => /`\/api\/uploads\/\$\{|UPLOAD_PREFIX \+/.test(readFileSync(new URL(f, dir), "utf8")))
      .sort();
    expect(builders, "a new file stores upload addresses: add its column to UPLOAD_COLUMNS, then to this list").toEqual(["materials.ts", "notes.ts", "uploadFiles.ts", "uploads.ts"]);
  });
});
