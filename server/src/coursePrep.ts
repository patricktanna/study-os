import type { DB } from "./db.js";
import { daysBetween, hasCatalog } from "./api.js";
import { campusOf } from "./curriculum/service.js";
import { myExams } from "./myExams.js";
import { pendingDatedRetakes } from "./retakeExams.js";
import { lookupOnDemand } from "./onDemand.js";
import { canReadSharedLectures, lectureFilter } from "./savedLectures.js";

export type CoursePrepTask = {
  id: number;
  course_code: string;
  name_th: string;
  name_en: string | null;
  task_type: string;
  description: string;
  minutes: number;
  done: number;
};

export type CoursePrepExam = {
  date: string;
  slot: string | null;
  kind: "etesting" | "final" | "own" | "retake";
  start: string | null;
  end: string | null;
  seat: string | null;
  daysLeft: number;
};

export type CoursePrepSummary = {
  summaries: number;
  recordings: number;
  hasOnDemand: boolean;
  notes: number;
  quizReady: boolean;
  hasLectureQuiz: boolean;
  dueCards: number;
  nextExam: CoursePrepExam | null;
  todayTasks: CoursePrepTask[];
};

const BANK_SIZE = 25;

/**
 * Lightweight per-course prep metadata for Today's classes and Timetable rows:
 * lecture summary / recording availability (respecting campus & shared-lecture access),
 * student notes count, practice quiz / due flashcards availability, next exam, and today's study tasks.
 */
