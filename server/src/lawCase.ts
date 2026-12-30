/**
 * Written Law case-application (เขียนปรับบท / โจทย์ตุ๊กตา) practice routes.
 *
 * Generates realistic Ramkhamhaeng University fact-pattern legal scenarios from
 * shared lecture summaries/transcripts (or student's edited summaries, official
 * study notes, or personal notes/documents for LAW* courses), stores the hidden
 * rubric & model answer in `questions` (`source='ai_generated'`, `type='short'`),
 * and evaluates the student's 4-step legal analysis (ประเด็น -> หลักกฎหมาย ->
 * ปรับบท -> ธงคำตอบ) with AI rubric grading or self-check reveal.
 *
 * Privacy & consent invariants:
 * - Never reads `lecture_transcripts` (private student imports are never sent to AI).
 * - Calls `assertAiAllowed` before gathering any student content or calling DeepSeek.
 * - Model answer & rubric are never returned before the student submits an answer.
 */
import { Router } from "express";
import { z } from "zod";
import type { DB } from "./db.js";
import { bangkokToday, currentTermId, hasCatalog, termCourses } from "./api.js";
import { canReadSharedLectures, lectureFilter } from "./savedLectures.js";
import { codesSatisfying } from "./courseEquivalencies.js";
import { pendingRetakeTermsByCourse } from "./retakeExams.js";
import { upsertFlashcardToBox1 } from "./quiz.js";
import {
  AiNotConfiguredError,
  aiText,
  assertAiAllowed,
  generateValidated,
  hasLeakedCjk,
  hasLeakedForeignText,
  isAiConfigured,
  sendAiError,
} from "./ai.js";

const MAX_SOURCE_CHARS = 24_000;
const LAW_COURSE_RE = /^LAW\d{4}$/;

export const LAW_CASE_SYSTEM_PROMPT = [
  "You are a Thai law tutor helping a Ramkhamhaeng University (ม.รามคำแหง) student practice written case-application (เขียนตอบข้อสอบกฎหมายแบบปรับบท / โจทย์ตุ๊กตา).",
  "Use clear, formal yet approachable Thai legal prose. When addressing the student, use polite Thai with ค่ะ, never ครับ.",
  "Write strictly in Thai prose (plus standard Thai legal terms). Never mix Chinese, Japanese, Korean, Cyrillic, Arabic/Persian, Indic, Burmese, Khmer, Vietnamese, Indonesian/Malay (e.g. mengenai, tersebut, adalah, sehingga, ketika, termasuk, antara, bahwa), or stray foreign words or editorial meta-notes into Thai text.",
  "Ground legal principles and analysis in the provided course material. If you mention any statutory section or doctrine not explicitly stated in the provided text, mark it [นอกโน้ต — ตรวจกับตัวบท/ตำราเพิ่มเติม].",
  "Never reveal the legal conclusion, relevant section numbers, or answer inside the scenario prompt itself.",
].join(" ");

const coerceScore = (max: number) =>
  z.preprocess((val) => {
    const n = typeof val === "string" ? Number(val.trim()) : val;
    if (typeof n !== "number" || !Number.isFinite(n)) return val;
    return Math.max(0, Math.min(max, Math.round(n)));
  }, z.number().int().min(0).max(max));

const cleanStringList = (max: number) =>
  z.preprocess((val) => {
    if (val == null) return [];
    const arr = Array.isArray(val) ? val : typeof val === "string" ? [val] : [];
    return arr
      .filter((x): x is string => typeof x === "string")
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
      .slice(0, max);
  }, z.array(z.string().min(1)).max(max));

const coerceCitations = z.preprocess((val) => {
  if (!Array.isArray(val)) return [];
  const out: number[] = [];
  for (const item of val) {
    if (typeof item === "number" && Number.isInteger(item) && item > 0) {
      out.push(item);
    } else if (typeof item === "string") {
      const m = item.match(/\d+/);
      if (m) {
        const n = Number(m[0]);
        if (Number.isInteger(n) && n > 0) out.push(n);
      }
    }
  }
  return out;
}, z.array(z.number().int().positive()));

const nonEmptyFeedback = z.preprocess((val) => {
  if (typeof val !== "string") return "-";
  const s = val.trim();
  return s.length > 0 ? s : "-";
}, z.string().min(1));

export const GeneratedLawCaseSchema = z.object({
  topic: z.preprocess((v) => (typeof v === "string" ? v.trim().slice(0, 200) : v), z.string().min(1).max(200)),
  scenario: z.string().trim().min(30),
  issues: cleanStringList(5).pipe(z.array(z.string().min(1)).min(1).max(5)),
  legal_principles: z.string().trim().min(10),
  application: z.string().trim().min(10),
  conclusion: z.string().trim().min(5),
  checklist: cleanStringList(6).pipe(z.array(z.string().min(1)).min(2).max(6)),
  citations: coerceCitations.optional().default([]),
});
export type GeneratedLawCase = z.infer<typeof GeneratedLawCaseSchema>;

