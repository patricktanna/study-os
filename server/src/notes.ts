/**
 * Phase 3 routes: create a note (photo/text) -> AI learning material, and
 * list/read saved notes. Also exposes the course list for the add-note form.
 */
import { Router } from "express";
import { randomUUID } from "node:crypto";
import multer from "multer";
import sharp from "sharp";
import { z } from "zod";
import { writeFile, mkdir, readFile, unlink } from "node:fs/promises";
import { join, basename } from "node:path";
import type { DB } from "./db.js";
import type { LectureChanged } from "./createdLectureNotes.js";
import { parseSketchStrokes, sketchPagePassages } from "./sketchRoutes.js";
import { getLecture } from "./savedLectures.js";
import { env } from "./env.js";
import {
  generateNoteLearning,
  noteModelCall,
  generateCourseSummary,
  courseSummaryModelCall,
  hasLeakedCjk,
  hasLeakedForeignText,
  isForeignLanguageCourse,
  isAiConfigured,
  AiNotConfiguredError,
  AiConsentRequired,
  aiAllowed,
  assertAiAllowed,
  sendAiError,
  type ImageInput,
} from "./ai.js";
import { hasAiConsent } from "./aiConsent.js";
import { currentTermId, hasCatalog, termCourses } from "./api.js";
import { curriculumCatalogue } from "./curriculum/catalogue.js";
import { campusOf, offeringTable, programStructure } from "./curriculum/service.js";
import { notePhoto, stripImageMetadata } from "./storedImages.js";
import { namesInImageList, removeUnusedUploads, UPLOAD_PREFIX } from "./uploadFiles.js";

// Keep uploads in memory so we can resize before writing to disk.
/** Photos one note may carry (a run of lecture slides is often more than five), plus a handwritten page. */
export const MAX_NOTE_PHOTOS = 20;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, fieldSize: 3_000_000, files: MAX_NOTE_PHOTOS + 1 },
});
/** The upload step, answering too many or too large files with a clear message instead of a server error. */
const noteImages: import("express").RequestHandler = (req, res, next) =>
  upload.array("images", MAX_NOTE_PHOTOS + 1)(req, res, (err?: unknown) => {
    if (!err) return next();
    const code = err instanceof multer.MulterError ? err.code : "";
    if (code === "LIMIT_FILE_COUNT" || code === "LIMIT_UNEXPECTED_FILE") {
      return res.status(400).json({ error: `แนบรูปได้สูงสุด ${MAX_NOTE_PHOTOS} รูปต่อโน้ต`, code: "TOO_MANY_PHOTOS" });
    }
    if (code === "LIMIT_FILE_SIZE") return res.status(400).json({ error: "รูปใหญ่เกิน 12 MB", code: "PHOTO_TOO_LARGE" });
    if (err instanceof Error && /Unexpected end of form|Unexpected end of multipart|Missing end boundary|Malformed part header/i.test(err.message)) {
      return res.status(400).json({ error: "การอัปโหลดถูกขัดจังหวะก่อนเสร็จ กรุณาลองใหม่อีกครั้ง", code: "UPLOAD_INCOMPLETE" });
    }
    next(err);
  });

// Photos sent to AI are at most this long on their long edge (smaller requests, same reading).
const MAX_EDGE = 1568;

const noteField = z.string().max(3_000_000).nullable();
const editNoteContent = z.object({
  title: noteField, raw_text: noteField, previous_title: noteField, previous_raw_text: noteField,
  previous_text: z.string().optional(), replace_text: z.boolean().optional(),
});

async function resizeToJpeg(buffer: Buffer): Promise<Buffer> {
  return sharp(buffer)
    .rotate() // respect EXIF orientation from phone cameras
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();
}

export type NoteHit = {
  id: number;
  course_code: string | null;
  title: string | null;
  created_at: string;
  /** A short piece of the note around the first match, or its opening words. */
  snippet: string;
};

/**
 * Search one student's notes: every word of the query must appear somewhere in
 * the title, the typed text or the AI summary (any order, case-insensitive).
 * Newest first, at most 50.
 */
