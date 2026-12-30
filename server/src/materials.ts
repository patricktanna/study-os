/**
 * Phase 1: Material upload, text extraction, page preview, chapter management.
 * Handles PDF, images (JPG/PNG/WEBP/HEIC) and plain text uploads per course. Pictures are stored
 * without their hidden details (storedImages.ts); a refused upload leaves no file; deleting a
 * document deletes its files and what was made from it alone (owner 2026-12-02, decisions 4(b), 4(c)).
 */
import { Router, type Request } from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { writeFile, mkdir, readFile, rename, stat, unlink } from "node:fs/promises";
import { join, extname, basename } from "node:path";
import { z } from "zod";
import type { DB } from "./db.js";
import type { LectureChanged } from "./createdLectureNotes.js";
import { getLecture } from "./savedLectures.js";
import { env } from "./env.js";
import {
  extractPdfText,
  renderPdfPage,
  ocrPage,
  isThaiTextGarbled,
  getPdfPageCount,
} from "./pdf.js";
import {
  isAiConfigured,
  AiNotConfiguredError,
  aiAllowed,
  assertAiAllowed,
  aiText,
  generateNoteLearning,
  hasLeakedCjk,
  hasLeakedForeignText,
  isForeignLanguageCourse,
  noteModelCall,
  sendAiError,
  AiConsentRequired,
} from "./ai.js";
import { AI_CONSENT_REQUIRED, hasAiConsent } from "./aiConsent.js";
import { documentPicture, stripImageMetadata } from "./storedImages.js";
import { removeMaterialPageImages, removeUnusedUploads, uploadsOfMaterial } from "./uploadFiles.js";

const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100 MB
const MAX_PAGES = 500;

// The upload lands under a name of ours (never the name or extension she gave it) and is only
// kept once it has been checked; see storeMaterial.
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      mkdir(env.uploadDir, { recursive: true }).then(() => cb(null, env.uploadDir), (err) => cb(err, env.uploadDir));
    },
    filename: (_req, _file, cb) => cb(null, `incoming_${randomUUID()}.part`),
  }),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
});

/** The kinds of file a document may be, by the end of its name (anything else is refused). */
const UPLOAD_TYPES: Record<string, "pdf" | "image" | "text"> = {
  ".pdf": "pdf", ".jpg": "image", ".jpeg": "image", ".png": "image", ".webp": "image", ".heic": "image", ".heif": "image", ".txt": "text",
};

/** Plain text, as a text file must be: UTF-8 with no zero bytes (a picture renamed .txt is refused). */
function isPlainText(buf: Buffer): boolean {
  if (buf.includes(0)) return false;
  try { new TextDecoder("utf-8", { fatal: true }).decode(buf); return true; } catch { return false; }
}

type Outcome = { status: number; body: Record<string, unknown>; keep?: string };

/**
 * Check an uploaded document and decide what is kept. Every file this request wrote is listed in
 * `written`; the route deletes all of them except `keep` before it answers, so a refused or failed
 * upload leaves nothing behind, and a picture's original (a HEIC included) goes once its clean
 * copy is saved.
 */
