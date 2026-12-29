/**
 * Phase 2 API: Today, weekly schedule, and exams (with clash warnings).
 * All date logic is in Asia/Bangkok. Dates are stored/returned as ISO strings.
 */
import { Router } from "express";
import type { DB } from "./db.js";
import { env } from "./env.js";
import { itemsForToday, occurrencesInRange } from "./reminders.js";
import { courseExams, termExamWindows } from "./termExams.js";
import { myExams } from "./myExams.js";
import { listRetakeExams, pendingDatedRetakes, pendingRetakeSummary } from "./retakeExams.js";
import { ETESTING_PERIODS, testingDays } from "./etestingBookings.js";
import { campusOf, curriculumState, isPendingVerificationProgramme, offeringTable, programStructure, usesSeparateSchedule, validateRegistration } from "./curriculum/service.js";
import { curriculumCatalogue } from "./curriculum/catalogue.js";
import { assignSections, formatClassSessions, lectureStatus, noScheduledLectures } from "./termSchedule.js";
import { courseChoiceGroups } from "./courseChoices.js";
import { CREDIT_LIMITS, GRADUATING_REGULAR_MAX, GRADUATING_SUMMER_MAX, parseTerm } from "./trail.js";
import { readTermLimits } from "./termLimits.js";
import { offeringWarnings } from "./offeringWarnings.js";
import { classifyPre2565LegacyCourse, shouldDrop2565Course } from "./legacyPre2565.js";
import { conflictCodesFor, hasEquivalentInSet } from "./courseEquivalencies.js";
import { passedCourses } from "./results.js";
import { entryYearOf } from "./trailRoutes.js";
import { buildCoursePrepMap } from "./coursePrep.js";
import { courseReadinessFlags, getCourseReadinessIndex } from "./courseReadiness.js";

// ---------- date helpers (Asia/Bangkok) ----------
const TZ = "Asia/Bangkok";
const WD_SHORT: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** Today's date in Bangkok as "YYYY-MM-DD". */
export function bangkokToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Today's ISO weekday in Bangkok (1=Mon .. 7=Sun). */
export function bangkokWeekday(now = new Date()): number {
  const short = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(now);
  return WD_SHORT[short] ?? 1;
}

/**
 * The next day of the week (after `weekday`, 1 = Monday .. 7 = Sunday) that has classes, and
 * those classes. Null when there are no classes on any other day.
 */
export function nextClassDay<T extends { weekday: number }>(classes: T[], weekday: number): { weekday: number; classes: T[] } | null {
  for (let i = 1; i <= 6; i++) {
    const day = ((weekday - 1 + i) % 7) + 1;
    const onDay = classes.filter((c) => c.weekday === day);
    if (onDay.length > 0) return { weekday: day, classes: onDay };
  }
  return null;
}