export const LawCaseGradeSchema = z.object({
  criterion_scores: z.object({
    issues: coerceScore(2),
    principles: coerceScore(3),
    application: coerceScore(3),
    conclusion: coerceScore(2),
  }),
  criterion_feedback: z.object({
    issues: nonEmptyFeedback,
    principles: nonEmptyFeedback,
    application: nonEmptyFeedback,
    conclusion: nonEmptyFeedback,
  }),
  strengths: cleanStringList(4).default([]),
  missing_points: cleanStringList(5).default([]),
  overall_feedback: nonEmptyFeedback,
});
export type LawCaseGrade = z.infer<typeof LawCaseGradeSchema>;

export type LawCaseSourceMeta = {
  kind: "law_case";
  session_nos: number[];
  issues: string[];
  legal_principles: string;
  application: string;
  conclusion: string;
  checklist: string[];
};

const GenerateBody = z.object({
  course_code: z.string().trim().toUpperCase().regex(LAW_COURSE_RE),
  session_no: z.number().int().positive().nullable().optional(),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional().default(2),
});

const SectionsBody = z.object({
  issues: z.string().max(4000).default(""),
  principles: z.string().max(4000).default(""),
  application: z.string().max(6000).default(""),
  conclusion: z.string().max(3000).default(""),
});

const AnswerPayloadBody = z.object({
  question_id: z.number().int().positive(),
  answer: z.string().max(15000).optional(),
  sections: SectionsBody.optional(),
});

export function formatLawModelAnswer(c: {
  issues: string[];
  legal_principles: string;
  application: string;
  conclusion: string;
}): string {
  const issueLines = c.issues.map((item, idx) => `${idx + 1}. ${item}`).join("\n");
  return [
    `1. ประเด็นที่ต้องวินิจฉัย\n${issueLines}`,
    `2. หลักกฎหมาย\n${c.legal_principles.trim()}`,
    `3. การปรับบทเข้ากับข้อเท็จจริง\n${c.application.trim()}`,
    `4. ธงคำตอบ / สรุป\n${c.conclusion.trim()}`,
  ].join("\n\n");
}

export function assembleStudentLawAnswer(body: z.infer<typeof AnswerPayloadBody>): string {
  if (body.sections) {
    const { issues, principles, application, conclusion } = body.sections;
    const parts = [
      issues.trim() ? `1. ประเด็นที่ต้องวินิจฉัย:\n${issues.trim()}` : "",
      principles.trim() ? `2. หลักกฎหมาย:\n${principles.trim()}` : "",
      application.trim() ? `3. ปรับบทเข้ากับข้อเท็จจริง:\n${application.trim()}` : "",
      conclusion.trim() ? `4. สรุป / ธงคำตอบ:\n${conclusion.trim()}` : "",
    ].filter(Boolean);
    if (parts.length > 0) return parts.join("\n\n");
  }
  return (body.answer ?? "").trim();
}

export function parseLawCaseMeta(raw: string | null): LawCaseSourceMeta | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<LawCaseSourceMeta>;
    if (parsed?.kind !== "law_case" || !Array.isArray(parsed.issues)) return null;
    return {
      kind: "law_case",
      session_nos: Array.isArray(parsed.session_nos)
        ? parsed.session_nos.filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n > 0)
        : [],
      issues: parsed.issues.filter((s): s is string => typeof s === "string"),
      legal_principles: typeof parsed.legal_principles === "string" ? parsed.legal_principles : "",
      application: typeof parsed.application === "string" ? parsed.application : "",
      conclusion: typeof parsed.conclusion === "string" ? parsed.conclusion : "",
      checklist: Array.isArray(parsed.checklist)
        ? parsed.checklist.filter((s): s is string => typeof s === "string")
        : [],
    };
  } catch {
    return null;
  }
}

export function lawGradeTotal(grade: LawCaseGrade): number {
  const s = grade.criterion_scores;
  return s.issues + s.principles + s.application + s.conclusion;
}

export function lawScoreToAiScore(score10: number): 0 | 1 | 2 {
  if (score10 >= 8) return 2;
  if (score10 >= 4) return 1;
  return 0;
}

function cuesToText(cuesJson: string, maxChars: number): string {
  try {
    const cues = JSON.parse(cuesJson) as Array<{ text?: string }>;
    let out = "";
    for (const cue of cues) {
      const t = cue?.text?.trim();
      if (!t) continue;
      if (out.length + t.length + 1 > maxChars) break;
      out += (out ? " " : "") + t;
    }
    return out;
  } catch {
    return "";
  }
}