export function buildCoursePrepMap(
  db: DB,
  userId: string,
  term: string,
  today: string,
  codes: string[],
  todayTasks: CoursePrepTask[] = [],
): Record<string, CoursePrepSummary> {
  const uniqueCodes = [...new Set(codes.filter(Boolean))];
  if (uniqueCodes.length === 0) return {};

  const campus = campusOf(db, userId);
  const placeholders = uniqueCodes.map(() => "?").join(",");

  const summariesByCode = new Map<string, number>();
  const recordingsByCode = new Map<string, number>();
  const lectureQuizCodes = new Set<string>();

  if (hasCatalog(db, userId)) {
    const shared = canReadSharedLectures(userId);
    const filter = lectureFilter(db, userId);
    try {
      const lectureRows = db.prepare(
        `SELECT cl.course_code AS code,
                COUNT(DISTINCT cl.session_no) AS recordings,
                COUNT(DISTINCT CASE WHEN (? = 1 AND sls.transcript_id IS NOT NULL) THEN cl.session_no END) AS summaries
         FROM course_lectures cl
         LEFT JOIN shared_lecture_summaries sls ON sls.transcript_id = cl.shared_transcript_id
         WHERE cl.course_code IN (${placeholders})
           AND cl.source IN ('ru-vod-subtitle', 'ru-ondemand', 'ru-ondemand-regional')
           ${filter.sql}
         GROUP BY cl.course_code`,
      ).all(Number(shared), ...uniqueCodes, ...filter.params) as { code: string; recordings: number; summaries: number }[];
      for (const r of lectureRows) {
        recordingsByCode.set(r.code, r.recordings);
        summariesByCode.set(r.code, r.summaries);
      }
    } catch { /* graceful fallback on minimal test schemas */ }

    try {
      const quizRows = db.prepare(
        `SELECT DISTINCT cl.course_code AS code
         FROM course_lectures cl
         LEFT JOIN shared_lecture_transcripts st ON st.id = cl.shared_transcript_id AND ? = 1
         LEFT JOIN lecture_transcripts pt ON st.id IS NULL AND pt.user_id = ? AND pt.course_code = cl.course_code AND pt.session_no = cl.session_no
         JOIN lecture_quiz_banks b ON b.shared_transcript_id = st.id OR b.private_transcript_id = pt.id
         WHERE cl.course_code IN (${placeholders})
           AND cl.source IN ('ru-vod-subtitle', 'ru-ondemand', 'ru-ondemand-regional')
           AND (SELECT COUNT(*) FROM lecture_quiz_questions q WHERE q.bank_id = b.id) = ?
           ${filter.sql}`,
      ).all(Number(shared), userId, ...uniqueCodes, BANK_SIZE, ...filter.params) as { code: string }[];
      for (const r of quizRows) lectureQuizCodes.add(r.code);
    } catch { /* graceful fallback on minimal test schemas */ }
  }

  const notesByCode = new Map<string, number>();
  try {
    const noteRows = db.prepare(
      `SELECT course_code AS code, COUNT(*) AS n
       FROM notes
       WHERE user_id = ? AND course_code IN (${placeholders})
       GROUP BY course_code`,
    ).all(userId, ...uniqueCodes) as { code: string; n: number }[];
    for (const r of noteRows) notesByCode.set(r.code, r.n);
  } catch { /* graceful fallback */ }

  const materialChapterCodes = new Set<string>();
  try {
    const chapRows = db.prepare(
      `SELECT DISTINCT course_code AS code
       FROM chapters
       WHERE user_id = ? AND course_code IN (${placeholders})`,
    ).all(userId, ...uniqueCodes) as { code: string }[];
    for (const r of chapRows) materialChapterCodes.add(r.code);
  } catch { /* graceful fallback */ }

  const dueCardsByCode = new Map<string, number>();
  try {
    const cardRows = db.prepare(
      `SELECT q.course_code AS code, COUNT(*) AS n
       FROM flashcards f
       JOIN questions q ON q.id = f.question_id
       WHERE f.user_id = ? AND f.next_review_date <= ? AND q.course_code IN (${placeholders})
       GROUP BY q.course_code`,
    ).all(userId, today, ...uniqueCodes) as { code: string; n: number }[];
    for (const r of cardRows) dueCardsByCode.set(r.code, r.n);
  } catch { /* graceful fallback */ }

  // Next upcoming exam per course (booked e-Test, final, student-dated own exam, or pending retake).
  const examByCode = new Map<string, CoursePrepExam>();
  const considerExam = (code: string, candidate: CoursePrepExam) => {
    const prev = examByCode.get(code);
    if (!prev || candidate.daysLeft < prev.daysLeft || (candidate.daysLeft === prev.daysLeft && (candidate.start ?? "") < (prev.start ?? ""))) {
      examByCode.set(code, candidate);
    }
  };
  const codeSet = new Set(uniqueCodes);
  try {
    for (const e of myExams(db, userId, term, today)) {
      if (!codeSet.has(e.course_code) || !e.next) continue;
      considerExam(e.course_code, {
        date: e.next.date,
        slot: e.next.kind === "final" ? e.final?.slot ?? null : null,
        kind: e.next.kind,
        start: e.next.start,
        end: e.next.end,
        seat: e.next.kind === "etesting" ? null : e.seat,
        daysLeft: daysBetween(today, e.next.date),
      });
    }
    for (const r of pendingDatedRetakes(db, userId, today)) {
      if (!codeSet.has(r.course_code) || r.exam_date < today) continue;
      considerExam(r.course_code, {
        date: r.exam_date,
        slot: null,
        kind: "retake",
        start: r.start_time,
        end: r.end_time,
        seat: r.seat,
        daysLeft: daysBetween(today, r.exam_date),
      });
    }
  } catch { /* graceful fallback */ }

  const tasksByCode = new Map<string, CoursePrepTask[]>();
  for (const task of todayTasks) {
    if (!codeSet.has(task.course_code)) continue;
    const list = tasksByCode.get(task.course_code) ?? [];
    list.push(task);
    tasksByCode.set(task.course_code, list);
  }

  const out: Record<string, CoursePrepSummary> = {};
  for (const code of uniqueCodes) {
    const summaries = summariesByCode.get(code) ?? 0;
    const recordings = recordingsByCode.get(code) ?? 0;
    let hasOnDemand = false;
    if (hasCatalog(db, userId)) {
      try {
        hasOnDemand = lookupOnDemand(db, code, campus, term).links.length > 0;
      } catch { /* graceful fallback */ }
    }
    const notes = notesByCode.get(code) ?? 0;
    const hasLectureQuiz = lectureQuizCodes.has(code);
    const quizReady = hasLectureQuiz || notes > 0 || materialChapterCodes.has(code);
    out[code] = {
      summaries,
      recordings,
      hasOnDemand,
      notes,
      quizReady,
      hasLectureQuiz,
      dueCards: dueCardsByCode.get(code) ?? 0,
      nextExam: examByCode.get(code) ?? null,
      todayTasks: tasksByCode.get(code) ?? [],
    };
  }
  return out;
}
