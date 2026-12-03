import { Router } from "express";
import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { z } from "zod";
import { aiAllowed, AiConsentRequired, isAiConfigured } from "./ai.js";
import { AI_CONSENT_REQUIRED, hasAiConsent } from "./aiConsent.js";
import type { DB } from "./db.js";
import type { LectureChanged } from "./createdLectureNotes.js";
import { env } from "./env.js";
import { PageGone, sketchModelFor, type SketchCall } from "./sketchModel.js";
import { applySketchAnswers, extractSketch } from "./sketchPage.js";
import type { Bounds, SketchPage, SketchState } from "./sketchSchema.js";

const unit = z.number().min(0).max(1);
const Strokes = z.array(z.tuple([unit, unit, unit, unit])).max(20000);
export function parseSketchStrokes(raw: unknown): Bounds[] | null {
  if (typeof raw !== "string" || raw.length > 3_000_000) return null;
  try {
    const parsed = Strokes.safeParse(JSON.parse(raw));
    return parsed.success && parsed.data.length ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Approved pages and new automatic readings with no questions contribute their authored passages. */
export function sketchPagePassages(db: DB, userId: string, noteId: number) {
  const rows = db
    .prepare(
      `SELECT p.image_index, p.document_json, p.revision, p.verified FROM sketch_pages p JOIN notes n ON n.id=p.note_id
    WHERE n.id=? AND n.user_id=? AND p.text_replaced=0 AND (p.verified=1 OR (p.auto_read=1 AND p.revision=1 AND json_array_length(p.document_json, '$.checks')=0)) ORDER BY p.image_index`,
    )
    .all(noteId, userId) as { image_index: number; document_json: string; revision: number; verified: number }[];
  const passages: { image_index: number; runs: { text: string; color: string }[]; ai?: true }[] = [];
  for (const row of rows) {
    const page = JSON.parse(row.document_json) as SketchPage;
    // Still the AI's first reading: she has not answered, corrected or checked it. Only such a reading
    // can be reported as the AI's (spec D19); a checked page carries her words.
    const ai = row.revision === 1 && !row.verified ? { ai: true as const } : {};
    for (const block of page.reading.notes.blocks) {
      if (block.type !== "heading" && block.type !== "text") continue;
      let runs: { text: string; color: string }[] = [];
      for (const run of block.runs) {
        if (run.authored) runs.push({ text: run.text, color: run.ink });
        else {
          if (runs.some((r) => r.text.trim())) passages.push({ image_index: row.image_index, runs, ...ai });
          runs = [];
        }
      }
      if (runs.some((r) => r.text.trim())) passages.push({ image_index: row.image_index, runs, ...ai });
    }
  }
  return passages;
}

export function sketchSources(db: DB, userId: string, noteId: number) {
  return sketchPagePassages(db, userId, noteId).map(({ runs, ai }) => (ai ? { runs, ai } : { runs }));
}

type Row = { stroke_bounds: string | null; document_json: string | null; revision: number; verified: number; auto_read: number };
const Answers = z.object({
  revision: z.number().int().positive(),
  answers: z.array(z.object({ yes: z.boolean(), correction: z.string().trim().max(500).optional() })).max(3),
  correction: z.string().trim().max(2000).default(""),
  save: z.boolean().default(false),
});

/**
 * Reading drawn pages and lecture photos with AI. `model(userId)` gives the reader for that student
 * (through the gateway, which refuses without her consent). A page she asks to read (POST) or
 * corrects answers 403 AI_CONSENT_REQUIRED without consent; lecture photos read automatically
 * (startLecturePages) are simply left unread, and are read when she next opens them after a yes.
 */
export function createSketchRouter(
  db: DB,
  model: (userId: string, alive?: () => boolean) => SketchCall = (userId, alive) => sketchModelFor({ db, userId }, { alive }),
  configured: () => boolean = isAiConfigured,
  onLectureChanged?: LectureChanged,
) {
  const router = Router();
  const pending = new Set<string>();
  const failed = new Set<string>();
  const base = "/notes/:id/sketch/:page";
  function getRow(noteId: number, index: number): Row | undefined {
    return db
      .prepare(
        "SELECT stroke_bounds,document_json,revision,verified,auto_read FROM sketch_pages WHERE note_id=? AND image_index=?",
      )
      .get(noteId, index) as Row | undefined;
  }
  function status(noteId: number, index: number, key: string): SketchState {
    const row = getRow(noteId, index);
    const document = row?.document_json ? JSON.parse(row.document_json) as SketchPage : null;
    return {
      document,
      included: !!row?.verified || !!(row?.auto_read && row.revision === 1 && document?.checks.length === 0),
      revision: row?.revision ?? 0,
      verified: !!row?.verified,
      busy: pending.has(key),
      failed: failed.has(key),
    };
  }
  /**
   * Is this page still there: her note, with the same picture at this place? Checked before every
   * model call of a reading (a drawn page takes several, each up to 10 minutes) and during each
   * (sketchModel.ts), so a page she deletes is not sent again.
   */
  function pageAlive(user: string, noteId: number, index: number, file: string): () => boolean {
    return () => {
      const row = db.prepare("SELECT image_paths FROM notes WHERE id=? AND user_id=?").get(noteId, user) as { image_paths: string | null } | undefined;
      if (!row) return false;
      try {
        const paths = JSON.parse(row.image_paths ?? "[]") as unknown;
        return Array.isArray(paths) && typeof paths[index] === "string" && basename(paths[index] as string) === basename(file);
      } catch {
        return false;
      }
    };
  }
  /** The reader for her page, which stops once the page is gone (whatever model is used). */
  function readerFor(user: string, alive: () => boolean): SketchCall {
    const call = model(user, alive);
    return async (...args) => {
      if (!alive()) throw new PageGone();
      return call(...args);
    };
  }
  function launch(key: string, work: () => Promise<void>, alive: () => boolean = () => true) {
    failed.delete(key);
    pending.add(key);
    void work()
      .catch((error) => {
        // She said no while it was being read: nothing more was sent, and the page is simply unread.
        if (error instanceof AiConsentRequired) return;
        // She deleted the page (or its note) meanwhile: the reading stopped; nothing to retry.
        if (error instanceof PageGone || !alive()) return;
        // Never log image data or model output. The original page and previous reading remain available.
        failed.add(key);
        if (failed.size > 2000) failed.delete(failed.values().next().value!);
      })
      .finally(() => pending.delete(key));
  }
  function noteChanged(noteId: number) {
    const note = db.prepare("SELECT user_id,lecture_id FROM notes WHERE id=?").get(noteId) as
      { user_id: string; lecture_id: number | null } | undefined;
    if (note) onLectureChanged?.(note.user_id, note.lecture_id);
  }
  function readPage(user: string, noteId: number, index: number, key: string, file: string, row?: Row) {
    const alive = pageAlive(user, noteId, index, file);
    launch(key, async () => {
      const page = await extractSketch(
        readerFor(user, alive),
        await readFile(file),
        JSON.parse(row?.stroke_bounds ?? "[]") as Bounds[],
      );
      db.prepare(
        `INSERT INTO sketch_pages (note_id,image_index,document_json,revision) VALUES (?,?,?,1)
        ON CONFLICT(note_id,image_index) DO UPDATE SET document_json=excluded.document_json,revision=1 WHERE sketch_pages.revision=0`,
      ).run(noteId, index, JSON.stringify(page));
      if (row?.auto_read && !page.checks.length) noteChanged(noteId);
    }, alive);
  }
  function startLecturePages(user: string, noteId: number) {
    const note = db.prepare("SELECT image_paths FROM notes WHERE id=? AND user_id=? AND lecture_id IS NOT NULL").get(noteId, user) as
      { image_paths: string } | undefined;
    // Automatic: without her consent the photos stay unread (no error, nothing sent).
    if (!note || !configured() || !aiAllowed(db, user)) return;
    for (const [index, path] of (JSON.parse(note.image_paths) as string[]).entries()) {
      const key = `${noteId}/${index}`, row = getRow(noteId, index);
      if (row?.auto_read && !row.document_json && !pending.has(key) && !failed.has(key)) {
        readPage(user, noteId, index, key, join(env.uploadDir, basename(path)), row);
      }
    }
  }
  function lectureReading(user: string, lectureId: number) {
    const pages = db.prepare(`SELECT p.note_id,p.image_index,p.auto_read,p.document_json IS NULL AS unread
      FROM sketch_pages p JOIN notes n ON n.id=p.note_id WHERE n.user_id=? AND n.lecture_id=?`)
      .all(user, lectureId) as { note_id: number; image_index: number; auto_read: number; unread: number }[];
    const unread = new Set(pages.filter(p => p.auto_read && p.unread).map(p => p.note_id));
    for (const id of unread) startLecturePages(user, id);
    return pages.some(p => pending.has(`${p.note_id}/${p.image_index}`));
  }
  router.use(base, (req, res, next) => {
    const noteId = Number(req.params.id),
      index = Number(req.params.page);
    const row = db.prepare("SELECT image_paths FROM notes WHERE id=? AND user_id=?").get(noteId, req.user!.id) as
      { image_paths: string | null } | undefined;
    const paths: unknown = JSON.parse(row?.image_paths ?? "[]");
    if (
      !row ||
      !Number.isSafeInteger(index) ||
      index < 0 ||
      !Array.isArray(paths) ||
      typeof paths[index] !== "string"
    )
      return res.sendStatus(404);
    res.locals.sketch = {
      noteId,
      index,
      key: `${noteId}/${index}`,
      file: join(env.uploadDir, basename(paths[index])),
    };
    next();
  });
  router.get(base, (req, res) => {
    const { noteId, index, key } = res.locals.sketch;
    if (getRow(noteId, index)?.auto_read) startLecturePages(req.user!.id, noteId);
    res.json(status(noteId, index, key));
  });
  router.post(base, (req, res) => {
    const { noteId, index, key, file } = res.locals.sketch;
    const row = getRow(noteId, index);
    if (pending.has(key) || row?.document_json) return res.json(status(noteId, index, key));
    if (!configured()) return res.status(503).json({ error: "AI ยังไม่พร้อมใช้งานตอนนี้ ลองใหม่ภายหลัง" });
    if (!hasAiConsent(db, req.user!.id)) return res.status(403).json(AI_CONSENT_REQUIRED);
    if (!aiAllowed(db, req.user!.id)) return res.sendStatus(403);
    readPage(req.user!.id, noteId, index, key, file, row);
    res.status(202).json(status(noteId, index, key));
  });
  router.post(base + "/answers", (req, res) => {
    const { noteId, index, key } = res.locals.sketch;
    const body = Answers.safeParse(req.body);
    if (!body.success) return res.sendStatus(400);
    const row = getRow(noteId, index);
    if (!row?.document_json || body.data.revision !== row.revision || pending.has(key)) return res.sendStatus(409);
    const page: SketchPage = JSON.parse(row.document_json);
    const { answers, correction } = body.data;
    if (
      (!page.checks.length && !correction) ||
      page.checks.length !== answers.length ||
      answers.some((a) => !a.yes && !a.correction)
    )
      return res.sendStatus(400);
    // A correction is applied by AI (her consent first); yes-only answers need no AI.
    if (correction || answers.some((a) => !a.yes)) {
      if (!configured()) return res.sendStatus(503);
      if (!hasAiConsent(db, req.user!.id)) return res.status(403).json(AI_CONSENT_REQUIRED);
      if (!aiAllowed(db, req.user!.id)) return res.sendStatus(403);
    }
    const user = req.user!.id;
    const alive = pageAlive(user, noteId, index, res.locals.sketch.file);
    launch(key, async () => {
      const updated = await applySketchAnswers(readerFor(user, alive), page, answers, correction);
      db.prepare(
        "UPDATE sketch_pages SET document_json=?,revision=revision+1,verified=? WHERE note_id=? AND image_index=? AND revision=?",
      ).run(JSON.stringify(updated), Number(body.data.save), noteId, index, row.revision);
      noteChanged(noteId);
    }, alive);
    res.status(202).json(status(noteId, index, key));
  });
  router.post(base + "/verify", (req, res) => {
    const { noteId, index, key } = res.locals.sketch;
    const state = status(noteId, index, key);
    if (!state.document || state.busy || state.document.checks.length || state.revision !== req.body?.revision)
      return res.sendStatus(409);
    db.prepare("UPDATE sketch_pages SET verified=1 WHERE note_id=? AND image_index=?").run(noteId, index);
    noteChanged(noteId);
    res.json(status(noteId, index, key));
  });
  return Object.assign(router, { startLecturePages, lectureReading });
}
