/**
 * Procedural Context-Aware Behavior Director for Spot (Robodog).
 *
 * Composes non-repetitive cameo episodes out of small reusable animation atoms,
 * weighted by:
 *   - Current screen (Today, Study Plan, Quizzes, Lecture Notes, etc.)
 *   - Time of day (morning / afternoon / evening / late-night)
 *   - Spot's live energy, mood, active coat (Gold / Aurora), and active treat buff
 *   - Anti-repeat memory (never repeats the last 3 gags back-to-back!)
 */
import type { SpotCoat, SpotFx, SpotPose } from "./spotArtwork.ts";

export type PetStep =
  | { type: "walk"; tx: number; ty: number; speed: number; pose: SpotPose; fx?: SpotFx }
  | { type: "hop"; tx: number; ty: number; dur: number; arc: number; fx?: SpotFx }
  | { type: "wait"; pose: SpotPose; dur: number; fx?: SpotFx }
  | { type: "screenLick"; dur: number }
  | { type: "offscreen"; dur: number };

export type PerchRect = {
  left: number;
  right: number;
  cx: number;
  topY: number;
};

export type DirectorContext = {
  tab: string;
  hour: number;
  energy: number;
  mood: number;
  points: number;
  activeCoat: SpotCoat;
  activeBuff: string | null;
  hasUnfoundBallHere: boolean;
  viewportW: number;
  viewportH: number;
  minX: number;
  floorY: number;
  perches: PerchRect[];
  currentX: number;
  currentY: number;
  recentIds: string[];
  canScreenLick: boolean;
};