/** Whole days from date-only `from` to `to` (both "YYYY-MM-DD"). */
export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** Add `n` days to a "YYYY-MM-DD" date, returning "YYYY-MM-DD". */
export function addDaysISO(dateISO: string, n: number): string {
  const d = new Date(`${dateISO}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ---------- settings ----------
export function getSetting(db: DB, key: string, fallback: string, userId?: string): string {
  if (userId) {
    const userRow = db.prepare("SELECT value FROM user_settings WHERE key = ? AND user_id = ?").get(key, userId) as
      | { value: string }
      | undefined;
    if (userRow) return userRow.value;
  }
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? fallback;
}

export function setSetting(db: DB, key: string, value: string, userId?: string): void {
  if (userId) {
    db.prepare(
      `INSERT INTO user_settings (user_id, key, value) VALUES (?, ?, ?)
       ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value`,
    ).run(userId, key, value);
  } else {
    db.prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    ).run(key, value);
  }
}

export function currentTermId(db: DB): string {
  return getSetting(db, "current_term_id", "2/69");
}

// ---------- shared queries ----------
type CourseRow = { code: string; name_th: string; name_en: string | null; difficulty: number };

/** Real courses (not placeholders) planned in the current term for a user. */
function currentTermCourses(db: DB, termId: string, userId: string): CourseRow[] {
  return db
    .prepare(
      `SELECT c.code, c.name_th, c.name_en, c.difficulty
       FROM plan_items pi
       JOIN courses c ON c.code = pi.course_code
       WHERE pi.term_id = ? AND pi.user_id = ?
       ORDER BY c.code`,
    )
    .all(termId, userId) as CourseRow[];
}

/**
 * This week's study hours per course: what her active study plan gives each course from Monday to
 * Sunday (owner 2026-11-15: no hidden target — this used to split an unseen, unchangeable 36 hours
 * a week by difficulty). With no plan there is no target (null), and nothing is called behind.
 */
export function studyTargets(db: DB, termId: string, userId: string) {
  const courses = currentTermCourses(db, termId, userId);
  const plan = db.prepare("SELECT id FROM study_plans WHERE status = 'active' AND user_id = ? ORDER BY id DESC LIMIT 1").get(userId) as { id: number } | undefined;
  const today = bangkokToday(), weekday = bangkokWeekday();
  const monday = addDaysISO(today, -(weekday - 1)), sunday = addDaysISO(monday, 6);
  const minutes = new Map<string, number>();
  if (plan) {
    for (const r of db.prepare("SELECT course_code, SUM(minutes) AS m FROM study_tasks WHERE plan_id = ? AND date >= ? AND date <= ? GROUP BY course_code").all(plan.id, monday, sunday) as { course_code: string; m: number }[]) minutes.set(r.course_code, r.m);
  }
  const hours = (m: number) => Math.round((m / 60) * 10) / 10;
  return {
    /** Hours her plan gives this week, or null with no plan. */
    weeklyTarget: plan ? hours([...minutes.values()].reduce((a, b) => a + b, 0)) : null,
    fromPlan: !!plan,
    courses: courses.map((c) => ({
      code: c.code, name_th: c.name_th, name_en: c.name_en, difficulty: c.difficulty,
      weeklyHours: plan ? hours(minutes.get(c.code) ?? 0) : null,
    })),
  };
}

/** Today's study tasks from her active plan (courses she still takes), and how many are overdue. */
export function studyToday(db: DB, termId: string, userId: string) {
  const plan = db.prepare("SELECT id FROM study_plans WHERE status = 'active' AND user_id = ? ORDER BY id DESC LIMIT 1").get(userId) as { id: number } | undefined;
  if (!plan) return { hasPlan: false, tasks: [], overdue: 0 };
  const today = bangkokToday();
  const taking = myCoursesFilter(db, userId, termId, "st.course_code");
  const tasks = db.prepare(
    `SELECT st.id, st.course_code, c.name_th, c.name_en, st.task_type, st.description, st.minutes, st.done
     FROM study_tasks st JOIN courses c ON c.code = st.course_code
     WHERE st.plan_id = ? AND st.date = ?${taking.sql} ORDER BY st.sort_order`,
  ).all(plan.id, today, ...taking.params) as Array<{ id: number; course_code: string; name_th: string; name_en: string | null; task_type: string; description: string; minutes: number; done: number }>;
  // Overdue only for courses with an exam still ahead: after it, there is nothing to catch up for.
  const ahead = myExams(db, userId, termId, today).filter((e) => e.next).map((e) => e.course_code);
  const overdue = ahead.length === 0 ? 0 : (db.prepare(`SELECT COUNT(*) n FROM study_tasks st WHERE st.plan_id = ? AND st.done = 0 AND st.date < ? AND st.course_code IN (${ahead.map(() => "?").join(",")})`).get(plan.id, today, ...ahead) as { n: number }).n;
  return { hasPlan: true, tasks, overdue };
}

type ClassRow = {
  course_code: string;
  name_th: string;
  name_en: string | null;
  weekday: number;
  start_time: string;
  end_time: string;
  room: string | null;
  section?: string | null;
};

/**
 * The timetable and exam data belong to Ramkhamhaeng only. A student who chose
 * another university at onboarding has no catalogue yet, so they get none of it.
 * (university_id is null for accounts created before the university step.)
 */
export function hasCatalog(db: DB, userId: string): boolean {
  const row = db.prepare("SELECT university_id FROM user_profiles WHERE user_id = ?").get(userId) as
    { university_id: string | null } | undefined;
  return !row?.university_id || row.university_id === "ru";
}

/**
 * SQL filter that keeps only courses in the student's own program (major).
 * Add `sql` to a WHERE clause and append `params` to the query's parameters.
 * Accounts with no program yet (never onboarded) are left unfiltered.
 */
export function programFilter(db: DB, userId: string, column: string): { sql: string; params: string[] } {
  const row = db.prepare("SELECT program_id FROM user_profiles WHERE user_id = ?").get(userId) as
    { program_id: string | null } | undefined;
  if (!row?.program_id) return { sql: "", params: [] };
  return {
    sql: ` AND ${column} IN (SELECT course_code FROM program_courses WHERE program_id = ?)`,
    params: [row.program_id],
  };
}

/** The courses a student has chosen for a term (plan_items), in code order. */
export function termCourses(db: DB, userId: string, termId: string): string[] {
  return (
    db
      .prepare("SELECT DISTINCT course_code FROM plan_items WHERE user_id = ? AND term_id = ? AND course_code IS NOT NULL ORDER BY course_code")
      .all(userId, termId) as { course_code: string }[]
  ).map((r) => r.course_code);
}

/** Chosen section per course for a term (e.g. { LAW1101: "SEC. 1" }). Empty when none chosen. */
export function termCourseSections(db: DB, userId: string, termId: string): Record<string, string> {
  const rows = db
    .prepare("SELECT course_code, section FROM plan_items WHERE user_id = ? AND term_id = ? AND course_code IS NOT NULL AND section IS NOT NULL AND TRIM(section) <> ''")
    .all(userId, termId) as { course_code: string; section: string }[];
  const out: Record<string, string> = {};
  for (const r of rows) out[r.course_code] = r.section.trim();
  return out;
}

/**
 * SQL filter for "my courses this term": the courses the student has chosen
 * for the term, and nothing else. Until they choose, it keeps NOTHING: showing
 * every course of the major instead (as it once did) put some sixty classes
 * that were not theirs on a new student's timetable, and looked broken.
 */
export function myCoursesFilter(db: DB, userId: string, termId: string, column: string): { sql: string; params: string[] } {
  if (termCourses(db, userId, termId).length === 0) return { sql: " AND 0", params: [] };
  return {
    sql: ` AND ${column} IN (SELECT course_code FROM plan_items WHERE user_id = ? AND term_id = ? AND course_code IS NOT NULL)`,
    params: [userId, termId],
  };
}

export function weekClasses(db: DB, termId: string, userId: string): ClassRow[] {
  if (!hasCatalog(db, userId) || usesSeparateSchedule(db, userId)) return [];
  const mine = myCoursesFilter(db, userId, termId, "cs.course_code");
  type RawClassRow = ClassRow & { kind: string | null };
  const raw: RawClassRow[] = campusOf(db, userId) === "regional"
    ? (db.prepare(`SELECT cs.course_code, c.name_th, c.name_en,
        json_extract(s.value, '$.weekday') AS weekday, json_extract(s.value, '$.start') AS start_time,
        json_extract(s.value, '$.end') AS end_time, NULLIF(json_extract(s.value, '$.room'), '') AS room,
        NULLIF(json_extract(s.value, '$.kind'), '') AS kind
        FROM regional_term_offerings cs JOIN courses c ON c.code = cs.course_code, json_each(cs.sessions) s
        WHERE cs.term_id = ? AND json_extract(s.value, '$.weekday') IS NOT NULL
          AND json_extract(s.value, '$.start') IS NOT NULL AND json_extract(s.value, '$.end') IS NOT NULL${mine.sql}
        ORDER BY cs.course_code, s.key`).all(termId, ...mine.params) as RawClassRow[])
    : (db
        .prepare(
          `SELECT cs.course_code, c.name_th, c.name_en, cs.weekday, cs.start_time, cs.end_time, cs.room, cs.kind
           FROM class_sessions cs
           JOIN courses c ON c.code = cs.course_code
           WHERE cs.term_id = ?${mine.sql}
           ORDER BY cs.course_code, cs.id`,
        )
        .all(termId, ...mine.params) as RawClassRow[]);
  const chosenSections = termCourseSections(db, userId, termId);
  const byCourse = new Map<string, RawClassRow[]>();
  for (const row of raw) {
    let list = byCourse.get(row.course_code);
    if (!list) { list = []; byCourse.set(row.course_code, list); }
    list.push(row);
  }
  const result: ClassRow[] = [];
  for (const [code, rows] of byCourse) {
    const tagged = assignSections(rows);
    const wantedSection = chosenSections[code];
    const filtered = wantedSection && tagged.some((r) => r.section === wantedSection)
      ? tagged.filter((r) => r.section === wantedSection)
      : tagged;
    for (const { kind: _kind, section, ...rest } of filtered) {
      result.push(section ? { ...rest, section } : rest);
    }
  }
  return result.sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time) || a.course_code.localeCompare(b.course_code));
}

type ExamRow = {
  course_code: string;
  name_th: string;
  name_en: string | null;
  datetime_start: string;
  datetime_end: string;
  slot: string | null;
  location: string | null;
};

export function termExams(db: DB, termId: string, userId: string): ExamRow[] {
  if (!hasCatalog(db, userId) || usesSeparateSchedule(db, userId)) return [];
  const mine = myCoursesFilter(db, userId, termId, "e.course_code");
  if (campusOf(db, userId) === "regional") {
    return db.prepare(`SELECT e.course_code, c.name_th, c.name_en,
      e.exam_date || 'T' || COALESCE(e.exam_start, CASE e.exam_slot WHEN 'A' THEN '09:00' WHEN 'B' THEN '13:00' END) || ':00+07:00' AS datetime_start,
      e.exam_date || 'T' || COALESCE(e.exam_end, CASE e.exam_slot WHEN 'A' THEN '11:30' WHEN 'B' THEN '15:30' END) || ':00+07:00' AS datetime_end,
      e.exam_slot AS slot, NULL AS location
      FROM regional_term_offerings e JOIN courses c ON c.code = e.course_code
      WHERE e.term_id = ? AND e.exam_date IS NOT NULL AND (e.exam_slot IN ('A','B') OR e.exam_start IS NOT NULL AND e.exam_end IS NOT NULL)${mine.sql}
      ORDER BY datetime_start`).all(termId, ...mine.params) as ExamRow[];
  }
  return db
    .prepare(
      `SELECT e.course_code, c.name_th, c.name_en, e.datetime_start, e.datetime_end, e.slot, e.location
       FROM exams e
       JOIN courses c ON c.code = e.course_code
       WHERE e.term_id = ?${mine.sql}
       ORDER BY e.datetime_start`,
    )
    .all(termId, ...mine.params) as ExamRow[];
}

/**
 * The student's courses this term whose exam the university does NOT schedule:
 * the registrar prints "คณะจัดสอบเอง" (the faculty arranges it) instead of a date.
 * They have no row in `exams`, so without this list they would look exam-free.
 */
export function facultyArrangedExams(db: DB, termId: string, userId: string): Array<{ course_code: string; name_th: string; name_en: string | null; note: string }> {
  if (!hasCatalog(db, userId)) return [];
  if (usesSeparateSchedule(db, userId)) {
    const codes = termCourses(db, userId, termId);
    if (codes.length === 0) return [];
    const q = codes.map(() => "?").join(",");
    return db
      .prepare(`SELECT code AS course_code, name_th, name_en, 'โครงการภาคพิเศษจัดสอบเอง (ตารางสอบแยกจาก ม.ร.30)' AS note FROM courses WHERE code IN (${q}) ORDER BY code`)
      .all(...codes) as Array<{ course_code: string; name_th: string; name_en: string | null; note: string }>;
  }
  const mine = myCoursesFilter(db, userId, termId, "o.course_code");
  return db
    .prepare(
      `SELECT o.course_code, c.name_th, c.name_en, o.exam_note AS note
       FROM ${offeringTable(campusOf(db, userId))} o JOIN courses c ON c.code = o.course_code
       WHERE o.term_id = ? AND o.exam_date IS NULL AND o.exam_note IS NOT NULL${mine.sql}
       ORDER BY o.course_code`,
    )
    .all(termId, ...mine.params) as Array<{ course_code: string; name_th: string; name_en: string | null; note: string }>;
}

/**
 * A clash = two exams on the same date whose slots overlap.
 * Slots may be "A", "B", or "A,B" (a course occupying both slots that day).
 * Returns the set of exam indexes that are involved in any clash.
 */
export function findExamClashes(exams: ExamRow[]): Array<{ date: string; courses: string[] }> {
  const byDate = new Map<string, ExamRow[]>();
  for (const e of exams) {
    const date = e.datetime_start.slice(0, 10);
    (byDate.get(date) ?? byDate.set(date, []).get(date)!).push(e);
  }
  // Two printed finals clash when their periods overlap; an exam with no period (a date she
  // entered for a faculty-arranged exam) clashes by its hours, or with anything that day if it
  // has none.
  const hours = (e: ExamRow) => [e.datetime_start.slice(11, 16), e.datetime_end.slice(11, 16)] as const;
  const overlaps = (a: ExamRow, b: ExamRow) => {
    if (a.slot && b.slot) {
      const sa = new Set(a.slot.split(",").map((s) => s.trim()));
      return b.slot.split(",").map((s) => s.trim()).some((s) => s && sa.has(s));
    }
    const [a1, a2] = hours(a), [b1, b2] = hours(b);
    return a1 < b2 && b1 < a2;
  };
  const clashes: Array<{ date: string; courses: string[] }> = [];
  for (const [date, list] of byDate) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (overlaps(list[i], list[j])) clashes.push({ date, courses: [list[i].course_code, list[j].course_code] });
      }
    }
  }
  return clashes;
}

/** Her pending dated retake exams (retakeExams.ts), as exam rows for the clash check. */
function retakeExamRows(db: DB, userId: string, today: string): ExamRow[] {
  return pendingDatedRetakes(db, userId, today).map((r) => ({
    course_code: r.course_code, name_th: r.name_th, name_en: r.name_en,
    datetime_start: `${r.exam_date}T${r.start_time ?? "00:00"}:00+07:00`,
    datetime_end: `${r.exam_date}T${r.end_time ?? "23:59"}:00+07:00`,
    slot: null, location: null,
  }));
}

/** Her faculty-arranged exams that she has dated (myExams.ts), as exam rows for the clash check. */
function ownExamRows(db: DB, userId: string, termId: string): ExamRow[] {
  return myExams(db, userId, termId).filter((e) => e.own).map((e) => ({
    course_code: e.course_code, name_th: e.name_th, name_en: e.name_en,
    datetime_start: `${e.own!.date}T${e.own!.start ?? "00:00"}:00+07:00`, datetime_end: `${e.own!.date}T${e.own!.end ?? "23:59"}:00+07:00`,
    slot: null, location: null,
  }));
}

function dueFlashcardCount(db: DB, today: string, userId: string): number {
  return (
    db.prepare("SELECT COUNT(*) n FROM flashcards WHERE next_review_date <= ? AND user_id = ?").get(today, userId) as {
      n: number;
    }
  ).n;
}

// ---------- routes ----------
export function alreadyPassedCourseSet(db: DB, userId: string): Set<string> {
  const passed = new Set(passedCourses(db, userId));
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='retake_exams'").get()) {
    const retakePassed = db
      .prepare("SELECT course_code FROM retake_exams WHERE user_id = ? AND status = 'PASSED'")
      .all(userId) as { course_code: string }[];
    for (const row of retakePassed) passed.add(row.course_code);
  }
  return passed;
}

export function createApiRouter(db: DB): Router {
  const router = Router();

  // The Google Maps embed key, if the site has one (see env.googleMapsEmbedKey).
  router.get("/maps/config", (_req, res) => {
    res.json({ embedKey: env.googleMapsEmbedKey || null });
  });

  router.get("/today", (req, res) => {
    const userId = req.user!.id;
    const term = currentTermId(db);
    const today = bangkokToday();
    const weekday = bangkokWeekday();

    const allClasses = weekClasses(db, term, userId);
    const todayClasses = allClasses.filter((c) => c.weekday === weekday);

    // Her next exam: a booked e-Test before its course's final, a faculty-arranged exam she dated (myExams.ts), or a pending dated retake exam (retakeExams.ts).
    const upcoming = [
      ...myExams(db, userId, term, today)
        .filter((e) => e.next)
        .map((e) => ({
          course_code: e.course_code, name_th: e.name_th, name_en: e.name_en,
          date: e.next!.date, slot: e.next!.kind === "final" ? e.final?.slot ?? null : null,
          kind: e.next!.kind as "etesting" | "final" | "own" | "retake",
          start: e.next!.start, end: e.next!.end,
          seat: e.next!.kind === "etesting" ? null : e.seat,
          daysLeft: daysBetween(today, e.next!.date),
        })),
      ...pendingDatedRetakes(db, userId, today)
        .filter((r) => r.exam_date >= today)
        .map((r) => ({
          course_code: r.course_code, name_th: r.name_th, name_en: r.name_en,
          date: r.exam_date, slot: null as string | null, kind: "retake" as const,
          start: r.start_time, end: r.end_time, seat: r.seat,
          daysLeft: daysBetween(today, r.exam_date),
        })),
    ].sort((a, b) => a.daysLeft - b.daysLeft || (a.start ?? "").localeCompare(b.start ?? ""));
    const nextExam = upcoming[0] ?? null;

    const nextClasses = todayClasses.length === 0 ? nextClassDay(allClasses, weekday) : null;
    const shownClasses = todayClasses.length > 0 ? todayClasses : nextClasses?.classes ?? [];
    const study = studyToday(db, term, userId);
    const coursePrep = buildCoursePrepMap(
      db,
      userId,
      term,
      today,
      shownClasses.map((c) => c.course_code),
      study.tasks,
    );

    res.json({
      term,
      campus: campusOf(db, userId),
      lectureStatus: lectureStatus(db, term, campusOf(db, userId)),
      today,
      weekday,
      classes: todayClasses,
      // With no class today, the next day that has some: Today shows where to go next.
      nextClasses,
      nextExam: nextExam
        ? {
            course_code: nextExam.course_code,
            name_th: nextExam.name_th,
            name_en: nextExam.name_en,
            date: nextExam.date,
            slot: nextExam.slot,
            kind: nextExam.kind,
            start: nextExam.start,
            end: nextExam.end,
            seat: nextExam.seat,
            daysLeft: nextExam.daysLeft,
          }
        : null,
      dueFlashcards: dueFlashcardCount(db, today, userId),
      reminders: itemsForToday(db, userId, today),
      // How many courses the student chose for this term (0 = not chosen: the whole program shows).
      chosenCourses: termCourses(db, userId, term).length,
      canChooseCourses: hasCatalog(db, userId),
      studyToday: study,
      coursePrep,
    });
  });

  // --- the student's courses for the current term ---
  // `options` are the courses of their program that the university offers this
  // term (the registrar's record, term_offerings), with the registrar's note on
  // who may register; `chosen` is what they picked (empty = not chosen yet).
  router.get("/term-courses", (req, res) => {
    const userId = req.user!.id;
    const term = currentTermId(db);
    const creditLimit = parseTerm(term).kind === "S" ? CREDIT_LIMITS.summer : CREDIT_LIMITS.regular;
    const graduatingLimit = parseTerm(term).kind === "S" ? GRADUATING_SUMMER_MAX : GRADUATING_REGULAR_MAX;
    const registrationProfile = db.prepare("SELECT entry_year, program_id, trail_term_limits FROM user_profiles WHERE user_id = ?").get(userId) as { entry_year: string | null; program_id: string | null; trail_term_limits?: string | null } | undefined;
    const termLimits = readTermLimits(registrationProfile?.trail_term_limits, term);
    if (!hasCatalog(db, userId)) return res.json({ term, creditLimit, graduatingLimit, termLimits, chosen: [], options: [] });
    const campus = campusOf(db, userId);
    const warnings = (note?: string | null) => offeringWarnings(note, registrationProfile?.entry_year, registrationProfile?.program_id);
    const state = curriculumState(db, userId);
    if (state?.cohortSupported && !state.track) {
      return res.json({ term, creditLimit, graduatingLimit, termLimits, campus, chosen: termCourses(db,userId,term), chosenSections: termCourseSections(db,userId,term), options: [], groups: [],
        planningState: 'CHOOSE_TRACK', programmeId: state.programme.id, trackId: null,
        windows: termExamWindows(db,term,campus) });
    }
    const passedSet = alreadyPassedCourseSet(db, userId);
    const pendingProgramme = !state && isPendingVerificationProgramme(db, registrationProfile?.program_id);
    if (state || pendingProgramme || campus === "regional") {
      // Published teaching/exams are usable even when this student's degree rules are unverified.
      // Never label those offerings with a different cohort's curriculum or legacy BBA categories.
      const unsupported = (state && !state.cohortSupported) || pendingProgramme;
      const catalogue = unsupported ? null : curriculumCatalogue(db, userId);
      const offeringGroup = { id: 'CURRENT_OFFERINGS', category: 'OFFERED', name_th: 'วิชาที่เปิดสอนเทอมนี้', name_en: 'Courses offered this term' };
      const byCode = new Map(catalogue?.courses.map(course => [course.code, course]));
      const chosen = termCourses(db, userId, term);
      const chosenSections = termCourseSections(db, userId, term);
      const table = offeringTable(campus);
      const status = lectureStatus(db, term, campus);
      // Closed-registration faculties (Engineering via eng-regis.ru.ac.th, Nursing via iregis2s2.ru.ac.th/nurse_service,
      // IIS-RU via iis.ru.ac.th) and separate-schedule Special Programmes are not listed in central MR30.
      const separateSchedule = usesSeparateSchedule(db, userId);
      const sepStructure = separateSchedule && registrationProfile?.program_id ? programStructure(db, registrationProfile.program_id) : null;
      const profileFacultyId = state?.programme.facultyId
        ?? (registrationProfile?.program_id
          ? (db.prepare("SELECT faculty_id FROM programs WHERE id = ?").get(registrationProfile.program_id) as { faculty_id: string } | undefined)?.faculty_id ?? null
          : null);
      const facultyManaged = ((state?.programme.facultyId === "fac-eng" || state?.programme.facultyId === "fac-nurs" || state?.programme.facultyId === "fac-iis" || state?.programme.facultyId === "fac-finearts" || state?.programme.facultyId === "fac-opto") && !!catalogue) || separateSchedule;
      const sepPrefixCodes = separateSchedule && sepStructure?.coursePrefix
        ? (db.prepare("SELECT code FROM courses WHERE code LIKE ? AND catalogue_only = 0").all(`${sepStructure.coursePrefix}%`) as { code: string }[]).map(r => r.code)
        : [];
      const facultyExtraJson = JSON.stringify(catalogue && facultyManaged ? catalogue.courses.map(course => course.code) : sepPrefixCodes);
      const options = db.prepare(`WITH wanted_codes AS (
          SELECT course_code FROM ${table} WHERE term_id = ?
          UNION
          SELECT course_code FROM plan_items WHERE user_id = ? AND term_id = ? AND course_code IS NOT NULL
          UNION
          SELECT value AS course_code FROM json_each(?)
        )
        SELECT c.code, c.name_th, c.name_en, c.category, c.credits, c.catalogue_only,
          o.notes AS note, COALESCE(o.sessions, '[]') AS sessions, o.course_code AS offered_code
        FROM wanted_codes wc
        JOIN courses c ON c.code = wc.course_code
        LEFT JOIN ${table} o ON c.code = o.course_code AND o.term_id = ?
        ORDER BY c.code`).all(term, userId, term, facultyExtraJson, term) as { code: string; sessions: string; offered_code: string | null; catalogue_only: number }[];
      const exams = courseExams(db, term, options.map(o => o.code), campus);
      const readiness = getCourseReadinessIndex(db, userId, campus, term);
      // Current registrar offerings remain selectable even without degree-pool evidence.
      // Do not broaden the curriculum catalogue or relabel these as free electives.
      return res.json({ term, creditLimit, graduatingLimit, termLimits, campus, lectureStatus: status, facultyManaged, separateSchedule, facultyId: profileFacultyId, chosen, chosenSections, choiceGroups: courseChoiceGroups(db, userId), ...(state ? { planningState: unsupported ? 'UNSUPPORTED_COHORT' : 'READY', programmeId: state.programme.id, trackId: unsupported ? null : state.track?.id ?? null } : pendingProgramme ? { planningState: 'UNSUPPORTED_COHORT', programmeId: registrationProfile?.program_id ?? null, trackId: null } : {}), ...(catalogue ? { groups: catalogue.groups } : unsupported ? { groups: [offeringGroup] } : {}), options: options.filter(o => !catalogue || byCode.has(o.code) || chosen.includes(o.code) || o.catalogue_only === 1 && o.offered_code).map(({sessions, offered_code, catalogue_only, ...o}) => {
        let parsedSessions: Array<{ weekday: number | null; start: string | null; end: string | null; kind?: string | null }> = [];
        try { parsedSessions = JSON.parse(sessions); } catch { /* ok */ }
        const classes = separateSchedule ? "" : formatClassSessions(parsedSessions);
        const facultyCourse = facultyManaged && !offered_code && (byCode.has(o.code) || separateSchedule);
        const examInfo = separateSchedule
          ? { exam_date: null, exam_slot: null, exam_start: null, exam_end: null, exam_status: "faculty_arranged" as const, exam_note: "โครงการภาคพิเศษจัดตารางเรียน/สอบแยกจาก ม.ร.30", etesting: exams[o.code]?.etesting ?? false, etesting_essay: exams[o.code]?.etesting_essay ?? false }
          : exams[o.code];
        const directCat = catalogue ? byCode.get(o.code) : undefined;
        const equivTarget = catalogue && (!directCat || directCat.category === "FREE")
          ? conflictCodesFor(o.code).filter(t => t !== o.code).map(t => byCode.get(t)).find(t => t && t.category !== "FREE")
          : undefined;
        const resolvedCat = equivTarget
          ? { category: equivTarget.category, group_id: equivTarget.group_id, curriculum_groups: equivTarget.curriculum_groups, equivalent_to: equivTarget.code }
          : directCat;
        const row = { ...o, classes,
          note: separateSchedule ? null : (o as { note?: string | null }).note,
          registration_warnings: separateSchedule ? [] : warnings((o as { note?: string | null }).note),
          ...(state?.cohortSupported ? state.courses.get(o.code) : {}),
          ...(catalogue ? resolvedCat ?? { category: 'OTHER', group_id: null, curriculum_groups: [] } : {}), ...examInfo,
          ...(facultyCourse && !examInfo?.exam_date && !examInfo?.exam_note ? { exam_note: 'คณะจัดสอบเอง (ตารางเรียน/สอบประกาศแยกจาก ม.ร.30)' } : {}),
          ...(catalogue && !resolvedCat && catalogue_only === 1 && offered_code ? { degree_eligibility: 'unverified' } : {}),
          ...(unsupported ? { category: 'OFFERED', group_id: offeringGroup.id, curriculum_groups: [] } : {}),
          ...(!offered_code && !facultyCourse ? { category: 'UNLISTED', group_id: null, curriculum_groups: [] } : {}),
          offering_status: offered_code || facultyCourse ? "listed" : "not_listed",
          class_status: separateSchedule ? "unknown" : campus === "regional" && status !== "verified" ? "unverified" : classes ? "known" : sessions.includes("ไม่มีบรรยาย") ? "none" : "unknown",
        };
        return {
          ...row,
          ...courseReadinessFlags(readiness, o.code, row.category),
          ...(hasEquivalentInSet(o.code, passedSet) ? { already_passed: true } : {}),
        };
      }), windows: termExamWindows(db, term, campus) });
    }
    const programId = registrationProfile?.program_id ?? null;
    const parsedEntry = entryYearOf(registrationProfile?.entry_year);
    const entryYear = parsedEntry === null ? null : Number(parsedEntry);
    const majorPrefixes = programId && entryYear !== null && entryYear <= 64
      ? new Set(
          (db.prepare("SELECT course_code FROM program_courses WHERE program_id = ? AND category IN ('MAJOR_REQ', 'MAJOR_ELEC')").all(programId) as { course_code: string }[])
            .map((r) => r.course_code.slice(0, 3)),
        )
      : new Set<string>();
    const fallbackClassesByCode = new Map<string, string[]>();
    for (const row of db.prepare(
      "SELECT course_code, weekday, start_time, end_time, kind FROM class_sessions WHERE term_id = ? ORDER BY id",
    ).all(term) as { course_code: string; weekday: number; start_time: string; end_time: string; kind: string | null }[]) {
      let list = fallbackClassesByCode.get(row.course_code);
      if (!list) { list = []; fallbackClassesByCode.set(row.course_code, list); }
      list.push(`${row.weekday} ${row.start_time}-${row.end_time}|${row.kind ?? ""}`);
    }
    const options = db
      .prepare(
        `WITH offered_codes AS (
           SELECT course_code FROM term_offerings WHERE term_id = @term
           UNION
           SELECT course_code FROM class_sessions WHERE term_id = @term
           UNION
           SELECT course_code FROM exams WHERE term_id = @term
         )
         SELECT c.code, c.name_th, c.name_en, c.credits,
                COALESCE(pc.category, 'OTHER') AS category,
                CASE WHEN pc.course_code IS NULL THEN 1 ELSE 0 END AS outside_program,
                o.notes AS note,
                o.sessions AS offering_sessions
         FROM offered_codes oc
         JOIN courses c ON c.code = oc.course_code
         LEFT JOIN term_offerings o ON o.course_code = c.code AND o.term_id = @term
         LEFT JOIN program_courses pc ON pc.course_code = c.code AND pc.program_id = @programId
         ORDER BY c.code`,
      )
      .all({ term, programId }) as { code: string; name_th: string; name_en: string | null; credits: number; category: string; note: string | null; offering_sessions: string | null; outside_program: number }[];
    // Each course's final and whether it can be taken early by e-Testing, and the term's windows,
    // so the picker can show how the exams of what she ticks fall (components/ExamFit.tsx).
    const exams = courseExams(db, term, options.map((o) => o.code), campus);
    const readiness = getCourseReadinessIndex(db, userId, campus, term);
    const programCatByCode = new Map<string, string>();
    if (programId) {
      for (const r of db.prepare("SELECT course_code, category FROM program_courses WHERE program_id = ?").all(programId) as { course_code: string; category: string }[]) {
        if (!programCatByCode.has(r.course_code) || r.category !== "FREE") {
          programCatByCode.set(r.course_code, r.category);
        }
      }
    }
    res.json({ term, creditLimit, graduatingLimit, termLimits, campus, lectureStatus: lectureStatus(db, term, campus), chosen: termCourses(db, userId, term), chosenSections: termCourseSections(db, userId, term), choiceGroups: courseChoiceGroups(db, userId), options: options.map(({ offering_sessions, outside_program, ...o }) => {
      let classes: string | null = fallbackClassesByCode.get(o.code)?.join(";") ?? null;
      if (offering_sessions) {
        try {
          const formatted = formatClassSessions(JSON.parse(offering_sessions));
          if (formatted) classes = formatted;
        } catch { /* fallback */ }
      }
      const equivMatch = outside_program && programId
        ? conflictCodesFor(o.code)
            .filter((target) => target !== o.code)
            .map((target) => ({ target, cat: programCatByCode.get(target) }))
            .find((m): m is { target: string; cat: string } =>
              !!m.cat && m.cat !== "FREE" && !shouldDrop2565Course(programId, entryYear, m.target, m.cat, new Set()),
            )
        : undefined;
      const legacyCategory = equivMatch?.cat ?? (outside_program && programId && entryYear !== null && entryYear <= 64
        ? classifyPre2565LegacyCourse(programId, o.code, majorPrefixes)
        : null);
      const category = legacyCategory ?? o.category;
      const unverified = outside_program && !legacyCategory;
      return {
        ...o,
        category,
        ...(equivMatch ? { equivalent_to: equivMatch.target } : {}),
        classes,
        ...exams[o.code],
        ...(unverified ? { degree_eligibility: 'unverified' as const } : {}),
        class_status: classes ? 'known' : offering_sessions?.includes('ไม่มีบรรยาย') ? 'none' : 'unknown',
        registration_warnings: warnings((o as { note?: string | null }).note),
        ...courseReadinessFlags(readiness, o.code, category),
        ...(hasEquivalentInSet(o.code, passedSet) ? { already_passed: true } : {}),
      };
    }), windows: termExamWindows(db, term, campus) });
  });

  // Replace the student's courses for the current term. Placeholders in the plan are kept.
  router.put("/term-courses", (req, res) => {
    const userId = req.user!.id;
    const term = currentTermId(db);
    const creditLimit = parseTerm(term).kind === "S" ? CREDIT_LIMITS.summer : CREDIT_LIMITS.regular;
    const codes = req.body?.codes;
    if (!Array.isArray(codes) || codes.length > 40 || !codes.every((c) => typeof c === "string" && /^[A-Z]{3}\d{4}$/.test(c))) {
      return res.status(400).json({ error: "รายการวิชาไม่ถูกต้อง", code: "BAD_COURSES" });
    }
    const wanted = [...new Set(codes as string[])];
    const known = new Set(
      (db.prepare(`SELECT code FROM courses WHERE code IN (${wanted.map(() => "?").join(",") || "''"})`).all(...wanted) as { code: string }[]).map((r) => r.code),
    );
    if (wanted.some((c) => !known.has(c))) return res.status(400).json({ error: "ไม่พบบางวิชา", code: "BAD_COURSES" });
    const BLOCKING_REASONS = new Set([
      "เลือกแผนการเรียนก่อน",
      "ยังไม่ได้ตรวจสอบข้อกำหนดหลักสูตรสำหรับปีที่คุณเข้าศึกษา ประวัติวิชาที่ผ่านยังบันทึกได้",
      "ยังไม่มีรายวิชานี้ในประกาศเปิดสอนของส่วนที่เลือก",
      "บันทึกว่าผ่านวิชานี้แล้ว",
    ]);
    const registrationIssues = validateRegistration(db, userId, wanted);
    const blockingIssues: { code: string; reasons: string[] }[] = [];
    const warnings: { code: string; reasons: string[]; kind: "credit_limit" | "eligibility" }[] = [];
    for (const issue of registrationIssues) {
      if (issue.kind === "credit_limit") {
        warnings.push({ ...issue, kind: "credit_limit" });
        continue;
      }
      const blocking = issue.reasons.filter((r) => BLOCKING_REASONS.has(r));
      const advisory = issue.reasons.filter((r) => !BLOCKING_REASONS.has(r));
      if (blocking.length) blockingIssues.push({ code: issue.code, reasons: blocking });
      if (advisory.length) warnings.push({ code: issue.code, reasons: advisory, kind: "eligibility" });
    }
    const regProfile = db.prepare("SELECT program_id, university_id FROM user_profiles WHERE user_id = ?").get(userId) as { program_id: string | null; university_id: string | null } | undefined;
    const hasCurriculumRules = !!regProfile?.program_id && (!regProfile.university_id || regProfile.university_id === "ru") &&
      (!!db.prepare("SELECT 1 FROM curriculum_programs WHERE program_id = ?").get(regProfile.program_id) || isPendingVerificationProgramme(db, regProfile.program_id));
    if (hasCurriculumRules && blockingIssues.length) {
      return res.status(400).json({ error: blockingIssues.map(i => `${i.code ? i.code + ': ' : ''}${i.reasons.join(' · ')}`).join('\n'), code: "CURRICULUM_ELIGIBILITY", issues: blockingIssues });
    }
    if (!db.prepare("SELECT 1 FROM plan_terms WHERE term_id = ?").get(term)) {
      return res.status(400).json({ error: "ยังไม่มีข้อมูลภาคเรียนนี้", code: "NO_TERM" });
    }
    const rawSections = req.body?.sections;
    const hasExplicitSections = rawSections !== undefined && rawSections !== null && typeof rawSections === "object" && !Array.isArray(rawSections);
    const existingSections = hasExplicitSections ? {} : termCourseSections(db, userId, term);
    const sectionFor = (code: string): string | null => {
      if (hasExplicitSections) {
        const val = (rawSections as Record<string, unknown>)[code];
        if (typeof val === "string") {
          const trimmed = val.trim();
          if (trimmed.length > 0 && trimmed.length <= 24) return trimmed;
        }
        return null;
      }
      return existingSections[code] ?? null;
    };
    const tx = db.transaction(() => {
      db.prepare("DELETE FROM plan_items WHERE user_id = ? AND term_id = ? AND course_code IS NOT NULL").run(userId, term);
      const ins = db.prepare("INSERT INTO plan_items (user_id, term_id, course_code, section) VALUES (?, ?, ?, ?)");
      for (const c of wanted) ins.run(userId, term, c, sectionFor(c));
    });
    tx();
    res.json({ term, creditLimit, chosen: termCourses(db, userId, term), chosenSections: termCourseSections(db, userId, term), warnings });
  });

  router.get("/schedule/week", (req, res) => {
    const userId = req.user!.id;
    const term = currentTermId(db);
    // `chosen` lets the screen tell "pick your courses first" from "no class this week".
    const campus = campusOf(db, userId);
    const separateSchedule = usesSeparateSchedule(db, userId);
    const classes = weekClasses(db, term, userId);
    const noScheduled = separateSchedule ? [] : noScheduledLectures(db, userId, term, campus);
    const chosenCodes = termCourses(db, userId, term);
    const shownCodes = new Set([
      ...classes.map((c) => c.course_code),
      ...noScheduled.map((c) => c.course_code),
    ]);
    const unscheduledCodes = hasCatalog(db, userId)
      ? chosenCodes.filter((code) => !shownCodes.has(code))
      : [];
    const unscheduledCourses = unscheduledCodes.length > 0
      ? (db.prepare(`SELECT code AS course_code, name_th, name_en FROM courses WHERE code IN (${unscheduledCodes.map(() => "?").join(",")}) ORDER BY code`).all(...unscheduledCodes) as { course_code: string; name_th: string; name_en: string | null }[])
      : [];
    const today = bangkokToday();
    const study = studyToday(db, term, userId);
    const coursePrep = buildCoursePrepMap(
      db,
      userId,
      term,
      today,
      classes.map((c) => c.course_code),
      study.tasks,
    );
    res.json({
      term,
      campus,
      separateSchedule,
      lectureStatus: lectureStatus(db, term, campus),
      classes,
      noScheduledLectures: noScheduled,
      unscheduledCourses,
      chosen: chosenCodes.length > 0,
      coursePrep,
    });
  });

  router.get("/calendar", (req, res) => {
    const userId = req.user!.id;
    const month = (req.query.month as string) || bangkokToday().slice(0, 7);
    const term = currentTermId(db);

    const year = Number(month.slice(0, 4));
    const mon = Number(month.slice(5, 7));
    const firstDay = `${month}-01`;
    const lastDay = new Date(Date.UTC(year, mon, 0)).toISOString().slice(0, 10);

    const classes = weekClasses(db, term, userId);
    // Her faculty-arranged exams that she dated count as exams on the calendar too.
    const exams = [...termExams(db, term, userId), ...ownExamRows(db, userId, term)];

    // term date boundaries: classes run from start_date to day before first exam
    const campus = campusOf(db, userId);
    const windows = termExamWindows(db, term, campus);
    const termStart = windows.term_start;
    // Classes stop at the registrar's finals, not at a date she entered for a faculty exam.
    const printed = exams.filter((e) => e.slot !== null).sort((a, b) => a.datetime_start.localeCompare(b.datetime_start));
    const firstExamDate = printed.length > 0 ? printed[0].datetime_start.slice(0, 10) : null;

    type CalEvent = {
      type: "class" | "exam" | "task" | "etesting" | "etbooked" | "reminder" | "todo" | "event";
      /** For "etesting": a registration day, or a day the central centre tests. */
      etesting_kind?: "registration" | "testing";
      course_code: string;
      name_th: string;
      name_en: string | null;
      start_time?: string;
      end_time?: string;
      room?: string | null;
      section?: string | null;
      slot?: string | null;
      location?: string | null;
      task_type?: string;
      description?: string;
      done?: boolean;
      note?: string | null;
      event_id?: number;
      reminder_id?: number;
      repeat?: string;
    };

    const events: Record<string, CalEvent[]> = {};
    function push(date: string, ev: CalEvent) {
      (events[date] ??= []).push(ev);
    }

    // map weekday-based classes to actual dates in the month (only within term)
    const d = new Date(`${firstDay}T00:00:00Z`);
    while (d.toISOString().slice(0, 10) <= lastDay) {
      const iso = d.toISOString().slice(0, 10);
      if (termStart && iso < termStart) { d.setUTCDate(d.getUTCDate() + 1); continue; }
      if (firstExamDate && iso >= firstExamDate) { d.setUTCDate(d.getUTCDate() + 1); continue; }
      const wd = d.getUTCDay() === 0 ? 7 : d.getUTCDay(); // 1=Mon..7=Sun
      for (const c of classes) {
        if (c.weekday === wd) {
          push(iso, {
            type: "class",
            course_code: c.course_code,
            name_th: c.name_th,
            name_en: c.name_en,
            start_time: c.start_time,
            end_time: c.end_time,
            room: c.room,
            ...(c.section ? { section: c.section } : {}),
          });
        }
      }
      d.setUTCDate(d.getUTCDate() + 1);
    }

    // exams in this month
    for (const e of exams) {
      const eDate = e.datetime_start.slice(0, 10);
      if (eDate >= firstDay && eDate <= lastDay) {
        push(eDate, {
          type: "exam",
          course_code: e.course_code,
          name_th: e.name_th,
          name_en: e.name_en,
          start_time: e.datetime_start.slice(11, 16),
          end_time: e.datetime_end.slice(11, 16),
          slot: e.slot,
          location: e.location,
        });
      }
    }

    // study tasks in this month (from active plan)
    const plan = db
      .prepare("SELECT id FROM study_plans WHERE status = 'active' AND user_id = ? ORDER BY id DESC LIMIT 1")
      .get(userId) as { id: number } | undefined;
    if (plan) {
      // Only for courses she still takes this term: a dropped course's reading is not hers any more.
      const taking = myCoursesFilter(db, userId, currentTermId(db), "st.course_code");
      const tasks = db
        .prepare(
          `SELECT st.course_code, c.name_th, c.name_en, st.date, st.task_type, st.description, st.done
           FROM study_tasks st
           JOIN courses c ON c.code = st.course_code
           WHERE st.plan_id = ? AND st.date >= ? AND st.date <= ?${taking.sql}
           ORDER BY st.sort_order`,
        )
        .all(plan.id, firstDay, lastDay, ...taking.params) as Array<{
        course_code: string;
        name_th: string;
        name_en: string | null;
        date: string;
        task_type: string;
        description: string;
        done: number;
      }>;
      for (const t of tasks) {
        push(t.date, {
          type: "task",
          course_code: t.course_code,
          name_th: t.name_th,
          name_en: t.name_en,
          task_type: t.task_type,
          description: t.description,
          done: t.done === 1,
        });
      }
    }

    // e-Testing (etesting_schedule, migrations 019 + 040), for Ramkhamhaeng students: every term's
    // registration days, and the days the central centre tests, skipping the days it is closed.
    // Marked as e-Testing, never as an exam: a student sits one only if she registers for it.
    // Hours as the announcement prints them: three periods on weekdays (09:00–17:30), four at
    // weekends (09:00–20:30).
    const ru = (db.prepare("SELECT university_id FROM user_profiles WHERE user_id = ?").get(userId) as { university_id: string | null } | undefined)?.university_id === "ru";
    const schedules = !ru ? [] : db.prepare(
      `SELECT registration_start, registration_end, registration_opens, exam_start, exam_end, central_closed, regional_dates FROM etesting_schedule
       WHERE (registration_start <= ? AND registration_end >= ?) OR (exam_start <= ? AND exam_end >= ?) OR EXISTS (SELECT 1 FROM json_each(COALESCE(regional_dates, '[]')) WHERE value >= ? AND value <= ?)`,
    ).all(lastDay, firstDay, lastDay, firstDay, firstDay, lastDay) as
      { registration_start: string; registration_end: string; registration_opens: string | null; exam_start: string; exam_end: string; central_closed: string | null; regional_dates: string | null }[];
    for (const et of schedules) {
      const eachDay = (from: string, to: string, f: (iso: string, weekday: number) => void) => {
        const a = from < firstDay ? firstDay : from, b = to > lastDay ? lastDay : to;
        for (const d = new Date(`${a}T00:00:00Z`), end = new Date(`${b}T00:00:00Z`); d <= end; d.setUTCDate(d.getUTCDate() + 1)) f(d.toISOString().slice(0, 10), d.getUTCDay());
      };
      eachDay(et.registration_start, et.registration_end, (iso) => push(iso, {
        type: "etesting", etesting_kind: "registration", course_code: "",
        name_th: "ลงทะเบียนสอบ e-Testing (E-SERVICE)", name_en: "e-Testing registration (E-SERVICE)",
        ...(iso === et.registration_start && et.registration_opens ? { start_time: et.registration_opens } : {}),
      }));
      for (const iso of testingDays(et, campus).filter(d => d >= firstDay && d <= lastDay)) {
        const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay();
        const weekend = weekday === 0 || weekday === 6;
        push(iso, { type: "etesting", etesting_kind: "testing", course_code: "", name_th: "ช่วงสอบ e-Testing", name_en: "e-Testing exam period", description: weekend ? "09:00–20:30" : "09:00–17:30" });
      }
    }

    // Her own e-Testing bookings (etestingBookings.ts): the course, the day and the period she chose.
    // Marked apart from the window above ("etbooked"): this one she has registered and paid for.
    // Only for a course she is still registered in that term: one she dropped is not shown.
    if (ru) {
      const booked = db.prepare(
        `SELECT b.course_code, b.date, b.period, b.centre, b.location, b.status, c.name_th, c.name_en FROM etesting_bookings b
         JOIN plan_items pi ON pi.user_id = b.user_id AND pi.term_id = b.term_id AND pi.course_code = b.course_code
         LEFT JOIN courses c ON c.code = b.course_code WHERE b.user_id = ? AND b.date BETWEEN ? AND ?`,
      ).all(userId, firstDay, lastDay) as { course_code: string; date: string; period: 1 | 2 | 3 | 4; centre: string; location: string | null; status: string; name_th: string | null; name_en: string | null }[];
      for (const b of booked) {
        const centreLabel = b.centre === "central" ? "หัวหมาก (Hua Mak)" : "ศูนย์ส่วนภูมิภาค (regional centre)";
        push(b.date, {
          type: "etbooked", course_code: b.course_code, name_th: b.name_th ?? b.course_code, name_en: b.name_en,
          start_time: ETESTING_PERIODS[b.period][0], end_time: ETESTING_PERIODS[b.period][1],
          location: b.location ? `${centreLabel} · ${b.location}` : centreLabel,
        });
      }
    }

    // the student's reminders, to-dos and events (repeating ones are expanded per day)
    for (const [date, list] of Object.entries(occurrencesInRange(db, userId, firstDay, lastDay))) {
      for (const o of list) {
        push(date, {
          type: o.kind,
          course_code: "",
          name_th: o.title,
          name_en: null,
          start_time: o.time ?? undefined,
          end_time: o.end_time ?? undefined,
          note: o.note,
          description: o.course_code ?? undefined,
          done: o.done,
          reminder_id: o.id,
          repeat: o.repeat,
        });
      }
    }

    // Within a day: earliest first; things with no time go last.
    for (const list of Object.values(events)) {
      list.sort((a, b) => (a.start_time ?? "99:99").localeCompare(b.start_time ?? "99:99"));
    }

    const today = bangkokToday();
    const coursePrep = buildCoursePrepMap(
      db,
      userId,
      term,
      today,
      classes.map((c) => c.course_code),
      studyToday(db, term, userId).tasks,
    );

    res.json({ month, term, campus, lectureStatus: lectureStatus(db, term, campus), today, events, coursePrep });
  });

  router.get("/exams", (req, res) => {
    const userId = req.user!.id;
    const term = currentTermId(db);
    const today = bangkokToday();
    const exams = termExams(db, term, userId).map((e) => ({
      course_code: e.course_code,
      name_th: e.name_th,
      name_en: e.name_en,
      date: e.datetime_start.slice(0, 10),
      start: e.datetime_start,
      end: e.datetime_end,
      slot: e.slot,
      location: e.location,
      daysLeft: daysBetween(today, e.datetime_start.slice(0, 10)),
    }));
    // `chosen` lets the screen tell "pick your courses first" from "no exam".
    const chosen = termCourses(db, userId, term).length > 0;
    const retakes = listRetakeExams(db, userId, today);
    const retakeRows = retakeExamRows(db, userId, today);
    const mine = myExams(db, userId, term, today);
    // Courses already passed via e-Testing do not need to sit the regular final, so exclude them from final clash checks.
    const passedEtesting = new Set(mine.filter((m) => m.booking?.status === "PASSED").map((m) => m.course_code));
    const activeTermExams = chosen ? termExams(db, term, userId).filter((e) => !passedEtesting.has(e.course_code)) : [];
    const activeOwnExams = chosen ? ownExamRows(db, userId, term).filter((e) => !passedEtesting.has(e.course_code)) : [];
    res.json({
      term, today, campus: campusOf(db, userId), exams, chosen,
      clashes: chosen || retakeRows.length > 0 ? findExamClashes([...activeTermExams, ...activeOwnExams, ...retakeRows]) : [],
      facultyArranged: facultyArrangedExams(db, term, userId),
      // Her e-Testing bookings, the dates she entered and her seats, by course (myExams.ts).
      mine,
      // Dedicated retake exam tracking (retakeExams.ts).
      retakes,
    });
  });

  // ── Custom events CRUD ──
  // ── Fee structure + cost calculator ──
  type CostCampus = "central" | "regional";
  const COST_RATES: Record<
    CostCampus,
    Record<
      "regular" | "predegree",
      {
        creditFee: number;
        termMaintenance: number;
        itFee: number;
        examFeePerCourse: number;
        etestingFeePerCourse: number;
        retakeMaintenance: number;
        retakeCreditFee: number;
        retakeExamFeePerCourse: number;
        enrollmentFees: number;
      }
    >
  > = {
    central: {
      regular: {
        creditFee: 25,
        termMaintenance: 800,
        itFee: 100,
        examFeePerCourse: 0,
        etestingFeePerCourse: 200,
        retakeMaintenance: 200,
        retakeCreditFee: 25,
        retakeExamFeePerCourse: 0,
        enrollmentFees: 2300,
      },
      predegree: {
        // Official RU 2/2569 Central Pre-degree announcement (regis.ru.ac.th/document/20260924_center.pdf p.7):
        // 50 THB/cr, 500 THB regular maintenance (300 summer), 100 THB IT, 800+500+100=1,400 THB enrollment; retake 200 + 50/cr.
        creditFee: 50,
        termMaintenance: 500,
        itFee: 100,
        examFeePerCourse: 0,
        etestingFeePerCourse: 200,
        retakeMaintenance: 200,
        retakeCreditFee: 50,
        retakeExamFeePerCourse: 0,
        enrollmentFees: 1400,
      },
    },
    regional: {
      regular: {
        creditFee: 50,
        termMaintenance: 600,
        itFee: 100,
        examFeePerCourse: 60,
        etestingFeePerCourse: 300,
        retakeMaintenance: 0,
        retakeCreditFee: 25,
        retakeExamFeePerCourse: 60,
        enrollmentFees: 1700,
      },
      predegree: {
        // Official RU Regional Pre-degree schedule (S68PV manual p.20 & ru.ac.th):
        // 50 THB/cr, 300 THB regular maintenance (200 summer), 100 THB IT, 60/course exam, 800+400+100=1,300 THB enrollment.
        creditFee: 50,
        termMaintenance: 300,
        itFee: 100,
        examFeePerCourse: 60,
        etestingFeePerCourse: 300,
        retakeMaintenance: 0,
        retakeCreditFee: 25,
        retakeExamFeePerCourse: 60,
        enrollmentFees: 1300,
      },
    },
  };

  router.get("/fees", (_req, res) => {
    const fees = db.prepare("SELECT * FROM fee_structure ORDER BY category, campus").all();
    res.json(fees);
  });

  router.get("/cost-estimate", (req, res) => {
    const userId = req.user!.id;
    const campus = (req.query.campus as string) ?? campusOf(db, userId);
    const isPredegree = req.query.predegree === "1" || req.query.predegree === "true";
    const resolvedCampus: CostCampus = campus === "regional" ? "regional" : "central";
    const rates = COST_RATES[resolvedCampus][isPredegree ? "predegree" : "regular"];

    const numCourses = Number(req.query.courses ?? 7);
    const numEtesting = Number(req.query.etesting ?? 0);
    const creditsPerCourse = Number(req.query.credits_per_course ?? 3);
    const pendingRetakes = pendingRetakeSummary(db, userId);
    const explicitRetake = req.query.retake !== undefined;
    const numRetake = explicitRetake ? Number(req.query.retake) : pendingRetakes.count;
    const retakeCredits = !explicitRetake && pendingRetakes.count > 0 ? pendingRetakes.credits : numRetake * creditsPerCourse;

    const totalCredits = numCourses * creditsPerCourse;
    const examFee = rates.examFeePerCourse * numCourses;
    const etestingFee = numEtesting * rates.etestingFeePerCourse;
    // Official RU retake fees: Central Regular = ฿200 + ฿25/cr (Pre-degree ฿200 + ฿50/cr); Regional = ฿25/cr + ฿60/course (S68PV manual p.18).
    const retakeFee = numRetake > 0
      ? rates.retakeMaintenance + retakeCredits * rates.retakeCreditFee + numRetake * rates.retakeExamFeePerCourse
      : 0;

    const semesterCost = totalCredits * rates.creditFee + rates.termMaintenance + rates.itFee + examFee + etestingFee + retakeFee;

    const profileRow = db.prepare("SELECT program_id FROM user_profiles WHERE user_id = ?").get(userId) as
      { program_id: string | null } | undefined;
    const programId = profileRow?.program_id;
    const curriculum = curriculumState(db, userId);
    const pendingProgramme = !curriculum && isPendingVerificationProgramme(db, programId);
    let requiredCredits = 132;
    if (curriculum) {
      requiredCredits = curriculum.resolved
        ? [...curriculum.resolved.leaves, ...curriculum.resolved.pending].reduce((sum, requirement) => sum + requirement.credits, 0)
        : curriculum.programme.totalCredits;
    } else if (programId) {
      const req2 = db.prepare("SELECT SUM(required_credits) AS total FROM program_credit_requirements WHERE program_id = ?")
        .get(programId) as { total: number | null } | undefined;
      if (req2?.total) requiredCredits = req2.total;
      else if (pendingProgramme) {
        const progRow = db.prepare("SELECT total_credits FROM programs WHERE id = ?").get(programId) as { total_credits: number } | undefined;
        if (progRow?.total_credits) requiredCredits = progRow.total_credits;
      }
    }

    const targetYearsRow = db.prepare("SELECT target_years FROM user_profiles WHERE user_id = ?").get(userId) as
      { target_years: number | null } | undefined;
    const targetYears = targetYearsRow?.target_years ?? 4;
    const totalTerms = targetYears * 2;
    const totalProjection = rates.enrollmentFees + totalTerms * (rates.termMaintenance + rates.itFee);
    const projectionUnavailable = (curriculum && !curriculum.cohortSupported) || pendingProgramme;

    res.json({
      campus,
      predegree: isPredegree,
      rates: {
        credit_fee: rates.creditFee,
        exam_fee: rates.examFeePerCourse,
        etesting_fee: rates.etestingFeePerCourse,
        retake_maintenance: rates.retakeMaintenance,
        retake_credit_fee: rates.retakeCreditFee,
        retake_exam_fee: rates.retakeExamFeePerCourse,
      },
      pending_retakes: pendingRetakes.count,
      semester: {
        courses: numCourses,
        credits: totalCredits,
        credit_fee: totalCredits * rates.creditFee,
        maintenance: rates.termMaintenance,
        it_fee: rates.itFee,
        exam_fee: examFee,
        etesting_fee: etestingFee,
        retake_courses: numRetake,
        retake_credits: retakeCredits,
        retake_fee: retakeFee,
        total: semesterCost,
      },
      projection_unavailable_reason: projectionUnavailable ? "UNSUPPORTED_COHORT" : null,
      projection: projectionUnavailable ? null : {
        required_credits: requiredCredits,
        target_years: targetYears,
        total_terms: totalTerms,
        enrollment_fees: rates.enrollmentFees,
        term_fees_total: totalTerms * (rates.termMaintenance + rates.itFee),
        total_estimate: totalProjection,
      },
    });
  });

  return router;
}
