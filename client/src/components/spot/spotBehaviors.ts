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
  | { type: "walk"; tx: number; ty: number; speed: number; pose: SpotPose; fx?: SpotFx; fromScale?: number; toScale?: number }
  | { type: "hop"; tx: number; ty: number; dur: number; arc: number; fx?: SpotFx }
  | { type: "wait"; pose: SpotPose; dur: number; fx?: SpotFx }
  | { type: "doorway"; mode: "in" | "out"; tx: number; ty: number; dur: number; pose: SpotPose; fx?: SpotFx; onDone?: () => void }
  | { type: "chase"; dur: number }
  | { type: "butterfly"; dur: number }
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
  /** "entrance" = crisp 5-8s lively arrival burst; "quiet" = calm, mostly-still study-buddy mode. */
  phase: "entrance" | "quiet";
};

export type PlannedEpisode = {
  id: string;
  steps: PetStep[];
  nextPhase: "entrance" | "quiet";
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

/** Debut & rotation vignette: butterfly lands on sleeping Peanut's nose -> cross-eyed wakeup -> chase & circles -> back to sleep & butterfly returns peacefully. */
export function planButterflyEpisode(): PlannedEpisode {
  return {
    id: "butterfly_nose_chase",
    steps: [{ type: "butterfly", dur: 17600 }],
    nextPhase: "quiet",
  };
}

export function planProceduralEpisode(ctx: DirectorContext): PlannedEpisode {
  const isLateNight = ctx.hour >= 22 || ctx.hour < 6;
  const isMorning = ctx.hour >= 6 && ctx.hour < 12;
  const isStudyScreen = ctx.tab === "studyplan" || ctx.tab === "stats";
  const isQuizScreen = ctx.tab === "quiz" || ctx.tab === "review" || ctx.tab === "mock";
  const isNotesScreen = ctx.tab === "notes" || ctx.tab === "library";
  const isBoosted = ctx.activeBuff === "chayen" || ctx.activeCoat !== "silver";
  const isSleepy = ctx.energy <= 35 || isLateNight;

  const safeLeft = ctx.minX + 58;
  const safeRight = ctx.viewportW - 58;
  const exitRight = ctx.viewportW + 78;

  // =========================================================================
  // PHASE B: QUIET STUDY-BUDDY MODE (stays parked in place, mostly still!)
  // Cycles softly between sleeping, sitting/quizzical, quiet nibbling, and
  // sitting with an occasional lazy hind-leg ear scratch.
  // =========================================================================
  if (ctx.phase === "quiet") {
    const quietCandidates: Array<{ id: string; weight: number; build: () => PetStep[] }> = [
      // 1. Curled-up sleeping (or levitating Matcha Zen nap) — 15-22s still
      {
        id: "quiet_sleep",
        weight: isStudyScreen ? 4.8 : isSleepy ? 4.4 : 2.5,
        build: () => [
          { type: "wait", pose: "sit", dur: 1100 },
          {
            type: "wait",
            pose: ctx.activeBuff === "matcha" ? "zenNap" : "nap",
            dur: 15000 + Math.random() * 7000,
            fx: "zzz",
          },
        ],
      },
      // 2. Sitting calmly & looking quizzical (gentle head-tilt every few seconds)
      {
        id: "quiet_quizzical",
        weight: isNotesScreen ? 3.2 : 2.8,
        build: () => [
          { type: "wait", pose: "sit", dur: 4200 + Math.random() * 1800 },
          { type: "wait", pose: "sitTilt", dur: 3800 + Math.random() * 1600 },
          { type: "wait", pose: "sit", dur: 4500 + Math.random() * 1800 },
          { type: "wait", pose: "sitTilt", dur: 3200 + Math.random() * 1200 },
        ],
      },
      // 3. Quietly nibbling / eating a snack in place (extra cozy on Quizzes!)
      {
        id: "quiet_eat",
        weight: isQuizScreen ? 3.6 : 1.7,
        build: () => [
          { type: "wait", pose: "sit", dur: 1800 },
          { type: "wait", pose: "eat", dur: 3200 },
          { type: "wait", pose: "lickChops", dur: 2100 },
          { type: "wait", pose: "sit", dur: 5800 + Math.random() * 2400 },
        ],
      },
      // 4. Sitting still & scratching behind ear with hind foot, then settling back
      {
        id: "quiet_scratch",
        weight: 2.5,
        build: () => [
          { type: "wait", pose: "sit", dur: 4400 + Math.random() * 1800 },
          { type: "wait", pose: "scratch", dur: 2400 },
          { type: "wait", pose: "headShake", dur: 520 },
          { type: "wait", pose: "sitTilt", dur: 3400 },
          { type: "wait", pose: "sit", dur: 4600 + Math.random() * 2000 },
        ],
      },
      // 5. Gentle low-battery standby if away for days
      {
        id: "quiet_low_batt",
        weight: ctx.energy <= 32 ? 4.5 : 0,
        build: () => [{ type: "wait", pose: "lowBatt", dur: 16000 + Math.random() * 6000 }],
      },
      // 6. Occasional butterfly-on-nose & playful chase vignette
      {
        id: "butterfly_nose_chase",
        weight: ctx.energy > 32 && !isStudyScreen ? 1.15 : 0,
        build: () => planButterflyEpisode().steps,
      },
    ];
    const chosen = pickWeighted(
      quietCandidates.filter((c) => c.weight > 0),
      ctx.recentIds,
    );
    return { id: chosen.id, steps: chosen.build(), nextPhase: "quiet" };
  }

  // =========================================================================
  // PHASE A: CRISP 4-5s LIVELY ENTRANCE BURST -> then settles into Quiet Mode
  // =========================================================================
  const p1 = pickPerch(ctx);
  const perchRightX = clamp(p1.right - 26, safeLeft, safeRight);
  const perchMidX = clamp(p1.cx, safeLeft, safeRight);
  const perchLeftX = clamp(p1.left + 22, safeLeft, safeRight);
  const floorX = clamp(safeLeft + Math.random() * Math.max(40, safeRight - safeLeft), safeLeft, safeRight);

  const entranceCandidates: Array<{ id: string; weight: number; build: () => PetStep[] }> = [
    // 1. Trot in, hop onto card perch, quick sniff & lick, then settle (~4.5s)
    {
      id: "enter_sniff_lick",
      weight: isSleepy ? 1.0 : isMorning ? 2.8 : 2.4,
      build: () => [
        { type: "walk", tx: perchLeftX, ty: ctx.floorY, speed: 205, pose: "trot" },
        ...hopSteps(perchMidX, p1.topY, 46, 460),
        { type: "wait", pose: "sniff", dur: 950 },
        { type: "wait", pose: "lick", dur: 1050 },
      ],
    },
    // 2. Hop onto card rim, short sniff-creep -> cute sneeze -> settle (~4.4s)
    {
      id: "enter_sniff_sneeze",
      weight: isMorning ? 2.4 : 1.7,
      build: () => {
        const b = clamp(perchLeftX + 52, safeLeft, safeRight);
        return [
          ...hopSteps(perchLeftX, p1.topY, 44, 450),
          { type: "walk", tx: b, ty: p1.topY, speed: 62, pose: "creep" },
          { type: "wait", pose: "sniff", dur: 750 },
          { type: "wait", pose: "sneeze", dur: 820, fx: "sneeze" },
          { type: "wait", pose: "headShake", dur: 440 },
        ];
      },
    },
    // 3. Play-bow & quick happy tail-spin -> hop onto cozy perch (~4.5s)
    {
      id: "enter_play_spin",
      weight: isBoosted ? 3.2 : isSleepy ? 0.6 : 1.9,
      build: () => [
        { type: "walk", tx: floorX, ty: ctx.floorY, speed: 215, pose: "trot" },
        { type: "wait", pose: "bow", dur: 850 },
        { type: "wait", pose: "tailSpin", dur: 1100, fx: isBoosted ? "sparks" : null },
        ...hopSteps(perchRightX, p1.topY, 46, 460),
      ],
    },
    // 4. Cozy perch hop -> quick ear scratch -> settle (~4.2s, favorite on Study Plan!)
    {
      id: "enter_cozy_perch",
      weight: isStudyScreen ? 4.8 : isSleepy ? 3.6 : 1.8,
      build: () => [
        { type: "walk", tx: perchRightX, ty: ctx.floorY, speed: 180, pose: "stroll" },
        ...hopSteps(perchRightX, p1.topY, 42, 450),
        { type: "wait", pose: "scratch", dur: 1450 },
        { type: "wait", pose: "headShake", dur: 440 },
      ],
    },
    // 5. Polite hungry chop-lick entrance on Quizzes screen (~4.4s)
    {
      id: "enter_quiz_hint",
      weight: isQuizScreen && ctx.points >= 30 ? 4.6 : 0.25,
      build: () => [
        ...hopSteps(perchMidX, p1.topY, 46, 450),
        { type: "wait", pose: "sitTilt", dur: 900 },
        { type: "wait", pose: "lickChops", dur: 1500 },
        { type: "wait", pose: "bow", dur: 850 },
      ],
    },
    // 6. Excited Holo-Ball play-bow on Lecture Notes when weekly ball is unfound (~4.5s)
    {
      id: "enter_notes_ball",
      weight: isNotesScreen && ctx.hasUnfoundBallHere ? 6.0 : 0,
      build: () => [
        { type: "walk", tx: perchMidX, ty: ctx.floorY, speed: 210, pose: "trot" },
        { type: "wait", pose: "bow", dur: 1150, fx: "alert" },
        { type: "wait", pose: "tailSpin", dur: 950, fx: "sparks" },
        ...hopSteps(perchRightX, p1.topY, 46, 450),
      ],
    },
    // 7. Rare Surprise Close-Up Screen Lick -> then hops to corner & settles (~5.4s)
    {
      id: "enter_screen_lick",
      weight: ctx.canScreenLick && !isQuizScreen && !isNotesScreen ? 0.45 : 0,
      build: () => [
        { type: "walk", tx: (safeLeft + safeRight) / 2, ty: ctx.floorY, speed: 220, pose: "trot" },
        { type: "screenLick", dur: 3900 },
        ...hopSteps(perchRightX, p1.topY, 42, 440),
      ],
    },
    // 8. Quick sniff + hop to perch (quiet arrival variant, ~4.0s)
    {
      id: "enter_quiet_arrival",
      weight: isSleepy ? 2.4 : 1.2,
      build: () => [
        { type: "walk", tx: perchRightX, ty: ctx.floorY, speed: 190, pose: "trot" },
        ...hopSteps(perchRightX, p1.topY, 44, 450),
        { type: "wait", pose: "sniff", dur: 900 },
        { type: "wait", pose: "sitTilt", dur: 900 },
      ],
    },
    // 9. Special-occasion playful mouse/finger chase (boosted coat/Cha-Yen or rare happy surprise!)
    {
      id: "enter_pointer_chase",
      weight: !isSleepy && !isStudyScreen ? (isBoosted ? 1.8 : 0.45) : 0,
      build: () => [
        { type: "walk", tx: perchMidX, ty: ctx.floorY, speed: 205, pose: "trot" },
        { type: "wait", pose: "bow", dur: 650, fx: "alert" },
        { type: "chase", dur: 9000 },
        ...hopSteps(perchRightX, p1.topY, 44, 480, "hearts"),
      ],
    },
    // 10. Butterfly-on-nose wakeup, chase in circles, and peaceful return to sleep
    {
      id: "butterfly_nose_chase",
      weight: !isSleepy && !isStudyScreen ? 1.55 : 0.4,
      build: () => planButterflyEpisode().steps,
    },
  ];
  const candidates = entranceCandidates.filter((c) => c.weight > 0);
  const chosen = pickWeighted(candidates, ctx.recentIds);
  return { id: chosen.id, steps: chosen.build(), nextPhase: "quiet" };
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
      { type: "wait", pose: "eat", dur: 1000, fx: "sparks" },
      ...hopSteps(safeLeft, ctx.floorY, 42, 400, "sparks"),
      { type: "walk", tx: safeRight, ty: ctx.floorY, speed: 390, pose: "dash", fx: "sparks" },
      { type: "wait", pose: "bow", dur: 500, fx: "alert" },
      { type: "chase", dur: 11000 },
      ...hopSteps(cx, py, 50, 500, "hearts"),
      { type: "wait", pose: "sit", dur: 1200, fx: "hearts" },
    );
  } else if (reaction === "spin" || reaction === "gold" || reaction === "aurora") {
    const fx: SpotFx = reaction === "spin" ? "pandan" : "sparks";
    steps.push(
      { type: "wait", pose: "eat", dur: 1100, fx },
      { type: "wait", pose: "tailSpin", dur: 1550, fx },
      ...(reaction === "gold" || reaction === "aurora" ? [{ type: "chase" as const, dur: 11000 }] : []),
      ...hopSteps(cx, py, 50, 500, fx),
      { type: "wait", pose: "sit", dur: 1400, fx: "hearts" },
    );
  } else if (reaction === "turbo") {
    steps.push(
      { type: "wait", pose: "eat", dur: 1000, fx: "sparks" },
      { type: "wait", pose: "tailSpin", dur: 1200, fx: "sparks" },
      { type: "chase", dur: 9500 },
      ...hopSteps(cx, py, 46, 480, "hearts"),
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
