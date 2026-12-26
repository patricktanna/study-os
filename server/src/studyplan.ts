/**
 * Phase 3: Study planner — backward scheduling from exam dates.
 * Algorithm: reserve last 7 days before each exam for review/mock only,
 * distribute reading across earlier days weighted by chapter weakness.
 * 20% buffer kept unscheduled. Auto-reschedule on missed tasks.
 */
import { Router } from "express";
import type { DB } from "./db.js";
import { bangkokToday, daysBetween, addDaysISO, getSetting, setSetting, hasCatalog, currentTermId } from "./api.js";
import { campusOf } from "./curriculum/service.js";
import { myExams, type ExamKind } from "./myExams.js";
import { pendingDatedRetakes } from "./retakeExams.js";
import { occurrencesInRange } from "./reminders.js";
import { lookupOnDemand, previousOnDemandTerm } from "./onDemand.js";

// ---- types ----

export type PlanScope = "all" | "retake" | "regular";
export type CoursePacing = "mix" | "block" | "sequential";

type PlanSettings = {
  weekday_hours: number;
  weekend_hours: number;
  reading_speed: number; // pages/hour
  blocked_dates: string[]; // YYYY-MM-DD[]
  /** Hours on a long day: one with LONG_DAY_HOURS or more of her own timed events (a work shift). */
  workday_hours: number;
  /** Preferred start time (HH:MM) for Mon–Fri study sessions in exported calendar (.ics). */
  weekday_start: string;
  /** Preferred start time (HH:MM) for Sat–Sun study sessions in exported calendar (.ics). */
  weekend_start: string;
  /** Average minutes per recorded lecture video (default 60). */
  lecture_minutes: number;
  /** Maximum recorded lecture tapes per day (0 = no cap beyond daily hours). */
  max_lectures_per_day: number;
  /** ISO weekdays the student studies (1 = Mon .. 7 = Sun). Optional for backwards-compatible callers. */
  study_days?: number[];
  /** Optional per-ISO-weekday ("1".."7") study hours (0..16), overriding weekday_hours/weekend_hours. */
  day_hours?: Record<string, number>;
  /** Optional per-ISO-weekday ("1".."7") preferred start time (HH:MM) for .ics export. */
  day_starts?: Record<string, string>;
  /** Which upcoming exams to schedule: all, retake only, or current-term regular only. */
  plan_scope?: PlanScope;
  /** How courses are paced across days: daily round-robin ('mix'), N-day blocks ('block'), or one at a time ('sequential'). */
  course_pacing?: CoursePacing;
  /** Number of study days per course block when course_pacing === 'block' (default 3). */
  block_days?: number;
  /** Optional preferred course order (course codes) for block/sequential focus. */
  course_order?: string[];
  /** True when the user explicitly saved different weekday vs weekend hours (not untouched defaults). */
  has_custom_split?: boolean;
};
/** Her own events adding up to this many hours make a "long day" (owner 2026-11-15: a working student's shift days). */
export const LONG_DAY_HOURS = 6;
/** A mock exam is about as long as a final's period (A 09:30-12:00: two and a half hours). */
const MOCK_MINUTES = 150;

type ChapterInfo = {
  id: number;
  course_code: string;
  name: string;
  sort_order: number;
  page_count: number;
  mastery: number; // 0-100, from chapter_mastery or 0 if unknown
};

type CourseExam = {
  course_code: string;
  name_th: string;
  name_en: string | null;
  exam_date: string; // YYYY-MM-DD: the next exam to prepare for (myExams.ts or pending retake)
  exam_kind: ExamKind | "retake"; // a booked e-Test, the final, a date she entered, or a retake exam
  chapters: ChapterInfo[];
  total_pages: number;
  lecture_count: number;
  ondemand_lectures: number | null;
  ondemand_term: string | null;
};

type TaskInsert = {
  course_code: string;
  date: string;
  task_type: "read" | "quiz" | "review" | "mock";
  chapter_id: number | null;
  lecture_no?: number | null;
  description: string;
  page_start: number | null;
  page_end: number | null;
  minutes: number;
  sort_order: number;
};

// ---- helpers ----

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ALL_STUDY_DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

function parsePlanScope(raw: unknown): PlanScope | null {
  return raw === "all" || raw === "retake" || raw === "regular" ? raw : null;
}

function parseCoursePacing(raw: unknown): CoursePacing | null {
  return raw === "mix" || raw === "block" || raw === "sequential" ? raw : null;
}

function parseBlockDays(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 14 ? n : null;
}

function parseCourseOrder(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const code = item.trim().toUpperCase();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    out.push(code);
    if (out.length >= 50) break;
  }
  return out;
}

function planScopeFromSettingsJson(settingsJson: string | null): PlanScope {
  if (!settingsJson) return "all";
  try {
    const parsed = JSON.parse(settingsJson) as { plan_scope?: unknown };
    return parsePlanScope(parsed.plan_scope) ?? "all";
  } catch {
    return "all";
  }
}

function parseStudyDays(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) return null;
  const set = new Set<number>();
  for (const item of raw) {
    const n = Number(item);
    if (Number.isInteger(n) && n >= 1 && n <= 7) set.add(n);
  }
  return [...set].sort((a, b) => a - b);
}

