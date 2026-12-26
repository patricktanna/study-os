import { withBase } from "./base.ts";
import { announcePlanningChanged, planningMutationSource } from "./planningChanges.ts";
import { ACCOUNT_HEADER, DATA_HEADER, EXPECT_HEADER, dataGeneration, dropOfflineCopy, forgetOfflineCopy, isAnotherAccounts, signedInAccount } from "./offlineCopy.ts";
import { errorText } from "./errorText.ts";
import { POLICY_SHA256, POLICY_VERSION } from "./legal/policy.ts";
/** Client-side fetch helpers + shared types for the Phase 2 screens. */

/** A study task of today, from her active plan. */
export type TodayStudyTask = { id: number; course_code: string; name_th: string; name_en: string | null; task_type: "read" | "quiz" | "review" | "mock"; description: string; minutes: number; done: number };

export type CoursePrepExam = {
  date: string;
  slot: string | null;
  kind: "etesting" | "final" | "own" | "retake";
  start: string | null;
  end: string | null;
  seat: string | null;
  daysLeft: number;
};

/** Per-course prep metadata for Today's classes and Timetable rows. */
export type CoursePrepSummary = {
  summaries: number;
  recordings: number;
  hasOnDemand: boolean;
  notes: number;
  quizReady: boolean;
  hasLectureQuiz: boolean;
  dueCards: number;
  nextExam: CoursePrepExam | null;
  todayTasks: TodayStudyTask[];
};

export type TodayData = {
  term: string;
  today: string;
  weekday: number;
  classes: ClassSession[];
  /** With no class today: the next day of the week that has classes. */
  nextClasses?: { weekday: number; classes: ClassSession[] } | null;
  nextExam: {
    course_code: string;
    name_th: string;
    name_en: string | null;
    date: string;
    slot: string | null;
    /** A booked e-Test (before the final), the final, a faculty-arranged exam she dated, or a retake exam. */
    kind: "etesting" | "final" | "own" | "retake";
    start: string | null;
    end: string | null;
    /** Her room and seat, as she copied them from e-Service. */
    seat: string | null;
    daysLeft: number;
  } | null;
  dueFlashcards: number;
  reminders: ReminderOccurrence[];
  chosenCourses: number;
  canChooseCourses: boolean;
  studyToday: { hasPlan: boolean; tasks: TodayStudyTask[]; overdue: number };
  coursePrep?: Record<string, CoursePrepSummary>;
};

export type ReminderRule = {
  id: number;
  kind: "reminder" | "todo" | "event";
  title: string;
  note: string | null;
  course_code: string | null;
  course_name_th: string | null;
  course_name_en: string | null;
  date: string | null;
  time: string | null;
  /** Events only: when it ends. */
  end_time: string | null;
  repeat: "none" | "daily" | "weekdays" | "weekly" | "monthly";
  repeat_until: string | null;
};
/** A rule on one day. `on` is "" for a to-do with no date. */
export type ReminderOccurrence = ReminderRule & { on: string; done: boolean; overdue: boolean };
/** A rule in the manage list: `next` is the next day it falls on. */
export type ReminderListItem = ReminderRule & { next: string | null; finished: boolean; overdue: boolean };

export type ClassSession = {
  course_code: string;
  name_th: string;
  name_en: string | null;
  weekday: number;
  start_time: string;
  end_time: string;
  room: string | null;
  section?: string | null;
};

export type WeekData = {
  term: string;
  campus?: "central" | "regional";
  separateSchedule?: boolean;
  classes: ClassSession[];
  noScheduledLectures?: { course_code: string; name_th: string; name_en: string | null }[];
  unscheduledCourses?: { course_code: string; name_th: string; name_en: string | null }[];
  /** False until the student has chosen their courses for the term. */
  chosen?: boolean;
  coursePrep?: Record<string, CoursePrepSummary>;
};

export type Exam = {
  course_code: string;
  name_th: string;
  name_en: string | null;
  date: string;
  start: string;
  end: string;
  slot: string | null;
  location: string | null;
  daysLeft: number;
};