type LectureContentRow = {
  lecture_id: number;
  session_no: number;
  summary_md: string | null;
  edited_md: string | null;
  shared_cues: string | null;
};

/**
 * Resolve shared lecture rows for `courseCode` (and any symmetric equivalent code
 * like LAW1001 <-> LAW1101 if exact code has no lectures), respecting campus and
 * `canReadSharedLectures`. Never reads private `lecture_transcripts`.
 */
function sharedLecturesForCourse(db: DB, userId: string, courseCode: string, sessionNo: number | null): LectureContentRow[] {
  if (!canReadSharedLectures(userId) || !hasCatalog(db, userId)) return [];
  const filter = lectureFilter(db, userId);
  const candidates = codesSatisfying(courseCode).filter((c) => LAW_COURSE_RE.test(c));
  for (const code of candidates) {
    const rows = db
      .prepare(
        `SELECT cl.id AS lecture_id, cl.session_no,
                sls.summary_md AS summary_md,
                edit.summary_md AS edited_md,
                st.cues AS shared_cues
         FROM course_lectures cl
         LEFT JOIN shared_lecture_transcripts st ON st.id = cl.shared_transcript_id
         LEFT JOIN shared_lecture_summaries sls ON sls.transcript_id = st.id
         LEFT JOIN student_lecture_summaries edit ON edit.user_id = ? AND edit.lecture_id = cl.id
         WHERE cl.course_code = ?
           AND cl.source IN ('ru-vod-subtitle', 'ru-ondemand', 'ru-ondemand-regional')
           ${sessionNo !== null ? "AND cl.session_no = ?" : ""}
           AND (sls.summary_md IS NOT NULL OR edit.summary_md IS NOT NULL OR st.cues IS NOT NULL)
           ${filter.sql}
         ORDER BY cl.session_no`,
      )
      .all(userId, code, ...(sessionNo !== null ? [sessionNo] : []), ...filter.params) as LectureContentRow[];
    if (rows.length > 0) return rows;
  }
  return [];
}

function recentLawCaseSessions(db: DB, userId: string, courseCode: string): Set<number> {
  const rows = db
    .prepare(
      `SELECT source_ref FROM questions
       WHERE user_id = ? AND course_code = ? AND source = 'ai_generated'
       ORDER BY id DESC LIMIT 6`,
    )
    .all(userId, courseCode) as { source_ref: string | null }[];
  const used = new Set<number>();
  for (const r of rows) {
    const meta = parseLawCaseMeta(r.source_ref);
    if (meta) for (const s of meta.session_nos) used.add(s);
  }
  return used;
}

function recentLawCaseTopics(db: DB, userId: string, courseCode: string): string[] {
  const rows = db
    .prepare(
      `SELECT topic FROM questions
       WHERE user_id = ? AND course_code = ? AND source = 'ai_generated'
         AND topic IS NOT NULL AND json_valid(source_ref) AND json_extract(source_ref, '$.kind') = 'law_case'
       ORDER BY id DESC LIMIT 5`,
    )
    .all(userId, courseCode) as { topic: string }[];
  return rows.map((r) => r.topic);
}

/**
 * Gather course content for generating a Law case-application scenario.
 * Priority:
 * 1. Shared lecture summaries / edited summaries / shared lecture transcripts (never private imports)
 * 2. Official study notes (`official_study_notes`) when shared access is enabled
 * 3. Student's own notes and uploaded materials for that course
 */