function parseDayHours(raw: unknown): Record<string, number> | null {
  if (raw === null) return {};
  if (typeof raw !== "object" || Array.isArray(raw)) return null;
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length === 0) return {};
  const out: Record<string, number> = {};
  for (let d = 1; d <= 7; d++) {
    const key = String(d);
    if (!Object.prototype.hasOwnProperty.call(raw, key)) continue;
    const n = Number((raw as Record<string, unknown>)[key]);
    if (Number.isFinite(n) && n >= 0 && n <= 16) {
      out[key] = Math.round(n * 100) / 100;
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

function parseDayStarts(raw: unknown): Record<string, string> | null {
  if (raw === null) return {};
  if (typeof raw !== "object" || Array.isArray(raw)) return null;
  const entries = Object.entries(raw as Record<string, unknown>);
  if (entries.length === 0) return {};
  const out: Record<string, string> = {};
  for (let d = 1; d <= 7; d++) {
    const key = String(d);
    const val = (raw as Record<string, unknown>)[key];
    if (typeof val === "string" && TIME_RE.test(val)) {
      out[key] = val;
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

function getSettings(db: DB, userId: string): PlanSettings {
  const weekdayStart = getSetting(db, "sp_weekday_start", "19:00", userId);
  const weekendStart = getSetting(db, "sp_weekend_start", "09:00", userId);
  const weekdayHoursStr = getSetting(db, "sp_weekday_hours", "", userId);
  const weekendHoursStr = getSetting(db, "sp_weekend_hours", "", userId);
  const weekdayHoursRaw = Number(weekdayHoursStr || "2");
  const weekendHoursRaw = Number(weekendHoursStr || "5");
  const readingSpeedRaw = Number(getSetting(db, "sp_reading_speed", "10", userId));
  const workdayHoursRaw = Number(getSetting(db, "sp_workday_hours", "1", userId));
  const lectureMinutesRaw = Number(getSetting(db, "sp_lecture_minutes", "60", userId));
  const maxLecturesRaw = Number(getSetting(db, "sp_max_lectures_per_day", "0", userId));
  let blockedDates: string[] = [];
  try {
    const parsed = JSON.parse(getSetting(db, "sp_blocked_dates", "[]", userId)) as unknown;
    if (Array.isArray(parsed)) blockedDates = parsed.filter((d): d is string => typeof d === "string");
  } catch { /* ignore malformed blocked_dates */ }

  const weekdayHours = Number.isFinite(weekdayHoursRaw) && weekdayHoursRaw >= 0 && weekdayHoursRaw <= 12 ? weekdayHoursRaw : 2;
  const weekendHours = Number.isFinite(weekendHoursRaw) && weekendHoursRaw >= 0 && weekendHoursRaw <= 16 ? weekendHoursRaw : 5;

  let studyDays: number[] | null = null;
  const rawStudyDays = getSetting(db, "sp_study_days", "", userId);
  if (rawStudyDays) {
    try {
      studyDays = parseStudyDays(JSON.parse(rawStudyDays));
    } catch { /* ignore malformed study_days */ }
  }
  if (!studyDays) {
    // Backwards-compatible default derived from existing weekday/weekend hours
    if (weekdayHours > 0 && weekendHours > 0) studyDays = [...ALL_STUDY_DAYS];
    else if (weekdayHours > 0 && weekendHours === 0) studyDays = [1, 2, 3, 4, 5];
    else if (weekdayHours === 0 && weekendHours > 0) studyDays = [6, 7];
    else studyDays = [];
  }

  // Only treat weekday/weekend as an intentional custom split when the user saved non-default distinct hours
  const hasSavedHours = weekdayHoursStr !== "" || weekendHoursStr !== "";
  const isUntouchedLegacyDefault = weekdayHours === 2 && weekendHours === 5;
  const hasCustomSplit = hasSavedHours && weekdayHours !== weekendHours && !isUntouchedLegacyDefault && weekdayHours > 0 && weekendHours > 0;

  let courseOrder: string[] = [];
  try {
    const parsedOrder = parseCourseOrder(JSON.parse(getSetting(db, "sp_course_order", "[]", userId)));
    if (parsedOrder) courseOrder = parsedOrder;
  } catch { /* ignore malformed course_order */ }

  let dayHours: Record<string, number> | undefined;
  const rawDayHours = getSetting(db, "sp_day_hours", "", userId);
  if (rawDayHours) {
    try {
      const parsed = parseDayHours(JSON.parse(rawDayHours));
      if (parsed && Object.keys(parsed).length > 0) dayHours = parsed;
    } catch { /* ignore malformed day_hours */ }
  }

  let dayStarts: Record<string, string> | undefined;
  const rawDayStarts = getSetting(db, "sp_day_starts", "", userId);
  if (rawDayStarts) {
    try {
      const parsed = parseDayStarts(JSON.parse(rawDayStarts));
      if (parsed && Object.keys(parsed).length > 0) dayStarts = parsed;
    } catch { /* ignore malformed day_starts */ }
  }

  return {
    weekday_hours: weekdayHours,
    weekend_hours: weekendHours,
    reading_speed: Number.isFinite(readingSpeedRaw) && readingSpeedRaw >= 1 && readingSpeedRaw <= 100 ? readingSpeedRaw : 10,
    blocked_dates: blockedDates,
    workday_hours: Number.isFinite(workdayHoursRaw) && workdayHoursRaw >= 0 && workdayHoursRaw <= 12 ? workdayHoursRaw : 1,
    weekday_start: TIME_RE.test(weekdayStart) ? weekdayStart : "19:00",
    weekend_start: TIME_RE.test(weekendStart) ? weekendStart : "09:00",
    lecture_minutes: Number.isFinite(lectureMinutesRaw) && lectureMinutesRaw >= 15 && lectureMinutesRaw <= 240 ? Math.round(lectureMinutesRaw) : 60,
    max_lectures_per_day: Number.isInteger(maxLecturesRaw) && maxLecturesRaw >= 0 && maxLecturesRaw <= 10 ? maxLecturesRaw : 0,
    study_days: studyDays,
    ...(dayHours ? { day_hours: dayHours } : {}),
    ...(dayStarts ? { day_starts: dayStarts } : {}),
    plan_scope: parsePlanScope(getSetting(db, "sp_plan_scope", "all", userId)) ?? "all",
    course_pacing: parseCoursePacing(getSetting(db, "sp_course_pacing", "mix", userId)) ?? "mix",
    block_days: parseBlockDays(getSetting(db, "sp_block_days", "3", userId)) ?? 3,
    course_order: courseOrder,
    has_custom_split: hasCustomSplit,
  };
}

function getCourseLectureCounts(db: DB, userId: string): Record<string, number> {
  try {
    const raw = JSON.parse(getSetting(db, "sp_course_lectures", "{}", userId)) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw)) {
      const n = Number(v);
      if (Number.isInteger(n) && n >= 0 && n <= 80) out[k] = n;
    }
    return out;
  } catch {
    return {};
  }
}

function saveSettings(db: DB, s: Partial<PlanSettings>, userId: string): void {
  if (s.weekday_hours != null) setSetting(db, "sp_weekday_hours", String(s.weekday_hours), userId);
  if (s.weekend_hours != null) setSetting(db, "sp_weekend_hours", String(s.weekend_hours), userId);
  if (s.reading_speed != null) setSetting(db, "sp_reading_speed", String(s.reading_speed), userId);
  if (s.blocked_dates != null) setSetting(db, "sp_blocked_dates", JSON.stringify(s.blocked_dates), userId);
  if (s.workday_hours != null) setSetting(db, "sp_workday_hours", String(s.workday_hours), userId);
  if (s.weekday_start != null) setSetting(db, "sp_weekday_start", s.weekday_start, userId);
  if (s.weekend_start != null) setSetting(db, "sp_weekend_start", s.weekend_start, userId);
  if (s.lecture_minutes != null) setSetting(db, "sp_lecture_minutes", String(s.lecture_minutes), userId);
  if (s.max_lectures_per_day != null) setSetting(db, "sp_max_lectures_per_day", String(s.max_lectures_per_day), userId);
  if (s.study_days != null) setSetting(db, "sp_study_days", JSON.stringify(s.study_days), userId);
  if (s.day_hours !== undefined) setSetting(db, "sp_day_hours", Object.keys(s.day_hours).length > 0 ? JSON.stringify(s.day_hours) : "", userId);
  if (s.day_starts !== undefined) setSetting(db, "sp_day_starts", Object.keys(s.day_starts).length > 0 ? JSON.stringify(s.day_starts) : "", userId);
  if (s.plan_scope != null) setSetting(db, "sp_plan_scope", s.plan_scope, userId);
  if (s.course_pacing != null) setSetting(db, "sp_course_pacing", s.course_pacing, userId);
  if (s.block_days != null) setSetting(db, "sp_block_days", String(s.block_days), userId);
  if (s.course_order != null) setSetting(db, "sp_course_order", JSON.stringify(s.course_order), userId);
}

/** ISO weekday for YYYY-MM-DD (1 = Mon .. 7 = Sun). */
function isoWeekday(dateStr: string): number {
  const d = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** Resolve planned study hours for an ISO weekday (1 = Mon .. 7 = Sun), preferring per-weekday overrides. */
function baseHoursForWeekday(
  settings: Pick<PlanSettings, "weekday_hours" | "weekend_hours" | "day_hours">,
  wd: number,
): number {
  const custom = settings.day_hours?.[String(wd)];
  if (typeof custom === "number" && Number.isFinite(custom) && custom >= 0 && custom <= 16) {
    return custom;
  }
  return wd >= 6 ? settings.weekend_hours : settings.weekday_hours;
}

/**
 * Minutes she can study on each day from `from` to `to` (after a 20% buffer): her per-weekday,
 * weekday, or weekend hours; on a day off, none; on a long day (her own timed events, such as a
 * work shift, add up to LONG_DAY_HOURS or more), her hours for a long day.
 */
export function dayCapacity(db: DB, userId: string, settings: PlanSettings, from: string, to: string): Record<string, number> {
  const out: Record<string, number> = {};
  if (to < from) return out;
  // Minutes she is taken each day: overlapping events (a lunch inside a shift, one entered twice)
  // count once.
  const busy: Record<string, number> = {};
  const toMin = (hm: string) => { const [h, m] = hm.split(":").map(Number); return h * 60 + m; };
  for (const [date, list] of Object.entries(occurrencesInRange(db, userId, from, to))) {
    const spans = list.filter((o) => o.kind === "event" && o.time && o.end_time).map((o) => [toMin(o.time!), toMin(o.end_time!)] as [number, number]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
    let total = 0, curA = -1, curB = -1;
    for (const [a, b] of spans) {
      if (a > curB) { total += curB - curA; curA = a; curB = b; } else curB = Math.max(curB, b);
    }
    total += curB - curA;
    busy[date] = total;
  }
  const allowedDays = Array.isArray(settings.study_days) ? new Set(settings.study_days) : null;
  for (let d = from; d <= to; d = addDaysISO(d, 1)) {
    const wd = isoWeekday(d);
    const offWeekday = allowedDays !== null && !allowedDays.has(wd);
    const baseHours = baseHoursForWeekday(settings, wd);
    const hours = offWeekday || settings.blocked_dates.includes(d) ? 0
      : (busy[d] ?? 0) >= LONG_DAY_HOURS * 60 ? Math.min(settings.workday_hours, baseHours)
      : baseHours;
    out[d] = Math.floor(hours * 60 * 0.8);
  }
  return out;
}

type NextCourseExam = {
  course_code: string;
  name_th: string;
  name_en: string | null;
  exam_date: string;
  exam_kind: ExamKind | "retake";
  retake_original_term?: string;
  retake_campus?: "central" | "regional";
};

/**
 * Earliest upcoming exam on or after `fromDate` for each course: prefers a booked e-Test or
 * dated pending retake over a later regular final (matching planning & countdown behaviour).
 */
function nextExamByCourse(db: DB, userId: string, fromDate: string, scope: PlanScope = "all"): Map<string, NextCourseExam> {
  const byCourse = new Map<string, NextCourseExam>();
  if (scope !== "retake") {
    for (const e of myExams(db, userId, undefined, fromDate)) {
      if (!e.next) continue;
      byCourse.set(e.course_code, { course_code: e.course_code, name_th: e.name_th, name_en: e.name_en, exam_date: e.next.date, exam_kind: e.next.kind });
    }
  }
  if (scope !== "regular") {
    // Include dated pending retake exams so both planning and countdowns prefer an earlier retake date.
    for (const r of pendingDatedRetakes(db, userId, fromDate)) {
      if (r.exam_date < fromDate) continue;
      const prev = byCourse.get(r.course_code);
      if (!prev || r.exam_date < prev.exam_date) {
        byCourse.set(r.course_code, {
          course_code: r.course_code,
          name_th: r.name_th,
          name_en: r.name_en,
          exam_date: r.exam_date,
          exam_kind: "retake",
          retake_original_term: r.original_term_id,
          retake_campus: r.campus,
        });
      }
    }
  }
  return byCourse;
}

/** Get courses with upcoming exams (regular finals, e-Testing, and pending retake exams) and their chapters. */
function getCoursesForPlanning(db: DB, today: string, userId: string, scope: PlanScope = "all"): CourseExam[] {
  if (!hasCatalog(db, userId)) return [];
  const tomorrow = addDaysISO(today, 1);
  const unique = [...nextExamByCourse(db, userId, tomorrow, scope).values()]
    .sort((a, b) => a.exam_date.localeCompare(b.exam_date) || a.course_code.localeCompare(b.course_code));

  const lectureCounts = getCourseLectureCounts(db, userId);
  const campus = campusOf(db, userId);
  const termNow = currentTermId(db);

  return unique.map((e) => {
    const chapters = db.prepare(
      `SELECT ch.id, ch.course_code, ch.name, ch.sort_order,
              COALESCE(ch.page_count,
                (SELECT SUM(mc.end_page - mc.start_page + 1)
                 FROM material_chunks mc WHERE mc.chapter_id = ch.id), 20) AS page_count,
              COALESCE(cm.mastery_score, 0) AS mastery
       FROM chapters ch
       LEFT JOIN chapter_mastery cm ON cm.chapter_id = ch.id AND cm.course_code = ch.course_code AND cm.user_id = ?
       WHERE ch.course_code = ? AND ch.user_id = ?
       ORDER BY ch.sort_order ASC`,
    ).all(userId, e.course_code, userId) as ChapterInfo[];

    const total_pages = chapters.reduce((sum, ch) => sum + ch.page_count, 0);
    const courseCampus = e.exam_kind === "retake" && e.retake_campus ? e.retake_campus : campus;
    let ondemand_lectures: number | null = null;
    let ondemand_term: string | null = null;
    try {
      const retakeTerm = e.exam_kind === "retake" ? (e.retake_original_term ?? previousOnDemandTerm(termNow)) : null;
      const od = lookupOnDemand(db, e.course_code, courseCampus, termNow, retakeTerm ? { retakeTerm } : undefined);
      let pool: typeof od.links = [];
      if (e.exam_kind === "retake") {
        // For a retake exam, prefer the retake's original/previous term over the newly started current term.
        const preferredTerm = (retakeTerm && od.links.some((l) => l.term === retakeTerm && l.lectureCount > 0))
          ? retakeTerm
          : od.links.some((l) => l.term === od.previousTerm && l.lectureCount > 0)
            ? od.previousTerm
            : null;
        if (preferredTerm) {
          const termLinks = od.links.filter((l) => l.term === preferredTerm && l.lectureCount > 0);
          const ownTerm = termLinks.filter((l) => l.campus === courseCampus);
          pool = ownTerm.length > 0 ? ownTerm : termLinks;
        }
      }
      if (pool.length === 0) {
        const own = od.links.filter((l) => l.campus === courseCampus && l.lectureCount > 0);
        const all = own.length > 0 ? own : od.links.filter((l) => l.lectureCount > 0);
        const firstTerm = all[0]?.term;
        pool = firstTerm ? all.filter((l) => l.term === firstTerm) : [];
      }
      if (pool.length > 0) {
        ondemand_lectures = Math.max(...pool.map((l) => l.lectureCount));
        ondemand_term = pool[0].term;
      }
    } catch { /* ignore if on-demand table absent */ }
    const hasSavedCount = Object.prototype.hasOwnProperty.call(lectureCounts, e.course_code);
    const lecture_count = hasSavedCount
      ? lectureCounts[e.course_code]
      : (ondemand_lectures != null && ondemand_lectures > 0 ? ondemand_lectures : 0);
    const { retake_original_term: _rot, retake_campus: _rc, ...courseExam } = e;
    return { ...courseExam, chapters, total_pages, lecture_count, ondemand_lectures, ondemand_term };
  });
}

// ---- scheduling algorithm ----

/** A task done in an earlier plan, by what it was (a chapter's pages, a chapter's quiz). */
const doneKey = (t: { task_type: string; chapter_id: number | null; page_start: number | null; page_end: number | null }) =>
  `${t.task_type}|${t.chapter_id}|${t.page_start}|${t.page_end}`;

/** A completed task kept from the plan being replaced. */
type Carried = { course_code: string; date: string; task_type: string; chapter_id: number | null; lecture_no?: number | null; page_start: number | null; page_end: number | null; minutes: number; done: number };

function generatePlan(db: DB, userId: string, carried: Carried[] = [], todayTaskCap = 0): {
  tasks: TaskInsert[];
  feasibility: "ok" | "tight" | "impossible";
  warnings: string[];
} {
  const today = bangkokToday();
  const settings = getSettings(db, userId);
  const scope = settings.plan_scope ?? "all";
  const courses = getCoursesForPlanning(db, today, userId, scope);
  const warnings: string[] = [];

  if (courses.length === 0) {
    const emptyMsg = scope === "retake"
      ? "ไม่พบวิชาสอบซ่อมที่มีวันสอบข้างหน้า"
      : scope === "regular"
        ? "ไม่พบวิชาภาคเรียนนี้ที่มีวันสอบข้างหน้า"
        : "ไม่พบวิชาที่มีตารางสอบข้างหน้า";
    return { tasks: [], feasibility: "ok", warnings: [emptyMsg] };
  }

  // Build per-course work items: recorded lectures, reading segments + quiz per chapter
  type WorkItem = {
    course_code: string;
    chapter_id: number | null;
    chapter_name: string;
    lecture_no: number | null;
    task_type: "read" | "quiz";
    page_start: number | null;
    page_end: number | null;
    minutes: number;
    weight: number; // higher = more urgent/weak
    description: string;
  };

  // What is already done or kept: pages read per chapter (whatever the chunks were then), chapter
  // quizzes done, recorded lectures watched, and exam-week tasks already on a day.
  const done = new Set(carried.filter((t) => t.done && t.chapter_id != null).map(doneKey));
  const doneLectures = new Set(carried.filter((t) => t.done && t.lecture_no != null).map((t) => `${t.course_code}|${t.lecture_no}`));
  const readPages = new Map<number, Set<number>>();
  for (const t of carried) {
    if (t.task_type !== "read" || !t.done || t.chapter_id == null || t.page_start == null || t.page_end == null) continue;
    const set = readPages.get(t.chapter_id) ?? new Set<number>();
    for (let p = t.page_start; p <= t.page_end; p++) set.add(p);
    readPages.set(t.chapter_id, set);
  }
  const keptReview = new Set(carried.filter((t) => t.chapter_id == null && t.lecture_no == null).map((t) => `${t.course_code}|${t.date}|${t.task_type}`));
  const allWork: WorkItem[] = [];
  const courseDeadlines: Record<string, string> = {}; // study deadline = exam_date - 8
  const noChapterCourses: string[] = [];

  for (const course of courses) {
    const studyDeadline = addDaysISO(course.exam_date, -8);
    courseDeadlines[course.course_code] = studyDeadline;
    const daysAvailable = daysBetween(today, studyDeadline);

    if (daysAvailable <= 0) {
      warnings.push(`${course.course_code}: เหลือไม่ถึง 8 วัน → เข้าช่วงทบทวนแล้ว`);
      continue;
    }
    if (course.chapters.length === 0 && course.lecture_count === 0) {
      noChapterCourses.push(course.course_code);
      continue;
    }

    for (let k = 1; k <= course.lecture_count; k++) {
      if (doneLectures.has(`${course.course_code}|${k}`)) continue;
      allWork.push({
        course_code: course.course_code,
        chapter_id: null,
        chapter_name: "",
        lecture_no: k,
        task_type: "read",
        page_start: null,
        page_end: null,
        minutes: settings.lecture_minutes,
        weight: 1 / Math.max(daysAvailable, 1),
        description: `ฟังเทป ${course.course_code} ครั้งที่ ${k}/${course.lecture_count} (${settings.lecture_minutes} นาที)`,
      });
    }

    for (const ch of course.chapters) {
      const weaknessMultiplier = ch.mastery < 40 ? 1.5 : ch.mastery < 70 ? 1.2 : 1.0;
      const quizMinutes = 20;

      // Split reading into ~45-min chunks
      const chunkSize = Math.ceil(settings.reading_speed * 0.75); // pages per 45-min chunk
      // Pages read in an earlier plan are not planned again, whatever chunks they were read in.
      const read = readPages.get(ch.id) ?? new Set<number>();
      let pageOffset = 1;
      while (pageOffset <= ch.page_count) {
        if (read.has(pageOffset)) { pageOffset++; continue; }
        let end = Math.min(pageOffset + chunkSize - 1, ch.page_count);
        for (let p = pageOffset; p <= end; p++) if (read.has(p)) { end = p - 1; break; }
        const chunkPages = end - pageOffset + 1;
        const mins = Math.ceil((chunkPages / settings.reading_speed) * 60);
        allWork.push({
          course_code: course.course_code,
          chapter_id: ch.id,
          chapter_name: ch.name,
          lecture_no: null,
          task_type: "read",
          page_start: pageOffset,
          page_end: end,
          minutes: Math.max(mins, 15),
          weight: weaknessMultiplier * (1 / Math.max(daysAvailable, 1)),
          description: `อ่าน ${ch.name} หน้า ${pageOffset}–${end} (${mins} นาที)`,
        });
        pageOffset = end + 1;
      }

      // Quiz after reading a chapter
      if (!done.has(doneKey({ task_type: "quiz", chapter_id: ch.id, page_start: null, page_end: null }))) allWork.push({
        course_code: course.course_code,
        chapter_id: ch.id,
        chapter_name: ch.name,
        lecture_no: null,
        task_type: "quiz",
        page_start: null,
        page_end: null,
        minutes: quizMinutes,
        weight: weaknessMultiplier * (1 / Math.max(daysAvailable, 1)),
        description: `ทำควิซ ${ch.name} (${quizMinutes} นาที)`,
      });
    }
  }

  // Sort work items: higher weight first (more urgent/weak chapters first)
  allWork.sort((a, b) => b.weight - a.weight);
  if (noChapterCourses.length > 0) {
    warnings.push(
      `ยังไม่ได้ระบุจำนวนบทหรือจำนวนเทปของ ${noChapterCourses.join(", ")} — ตอนนี้จึงจัดเฉพาะช่วงทบทวน 7 วันก่อนสอบ (ใส่จำนวนบท/เทปใน "ตั้งค่า" หรืออัปโหลดเอกสารใน "เนื้อหา" แล้วกดสร้างแผนใหม่เพื่อจัดตารางตั้งแต่พรุ่งนี้)`,
    );
  }

  // Her minutes for each day from tomorrow to the day before the last exam: shifts, days off and
  // a 20% buffer already taken off (dayCapacity). Every task below comes out of the same budget,
  // so two courses never stack more on one day than she has.
  const tasks: TaskInsert[] = [];
  let sortCounter = 0;
  const unplaced: WorkItem[] = [];
  const lastExam = courses.map((c) => c.exam_date).sort().pop() ?? today;
  // Normally a new plan starts tomorrow; if the replaced plan had undone tasks on today,
  // allow today to be freshly rescheduled (up to todayTaskCap tasks) so updates take effect today too.
  const startDate = todayTaskCap > 0 ? today : addDaysISO(today, 1);
  const dayMinutes = dayCapacity(db, userId, settings, startDate, addDaysISO(lastExam, -1));
  // Kept tasks on later days (done ahead of time) or done earlier today already used part of that day.
  for (const t of carried) if (t.date in dayMinutes) dayMinutes[t.date] = Math.max(0, dayMinutes[t.date] - t.minutes);
  const capacityBefore = { ...dayMinutes };
  const squeezedDays = new Set<string>();
  let squeezedSlots = 0; // (course, reviewDate) slots that had time of their own but none left after other exams
  let todayPlaced = 0;

  // The week before each exam first, earliest exam first: it is fixed to its days, while reading
  // can move earlier. Days -7 to -3: flashcards and a review quiz; -2 and -1: a mock exam.
  for (const course of courses) {
    for (let i = 7; i >= 1; i--) {
      const reviewDate = addDaysISO(course.exam_date, -i);
      if (reviewDate < startDate || !(reviewDate in dayMinutes)) continue;
      let rem = dayMinutes[reviewDate];
      if (rem < 15) {
        if (capacityBefore[reviewDate] >= 15) {
          squeezedDays.add(reviewDate);
          squeezedSlots++;
        }
        continue;
      }
      const add = (task_type: TaskInsert["task_type"], minutes: number, description: string) => {
        tasks.push({ course_code: course.course_code, date: reviewDate, task_type, chapter_id: null, description, page_start: null, page_end: null, minutes, sort_order: sortCounter++ });
        rem -= minutes;
        if (reviewDate === today) todayPlaced++;
      };
      // Already on that day from the plan being replaced (done ahead, or today's): not again.
      const has = (type: string) => keptReview.has(`${course.course_code}|${reviewDate}|${type}`);
      if (i >= 3) {
        if (!has("review")) add("review", Math.min(30, rem), `ทบทวนการ์ด ${course.course_code} (25 ใบ)`);
        if (rem >= 15 && !has("quiz")) { const m = Math.min(rem, 40); add("quiz", m, `ทำควิซทบทวน ${course.course_code} (${m} นาที)`); }
      } else if (!has("mock")) {
        const m = Math.min(rem, MOCK_MINUTES);
        add("mock", m, `สอบจำลอง ${course.course_code} (${m} นาที)`);
      }
      dayMinutes[reviewDate] = rem;
    }
  }

  // Reading & recorded lectures: 'mix' (daily round-robin), 'block' (N study days per course),
  // or 'sequential' (finish one course before starting the next), each up to its own deadline
  // (8 days before its exam), in what is left of each day.
  const workByCourse: Record<string, WorkItem[]> = {};
  for (const w of allWork) (workByCourse[w.course_code] ??= []).push(w);
  const coursePacing: CoursePacing = settings.course_pacing ?? "mix";
  const blockDays = settings.block_days ?? 3;
  const courseOrder = settings.course_order ?? [];

  let courseKeys = Object.keys(workByCourse);
  if (coursePacing !== "mix" || courseOrder.length > 0) {
    // Base priority: exam-date order when focusing in block/sequential mode, or weight order in mix mode;
    // any explicitly ordered courses come first in the student's chosen order.
    const baseOrder = coursePacing !== "mix"
      ? courses.map((c) => c.course_code).filter((code) => code in workByCourse)
      : courseKeys;
    const orderRank = new Map(courseOrder.map((code, idx) => [code, idx]));
    const baseRank = new Map(baseOrder.map((code, idx) => [code, idx]));
    courseKeys = [...baseOrder].sort((a, b) => {
      const ra = orderRank.get(a);
      const rb = orderRank.get(b);
      if (ra != null && rb != null) return ra - rb;
      if (ra != null) return -1;
      if (rb != null) return 1;
      return (baseRank.get(a) ?? 0) - (baseRank.get(b) ?? 0);
    });
  }

  const courseQueues: Record<string, WorkItem[]> = {};
  for (const ck of courseKeys) {
    // Keep lecture sequence first, then chapter order: read before quiz.
    courseQueues[ck] = workByCourse[ck].sort((a, b) => {
      if ((a.lecture_no != null) !== (b.lecture_no != null)) return a.lecture_no != null ? -1 : 1;
      if (a.lecture_no != null && b.lecture_no != null) return a.lecture_no - b.lecture_no;
      const chA = courses.find((c) => c.course_code === ck)?.chapters.find((ch) => ch.id === a.chapter_id);
      const chB = courses.find((c) => c.course_code === ck)?.chapters.find((ch) => ch.id === b.chapter_id);
      const orderA = chA?.sort_order ?? 0;
      const orderB = chB?.sort_order ?? 0;
      if (orderA !== orderB) return orderA - orderB;
      if (a.task_type !== b.task_type) return a.task_type === "read" ? -1 : 1;
      return (a.page_start ?? 0) - (b.page_start ?? 0);
    });
  }
  const carriedLecturesByDate: Record<string, number> = {};
  for (const t of carried) {
    if (t.date in dayMinutes && t.lecture_no != null) {
      carriedLecturesByDate[t.date] = (carriedLecturesByDate[t.date] ?? 0) + 1;
    }
  }
  const datesList = Object.keys(dayMinutes).sort();
  const findFittingIndex = (ck: string, rem: number, lecToday: number): number =>
    courseQueues[ck].findIndex((item) => {
      if (item.minutes > rem) return false;
      if (item.lecture_no != null && settings.max_lectures_per_day > 0 && lecToday >= settings.max_lectures_per_day) return false;
      return true;
    });

  if (coursePacing === "mix") {
    for (let dayIdx = 0; dayIdx < datesList.length; dayIdx++) {
      const date = datesList[dayIdx];
      let remaining = dayMinutes[date];
      let lecturesToday = carriedLecturesByDate[date] ?? 0;
      let placedAny = courseKeys.length > 0;
      while (placedAny && remaining >= 15 && (date !== today || todayPlaced < todayTaskCap)) {
        placedAny = false;
        for (let offset = 0; offset < courseKeys.length && remaining >= 15 && (date !== today || todayPlaced < todayTaskCap); offset++) {
          const ck = courseKeys[(dayIdx + offset) % courseKeys.length];
          const deadline = courseDeadlines[ck];
          if (!deadline || date > deadline) continue;
          const idx = findFittingIndex(ck, remaining, lecturesToday);
          if (idx < 0) continue;
          const [item] = courseQueues[ck].splice(idx, 1);
          tasks.push({
            course_code: item.course_code, date, task_type: item.task_type, chapter_id: item.chapter_id,
            lecture_no: item.lecture_no,
            description: item.description, page_start: item.page_start, page_end: item.page_end,
            minutes: item.minutes, sort_order: sortCounter++,
          });
          remaining -= item.minutes;
          if (item.lecture_no != null) lecturesToday++;
          if (date === today) todayPlaced++;
          placedAny = true;
        }
      }
      dayMinutes[date] = remaining;
    }
  } else {
    // 'block' or 'sequential' mode with EDF deadline protection so earlier-exam courses aren't starved.
    const findUrgentDeadline = (dateIdx: number): string | null => {
      const curDate = datesList[dateIdx];
      const active = courseKeys.filter((ck) => courseQueues[ck].length > 0 && curDate <= courseDeadlines[ck]);
      if (active.length === 0) return null;
      const deadlines = [...new Set(active.map((ck) => courseDeadlines[ck]))].sort();
      for (const D of deadlines) {
        const group = active.filter((ck) => courseDeadlines[ck] <= D);
        let neededMins = 0;
        let neededLecs = 0;
        for (const ck of group) {
          for (const item of courseQueues[ck]) {
            neededMins += item.minutes;
            if (item.lecture_no != null) neededLecs++;
          }
        }
        let futureCapMins = 0;
        let futureLecSlots = 0;
        for (let j = dateIdx + 1; j < datesList.length; j++) {
          const fd = datesList[j];
          if (fd > D) break;
          const cap = dayMinutes[fd] ?? 0;
          futureCapMins += cap;
          if (settings.max_lectures_per_day > 0 && cap >= settings.lecture_minutes) {
            futureLecSlots += Math.max(0, settings.max_lectures_per_day - (carriedLecturesByDate[fd] ?? 0));
          }
        }
        if (neededMins > futureCapMins || (settings.max_lectures_per_day > 0 && neededLecs > futureLecSlots)) {
          return D;
        }
      }
      return null;
    };

    let focusIdx = 0;
    let blockDaysUsed = 0;
    const advanceFocus = (curDate: string): boolean => {
      if (courseKeys.length === 0) return false;
      const start = focusIdx;
      do {
        const ck = courseKeys[focusIdx];
        if (courseQueues[ck].length > 0 && curDate <= courseDeadlines[ck]) return true;
        focusIdx = (focusIdx + 1) % courseKeys.length;
        blockDaysUsed = 0;
      } while (focusIdx !== start);
      return false;
    };

    for (let dayIdx = 0; dayIdx < datesList.length; dayIdx++) {
      const date = datesList[dayIdx];
      let remaining = dayMinutes[date];
      let lecturesToday = carriedLecturesByDate[date] ?? 0;
      let focusCoursePlacedToday = false;
      let focusAtStart = courseKeys[focusIdx] ?? "";

      while (remaining >= 15 && (date !== today || todayPlaced < todayTaskCap)) {
        if (!advanceFocus(date)) break;
        if (courseKeys[focusIdx] !== focusAtStart) {
          focusAtStart = courseKeys[focusIdx];
          focusCoursePlacedToday = false;
        }
        const focusCk = courseKeys[focusIdx];
        const urgentD = findUrgentDeadline(dayIdx);

        let chosenCk: string | null = null;
        let chosenIdx = -1;

        if (urgentD) {
          const urgentCandidates = courseKeys
            .filter((ck) => courseQueues[ck].length > 0 && date <= courseDeadlines[ck] && courseDeadlines[ck] <= urgentD)
            .sort((a, b) => {
              if (a === focusCk) return -1;
              if (b === focusCk) return 1;
              return courseDeadlines[a].localeCompare(courseDeadlines[b]);
            });
          for (const ck of urgentCandidates) {
            const idx = findFittingIndex(ck, remaining, lecturesToday);
            if (idx >= 0) {
              chosenCk = ck;
              chosenIdx = idx;
              break;
            }
          }
        }

        if (chosenCk === null) {
          const idx = findFittingIndex(focusCk, remaining, lecturesToday);
          if (idx >= 0) {
            chosenCk = focusCk;
            chosenIdx = idx;
          } else if (urgentD) {
            for (const ck of courseKeys) {
              if (courseQueues[ck].length === 0 || date > courseDeadlines[ck]) continue;
              const altIdx = findFittingIndex(ck, remaining, lecturesToday);
              if (altIdx >= 0) {
                chosenCk = ck;
                chosenIdx = altIdx;
                break;
              }
            }
          }
        }

        if (chosenCk === null || chosenIdx < 0) break;

        const [item] = courseQueues[chosenCk].splice(chosenIdx, 1);
        tasks.push({
          course_code: item.course_code, date, task_type: item.task_type, chapter_id: item.chapter_id,
          lecture_no: item.lecture_no,
          description: item.description, page_start: item.page_start, page_end: item.page_end,
          minutes: item.minutes, sort_order: sortCounter++,
        });
        remaining -= item.minutes;
        if (item.lecture_no != null) lecturesToday++;
        if (date === today) todayPlaced++;
        if (chosenCk === focusCk) focusCoursePlacedToday = true;
      }

      if (coursePacing === "block" && focusCoursePlacedToday && courseKeys[focusIdx] && courseQueues[courseKeys[focusIdx]].length > 0) {
        blockDaysUsed++;
        if (blockDaysUsed >= blockDays) {
          focusIdx = (focusIdx + 1) % courseKeys.length;
          blockDaysUsed = 0;
        }
      }
      dayMinutes[date] = remaining;
    }
  }
  for (const ck of courseKeys) if (courseQueues[ck].length > 0) unplaced.push(...courseQueues[ck]);
  if (squeezedDays.size > 0) {
    const slotNote = squeezedSlots > squeezedDays.size ? ` (ข้าม ${squeezedSlots} ช่วงทบทวนรายวิชา)` : "";
    warnings.push(
      `วันทบทวน ${squeezedDays.size} วันมีเวลาไม่พอครบทุกวิชา${slotNote} เพราะสอบหลายวิชาใกล้กัน (ลองเพิ่มชั่วโมงอ่าน หรือแยกบางวิชาไว้สอบซ่อม)`,
    );
  }

  // Determine feasibility
  let feasibility: "ok" | "tight" | "impossible" = "ok";
  if (unplaced.length > 0) {
    const unplacedMinutes = unplaced.reduce((s, w) => s + w.minutes, 0);
    const totalMinutes = allWork.reduce((s, w) => s + w.minutes, 0);
    if (unplacedMinutes > totalMinutes * 0.3) {
      feasibility = "impossible";
      const unplacedCourses = [...new Set(unplaced.map((w) => w.course_code))];
      warnings.push(
        `เวลาไม่พอ: ยังเหลืองานอีก ${Math.round(unplacedMinutes / 60)} ชม. ไม่ได้จัด ` +
          `(วิชา ${unplacedCourses.join(", ")}). ลองเพิ่มชั่วโมงอ่าน หรือตัดบทที่ออกน้อย`,
      );
    } else {
      feasibility = "tight";
      warnings.push(`แผนแน่น: มีงานอีก ${Math.round(unplacedMinutes / 60)} ชม. ที่ยังจัดไม่ลง — ใช้เวลาสำรองได้`);
    }
  }
  // Exam weeks that ran out of time are worth saying even when all the reading fits.
  if (squeezedDays.size > 0 && feasibility === "ok") feasibility = "tight";

  return { tasks, feasibility, warnings };
}

// ---- ICS export ----

function escapeICS(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

function toMinutes(hhmm: string, fallback: number): number {
  if (!TIME_RE.test(hhmm)) return fallback;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function formatIcsTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = String(Math.floor(clamped / 60)).padStart(2, "0");
  const m = String(clamped % 60).padStart(2, "0");
  return `${h}${m}00`;
}

export function tasksToICS(
  tasks: Array<{ date: string; description: string; minutes: number; course_code: string; task_type: string; lecture_no?: number | null }>,
  settings: Pick<PlanSettings, "weekday_start" | "weekend_start" | "day_starts">,
): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StudyOS//Study Planner//TH",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:StudyOS แผนอ่าน",
    "X-WR-TIMEZONE:Asia/Bangkok",
  ];

  const weekdayStart = toMinutes(settings.weekday_start, 19 * 60);
  const weekendStart = toMinutes(settings.weekend_start, 9 * 60);
  const nextMinuteByDate = new Map<string, number>();

  for (let idx = 0; idx < tasks.length; idx++) {
    const t = tasks[idx];
    const wd = isoWeekday(t.date);
    const fallbackStart = wd >= 6 ? weekendStart : weekdayStart;
    const customStart = settings.day_starts?.[String(wd)];
    const baseStart = customStart && TIME_RE.test(customStart) ? toMinutes(customStart, fallbackStart) : fallbackStart;
    const rawStart = nextMinuteByDate.get(t.date) ?? baseStart;
    const startMin = Math.min(23 * 60 + 58, rawStart);
    const endMin = Math.min(23 * 60 + 59, startMin + Math.max(1, t.minutes));
    const dateClean = t.date.replace(/-/g, "");

    lines.push(
      "BEGIN:VEVENT",
      `DTSTART;TZID=Asia/Bangkok:${dateClean}T${formatIcsTime(startMin)}`,
      `DTEND;TZID=Asia/Bangkok:${dateClean}T${formatIcsTime(endMin)}`,
      `SUMMARY:${escapeICS(t.description)}`,
      `DESCRIPTION:${escapeICS(`${t.course_code} · ${t.lecture_no != null ? "watch" : t.task_type}`)}`,
      `UID:studyos-${t.date}-${t.course_code}-${idx}@studyos`,
      "END:VEVENT",
    );
    nextMinuteByDate.set(t.date, endMin);
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

// ---- course status ----

type CourseStatus = {
  course_code: string;
  name_th: string;
  name_en: string | null;
  exam_date: string;
  exam_kind: ExamKind | "retake";
  days_left: number;
  total_tasks: number;
  done_tasks: number;
  total_minutes: number;
  done_minutes: number;
  overdue_tasks: number;
  status: "on_track" | "behind" | "critical";
  extra_hours_needed: number; // hours/day extra needed to catch up
};

function getCourseStatuses(db: DB, userId: string, planId: number, today: string, scope: PlanScope = "all"): CourseStatus[] {
  // Each course's next exam (pending retake, booked e-Test, final, or own date).
  const examOf = nextExamByCourse(db, userId, today, scope);
  const rows = db.prepare(
    `SELECT st.course_code, c.name_th, c.name_en,
            NULL AS exam_date,
            COUNT(*) AS total_tasks,
            SUM(CASE WHEN st.done = 1 THEN 1 ELSE 0 END) AS done_tasks,
            SUM(st.minutes) AS total_minutes,
            SUM(CASE WHEN st.done = 1 THEN st.minutes ELSE 0 END) AS done_minutes,
            SUM(CASE WHEN st.done = 0 AND st.date < ? THEN 1 ELSE 0 END) AS overdue_tasks
     FROM study_tasks st
     JOIN courses c ON c.code = st.course_code
     WHERE st.plan_id = ?
     GROUP BY st.course_code`,
  ).all(today, planId) as Array<{
    course_code: string; name_th: string; name_en: string | null; exam_date: string;
    total_tasks: number; done_tasks: number; total_minutes: number;
    done_minutes: number; overdue_tasks: number;
  }>;

  // Only courses she still has an upcoming exam for (this term or pending retake).
  return rows.filter((r) => examOf.has(r.course_code)).map((r0) => {
    const nextExam = examOf.get(r0.course_code)!;
    const r = { ...r0, exam_date: nextExam.exam_date, exam_kind: nextExam.exam_kind };
    const daysLeft = daysBetween(today, r.exam_date);
    const remainingMinutes = r.total_minutes - r.done_minutes;
    const minutesPerDay = daysLeft > 0 ? remainingMinutes / daysLeft : remainingMinutes;
    const expectedProgress = r.total_tasks > 0 ? r.done_tasks / r.total_tasks : 1;

    let status: "on_track" | "behind" | "critical" = "on_track";
    let extraHours = 0;

    if (r.overdue_tasks > 3) {
      status = "behind";
      extraHours = Math.max(0, (minutesPerDay - 120) / 60); // assume 2h/day base
    }
    if (r.overdue_tasks > 7 || (daysLeft < 14 && expectedProgress < 0.3)) {
      status = "critical";
      extraHours = Math.max(0, (minutesPerDay - 120) / 60);
    }

    return {
      course_code: r.course_code,
      name_th: r.name_th,
      name_en: r.name_en,
      exam_date: r.exam_date,
      exam_kind: r.exam_kind,
      days_left: daysLeft,
      total_tasks: r.total_tasks,
      done_tasks: r.done_tasks,
      total_minutes: r.total_minutes,
      done_minutes: r.done_minutes,
      overdue_tasks: r.overdue_tasks,
      status,
      extra_hours_needed: Math.round(extraHours * 10) / 10,
    };
  }).sort((a, b) => a.exam_date.localeCompare(b.exam_date) || a.course_code.localeCompare(b.course_code));
}

// ---- out of date ----

/**
 * What a plan was made from: her settings, her courses' next exams (e-Test, final, or her own
 * date), their chapters and pages, and which days are long days or days off. If any of it changes
 * after the plan was made, the plan is out of date and the screen offers to update it.
 */
function planFingerprint(db: DB, userId: string, from: string): string {
  const settings = getSettings(db, userId);
  const scope = settings.plan_scope ?? "all";
  const courses = getCoursesForPlanning(db, from, userId, scope);
  const last = courses.map((c) => c.exam_date).sort().pop() ?? from;
  // Omit default course-pacing & unset per-day fields so pre-existing plans aren't flagged stale on deploy.
  const { course_pacing, block_days, course_order, day_hours, day_starts, ...baseSettings } = settings;
  const fpSettings: Record<string, unknown> = { ...baseSettings };
  if (day_hours && Object.keys(day_hours).length > 0) fpSettings.day_hours = day_hours;
  if (day_starts && Object.keys(day_starts).length > 0) fpSettings.day_starts = day_starts;
  if (course_pacing && course_pacing !== "mix") fpSettings.course_pacing = course_pacing;
  if (course_pacing === "block" && block_days != null) fpSettings.block_days = block_days;
  if (course_order && course_order.length > 0) fpSettings.course_order = course_order;
  return JSON.stringify({
    settings: fpSettings,
    courses: courses.map((c) => [c.course_code, c.exam_date, c.exam_kind, c.lecture_count, c.chapters.map((ch) => [ch.id, ch.page_count])]),
    capacity: dayCapacity(db, userId, settings, addDaysISO(from, 1), addDaysISO(last, -1)),
  });
}
function planIsStale(db: DB, userId: string, plan: { generated_at: string; settings_json: string | null }, today: string): boolean {
  let saved: string | undefined;
  try { saved = (JSON.parse(plan.settings_json ?? "{}") as { fingerprint?: string }).fingerprint; } catch { /* old plan */ }
  // A plan made before plans kept this record: it cannot be compared, so it is not called stale.
  if (!saved) return false;
  if (saved !== planFingerprint(db, userId, plan.generated_at)) return true;
  // An exam it planned for has gone (an e-Test day), and that course has another exam ahead (the
  // final, if she still sits it): the plan has nothing for it.
  try {
    const parsed = JSON.parse(saved) as { courses?: [string, string][] };
    if (!Array.isArray(parsed?.courses)) return true;
    const planned = new Map(parsed.courses.map(([c, d]) => [c, d]));
    const scope = getSettings(db, userId).plan_scope ?? "all";
    return getCoursesForPlanning(db, addDaysISO(today, -1), userId, scope).some((c) => planned.has(c.course_code) && planned.get(c.course_code)! < today && c.exam_date > planned.get(c.course_code)!);
  } catch {
    return true;
  }
}

type RescheduleTaskRow = {
  id: number;
  course_code: string;
  date: string;
  task_type: "read" | "quiz" | "review" | "mock";
  chapter_id: number | null;
  lecture_no: number | null;
  page_start: number | null;
  minutes: number;
  sort_order: number;
  done: number;
  ch_sort_order: number | null;
};

function isPreExamReviewTask(t: Pick<RescheduleTaskRow, "chapter_id" | "lecture_no" | "task_type">): boolean {
  return t.chapter_id == null && t.lecture_no == null &&
    (t.task_type === "review" || t.task_type === "quiz" || t.task_type === "mock");
}

function compareRescheduleContentTasks(a: RescheduleTaskRow, b: RescheduleTaskRow): number {
  const aIsLec = a.lecture_no != null;
  const bIsLec = b.lecture_no != null;
  if (aIsLec !== bIsLec) return aIsLec ? -1 : 1;
  if (aIsLec && bIsLec) return a.lecture_no! - b.lecture_no!;
  const aIsCh = a.chapter_id != null;
  const bIsCh = b.chapter_id != null;
  if (aIsCh !== bIsCh) return aIsCh ? -1 : 1;
  if (aIsCh && bIsCh) {
    const chDiff = (a.ch_sort_order ?? 0) - (b.ch_sort_order ?? 0);
    if (chDiff !== 0) return chDiff;
    if (a.task_type !== b.task_type) return a.task_type === "read" ? -1 : 1;
    const pageDiff = (a.page_start ?? 0) - (b.page_start ?? 0);
    if (pageDiff !== 0) return pageDiff;
  }
  if (a.date !== b.date) return a.date.localeCompare(b.date);
  if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
  return a.id - b.id;
}

function tryPackCourseContent(
  items: RescheduleTaskRow[],
  examDate: string,
  capacity: Record<string, number>,
  baseUsed: Record<string, number>,
  baseLectures: Record<string, number>,
  maxLecturesPerDay: number,
  today: string,
): {
  placed: Array<{ task: RescheduleTaskRow; date: string }>;
  unplacedOverdue: RescheduleTaskRow[];
  failedFuture: boolean;
  used: Record<string, number>;
  lectures: Record<string, number>;
} {
  const used: Record<string, number> = { ...baseUsed };
  const lectures: Record<string, number> = { ...baseLectures };
  const placed: Array<{ task: RescheduleTaskRow; date: string }> = [];
  const unplacedOverdue: RescheduleTaskRow[] = [];

  // Keep recorded lectures monotonic independently of chapter reading/quiz tasks so
  // max_lectures_per_day can share days with reading while preserving sequential order in both tracks.
  const lecturesTrack = items.filter((t) => t.lecture_no != null);
  const chaptersTrack = items.filter((t) => t.lecture_no == null);

  for (const track of [lecturesTrack, chaptersTrack]) {
    let minDate = today;
    for (const t of track) {
      const startDate = t.date >= today && t.date > minDate ? t.date : minDate;
      let chosenDate: string | null = null;
      for (let d = startDate; d < examDate; d = addDaysISO(d, 1)) {
        const cap = capacity[d] ?? 0;
        const u = used[d] ?? 0;
        if (cap - u < t.minutes) continue;
        if (t.lecture_no != null && maxLecturesPerDay > 0 && (lectures[d] ?? 0) >= maxLecturesPerDay) continue;
        chosenDate = d;
        break;
      }
      if (!chosenDate) {
        if (t.date < today) {
          unplacedOverdue.push(t);
          continue;
        }
        return { placed, unplacedOverdue, failedFuture: true, used, lectures };
      }
      placed.push({ task: t, date: chosenDate });
      used[chosenDate] = (used[chosenDate] ?? 0) + t.minutes;
      if (t.lecture_no != null) lectures[chosenDate] = (lectures[chosenDate] ?? 0) + 1;
      minDate = chosenDate;
    }
  }

  return { placed, unplacedOverdue, failedFuture: false, used, lectures };
}

// ---- router ----

export function createStudyPlanRouter(db: DB): Router {
  const router = Router();

  // Get planner settings
  router.get("/studyplan/settings", (req, res) => {
    const userId = req.user!.id;
    res.json(getSettings(db, userId));
  });

  // Update planner settings
  router.put("/studyplan/settings", (req, res) => {
    const userId = req.user!.id;
    const {
      weekday_hours, weekend_hours, reading_speed, blocked_dates, workday_hours,
      weekday_start, weekend_start, lecture_minutes, max_lectures_per_day, study_days,
      day_hours, day_starts, plan_scope, course_pacing, block_days, course_order,
    } = req.body;
    const update: Partial<PlanSettings> = {};
    if (weekday_hours != null && Number.isFinite(Number(weekday_hours)) && Number(weekday_hours) >= 0 && Number(weekday_hours) <= 12) {
      update.weekday_hours = Number(weekday_hours);
    }
    if (weekend_hours != null && Number.isFinite(Number(weekend_hours)) && Number(weekend_hours) >= 0 && Number(weekend_hours) <= 16) {
      update.weekend_hours = Number(weekend_hours);
    }
    if (reading_speed != null && reading_speed >= 1 && reading_speed <= 100) update.reading_speed = reading_speed;
    if (Array.isArray(blocked_dates)) update.blocked_dates = [...new Set(blocked_dates.filter((d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort().slice(0, 366);
    if (workday_hours != null && workday_hours >= 0 && workday_hours <= 12) update.workday_hours = workday_hours;
    if (typeof weekday_start === "string" && TIME_RE.test(weekday_start)) update.weekday_start = weekday_start;
    if (typeof weekend_start === "string" && TIME_RE.test(weekend_start)) update.weekend_start = weekend_start;
    if (lecture_minutes != null && Number.isFinite(Number(lecture_minutes)) && Number(lecture_minutes) >= 15 && Number(lecture_minutes) <= 240) {
      update.lecture_minutes = Math.round(Number(lecture_minutes));
    }
    if (max_lectures_per_day != null && Number.isInteger(Number(max_lectures_per_day)) && Number(max_lectures_per_day) >= 0 && Number(max_lectures_per_day) <= 10) {
      update.max_lectures_per_day = Number(max_lectures_per_day);
    }
    const parsedDays = parseStudyDays(study_days);
    if (parsedDays !== null) {
      update.study_days = parsedDays;
    }
    if (day_hours !== undefined) {
      const parsedDayHours = parseDayHours(day_hours);
      if (parsedDayHours !== null) update.day_hours = parsedDayHours;
    }
    if (day_starts !== undefined) {
      const parsedDayStarts = parseDayStarts(day_starts);
      if (parsedDayStarts !== null) update.day_starts = parsedDayStarts;
    }
    const parsedScope = parsePlanScope(plan_scope);
    if (parsedScope !== null) {
      update.plan_scope = parsedScope;
    }
    const parsedPacing = parseCoursePacing(course_pacing);
    if (parsedPacing !== null) {
      update.course_pacing = parsedPacing;
    }
    if (block_days != null) {
      const parsedBlockDays = parseBlockDays(block_days);
      if (parsedBlockDays !== null) update.block_days = parsedBlockDays;
    }
    const parsedCourseOrder = parseCourseOrder(course_order);
    if (parsedCourseOrder !== null) {
      update.course_order = parsedCourseOrder;
    }
    saveSettings(db, update, userId);
    res.json({ ok: true, ...getSettings(db, userId) });
  });

  // Update per-course recorded lecture count for study planning
  router.put("/studyplan/lectures", (req, res) => {
    const userId = req.user!.id;
    const code = typeof req.body?.course_code === "string" ? req.body.course_code.trim().toUpperCase() : "";
    const count = Number(req.body?.lecture_count);
    if (!code || !Number.isInteger(count) || count < 0 || count > 80) {
      return res.status(400).json({ error: "ข้อมูลรหัสวิชาหรือจำนวนเทปไม่ถูกต้อง" });
    }
    const counts = getCourseLectureCounts(db, userId);
    counts[code] = count;
    setSetting(db, "sp_course_lectures", JSON.stringify(counts), userId);
    res.json({ ok: true, course_lectures: counts });
  });

  // List courses available for planning (with exam + chapters)
  router.get("/studyplan/courses", (req, res) => {
    const userId = req.user!.id;
    const today = bangkokToday();
    const courses = getCoursesForPlanning(db, today, userId);
    res.json({ courses, today });
  });

  // Update a chapter's page count
  router.put("/studyplan/chapters/:id", (req, res) => {
    const userId = req.user!.id;
    const id = Number(req.params.id);
    const pageCount = Number(req.body.page_count);
    if (!pageCount || pageCount < 1) return res.status(400).json({ error: "page_count ต้อง >= 1" });
    db.prepare("UPDATE chapters SET page_count = ? WHERE id = ? AND user_id = ?").run(pageCount, id, userId);
    res.json({ ok: true });
  });

  // Resize a course's chapter list cleanly (keeps leading chapters & edited page counts intact; 0 removes all).
  router.put("/studyplan/courses/:code/chapters", (req, res) => {
    const userId = req.user!.id;
    const courseCode = typeof req.params.code === "string" ? req.params.code.trim().toUpperCase() : "";
    const count = Number(req.body?.count);
    if (!courseCode || !Number.isInteger(count) || count < 0 || count > 40) {
      return res.status(400).json({ error: "จำนวนบทต้องอยู่ระหว่าง 0–40" });
    }
    const lang = req.body?.lang === "en" ? "en" : "th";
    const existing = db.prepare(
      "SELECT id, sort_order FROM chapters WHERE user_id = ? AND course_code = ? ORDER BY sort_order ASC, id ASC",
    ).all(userId, courseCode) as Array<{ id: number; sort_order: number }>;

    db.transaction(() => {
      if (count < existing.length) {
        const toRemove = existing.slice(count);
        for (const row of toRemove) {
          db.prepare("UPDATE questions SET chapter_id = NULL WHERE chapter_id = ?").run(row.id);
          db.prepare("UPDATE study_tasks SET chapter_id = NULL WHERE chapter_id = ?").run(row.id);
          db.prepare("DELETE FROM material_chunks WHERE chapter_id = ?").run(row.id);
          db.prepare("DELETE FROM chapters WHERE id = ? AND user_id = ?").run(row.id, userId);
        }
      } else if (count > existing.length) {
        const now = new Date().toISOString();
        const nextOrderBase = existing.length ? Math.max(...existing.map((r) => r.sort_order)) + 1 : 0;
        const insert = db.prepare(
          "INSERT INTO chapters (user_id, course_code, name, sort_order, ai_suggested, created_at) VALUES (?, ?, ?, ?, 0, ?)",
        );
        for (let i = existing.length; i < count; i++) {
          const name = lang === "en" ? `Chapter ${i + 1}` : `บทที่ ${i + 1}`;
          insert.run(userId, courseCode, name, nextOrderBase + (i - existing.length), now);
        }
      }
    })();

    res.json({ ok: true, count });
  });

  // Generate a new study plan
  router.post("/studyplan/generate", (req, res) => {
    const userId = req.user!.id;
    const today = bangkokToday();

    // What she has already ticked in the plan being replaced is kept, and not planned again.
    // Today's undone tasks are NOT carried verbatim (they may carry stale lecture counts/chapters),
    // and instead allow today to be freshly rescheduled with updated counts/settings.
    const old = db.prepare("SELECT id FROM study_plans WHERE status = 'active' AND user_id = ? ORDER BY id DESC LIMIT 1").get(userId) as { id: number } | undefined;
    const doneBefore = old
      ? (db.prepare("SELECT * FROM study_tasks WHERE plan_id = ? AND done = 1").all(old.id) as Array<TaskInsert & Carried & { done_at: string | null }>)
      : [];
    const todayUndoneCount = old
      ? (db.prepare("SELECT COUNT(*) AS n FROM study_tasks WHERE plan_id = ? AND done = 0 AND date = ?").get(old.id, today) as { n: number }).n
      : 0;
    // Archive any existing active plan
    db.prepare("UPDATE study_plans SET status = 'archived' WHERE status = 'active' AND user_id = ?").run(userId);

    const { tasks, feasibility, warnings } = generatePlan(db, userId, doneBefore, todayUndoneCount);
    const settings = getSettings(db, userId);

    const result = db.prepare(
      `INSERT INTO study_plans (user_id, status, generated_at, settings_json, feasibility, warnings_json)
       VALUES (?, 'active', ?, ?, ?, ?)`,
    ).run(userId, today, JSON.stringify({ ...settings, fingerprint: planFingerprint(db, userId, today) }), feasibility, JSON.stringify(warnings));

    const planId = result.lastInsertRowid as number;
    const keep = db.prepare(
      `INSERT INTO study_tasks (plan_id, course_code, date, task_type, chapter_id, lecture_no, description, page_start, page_end, minutes, sort_order, done, done_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const t of doneBefore) keep.run(planId, t.course_code, t.date, t.task_type, t.chapter_id, t.lecture_no ?? null, t.description, t.page_start, t.page_end, t.minutes, t.done ? -1 : t.sort_order, t.done ? 1 : 0, t.done_at);

    const insert = db.prepare(
      `INSERT INTO study_tasks (plan_id, course_code, date, task_type, chapter_id, lecture_no, description, page_start, page_end, minutes, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );

    const insertMany = db.transaction((items: TaskInsert[]) => {
      for (const t of items) {
        insert.run(planId, t.course_code, t.date, t.task_type, t.chapter_id, t.lecture_no ?? null, t.description, t.page_start, t.page_end, t.minutes, t.sort_order);
      }
    });
    insertMany(tasks);

    res.json({ planId, taskCount: tasks.length, feasibility, warnings });
  });

  // Get active plan
  router.get("/studyplan", (req, res) => {
    const userId = req.user!.id;
    const plan = db.prepare("SELECT * FROM study_plans WHERE status = 'active' AND user_id = ? ORDER BY id DESC LIMIT 1").get(userId) as
      | { id: number; status: string; generated_at: string; feasibility: string; warnings_json: string; settings_json: string | null }
      | undefined;

    if (!plan) return res.json({ plan: null, tasks: [], statuses: [] });

    const today = bangkokToday();
    const planScope = planScopeFromSettingsJson(plan.settings_json);
    const activeSettings = getSettings(db, userId);
    const hasRetake = nextExamByCourse(db, userId, addDaysISO(today, 1), "retake").size > 0;
    const hasRegular = nextExamByCourse(db, userId, addDaysISO(today, 1), "regular").size > 0;
    const examKindByCourse = new Map<string, string>();
    for (const [code, info] of nextExamByCourse(db, userId, addDaysISO(today, -1), "all")) examKindByCourse.set(code, info.exam_kind);
    for (const [code, info] of nextExamByCourse(db, userId, addDaysISO(today, -1), planScope)) examKindByCourse.set(code, info.exam_kind);

    const rawTasks = db.prepare(
      `SELECT st.*, ch.name AS chapter_name, COALESCE(NULLIF(c.name_th,''),c.name_en) AS course_name
       FROM study_tasks st
       LEFT JOIN chapters ch ON ch.id = st.chapter_id
       JOIN courses c ON c.code = st.course_code
       WHERE st.plan_id = ?
       ORDER BY st.date ASC, st.sort_order ASC`,
    ).all(plan.id) as Array<{ course_code: string; task_type: string; lecture_no?: number | null; done: number } & Record<string, unknown>>;

    const statuses = getCourseStatuses(db, userId, plan.id, today, planScope);
    // Courses in the plan with no exam ahead any more (exam over, or no longer hers this term):
    // their unfinished tasks are not "overdue" — there is nothing left to do them for.
    const ahead = new Set(getCoursesForPlanning(db, addDaysISO(today, -1), userId, planScope).map((c) => c.course_code));
    const tasks = rawTasks
      .filter((t) => planScope === "all" || !(t.done && !ahead.has(t.course_code)))
      .map((t) => ({
        ...t,
        task_type: t.lecture_no != null ? "watch" : t.task_type,
        exam_kind: examKindByCourse.get(t.course_code) ?? null,
      }));
    const expired = [...new Set((tasks as { course_code: string }[]).map((t) => t.course_code))].filter((c) => !ahead.has(c)).sort();

    res.json({
      plan: {
        id: plan.id,
        generated_at: plan.generated_at,
        feasibility: plan.feasibility,
        warnings: JSON.parse(plan.warnings_json || "[]"),
        stale: planIsStale(db, userId, plan, today),
        plan_scope: planScope,
      },
      tasks,
      expired,
      statuses,
      today,
      plan_scope: activeSettings.plan_scope ?? "all",
      has_retake: hasRetake,
      has_regular: hasRegular,
    });
  });

  // Toggle task done/undone
  router.post("/studyplan/tasks/:id/toggle", (req, res) => {
    const userId = req.user!.id;
    const id = Number(req.params.id);
    const task = db.prepare(
      `SELECT st.id, st.done FROM study_tasks st
       JOIN study_plans sp ON sp.id = st.plan_id
       WHERE st.id = ? AND sp.user_id = ?`,
    ).get(id, userId) as { id: number; done: number } | undefined;
    if (!task) return res.status(404).json({ error: "ไม่พบงานนี้" });

    const newDone = task.done ? 0 : 1;
    const doneAt = newDone ? new Date().toISOString() : null;
    db.prepare("UPDATE study_tasks SET done = ?, done_at = ? WHERE id = ?").run(newDone, doneAt, id);
    res.json({ id, done: newDone });
  });

  // Reschedule: move overdue undone tasks to future dates while keeping each course's lectures
  // and chapter reading/quiz tasks in canonical sequential order across days >= today.
  router.post("/studyplan/reschedule", (req, res) => {
    const userId = req.user!.id;
    const plan = db.prepare("SELECT id, settings_json FROM study_plans WHERE status = 'active' AND user_id = ? ORDER BY id DESC LIMIT 1").get(userId) as { id: number; settings_json: string | null } | undefined;
    if (!plan) return res.status(404).json({ error: "ไม่มีแผนที่ใช้งานอยู่" });

    const today = bangkokToday();
    const settings = getSettings(db, userId);

    const allPlanTasks = db.prepare(
      `SELECT st.id, st.course_code, st.date, st.task_type, st.chapter_id, st.lecture_no,
              st.page_start, st.minutes, st.sort_order, st.done, ch.sort_order AS ch_sort_order
       FROM study_tasks st
       LEFT JOIN chapters ch ON ch.id = st.chapter_id
       WHERE st.plan_id = ?
       ORDER BY st.date ASC, st.sort_order ASC, st.id ASC`,
    ).all(plan.id) as RescheduleTaskRow[];

    const overdue = allPlanTasks.filter((t) => t.done === 0 && t.date < today);
    if (overdue.length === 0) return res.json({ rescheduled: 0, noTime: [], expired: [] });

    // A task moves to a day with room, before its course's exam: never to the exam day or after it.
    const examOf = new Map(getCoursesForPlanning(db, addDaysISO(today, -1), userId, planScopeFromSettingsJson(plan.settings_json)).map((c) => [c.course_code, c.exam_date]));
    const noTime = new Set<string>(), expired = new Set<string>();
    for (const t of overdue) {
      if (!examOf.has(t.course_code)) expired.add(t.course_code);
    }

    const activeOverdue = overdue.filter((t) => examOf.has(t.course_code));
    if (activeOverdue.length === 0) {
      return res.json({ rescheduled: 0, noTime: [], expired: [...expired].sort() });
    }

    const last = [...examOf.values()].sort().pop() ?? today;
    const capacity = dayCapacity(db, userId, settings, today, addDaysISO(last, -1));

    let usedByDate: Record<string, number> = {};
    let lecturesByDate: Record<string, number> = {};
    for (const t of allPlanTasks) {
      if (t.date < today) continue;
      usedByDate[t.date] = (usedByDate[t.date] ?? 0) + t.minutes;
      if (t.lecture_no != null) lecturesByDate[t.date] = (lecturesByDate[t.date] ?? 0) + 1;
    }

    const coursesWithOverdueContent = [...new Set(
      activeOverdue.filter((t) => !isPreExamReviewTask(t)).map((t) => t.course_code),
    )].sort((a, b) => (examOf.get(a)!.localeCompare(examOf.get(b)!) || a.localeCompare(b)));

    let maxSort = allPlanTasks.reduce((m, t) => Math.max(m, t.sort_order), 0);
    let rescheduled = 0;
    const pendingUpdates: Array<{ id: number; date: string; sort_order: number }> = [];

    for (const courseCode of coursesWithOverdueContent) {
      const examDate = examOf.get(courseCode)!;
      const courseContent = allPlanTasks
        .filter((t) => t.course_code === courseCode && t.done === 0 && !isPreExamReviewTask(t))
        .sort(compareRescheduleContentTasks);

      const usedWithoutCourse: Record<string, number> = { ...usedByDate };
      const lecturesWithoutCourse: Record<string, number> = { ...lecturesByDate };
      for (const t of courseContent) {
        if (t.date < today) continue;
        usedWithoutCourse[t.date] = Math.max(0, (usedWithoutCourse[t.date] ?? 0) - t.minutes);
        if (t.lecture_no != null) {
          lecturesWithoutCourse[t.date] = Math.max(0, (lecturesWithoutCourse[t.date] ?? 0) - 1);
        }
      }

      const candidate = [...courseContent];
      const droppedOverdue: RescheduleTaskRow[] = [];
      let pack = tryPackCourseContent(
        candidate, examDate, capacity, usedWithoutCourse, lecturesWithoutCourse, settings.max_lectures_per_day, today,
      );
      while (pack.failedFuture) {
        let removeIdx = -1;
        for (let i = candidate.length - 1; i >= 0; i--) {
          if (candidate[i].date < today) {
            removeIdx = i;
            break;
          }
        }
        if (removeIdx < 0) break;
        const [removed] = candidate.splice(removeIdx, 1);
        droppedOverdue.push(removed);
        pack = tryPackCourseContent(
          candidate, examDate, capacity, usedWithoutCourse, lecturesWithoutCourse, settings.max_lectures_per_day, today,
        );
      }

      if (pack.failedFuture) {
        // Existing future tasks could not fit under current capacity settings; leave untouched.
        noTime.add(courseCode);
        continue;
      }

      usedByDate = pack.used;
      lecturesByDate = pack.lectures;
      if (pack.unplacedOverdue.length > 0 || droppedOverdue.length > 0) {
        noTime.add(courseCode);
      }

      if (pack.placed.some((p) => p.date !== p.task.date)) {
        for (const { task, date } of pack.placed) {
          if (task.date < today) rescheduled++;
          pendingUpdates.push({ id: task.id, date, sort_order: ++maxSort });
        }
      }
    }

    // Overdue 7-day pre-exam review/quiz/mock tasks stay independent of content tracks.
    for (const task of activeOverdue.filter((t) => isPreExamReviewTask(t))) {
      const exam = examOf.get(task.course_code)!;
      let placed = false;
      for (let d = today; d < exam; d = addDaysISO(d, 1)) {
        const used = usedByDate[d] || 0;
        if ((capacity[d] ?? 0) - used >= task.minutes) {
          pendingUpdates.push({ id: task.id, date: d, sort_order: ++maxSort });
          usedByDate[d] = used + task.minutes;
          rescheduled++;
          placed = true;
          break;
        }
      }
      if (!placed) noTime.add(task.course_code);
    }

    if (pendingUpdates.length > 0) {
      const update = db.prepare("UPDATE study_tasks SET date = ?, sort_order = ? WHERE id = ?");
      db.transaction(() => {
        for (const u of pendingUpdates) update.run(u.date, u.sort_order, u.id);
      })();
    }

    res.json({ rescheduled, noTime: [...noTime].sort(), expired: [...expired].sort() });
  });

  // ICS export (a browser and the iPhone app, with their own session). The Android app saves the
  // same file through a one-time address instead (downloadLinks.ts), so its download manager never
  // gets her session.
  router.get("/studyplan/ics", (req, res) => {
    const ics = studyPlanIcs(db, req.user!.id);
    if (ics === null) return res.status(404).send("ไม่มีแผน");
    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${STUDY_PLAN_ICS_FILE}"`);
    res.send(ics);
  });

  return router;
}

/** The name the study plan's calendar file is saved under (in a browser and in the apps). */
export const STUDY_PLAN_ICS_FILE = "studyos-plan.ics";

/**
 * Her active study plan's tasks still to do, as an iCalendar file; null when she has no active plan.
 * The one source of the file: GET /api/studyplan/ics and the Android app's one-time address
 * (downloadLinks.ts) both send exactly this.
 */
export function studyPlanIcs(db: DB, userId: string): string | null {
  const plan = db.prepare("SELECT id FROM study_plans WHERE status = 'active' AND user_id = ? ORDER BY id DESC LIMIT 1").get(userId) as { id: number } | undefined;
  if (!plan) return null;
  const tasks = db.prepare(
    `SELECT date, description, minutes, course_code, task_type, lecture_no FROM study_tasks WHERE plan_id = ? AND done = 0 ORDER BY date, sort_order`,
  ).all(plan.id) as Array<{ date: string; description: string; minutes: number; course_code: string; task_type: string; lecture_no?: number | null }>;
  return tasksToICS(tasks, getSettings(db, userId));
}