export type ExamsData = {
  term: string;
  today: string;
  campus?: "central" | "regional";
  exams: Exam[];
  clashes: Array<{ date: string; courses: string[] }>;
  /** Courses whose exam the faculty arranges itself: the university publishes no date. */
  facultyArranged?: { course_code: string; name_th: string; name_en: string | null; note: string }[];
  /** False until the student has chosen their courses for the term: nothing is listed until then. */
  chosen?: boolean;
  /** Her e-Testing bookings, dates she entered and seats, by course (server/src/myExams.ts). */
  mine?: MyExam[];
  /** Dedicated retake exam tracking (server/src/retakeExams.ts). */
  retakes?: RetakeExam[];
};

export type RetakeOffering = {
  retake_cycle: string;
  campus: "central" | "regional";
  course_code: string;
  exam_date: string | null;
  exam_slot: string | null;
  start_time: string | null;
  end_time: string | null;
  exam_note: string | null;
};

export type RetakeExam = {
  id: number;
  course_code: string;
  name_th: string;
  name_en: string | null;
  credits: number;
  original_term_id: string;
  retake_cycle: string;
  campus: "central" | "regional";
  exam_date: string | null;
  exam_slot?: string | null;
  start_time: string | null;
  end_time: string | null;
  seat: string | null;
  status: "PENDING" | "PASSED" | "FAILED";
  grade: string | null;
  note: string | null;
  official_exam_note?: string | null;
  daysLeft: number | null;
};

export type CreditTransferRecord = {
  id: number;
  course_code: string;
  name_th: string;
  name_en: string | null;
  credits: number;
  source_institution: string | null;
  source_course_code: string | null;
  transfer_type: "external" | "internal";
  counts_in_gpa: boolean;
  grade: string | null;
  approved_term_id: string | null;
  note: string | null;
};

export type CreditExemptionRecord = {
  id: number;
  category: "GE" | "CORE" | "PROFESSIONAL" | "MAJOR_REQ" | "MAJOR_ELEC" | "MINOR" | "FACULTY_ELEC" | "FREE";
  credits: number;
  source_institution: string | null;
  note: string | null;
};

export type CreditTransfersData = {
  transfers: CreditTransferRecord[];
  exemptions: CreditExemptionRecord[];
  summary: { transferCount: number; transferCredits: number; exemptionCount: number; exemptionCredits: number; totalCredits: number };
};

export type IisTransferVerdict = "ge_exact" | "free_eligible" | "major_unverified" | "iis_exact" | "unknown";

export type IisTransferPreviewData = {
  programs: Array<{ id: string; name_th: string; name_en: string; degree: string; total_credits: number }>;
  selectedProgramId: string | null;
  geCredits: number;
  freeCredits: number;
  geCourses: Array<{ code: string; name_th: string; name_en: string | null; credits: number; status: "passed" | "current" | "pending" }>;
  results: Array<{
    code: string;
    name_th: string | null;
    name_en: string | null;
    credits: number | null;
    source: "query" | "passed" | "current";
    userStatus: "passed" | "current" | null;
    verdict: IisTransferVerdict;
  }>;
};

export type EtestingStatus = "PENDING" | "PASSED" | "FAILED";

export type EtestingBooking = {
  course_code: string;
  centre: "central" | "regional";
  date: string;
  period: 1 | 2 | 3 | 4;
  location: string | null;
  status: EtestingStatus;
};

export type EligibleEtestingCourse = {
  course_code: string;
  name_th: string;
  name_en: string | null;
  has_essay: boolean;
};

export type EtestingBookingsData = {
  term: string;
  bookings: EtestingBooking[];
  eligible: EligibleEtestingCourse[];
  days: { central: string[]; regional: string[] };
  centres: { central: string | null; regional: string | null };
  periods: Record<string, [string, string]>;
};

/** One of her courses' exams this term, from every source (server/src/myExams.ts). */
export type MyExam = {
  course_code: string;
  name_th: string;
  name_en: string | null;
  final: { date: string; slot: string | null; start: string; end: string } | null;
  facultySet: boolean;
  own: { date: string; start: string | null; end: string | null } | null;
  booking: { date: string; period: number; centre: string; start: string; end: string; location: string | null; status: EtestingStatus } | null;
  seat: string | null;
  next: { date: string; kind: "etesting" | "final" | "own"; start: string | null; end: string | null } | null;
};

// ---------- Calendar ----------
export type CalEvent = {
  /** "etesting": the university's e-Testing days (registration, testing); "etbooked": an e-Testing exam she booked. */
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
  /** Set for reminders and to-dos: the rule this occurrence comes from. */
  reminder_id?: number;
  repeat?: string;
};