function gatherLawCaseSource(
  db: DB,
  userId: string,
  courseCode: string,
  sessionNo: number | null,
): { text: string; sessionNos: number[] } | null {
  const lectures = sharedLecturesForCourse(db, userId, courseCode, sessionNo);
  if (lectures.length > 0) {
    const blocks = lectures
      .map((row) => {
        const summary = (row.edited_md ?? row.summary_md)?.trim();
        const text = summary || (row.shared_cues ? cuesToText(row.shared_cues, 8000) : "");
        return text ? { no: row.session_no, text } : null;
      })
      .filter((b): b is { no: number; text: string } => b !== null);

    if (blocks.length > 0) {
      if (sessionNo !== null || blocks.reduce((sum, b) => sum + b.text.length + 30, 0) <= MAX_SOURCE_CHARS) {
        return {
          text: blocks.map((b) => `[บรรยายครั้งที่ ${b.no}]\n${b.text}`).join("\n\n").slice(0, MAX_SOURCE_CHARS),
          sessionNos: blocks.map((b) => b.no),
        };
      }
      // Whole-course mode with many lectures: rotate across sessions not recently practiced.
      const recentlyUsed = recentLawCaseSessions(db, userId, courseCode);
      const fresh = blocks.filter((b) => !recentlyUsed.has(b.no));
      const pool = fresh.length >= 2 ? fresh : blocks;
      const picked = [...pool]
        .sort(() => Math.random() - 0.5)
        .slice(0, 4)
        .sort((a, b) => a.no - b.no);
      const perSessionCap = Math.floor(MAX_SOURCE_CHARS / picked.length) - 40;
      return {
        text: picked.map((b) => `[บรรยายครั้งที่ ${b.no}]\n${b.text.slice(0, perSessionCap)}`).join("\n\n"),
        sessionNos: picked.map((b) => b.no),
      };
    }
  }

  if (sessionNo !== null) return null;

  if (canReadSharedLectures(userId)) {
    for (const code of codesSatisfying(courseCode)) {
      const note = db
        .prepare("SELECT sections_json FROM official_study_notes WHERE course_code = ?")
        .get(code) as { sections_json: string } | undefined;
      if (note) {
        try {
          const sections = JSON.parse(note.sections_json) as Array<{ title?: string; summary_md?: string }>;
          const text = sections
            .map((s) => [s.title, s.summary_md].filter(Boolean).join("\n"))
            .join("\n\n")
            .trim();
          if (text) return { text: text.slice(0, MAX_SOURCE_CHARS), sessionNos: [] };
        } catch { /* fall through */ }
      }
    }
  }

  // Fallback to student's own notes & uploaded documents for this course.
  const noteRows = db
    .prepare(
      `SELECT raw_text, ai_summary_md FROM notes
       WHERE course_code = ? AND user_id = ? ORDER BY created_at DESC`,
    )
    .all(courseCode, userId) as Array<{ raw_text: string | null; ai_summary_md: string | null }>;
  const noteText = noteRows
    .map((r) => [r.raw_text, r.ai_summary_md].filter(Boolean).join("\n"))
    .filter(Boolean)
    .join("\n\n")
    .trim();

  const materialRows = db
    .prepare(
      `SELECT mp.extracted_text FROM material_pages mp
       JOIN materials m ON m.id = mp.material_id
       WHERE m.course_code = ? AND m.user_id = ? AND mp.extracted_text IS NOT NULL
       ORDER BY m.id, mp.page_num`,
    )
    .all(courseCode, userId) as Array<{ extracted_text: string }>;
  const materialText = materialRows.map((r) => r.extracted_text).join("\n\n").trim();

  const combined = [noteText, materialText].filter(Boolean).join("\n\n").trim();
  if (!combined) return null;
  return { text: combined.slice(0, MAX_SOURCE_CHARS), sessionNos: [] };
}

