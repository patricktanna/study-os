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
import {
  SPOT_FREE_COATS,
  SPOT_COLOR_ACTIVE_DAYS,
  SPOT_HOUSE_FEATURES_REQUIRED,
  SPOT_HOUSE_GATE_PCT,
  SPOT_MAX_DOGHOUSE_LEVEL,
  SPOT_PREMIUM_COATS,
  SPOT_SWEATER_QUIZ_PASSES,
  SPOT_SHOP_BY_ID,
  SPOT_SHOP_ITEMS,
  type SpotShopItem,
} from "./spotCatalog.js";

export const SWEATER_COST = SPOT_SHOP_BY_ID.get("costume_sweater")!.cost;
const SWEATER_ID = "costume_sweater";

export type SpotBaseCoat =
  | (typeof SPOT_FREE_COATS)[number]
  | (typeof SPOT_PREMIUM_COATS)[number];
export type SpotCoat = SpotBaseCoat | "gold" | "aurora";
export const SPOT_BASE_COATS: readonly SpotBaseCoat[] = [...SPOT_FREE_COATS, ...SPOT_PREMIUM_COATS];
const BASE_COAT_SET = new Set<string>(SPOT_BASE_COATS);
const FREE_COAT_SET = new Set<string>(SPOT_FREE_COATS);

/** A coat color is usable when it is a free starter coat or the student bought it (color_<id>). */
function coatUsable(coat: string, owned: string[]): boolean {
  return FREE_COAT_SET.has(coat) || (BASE_COAT_SET.has(coat) && owned.includes(`color_${coat}`));
}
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
  { id: "bolt_kibble", tier: 1, cost: 50, energyGain: 18, moodGain: 12, reaction: "eat" },
  { id: "pandan_biscuit", tier: 1, cost: 50, energyGain: 16, moodGain: 18, buff: "pandan", buffMinutes: 10, reaction: "spin" },
  { id: "electro_treat", tier: 2, cost: 80, energyGain: 28, moodGain: 24, buff: "electro", buffMinutes: 15, reaction: "eat" },
  { id: "mooping_skewer", tier: 2, cost: 80, energyGain: 30, moodGain: 22, buff: "mooping", buffMinutes: 15, reaction: "mooping" },
  { id: "somtum_spark", tier: 2, cost: 80, energyGain: 24, moodGain: 28, buff: "spicy", buffMinutes: 12, reaction: "spicy" },
  { id: "chayen_cell", tier: 3, cost: 110, energyGain: 45, moodGain: 34, buff: "chayen", buffMinutes: 20, reaction: "zoomies" },
  { id: "matcha_zen", tier: 3, cost: 110, energyGain: 42, moodGain: 38, buff: "matcha", buffMinutes: 25, reaction: "zen" },
  { id: "boba_plasma", tier: 3, cost: 110, energyGain: 36, moodGain: 42, buff: "boba", buffMinutes: 20, reaction: "boba" },
  { id: "mango_sticky_byte", tier: 4, cost: 150, energyGain: 60, moodGain: 60, coat: "gold", coatMinutes: 30, reaction: "gold" },
  { id: "galaxy_durian", tier: 4, cost: 150, energyGain: 60, moodGain: 60, coat: "aurora", coatMinutes: 30, reaction: "aurora" },
];

const TREAT_BY_ID = new Map(SPOT_TREATS.map((t) => [t.id, t]));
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
  owned_items_json?: string;
  worn_hat?: string | null;
  worn_costume?: string | null;
  doghouse_level?: number;
  hint_started_at?: string | null;
  last_color_unlock_at?: string | null;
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
  /** Wardrobe / doghouse purchases (ids from spotCatalog.ts). */
  ownedItems: string[];
  wornHat: string | null;
  wornCostume: string | null;
  /** 1 = starter doghouse … 5 = doggie mansion. */
  doghouseLevel: number;
  /** How many of Nong Term's tips are unlocked (grows by one per day, client caps at its tip count). */
  hintsUnlocked: number;
  progress: SpotProgress;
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
  shop: readonly SpotShopItem[];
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
    "INSERT OR IGNORE INTO spot_companion_state (user_id, updated_at, hint_started_at) VALUES (?, ?, ?)",
  ).run(userId, iso, iso);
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