export type CalendarData = {
  month: string;
  term: string;
  today: string;
  events: Record<string, CalEvent[]>;
  coursePrep?: Record<string, CoursePrepSummary>;
};

/** Fired when the server says the student is no longer signed in. */
export const SIGNED_OUT = "studyos:signed-out";
/** Fired when the server says the current privacy notice must be read first (server/src/privacyNotice.ts). */
export const NOTICE_REQUIRED = "studyos:notice-required";

/**
 * Every request goes through here, so two things are handled in one place:
 * - no connection: fail with a clear OFFLINE error instead of a raw exception;
 * - the session has ended (401): tell the app, which returns to the login page;
 * - an answer that belongs to another account (the X-Account header, server/src/accountHeader.ts),
 *   such as an offline copy kept on a shared device: never shown; the copies are deleted and the
 *   app returns to the login page (offlineCopy.ts, owner 2026-12-02, decision 4(a)). Each request
 *   also says which account this page is signed in as (X-Expect-Account), so a page left open for
 *   someone else can never save into the account now signed in on the browser (the server answers
 *   409 OTHER_ACCOUNT instead);
 * - an answer from before a Reset of her data (X-Account-Data): an offline copy, never shown; and
 *   when her data was reset on another device since this page loaded, the page starts again;
 * - the privacy notice must be acknowledged first (403 PRIVACY_NOTICE_REQUIRED): tell the app; and
 *   when the server's policy is not the one this page was built with, load the page again first, so
 *   the notice always comes from the current build (an old page's notice text may no longer exist).
 */
async function send(url: string, init?: RequestInit): Promise<Response> {
  let r: Response;
  const account = signedInAccount();
  const headers = new Headers(init?.headers);
  if (account) headers.set(EXPECT_HEADER, account);
  try {
    r = await fetch(withBase(url), { ...init, headers });
  } catch {
    // Multipart uploads (files/photos from iCloud/Files or large bodies) can reject fetch()
    // even while the device is online; surface an upload error rather than claiming offline.
    if (init?.body instanceof FormData && (typeof navigator === "undefined" || navigator.onLine !== false)) {
      throw { error: errorText("status.uploadFailed"), code: "UPLOAD_NETWORK_FAILED" } as ApiError;
    }
    throw { error: errorText("status.offline"), code: "OFFLINE" } as ApiError;
  }
  if (r.status === 401 && !url.startsWith("/api/auth/")) window.dispatchEvent(new Event(SIGNED_OUT));
  if (isAnotherAccounts(r.headers.get(ACCOUNT_HEADER))) {
    void forgetOfflineCopy();
    window.dispatchEvent(new Event(SIGNED_OUT));
    throw { error: errorText("auth.otherAccount"), code: "OTHER_ACCOUNT" } as ApiError;
  }
  const generation = dataGeneration(r.headers.get(ACCOUNT_HEADER), r.headers.get(DATA_HEADER));
  if (generation === "older") {
    // A copy the offline worker kept from before a Reset: the network did not answer.
    void dropOfflineCopy();
    throw { error: errorText("status.offline"), code: "OFFLINE" } as ApiError;
  }
  if (generation === "newer") {
    // Her data was reset on another device: start this page again, from what is there now.
    await dropOfflineCopy();
    window.location.replace(withBase("/"));
    throw { error: errorText("status.offline"), code: "RELOADING" } as ApiError;
  }
  // The policy changed while the app was open (or this page is older than the change): the app shows
  // the notice over what she is doing (App.tsx), and the request fails as usual.
  if (r.status === 403) {
    const code = await r.clone().json().then((b: { code?: string } | null) => b?.code, () => undefined);
    if (code === "PRIVACY_NOTICE_REQUIRED") {
      const body = (await r.clone().json().catch(() => null)) as { version?: unknown; sha256?: unknown } | null;
      if (!reloadIfOtherPolicy(body?.version, body?.sha256)) window.dispatchEvent(new Event(NOTICE_REQUIRED));
    }
  }
  return r;
}

/**
 * The server's policy (version and text) is not the one this page was built with: load the page again,
 * and the new build shows the current notice (an old page's notice text may no longer exist on the
 * server). Once per server policy, so a page that cannot get the new build (an offline worker still
 * on the old one) never loops. True when it reloads.
 */