async function storeMaterial(db: DB, req: Request, written: string[]): Promise<Outcome> {
  const refuse = (status: number, body: Record<string, unknown>): Outcome => ({ status, body });
  const userId = req.user!.id;
  const courseCode = req.body?.course_code as string;
  const materialKind = (req.body?.material_kind as string) || "textbook";
  const file = req.file;
  if (!courseCode) return refuse(400, { error: "ต้องระบุรหัสวิชา" });
  if (!file) return refuse(400, { error: "ต้องแนบไฟล์" });
  if (!db.prepare("SELECT code FROM courses WHERE code = ?").get(courseCode)) return refuse(404, { error: "ไม่พบวิชานี้" });
  if (!["textbook", "past_exam", "notes", "other"].includes(materialKind)) return refuse(400, { error: "ประเภทเอกสารไม่ถูกต้อง" });
  const fileType = UPLOAD_TYPES[extname(file.originalname).toLowerCase()];
  if (!fileType) return refuse(415, { error: "อัปโหลดได้เฉพาะไฟล์ PDF, JPG, PNG, WEBP, HEIC หรือ TXT", code: "UPLOAD_TYPE" });

  const buf = await readFile(file.path);
  let totalPages: number | null = null;
  let keep: string;
  if (fileType === "image") {
    // Stored without where and when it was taken (storedImages.ts); unreadable pictures are refused.
    let picture: Awaited<ReturnType<typeof documentPicture>>;
    try { picture = await documentPicture(buf); } catch {
      return refuse(415, { error: "เปิดรูปนี้ไม่ได้ ลองบันทึกเป็น JPG หรือ PNG แล้วอัปโหลดใหม่", code: "IMAGE_UNREADABLE" });
    }
    keep = join(env.uploadDir, `mat_${randomUUID()}.${picture.ext}`);
    written.push(keep);
    await writeFile(keep, picture.data, { mode: 0o600 });
    totalPages = 1;
  } else {
    if (fileType === "pdf") {
      try { totalPages = await getPdfPageCount(buf); } catch {
        return refuse(400, { error: "เปิดไฟล์ PDF นี้ไม่ได้", code: "PDF_UNREADABLE" });
      }
      if (totalPages > MAX_PAGES) {
        return refuse(400, { error: `PDF มี ${totalPages} หน้า เกินขีดจำกัด ${MAX_PAGES} หน้า`, code: "PDF_TOO_LONG", pages: totalPages, max: MAX_PAGES });
      }
    } else if (!isPlainText(buf)) {
      return refuse(415, { error: "อ่านไฟล์ข้อความนี้ไม่ได้ บันทึกเป็นข้อความธรรมดา (UTF-8) แล้วอัปโหลดใหม่", code: "TEXT_UNREADABLE" });
    }
    keep = join(env.uploadDir, `mat_${randomUUID()}.${fileType === "pdf" ? "pdf" : "txt"}`);
    written.push(keep);
    await rename(file.path, keep);
  }

  const size = (await stat(keep)).size;
  const info = db.prepare(
    `INSERT INTO materials (user_id, course_code, filename, file_type, material_kind, file_path, file_size, total_pages, upload_status, created_at)
     VALUES (@user_id, @course_code, @filename, @file_type, @material_kind, @file_path, @file_size, @total_pages, @upload_status, @created_at)`,
  ).run({
    user_id: userId,
    course_code: courseCode,
    filename: file.originalname,
    file_type: fileType,
    material_kind: materialKind,
    file_path: `/api/uploads/${basename(keep)}`,
    file_size: size,
    total_pages: totalPages,
    upload_status: "pending",
    created_at: new Date().toISOString(),
  });
  return {
    status: 201,
    keep,
    body: { id: Number(info.lastInsertRowid), filename: file.originalname, fileType, totalPages, status: "pending" },
  };
}

/**
 * Delete one of her documents with everything made from it ALONE: its page texts and chunks, the
 * exam questions read from it, and quiz questions drawn only from it (with her answers and
 * flashcards on them; review history goes with the flashcards). Questions drawn from several
 * documents, and her chapters (they belong to the course), stay. One transaction. Returns the
 * document's files for removal, or null when it is not hers.
 */
export function deleteMaterial(db: DB, userId: string, id: number): string[] | null {
  if (!db.prepare("SELECT 1 FROM materials WHERE id = ? AND user_id = ?").get(id, userId)) return null;
  const files = uploadsOfMaterial(db, id);
  const fromThisDocumentOnly = `SELECT id FROM questions WHERE user_id = @user AND CASE WHEN json_valid(source_ref) THEN
      (source = 'past_exam' AND json_extract(source_ref, '$.material_id') = @id)
      OR (json_array_length(source_ref, '$.material_ids') = 1 AND json_extract(source_ref, '$.material_ids[0]') = @id)
    ELSE 0 END`;
  db.transaction(() => {
    const args = { user: userId, id };
    db.prepare(`DELETE FROM attempts WHERE question_id IN (${fromThisDocumentOnly})`).run(args);
    db.prepare(`DELETE FROM flashcards WHERE question_id IN (${fromThisDocumentOnly})`).run(args);
    db.prepare(`DELETE FROM questions WHERE id IN (${fromThisDocumentOnly})`).run(args);
    db.prepare("DELETE FROM material_pages WHERE material_id = ?").run(id);
    db.prepare("DELETE FROM material_chunks WHERE material_id = ?").run(id);
    db.prepare("DELETE FROM materials WHERE id = ? AND user_id = ?").run(id, userId);
  })();
  return files;
}

const materialToNoteSchema = z.object({
  title: z.string().trim().max(200).optional(),
  lecture_no: z.number().int().min(1).max(200).nullable().optional(),
  start_page: z.number().int().min(1).max(MAX_PAGES).nullable().optional(),
  end_page: z.number().int().min(1).max(MAX_PAGES).nullable().optional(),
  combine: z.boolean().optional(),
});

const MAX_NOTE_RAW_CHARS = 500_000;
const MAX_NOTE_AI_INPUT_CHARS = 40_000;