export function searchNotes(db: DB, userId: string, query: string): NoteHit[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  if (words.length === 0) return [];
  // % and _ are wildcards in LIKE; search for them literally.
  const like = (w: string) => `%${w.replace(/[\\%_]/g, "\\$&")}%`;
  const haystack = "lower(coalesce(title,'') || ' ' || coalesce(raw_text,'') || ' ' || coalesce(ai_summary_md,''))";
  const rows = db
    .prepare(
      `SELECT id, course_code, title, created_at, raw_text, ai_summary_md
         FROM notes
        WHERE user_id = ? AND ${words.map(() => `${haystack} LIKE ? ESCAPE '\\'`).join(" AND ")}
        ORDER BY created_at DESC LIMIT 50`,
    )
    .all(userId, ...words.map(like)) as Array<Omit<NoteHit, "snippet"> & { raw_text: string | null; ai_summary_md: string | null }>;

  return rows.map(({ raw_text, ai_summary_md, ...note }) => {
    const body = [raw_text, ai_summary_md].find((t) => t && words.some((w) => t.toLowerCase().includes(w))) ?? raw_text ?? ai_summary_md ?? "";
    const flat = body.replace(/\s+/g, " ").trim();
    const at = Math.max(0, ...words.map((w) => flat.toLowerCase().indexOf(w)).filter((i) => i >= 0).slice(0, 1));
    const start = Math.max(0, at - 40);
    const snippet = (start > 0 ? "…" : "") + flat.slice(start, start + 140) + (flat.length > start + 140 ? "…" : "");
    return { ...note, snippet };
  });
}

/** A photo sharp cannot open: the note is not saved and nothing of it stays (415 PHOTO_UNREADABLE). */
class PhotoUnreadable extends Error {}

/**
 * Delete one of her notes (owner 2026-12-02, decision 4(e)), in ONE transaction, with what was
 * made from it alone: the quiz questions whose note it is, her answers and flashcards on them
 * (their review history goes with the flashcards) and its drawn-page readings (by foreign key).
 * A course quiz drawn from several notes has no note of its own (quiz.ts) and stays; those made
 * before that rule (stored with their first note's id) were unlinked by migration 064. Returns the
 * note's lecture and its photo files (for removal), or null when it is not hers.
 */
export function deleteNote(db: DB, userId: string, noteId: number): { lectureId: number | null; files: string[] } | null {
  const row = db.prepare("SELECT lecture_id, image_paths FROM notes WHERE id = ? AND user_id = ?").get(noteId, userId) as
    { lecture_id: number | null; image_paths: string | null } | undefined;
  if (!row) return null;
  const fromNote = "SELECT id FROM questions WHERE note_id = @note";
  db.transaction(() => {
    db.prepare(`DELETE FROM attempts WHERE question_id IN (${fromNote})`).run({ note: noteId });
    db.prepare(`DELETE FROM flashcards WHERE question_id IN (${fromNote})`).run({ note: noteId });
    db.prepare("DELETE FROM questions WHERE note_id = ?").run(noteId);
    db.prepare("DELETE FROM notes WHERE id = ? AND user_id = ?").run(noteId, userId);
  })();
  return { lectureId: row.lecture_id, files: namesInImageList(row.image_paths).map((n) => UPLOAD_PREFIX + n) };
}

type CourseOption = { code: string; name_th: string; name_en: string | null; category: string };

/**
 * Course choices for note, document upload, quiz, and Pomodoro dropdowns.
 * Merges the verified curriculum catalogue (including FREE electives), legacy
 * `program_courses`, and the student's `plan_items` / `retake_exams`, falling back
 * to current-term offerings (and structure prefix / open courses) when a programme
 * has no course list yet (e.g. structure-only Special Programmes).
 */
