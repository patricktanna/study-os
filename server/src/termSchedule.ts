/**
 * The official record of a term, and the timetable and exams built from it.
 *
 * `term_offerings` holds every course Ramkhamhaeng offers in a term, read from
 * the registrar's ม.ร.30 and exam list by scripts/import-ru-term.mjs (which
 * writes a migration). `class_sessions` and `exams` hold the same facts for the
 * courses in the app's catalogue, in the shape the screens use.
 */
import type { DB } from "./db.js";
import type { Campus } from "./curriculum/types.js";

/**
 * Clock times of the university's exam periods at the central campus. The ม.ร.30 and the exam
 * list print only "A" or "B"; the 2569 admission guide's key to abbreviations (printed page 32,
 * https://www.ru.ac.th/th/Center_study_plan/21/02_69.pdf) gives A = 0930-1200, B = 1400-1630,
 * and C = 1700-1930 (not used in 2/69). Regional exam centres keep other times.
 * scripts/import-ru-term.mjs writes the same pair into each term's migration.
 */
export const EXAM_PERIODS = { A: { start: "09:30", end: "12:00" }, B: { start: "14:00", end: "16:30" } } as const;
export const REGIONAL_EXAM_PERIODS = { A: { start: "09:00", end: "11:30" }, B: { start: "13:00", end: "15:30" } } as const;
export const examPeriods = (campus: Campus = "central") => campus === "regional" ? REGIONAL_EXAM_PERIODS : EXAM_PERIODS;

/** Missing regional lecture extraction is not evidence that a course has no classes. */
export function lectureStatus(db: DB, term: string, campus: Campus = "central"): string {
  if (campus === "central") return "verified";
  return (db.prepare("SELECT lecture_status FROM regional_terms WHERE term_id = ?").get(term) as { lecture_status: string } | undefined)?.lecture_status ?? "unverified";
}

/**
 * Rebuild one term's timetable and exams from `term_offerings`, for the courses
 * now in the catalogue. Safe to run again: it replaces the term's rows. The
 * migration runs the same statements; the seed runs this afterwards because it
 * adds courses the migration could not yet see on a brand-new database.
 */
export function rebuildTermSchedule(db: DB, termId: string): { classes: number; exams: number } {
  const hasRecord = db.prepare("SELECT 1 FROM term_offerings WHERE term_id = ? LIMIT 1").get(termId);
  if (!hasRecord) return { classes: 0, exams: 0 }; // no official record for this term: leave what is there
  const run = db.transaction(() => {
    db.prepare("DELETE FROM class_sessions WHERE term_id = ?").run(termId);
    db.prepare("DELETE FROM exams WHERE term_id = ?").run(termId);
    const classes = db
      .prepare(
        `INSERT INTO class_sessions (course_code, term_id, weekday, start_time, end_time, room, instructor, kind)
         SELECT o.course_code, o.term_id, json_extract(s.value, '$.weekday'), json_extract(s.value, '$.start'), json_extract(s.value, '$.end'),
                NULLIF(json_extract(s.value, '$.room'), ''), o.teachers, NULLIF(json_extract(s.value, '$.kind'), '')
         FROM term_offerings o, json_each(o.sessions) s
         WHERE o.term_id = ? AND json_extract(s.value, '$.weekday') IS NOT NULL AND o.course_code IN (SELECT code FROM courses)
         ORDER BY o.course_code, s.key`,
      )
      .run(termId).changes;
    const exams = db
      .prepare(
        `INSERT INTO exams (course_code, term_id, datetime_start, datetime_end, slot, location)
         SELECT course_code, term_id,
                exam_date || CASE exam_slot WHEN 'A' THEN 'T${EXAM_PERIODS.A.start}:00+07:00' ELSE 'T${EXAM_PERIODS.B.start}:00+07:00' END,
                exam_date || CASE exam_slot WHEN 'A' THEN 'T${EXAM_PERIODS.A.end}:00+07:00' ELSE 'T${EXAM_PERIODS.B.end}:00+07:00' END,
                exam_slot, NULL
         FROM term_offerings
         WHERE term_id = ? AND exam_date IS NOT NULL AND course_code IN (SELECT code FROM courses)
         ORDER BY course_code`,
      )
      .run(termId).changes;
    return { classes, exams };
  });
  return run();
}