/** Max point-earning events per Bangkok day, so points track steady effort instead of grinding. */
const DAILY_CAPS = { study_task: 6, lecture_review: 3, annotate: 3, recycle_clean: 5 } as const;

/** Events of one kind recorded since 00:00 Asia/Bangkok today. */
function countEventsToday(db: DB, userId: string, kind: string, now: Date): number {
  const startIso = new Date(`${bangkokDateStr(now)}T00:00:00+07:00`).toISOString();
  return (
    (db.prepare("SELECT COUNT(*) AS n FROM spot_point_events WHERE user_id = ? AND kind = ? AND created_at >= ?")
      .get(userId, kind, startIso) as { n: number })?.n ?? 0
  );
}

export type SpotFeatureId = "lectures" | "quizzes" | "tasks" | "mocks";
export type SpotProgress = {
  features: Array<{ id: SpotFeatureId; done: number; total: number }>;
  /** Distinct lecture quizzes passed at 70%+ (the Cozy Name Sweater needs SWEATER_QUIZ_PASSES). */
  quizPasses: number;
  quizPassesNeeded: number;
  /** Distinct days with Spot points since the last premium color (or since starting) vs the days needed for the next one. */
  colorActiveDays: number;
  colorDaysNeeded: number;
  houseGates: Array<{ level: number; pct: number; requiredFeatures: number; qualifying: number; met: boolean }>;
};

function usableBaseCoat(coat: string | null | undefined, owned: string[]): SpotBaseCoat {
  return coat && coatUsable(coat, owned) ? (coat as SpotBaseCoat) : "silver";
}

function enrolledCourseCodes(db: DB, userId: string): string[] {
  const currentRow = db
    .prepare("SELECT value FROM settings WHERE key = 'current_term_id'")
    .get() as { value: string } | undefined;
  const currentTerm = currentRow?.value?.trim();
  if (currentTerm) {
    const active = db
      .prepare(
        "SELECT DISTINCT course_code FROM plan_items WHERE user_id = ? AND term_id = ? AND course_code IS NOT NULL",
      )
      .all(userId, currentTerm) as Array<{ course_code: string }>;
    if (active.length > 0) return active.map((r) => r.course_code);
  }
  const latest = db
    .prepare(
      `SELECT pi.term_id
       FROM plan_items pi
       LEFT JOIN plan_terms pt ON pt.term_id = pi.term_id
       WHERE pi.user_id = ? AND pi.course_code IS NOT NULL
       ORDER BY COALESCE(pt.ord, -1) DESC, pi.term_id DESC
       LIMIT 1`,
    )
    .get(userId) as { term_id: string } | undefined;
  if (!latest) return [];
  return (
    db
      .prepare(
        "SELECT DISTINCT course_code FROM plan_items WHERE user_id = ? AND term_id = ? AND course_code IS NOT NULL",
      )
      .all(userId, latest.term_id) as Array<{ course_code: string }>
  ).map((r) => r.course_code);
}

type PassedQuizRow = {
  course_code: string;
  session_no: number;
  passed_at: string;
  total_q: number;
  right_q: number;
};

function queryPassedQuizzes(db: DB, userId: string): PassedQuizRow[] {
  return db
    .prepare(
      `SELECT a.course_code, a.session_no,
              COALESCE(a.submitted_at, a.created_at) AS passed_at,
              COUNT(i.position) AS total_q,
              COALESCE(a.score, 0) AS right_q
       FROM lecture_quiz_attempts a
       LEFT JOIN lecture_quiz_items i ON i.attempt_id = a.id
       WHERE a.user_id = ? AND a.submitted_at IS NOT NULL
         AND a.course_code IS NOT NULL AND a.session_no IS NOT NULL
       GROUP BY a.id
       HAVING total_q > 0 AND (CAST(right_q AS REAL) / total_q) >= 0.7`,
    )
    .all(userId) as PassedQuizRow[];
}

