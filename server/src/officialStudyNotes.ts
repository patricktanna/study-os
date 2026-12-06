import { Router } from "express";
import { z } from "zod";
import type { DB } from "./db.js";
import { canReadSharedLectures } from "./savedLectures.js";

const SourceUrl = z.string().url().refine(value => {
  const url = new URL(value);
  return url.protocol === "https:" && (url.hostname === "drive.google.com" || url.hostname === "ru.ac.th" || url.hostname.endsWith(".ru.ac.th"));
}, "An official RU source link is required");
const Section = z.object({
  title: z.string().min(1), page_from: z.number().int().positive(), page_to: z.number().int().positive(),
  summary_md: z.string().min(100), limitations: z.array(z.string()),
  review: z.object({ pass: z.literal(true), issues: z.array(z.string()).length(0) }),
  document: z.object({ url: SourceUrl, title: z.string().min(1), pages: z.number().int().positive(), sha256: z.string().regex(/^[a-f0-9]{64}$/) }).optional(),
}).superRefine((s, ctx) => {
  if (s.page_to < s.page_from) ctx.addIssue({ code: "custom", message: "Invalid page range" });
  const citations = [...s.summary_md.matchAll(/\[หน้า PDF ([^\]]+)\]/g)];
  if (!citations.length) ctx.addIssue({ code: "custom", message: "PDF page references are required" });
  for (const citation of citations) {
    const pages = citation[1].match(/\d+/g)?.map(Number) ?? [];
    if (!pages.length || pages.some(page => page < s.page_from || page > s.page_to)) {
      ctx.addIssue({ code: "custom", message: "A reference points outside the reviewed source pages" });
    }
  }
});
export const OfficialStudyNote = z.object({
  course_code: z.string().regex(/^[A-Z]{3}\d{4}$/), source_url: SourceUrl,
  source_title: z.string().min(1), source_sha256: z.string().regex(/^[a-f0-9]{64}$/),
  edition_note: z.string().min(1), page_count: z.number().int().positive(),
  reviewed_at: z.string().datetime(), sections: z.array(Section).min(1),
}).superRefine((note, ctx) => {
  const documents = new Map<string, { next: number; pages: number; hash: string }>();
  for (const section of note.sections) {
    const source = section.document ?? { url: note.source_url, pages: note.page_count, sha256: note.source_sha256 };
    const document = documents.get(source.url) ?? { next: 1, pages: source.pages, hash: source.sha256 };
    if (section.page_from !== document.next || section.page_to > document.pages || source.pages !== document.pages || source.sha256 !== document.hash) {
      ctx.addIssue({ code: "custom", message: "Sections must cover the document in page order without gaps or overlaps" });
    }
    document.next = section.page_to + 1;
    documents.set(source.url, document);
  }
  if ([...documents.values()].some(d => d.next !== d.pages + 1) || [...documents.values()].reduce((sum, d) => sum + d.pages, 0) !== note.page_count) {
    ctx.addIssue({ code: "custom", message: "Document coverage is incomplete" });
  }
});

/** Validate the entire batch before writing; a failed review can never replace published notes. */
export function importOfficialStudyNotes(db: DB, input: unknown) {
  const notes = z.array(OfficialStudyNote).min(1).parse(input);
  if (new Set(notes.map(n => n.course_code)).size !== notes.length) throw new Error("Duplicate course code");
  return db.transaction(() => {
    const save = db.prepare(`INSERT INTO official_study_notes
      (course_code,source_url,source_title,source_sha256,edition_note,page_count,sections_json,reviewed_at)
      VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(course_code) DO UPDATE SET
      source_url=excluded.source_url,source_title=excluded.source_title,source_sha256=excluded.source_sha256,
      edition_note=excluded.edition_note,page_count=excluded.page_count,sections_json=excluded.sections_json,reviewed_at=excluded.reviewed_at`);
    for (const n of notes) save.run(n.course_code,n.source_url,n.source_title,n.source_sha256,n.edition_note,n.page_count,JSON.stringify(n.sections),n.reviewed_at);
    return notes.length;
  })();
}

export function createOfficialStudyNotesRouter(db: DB) {
  const router = Router();
  // Same access scope as preloaded lecture summaries. No student documents are returned here.
  router.get("/study-notes", (req, res) => {
    if (!req.user) return res.status(401).json({ code: "UNAUTHENTICATED" });
    if (!canReadSharedLectures(req.user.id)) return res.json({ notes: [] });
    const notes = db.prepare(`SELECT course_code,source_title,source_url,edition_note,page_count,reviewed_at,
      json_array_length(sections_json) AS section_count FROM official_study_notes ORDER BY course_code`).all();
    res.json({ notes });
  });
  router.get("/study-notes/:code", (req, res) => {
    if (!req.user) return res.status(401).json({ code: "UNAUTHENTICATED" });
    if (!canReadSharedLectures(req.user.id)) return res.status(404).json({ code: "NOT_FOUND" });
    const note = db.prepare("SELECT * FROM official_study_notes WHERE course_code = ?").get(req.params.code) as
      { sections_json: string; [key: string]: unknown } | undefined;
    if (!note) return res.status(404).json({ code: "NOT_FOUND" });
    const { sections_json, source_sha256: _hash, ...metadata } = note;
    res.json({ note: { ...metadata, sections: JSON.parse(sections_json) } });
  });
  return router;
}