export function coursesForUser(db: DB, userId: string): CourseOption[] {
  const profile = db.prepare("SELECT program_id FROM user_profiles WHERE user_id = ?").get(userId) as
    { program_id: string | null } | undefined;
  const programId = profile?.program_id;
  if (!programId) {
    return db.prepare("SELECT code, name_th, name_en, category FROM courses ORDER BY code").all() as CourseOption[];
  }

  const byCode = new Map<string, CourseOption>();
  const add = (row: CourseOption) => {
    if (!byCode.has(row.code)) byCode.set(row.code, row);
  };

  const catalogueCourses = curriculumCatalogue(db, userId)?.courses ?? [];
  for (const c of catalogueCourses) {
    add({ code: c.code, name_th: c.name_th, name_en: c.name_en, category: c.category });
  }

  const programCourses = db.prepare(
    `SELECT c.code, c.name_th, c.name_en, pc.category
     FROM program_courses pc JOIN courses c ON c.code = pc.course_code
     WHERE pc.program_id = ? ORDER BY c.code`,
  ).all(programId) as CourseOption[];
  for (const c of programCourses) add(c);

  for (const c of db.prepare(
    `SELECT DISTINCT c.code, c.name_th, c.name_en, c.category
     FROM plan_items pi JOIN courses c ON c.code = pi.course_code
     WHERE pi.user_id = ? AND pi.course_code IS NOT NULL ORDER BY c.code`,
  ).all(userId) as CourseOption[]) add(c);

  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='retake_exams'").get()) {
    for (const c of db.prepare(
      `SELECT DISTINCT c.code, c.name_th, c.name_en, c.category
       FROM retake_exams r JOIN courses c ON c.code = r.course_code
       WHERE r.user_id = ? ORDER BY c.code`,
    ).all(userId) as CourseOption[]) add(c);
  }

  if ((catalogueCourses.length === 0 && programCourses.length === 0) || byCode.size === 0) {
    const structure = programStructure(db, programId);
    if (structure?.coursePrefix) {
      for (const c of db.prepare(
        "SELECT code, name_th, name_en, category FROM courses WHERE code LIKE ? AND catalogue_only = 0 ORDER BY code",
      ).all(`${structure.coursePrefix}%`) as CourseOption[]) add(c);
    }
    if (hasCatalog(db, userId)) {
      const table = offeringTable(campusOf(db, userId));
      const term = currentTermId(db);
      for (const c of db.prepare(
        `SELECT c.code, c.name_th, c.name_en, c.category
         FROM ${table} o JOIN courses c ON c.code = o.course_code
         WHERE o.term_id = ? ORDER BY c.code`,
      ).all(term) as CourseOption[]) add(c);
    }
    if (byCode.size === 0) {
      for (const c of db.prepare(
        "SELECT code, name_th, name_en, category FROM courses WHERE catalogue_only = 0 ORDER BY code",
      ).all() as CourseOption[]) add(c);
    }
    if (byCode.size === 0) {
      for (const c of db.prepare("SELECT code, name_th, name_en, category FROM courses ORDER BY code").all() as CourseOption[]) add(c);
    }
  }

  return [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code));
}