/** How far the student is through each key feature, measured only against what exists for their enrolled courses. */
export function computeSpotProgress(db: DB, userId: string, row: StateRow, now: Date): SpotProgress {
  const codes = enrolledCourseCodes(db, userId);
  const marks = codes.map(() => "?").join(",");
  const available = new Set<string>();
  if (codes.length > 0) {
    for (const r of db.prepare(
      `SELECT DISTINCT course_code, session_no FROM course_lectures WHERE session_no > 0 AND course_code IN (${marks})`,
    ).all(...codes) as Array<{ course_code: string; session_no: number }>) {
      available.add(`${r.course_code.toUpperCase()}:${r.session_no}`);
    }
  }
  const reviewed = new Set<string>();
  for (const r of db.prepare("SELECT event_key FROM spot_point_events WHERE user_id = ? AND kind = 'lecture_review'").all(userId) as Array<{ event_key: string }>) {
    const ref = r.event_key.replace(/^lecture_review:/, "").toUpperCase();
    if (available.has(ref)) reviewed.add(ref);
  }
  const passedAll = queryPassedQuizzes(db, userId);
  const passedAny = new Set(passedAll.map((q) => `${q.course_code.toUpperCase()}:${q.session_no}`));
  let passedHere = 0;
  for (const k of passedAny) if (available.has(k)) passedHere++;

  const today = bangkokDateStr(now);
  const taskRow = db.prepare(`
    SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN t.done = 1 THEN 1 ELSE 0 END), 0) AS done
    FROM study_tasks t JOIN study_plans p ON p.id = t.plan_id
    WHERE p.user_id = ? AND p.status = 'active' AND t.date <= ?
  `).get(userId, today) as { total: number; done: number };

  let mockTotal = 0;
  let mockDone = 0;
  if (codes.length > 0) {
    mockTotal = (db.prepare(
      `SELECT COUNT(DISTINCT course_code) AS n FROM course_mock_papers WHERE active = 1 AND valid = 1 AND course_code IN (${marks})`,
    ).get(...codes) as { n: number }).n;
    mockDone = (db.prepare(`
      SELECT COUNT(DISTINCT p.course_code) AS n FROM course_mock_attempts a JOIN course_mock_papers p ON p.id = a.paper_id
      WHERE a.user_id = ? AND a.finished_ms IS NOT NULL AND p.active = 1 AND p.valid = 1 AND p.course_code IN (${marks})
    `).get(userId, ...codes) as { n: number }).n;
  }

  const features: SpotProgress["features"] = [
    { id: "lectures", done: Math.min(reviewed.size, available.size), total: available.size },
    { id: "quizzes", done: Math.min(passedHere, available.size), total: available.size },
    { id: "tasks", done: taskRow.done, total: taskRow.total },
    { id: "mocks", done: Math.min(mockDone, mockTotal), total: mockTotal },
  ];
  const usable = features.filter((f) => f.total > 0);
  const requiredFeatures = Math.min(SPOT_HOUSE_FEATURES_REQUIRED, usable.length);
  const houseGates = Object.entries(SPOT_HOUSE_GATE_PCT).map(([lvl, pct]) => {
    const qualifying = usable.filter((f) => (f.done / f.total) * 100 >= pct).length;
    return { level: Number(lvl), pct, requiredFeatures, qualifying, met: usable.length > 0 && qualifying >= requiredFeatures };
  });

  const baseline = row.last_color_unlock_at || row.hint_started_at || "1970-01-01T00:00:00.000Z";
  const colorActiveDays =
    (db.prepare("SELECT COUNT(DISTINCT date(created_at, '+7 hours')) AS n FROM spot_point_events WHERE user_id = ? AND created_at > ?")
      .get(userId, baseline) as { n: number })?.n ?? 0;

  return {
    features,
    quizPasses: passedAny.size,
    quizPassesNeeded: SPOT_SWEATER_QUIZ_PASSES,
    colorActiveDays,
    colorDaysNeeded: SPOT_COLOR_ACTIVE_DAYS,
    houseGates,
  };
}