export function createMaterialsRouter(db: DB, onLectureChanged?: LectureChanged): Router {
  const router = Router();

  // --- List materials for a course ---
  router.get("/materials", (req, res) => {
    const userId = req.user!.id;
    const courseCode = req.query.course_code as string | undefined;
    let rows;
    if (courseCode) {
      rows = db
        .prepare(
          `SELECT id, course_code, filename, file_type, material_kind, file_size,
                  total_pages, pages_done, upload_status, error_message, created_at
           FROM materials WHERE course_code = ? AND user_id = ? ORDER BY created_at DESC`,
        )
        .all(courseCode, userId);
    } else {
      rows = db
        .prepare(
          `SELECT m.id, m.course_code, COALESCE(NULLIF(c.name_th,''),c.name_en) AS course_name, m.filename, m.file_type,
                  m.material_kind, m.file_size, m.total_pages, m.pages_done,
                  m.upload_status, m.created_at
           FROM materials m JOIN courses c ON c.code = m.course_code
           WHERE m.user_id = ?
           ORDER BY m.created_at DESC`,
        )
        .all(userId);
    }
    res.json({ materials: rows });
  });

  // --- Upload a material ---
  router.post("/materials/upload", (req, res, next) => {
    upload.single("file")(req, res, (err?: unknown) => {
      if (!err) return next();
      // multer removes what it wrote before reporting a limit.
      const code = err instanceof multer.MulterError ? err.code : "";
      if (code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "ไฟล์ใหญ่เกิน 100 MB", code: "FILE_TOO_LARGE" });
      if (code) return res.status(400).json({ error: "แนบได้ครั้งละ 1 ไฟล์", code: "ONE_FILE" });
      if (err instanceof Error && /Unexpected end of form|Unexpected end of multipart|Missing end boundary|Malformed part header/i.test(err.message)) {
        return res.status(400).json({ error: "การอัปโหลดถูกขัดจังหวะก่อนเสร็จ กรุณาลองใหม่อีกครั้ง", code: "UPLOAD_INCOMPLETE" });
      }
      next(err);
    });
  }, async (req, res) => {
    const written = req.file ? [req.file.path] : [];
    let outcome: Outcome;
    try {
      outcome = await storeMaterial(db, req, written);
    } catch (err) {
      console.error("[StudyOS] material upload failed:", err);
      outcome = { status: 500, body: { error: "อัปโหลดไม่สำเร็จ ลองใหม่อีกครั้ง" } };
    }
    // A refused or failed upload leaves nothing behind; a picture's original goes once its clean copy is saved.
    await Promise.allSettled(written.filter((p) => p !== outcome.keep).map((p) => unlink(p)));
    res.status(outcome.status).json(outcome.body);
  });

  // --- Process a material (extract text per page) ---
  router.post("/materials/:id/process", async (req, res) => {
    try {
      const userId = req.user!.id;
      const id = Number(req.params.id);
      const mat = db.prepare("SELECT * FROM materials WHERE id = ? AND user_id = ?").get(id, userId) as any;
      if (!mat) return res.status(404).json({ error: "ไม่พบเอกสารนี้" });
      if (mat.upload_status === "processing") {
        return res.status(409).json({ error: "กำลังดำเนินการอยู่" });
      }
      // A picture can only be read by AI: ask for her consent first. (A PDF's own text and a text
      // file are read here with no AI; its scanned pages are read only with her consent.)
      if (mat.file_type === "image" && isAiConfigured() && !hasAiConsent(db, userId)) {
        return res.status(403).json(AI_CONSENT_REQUIRED);
      }

      db.prepare("UPDATE materials SET upload_status = 'processing', pages_done = 0 WHERE id = ?").run(id);

      // Async processing — respond immediately, client polls for status
      processInBackground(db, id, mat).catch((err) => {
        console.error(`[StudyOS] process material ${id} failed:`, err);
        db.prepare("UPDATE materials SET upload_status = 'error', error_message = ? WHERE id = ?").run(
          String(err?.message ?? "unknown error"),
          id,
        );
      });

      res.json({ status: "processing", message: "เริ่มดึงข้อความแล้ว" });
    } catch (err) {
      console.error("[StudyOS] process failed:", err);
      res.status(500).json({ error: "เกิดข้อผิดพลาด" });
    }
  });

  // --- Get processing status ---
  router.get("/materials/:id/status", (req, res) => {
    const userId = req.user!.id;
    const id = Number(req.params.id);
    const mat = db
      .prepare("SELECT id, upload_status, total_pages, pages_done, error_message FROM materials WHERE id = ? AND user_id = ?")
      .get(id, userId) as any;
    if (!mat) return res.status(404).json({ error: "ไม่พบเอกสาร" });
    res.json(mat);
  });

  // --- Get pages of a material (with extracted text) ---
  router.get("/materials/:id/pages", (req, res) => {
    const userId = req.user!.id;
    const id = Number(req.params.id);
    const mat = db.prepare("SELECT id, filename, total_pages, upload_status FROM materials WHERE id = ? AND user_id = ?").get(id, userId) as any;
    if (!mat) return res.status(404).json({ error: "ไม่พบเอกสาร" });

    const pages = db
      .prepare(
        `SELECT page_num, extracted_text, extraction_method, confidence, image_path
         FROM material_pages WHERE material_id = ? ORDER BY page_num`,
      )
      .all(id);
    res.json({ material: mat, pages });
  });

  // --- Update extracted text for a page (manual correction) ---
  router.put("/materials/:materialId/pages/:pageNum", (req, res) => {
    const userId = req.user!.id;
    const materialId = Number(req.params.materialId);
    const pageNum = Number(req.params.pageNum);
    const text = String(req.body.text ?? "");

    const mat = db.prepare("SELECT id FROM materials WHERE id = ? AND user_id = ?").get(materialId, userId);
    if (!mat) return res.status(404).json({ error: "ไม่พบเอกสาร" });
    const existing = db
      .prepare("SELECT id FROM material_pages WHERE material_id = ? AND page_num = ?")
      .get(materialId, pageNum);
    if (!existing) return res.status(404).json({ error: "ไม่พบหน้านี้" });

    db.prepare(
      "UPDATE material_pages SET extracted_text = ?, extraction_method = 'manual' WHERE material_id = ? AND page_num = ?",
    ).run(text, materialId, pageNum);
    res.json({ ok: true });
  });

  // --- Delete a material: its file, page images and what was made from it alone (deleteMaterial) ---
  router.delete("/materials/:id", async (req, res) => {
    const id = Number(req.params.id);
    const files = deleteMaterial(db, req.user!.id, id);
    if (!files) return res.status(404).json({ error: "ไม่พบเอกสาร" });
    await removeUnusedUploads(db, files);
    removeMaterialPageImages(env.uploadDir, id); // including any a reading that stopped half way left
    res.json({ ok: true });
  });

  // --- Chapters for a course ---
  router.get("/chapters", (req, res) => {
    const userId = req.user!.id;
    const courseCode = req.query.course_code as string;
    if (!courseCode) return res.status(400).json({ error: "ต้องระบุรหัสวิชา" });
    const rows = db
      .prepare("SELECT * FROM chapters WHERE course_code = ? AND user_id = ? ORDER BY sort_order, id")
      .all(courseCode, userId);
    res.json({ chapters: rows });
  });

  // --- AI suggest chapters from TOC ---
  router.post("/chapters/suggest", async (req, res) => {
    try {
      const userId = req.user!.id;
      if (!isAiConfigured()) throw new AiNotConfiguredError();
      assertAiAllowed(db, userId); // her consent, before her document is read
      const materialId = Number(req.body.material_id);
      const mat = db.prepare("SELECT * FROM materials WHERE id = ? AND user_id = ?").get(materialId, userId) as any;
      if (!mat) return res.status(404).json({ error: "ไม่พบเอกสาร" });

      // Get first few pages (likely TOC) + a sample of content
      const pages = db
        .prepare(
          "SELECT page_num, extracted_text FROM material_pages WHERE material_id = ? ORDER BY page_num LIMIT 10",
        )
        .all(materialId) as Array<{ page_num: number; extracted_text: string | null }>;

      const textSample = pages
        .filter((p) => p.extracted_text)
        .map((p) => `--- หน้า ${p.page_num} ---\n${p.extracted_text}`)
        .join("\n\n");

      if (!textSample.trim()) {
        return res.status(400).json({ error: "ยังไม่มีข้อความในเอกสาร ดึงข้อความก่อน" });
      }

      const { text: raw } = await aiText(
        { db, userId },
        "chapter_suggest",
        `จากสารบัญหรือเนื้อหาด้านล่าง ให้แบ่งบท/หัวข้อ พร้อมระบุหน้าเริ่มต้น (ถ้ารู้)
ตอบเป็น JSON: {"chapters": [{"name": "ชื่อบท", "start_page": 1}]}

${textSample}`,
        2000,
        "You extract chapter/topic structure from Thai textbook content. Return JSON only.",
      );
      let chapters: Array<{ name: string; start_page?: number }> = [];
      try {
        const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
        const jsonStr = fence ? fence[1] : raw;
        const parsed = JSON.parse(jsonStr.trim().startsWith("{") ? jsonStr : `{${jsonStr}}`);
        chapters = parsed.chapters ?? [];
      } catch {
        chapters = [{ name: "บทที่ 1" }];
      }

      res.json({ suggested: chapters });
    } catch (err) {
      sendAiError(res, err, "[StudyOS] materials error:");
    }
  });

  // --- Create chapters (batch) ---
  router.post("/chapters", (req, res) => {
    const userId = req.user!.id;
    const courseCode = req.body.course_code as string;
    const chapters = req.body.chapters as Array<{ name: string; start_page?: number }>;
    if (!courseCode || !Array.isArray(chapters) || chapters.length === 0) {
      return res.status(400).json({ error: "ต้องระบุวิชาและรายชื่อบท" });
    }

    const insert = db.prepare(
      "INSERT INTO chapters (user_id, course_code, name, sort_order, ai_suggested, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    );
    const now = new Date().toISOString();
    const ids: number[] = [];
    for (let i = 0; i < chapters.length; i++) {
      const info = insert.run(userId, courseCode, chapters[i].name, i, 1, now);
      ids.push(Number(info.lastInsertRowid));
    }
    res.status(201).json({ ids });
  });

  // --- Update a chapter ---
  router.put("/chapters/:id", (req, res) => {
    const userId = req.user!.id;
    const id = Number(req.params.id);
    const name = req.body.name as string;
    if (!name) return res.status(400).json({ error: "ต้องระบุชื่อบท" });
    db.prepare("UPDATE chapters SET name = ?, ai_suggested = 0 WHERE id = ? AND user_id = ?").run(name, id, userId);
    res.json({ ok: true });
  });

  // --- Delete a chapter (hers only). Questions and study tasks on it stay, without the chapter. ---
  router.delete("/chapters/:id", (req, res) => {
    const userId = req.user!.id;
    const id = Number(req.params.id);
    if (!db.prepare("SELECT 1 FROM chapters WHERE id = ? AND user_id = ?").get(id, userId)) {
      return res.status(404).json({ error: "ไม่พบบทนี้" });
    }
    db.transaction(() => {
      db.prepare("UPDATE questions SET chapter_id = NULL WHERE chapter_id = ?").run(id);
      db.prepare("UPDATE study_tasks SET chapter_id = NULL WHERE chapter_id = ?").run(id);
      db.prepare("DELETE FROM material_chunks WHERE chapter_id = ?").run(id);
      db.prepare("DELETE FROM chapters WHERE id = ? AND user_id = ?").run(id, userId);
    })();
    res.json({ ok: true });
  });

  // --- Auto-assign pages to chapters ---
  router.post("/chapters/assign-pages", (req, res) => {
    const userId = req.user!.id;
    const materialId = Number(req.body.material_id);
    const assignments = req.body.assignments as Array<{
      chapter_id: number;
      start_page: number;
      end_page: number;
    }>;

    if (!materialId || !Array.isArray(assignments)) {
      return res.status(400).json({ error: "ต้องระบุเอกสารและการแบ่งหน้า" });
    }

    const mat = db.prepare("SELECT id, course_code FROM materials WHERE id = ? AND user_id = ?").get(materialId, userId) as
      { id: number; course_code: string } | undefined;
    if (!mat) return res.status(404).json({ error: "ไม่พบเอกสาร" });
    // Only her own chapters of this document's course.
    const ownChapter = db.prepare("SELECT 1 FROM chapters WHERE id = ? AND user_id = ? AND course_code = ?");
    if (!assignments.every((a) => ownChapter.get(Number(a?.chapter_id), userId, mat.course_code))) {
      return res.status(404).json({ error: "ไม่พบบทนี้" });
    }

    db.prepare("DELETE FROM material_chunks WHERE material_id = ?").run(materialId);

    const insertChunk = db.prepare(
      `INSERT INTO material_chunks (chapter_id, material_id, start_page, end_page, content_text, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const now = new Date().toISOString();

    for (const a of assignments) {
      // Gather text from pages in range
      const pages = db
        .prepare(
          "SELECT extracted_text FROM material_pages WHERE material_id = ? AND page_num BETWEEN ? AND ? ORDER BY page_num",
        )
        .all(materialId, a.start_page, a.end_page) as Array<{ extracted_text: string | null }>;
      const text = pages.map((p) => p.extracted_text ?? "").join("\n\n");
      if (text.trim()) {
        insertChunk.run(a.chapter_id, materialId, a.start_page, a.end_page, text, now);
      }
    }

    res.json({ ok: true });
  });

  // --- Parse past exam (extract Q&A) ---
  router.post("/materials/:id/parse-exam", async (req, res) => {
    try {
      const userId = req.user!.id;
      if (!isAiConfigured()) throw new AiNotConfiguredError();
      assertAiAllowed(db, userId); // her consent, before her exam paper is read
      const id = Number(req.params.id);
      const mat = db.prepare("SELECT * FROM materials WHERE id = ? AND user_id = ?").get(id, userId) as any;
      if (!mat) return res.status(404).json({ error: "ไม่พบเอกสาร" });

      // Gather all extracted text
      const pages = db
        .prepare("SELECT extracted_text FROM material_pages WHERE material_id = ? ORDER BY page_num")
        .all(id) as Array<{ extracted_text: string | null }>;
      const fullText = pages.map((p) => p.extracted_text ?? "").join("\n\n");
      if (!fullText.trim()) {
        return res.status(400).json({ error: "ยังไม่มีข้อความ ดึงข้อความจากเอกสารก่อน" });
      }

      const { text: raw } = await aiText(
        { db, userId },
        "parse_exam",
        `จากข้อสอบเก่าด้านล่าง แยกทุกข้อออกมาเป็น JSON:
{"questions": [
  {"question": "คำถาม", "type": "mcq", "choices": ["ก.","ข.","ค.","ง."], "correct_answer": "ก.", "topic": "หัวข้อ"}
]}
- ถ้าเป็นปรนัย ใส่ตัวเลือกทั้งหมดและเฉลย (ถ้ามี) ถ้าไม่มีเฉลยใส่ correct_answer เป็น null
- ถ้าเป็นอัตนัย ใส่ type "short" และ choices เป็น []
- ใส่ topic ที่เหมาะสมจากเนื้อหาคำถาม

ข้อสอบ:
${fullText.slice(0, 15000)}`,
        8000,
        "You extract exam questions from Thai university past exam papers. Return JSON only.",
      );
      let questions: Array<{
        question: string;
        type: string;
        choices: string[];
        correct_answer: string | null;
        topic: string | null;
      }> = [];
      try {
        const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
        const jsonStr = fence ? fence[1].trim() : raw.trim();
        const brace = jsonStr.startsWith("{") ? jsonStr : jsonStr.match(/\{[\s\S]*\}/)?.[0] ?? "{}";
        const parsed = JSON.parse(brace);
        questions = parsed.questions ?? [];
      } catch {
        return res.status(502).json({ error: "AI แยกข้อสอบไม่สำเร็จ ลองใหม่" });
      }

      // Save to questions table
      const insert = db.prepare(
        `INSERT INTO questions (user_id, course_code, topic, question, model_answer, type, choices_json, source, difficulty, explanation_th, source_ref)
         VALUES (@user_id, @course_code, @topic, @question, @model_answer, @type, @choices_json, 'past_exam', 2, NULL, @source_ref)`,
      );

      const saved: Array<{ id: number; question: string; type: string }> = [];
      for (const q of questions) {
        const info = insert.run({
          user_id: userId,
          course_code: mat.course_code,
          topic: q.topic || null,
          question: q.question,
          model_answer: q.correct_answer || "",
          type: q.type === "mcq" ? "mcq" : "short",
          choices_json: q.choices.length ? JSON.stringify(q.choices) : null,
          source_ref: JSON.stringify({ material_id: id, filename: mat.filename }),
        });
        saved.push({ id: Number(info.lastInsertRowid), question: q.question, type: q.type });
      }

      res.json({ parsed: saved.length, questions: saved });
    } catch (err) {
      sendAiError(res, err, "[StudyOS] materials error:");
    }
  });

  // --- Turn an extracted document (or page range) into a private study note, optionally woven into a lecture's notes ---
  router.post("/materials/:id/to-note", async (req, res) => {
    try {
      const userId = req.user!.id;
      const id = Number(req.params.id);
      const parsed = materialToNoteSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({ error: "ข้อมูลไม่ถูกต้อง" });
      }
      const { title, lecture_no, start_page, end_page, combine } = parsed.data;
      if (start_page != null && end_page != null && start_page > end_page) {
        return res.status(400).json({ error: "หน้าเริ่มต้นต้องไม่มากกว่าหน้าสุดท้าย" });
      }

      const mat = db.prepare("SELECT * FROM materials WHERE id = ? AND user_id = ?").get(id, userId) as
        | { id: number; course_code: string; filename: string; upload_status: string }
        | undefined;
      if (!mat) return res.status(404).json({ error: "ไม่พบเอกสาร" });

      let lectureId: number | null = null;
      let resolvedLectureNo: number | null = null;
      if (lecture_no != null) {
        const lecture = getLecture(db, userId, mat.course_code, lecture_no);
        if (!lecture) return res.status(400).json({ error: "ไม่พบบทเรียนของวิชานี้" });
        lectureId = lecture.id;
        resolvedLectureNo = lecture_no;
      }

      const pages = (
        start_page != null || end_page != null
          ? db
              .prepare(
                `SELECT page_num, extracted_text
                 FROM material_pages
                 WHERE material_id = ? AND page_num BETWEEN ? AND ?
                 ORDER BY page_num`,
              )
              .all(id, start_page ?? 1, end_page ?? MAX_PAGES)
          : db
              .prepare("SELECT page_num, extracted_text FROM material_pages WHERE material_id = ? ORDER BY page_num")
              .all(id)
      ) as Array<{ page_num: number; extracted_text: string | null }>;

      const nonEmptyPages = pages
        .map((p) => ({ page_num: p.page_num, text: (p.extracted_text ?? "").trim() }))
        .filter((p) => p.text.length > 0);
      if (nonEmptyPages.length === 0) {
        return res.status(400).json({ error: "ยังไม่มีข้อความ ดึงข้อความจากเอกสารก่อน" });
      }

      const joined =
        nonEmptyPages.length === 1
          ? nonEmptyPages[0].text
          : nonEmptyPages.map((p) => `[หน้า ${p.page_num}]\n${p.text}`).join("\n\n");
      const rawText = joined.length > MAX_NOTE_RAW_CHARS ? joined.slice(0, MAX_NOTE_RAW_CHARS) : joined;

      const defaultTitle = mat.filename.replace(/\.[^.]{1,8}$/, "").trim() || mat.filename;
      const rangeSuffix =
        start_page != null || end_page != null
          ? ` (p.${start_page ?? nonEmptyPages[0].page_num}–${end_page ?? nonEmptyPages[nonEmptyPages.length - 1].page_num})`
          : "";
      const noteTitle = (title && title.length > 0 ? title : `${defaultTitle}${rangeSuffix}`).slice(0, 200);

      // Follow the exact same AI consent rule as POST /api/notes:
      // summarize only with current consent; otherwise still save the private note cleanly.
      let aiOff = isAiConfigured() && !hasAiConsent(db, userId);
      const summarizeOnSave = isAiConfigured() && aiAllowed(db, userId);
      let learning = {
        summary_md: "",
        mindmap_md: "",
        key_terms: [] as { term: string; definition: string }[],
        topics: [] as string[],
      };
      let aiSkipped = false;
      if (summarizeOnSave) {
        try {
          learning = await generateNoteLearning(
            noteModelCall({ db, userId }, { text: rawText.slice(0, MAX_NOTE_AI_INPUT_CHARS), images: [] }),
            !hasLeakedCjk(rawText),
            !isForeignLanguageCourse(mat.course_code) && !hasLeakedForeignText(rawText),
          );
        } catch (err) {
          if (err instanceof AiConsentRequired) aiOff = true;
          else console.error("[StudyOS] material-to-note AI summary failed, saving note without it:", err);
          aiSkipped = true;
        }
      } else {
        aiSkipped = true;
      }

      const noteId = db.transaction(() => {
        const info = db
          .prepare(
            `INSERT INTO notes
               (user_id, course_code, lecture_id, created_at, title, raw_text, image_paths, handwriting_image_index,
                ai_summary_md, ai_mindmap_md, ai_terms_json, ai_topics_json)
             VALUES (@user_id, @course_code, @lecture_id, @created_at, @title, @raw_text, '[]', NULL,
                     @ai_summary_md, @ai_mindmap_md, @ai_terms_json, @ai_topics_json)`,
          )
          .run({
            user_id: userId,
            course_code: mat.course_code,
            lecture_id: lectureId,
            created_at: new Date().toISOString(),
            title: noteTitle,
            raw_text: rawText,
            ai_summary_md: learning.summary_md || null,
            ai_mindmap_md: learning.mindmap_md || null,
            ai_terms_json: JSON.stringify(learning.key_terms),
            ai_topics_json: JSON.stringify(learning.topics),
          });
        const createdId = Number(info.lastInsertRowid);
        if (mat.course_code) {
          const insTopic = db.prepare("INSERT OR IGNORE INTO topics (course_code, name, mastery, user_id) VALUES (?, ?, 0, ?)");
          for (const tag of learning.topics) insTopic.run(mat.course_code, tag, userId);
        }
        if (lectureId !== null && combine !== false && aiAllowed(db, userId)) {
          db.prepare(
            `INSERT INTO lecture_note_layouts(user_id, lecture_id, mode) VALUES (?, ?, 'combined')
             ON CONFLICT(user_id, lecture_id) DO UPDATE SET mode = 'combined'`,
          ).run(userId, lectureId);
        }
        return createdId;
      })();

      if (lectureId !== null) {
        onLectureChanged?.(userId, lectureId);
      }

      return res.status(201).json({
        id: noteId,
        course_code: mat.course_code,
        lecture_id: lectureId,
        lecture_no: resolvedLectureNo,
        title: noteTitle,
        ...learning,
        ai_skipped: aiSkipped,
        ai_off: aiOff,
      });
    } catch (err) {
      sendAiError(res, err, "[StudyOS] material-to-note failed:");
    }
  });

  // --- Get past exam questions for a course ---
  router.get("/past-exams", (req, res) => {
    const userId = req.user!.id;
    const courseCode = req.query.course_code as string;
    if (!courseCode) return res.status(400).json({ error: "ต้องระบุรหัสวิชา" });
    const rows = db
      .prepare(
        `SELECT id, topic, question, type, choices_json, source_ref
         FROM questions WHERE course_code = ? AND user_id = ? AND source = 'past_exam'
         ORDER BY id`,
      )
      .all(courseCode, userId);
    res.json({
      questions: (rows as any[]).map((r) => ({
        id: r.id,
        topic: r.topic,
        question: r.question,
        type: r.type,
        choices: r.choices_json ? JSON.parse(r.choices_json) : [],
        sourceRef: r.source_ref ? JSON.parse(r.source_ref) : null,
      })),
    });
  });

  return router;
}

// --- Background PDF processing ---
async function processInBackground(db: DB, materialId: number, mat: any): Promise<void> {
  const filePath = mat.file_path.replace("/api/uploads/", "");
  const fullPath = join(env.uploadDir, filePath);
  // AI reads pictures and scanned pages only with her consent (aiAllowed); the gateway checks it
  // again for every page, so a "no" given while a long document is being read stops the rest.
  const canUseAi = isAiConfigured() && aiAllowed(db, mat.user_id);
  const who = { db, userId: mat.user_id as string };

  if (mat.file_type === "image") {
    // Single image: OCR it
    const buf = await readFile(fullPath);
    let text = "";
    let method: "pdf_text" | "ai_ocr" = "ai_ocr";
    let confidence = 0.5;

    if (canUseAi) {
      try {
        const ocr = await ocrPage(who, buf);
        text = ocr.text;
        confidence = ocr.confidence;
      } catch (err) {
        // She said no while it was being read: nothing was sent, the picture is kept with no text.
        if (!(err instanceof AiConsentRequired)) throw err;
      }
    }

    if (!db.prepare("SELECT 1 FROM materials WHERE id = ?").get(materialId)) return; // deleted while it was read
    db.prepare(
      `INSERT INTO material_pages (material_id, page_num, extracted_text, extraction_method, confidence, created_at)
       VALUES (?, 1, ?, ?, ?, ?)`,
    ).run(materialId, text, method, confidence, new Date().toISOString());
    db.prepare("UPDATE materials SET pages_done = 1, upload_status = 'done' WHERE id = ?").run(materialId);
    return;
  }

  if (mat.file_type === "text") {
    const text = await readFile(fullPath, "utf-8");
    db.prepare(
      `INSERT INTO material_pages (material_id, page_num, extracted_text, extraction_method, confidence, created_at)
       VALUES (?, 1, ?, 'pdf_text', 1.0, ?)`,
    ).run(materialId, text, new Date().toISOString());
    db.prepare("UPDATE materials SET pages_done = 1, total_pages = 1, upload_status = 'done' WHERE id = ?").run(
      materialId,
    );
    return;
  }

  // PDF processing
  const buf = await readFile(fullPath);
  const pdfPages = await extractPdfText(buf);

  const insertPage = db.prepare(
    `INSERT OR REPLACE INTO material_pages (material_id, page_num, extracted_text, extraction_method, confidence, image_path, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const updateProgress = db.prepare("UPDATE materials SET pages_done = ? WHERE id = ?");
  const stillHere = db.prepare("SELECT 1 FROM materials WHERE id = ? AND file_path = ?");
  const now = () => new Date().toISOString();

  for (const page of pdfPages) {
    // She deleted the document while it was being read: stop, and write no more page images.
    if (!stillHere.get(materialId, mat.file_path)) return;
    let text = page.text;
    let method: "pdf_text" | "ai_ocr" = "pdf_text";
    let confidence = 1.0;
    let imagePath: string | null = null;

    if (isThaiTextGarbled(text)) {
      // A scanned or garbled page: read it with AI, with her consent (asked again for each page)
      if (canUseAi && aiAllowed(db, mat.user_id)) {
        try {
          // Every stored picture goes through storedImages.ts (a rendered page carries nothing, but the rule holds).
          const imgBuf = stripImageMetadata(await renderPdfPage(buf, page.pageNum));
          if (!stillHere.get(materialId, mat.file_path)) return;
          const imgName = `mat_${materialId}_p${page.pageNum}.jpg`;
          await writeFile(join(env.uploadDir, imgName), imgBuf, { mode: 0o600 });
          imagePath = `/api/uploads/${imgName}`;

          // Checked again right before the page leaves: deleted while the image was written, it is not sent.
          if (!stillHere.get(materialId, mat.file_path)) {
            await unlink(join(env.uploadDir, imgName)).catch(() => undefined);
            return;
          }
          const ocr = await ocrPage(who, imgBuf);
          text = ocr.text;
          method = "ai_ocr";
          confidence = ocr.confidence;
        } catch (err) {
          console.error(`[StudyOS] OCR failed for page ${page.pageNum}:`, (err as Error)?.name ?? "error");
          // Keep the garbled text rather than nothing
        }
      }
    }

    try {
      insertPage.run(materialId, page.pageNum, text, method, confidence, imagePath, now());
    } catch (err) {
      // Deleted meanwhile (the page's row cannot point at it): its image goes too.
      if (imagePath) await unlink(join(env.uploadDir, basename(imagePath))).catch(() => undefined);
      if (!stillHere.get(materialId, mat.file_path)) return;
      throw err;
    }
    updateProgress.run(page.pageNum, materialId);
  }

  db.prepare("UPDATE materials SET upload_status = 'done', pages_done = total_pages WHERE id = ?").run(materialId);
}