export type Offering = {
  course_code: string;
  credits: number;
  name_en: string;
  notes: string | null;
  sessions: { kind: string; text: string; weekday: number | null; start: string | null; end: string | null; room: string }[];
  teachers: string | null;
  exam_date: string | null;
  exam_slot: string | null;
  exam_note: string | null;
};

const SECTION_RE = /^SEC\b/i;

/**
 * Tag sessions of a course with their effective section label (e.g. "SEC. 1", "SEC. 2").
 * In RU's ม.ร.30, a multi-meeting section lists "SEC. 1" on its first line and "" on
 * continuation lines until "SEC. 2" begins. Only courses with 2+ distinct sections get
 * non-null `section` values; single-section and LEC/LAB courses return `section: null`.
 */
export function assignSections<T extends { kind?: string | null }>(rows: T[]): Array<T & { section: string | null }> {
  const distinct = new Set<string>();
  for (const r of rows) {
    const k = r.kind?.trim() ?? "";
    if (k && SECTION_RE.test(k)) distinct.add(k);
  }
  if (distinct.size < 2) {
    return rows.map((r) => ({ ...r, section: null }));
  }
  let active: string | null = null;
  return rows.map((r) => {
    const k = r.kind?.trim() ?? "";
    if (k && SECTION_RE.test(k)) active = k;
    return { ...r, section: active };
  });
}

/**
 * Format offering/session rows into the compact "weekday start-end|kind;..." string
 * expected by the client, carrying multi-meeting section labels onto continuation rows.
 */
export function formatClassSessions(
  rows: Array<{ weekday: number | null; start?: string | null; end?: string | null; start_time?: string | null; end_time?: string | null; kind?: string | null }>,
): string | null {
  const valid = rows.filter((s) => s.weekday != null && (s.start ?? s.start_time) && (s.end ?? s.end_time));
  if (valid.length === 0) return null;
  const tagged = assignSections(valid);
  return tagged
    .map((s) => {
      const start = s.start ?? s.start_time!;
      const end = s.end ?? s.end_time!;
      const kind = s.section ?? s.kind?.trim() ?? "";
      return `${s.weekday} ${start}-${end}|${kind}`;
    })
    .join(";");
}

/** The official record of one course in a term, or undefined if it is not offered. */
export function offering(db: DB, termId: string, code: string, campus: Campus = "central"): Offering | undefined {
  const table = campus === "regional" ? "regional_term_offerings" : "term_offerings";
  const row = db.prepare(`SELECT * FROM ${table} WHERE term_id = ? AND course_code = ?`).get(termId, code) as
    (Omit<Offering, "sessions"> & { sessions: string }) | undefined;
  return row && { ...row, sessions: JSON.parse(row.sessions) as Offering["sessions"] };
}

/** Only an explicit registrar statement means no lecture; missing data stays unknown. */
export function noScheduledLectures(db: DB, userId: string, termId: string, campus: Campus = 'central') {
  const profile = db.prepare('SELECT university_id FROM user_profiles WHERE user_id=?').get(userId) as { university_id: string | null } | undefined;
  if (profile?.university_id && profile.university_id !== 'ru') return [];
  if (lectureStatus(db, termId, campus) !== 'verified') return [];
  const table = campus === 'regional' ? 'regional_term_offerings' : 'term_offerings';
  const rows = db.prepare(`SELECT DISTINCT c.code AS course_code,c.name_th,c.name_en,o.sessions
    FROM plan_items p JOIN courses c ON c.code=p.course_code
    JOIN ${table} o ON o.course_code=p.course_code AND o.term_id=p.term_id
    WHERE p.user_id=? AND p.term_id=? ORDER BY c.code`).all(userId, termId) as { course_code: string; name_th: string; name_en: string | null; sessions: string }[];
  return rows.flatMap(({ sessions, ...course }) => {
    const parsed = JSON.parse(sessions) as Offering['sessions'];
    return parsed.some(session => session.text?.includes('ไม่มีบรรยาย')) && !parsed.some(session => session.weekday !== null && session.start && session.end) ? [course] : [];
  });
}