export function createNotesRouter(db: DB, onLectureChanged?: LectureChanged, startLecturePages?: (user: string, id: number) => void): Router {
  const router = Router();

  // Course list for dropdowns (Upload Document, Quiz, Notes, Pomodoro).
  router.get("/courses", (req, res) => {
    const userId = req.user!.id;
    res.json({
      courses: coursesForUser(db, userId),
      currentCodes: termCourses(db, userId, currentTermId(db)),
    });
  });

  // List saved notes (newest first).
  router.get("/notes", (req, res) => {
    const userId = req.user!.id;
    const rows = db
      .prepare(
        `SELECT n.id, n.course_code, c.name_th AS course_name, c.name_en AS course_name_en,
              n.title, n.created_at, cl.session_no AS lecture_no
         FROM notes n LEFT JOIN courses c ON c.code = n.course_code
         LEFT JOIN course_lectures cl ON cl.id = n.lecture_id
         WHERE n.user_id = ?
         ORDER BY n.created_at DESC`,
      )
      .all(userId);
    res.json({ notes: rows });
  });

  // Search the student's own notes. (Before /notes/:id, or "search" would be read as an id.)
  router.get("/notes/search", (req, res) => {
    res.json({ notes: searchNotes(db, req.user!.id, String(req.query.q ?? "")) });
  });

  // Read one note with all AI fields.
  type NoteRow = { id: number; course_code: string | null; lecture_id: number | null; title: string | null; raw_text: string | null; ai_summary_md: string | null; ai_summary_original_md: string | null } & Record<string, unknown>;
  function noteDetail(id: unknown, userId: string) {
    const row = db.prepare(`SELECT n.*, cl.session_no AS lecture_no FROM notes n LEFT JOIN course_lectures cl ON cl.id = n.lecture_id
      WHERE n.id = ? AND n.user_id = ?`).get(id, userId) as NoteRow | undefined;
    if (!row) return undefined;
    const { ai_summary_original_md, ...fields } = row;
    return {
      ...fields,
      summary_edited: ai_summary_original_md !== null,
      key_terms: safeParse(row.ai_terms_json as string | null, []),
      topics: safeParse(row.ai_topics_json as string | null, []),
      image_paths: safeParse(row.image_paths as string | null, []) as string[],
    };
  }

  router.get("/notes/:id", (req, res) => {
    const note = noteDetail(req.params.id, req.user!.id);
    if (!note) return res.status(404).json({ error: "ไม่พบโน้ตนี้" });
    res.json(note);
  });

  router.put("/notes/:id/content", (req, res) => {
    const user = req.user!.id;
    const current = noteDetail(req.params.id, user);
    if (!current) return res.status(404).json({ error: "ไม่พบโน้ตนี้" });
    const parsed = editNoteContent.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "ข้อมูลโน้ตไม่ถูกต้อง" });
    const title = parsed.data.title || null, raw = parsed.data.raw_text || null;
    if (!raw?.trim() && !current.image_paths.length) {
      return res.status(400).json({ error: "กรุณาพิมพ์ข้อความหรือแนบรูปโน้ตอย่างน้อย 1 อย่าง" });
    }
    const passages = sketchPagePassages(db, user, current.id);
    const visible = [current.raw_text, ...passages.map(p => p.runs.map(r => r.text).join(""))].filter(Boolean).join("\n");
    const rewrite = parsed.data.replace_text ?? (raw !== parsed.data.previous_raw_text);
    if (title === current.title && raw === current.raw_text && (!rewrite || !passages.length)) return res.json(current);
    if (current.title !== parsed.data.previous_title || current.raw_text !== parsed.data.previous_raw_text ||
      (rewrite && parsed.data.previous_text !== undefined && visible !== parsed.data.previous_text)) {
      return res.status(409).json({ code: "NOTE_CHANGED", error: "โน้ตมีการเปลี่ยนแปลงแล้ว", note: { ...current, sketch_passages: passages } });
    }
    db.transaction(() => {
      db.prepare("UPDATE notes SET title=?, raw_text=? WHERE id=? AND user_id=?").run(title, raw, current.id, user);
      if (rewrite && passages.length) {
        const replace = db.prepare("UPDATE sketch_pages SET text_replaced=1 WHERE note_id=? AND image_index=?");
        for (const index of new Set(passages.map(p => p.image_index))) replace.run(current.id, index);
      }
    })();
    onLectureChanged?.(user, current.lecture_id);
    res.json(noteDetail(current.id, user));
  });

  router.put("/notes/:id/summary", (req, res) => {
    const id = Number(req.params.id), user = req.user!.id;
    const current = noteDetail(id, user);
    if (!current) return res.status(404).json({ error: "ไม่พบโน้ตนี้" });
    const { summary_md: next, previous_md: previous } = req.body ?? {};
    if (!current.ai_summary_md || typeof previous !== "string" ||
        (next !== null && (typeof next !== "string" || !next.trim() || next.length > 120000))) {
      return res.status(400).json({ error: "ข้อมูลสรุปไม่ถูกต้อง" });
    }
    // A retry after a lost response may already have saved the requested result.
    if (current.ai_summary_md === next || (next === null && !current.summary_edited)) return res.json(current);
    // Null restores the model version; an edit that exactly matches it also clears the edited label.
    const updated = db.prepare(`UPDATE notes SET
      ai_summary_md = COALESCE(@next, ai_summary_original_md, ai_summary_md),
      ai_summary_original_md = CASE WHEN @next IS NULL OR @next = COALESCE(ai_summary_original_md, ai_summary_md)
        THEN NULL ELSE COALESCE(ai_summary_original_md, ai_summary_md) END
      WHERE id = @id AND user_id = @user AND ai_summary_md = @previous`).run({ next, id, user, previous });
    if (!updated.changes) {
      return res.status(409).json({ code: "SUMMARY_CHANGED", error: "สรุปมีการเปลี่ยนแปลงแล้ว", note: noteDetail(id,user) });
    }
    res.json(noteDetail(id, user));
  });

  router.put("/notes/:id/lecture", (req, res) => {
    const userId = req.user!.id;
    const note = noteDetail(req.params.id, userId);
    if (!note) return res.status(404).json({ error: "ไม่พบโน้ตนี้" });
    let lectureId: number | null = null;
    if (req.body?.lecture_no !== null) {
      const lecture = note.course_code && getLecture(db, userId, note.course_code, Number(req.body?.lecture_no));
      if (!lecture) return res.status(400).json({ error: "ไม่พบบทเรียนของวิชานี้" });
      lectureId = lecture.id;
    }
    db.prepare("UPDATE notes SET lecture_id = ? WHERE id = ? AND user_id = ?").run(lectureId, note.id, userId);
    onLectureChanged?.(userId, note.lecture_id as number | null);
    if (lectureId !== note.lecture_id) onLectureChanged?.(userId, lectureId);
    res.json(noteDetail(note.id, userId));
  });

  // Summarise a saved note with AI (a note saved while AI was off, or one she wants redone).
  // Same model call and fields as when a note is created; the note's own text and photos are untouched.
  router.post("/notes/:id/summarize", async (req, res) => {
    try {
      const userId = req.user!.id;
      const note = noteDetail(req.params.id, userId);
      if (!note) return res.status(404).json({ error: "ไม่พบโน้ตนี้" });
      if (!isAiConfigured()) throw new AiNotConfiguredError();
      assertAiAllowed(db, userId); // her consent, before any photo of hers is even read

      const rawText = note.raw_text ?? "";
      const images: ImageInput[] = [];
      for (const p of note.image_paths) {
        const name = basename(String(p)); // stored as /api/uploads/<file>; never leave the upload folder
        try {
          images.push({ media_type: "image/jpeg", data_base64: (await resizeToJpeg(await readFile(join(env.uploadDir, name)))).toString("base64") });
        } catch {
          // a missing photo is skipped; the rest of the note is still summarised
        }
      }
      if (!rawText.trim() && images.length === 0) {
        return res.status(400).json({ error: "โน้ตนี้ไม่มีข้อความหรือรูปให้ AI สรุป" });
      }

      const learning = await generateNoteLearning(
        noteModelCall({ db, userId }, { text: rawText, images }),
        images.length === 0 && !hasLeakedCjk(rawText),
        images.length === 0 && !isForeignLanguageCourse(note.course_code) && !hasLeakedForeignText(rawText),
      );
      db.prepare(
        `UPDATE notes SET
          ai_summary_md = CASE WHEN ai_summary_original_md IS NULL THEN ? ELSE ai_summary_md END,
          ai_summary_original_md = CASE WHEN ai_summary_original_md IS NULL THEN NULL ELSE ? END,
          ai_mindmap_md = ?, ai_terms_json = ?, ai_topics_json = ?
          WHERE id = ? AND user_id = ?`,
      ).run(
        learning.summary_md,
        learning.summary_md,
        learning.mindmap_md || null,
        JSON.stringify(learning.key_terms),
        JSON.stringify(learning.topics),
        note.id,
        userId,
      );
      const courseCode = note.course_code;
      if (courseCode) {
        const insTopic = db.prepare(
          "INSERT OR IGNORE INTO topics (course_code, name, mastery, user_id) VALUES (?, ?, 0, ?)",
        );
        for (const tag of learning.topics) insTopic.run(courseCode, tag, userId);
      }
      res.json(noteDetail(note.id, userId));
    } catch (err) {
      sendAiError(res, err, "[StudyOS] note AI failed:");
    }
  });

  // Summarize all notes for a course with AI.
  router.post("/notes/summarize-course", async (req, res) => {
    try {
      const courseCode = req.body.course_code as string | undefined;
      if (!courseCode) return res.status(400).json({ error: "ต้องระบุรหัสวิชา" });

      const userId = req.user!.id;
      if (!isAiConfigured()) {
        return res.status(503).json({ error: "AI ยังไม่ได้ตั้งค่า", code: "AI_NOT_CONFIGURED" });
      }
      assertAiAllowed(db, userId); // her consent, before her notes are read
      const rows = db
        .prepare(
          `SELECT raw_text, ai_summary_md, title FROM notes
           WHERE course_code = ? AND user_id = ? ORDER BY created_at ASC`,
        )
        .all(courseCode, userId) as Array<{ raw_text: string | null; ai_summary_md: string | null; title: string | null }>;

      if (rows.length === 0) return res.status(404).json({ error: "ไม่พบโน้ตในวิชานี้" });

      const parts: string[] = [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const label = r.title || `โน้ต #${i + 1}`;
        const text = r.raw_text || r.ai_summary_md || "(ไม่มีข้อความ)";
        parts.push(`=== ${label} ===\n${text}`);
      }
      const combined = parts.join("\n\n");

      const result = await generateCourseSummary(
        courseSummaryModelCall({ db, userId }, combined),
        !hasLeakedCjk(combined),
        !isForeignLanguageCourse(courseCode) && !hasLeakedForeignText(combined),
      );
      res.json(result);
    } catch (err) {
      sendAiError(res, err, "[StudyOS] note AI failed:");
    }
  });

  // Delete a note: with it go its photos, its drawn-page readings and what was made from it alone.
  router.delete("/notes/:id", async (req, res) => {
    const userId = req.user!.id;
    const gone = deleteNote(db, userId, Number(req.params.id));
    if (!gone) return res.status(404).json({ error: "ไม่พบโน้ตนี้" });
    await removeUnusedUploads(db, gone.files);
    onLectureChanged?.(userId, gone.lectureId);
    res.json({ ok: true });
  });

  // Delete ONE photo of a note (a blurry or repeated shot) and keep the rest of the note.
  // Drawn-page readings and the handwriting marker refer to photos by position, so later ones move down by one.
  router.delete("/notes/:id/images/:index", async (req, res) => {
    const user = req.user!.id;
    const note = noteDetail(req.params.id, user);
    if (!note) return res.status(404).json({ error: "ไม่พบโน้ตนี้" });
    const index = Number(req.params.index);
    if (!Number.isInteger(index) || index < 0 || index >= note.image_paths.length) return res.status(404).json({ error: "ไม่พบรูปนี้" });
    const others = note.image_paths.length - 1;
    const hasText = !!note.raw_text?.trim();
    if (!others && !hasText) {
      return res.status(400).json({ code: "LAST_CONTENT", error: "รูปนี้เป็นเนื้อหาเดียวของโน้ต — ลบทั้งโน้ตแทน" });
    }
    const path = note.image_paths[index];
    const paths = note.image_paths.filter((_, i) => i !== index);
    const hw = (db.prepare("SELECT handwriting_image_index AS i FROM notes WHERE id = ?").get(note.id) as { i: number | null }).i;
    db.transaction(() => {
      db.prepare("DELETE FROM sketch_pages WHERE note_id = ? AND image_index = ?").run(note.id, index);
      // Two steps so no two pages ever share a position on the way.
      db.prepare("UPDATE sketch_pages SET image_index = image_index + 100000 WHERE note_id = ? AND image_index > ?").run(note.id, index);
      db.prepare("UPDATE sketch_pages SET image_index = image_index - 100001 WHERE note_id = ? AND image_index >= 100000").run(note.id);
      db.prepare("UPDATE notes SET image_paths = ?, handwriting_image_index = ? WHERE id = ? AND user_id = ?").run(
        JSON.stringify(paths), hw === null || hw === index ? null : hw > index ? hw - 1 : hw, note.id, user);
    })();
    await removeUnusedUploads(db, [path]); // unless another note or document still uses the file
    onLectureChanged?.(user, note.lecture_id);
    res.json(noteDetail(note.id, user));
  });

  // Create a note: text and/or images -> optionally AI summary.
  // A drawn page stays in its original format. Its owner can request the sketch reading after saving.
  router.post("/notes", noteImages, async (req, res) => {
    const unattached: string[] = [];
    try {
      const courseCode = (req.body.course_code as string) || null;
      const title = (req.body.title as string) || null;
      const rawText = (req.body.raw_text as string) || "";
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      const strokes = parseSketchStrokes(req.body.handwriting_strokes);
      const field = req.body.handwriting_image_index;
      if (field !== undefined && (typeof field !== "string" || !/^\d+$/.test(field) || Number(field) >= files.length)) {
        return res.status(400).json({ error: "ไม่พบหน้าลายมือที่ระบุ" });
      }
      // Older iOS builds append the PencilKit page last and send its stroke bounds.
      const handwritingIndex = field !== undefined ? Number(field) : strokes && files.length ? files.length - 1 : null;
      let lectureId: number | null = null;
      if (req.body.lecture_no !== undefined) {
        const lecture = courseCode && getLecture(db, req.user!.id, courseCode, Number(req.body.lecture_no));
        if (!lecture) return res.status(400).json({ error: "ไม่พบบทเรียนของวิชานี้" });
        lectureId = lecture.id;
      }

      if (!rawText.trim() && files.length === 0) {
        return res.status(400).json({ error: "กรุณาพิมพ์ข้อความหรือแนบรูปโน้ตอย่างน้อย 1 อย่าง" });
      }

      let inkExtension: "png" | "jpg" | null = null;
      let inkPage: Buffer | null = null;
      if (handwritingIndex !== null) {
        try {
          const ink = sharp(files[handwritingIndex].buffer);
          const metadata = await ink.metadata();
          if ((metadata.format !== "jpeg" && metadata.format !== "png") || (metadata.pages ?? 1) !== 1) {
            return res.status(400).json({ error: "หน้าลายมือจะต้องเป็นรูป PNG หรือ JPEG" });
          }
          // Decode a thumbnail to reject broken image data before retaining the original bytes.
          await ink.resize(1, 1).raw().toBuffer();
          inkExtension = metadata.format === "png" ? "png" : "jpg";
          // Kept without its hidden details, every pixel as drawn (storedImages.ts).
          inkPage = stripImageMetadata(files[handwritingIndex].buffer);
        } catch {
          return res.status(400).json({ error: "ไม่สามารถอ่านรูปหน้าลายมือนี้ได้" });
        }
      }

      const userId = req.user!.id;
      // The lecture tray uses the combined reader's background job. An independent
      // note created from the general Notes screen retains its own learning material.
      const lectureTray = lectureId !== null && req.body.lecture_tray === "1";
      // AI summarises a new note only with her current yes (aiConsent.ts); otherwise the note is
      // saved as it is and the answer says AI is off. Lecture-tray photos and pen pages are read by
      // their own automatic jobs, which check her consent themselves (sketchRoutes.ts).
      const wouldSummarize = !lectureTray && handwritingIndex === null;
      let aiOff = wouldSummarize && isAiConfigured() && !hasAiConsent(db, userId);
      const summarizeOnSave = wouldSummarize && isAiConfigured() && aiAllowed(db, userId);
      await mkdir(env.uploadDir, { recursive: true });
      const imagePaths: string[] = [];
      const aiImages: ImageInput[] = [];
      for (const [index, file] of files.entries()) {
        const penPage = index === handwritingIndex;
        // Stored without where and when it was taken (storedImages.ts). A drawn page keeps every
        // pixel (its stroke positions are stored apart); a photo is re-made upright as a JPEG.
        let page: Buffer;
        if (penPage && inkPage) page = inkPage;
        else {
          try { page = await notePhoto(file.buffer); } catch { throw new PhotoUnreadable(); }
        }
        const filename = `note_${randomUUID()}.${penPage ? inkExtension : "jpg"}`;
        const path = join(env.uploadDir, filename);
        unattached.push(path);
        await writeFile(path, page, { mode: 0o600 });
        imagePaths.push(`/api/uploads/${filename}`);
        if (summarizeOnSave) aiImages.push({ media_type: "image/jpeg", data_base64: (await resizeToJpeg(page)).toString("base64") });
      }

      // Try AI summary — gracefully skip if the API key is not set.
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
            noteModelCall({ db, userId }, { text: rawText, images: aiImages }),
            aiImages.length === 0 && !hasLeakedCjk(rawText),
            aiImages.length === 0 && !isForeignLanguageCourse(courseCode) && !hasLeakedForeignText(rawText),
          );
        } catch (err) {
          // AI failed but note still saves. She may have said no while it was being saved: then
          // nothing was sent, and the answer says AI is off. Otherwise log and continue.
          if (err instanceof AiConsentRequired) aiOff = true;
          else console.error("[StudyOS] AI summary failed, saving note without it:", err);
          aiSkipped = true;
        }
      } else {
        aiSkipped = true;
      }

      const id = db.transaction(() => {
        const info = db
          .prepare(
            `INSERT INTO notes
               (user_id, course_code, lecture_id, created_at, title, raw_text, image_paths, handwriting_image_index,
                ai_summary_md, ai_mindmap_md, ai_terms_json, ai_topics_json)
             VALUES (@user_id, @course_code, @lecture_id, @created_at, @title, @raw_text, @image_paths, @handwriting_image_index,
                     @ai_summary_md, @ai_mindmap_md, @ai_terms_json, @ai_topics_json)`,
          )
          .run({
            user_id: userId,
            course_code: courseCode,
            lecture_id: lectureId,
            created_at: new Date().toISOString(),
            title,
            raw_text: rawText || null,
            image_paths: JSON.stringify(imagePaths),
            handwriting_image_index: handwritingIndex,
            ai_summary_md: learning.summary_md || null,
            ai_mindmap_md: learning.mindmap_md || null,
            ai_terms_json: JSON.stringify(learning.key_terms),
            ai_topics_json: JSON.stringify(learning.topics),
          });

        const noteId = Number(info.lastInsertRowid);
        if (lectureId !== null && files.length) {
          const page = db.prepare("INSERT INTO sketch_pages(note_id,image_index,stroke_bounds,auto_read) VALUES(?,?,?,1)");
          for (const index of files.keys()) page.run(noteId, index, index === handwritingIndex && strokes ? JSON.stringify(strokes) : null);
        } else if (handwritingIndex !== null && strokes) {
          db.prepare("INSERT INTO sketch_pages(note_id,image_index,stroke_bounds) VALUES (?,?,?)")
            .run(noteId, handwritingIndex, JSON.stringify(strokes));
        }
        if (courseCode) {
          const insTopic = db.prepare("INSERT OR IGNORE INTO topics (course_code, name, mastery, user_id) VALUES (?, ?, 0, ?)");
          for (const tag of learning.topics) insTopic.run(courseCode, tag, userId);
        }
        return noteId;
      })();
      unattached.length = 0;
      if (lectureId !== null && files.length) startLecturePages?.(userId, id);
      onLectureChanged?.(userId, lectureId);

      res.status(201).json({
        id,
        ...learning,
        image_paths: imagePaths,
        handwriting_image_index: handwritingIndex,
        ai_skipped: aiSkipped,
        ai_off: aiOff,
      });
    } catch (err) {
      await Promise.allSettled(unattached.map(path => unlink(path)));
      if (err instanceof PhotoUnreadable) {
        return res.status(415).json({ error: "เปิดรูปนี้ไม่ได้ ลองถ่ายใหม่ หรือเลือกรูป JPG หรือ PNG", code: "PHOTO_UNREADABLE" });
      }
      sendAiError(res, err, "[StudyOS] note create failed:");
    }
  });

  return router;
}

function safeParse<T>(json: string | null, fallback: T): T {
  if (!json) return fallback;
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}
