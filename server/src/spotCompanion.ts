/**
 * Spot (Robodog) companion economy: study points, weekly streaks, 2-week / 1-week early-bird
 * exam readiness bonuses, 10 Thai-themed treats (with Gold & Holo-Aurora coat transformations),
 * weekly hidden Holo-Ball catch, and recyclable nut/bolt & coolant puddle cleanups.
 *
 * All tables reference users(id) ON DELETE CASCADE and are cleared by accountReset.ts.
 */
import { Router } from "express";
import { z } from "zod";
import type { DB } from "./db.js";
import { validatePetName } from "./spotNameFilter.js";

export const SWEATER_COST = 150;

export type SpotBaseCoat = "silver" | "sky" | "mint" | "peach" | "rose" | "midnight";
export type SpotCoat = SpotBaseCoat | "gold" | "aurora";
export const SPOT_BASE_COATS: readonly SpotBaseCoat[] = ["silver", "sky", "mint", "peach", "rose", "midnight"];
const BASE_COAT_SET = new Set<string>(SPOT_BASE_COATS);
export type SpotBuff = "electro" | "chayen" | "matcha" | "boba" | "pandan" | "spicy" | "mooping";
export type SpotMessKind = "nut_bolt" | "spring" | "gold_gear" | "coolant" | "chayen_coolant";

export type SpotTreatDef = {
  id: string;
  tier: 1 | 2 | 3 | 4;
  cost: number;
  energyGain: number;
  moodGain: number;
  coat?: SpotCoat;
  coatMinutes?: number;
  buff?: SpotBuff;
  buffMinutes?: number;
  reaction: "eat" | "spin" | "spicy" | "zoomies" | "zen" | "boba" | "gold" | "aurora" | "mooping";
};

export const SPOT_TREATS: readonly SpotTreatDef[] = [
  { id: "bolt_kibble", tier: 1, cost: 30, energyGain: 18, moodGain: 12, reaction: "eat" },
  { id: "pandan_biscuit", tier: 1, cost: 30, energyGain: 16, moodGain: 18, buff: "pandan", buffMinutes: 10, reaction: "spin" },
  { id: "electro_treat", tier: 2, cost: 60, energyGain: 28, moodGain: 24, buff: "electro", buffMinutes: 15, reaction: "eat" },
  { id: "mooping_skewer", tier: 2, cost: 60, energyGain: 30, moodGain: 22, buff: "mooping", buffMinutes: 15, reaction: "mooping" },
  { id: "somtum_spark", tier: 2, cost: 60, energyGain: 24, moodGain: 28, buff: "spicy", buffMinutes: 12, reaction: "spicy" },
  { id: "chayen_cell", tier: 3, cost: 110, energyGain: 45, moodGain: 34, buff: "chayen", buffMinutes: 20, reaction: "zoomies" },
  { id: "matcha_zen", tier: 3, cost: 110, energyGain: 42, moodGain: 38, buff: "matcha", buffMinutes: 25, reaction: "zen" },
  { id: "boba_plasma", tier: 3, cost: 110, energyGain: 36, moodGain: 42, buff: "boba", buffMinutes: 20, reaction: "boba" },
  { id: "mango_sticky_byte", tier: 4, cost: 200, energyGain: 60, moodGain: 60, coat: "gold", coatMinutes: 30, reaction: "gold" },
  { id: "galaxy_durian", tier: 4, cost: 200, energyGain: 60, moodGain: 60, coat: "aurora", coatMinutes: 30, reaction: "aurora" },
];

const TREAT_BY_ID = new Map(SPOT_TREATS.map((t) => [t.id, t]));
const FEED_ALLOWED_SCREENS = new Set(["quiz", "review", "mock"]);
const NAP_ALLOWED_SCREENS = new Set(["studyplan", "stats"]);

export type SpotMessItem = {
  id: string;
  kind: SpotMessKind;
  xPct: number;
  createdAt: string;
};

type StateRow = {
  user_id: string;
  enabled: number;
  points: number;
  lifetime_points: number;
  energy: number;
  mood: number;
  active_coat: SpotCoat;
  coat_expires_at: string | null;
  active_buff: string | null;
  buff_expires_at: string | null;
  last_fed_at: string | null;
  last_napped_at: string | null;
  last_played_at: string | null;
  last_cleaned_at: string | null;
  pouch_json: string;
  mess_json: string;
  discovered_hints_json: string;
  weekly_ball_week: string | null;
  weekly_ball_course: string | null;
  weekly_ball_found: number;
  pet_name?: string;
  base_coat?: string;
  sweater_owned?: number;
  sweater_on?: number;
  updated_at: string;
};