const RELOADED_FOR = "studyos.reloadedForPolicy";
export function reloadIfOtherPolicy(version: unknown, sha256: unknown): boolean {
  if (typeof version !== "string" || typeof sha256 !== "string") return false;
  if (version === POLICY_VERSION && sha256 === POLICY_SHA256) return false;
  const server = `${version}:${sha256}`;
  let already: string | null = null;
  try { already = sessionStorage.getItem(RELOADED_FOR); } catch { /* storage blocked */ }
  if (already === server) return false;
  try { sessionStorage.setItem(RELOADED_FOR, server); } catch { return false; /* could not remember: never risk a loop */ }
  window.location.reload();
  return true;
}

export async function getJSON<T>(url: string, init?: RequestInit): Promise<T> {
  // Never an answer kept from before (the server also says no-store): screens re-read after a save.
  const r = await send(url, { cache: "no-store", ...init });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return (await r.json()) as T;
}

// ---------- Phase 3: notes ----------
export type Course = { code: string; name_th: string; name_en: string | null; category: string };

export type KeyTerm = { term: string; definition: string };

export type NoteLearning = {
  id?: number;
  summary_md: string;
  key_terms: KeyTerm[];
  mindmap_md: string;
  topics: string[];
  image_paths?: string[];
  handwriting_image_index?: number | null;
  ai_skipped?: boolean;
  /** Saved without an AI summary because she has not said yes to AI (aiConsent.ts). */
  ai_off?: boolean;
};

export type NoteListItem = {
  id: number;
  lecture_no: number | null;
  course_code: string | null;
  course_name: string | null;
  course_name_en: string | null;
  title: string | null;
  created_at: string;
};

export type NoteDetail = {
  id: number;
  lecture_no: number | null;
  course_code: string | null;
  created_at: string;
  title: string | null;
  raw_text: string | null;
  image_paths: string[];
  handwriting_image_index?: number | null;
  ai_summary_md: string | null;
  summary_edited: boolean;
  ai_mindmap_md: string | null;
  key_terms: KeyTerm[];
  topics: string[];
};

/** One result of a note search (GET /api/notes/search). */
export type NoteHit = { id: number; course_code: string | null; title: string | null; created_at: string; snippet: string };

export type ApiError = { error: string; code?: string };

/** POST multipart form; returns parsed JSON or throws an ApiError-shaped error. */
export async function postForm<T>(url: string, form: FormData): Promise<T> {
  const r = await send(url, { method: "POST", body: form });
  const data = await r.json().catch(() => ({ error: "unknown" }));
  if (!r.ok) throw data as ApiError;
  return data as T;
}

/** POST JSON; returns parsed JSON or throws an ApiError-shaped error. */
export async function postJSON<T>(url: string, body: unknown): Promise<T> {
  const r = await send(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({ error: "unknown" }));
  if (!r.ok) throw data as ApiError;
  const planningSource = planningMutationSource(url, "POST");
  if (planningSource) announcePlanningChanged(planningSource);
  return data as T;
}

/** PUT JSON; returns parsed JSON or throws. */
export async function putJSON<T>(url: string, body: unknown): Promise<T> {
  const r = await send(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({ error: "unknown" }));
  if (!r.ok) throw data as ApiError;
  const planningSource = planningMutationSource(url, "PUT");
  if (planningSource) announcePlanningChanged(planningSource);
  return data as T;
}

/** PATCH JSON; returns parsed JSON or throws. */
export async function patchJSON<T>(url: string, body: unknown): Promise<T> {
  const r = await send(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({ error: "unknown" }));
  if (!r.ok) throw data as ApiError;
  const planningSource = planningMutationSource(url, "PUT");
  if (planningSource) announcePlanningChanged(planningSource);
  return data as T;
}

/** DELETE request; returns parsed JSON or throws. */
export async function deleteJSON<T>(url: string): Promise<T> {
  const r = await send(url, { method: "DELETE" });
  const data = await r.json().catch(() => ({ error: "unknown" }));
  if (!r.ok) throw data as ApiError;
  const planningSource = planningMutationSource(url, "DELETE");
  if (planningSource) announcePlanningChanged(planningSource);
  return data as T;
}

// ---------- Phase 1 (materials / chapters) ----------
export type Material = {
  id: number;
  course_code: string;
  course_name?: string;
  filename: string;
  file_type: "pdf" | "image" | "text";
  material_kind: "textbook" | "past_exam" | "notes" | "other";
  file_size: number;
  total_pages: number | null;
  pages_done: number;
  upload_status: "pending" | "processing" | "done" | "error";
  error_message?: string;
  created_at: string;
};

