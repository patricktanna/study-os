/**
 * The exams of a term, for choosing courses (the course picker) and on the trail: each course's
 * final as the registrar prints it (term_offerings: a date and period A or B, or "the faculty
 * arranges it"), whether it can also be taken early by e-Testing (etesting_courses), the
 * finals fortnight and the e-Testing window (etesting_schedule).
 *
 * Periods: A 09:30–12:00, B 14:00–16:30 (EXAM_PERIODS in termSchedule.ts, from the admission
 * guide). e-Testing is optional and booked by the student herself (centre, day, period); the
 * app knows only which courses are on the list and the window.
 */
import type { DB } from "./db.js";
import { termIndex } from "./trail.js";
import type { Campus } from "./curriculum/types.js";
import { examPeriods, lectureStatus } from "./termSchedule.js";
import { testingDays } from "./etestingBookings.js";

export type CourseExam = {
  exam_date: string | null;
  exam_slot: "A" | "B" | null;
  exam_start: string | null;
  exam_end: string | null;
  exam_status: "dated" | "faculty_arranged" | "unconfirmed";
  campus: Campus;
  /** The registrar's note when there is no date, e.g. "คณะจัดสอบเอง" (the faculty arranges it). */
  exam_note: string | null;
  /** On this term's e-Testing list. */
  etesting: boolean;
  /** Part essay: its e-Testing result is not known at once. */
  etesting_essay: boolean;
};

export type TermExamWindows = {
  campus: Campus;
  lecture_status: string;
  exam_periods: ReturnType<typeof examPeriods>;
  /** The first day of classes (plan_terms.start_date), when known. */
  term_start: string | null;
  /** First and last day of the university's finals this term. */
  finals: { from: string; to: string } | null;
  etesting: {
    registration_start: string; registration_end: string; registration_opens: string | null; registration_closes: string | null;
    exam_start: string; exam_end: string; central_closed: [string, string][];
    exam_dates?: string[];
  } | null;
};

export function courseExams(db: DB, term: string, codes: string[], campus: Campus = "central"): Record<string, CourseExam> {
  if (codes.length === 0) return {};
  const marks = codes.map(() => "?").join(",");
  const table = campus === "regional" ? "regional_term_offerings" : "term_offerings";
  const times = campus === "regional" ? ", exam_start, exam_end" : ", NULL AS exam_start, NULL AS exam_end";
  const exams = db.prepare(`SELECT course_code, exam_date, exam_slot, exam_note${times} FROM ${table} WHERE term_id = ? AND course_code IN (${marks})`)
    .all(term, ...codes) as { course_code: string; exam_date: string | null; exam_slot: "A" | "B" | null; exam_note: string | null; exam_start: string | null; exam_end: string | null }[];
  const et = new Map((db.prepare(`SELECT course_code, has_essay FROM etesting_courses WHERE term_id = ? AND course_code IN (${marks})`)
    .all(term, ...codes) as { course_code: string; has_essay: number }[]).map((r) => [r.course_code, r.has_essay === 1]));
  const examByCode = new Map<string, (typeof exams)[number]>();
  for (const x of exams) if (!examByCode.has(x.course_code)) examByCode.set(x.course_code, x);
  const out: Record<string, CourseExam> = {};
  const periods = examPeriods(campus);
  for (const code of codes) {
    const e = examByCode.get(code);
    const period = e?.exam_slot ? periods[e.exam_slot] : undefined;
    out[code] = {
      exam_date: e?.exam_date ?? null, exam_slot: e?.exam_slot ?? null, exam_note: e?.exam_note ?? null,
      exam_start: e?.exam_date ? e.exam_start ?? period?.start ?? null : null,
      exam_end: e?.exam_date ? e.exam_end ?? period?.end ?? null : null,
      exam_status: e?.exam_date ? "dated" : e?.exam_note ? "faculty_arranged" : "unconfirmed", campus,
      etesting: et.has(code), etesting_essay: et.get(code) ?? false,
    };
  }
  return out;
}

export function termExamWindows(db: DB, term: string, campus: Campus = "central"): TermExamWindows {
  const table = campus === "regional" ? "regional_term_offerings" : "term_offerings";
  const f = db.prepare(`SELECT MIN(exam_date) AS from_, MAX(exam_date) AS to_ FROM ${table} WHERE term_id = ? AND exam_date IS NOT NULL`)
    .get(term) as { from_: string | null; to_: string | null };
  const s = db.prepare(
    "SELECT registration_start, registration_end, registration_opens, registration_closes, exam_start, exam_end, central_closed, regional_dates FROM etesting_schedule WHERE term_id = ?",
  ).get(term) as { registration_start: string; registration_end: string; registration_opens: string | null; registration_closes: string | null; exam_start: string; exam_end: string; central_closed: string | null; regional_dates: string | null } | undefined;
  const dates = s ? testingDays(s, campus) : [];
  const terms = campus === "regional" ? "regional_terms" : "plan_terms";
  const start = (db.prepare(`SELECT start_date FROM ${terms} WHERE term_id = ?`).get(term) as { start_date: string | null } | undefined)?.start_date ?? null;
  return {
    campus, lecture_status: lectureStatus(db, term, campus), exam_periods: examPeriods(campus), term_start: start,
    finals: f.from_ && f.to_ ? { from: f.from_, to: f.to_ } : null,
    etesting: s ? {
      registration_start: s.registration_start, registration_end: s.registration_end, registration_opens: s.registration_opens, registration_closes: s.registration_closes,
      exam_start: campus === "regional" ? dates[0] ?? s.exam_start : s.exam_start,
      exam_end: campus === "regional" ? dates.at(-1) ?? s.exam_end : s.exam_end,
      central_closed: campus === "central" && s.central_closed ? JSON.parse(s.central_closed) : [],
      ...(campus === "regional" ? { exam_dates: dates } : {}),
    } : null,
  };
}

/**
 * For a plan's later terms, whose e-Testing lists are not out: the latest term (up to now) whose
 * list had each course. Evidence, not a promise: the list is announced each term.
 */
export function etestingBefore(db: DB, codes: string[], now: string): Record<string, string> {
  if (codes.length === 0) return {};
  const rows = db.prepare(`SELECT course_code, term_id FROM etesting_courses WHERE course_code IN (${codes.map(() => "?").join(",")})`)
    .all(...codes) as { course_code: string; term_id: string }[];
  const out: Record<string, string> = {};
  for (const r of rows) {
    if (termIndex(r.term_id) > termIndex(now)) continue;
    if (!out[r.course_code] || termIndex(r.term_id) > termIndex(out[r.course_code])) out[r.course_code] = r.term_id;
  }
  return out;
}