function syncMilestonesAndProgress(db: DB, userId: string, now: Date): {
  streak: SpotStateResponse["streak"];
  earlyBird: SpotStateResponse["earlyBird"];
} {
  ensureState(db, userId, now);

  // 1. Starter milestones (big welcoming Day-1 points!)
  const planItemCount = (db.prepare("SELECT COUNT(*) AS n FROM plan_items WHERE user_id = ?").get(userId) as { n: number })?.n ?? 0;
  if (planItemCount > 0) awardOnce(db, userId, "starter:courses", "starter_courses", 10, now);

  const studyPlanCount = (db.prepare("SELECT COUNT(*) AS n FROM study_plans WHERE user_id = ?").get(userId) as { n: number })?.n ?? 0;
  if (studyPlanCount > 0) awardOnce(db, userId, "starter:study_plan", "starter_study_plan", 25, now);

  const noteOrAnnotCount =
    ((db.prepare("SELECT COUNT(*) AS n FROM notes WHERE user_id = ?").get(userId) as { n: number })?.n ?? 0) +
    ((db.prepare("SELECT COUNT(*) AS n FROM lecture_annotations WHERE user_id = ?").get(userId) as { n: number })?.n ?? 0);
  if (noteOrAnnotCount > 0) awardOnce(db, userId, "starter:first_annotation", "starter_annotation", 5, now);

  // 2. Passed lecture quizzes (>= 70%) -> +20 pts per course+session (+10 first quiz starter)
  const passedQuizzes = queryPassedQuizzes(db, userId);

  if (passedQuizzes.length > 0) {
    awardOnce(db, userId, "starter:first_quiz_pass", "starter_quiz", 10, now);
    const seenCourseSession = new Set<string>();
    for (const q of passedQuizzes) {
      const key = `${q.course_code}#${q.session_no}`;
      if (seenCourseSession.has(key)) continue;
      seenCourseSession.add(key);
      awardOnce(db, userId, `quiz_pass:${key}`, "quiz_pass", 20, now, { courseCode: q.course_code, sessionNo: q.session_no });
    }
  }

  // 3. Completed full mock exam practices -> +80 pts (+20 passing bonus -> 100 total)
  const completedMocks = db.prepare(`
    SELECT a.id, p.course_code, a.score, p.question_count AS total
    FROM course_mock_attempts a
    JOIN course_mock_papers p ON p.id = a.paper_id
    WHERE a.user_id = ? AND a.finished_ms IS NOT NULL
  `).all(userId) as Array<{ id: number; course_code: string; score: number | null; total: number | null }>;

  for (const m of completedMocks) {
    const passed = (m.total ?? 0) > 0 && (m.score ?? 0) / (m.total ?? 1) >= 0.6;
    const pts = passed ? 100 : 80;
    awardOnce(db, userId, `mock_complete:${m.id}`, passed ? "mock_exam_pass" : "mock_exam", pts, now, {
      courseCode: m.course_code,
    });
  }

  // 4. Completed study plan tasks -> +5 pts each, at most 6 a day (the rest drip in on later days)
  const doneTasks = db.prepare(`
    SELECT t.id, t.course_code
    FROM study_tasks t
    JOIN study_plans p ON p.id = t.plan_id
    WHERE p.user_id = ? AND t.done = 1
      AND NOT EXISTS (
        SELECT 1 FROM spot_point_events e
        WHERE e.user_id = p.user_id AND e.event_key = 'study_task:' || t.id
      )
    ORDER BY t.id ASC
    LIMIT 50
  `).all(userId) as Array<{ id: number; course_code: string }>;
  let taskAwardsToday = countEventsToday(db, userId, "study_task", now);
  for (const t of doneTasks) {
    if (taskAwardsToday >= DAILY_CAPS.study_task) break;
    if (awardOnce(db, userId, `study_task:${t.id}`, "study_task", 5, now, { courseCode: t.course_code })) taskAwardsToday++;
  }

  // 5. Weekly Study Streak (forgiving: 3+ distinct Bangkok active days in a Bangkok ISO week!)
  const dayRows = db.prepare(`
    SELECT DISTINCT date(created_at, '+7 hours') AS d FROM spot_point_events WHERE user_id = ?
    UNION
    SELECT DISTINCT date(started_at, '+7 hours') AS d FROM study_sessions WHERE user_id = ?
    UNION
    SELECT DISTINCT date(created_at, '+7 hours') AS d FROM notes WHERE user_id = ?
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
    awardOnce(db, userId, `streak_week:${thisWeek}`, "weekly_streak", 30, now, { week: thisWeek });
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
  const enrolledCodes = enrolledCourseCodes(db, userId);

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
    if (awardOnce(db, userId, "early_bird:2w", "early_bird_2w", 150, now, { readyTwoWeeks, targetCourses })) {
      grantFreeTreat(db, userId, "mango_sticky_byte", 1, now);
      claimedTwoWeeks = true;
    }
  }
  if (enrolledCodes.length > 0 && readyOneWeek >= targetCourses && !claimedOneWeek) {
    if (awardOnce(db, userId, "early_bird:1w", "early_bird_1w", 75, now, { readyOneWeek, targetCourses })) {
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
  const ownedItems = parseJson<string[]>(row.owned_items_json, []).filter((id) => SPOT_SHOP_BY_ID.has(id));
  const baseCoat = usableBaseCoat(row.base_coat, ownedItems);
  const wornHat = row.worn_hat && ownedItems.includes(row.worn_hat) && SPOT_SHOP_BY_ID.get(row.worn_hat)?.kind === "hat" ? row.worn_hat : null;
  const wornCostume =
    row.worn_costume && ownedItems.includes(row.worn_costume) && SPOT_SHOP_BY_ID.get(row.worn_costume)?.kind === "costume"
      ? row.worn_costume
      : null;
  const doghouseLevel = Math.min(SPOT_MAX_DOGHOUSE_LEVEL, Math.max(1, row.doghouse_level ?? 1));
  const startedMs = row.hint_started_at ? Date.parse(row.hint_started_at) : Number.NaN;
  const hintsUnlocked = 1 + (Number.isFinite(startedMs) ? Math.max(0, Math.floor((now.getTime() - startedMs) / 86400_000)) : 0);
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
    sweaterOwned: ownedItems.includes(SWEATER_ID),
    sweaterOn: wornCostume === SWEATER_ID,
    sweaterCost: SWEATER_COST,
    ownedItems,
    wornHat,
    wornCostume,
    doghouseLevel,
    hintsUnlocked,
    progress: computeSpotProgress(db, userId, row, now),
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
    shop: SPOT_SHOP_ITEMS,
  };
}

const BuyBody = z.object({ treatId: z.string().min(1) });
const FeedBody = z.object({
  treatId: z.string().min(1),
  /** Informational only: Spot happily eats treats on every screen. */
  screen: z.string().optional(),
  buyIfNeeded: z.boolean().optional(),
});
const ShopBuyBody = z.object({ itemId: z.string().min(1) });
const WearBody = z.object({
  slot: z.enum(["hat", "costume"]),
  itemId: z.string().min(1).nullable(),
});
const ScreenBody = z.object({ screen: z.string().min(1) });
const CatchBody = z.object({ courseCode: z.string().trim().min(1).max(32) });
const CleanBody = z.object({ messId: z.string().min(1) });
const SettingsBody = z.object({
  enabled: z.boolean().optional(),
  baseCoat: z.enum([...SPOT_FREE_COATS, ...SPOT_PREMIUM_COATS]).optional(),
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
    ownedItems: [],
    wornHat: null,
    wornCostume: null,
    doghouseLevel: 1,
    hintsUnlocked: 1,
    progress: {
      features: [],
      quizPasses: 0,
      quizPassesNeeded: SPOT_SWEATER_QUIZ_PASSES,
      colorActiveDays: 0,
      colorDaysNeeded: SPOT_COLOR_ACTIVE_DAYS,
      houseGates: [],
    },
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
    shop: [],
  };
}

type ShopOutcome = { ok: true } | { ok: false; code: number; error: string };

/** Buy one shop item (caller wraps in a transaction). Hats/costumes are worn right away, colors applied, houses upgraded. */
function buyShopItem(db: DB, userId: string, itemId: string, now: Date): ShopOutcome {
  const item = SPOT_SHOP_BY_ID.get(itemId);
  if (!item) return { ok: false, code: 404, error: "UNKNOWN_ITEM" };
  const row = ensureState(db, userId, now);
  const owned = parseJson<string[]>(row.owned_items_json, []);
  if (owned.includes(item.id)) return { ok: false, code: 409, error: "ALREADY_OWNED" };
  const level = Math.max(1, row.doghouse_level ?? 1);
  if (item.kind === "house" && (item.level ?? 0) !== level + 1) {
    return { ok: false, code: 409, error: (item.level ?? 0) <= level ? "ALREADY_OWNED" : "UPGRADE_PREVIOUS_FIRST" };
  }
  const progress = computeSpotProgress(db, userId, row, now);
  if (item.id === SWEATER_ID && progress.quizPasses < SPOT_SWEATER_QUIZ_PASSES) {
    return { ok: false, code: 409, error: "SWEATER_LOCKED" };
  }
  if (item.kind === "color" && progress.colorActiveDays < SPOT_COLOR_ACTIVE_DAYS) {
    return { ok: false, code: 409, error: "COLOR_COOLDOWN" };
  }
  if (item.kind === "house" && (item.level ?? 0) >= 3) {
    const gate = progress.houseGates.find((g) => g.level === item.level);
    if (!gate?.met) return { ok: false, code: 409, error: "HOUSE_GATE" };
  }
  if (row.points < item.cost) return { ok: false, code: 409, error: "NOT_ENOUGH_POINTS" };

  owned.push(item.id);
  const iso = now.toISOString();
  db.prepare("UPDATE spot_companion_state SET points = points - ?, owned_items_json = ?, updated_at = ? WHERE user_id = ?")
    .run(item.cost, JSON.stringify(owned), iso, userId);
  if (item.kind === "hat") {
    db.prepare("UPDATE spot_companion_state SET worn_hat = ? WHERE user_id = ?").run(item.id, userId);
  } else if (item.kind === "costume") {
    db.prepare("UPDATE spot_companion_state SET worn_costume = ? WHERE user_id = ?").run(item.id, userId);
  } else if (item.kind === "color") {
    db.prepare("UPDATE spot_companion_state SET base_coat = ?, last_color_unlock_at = ? WHERE user_id = ?")
      .run(item.id.replace(/^color_/, ""), iso, userId);
  } else if (item.kind === "house") {
    db.prepare("UPDATE spot_companion_state SET doghouse_level = ? WHERE user_id = ?").run(item.level, userId);
  }
  return { ok: true };
}

/** Put on / take off a hat or costume the student owns (itemId null = take off). */
function wearItem(db: DB, userId: string, slot: "hat" | "costume", itemId: string | null, now: Date): ShopOutcome {
  const row = ensureState(db, userId, now);
  if (itemId !== null) {
    const item = SPOT_SHOP_BY_ID.get(itemId);
    if (!item || item.kind !== slot) return { ok: false, code: 400, error: "WRONG_SLOT" };
    const owned = parseJson<string[]>(row.owned_items_json, []);
    if (!owned.includes(itemId)) return { ok: false, code: 409, error: "NOT_OWNED" };
  }
  const col = slot === "hat" ? "worn_hat" : "worn_costume";
  db.prepare(`UPDATE spot_companion_state SET ${col} = ?, updated_at = ? WHERE user_id = ?`).run(itemId, now.toISOString(), userId);
  return { ok: true };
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
      const owned = parseJson<string[]>(ensureState(db, req.user!.id, now).owned_items_json, []);
      if (!coatUsable(parsed.data.baseCoat, owned)) {
        res.status(409).json({ code: "COLOR_LOCKED", error: "Unlock this color in the shop first." });
        return;
      }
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

  /** Legacy sweater endpoint: the sweater is now the "costume_sweater" wardrobe item. */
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
      const owned = parseJson<string[]>(row.owned_items_json, []);
      if (parsed.data.action === "buy") {
        if (owned.includes(SWEATER_ID)) return wearItem(db, userId, "costume", SWEATER_ID, now);
        return buyShopItem(db, userId, SWEATER_ID, now);
      }
      if (!owned.includes(SWEATER_ID)) return { ok: false as const, code: 409, error: "SWEATER_NOT_OWNED" };
      const isOn = row.worn_costume === SWEATER_ID;
      const wear = parsed.data.wear === undefined ? !isOn : parsed.data.wear;
      return wearItem(db, userId, "costume", wear ? SWEATER_ID : null, now);
    })();

    if (!outcome.ok) {
      res.status(outcome.code).json({ code: outcome.error, error: "Could not update sweater." });
      return;
    }
    res.json({ state: getSpotState(db, userId, now) });
  });

  router.post("/spot/shop/buy", (req, res) => {
    const parsed = ShopBuyBody.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid shop item" });
      return;
    }
    if (!SPOT_SHOP_BY_ID.has(parsed.data.itemId)) {
      res.status(404).json({ code: "UNKNOWN_ITEM", error: "Unknown shop item" });
      return;
    }
    const userId = req.user!.id;
    const now = new Date();
    syncMilestonesAndProgress(db, userId, now);
    const outcome = db.transaction(() => buyShopItem(db, userId, parsed.data.itemId, now))();
    if (!outcome.ok) {
      res.status(outcome.code).json({
        code: outcome.error,
        error: "Could not buy this item.",
        state: getSpotState(db, userId, now),
      });
      return;
    }
    res.json({ state: getSpotState(db, userId, now) });
  });

  router.post("/spot/wear", (req, res) => {
    const parsed = WearBody.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid wear request" });
      return;
    }
    const userId = req.user!.id;
    const now = new Date();
    ensureState(db, userId, now);
    const outcome = db.transaction(() => wearItem(db, userId, parsed.data.slot, parsed.data.itemId, now))();
    if (!outcome.ok) {
      res.status(outcome.code).json({ code: outcome.error, error: "Could not change outfit." });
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
      if (awardOnce(db, userId, "starter:first_lecture_review", "starter_lecture_review", 5, now)) {
        awarded += 5;
      }
      // +8 per lecture, at most 3 lectures a day (about 2 study days of lectures for a cheap treat).
      if (countEventsToday(db, userId, "lecture_review", now) < DAILY_CAPS.lecture_review) {
        if (awardOnce(db, userId, `lecture_review:${parsed.data.refId}`, "lecture_review", 8, now, { refId: parsed.data.refId })) {
          awarded += 8;
        }
      }
    } else if (parsed.data.kind === "annotate") {
      if (awardOnce(db, userId, "starter:first_annotation", "starter_annotation", 5, now)) {
        awarded += 5;
      }
      const today = bangkokDateStr(now);
      const countToday = countEventsToday(db, userId, "annotate", now);
      if (countToday < DAILY_CAPS.annotate) {
        if (awardOnce(db, userId, `annotate:${today}:${countToday + 1}:${parsed.data.refId}`, "annotate", 3, now)) {
          awarded += 3;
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

    // Spot happily eats treats on every screen: points are earned by studying, then spent anywhere.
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
      const coatActive = Boolean(
        (row.active_coat === "gold" || row.active_coat === "aurora") &&
          row.coat_expires_at &&
          Date.parse(row.coat_expires_at) > now.getTime(),
      );
      const nextCoat: SpotCoat = treat.coat ?? (coatActive ? row.active_coat : "silver");
      const nextCoatExp = treat.coat
        ? new Date(now.getTime() + (treat.coatMinutes ?? 30) * 60_000).toISOString()
        : (coatActive ? row.coat_expires_at : null);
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
      if (awardOnce(db, userId, `weekly_ball:${week}`, "weekly_catch", 15, now, { courseCode: target })) {
        awarded = 15;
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
    const cleanedToday = countEventsToday(db, userId, "recycle_clean", now);

    let awarded = 0;
    if (cleanedToday < DAILY_CAPS.recycle_clean) {
      if (awardOnce(db, userId, `clean:${removed.id}`, "recycle_clean", 2, now, { kind: removed.kind })) {
        awarded = 2;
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