export type PlannedEpisode = {
  id: string;
  steps: PetStep[];
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function pickWeighted<T extends { id: string; weight: number }>(items: T[], recentIds: string[]): T {
  const adjusted = items
    .map((item) => {
      const recencyIdx = recentIds.lastIndexOf(item.id);
      const penalty = recencyIdx === -1 ? 1 : recencyIdx === recentIds.length - 1 ? 0.08 : 0.35;
      return { item, w: Math.max(0.01, item.weight * penalty) };
    })
    .filter((x) => x.w > 0);
  const total = adjusted.reduce((acc, x) => acc + x.w, 0);
  let r = Math.random() * total;
  for (const x of adjusted) {
    r -= x.w;
    if (r <= 0) return x.item;
  }
  return adjusted[adjusted.length - 1].item;
}

function pickPerch(ctx: DirectorContext): PerchRect {
  if (ctx.perches.length > 0) {
    return ctx.perches[Math.floor(Math.random() * ctx.perches.length)];
  }
  return {
    left: ctx.minX + 48,
    right: ctx.viewportW - 48,
    cx: (ctx.minX + ctx.viewportW) / 2,
    topY: ctx.floorY,
  };
}

/** Add Disney-style squash anticipation + parabolic hop + soft landing settle! */
export function hopSteps(tx: number, ty: number, arc = 52, dur = 680, fx?: SpotFx): PetStep[] {
  return [
    { type: "wait", pose: "anticipation", dur: 170 },
    { type: "hop", tx, ty, dur, arc, fx },
    { type: "wait", pose: "land", dur: 140 },
  ];
}

export function planProceduralEpisode(ctx: DirectorContext): PlannedEpisode {
  const isLateNight = ctx.hour >= 22 || ctx.hour < 6;
  const isMorning = ctx.hour >= 6 && ctx.hour < 12;
  const isStudyScreen = ctx.tab === "studyplan" || ctx.tab === "stats";
  const isQuizScreen = ctx.tab === "quiz" || ctx.tab === "review" || ctx.tab === "mock";
  const isNotesScreen = ctx.tab === "notes" || ctx.tab === "library";
  const isBoosted = ctx.activeBuff === "chayen" || ctx.activeCoat !== "silver";
  const isSleepy = ctx.energy <= 35 || isLateNight;

  const p1 = pickPerch(ctx);
  const p2 = ctx.perches.length > 1 ? ctx.perches[(ctx.perches.indexOf(p1) + 1) % ctx.perches.length] : p1;
  const safeLeft = ctx.minX + 36;
  const safeRight = ctx.viewportW - 36;
  const exitLeft = ctx.minX - 55;
  const exitRight = ctx.viewportW + 55;
  const spotX = clamp(p1.left + Math.random() * Math.max(20, p1.right - p1.left), safeLeft, safeRight);
  const floorX = clamp(safeLeft + Math.random() * Math.max(40, safeRight - safeLeft), safeLeft, safeRight);

  const allCandidates: Array<{ id: string; weight: number; build: () => PetStep[] }> = [
    // 1. Curious Sniff, Lick & Distracted Dash (!)
    {
      id: "sniff_lick_dash",
      weight: isSleepy ? 0.8 : isMorning ? 2.6 : 2.1,
      build: () => [
        { type: "walk", tx: spotX, ty: ctx.floorY, speed: 95, pose: "trot" },
        ...hopSteps(clamp(p1.cx, safeLeft, safeRight), p1.topY, 54),
        { type: "wait", pose: "sniff", dur: 1400 },
        { type: "wait", pose: "lick", dur: 1650 },
        { type: "wait", pose: "sit", dur: 650, fx: "alert" },
        ...hopSteps(clamp(p2.cx, safeLeft, safeRight), ctx.floorY, 46),
        { type: "walk", tx: Math.random() < 0.5 ? exitRight : exitLeft, ty: ctx.floorY, speed: 245, pose: "dash" },
        { type: "offscreen", dur: 7000 + Math.random() * 6000 },
      ],
    },
    // 2. Sit Calmly & Hind-Leg Ear Scratch + Head Shake
    {
      id: "sit_ear_scratch",
      weight: isStudyScreen ? 2.4 : 2.2,
      build: () => [
        ...hopSteps(clamp(p1.right - 20, safeLeft, safeRight), p1.topY, 50),
        { type: "wait", pose: "sit", dur: 1600 },
        { type: "wait", pose: "scratch", dur: 2500 },
        { type: "wait", pose: "headShake", dur: 620 },
        { type: "wait", pose: "sitTilt", dur: 2100 },
        ...hopSteps(floorX, ctx.floorY, 46),
        { type: "walk", tx: exitLeft, ty: ctx.floorY, speed: 82, pose: "stroll" },
        { type: "offscreen", dur: 8000 + Math.random() * 6000 },
      ],
    },
    // 3. Sniff Trail along card rim -> Cute Sneeze!
    {
      id: "sniff_sneeze",
      weight: isMorning ? 2.2 : 1.5,
      build: () => {
        const a = clamp(p1.left + 16, safeLeft, safeRight);
        const b = clamp(p1.left + 84, safeLeft, safeRight);
        return [
          ...hopSteps(a, p1.topY, 48),
          { type: "walk", tx: b, ty: p1.topY, speed: 44, pose: "creep" },
          { type: "wait", pose: "sniff", dur: 1100 },
          { type: "wait", pose: "sneeze", dur: 950, fx: "sneeze" },
          { type: "wait", pose: "headShake", dur: 520 },
          { type: "wait", pose: "sit", dur: 1600 },
        ];
      },
    },
    // 4. Tail-Chase Spin & Play-Bow
    {
      id: "tail_chase_play",
      weight: isBoosted ? 3.0 : isSleepy ? 0.5 : 1.7,
      build: () => [
        { type: "walk", tx: floorX, ty: ctx.floorY, speed: 120, pose: "trot" },
        { type: "wait", pose: "bow", dur: 1450 },
        { type: "wait", pose: "tailSpin", dur: 1750, fx: isBoosted ? "sparks" : null },
        { type: "wait", pose: "sit", dur: 1200, fx: "hearts" },
      ],
    },
    // 5. Cozy Curl-Up Nap (strongly preferred on Study Plan / Progress & Late Night!)
    {
      id: "cozy_nap",
      weight: isStudyScreen ? 5.5 : isSleepy ? 3.8 : 0.7,
      build: () => [
        ...hopSteps(clamp(p1.right - 26, safeLeft, safeRight), p1.topY, 44),
        { type: "wait", pose: "sit", dur: 1100 },
        { type: "wait", pose: ctx.activeBuff === "matcha" ? "zenNap" : "nap", dur: 9500, fx: "zzz" },
        { type: "wait", pose: "headShake", dur: 550 },
        { type: "wait", pose: "sitTilt", dur: 1400 },
      ],
    },
    // 6. Polite Hungry Head-Tilt & Chop-Lick on Quizzes screen (hints he eats here!)
    {
      id: "quiz_treat_hint",
      weight: isQuizScreen && ctx.points >= 30 ? 4.4 : 0.25,
      build: () => [
        ...hopSteps(clamp(p1.cx, safeLeft, safeRight), p1.topY, 48),
        { type: "wait", pose: "sitTilt", dur: 1600 },
        { type: "wait", pose: "lickChops", dur: 2200 },
        { type: "wait", pose: "bow", dur: 1200 },
        { type: "wait", pose: "sit", dur: 1800 },
      ],
    },
    // 7. Excited Play-Bow Hint when hidden weekly Holo-Ball is on this Notes screen!
    {
      id: "notes_ball_hint",
      weight: isNotesScreen && ctx.hasUnfoundBallHere ? 6.0 : 0,
      build: () => [
        { type: "walk", tx: clamp(p1.cx, safeLeft, safeRight), ty: ctx.floorY, speed: 135, pose: "trot" },
        { type: "wait", pose: "bow", dur: 2200, fx: "alert" },
        { type: "wait", pose: "tailSpin", dur: 1100, fx: "sparks" },
        { type: "wait", pose: "sitTilt", dur: 1800 },
      ],
    },
    // 8. Rare Surprise Close-Up Screen Lick (leaves fading saliva streak on glass!)
    {
      id: "screen_lick",
      weight: ctx.canScreenLick && !isQuizScreen && !isNotesScreen ? 0.55 : 0,
      build: () => [
        { type: "walk", tx: (safeLeft + safeRight) / 2, ty: ctx.floorY, speed: 130, pose: "trot" },
        { type: "wait", pose: "sitTilt", dur: 700, fx: "alert" },
        { type: "screenLick", dur: 4500 },
        { type: "wait", pose: "headShake", dur: 550 },
        { type: "walk", tx: exitRight, ty: ctx.floorY, speed: 155, pose: "trot" },
        { type: "offscreen", dur: 9000 + Math.random() * 6000 },
      ],
    },
    // 9. Gentle Low-Battery Standby (if away for days — cozy, zero guilt)
    {
      id: "sleepy_standby",
      weight: ctx.energy <= 32 ? 4.2 : 0,
      build: () => [
        { type: "walk", tx: clamp(safeRight - 42, safeLeft, safeRight), ty: ctx.floorY, speed: 62, pose: "stroll" },
        { type: "wait", pose: "lowBatt", dur: 6500 },
      ],
    },
  ];
  const candidates = allCandidates.filter((c) => c.weight > 0);

  const chosen = pickWeighted(candidates, ctx.recentIds);
  return { id: chosen.id, steps: chosen.build() };
}

/** Build an immediate animated treat reaction sequence when the student feeds Spot! */
export function buildTreatReactionSteps(
  reaction: string,
  ctx: { minX: number; viewportW: number; floorY: number; perch?: PerchRect; messX?: number; messKind?: string },
): PetStep[] {
  const safeLeft = ctx.minX + 42;
  const safeRight = ctx.viewportW - 42;
  const cx = clamp(ctx.perch ? ctx.perch.cx : (safeLeft + safeRight) / 2, safeLeft, safeRight);
  const py = ctx.perch ? ctx.perch.topY : ctx.floorY;

  const steps: PetStep[] = [...hopSteps(cx, py, 50, 560)];

  if (reaction === "zoomies") {
    steps.push(
      { type: "wait", pose: "eat", dur: 1100, fx: "sparks" },
      ...hopSteps(safeLeft, ctx.floorY, 42, 420, "sparks"),
      { type: "walk", tx: safeRight, ty: ctx.floorY, speed: 390, pose: "dash", fx: "sparks" },
      { type: "walk", tx: safeLeft, ty: ctx.floorY, speed: 390, pose: "dash", fx: "sparks" },
      ...hopSteps(cx, py, 58, 560, "sparks"),
      { type: "wait", pose: "sit", dur: 1600, fx: "hearts" },
    );
  } else if (reaction === "spin" || reaction === "gold" || reaction === "aurora") {
    const fx: SpotFx = reaction === "spin" ? "pandan" : "sparks";
    steps.push(
      { type: "wait", pose: "eat", dur: 1200, fx },
      { type: "wait", pose: "tailSpin", dur: 1850, fx },
      ...hopSteps(cx, py, 56, 520, fx),
      { type: "wait", pose: "sit", dur: 1800, fx: "hearts" },
    );
  } else if (reaction === "spicy") {
    steps.push(
      { type: "wait", pose: "eat", dur: 900 },
      { type: "wait", pose: "spicy", dur: 2200, fx: "spicy" },
      { type: "wait", pose: "headShake", dur: 650 },
      { type: "wait", pose: "lickChops", dur: 1300 },
    );
  } else if (reaction === "zen") {
    steps.push(
      { type: "wait", pose: "eat", dur: 1000, fx: "pandan" },
      { type: "wait", pose: "zenNap", dur: 5200, fx: "zzz" },
    );
  } else if (reaction === "boba") {
    steps.push(
      { type: "wait", pose: "boba", dur: 2600, fx: "boba" },
      { type: "wait", pose: "sit", dur: 1400, fx: "hearts" },
    );
  } else if (reaction === "mooping") {
    steps.push(
      { type: "wait", pose: "lickChops", dur: 1500, fx: "hearts" },
      { type: "wait", pose: "eat", dur: 1800, fx: "hearts" },
      { type: "wait", pose: "sitTilt", dur: 1400 },
    );
  } else {
    steps.push(
      { type: "wait", pose: "eat", dur: 2400, fx: "sparks" },
      { type: "wait", pose: "sit", dur: 1400, fx: "hearts" },
    );
  }

  // If feeding spawned a funny recyclable nut/bolt or coolant puddle, walk down and drop it sheepishly!
  if (ctx.messX != null) {
    const dropX = clamp(ctx.messX, safeLeft, safeRight);
    const isCoolant = ctx.messKind === "coolant" || ctx.messKind === "chayen_coolant";
    steps.push(
      ...hopSteps(dropX, ctx.floorY, 44, 520),
      { type: "wait", pose: isCoolant ? "legLift" : "sheepishDrop", dur: 1650, fx: "blush" },
      { type: "walk", tx: clamp(dropX + 64, safeLeft, safeRight), ty: ctx.floorY, speed: 120, pose: "trot" },
    );
  }

  return steps;
}