export type SpotStateResponse = {
  available: boolean;
  enabled: boolean;
  petName: string;
  baseCoat: SpotBaseCoat;
  sweaterOwned: boolean;
  sweaterOn: boolean;
  sweaterCost: number;
  points: number;
  lifetimePoints: number;
  energy: number;
  mood: number;
  sleepyStandby: boolean;
  activeCoat: SpotCoat;
  coatExpiresAt: string | null;
  activeBuff: SpotBuff | null;
  buffExpiresAt: string | null;
  pouch: Record<string, number>;
  messes: SpotMessItem[];
  discoveredHints: string[];
  weeklyBall: {
    week: string;
    courseCode: string | null;
    found: boolean;
  };
  streak: {
    currentWeeks: number;
    activeDaysThisWeek: number;
    targetDaysPerWeek: number;
    multiplier: number;
  };
  earlyBird: {
    enrolledCourses: number;
    readyTwoWeeks: number;
    readyOneWeek: number;
    targetCourses: number;
    claimedTwoWeeks: boolean;
    claimedOneWeek: boolean;
  };
  recentAwards: Array<{ kind: string; points: number; createdAt: string }>;
  treats: readonly SpotTreatDef[];
};

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

/** ISO week key in Asia/Bangkok (UTC+7), e.g. "2026-W50". */
export function bangkokIsoWeek(now = new Date()): string {
  const bkk = new Date(now.getTime() + 7 * 3600_000);
  const d = new Date(Date.UTC(bkk.getUTCFullYear(), bkk.getUTCMonth(), bkk.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function bangkokDateStr(now = new Date()): string {
  const bkk = new Date(now.getTime() + 7 * 3600_000);
  return bkk.toISOString().slice(0, 10);
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function ensureState(db: DB, userId: string, now: Date): StateRow {
  const existing = db.prepare("SELECT * FROM spot_companion_state WHERE user_id = ?").get(userId) as StateRow | undefined;
  if (existing) return existing;
  const iso = now.toISOString();
  db.prepare(
    "INSERT OR IGNORE INTO spot_companion_state (user_id, updated_at) VALUES (?, ?)",
  ).run(userId, iso);
  return db.prepare("SELECT * FROM spot_companion_state WHERE user_id = ?").get(userId) as StateRow;
}

function awardOnce(
  db: DB,
  userId: string,
  eventKey: string,
  kind: string,
  points: number,
  now: Date,
  meta: Record<string, unknown> = {},
): boolean {
  if (points <= 0) return false;
  const res = db
    .prepare(
      "INSERT OR IGNORE INTO spot_point_events (user_id, event_key, kind, points, meta_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(userId, eventKey, kind, points, JSON.stringify(meta), now.toISOString());
  if (res.changes === 0) return false;
  db.prepare(
    "UPDATE spot_companion_state SET points = points + ?, lifetime_points = lifetime_points + ?, updated_at = ? WHERE user_id = ?",
  ).run(points, points, now.toISOString(), userId);
  return true;
}

function grantFreeTreat(db: DB, userId: string, treatId: string, count = 1, now = new Date()): void {
  const row = ensureState(db, userId, now);
  const pouch = parseJson<Record<string, number>>(row.pouch_json, {});
  pouch[treatId] = (pouch[treatId] ?? 0) + count;
  db.prepare("UPDATE spot_companion_state SET pouch_json = ?, updated_at = ? WHERE user_id = ?")
    .run(JSON.stringify(pouch), now.toISOString(), userId);
}

function addDiscoveredHint(db: DB, userId: string, hintId: string, now: Date): void {
  const row = ensureState(db, userId, now);
  const hints = parseJson<string[]>(row.discovered_hints_json, []);
  if (!hints.includes(hintId)) {
    hints.push(hintId);
    db.prepare("UPDATE spot_companion_state SET discovered_hints_json = ?, updated_at = ? WHERE user_id = ?")
      .run(JSON.stringify(hints), now.toISOString(), userId);
  }
}

/** Gentle non-guilt energy decay: floors at 25 (sleepy standby), never punishes or "kills" Spot. */
function computeLiveEnergy(row: StateRow, now: Date): { energy: number; mood: number; sleepyStandby: boolean } {
  const lastActiveIso = row.last_fed_at || row.last_napped_at || row.last_played_at || row.updated_at;
  const lastMs = lastActiveIso ? Date.parse(lastActiveIso) : now.getTime();
  const hours = Number.isFinite(lastMs) ? Math.max(0, (now.getTime() - lastMs) / 3600_000) : 0;
  // Gentle ~2.5 energy/hr decay, flooring cleanly at 25
  const energy = Math.max(25, Math.min(100, Math.round(row.energy - hours * 2.5)));
  const mood = Math.max(40, Math.min(100, Math.round(row.mood - hours * 1.2)));
  return { energy, mood, sleepyStandby: energy <= 32 };
}

function syncMilestonesAndProgress(db: DB, userId: string, now: Date): {
  streak: SpotStateResponse["streak"];
  earlyBird: SpotStateResponse["earlyBird"];
} {
  ensureState(db, userId, now);

  // 1. Starter milestones (big welcoming Day-1 points!)
  const planItemCount = (db.prepare("SELECT COUNT(*) AS n FROM plan_items WHERE user_id = ?").get(userId) as { n: number })?.n ?? 0;
  if (planItemCount > 0) awardOnce(db, userId, "starter:courses", "starter_courses", 40, now);

  const studyPlanCount = (db.prepare("SELECT COUNT(*) AS n FROM study_plans WHERE user_id = ?").get(userId) as { n: number })?.n ?? 0;
  if (studyPlanCount > 0) awardOnce(db, userId, "starter:study_plan", "starter_study_plan", 100, now);

  const noteOrAnnotCount =
    ((db.prepare("SELECT COUNT(*) AS n FROM notes WHERE user_id = ?").get(userId) as { n: number })?.n ?? 0) +
    ((db.prepare("SELECT COUNT(*) AS n FROM lecture_annotations WHERE user_id = ?").get(userId) as { n: number })?.n ?? 0);
  if (noteOrAnnotCount > 0) awardOnce(db, userId, "starter:first_annotation", "starter_annotation", 30, now);

  // 2. Passed lecture quizzes (>= 70%) -> +35 pts per course+session (+60 first quiz starter!)
  const passedQuizzes = db.prepare(`
    SELECT a.course_code, a.session_no,
           COALESCE(a.submitted_at, a.created_at) AS passed_at,
           COUNT(i.position) AS total_q,
           COALESCE(a.score, 0) AS right_q
    FROM lecture_quiz_attempts a
    LEFT JOIN lecture_quiz_items i ON i.attempt_id = a.id
    WHERE a.user_id = ? AND a.submitted_at IS NOT NULL
    GROUP BY a.id
    HAVING total_q > 0 AND (CAST(right_q AS REAL) / total_q) >= 0.7
  `).all(userId) as Array<{ course_code: string; session_no: number; passed_at: string; total_q: number; right_q: number }>;

  if (passedQuizzes.length > 0) {
    awardOnce(db, userId, "starter:first_quiz_pass", "starter_quiz", 60, now);
    const seenCourseSession = new Set<string>();
    for (const q of passedQuizzes) {
      const key = `${q.course_code}#${q.session_no}`;
      if (seenCourseSession.has(key)) continue;
      seenCourseSession.add(key);
      awardOnce(db, userId, `quiz_pass:${key}`, "quiz_pass", 35, now, { courseCode: q.course_code, sessionNo: q.session_no });
    }
  }

  // 3. Completed full mock exam practices -> HUGE +150 pts (+50 passing bonus!)
  const completedMocks = db.prepare(`
    SELECT a.id, p.course_code, a.score, p.question_count AS total
    FROM course_mock_attempts a
    JOIN course_mock_papers p ON p.id = a.paper_id
    WHERE a.user_id = ? AND a.finished_ms IS NOT NULL
  `).all(userId) as Array<{ id: number; course_code: string; score: number | null; total: number | null }>;

  for (const m of completedMocks) {
    const passed = (m.total ?? 0) > 0 && (m.score ?? 0) / (m.total ?? 1) >= 0.6;
    const pts = passed ? 200 : 150;
    awardOnce(db, userId, `mock_complete:${m.id}`, passed ? "mock_exam_pass" : "mock_exam", pts, now, {
      courseCode: m.course_code,
    });
  }

  // 4. Completed study plan tasks -> +15 pts each
  const doneTasks = db.prepare(`
    SELECT t.id, t.course_code
    FROM study_tasks t
    JOIN study_plans p ON p.id = t.plan_id
    WHERE p.user_id = ? AND t.done = 1
    LIMIT 200
  `).all(userId) as Array<{ id: number; course_code: string }>;
  for (const t of doneTasks) {
    awardOnce(db, userId, `study_task:${t.id}`, "study_task", 15, now, { courseCode: t.course_code });
  }

  // 5. Weekly Study Streak (forgiving: 3+ distinct active days in a Bangkok ISO week!)
  const dayRows = db.prepare(`
    SELECT DISTINCT substr(created_at, 1, 10) AS d FROM spot_point_events WHERE user_id = ?
    UNION
    SELECT DISTINCT substr(started_at, 1, 10) AS d FROM study_sessions WHERE user_id = ?
    UNION
    SELECT DISTINCT substr(created_at, 1, 10) AS d FROM notes WHERE user_id = ?
  `).all(userId, userId, userId) as Array<{ d: string }>;

  const daysByWeek = new Map<string, Set<string>>();
  for (const r of dayRows) {
    if (!r.d || r.d.length < 10) continue;
    const parsed = Date.parse(`${r.d}T12:00:00Z`);
    if (!Number.isFinite(parsed)) continue;
    const wk = bangkokIsoWeek(new Date(parsed));
    if (!daysByWeek.has(wk)) daysByWeek.set(wk, new Set());
    daysByWeek.get(wk)!.add(r.d);
  }
  const thisWeek = bangkokIsoWeek(now);
  const activeDaysThisWeek = daysByWeek.get(thisWeek)?.size ?? 0;
  if (activeDaysThisWeek >= 3) {
    awardOnce(db, userId, `streak_week:${thisWeek}`, "weekly_streak", 50, now, { week: thisWeek });
  }
  // Count consecutive weeks with >= 3 active days ending at thisWeek (or last week if still mid-week)
  let currentWeeks = 0;
  for (let wOffset = 0; wOffset < 12; wOffset++) {
    const probe = new Date(now.getTime() - wOffset * 7 * 86400_000);
    const wk = bangkokIsoWeek(probe);
    const cnt = daysByWeek.get(wk)?.size ?? 0;
    if (cnt >= 3) {
      currentWeeks++;
    } else if (wOffset === 0) {
      // Mid-week grace: don't break streak until week ends if previous weeks qualify
      continue;
    } else {
      break;
    }
  }
  const multiplier = Math.min(1.5, Number((1 + currentWeeks * 0.1).toFixed(1)));

  // 6. Early-Bird Exam Readiness (2 weeks & 1 week ahead of exams for enrolled courses!)
  const enrolledRows = db.prepare(`
    SELECT DISTINCT course_code FROM plan_items
    WHERE user_id = ? AND term_id = (
      SELECT term_id FROM plan_items WHERE user_id = ? ORDER BY term_id DESC LIMIT 1
    )
  `).all(userId, userId) as Array<{ course_code: string }>;
  const enrolledCodes = enrolledRows.map((r) => r.course_code);

  // Earliest pass timestamp per course
  const earliestPassByCourse = new Map<string, number>();
  for (const q of passedQuizzes) {
    const ms = Date.parse(q.passed_at);
    if (!Number.isFinite(ms)) continue;
    const prev = earliestPassByCourse.get(q.course_code);
    if (prev == null || ms < prev) earliestPassByCourse.set(q.course_code, ms);
  }

  let readyTwoWeeks = 0;
  let readyOneWeek = 0;
  for (const code of enrolledCodes) {
    const passMs = earliestPassByCourse.get(code);
    if (passMs == null) continue;
    const ex = db.prepare(
      "SELECT datetime_start FROM exams WHERE course_code = ? AND datetime_start IS NOT NULL ORDER BY datetime_start DESC LIMIT 1",
    ).get(code) as { datetime_start: string } | undefined;
    if (!ex?.datetime_start) {
      // If no exam date recorded, treat an early pass as 1-week ready
      readyOneWeek++;
      continue;
    }
    const examMs = Date.parse(ex.datetime_start);
    if (!Number.isFinite(examMs)) continue;
    const daysAhead = (examMs - passMs) / 86400_000;
    if (daysAhead >= 14) {
      readyTwoWeeks++;
      readyOneWeek++;
    } else if (daysAhead >= 7) {
      readyOneWeek++;
    }
  }

  const targetCourses = enrolledCodes.length > 0 ? Math.max(1, Math.ceil(enrolledCodes.length * 0.5)) : 1;
  let claimedTwoWeeks = Boolean(
    db.prepare("SELECT 1 FROM spot_point_events WHERE user_id = ? AND event_key = 'early_bird:2w'").get(userId),
  );
  let claimedOneWeek = Boolean(
    db.prepare("SELECT 1 FROM spot_point_events WHERE user_id = ? AND event_key = 'early_bird:1w'").get(userId),
  );

  if (enrolledCodes.length > 0 && readyTwoWeeks >= targetCourses && !claimedTwoWeeks) {
    if (awardOnce(db, userId, "early_bird:2w", "early_bird_2w", 300, now, { readyTwoWeeks, targetCourses })) {
      grantFreeTreat(db, userId, "mango_sticky_byte", 1, now);
      claimedTwoWeeks = true;
    }
  }
  if (enrolledCodes.length > 0 && readyOneWeek >= targetCourses && !claimedOneWeek) {
    if (awardOnce(db, userId, "early_bird:1w", "early_bird_1w", 150, now, { readyOneWeek, targetCourses })) {
      grantFreeTreat(db, userId, "chayen_cell", 1, now);
      claimedOneWeek = true;
    }
  }

  // 7. Weekly Hidden Holo-Ball course assignment
  const row = ensureState(db, userId, now);
  if (row.weekly_ball_week !== thisWeek || !row.weekly_ball_course) {
    let pool = enrolledCodes;
    if (pool.length === 0) {
      pool = (db.prepare("SELECT DISTINCT course_code FROM course_lectures LIMIT 12").all() as Array<{ course_code: string }>).map(
        (r) => r.course_code,
      );
    }
    const chosen = pool.length > 0 ? pool[hashSeed(`${userId}:${thisWeek}`) % pool.length] : null;
    db.prepare(
      "UPDATE spot_companion_state SET weekly_ball_week = ?, weekly_ball_course = ?, weekly_ball_found = 0, updated_at = ? WHERE user_id = ?",
    ).run(thisWeek, chosen, now.toISOString(), userId);
  }

  return {
    streak: {
      currentWeeks,
      activeDaysThisWeek,
      targetDaysPerWeek: 3,
      multiplier,
    },
    earlyBird: {
      enrolledCourses: enrolledCodes.length,
      readyTwoWeeks,
      readyOneWeek,
      targetCourses,
      claimedTwoWeeks,
      claimedOneWeek,
    },
  };
}

export function getSpotState(db: DB, userId: string, now = new Date()): SpotStateResponse {
  const { streak, earlyBird } = syncMilestonesAndProgress(db, userId, now);
  const row = ensureState(db, userId, now);

  // Expire temporary Gold / Aurora coat & active buff cleanly when their timer ends
  const baseCoat: SpotBaseCoat = row.base_coat && BASE_COAT_SET.has(row.base_coat) ? (row.base_coat as SpotBaseCoat) : "silver";
  let activeCoat: SpotCoat = row.active_coat === "gold" || row.active_coat === "aurora" ? row.active_coat : baseCoat;
  let coatExpiresAt = row.coat_expires_at;
  if ((activeCoat === "gold" || activeCoat === "aurora") && coatExpiresAt && Date.parse(coatExpiresAt) <= now.getTime()) {
    activeCoat = baseCoat;
    coatExpiresAt = null;
    db.prepare("UPDATE spot_companion_state SET active_coat = 'silver', coat_expires_at = NULL WHERE user_id = ?").run(userId);
  }
  let activeBuff = row.active_buff as SpotBuff | null;
  let buffExpiresAt = row.buff_expires_at;
  if (activeBuff && buffExpiresAt && Date.parse(buffExpiresAt) <= now.getTime()) {
    activeBuff = null;
    buffExpiresAt = null;
    db.prepare("UPDATE spot_companion_state SET active_buff = NULL, buff_expires_at = NULL WHERE user_id = ?").run(userId);
  }

  const { energy, mood, sleepyStandby } = computeLiveEnergy(row, now);
  const recentAwards = db.prepare(
    "SELECT kind, points, created_at AS createdAt FROM spot_point_events WHERE user_id = ? ORDER BY id DESC LIMIT 12",
  ).all(userId) as Array<{ kind: string; points: number; createdAt: string }>;

  return {
    available: true,
    enabled: row.enabled !== 0,
    petName: (row.pet_name && row.pet_name.trim()) ? row.pet_name.trim() : "Spot",
    baseCoat,
    sweaterOwned: Boolean(row.sweater_owned),
    sweaterOn: Boolean(row.sweater_owned && row.sweater_on),
    sweaterCost: SWEATER_COST,
    points: row.points,
    lifetimePoints: row.lifetime_points,
    energy,
    mood,
    sleepyStandby,
    activeCoat,
    coatExpiresAt,
    activeBuff,
    buffExpiresAt,
    pouch: parseJson<Record<string, number>>(row.pouch_json, {}),
    messes: parseJson<SpotMessItem[]>(row.mess_json, []),
    discoveredHints: parseJson<string[]>(row.discovered_hints_json, []),
    weeklyBall: {
      week: row.weekly_ball_week ?? bangkokIsoWeek(now),
      courseCode: row.weekly_ball_course,
      found: row.weekly_ball_found === 1,
    },
    streak,
    earlyBird,
    recentAwards,
    treats: SPOT_TREATS,
  };
}

const BuyBody = z.object({ treatId: z.string().min(1) });
const FeedBody = z.object({
  treatId: z.string().min(1),
  screen: z.string().min(1),
  buyIfNeeded: z.boolean().optional(),
});
const ScreenBody = z.object({ screen: z.string().min(1) });
const CatchBody = z.object({ courseCode: z.string().trim().min(1).max(32) });
const CleanBody = z.object({ messId: z.string().min(1) });
const SettingsBody = z.object({
  enabled: z.boolean().optional(),
  baseCoat: z.enum(["silver", "sky", "mint", "peach", "rose", "midnight"]).optional(),
}).refine((v) => v.enabled !== undefined || v.baseCoat !== undefined, { message: "Nothing to update" });
const NameBody = z.object({ name: z.string() });
const SweaterBody = z.object({
  action: z.enum(["buy", "toggle"]),
  wear: z.boolean().optional(),
});
const EventBody = z.object({
  kind: z.enum(["lecture_review", "annotate"]),
  refId: z.string().trim().min(1).max(120),
});

export function isSpotAllowedForEmail(
  email: string | null | undefined,
  allowEnv = process.env.SPOT_COMPANION_EMAILS,
): boolean {
  const raw = (allowEnv ?? "").trim();
  if (!raw) return true;
  const allowed = new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  if (allowed.size === 0) return true;
  return Boolean(email && allowed.has(email.trim().toLowerCase()));
}

function unavailableSpotState(): SpotStateResponse {
  return {
    available: false,
    enabled: false,
    petName: "Spot",
    baseCoat: "silver",
    sweaterOwned: false,
    sweaterOn: false,
    sweaterCost: SWEATER_COST,
    points: 0,
    lifetimePoints: 0,
    energy: 0,
    mood: 0,
    sleepyStandby: false,
    activeCoat: "silver",
    coatExpiresAt: null,
    activeBuff: null,
    buffExpiresAt: null,
    pouch: {},
    messes: [],
    discoveredHints: [],
    weeklyBall: { week: "", courseCode: null, found: true },
    streak: { currentWeeks: 0, activeDaysThisWeek: 0, targetDaysPerWeek: 3, multiplier: 1 },
    earlyBird: {
      enrolledCourses: 0,
      readyTwoWeeks: 0,
      readyOneWeek: 0,
      targetCourses: 0,
      claimedTwoWeeks: false,
      claimedOneWeek: false,
    },
    recentAwards: [],
    treats: [],
  };
}

export function createSpotCompanionRouter(db: DB): Router {
  const router = Router();

  router.use("/spot", (req, res, next) => {
    if (isSpotAllowedForEmail(req.user?.email)) {
      next();
      return;
    }
    if (req.method === "GET" && req.path === "/state") {
      res.json(unavailableSpotState());
      return;
    }
    res.status(403).json({ code: "SPOT_NOT_ENABLED", error: "Spot companion is not enabled for this account." });
  });

  router.get("/spot/state", (req, res) => {
    res.json(getSpotState(db, req.user!.id));
  });

  router.patch("/spot/settings", (req, res) => {
    const parsed = SettingsBody.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid settings" });
      return;
    }
    const now = new Date();
    ensureState(db, req.user!.id, now);
    if (parsed.data.enabled !== undefined) {
      db.prepare("UPDATE spot_companion_state SET enabled = ?, updated_at = ? WHERE user_id = ?")
        .run(parsed.data.enabled ? 1 : 0, now.toISOString(), req.user!.id);
    }
    if (parsed.data.baseCoat !== undefined) {
      db.prepare("UPDATE spot_companion_state SET base_coat = ?, updated_at = ? WHERE user_id = ?")
        .run(parsed.data.baseCoat, now.toISOString(), req.user!.id);
    }
    res.json(getSpotState(db, req.user!.id, now));
  });

  router.patch("/spot/name", (req, res) => {
    const parsed = NameBody.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        code: "INVALID_NAME",
        error: "Please enter a valid name.",
        errorEn: "Please enter a valid name.",
        errorTh: "กรุณากรอกชื่อที่ถูกต้องค่ะ",
      });
      return;
    }
    const check = validatePetName(parsed.data.name);
    if (!check.ok) {
      res.status(400).json({
        code: check.code,
        error: check.errorEn,
        errorEn: check.errorEn,
        errorTh: check.errorTh,
      });
      return;
    }
    const now = new Date();
    ensureState(db, req.user!.id, now);
    db.prepare("UPDATE spot_companion_state SET pet_name = ?, updated_at = ? WHERE user_id = ?")
      .run(check.clean, now.toISOString(), req.user!.id);
    res.json({ petName: check.clean, state: getSpotState(db, req.user!.id, now) });
  });

  router.post("/spot/sweater", (req, res) => {
    const parsed = SweaterBody.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid sweater action" });
      return;
    }
    const userId = req.user!.id;
    const now = new Date();
    syncMilestonesAndProgress(db, userId, now);

    const outcome = db.transaction(() => {
      const row = ensureState(db, userId, now);
      if (parsed.data.action === "buy") {
        if (row.sweater_owned) {
          db.prepare("UPDATE spot_companion_state SET sweater_on = 1, updated_at = ? WHERE user_id = ?")
            .run(now.toISOString(), userId);
          return { ok: true as const };
        }
        if (row.points < SWEATER_COST) {
          return { ok: false as const, code: 409, error: "NOT_ENOUGH_POINTS" };
        }
        db.prepare(
          "UPDATE spot_companion_state SET points = points - ?, sweater_owned = 1, sweater_on = 1, updated_at = ? WHERE user_id = ?",
        ).run(SWEATER_COST, now.toISOString(), userId);
        return { ok: true as const };
      }
      if (!row.sweater_owned) {
        return { ok: false as const, code: 409, error: "SWEATER_NOT_OWNED" };
      }
      const nextWear = parsed.data.wear === undefined ? (row.sweater_on ? 0 : 1) : parsed.data.wear ? 1 : 0;
      db.prepare("UPDATE spot_companion_state SET sweater_on = ?, updated_at = ? WHERE user_id = ?")
        .run(nextWear, now.toISOString(), userId);
      return { ok: true as const };
    })();

    if (!outcome.ok) {
      res.status(outcome.code).json({ code: outcome.error, error: "Could not update sweater." });
      return;
    }
    res.json({ state: getSpotState(db, userId, now) });
  });

  router.post("/spot/event", (req, res) => {
    const parsed = EventBody.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid event" });
      return;
    }
    const userId = req.user!.id;
    const now = new Date();
    ensureState(db, userId, now);
    let awarded = 0;

    if (parsed.data.kind === "lecture_review") {
      if (awardOnce(db, userId, "starter:first_lecture_review", "starter_lecture_review", 30, now)) {
        awarded += 30;
      }
      if (awardOnce(db, userId, `lecture_review:${parsed.data.refId}`, "lecture_review", 10, now, { refId: parsed.data.refId })) {
        awarded += 10;
      }
    } else if (parsed.data.kind === "annotate") {
      if (awardOnce(db, userId, "starter:first_annotation", "starter_annotation", 30, now)) {
        awarded += 30;
      }
      const today = bangkokDateStr(now);
      const countToday = (db.prepare(
        "SELECT COUNT(*) AS n FROM spot_point_events WHERE user_id = ? AND kind = 'annotate' AND substr(created_at, 1, 10) = ?",
      ).get(userId, today) as { n: number })?.n ?? 0;
      if (countToday < 5) {
        if (awardOnce(db, userId, `annotate:${today}:${countToday + 1}:${parsed.data.refId}`, "annotate", 8, now)) {
          awarded += 8;
        }
      }
    }

    res.json({ awarded, state: getSpotState(db, userId, now) });
  });

  router.post("/spot/buy", (req, res) => {
    const parsed = BuyBody.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid treat" });
      return;
    }
    const treat = TREAT_BY_ID.get(parsed.data.treatId);
    if (!treat) {
      res.status(404).json({ error: "Unknown treat" });
      return;
    }
    const userId = req.user!.id;
    const now = new Date();
    syncMilestonesAndProgress(db, userId, now);

    const outcome = db.transaction(() => {
      const row = ensureState(db, userId, now);
      if (row.points < treat.cost) {
        return { ok: false as const, code: 409, error: "NOT_ENOUGH_POINTS" };
      }
      const pouch = parseJson<Record<string, number>>(row.pouch_json, {});
      pouch[treat.id] = (pouch[treat.id] ?? 0) + 1;
      db.prepare("UPDATE spot_companion_state SET points = points - ?, pouch_json = ?, updated_at = ? WHERE user_id = ?")
        .run(treat.cost, JSON.stringify(pouch), now.toISOString(), userId);
      return { ok: true as const };
    })();

    if (!outcome.ok) {
      res.status(outcome.code).json({ code: outcome.error, error: "Not enough study points yet." });
      return;
    }
    res.json({ state: getSpotState(db, userId, now) });
  });

  router.post("/spot/feed", (req, res) => {
    const parsed = FeedBody.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid feed request" });
      return;
    }
    const treat = TREAT_BY_ID.get(parsed.data.treatId);
    if (!treat) {
      res.status(404).json({ error: "Unknown treat" });
      return;
    }
    const userId = req.user!.id;
    const now = new Date();

    // Spot's quirky personality: he only willingly eats on the Practice / Quizzes screens!
    if (!FEED_ALLOWED_SCREENS.has(parsed.data.screen)) {
      addDiscoveredHint(db, userId, "hint_eat_quiz", now);
      res.status(409).json({
        code: "WRONG_SCREEN_FOR_FEED",
        error: "Spot sniffs it and shakes his head — he only willingly eats treats on the Practice / Quizzes screen!",
        state: getSpotState(db, userId, now),
      });
      return;
    }

    syncMilestonesAndProgress(db, userId, now);

    const outcome = db.transaction(() => {
      const row = ensureState(db, userId, now);
      const pouch = parseJson<Record<string, number>>(row.pouch_json, {});
      let points = row.points;
      if ((pouch[treat.id] ?? 0) > 0) {
        pouch[treat.id] -= 1;
        if (pouch[treat.id] <= 0) delete pouch[treat.id];
      } else if (parsed.data.buyIfNeeded && points >= treat.cost) {
        points -= treat.cost;
      } else {
        return { ok: false as const, code: 409, error: "NO_TREAT_OR_POINTS" };
      }

      const live = computeLiveEnergy(row, now);
      const nextEnergy = Math.min(100, live.energy + treat.energyGain);
      const nextMood = Math.min(100, live.mood + treat.moodGain);
      const nextCoat: SpotCoat = treat.coat ?? (row.coat_expires_at && Date.parse(row.coat_expires_at) > now.getTime() ? row.active_coat : "silver");
      const nextCoatExp = treat.coat
        ? new Date(now.getTime() + (treat.coatMinutes ?? 30) * 60_000).toISOString()
        : (nextCoat === "silver" ? null : row.coat_expires_at);
      const nextBuff = treat.buff ?? row.active_buff;
      const nextBuffExp = treat.buff
        ? new Date(now.getTime() + (treat.buffMinutes ?? 15) * 60_000).toISOString()
        : row.buff_expires_at;

      // Occasionally drop a funny recyclable nut/bolt, golden gear, or coolant puddle (capped at 3)
      const messes = parseJson<SpotMessItem[]>(row.mess_json, []);
      let spawnedMess: SpotMessItem | null = null;
      if (messes.length < 3) {
        const roll = hashSeed(`${userId}:${now.getTime()}:${treat.id}`) % 10;
        if (roll < 6) {
          const kind: SpotMessKind =
            nextCoat === "gold"
              ? "gold_gear"
              : treat.id === "chayen_cell"
                ? "chayen_coolant"
                : roll < 2
                  ? "coolant"
                  : roll < 4
                    ? "nut_bolt"
                    : "spring";
          spawnedMess = {
            id: `m-${now.getTime()}-${roll}`,
            kind,
            xPct: 16 + (hashSeed(`${now.getTime()}`) % 68),
            createdAt: now.toISOString(),
          };
          messes.push(spawnedMess);
        }
      }

      db.prepare(`
        UPDATE spot_companion_state
        SET points = ?, energy = ?, mood = ?, active_coat = ?, coat_expires_at = ?,
            active_buff = ?, buff_expires_at = ?, last_fed_at = ?, pouch_json = ?, mess_json = ?, updated_at = ?
        WHERE user_id = ?
      `).run(
        points,
        nextEnergy,
        nextMood,
        nextCoat,
        nextCoatExp,
        nextBuff,
        nextBuffExp,
        now.toISOString(),
        JSON.stringify(pouch),
        JSON.stringify(messes),
        now.toISOString(),
        userId,
      );

      addDiscoveredHint(db, userId, "hint_eat_quiz", now);
      return { ok: true as const, spawnedMess };
    })();

    if (!outcome.ok) {
      res.status(outcome.code).json({ code: outcome.error, error: "Not enough treats or study points." });
      return;
    }

    res.json({
      reaction: treat.reaction,
      treatId: treat.id,
      spawnedMess: outcome.spawnedMess,
      state: getSpotState(db, userId, now),
    });
  });

  router.post("/spot/nap", (req, res) => {
    const parsed = ScreenBody.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid nap request" });
      return;
    }
    const userId = req.user!.id;
    const now = new Date();
    if (!NAP_ALLOWED_SCREENS.has(parsed.data.screen)) {
      addDiscoveredHint(db, userId, "hint_nap_study", now);
      res.status(409).json({
        code: "WRONG_SCREEN_FOR_NAP",
        error: "Spot prefers curling up for a nap on the Study Plan or Progress screen!",
        state: getSpotState(db, userId, now),
      });
      return;
    }
    const row = ensureState(db, userId, now);
    const live = computeLiveEnergy(row, now);
    const nextEnergy = Math.min(100, live.energy + 35);
    const nextMood = Math.min(100, live.mood + 12);
    db.prepare("UPDATE spot_companion_state SET energy = ?, mood = ?, last_napped_at = ?, updated_at = ? WHERE user_id = ?")
      .run(nextEnergy, nextMood, now.toISOString(), now.toISOString(), userId);
    addDiscoveredHint(db, userId, "hint_nap_study", now);
    res.json({ state: getSpotState(db, userId, now) });
  });

  router.post("/spot/catch", (req, res) => {
    const parsed = CatchBody.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid catch request" });
      return;
    }
    const userId = req.user!.id;
    const now = new Date();
    syncMilestonesAndProgress(db, userId, now);
    const row = ensureState(db, userId, now);
    const week = row.weekly_ball_week ?? bangkokIsoWeek(now);
    const target = row.weekly_ball_course;

    if (!target || target.toUpperCase() !== parsed.data.courseCode.toUpperCase()) {
      res.status(409).json({
        code: "BALL_NOT_HERE",
        error: "Spot’s Holo-Ball isn’t hidden in this course this week.",
        state: getSpotState(db, userId, now),
      });
      return;
    }

    let awarded = 0;
    if (row.weekly_ball_found === 0) {
      if (awardOnce(db, userId, `weekly_ball:${week}`, "weekly_catch", 25, now, { courseCode: target })) {
        awarded = 25;
      }
      const live = computeLiveEnergy(row, now);
      db.prepare(
        "UPDATE spot_companion_state SET weekly_ball_found = 1, mood = 100, energy = ?, last_played_at = ?, updated_at = ? WHERE user_id = ?",
      ).run(Math.max(live.energy, 65), now.toISOString(), now.toISOString(), userId);
      addDiscoveredHint(db, userId, "hint_catch_notes", now);
    }

    res.json({ awarded, state: getSpotState(db, userId, now) });
  });

  router.post("/spot/clean", (req, res) => {
    const parsed = CleanBody.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid clean request" });
      return;
    }
    const userId = req.user!.id;
    const now = new Date();
    const row = ensureState(db, userId, now);
    const messes = parseJson<SpotMessItem[]>(row.mess_json, []);
    const idx = messes.findIndex((m) => m.id === parsed.data.messId);
    if (idx === -1) {
      res.json({ awarded: 0, state: getSpotState(db, userId, now) });
      return;
    }
    const removed = messes.splice(idx, 1)[0];
    const today = bangkokDateStr(now);
    const cleanedToday = (db.prepare(
      "SELECT COUNT(*) AS n FROM spot_point_events WHERE user_id = ? AND kind = 'recycle_clean' AND substr(created_at, 1, 10) = ?",
    ).get(userId, today) as { n: number })?.n ?? 0;

    let awarded = 0;
    if (cleanedToday < 6) {
      if (awardOnce(db, userId, `clean:${removed.id}`, "recycle_clean", 5, now, { kind: removed.kind })) {
        awarded = 5;
      }
    }
    const live = computeLiveEnergy(row, now);
    db.prepare(
      "UPDATE spot_companion_state SET mess_json = ?, mood = ?, last_cleaned_at = ?, updated_at = ? WHERE user_id = ?",
    ).run(JSON.stringify(messes), Math.min(100, live.mood + 6), now.toISOString(), now.toISOString(), userId);

    res.json({ awarded, cleanedKind: removed.kind, state: getSpotState(db, userId, now) });
  });

  return router;
}