export type MaterialPage = {
  page_num: number;
  extracted_text: string | null;
  extraction_method: "pdf_text" | "ai_ocr" | "manual" | null;
  confidence: number | null;
  image_path: string | null;
};

export type Chapter = {
  id: number;
  course_code: string;
  name: string;
  sort_order: number;
  ai_suggested: number;
  created_at: string;
};

// ---------- Phase 4: quiz ----------
export type QuizQuestion = {
  id: number;
  topic: string;
  question: string;
  type: "short" | "mcq";
  choices: string[];
};

export type AnswerResult = {
  score: number;
  feedback: string;
  modelAnswer: string;
  flashcardCreated: boolean;
  explanation?: string | null;
  sourceRef?: { chapter_id?: number; chapter_name?: string; material_ids?: number[]; source_page?: number | null } | null;
};

// ---------- Phase 8: mock exam ----------
export type MockCourse = {
  code: string;
  name_th: string;
  name_en: string | null;
  daysToExam: number;
  bankCount: number;
  available: boolean;
};

export type MockResult = {
  score: number;
  maxScore: number;
  questionCount: number;
  weakTopics: { name: string; mastery: number }[];
};

export type MockChapterScore = {
  chapter_id: number;
  name: string;
  score: number;
  max: number;
  pct: number;
  count: number;
};

export type GradeCutoff = { label: string; min_pct: number };

// ---------- Grades (began as the Phase 7 degree planner) ----------
export type PlanItem = {
  course_code: string | null;
  placeholder_label: string | null;
  name_th: string | null;
  name_en: string | null;
  credits: number;
  category: string | null;
  status: "PLANNED" | "PASSED" | "FAILED" | null;
  grade: string | null;
};

export type PlanTerm = {
  term_id: string;
  ord: number;
  max_credits: number;
  credits: number;
  items: PlanItem[];
  gpa: number | null;
};

export type GpaResult = {
  gpa: number | null;
  totalCredits: number;
  totalPoints: number;
  courseCount: number;
};

export type PlanGradeScale = { grade: string; points: number };

export type WhatIfResult = {
  currentGpa: number | null;
  whatIfGpa: number | null;
  currentCredits: number;
  whatIfCredits: number;
  change: number | null;
};

export type PlanData = {
  /** The terms she has courses in, with how each course went. */
  terms: PlanTerm[];
  /** Courses passed before she used the app: no term. */
  before: { course_code: string; name_th: string; name_en: string | null; credits: number; grade: string | null }[];
  blocked: { course_code: string; name_th: string; name_en?: string | null; dueTo: string[] }[];
  gpa: GpaResult;
  gradeScale: PlanGradeScale[];
  ungradedTransferCredits?: number;
};

// ---------- Phase 6: analytics ----------
export type CourseAnalytics = {
  code: string;
  name_th: string;
  name_en: string | null;
  difficulty: number;
  /** What her study plan gives it this week; null with no plan. */
  targetWeeklyHours: number | null;
  actualWeeklyHours: number;
  quizAverage: number | null;
  attempts: number;
  daysToExam: number | null;
  weakestTopics: { name: string; mastery: number }[];
  risk: "green" | "yellow" | "red";
  riskScore: number;
};

export type AnalyticsData = {
  term: string;
  weekStart: string;
  weeklyTarget: number | null;
  courses: CourseAnalytics[];
};

// ---------- Phase 5/Phase 2: flashcards (SM-2) ----------
export type DueCard = {
  id: number;
  box: number;
  easiness: number;
  interval: number;
  totalReviews: number;
  correctReviews: number;
  question: string;
  model_answer: string;
  type: "short" | "mcq";
  choices: string[];
  topic: string | null;
  course_code: string | null;
  course_name: string | null;
  course_name_en: string | null;
  chapter_name: string | null;
};

export type FlashcardStats = {
  total: number;
  due: number;
  byBox: Record<number, number>;
  avgEasiness: number;
  limit: number;
};

export type ReviewHistoryDay = {
  date: string;
  reviews: number;
  avg_confidence: number;
  correct: number;
};