export function createLawCaseRouter(db: DB): Router {
  const router = Router();

  router.get("/quiz/law-case/catalog", (req, res) => {
    const userId = req.user!.id;
    const sharedAllowed = canReadSharedLectures(userId) && hasCatalog(db, userId);

    type CatalogCourse = {
      code: string;
      name_th: string;
      name_en: string | null;
      lectures: Array<{ no: number; has_summary: boolean; has_transcript: boolean }>;
      has_official_notes: boolean;
      has_personal_content: boolean;
    };

    const byCode = new Map<string, CatalogCourse>();
    const ensureCourse = (code: string, name_th: string, name_en: string | null) => {
      let entry = byCode.get(code);
      if (!entry) {
        entry = { code, name_th, name_en, lectures: [], has_official_notes: false, has_personal_content: false };
        byCode.set(code, entry);
      }
      return entry;
    };

    if (sharedAllowed) {
      const filter = lectureFilter(db, userId);
      const rows = db
        .prepare(
          `SELECT cl.course_code AS code, c.name_th, c.name_en, cl.session_no AS no,
                  (sls.summary_md IS NOT NULL OR edit.summary_md IS NOT NULL) AS has_summary,
                  (st.cues IS NOT NULL) AS has_transcript
           FROM course_lectures cl
           JOIN courses c ON c.code = cl.course_code
           LEFT JOIN shared_lecture_transcripts st ON st.id = cl.shared_transcript_id
           LEFT JOIN shared_lecture_summaries sls ON sls.transcript_id = st.id
           LEFT JOIN student_lecture_summaries edit ON edit.user_id = ? AND edit.lecture_id = cl.id
           WHERE cl.course_code LIKE 'LAW%'
             AND cl.source IN ('ru-vod-subtitle', 'ru-ondemand', 'ru-ondemand-regional')
             AND (sls.summary_md IS NOT NULL OR edit.summary_md IS NOT NULL OR st.cues IS NOT NULL)
             ${filter.sql}
           ORDER BY cl.course_code, cl.session_no`,
        )
        .all(userId, ...filter.params) as Array<{
        code: string; name_th: string; name_en: string | null; no: number; has_summary: number; has_transcript: number;
      }>;
      for (const r of rows) {
        const entry = ensureCourse(r.code, r.name_th, r.name_en);
        if (!entry.lectures.some((l) => l.no === r.no)) {
          entry.lectures.push({
            no: r.no,
            has_summary: Boolean(r.has_summary),
            has_transcript: Boolean(r.has_transcript),
          });
        }
      }

      const officialRows = db
        .prepare(
          `SELECT o.course_code AS code, c.name_th, c.name_en
           FROM official_study_notes o JOIN courses c ON c.code = o.course_code
           WHERE o.course_code LIKE 'LAW%'
           ORDER BY o.course_code`,
        )
        .all() as Array<{ code: string; name_th: string; name_en: string | null }>;
      for (const r of officialRows) {
        ensureCourse(r.code, r.name_th, r.name_en).has_official_notes = true;
      }
    }

    const personalRows = db
      .prepare(
        `SELECT DISTINCT c.code, c.name_th, c.name_en
         FROM courses c
         WHERE c.code LIKE 'LAW%'
           AND (
             EXISTS (
               SELECT 1 FROM notes n
               WHERE n.user_id = ? AND n.course_code = c.code
                 AND (coalesce(trim(n.raw_text), '') <> '' OR coalesce(trim(n.ai_summary_md), '') <> '')
             )
             OR EXISTS (
               SELECT 1 FROM materials m
               JOIN material_pages mp ON mp.material_id = m.id
               WHERE m.user_id = ? AND m.course_code = c.code
                 AND coalesce(trim(mp.extracted_text), '') <> ''
             )
           )
         ORDER BY c.code`,
      )
      .all(userId, userId) as Array<{ code: string; name_th: string; name_en: string | null }>;
    for (const r of personalRows) {
      ensureCourse(r.code, r.name_th, r.name_en).has_personal_content = true;
    }

    const term = termCourses(db, userId, currentTermId(db));
    const retakes = [...pendingRetakeTermsByCourse(db, userId).keys()];
    const chosenCodes = [...new Set([...term, ...retakes])].sort();

    // Surface current-term LAW* courses that have no study content yet as pending.
    const pendingCourses: Array<{ code: string; name_th: string; name_en: string | null }> = [];
    for (const code of chosenCodes) {
      if (!LAW_COURSE_RE.test(code) || byCode.has(code)) continue;
      // Check if an equivalent LAW code (e.g. LAW1001 <-> LAW1101) already has shared content.
      const eq = codesSatisfying(code).find((c) => byCode.has(c));
      if (eq) {
        const courseRow = db.prepare("SELECT code, name_th, name_en FROM courses WHERE code = ?").get(code) as
          | { code: string; name_th: string; name_en: string | null }
          | undefined;
        if (courseRow) {
          const src = byCode.get(eq)!;
          byCode.set(code, {
            code: courseRow.code,
            name_th: courseRow.name_th,
            name_en: courseRow.name_en,
            lectures: src.lectures,
            has_official_notes: src.has_official_notes,
            has_personal_content: src.has_personal_content,
          });
          continue;
        }
      }
      const row = db.prepare("SELECT code, name_th, name_en FROM courses WHERE code = ?").get(code) as
        | { code: string; name_th: string; name_en: string | null }
        | undefined;
      if (row) pendingCourses.push(row);
    }

    // Recent attempted/graded law cases for review (never unattempted questions, so answers stay hidden).
    const historyRows = db
      .prepare(
        `SELECT q.id, q.course_code, c.name_th, c.name_en, q.topic, q.question, q.model_answer,
                q.difficulty, q.source_ref, a.my_answer, a.ai_score, a.ai_feedback, a.created_at
         FROM questions q
         JOIN attempts a ON a.id = (
           SELECT id FROM attempts WHERE question_id = q.id AND user_id = ? ORDER BY created_at DESC, id DESC LIMIT 1
         )
         LEFT JOIN courses c ON c.code = q.course_code
         WHERE q.user_id = ? AND q.source = 'ai_generated'
           AND json_valid(q.source_ref) AND json_extract(q.source_ref, '$.kind') = 'law_case'
         ORDER BY a.created_at DESC, a.id DESC
         LIMIT 20`,
      )
      .all(userId, userId) as Array<{
      id: number;
      course_code: string;
      name_th: string | null;
      name_en: string | null;
      topic: string | null;
      question: string;
      model_answer: string | null;
      difficulty: number;
      source_ref: string | null;
      my_answer: string | null;
      ai_score: number | null;
      ai_feedback: string | null;
      created_at: string;
    }>;

    const history = historyRows.map((h) => {
      const meta = parseLawCaseMeta(h.source_ref);
      let grade: LawCaseGrade | null = null;
      let score10: number | null = null;
      if (h.ai_feedback) {
        try {
          const parsed = LawCaseGradeSchema.safeParse(JSON.parse(h.ai_feedback));
          if (parsed.success) {
            grade = parsed.data;
            score10 = lawGradeTotal(parsed.data);
          }
        } catch { /* legacy or non-JSON feedback */ }
      }
      return {
        id: h.id,
        course_code: h.course_code,
        name_th: h.name_th ?? h.course_code,
        name_en: h.name_en,
        topic: h.topic,
        scenario: h.question,
        difficulty: h.difficulty,
        my_answer: h.my_answer ?? "",
        ai_score: h.ai_score,
        score_10: score10,
        grade,
        model_answer: h.model_answer ?? "",
        meta,
        created_at: h.created_at,
      };
    });

    const courses = [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code));
    res.json({ courses, pendingCourses, chosenCodes, history });
  });

  router.post("/quiz/law-case/generate", async (req, res) => {
    try {
      const userId = req.user!.id;
      if (!isAiConfigured()) throw new AiNotConfiguredError();
      assertAiAllowed(db, userId); // consent checked before gathering any user-edited summaries or notes

      const parsed = GenerateBody.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "กรุณาระบุรหัสวิชานิติศาสตร์ให้ถูกต้องค่ะ" });
      }
      const { course_code: courseCode, session_no: rawSession, difficulty } = parsed.data;
      const sessionNo = rawSession ?? null;

      const course = db.prepare("SELECT code, name_th, name_en FROM courses WHERE code = ?").get(courseCode) as
        | { code: string; name_th: string; name_en: string | null }
        | undefined;
      if (!course) {
        return res.status(404).json({ error: "ไม่พบรายวิชานี้ในระบบค่ะ" });
      }

      const source = gatherLawCaseSource(db, userId, courseCode, sessionNo);
      if (!source) {
        return res.status(400).json({ error: "ยังไม่มีสรุปคำบรรยายหรือโน้ตสำหรับวิชานี้ กรุณาเพิ่มโน้ตหรืออัปโหลดเอกสารก่อนนะคะ" });
      }

      const diffText =
        difficulty === 1
          ? "ระดับพื้นฐาน (1 ประเด็นหลัก ชัดเจน เหมาะสำหรับเริ่มฝึกเขียนปรับบท 4 ขั้นตอน)"
          : difficulty === 3
            ? "ระดับท้าทาย (2-3 ประเด็นต่อเนื่องหรือมีเงื่อนไข/ข้อยกเว้นซ้อนกัน ต้องแยกวิเคราะห์ละเอียด)"
            : "ระดับมาตรฐานข้อสอบ ม.รามฯ (โจทย์ตุ๊กตาสมจริง 1-2 ประเด็น ต้องระบุหลักกฎหมายและปรับบทเข้ากับข้อเท็จจริงครบถ้วน)";

      const avoidTopics = recentLawCaseTopics(db, userId, courseCode);
      const avoidLine = avoidTopics.length > 0
        ? `หลีกเลี่ยงการตั้งโจทย์ซ้ำหัวข้อเดิมเหล่านี้: ${avoidTopics.join(" / ")}`
        : "";

      const prompt = `สร้างโจทย์อัตนัยแบบเขียนปรับบทกฎหมาย (โจทย์ตุ๊กตา) สำหรับวิชา ${course.code} ${course.name_th} จำนวน 1 ข้อ จากเนื้อหาที่ให้ด้านล่าง
${diffText}
${avoidLine}

กติกาการออกโจทย์และธงคำตอบ:
1. ช่อง "scenario": เขียนข้อเท็จจริงสมมติแบบข้อสอบนิติศาสตร์ ม.รามฯ (ใช้ชื่อตัวละครสมมติ เช่น นาย ก. นาง ข. บริษัท ค. พร้อมเหตุการณ์และคำถามท้ายโจทย์ เช่น "จงวินิจฉัยว่า...") ห้ามเฉลย ห้ามบอกเลขมาตรา และห้ามบอกคำตอบในช่อง scenario หากเนื้อหาในบทนี้เป็นแนวหลักทฤษฎีหรือประวัติศาสตร์กฎหมาย ให้ตั้งสถานการณ์จำลองที่นักศึกษาต้องหยิบหลักการหรือระบบกฎหมายนั้นมาปรับใช้วิเคราะห์
2. ช่อง "issues": ระบุประเด็นที่ต้องวินิจฉัยเป็นข้อ ๆ (1-4 ข้อ)
3. ช่อง "legal_principles": ระบุหลักกฎหมาย องค์ประกอบ หรือมาตราที่เกี่ยวข้องจากเนื้อหา (ถ้าเสริมหลักกฎหมายนอกเหนือจากข้อความที่ให้ ให้กำกับ [นอกโน้ต — ตรวจกับตัวบท/ตำราเพิ่มเติม])
4. ช่อง "application": ปรับบทนำข้อเท็จจริงของตัวละครในโจทย์เข้ากับองค์ประกอบของหลักกฎหมายทีละประเด็นอย่างเป็นเหตุเป็นผล
5. ช่อง "conclusion": สรุปธงคำตอบให้ชัดเจนสั้นกระชับ
6. ช่อง "checklist": สรุปจุดสำคัญ 3-5 ข้อที่นักศึกษาต้องเขียนให้ครบเพื่อได้คะแนนเต็ม
7. ช่อง "citations": ระบุเลขครั้งที่บรรยายที่นำมาใช้ออกโจทย์ (ถ้ามีในหัวข้อ [บรรยายครั้งที่ N])

ตอบกลับเป็น JSON เท่านั้น:
{
  "topic": "ชื่อเรื่อง/หัวข้อกฎหมาย",
  "scenario": "ข้อเท็จจริงและคำถามท้ายโจทย์...",
  "issues": ["ประเด็นที่ 1 ...", "ประเด็นที่ 2 ..."],
  "legal_principles": "หลักกฎหมายที่เกี่ยวข้อง...",
  "application": "การปรับบทเข้ากับข้อเท็จจริง...",
  "conclusion": "ธงคำตอบ / สรุป...",
  "checklist": ["จุดสำคัญ 1", "จุดสำคัญ 2", "จุดสำคัญ 3"],
  "citations": [1]
}

เนื้อหาประกอบการออกโจทย์:
${source.text}`;

      const generated = await generateValidated(
        (extra) =>
          aiText(
            { db, userId },
            "quiz_gen",
            `${prompt}${extra ? `\n\n${extra}` : ""}`,
            6000,
            LAW_CASE_SYSTEM_PROMPT,
          ),
        GeneratedLawCaseSchema,
        {
          rejectCjk: !hasLeakedCjk(source.text),
          rejectForeign: !hasLeakedForeignText(source.text),
        },
      );

      const allowedSessions = new Set(source.sessionNos);
      const citations = generated.citations.filter((n) => allowedSessions.has(n));
      const usedSessions = citations.length > 0 ? citations : source.sessionNos;

      const meta: LawCaseSourceMeta = {
        kind: "law_case",
        session_nos: usedSessions,
        issues: generated.issues,
        legal_principles: generated.legal_principles,
        application: generated.application,
        conclusion: generated.conclusion,
        checklist: generated.checklist,
      };
      const modelAnswer = formatLawModelAnswer(generated);

      const info = db
        .prepare(
          `INSERT INTO questions (user_id, note_id, course_code, topic, question, model_answer, type, choices_json, source, difficulty, explanation_th, source_ref)
           VALUES (?, NULL, ?, ?, ?, ?, 'short', NULL, 'ai_generated', ?, ?, ?)`,
        )
        .run(
          userId,
          courseCode,
          generated.topic,
          generated.scenario,
          modelAnswer,
          difficulty,
          generated.legal_principles,
          JSON.stringify(meta),
        );

      res.status(201).json({
        case: {
          id: Number(info.lastInsertRowid),
          course_code: courseCode,
          name_th: course.name_th,
          name_en: course.name_en,
          topic: generated.topic,
          scenario: generated.scenario,
          difficulty,
          session_nos: usedSessions,
        },
      });
    } catch (err) {
      sendAiError(res, err, "[StudyOS] law-case generate failed:");
    }
  });

  router.post("/quiz/law-case/grade", async (req, res) => {
    try {
      const userId = req.user!.id;
      const parsed = AnswerPayloadBody.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "ข้อมูลคำตอบไม่ถูกต้องค่ะ" });
      }
      const myAnswer = assembleStudentLawAnswer(parsed.data);
      if (!myAnswer) {
        return res.status(400).json({ error: "กรุณาพิมพ์คำตอบก่อนส่งตรวจนะคะ" });
      }

      const q = db
        .prepare(
          `SELECT id, course_code, topic, question, model_answer, source_ref
           FROM questions WHERE id = ? AND user_id = ?`,
        )
        .get(parsed.data.question_id, userId) as
        | {
            id: number;
            course_code: string | null;
            topic: string | null;
            question: string;
            model_answer: string | null;
            source_ref: string | null;
          }
        | undefined;
      if (!q) return res.status(404).json({ error: "ไม่พบโจทย์ข้อนี้ค่ะ" });

      if (!isAiConfigured()) throw new AiNotConfiguredError();
      assertAiAllowed(db, userId);

      const meta = parseLawCaseMeta(q.source_ref);
      const checklistText = meta?.checklist.length
        ? `\nจุดสำคัญที่ต้องตอบให้ครบ:\n${meta.checklist.map((c, i) => `${i + 1}. ${c}`).join("\n")}`
        : "";

      const prompt = `ตรวจคำตอบข้อสอบอัตนัยกฎหมายแบบปรับบทของนักศึกษาตามเกณฑ์ 10 คะแนน (4 ส่วน) พร้อมให้คำแนะนำอย่างสุภาพเป็นกันเองและตรงจุด (ลงท้าย ค่ะ)

เกณฑ์คะแนน (ต้องเป็นจำนวนเต็มเท่านั้น ห้ามใช้ทศนิยม):
- issues (0-2 คะแนน): การตั้งประเด็นที่ต้องวินิจฉัย ครบถ้วนตรงจุดหรือไม่
- principles (0-3 คะแนน): การยกหลักกฎหมาย/องค์ประกอบ/มาตรา ถูกต้องแม่นยำหรือไม่
- application (0-3 คะแนน): การปรับบทนำข้อเท็จจริงในโจทย์มาเทียบกับองค์ประกอบกฎหมายอย่างเป็นเหตุเป็นผลหรือไม่
- conclusion (0-2 คะแนน): ธงคำตอบและผลสรุปทางกฎหมายถูกต้องชัดเจนหรือไม่

ตอบกลับเป็น JSON เท่านั้น:
{
  "criterion_scores": { "issues": 0, "principles": 0, "application": 0, "conclusion": 0 },
  "criterion_feedback": {
    "issues": "คำแนะนำด้านการจับประเด็น...",
    "principles": "คำแนะนำด้านหลักกฎหมาย...",
    "application": "คำแนะนำด้านการปรับบท...",
    "conclusion": "คำแนะนำด้านธงคำตอบ..."
  },
  "strengths": ["จุดที่ทำได้ดี..."],
  "missing_points": ["จุดที่ยังขาดหรือควรเสริม..."],
  "overall_feedback": "สรุปภาพรวมและกำลังใจสั้นๆ 1-2 ประโยคค่ะ"
}

โจทย์ (${q.course_code ?? ""} ${q.topic ?? ""}):
${q.question}

ธงคำตอบอ้างอิง:
${q.model_answer ?? ""}${checklistText}

คำตอบของนักศึกษา:
${myAnswer}`;

      const gradeSource = `${q.question}\n${q.model_answer ?? ""}\n${myAnswer}`;
      const grade = await generateValidated(
        (extra) =>
          aiText(
            { db, userId },
            "grade",
            `${prompt}${extra ? `\n\n${extra}` : ""}`,
            3000,
            LAW_CASE_SYSTEM_PROMPT,
          ),
        LawCaseGradeSchema,
        {
          rejectCjk: !hasLeakedCjk(gradeSource),
          rejectForeign: !hasLeakedForeignText(gradeSource),
        },
      );

      const score10 = lawGradeTotal(grade);
      const aiScore = lawScoreToAiScore(score10);

      db.prepare(
        `INSERT INTO attempts (user_id, question_id, my_answer, ai_score, ai_feedback, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(userId, q.id, myAnswer, aiScore, JSON.stringify(grade), new Date().toISOString());

      const flashcardCreated = aiScore <= 1;
      if (flashcardCreated) upsertFlashcardToBox1(db, q.id, bangkokToday(), userId);

      res.json({
        score_10: score10,
        ai_score: aiScore,
        grade,
        model_answer: q.model_answer ?? "",
        meta,
        flashcardCreated,
      });
    } catch (err) {
      sendAiError(res, err, "[StudyOS] law-case grade failed:");
    }
  });

  // Self-check reveal when AI is off or declined: requires a written attempt first (no peeking).
  router.post("/quiz/law-case/reveal", (req, res) => {
    const userId = req.user!.id;
    const parsed = AnswerPayloadBody.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "ข้อมูลคำตอบไม่ถูกต้องค่ะ" });
    }
    const myAnswer = assembleStudentLawAnswer(parsed.data);
    if (!myAnswer) {
      return res.status(400).json({ error: "กรุณาพิมพ์คำตอบก่อนดูธงคำตอบนะคะ" });
    }

    const q = db
      .prepare(
        `SELECT id, model_answer, source_ref
         FROM questions WHERE id = ? AND user_id = ?`,
      )
      .get(parsed.data.question_id, userId) as
      | { id: number; model_answer: string | null; source_ref: string | null }
      | undefined;
    if (!q) return res.status(404).json({ error: "ไม่พบโจทย์ข้อนี้ค่ะ" });

    db.prepare(
      `INSERT INTO attempts (user_id, question_id, my_answer, ai_score, ai_feedback, created_at)
       VALUES (?, ?, ?, NULL, NULL, ?)`,
    ).run(userId, q.id, myAnswer, new Date().toISOString());

    res.json({
      score_10: null,
      ai_score: null,
      grade: null,
      model_answer: q.model_answer ?? "",
      meta: parseLawCaseMeta(q.source_ref),
      flashcardCreated: false,
    });
  });

  return router;
}