export type WeaknessData = {
  courses: Array<{
    course_code: string;
    name_th: string;
    name_en: string | null;
    avg_mastery: number;
    min_mastery: number;
    topics: number;
  }>;
  weakTopics: Array<{
    course_code: string;
    topic: string;
    mastery_score: number;
    total_attempts: number;
    correct_attempts: number;
    chapter_name: string | null;
    course_name: string | null;
  }>;
  reviewStats: {
    total_cards: number;
    due: number;
    avg_easiness: number | null;
    avg_retention: number | null;
  };
};

// ---------- Phase 3: study planner ----------
export type PlanScope = "all" | "retake" | "regular";
export type CoursePacing = "mix" | "block" | "sequential";

export type PlanSettings = {
  weekday_hours: number;
  weekend_hours: number;
  reading_speed: number;
  blocked_dates: string[];
  /** Hours on a long day (6 h or more of her own events, such as a work shift). */
  workday_hours: number;
  /** Preferred start time (HH:MM) for Mon–Fri study sessions in exported calendar (.ics). */
  weekday_start?: string;
  /** Preferred start time (HH:MM) for Sat–Sun study sessions in exported calendar (.ics). */
  weekend_start?: string;
  /** Average minutes per recorded lecture video (default 60). */
  lecture_minutes?: number;
  /** Max recorded lecture tapes per day (0 = limited only by daily study hours). */
  max_lectures_per_day?: number;
  /** ISO weekdays the student studies (1 = Mon .. 7 = Sun). */
  study_days?: number[];
  /** Optional per-ISO-weekday ("1".."7") study hours (0..16). Null clears on save. */
  day_hours?: Record<string, number> | null;
  /** Optional per-ISO-weekday ("1".."7") preferred start time (HH:MM) for .ics export. Null clears on save. */
  day_starts?: Record<string, string> | null;
  /** Which upcoming exams to include: all, retake only, or current-term regular only. */
  plan_scope?: PlanScope;
  /** How courses are paced across days: daily round-robin ('mix'), N-day blocks ('block'), or one at a time ('sequential'). */
  course_pacing?: CoursePacing;
  /** Study days per course block when course_pacing === 'block' (default 3). */
  block_days?: number;
  /** Preferred course priority order (course codes) for block/sequential focus. */
  course_order?: string[];
  /** True when the user explicitly saved different weekday vs weekend hours. */
  has_custom_split?: boolean;
};

export type PlanChapter = {
  id: number;
  course_code: string;
  name: string;
  sort_order: number;
  page_count: number;
  mastery: number;
};

export type PlanCourse = {
  course_code: string;
  name_th: string;
  name_en: string | null;
  exam_date: string;
  /** What the plan prepares for: a booked e-Test, the final, a date she entered, or a retake exam. */
  exam_kind: "etesting" | "final" | "own" | "retake";
  chapters: PlanChapter[];
  total_pages: number;
  lecture_count?: number;
  ondemand_lectures?: number | null;
  ondemand_term?: string | null;
};

export type StudyTask = {
  id: number;
  plan_id: number;
  course_code: string;
  course_name: string;
  exam_kind?: "etesting" | "final" | "own" | "retake" | null;
  date: string;
  task_type: "read" | "quiz" | "review" | "mock" | "watch";
  chapter_id: number | null;
  chapter_name: string | null;
  lecture_no?: number | null;
  description: string;
  page_start: number | null;
  page_end: number | null;
  minutes: number;
  sort_order: number;
  done: number;
  done_at: string | null;
};

export type CourseStatus = {
  course_code: string;
  name_th: string;
  name_en?: string | null;
  exam_date: string;
  exam_kind?: "etesting" | "final" | "own" | "retake";
  days_left: number;
  total_tasks: number;
  done_tasks: number;
  total_minutes: number;
  done_minutes: number;
  overdue_tasks: number;
  status: "on_track" | "behind" | "critical";
  extra_hours_needed: number;
};

export type StudyPlanData = {
  plan: {
    id: number;
    generated_at: string;
    feasibility: "ok" | "tight" | "impossible";
    warnings: string[];
    /** Her courses, exams, chapters, hours or shifts changed since it was made. */
    stale: boolean;
    plan_scope?: PlanScope;
  } | null;
  tasks: StudyTask[];
  /** Courses in the plan with no exam ahead (over, or dropped): their tasks are not overdue. */
  expired?: string[];
  statuses: CourseStatus[];
  today: string;
  plan_scope?: PlanScope;
  has_retake?: boolean;
  has_regular?: boolean;
};
