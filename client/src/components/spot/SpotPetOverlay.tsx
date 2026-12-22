/**
 * Free-roaming z-30 desktop-pet overlay for Spot (Robodog).
 *
 * Lives persistently above all screens (pointer-events-none everywhere except Spot's own
 * hitbox and recyclable nut/bolt/coolant drops) so Spot NEVER teleports, NEVER clips behind
 * cards, and NEVER interferes with student taps.
 */
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import type { Layout } from "../ui.tsx";
import { useT } from "../../i18n.tsx";
import { resolvePetName, useSpot, type SpotCommand } from "./SpotContext.tsx";
import type { FeedStagePhase } from "./SpotFeedStage.tsx";
import {
  buildButterflyMarkup,
  buildMessMarkup,
  buildScreenLickSvg,
  buildSpotMarkup,
  injectSpotCss,
  type SpotCoat,
  type SpotFx,
  type SpotPose,
} from "./spotArtwork.ts";
import {
  hopSteps,
  planButterflyEpisode,
  planProceduralEpisode,
  type PerchRect,
  type PetStep,
} from "./spotBehaviors.ts";

const BUTTERFLY_DEBUT_KEY = "termtrail.spot.butterflyDebutSeen.v1";

const SpotFeedStage = lazy(() =>
  import("./SpotFeedStage.tsx").then((m) => ({ default: m.SpotFeedStage })),
);

function discoverPerches(minX: number, vw: number, floorY: number): PerchRect[] {
  if (typeof document === "undefined") return [];
  const main = document.querySelector("main");
  if (!main) return [];
  const nodes = main.querySelectorAll("section, [data-spot-perch], .rounded-2xl");
  const out: PerchRect[] = [];
  for (const el of nodes) {
    const r = el.getBoundingClientRect();
    if (r.width < 150 || r.height < 64) continue;
    if (r.top < 86 || r.top > floorY - 56) continue;
    const left = Math.max(minX + 24, r.left + 28);
    const right = Math.min(vw - 24, r.right - 28);
    if (right - left < 60) continue;
    // Deduplicate perches at almost the same Y & X
    if (out.some((p) => Math.abs(p.topY - r.top) < 28 && Math.abs(p.cx - (left + right) / 2) < 90)) continue;
    out.push({ left, right, cx: (left + right) / 2, topY: r.top + 3 });
    if (out.length >= 4) break;
  }
  return out;
}

export function SpotPetOverlay({ tab, layout, suppressed = false }: { tab: string; layout: Layout; suppressed?: boolean }) {
  const { state, dismissedForSession, setPouchOpen, cleanMess, subscribeCommands } = useSpot();
  const { lang } = useT();
  const isTh = lang === "th";
  const isSuppressed = suppressed || dismissedForSession;

  const nodeRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const butterflyRef = useRef<HTMLDivElement>(null);
  const butterflySvgRef = useRef<SVGSVGElement>(null);
  const butterflyStateRef = useRef({ baseY: 160, homeX: 200, lastMode: "" as "" | "fly" | "rest" });
  const [screenLickCoat, setScreenLickCoat] = useState<SpotCoat | null>(null);
  const [feedSession, setFeedSession] = useState<{
    treatId: string;
    reaction: string;
    messX?: number;
    messKind?: string;
    phase: FeedStagePhase;
  } | null>(null);
  const feedSessionRef = useRef(feedSession);
  feedSessionRef.current = feedSession;
  const feedTimerRef = useRef<number | null>(null);
  const [ballPos, setBallPos] = useState<{ x: number; y: number } | null>(null);
  const [doghouseAnim, setDoghouseAnim] = useState<"letOut" | "goInside" | null>(null);
  const doghouseTimer = useRef<number | null>(null);
  const doghouseAnimRef = useRef<"letOut" | "goInside" | null>(null);
  doghouseAnimRef.current = doghouseAnim;
  const wakeRef = useRef<() => void>(() => {});
  const renderNowRef = useRef<() => void>(() => {});
  const hoverPetRef = useRef(false);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    mode: "pending" | "petting" | "dragging";
    startX: number;
    startY: number;
    lastX: number;
    petTimer: number | null;
  }>({ active: false, pointerId: -1, mode: "pending", startX: 0, startY: 0, lastX: 0, petTimer: null });

  const stateRef = useRef(state);
  stateRef.current = state;
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const langRef = useRef(lang);
  langRef.current = lang;
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const suppressedRef = useRef(isSuppressed);
  suppressedRef.current = isSuppressed;

  useEffect(() => {
    if (isSuppressed) {
      setScreenLickCoat(null);
      setBallPos(null);
      setPouchOpen(false);
    }
  }, [isSuppressed, setPouchOpen]);

  const pointerRef = useRef({ x: 0, y: 0, lastAt: 0 });
  const chaseRef = useRef({
    baseY: 0,
    hopOffset: 0,
    hopVy: 0,
    nextHopAt: 0,
    caughtUntil: 0,
    caughtCooldownUntil: 0,
    lastFrameAt: 0,
  });

  // Track mouse / finger position passively so Spot can chase it on special occasions
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      pointerRef.current.x = e.clientX;
      pointerRef.current.y = e.clientY;
      pointerRef.current.lastAt = performance.now();
    };
    const onTouch = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      pointerRef.current.x = t.clientX;
      pointerRef.current.y = t.clientY;
      pointerRef.current.lastAt = performance.now();
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("touchmove", onTouch, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("touchmove", onTouch);
    };
  }, []);

  const petRef = useRef({
    x: -55,
    y: 160,
    dir: 1 as 1 | -1,
    scale: 1,
    opacity: 1,
    pose: "trot" as SpotPose,
    fx: null as SpotFx,
    lastKey: "",
    queue: [] as PetStep[],
    current: null as (PetStep & { sx: number; sy: number; computedDur: number }) | null,
    stepStart: 0,
    recentIds: [] as string[],
    lastScreenLickAt: 0,
    hidden: false,
    phase: "entrance" as "entrance" | "quiet",
    quietCyclesLeft: 0,
  });

  // On tab switch, give Spot a fresh crisp 5-8s arrival burst for the new screen, then settle into Quiet Mode
  const prevTabRef = useRef(tab);
  useEffect(() => {
    if (prevTabRef.current === tab) return;
    prevTabRef.current = tab;
    const p = petRef.current;
    p.phase = "entrance";
    p.quietCyclesLeft = 0;
    // If he was sitting quietly on the old screen's card perch, interrupt gently so he re-anchors to the new screen
    if (p.current?.type === "wait") {
      p.current = null;
      p.queue = [];
    }
    wakeRef.current();
  }, [tab]);

  useEffect(() => {
    injectSpotCss();
  }, []);

  // Listen for imperative commands (feeding a treat, napping, catch, screen-lick preview)
  useEffect(() => {
    return subscribeCommands((cmd: SpotCommand) => {
      const p = petRef.current;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const minX = layoutRef.current === "sidebar" ? 248 : layoutRef.current === "rail" ? 76 : 12;
      const floorY = layoutRef.current === "phone" ? vh - 74 : vh - 14;
      const perches = discoverPerches(minX, vw, floorY);

      p.current = null;
      p.hidden = false;
      p.scale = 1;
      p.opacity = 1;
      p.phase = "quiet";
      p.quietCyclesLeft = 3;
      if (cmd.kind !== "letOut" && cmd.kind !== "goInside") {
        if (p.x < minX - 24) {
          p.x = minX - 64;
          p.y = floorY;
        } else if (p.x > vw + 24) {
          p.x = vw + 64;
          p.y = floorY;
        }
      }

      if (cmd.kind === "treat") {
        if (feedTimerRef.current != null) {
          window.clearTimeout(feedTimerRef.current);
          feedTimerRef.current = null;
        }
        const safeLeft = minX + 56;
        const safeRight = Math.max(safeLeft, vw - 56);
        const startX = Math.max(safeLeft, Math.min(safeRight, p.x));
        p.x = startX;
        p.y = floorY;
        p.dir = startX <= (minX + vw) / 2 ? 1 : -1;
        p.queue = [
          { type: "wait", pose: "bow", dur: 700, fx: "alert" },
          { type: "wait", pose: "sitTilt", dur: 2500, fx: "hearts" },
        ];
        setFeedSession({
          treatId: cmd.treatId,
          reaction: cmd.reaction,
          messX: cmd.messX,
          messKind: cmd.messKind,
          phase: "calling",
        });
      } else if (cmd.kind === "nap") {
        const target = perches[0];
        const tx = target ? target.right - 22 : vw - 64;
        const ty = target ? target.topY : floorY;
        p.queue = [
          ...hopSteps(tx, ty, 46, 560),
          { type: "wait", pose: "sit", dur: 700 },
          { type: "wait", pose: stateRef.current?.activeBuff === "matcha" ? "zenNap" : "nap", dur: 11000, fx: "zzz" },
        ];
      } else if (cmd.kind === "catch") {
        const landX = Math.max(minX + 60, Math.min(vw - 60, p.x < vw / 2 ? vw * 0.72 : vw * 0.32));
        setBallPos({ x: landX, y: floorY - 26 });
        window.setTimeout(() => setBallPos(null), 1050);
        p.queue = [
          { type: "wait", pose: "bow", dur: 450 },
          ...hopSteps(landX, floorY, 68, 660, "sparks"),
          { type: "wait", pose: "tailSpin", dur: 1100, fx: "sparks" },
          { type: "chase", dur: 9000 },
          ...hopSteps(perches[0] ? perches[0].right - 24 : vw - 68, perches[0] ? perches[0].topY : floorY, 44, 480, "hearts"),
        ];
      } else if (cmd.kind === "chase") {
        const landX = perches[0] ? perches[0].right - 24 : vw - 68;
        const landY = perches[0] ? perches[0].topY : floorY;
        p.queue = [
          { type: "wait", pose: "bow", dur: 520, fx: "alert" },
          { type: "chase", dur: cmd.dur ?? 11000 },
          ...hopSteps(landX, landY, 44, 480, "hearts"),
        ];
      } else if (cmd.kind === "pet") {
        p.queue = [
          { type: "wait", pose: "lick", dur: 1100, fx: "hearts" },
          { type: "wait", pose: "sitTilt", dur: 1400, fx: "hearts" },
        ];
      } else if (cmd.kind === "letOut") {
        // Smoothly bound straight OUT of the doghouse doorway and zoom around Settings for ~4.8 seconds!
        const startX = cmd.originX ?? (minX + vw) / 2;
        const startY = cmd.originY ?? floorY;
        const grassY = Math.min(floorY, startY + 8);
        const exitRightX = Math.min(vw - 64, startX + 74);
        p.x = startX;
        p.y = startY - 6;
        p.dir = 1;
        p.scale = 0.62;
        p.opacity = 0.25;
        p.hidden = false;
        p.phase = "entrance";
        p.quietCyclesLeft = 0;
        const leftX = Math.max(minX + 68, vw * 0.22);
        const rightX = Math.min(vw - 68, vw * 0.78);
        const midX = (leftX + rightX) / 2;
        p.queue = [
          { type: "doorway", mode: "out", tx: exitRightX, ty: grassY, dur: 420, pose: "dash", fx: "sparks" },
          { type: "walk", tx: leftX, ty: floorY, speed: 340, pose: "dash", fx: "sparks" },
          ...hopSteps(midX, floorY - 24, 58, 430, "hearts"),
          { type: "walk", tx: rightX, ty: floorY, speed: 330, pose: "dash", fx: "sparks" },
          { type: "wait", pose: "tailSpin", dur: 950, fx: "hearts" },
          { type: "wait", pose: "bow", dur: 600, fx: "hearts" },
          { type: "walk", tx: vw + 85, ty: floorY, speed: 270, pose: "dash", fx: "sparks" },
        ];
        setDoghouseAnim("letOut");
        if (doghouseTimer.current != null) window.clearTimeout(doghouseTimer.current);
        doghouseTimer.current = window.setTimeout(() => {
          setDoghouseAnim((cur) => (cur === "letOut" ? null : cur));
        }, 5400);
      } else if (cmd.kind === "goInside") {
        // Trot happily across Settings and duck back INTO his arched doghouse doorway!
        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
        if (reduced) {
          setDoghouseAnim(null);
          cmd.onEntered?.();
          return;
        }
        const doorX = cmd.targetX;
        const doorY = cmd.targetY;
        const grassY = Math.min(floorY, doorY + 6);
        const alreadyVisibleOnSettings =
          doghouseAnimRef.current === "letOut" && !p.hidden && p.x > minX - 20 && p.x < vw + 20;
        if (!alreadyVisibleOnSettings) {
          const fromLeft = doorX >= (minX + vw) * 0.45;
          p.x = fromLeft ? Math.max(minX - 48, doorX - 240) : Math.min(vw + 48, doorX + 240);
          p.y = grassY;
          p.dir = fromLeft ? 1 : -1;
        }
        p.scale = 1;
        p.opacity = 1;
        p.hidden = false;
        const fromLeft = p.x <= doorX;
        const approachX = fromLeft ? Math.max(minX + 36, doorX - 66) : Math.min(vw - 36, doorX + 66);
        p.queue = [
          { type: "walk", tx: approachX, ty: grassY, speed: 300, pose: "trot", fx: "hearts" },
          { type: "wait", pose: "bow", dur: 220, fx: "hearts" },
          {
            type: "doorway",
            mode: "in",
            tx: doorX,
            ty: doorY - 6,
            dur: 440,
            pose: "trot",
            fx: "hearts",
            onDone: cmd.onEntered,
          },
        ];
        setDoghouseAnim("goInside");
        if (doghouseTimer.current != null) window.clearTimeout(doghouseTimer.current);
        doghouseTimer.current = window.setTimeout(() => {
          setDoghouseAnim((cur) => (cur === "goInside" ? null : cur));
          cmd.onEntered?.();
        }, 2600);
      } else if (cmd.kind === "screenLick") {
        p.queue = [{ type: "screenLick", dur: 4500 }];
      }
      wakeRef.current();
    });
  }, [subscribeCommands]);

  const finishFeedToNap = useCallback((skipped = false) => {
    if (feedTimerRef.current != null) {
      window.clearTimeout(feedTimerRef.current);
      feedTimerRef.current = null;
    }
    const cur = feedSessionRef.current;
    setFeedSession(null);
    if (!cur) return;

    const p = petRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minX = layoutRef.current === "sidebar" ? 248 : layoutRef.current === "rail" ? 76 : 12;
    const floorY = layoutRef.current === "phone" ? vh - 74 : vh - 14;
    const perches = discoverPerches(minX, vw, floorY);
    const safeLeft = minX + 56;
    const safeRight = Math.max(safeLeft, vw - 56);
    const centerX = Math.max(safeLeft, Math.min(safeRight, (minX + vw) / 2));

    p.current = null;
    p.scale = 1;
    p.opacity = 1;
    p.hidden = false;
    p.phase = "quiet";
    p.quietCyclesLeft = 5;

    if (skipped) {
      p.x = Math.max(safeLeft, Math.min(safeRight, p.x));
      p.y = floorY;
      p.queue = [{ type: "wait", pose: "sit", dur: 900, fx: "hearts" }];
      wakeRef.current();
      return;
    }

    p.x = centerX;
    p.y = floorY;
    const perch = perches[0];
    const restX = Math.max(safeLeft, Math.min(safeRight, perch ? perch.right - 26 : vw * 0.72));
    const restY = perch ? perch.topY : floorY;
    const napPose: SpotPose = stateRef.current?.activeBuff === "matcha" ? "zenNap" : "nap";
    const steps: PetStep[] = [
      ...hopSteps(restX, restY, 44, 520, "hearts"),
      { type: "wait", pose: "sit", dur: 480, fx: "hearts" },
      { type: "wait", pose: napPose, dur: 5400, fx: "zzz" },
    ];
    if (cur.messX != null) {
      const dropX = Math.max(safeLeft, Math.min(safeRight, cur.messX));
      const isCoolant = cur.messKind === "coolant" || cur.messKind === "chayen_coolant";
      steps.push(
        ...hopSteps(dropX, floorY, 42, 480),
        { type: "wait", pose: isCoolant ? "legLift" : "sheepishDrop", dur: 1500, fx: "blush" },
        { type: "walk", tx: Math.max(safeLeft, Math.min(safeRight, dropX + 64)), ty: floorY, speed: 120, pose: "trot" },
      );
    }
    steps.push({ type: "wait", pose: "sitTilt", dur: 650, fx: "hearts" });
    p.queue = steps;
    wakeRef.current();
  }, []);

  const handleCallSpotForTreat = useCallback(() => {
    const cur = feedSessionRef.current;
    if (!cur || cur.phase !== "calling") return;
    if (feedTimerRef.current != null) {
      window.clearTimeout(feedTimerRef.current);
      feedTimerRef.current = null;
    }
    setFeedSession({ ...cur, phase: "excited" });

    const p = petRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minX = layoutRef.current === "sidebar" ? 248 : layoutRef.current === "rail" ? 76 : 12;
    const floorY = layoutRef.current === "phone" ? vh - 74 : vh - 14;
    const safeLeft = minX + 56;
    const safeRight = Math.max(safeLeft, vw - 56);
    const centerX = Math.max(safeLeft, Math.min(safeRight, (minX + vw) / 2));

    p.current = null;
    p.hidden = false;
    p.scale = 1;
    p.opacity = 1;
    p.queue = [
      { type: "wait", pose: "bow", dur: 240, fx: "alert" },
      { type: "wait", pose: "tailSpin", dur: 460, fx: "sparks" },
      ...hopSteps(Math.max(safeLeft, centerX - 68), floorY - 8, 44, 260, "sparks"),
      { type: "walk", tx: centerX, ty: floorY, speed: 200, pose: "dash", fx: "sparks", fromScale: 1, toScale: 2.35 },
    ];
    wakeRef.current();

    feedTimerRef.current = window.setTimeout(() => {
      feedTimerRef.current = null;
      setFeedSession((prev) => (prev ? { ...prev, phase: "closeup" } : null));
      wakeRef.current();
    }, 1350);
  }, []);

  useEffect(() => {
    return () => {
      if (feedTimerRef.current != null) window.clearTimeout(feedTimerRef.current);
    };
  }, []);

  const shouldRunOverlay = Boolean(
    state?.available && ((state?.enabled && !isSuppressed) || doghouseAnim === "goInside" || feedSession !== null),
  );

  // Main smooth rAF animation loop with Quiet Mode sleep (sleeps rAF during static poses & hidden tabs for ~0% idle CPU)
  useEffect(() => {
    if (!shouldRunOverlay) return;
    petRef.current.lastKey = "";
    let rafId = 0;
    let sleepTimer = 0;
    let cachedModalOpen = false;
    let lastModalCheck = 0;
    let lastTransformKey = "";
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

    const clearScheduled = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (sleepTimer) {
        window.clearTimeout(sleepTimer);
        sleepTimer = 0;
      }
    };

    const scheduleNext = (delayMs: number) => {
      clearScheduled();
      if (delayMs <= 0) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        sleepTimer = window.setTimeout(() => {
          sleepTimer = 0;
          rafId = window.requestAnimationFrame(tick);
        }, delayMs);
      }
    };

    const wake = () => {
      lastModalCheck = 0;
      scheduleNext(0);
    };
    wakeRef.current = wake;
    document.addEventListener("visibilitychange", wake);

    const getBounds = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const minX = layoutRef.current === "sidebar" ? 248 : layoutRef.current === "rail" ? 76 : 12;
      const floorY = layoutRef.current === "phone" ? vh - 74 : vh - 14;
      return { vw, vh, minX, floorY };
    };

    // Place Spot smoothly just off-screen on first mount
    const initB = getBounds();
    if (petRef.current.x === -55) {
      petRef.current.x = initB.minX - 68;
      petRef.current.y = initB.floorY;
    }

    const renderDogDom = () => {
      const p = petRef.current;
      const node = nodeRef.current;
      const svg = svgRef.current;
      if (!node || !svg) return;
      if (p.hidden) {
        if (lastTransformKey !== "hidden") {
          lastTransformKey = "hidden";
          node.style.opacity = "0";
          node.style.pointerEvents = "none";
        }
        return;
      }
      const txKey = `${p.x.toFixed(1)}|${p.y.toFixed(1)}|${p.scale.toFixed(3)}|${p.opacity.toFixed(3)}`;
      if (txKey !== lastTransformKey) {
        lastTransformKey = txKey;
        node.style.opacity = p.opacity.toFixed(3);
        node.style.pointerEvents = p.opacity < 0.25 ? "none" : "auto";
        node.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -100%) scale(${p.scale.toFixed(3)})`;
      }

      const coat: SpotCoat = stateRef.current?.activeCoat ?? "silver";
      const petName = resolvePetName(stateRef.current?.petName, langRef.current);
      const hat = stateRef.current?.wornHat ?? null;
      const costume = stateRef.current?.wornCostume ?? null;
      const key = `${p.pose}|${p.fx}|${coat}|${p.dir}|${petName}|${hat}|${costume}`;
      if (key !== p.lastKey) {
        p.lastKey = key;
        svg.innerHTML = `<g class="sp-pose-${p.pose}" transform="scale(${p.dir}, 1)">${buildSpotMarkup(p.pose, coat, p.fx, { petName, hat, costume, dir: p.dir })}</g>`;
      }
    };
    renderNowRef.current = renderDogDom;

    const onResize = () => {
      const p = petRef.current;
      if (p.hidden) return;
      const { vw, minX, floorY } = getBounds();
      const safeL = minX + 64;
      const safeR = Math.max(safeL, vw - 64);
      const safeTop = 104;
      const nextX = Math.max(safeL, Math.min(safeR, p.x));
      const nextY = Math.max(safeTop, Math.min(floorY, p.y));
      let changed = false;
      if (nextX !== p.x || nextY !== p.y) {
        p.x = nextX;
        p.y = nextY;
        changed = true;
      }
      if (p.current && (p.current.type === "walk" || p.current.type === "hop")) {
        const isIntentionalExit = p.current.tx > vw + 20 || p.current.tx < minX - 20;
        if (!isIntentionalExit) {
          const clampedTx = Math.max(safeL, Math.min(safeR, p.current.tx));
          const clampedTy = Math.max(safeTop, Math.min(floorY, p.current.ty));
          if (clampedTx !== p.current.tx || clampedTy !== p.current.ty) {
            p.current.tx = clampedTx;
            p.current.ty = clampedTy;
            changed = true;
          }
        }
      }
      if (changed) {
        renderDogDom();
        wake();
      }
    };
    window.addEventListener("resize", onResize, { passive: true });

    const tick = (now: number) => {
      rafId = 0;

      // Pause cleanly with 0% CPU when browser tab is backgrounded, or on Trail/Settings
      const s = stateRef.current;
      const curTab = tabRef.current;
      const isEnteringHouse = doghouseAnimRef.current === "goInside";
      const hideButterfly = () => {
        if (butterflyRef.current && butterflyRef.current.style.opacity !== "0") {
          butterflyRef.current.style.opacity = "0";
        }
      };

      const hideNode = () => {
        hideButterfly();
        if (nodeRef.current && lastTransformKey !== "hidden") {
          lastTransformKey = "hidden";
          nodeRef.current.style.opacity = "0";
          nodeRef.current.style.pointerEvents = "none";
        }
      };

      const activeFeed = feedSessionRef.current;
      if (
        !s?.available ||
        (!isEnteringHouse && !activeFeed && (!s?.enabled || suppressedRef.current)) ||
        document.visibilityState === "hidden" ||
        curTab === "trail" ||
        (curTab === "settings" && !doghouseAnimRef.current && !activeFeed)
      ) {
        hideNode();
        return;
      }

      if (activeFeed?.phase === "closeup") {
        hideNode();
        scheduleNext(350);
        return;
      }

      if (now - lastModalCheck >= 240) {
        cachedModalOpen = Boolean(document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"], [data-quiz-active="true"]'));
        lastModalCheck = now;
      }
      if (cachedModalOpen) {
        hideNode();
        scheduleNext(400);
        return;
      }

      // While user is hovering to pet (desktop), holding to pet, or dragging Spot, pause AI steps and render live interaction
      if (hoverPetRef.current || (dragRef.current.active && (dragRef.current.mode === "petting" || dragRef.current.mode === "dragging"))) {
        hideButterfly();
        renderDogDom();
        return;
      }

      const p = petRef.current;
      const { vw, vh, minX, floorY } = getBounds();

      // Reduced motion: calm seated Spot in bottom-right corner
      if (reducedMotion) {
        p.hidden = false;
        p.x = vw - 56;
        p.y = floorY;
        p.dir = -1;
        p.pose = s.sleepyStandby ? "lowBatt" : "sit";
        p.fx = null;
        renderDogDom();
        return;
      }

      if (!p.current) {
        if (p.queue.length === 0) {
          if (activeFeed?.phase === "calling") {
            p.queue = [{ type: "wait", pose: "sitTilt", dur: 1200, fx: "hearts" }];
          } else if (activeFeed?.phase === "excited") {
            p.queue = [{ type: "wait", pose: "dash", dur: 450, fx: "sparks" }];
          } else if (!s?.enabled && !doghouseAnimRef.current) {
            hideNode();
            return;
          } else {
            let debutButterfly = false;
            try {
              if (localStorage.getItem(BUTTERFLY_DEBUT_KEY) !== "1" && !doghouseAnimRef.current && curTab !== "settings") {
                debutButterfly = true;
              }
            } catch {
              /* ignore storage errors */
            }
            if (debutButterfly) {
              const safeL = minX + 76;
              const safeR = Math.max(safeL, vw - 76);
              p.x = Math.max(safeL, Math.min(safeR, minX + (vw - minX) * 0.56));
              p.y = floorY;
              p.dir = -1;
              const planned = planButterflyEpisode();
              p.recentIds.push(planned.id);
              if (p.recentIds.length > 4) p.recentIds.shift();
              p.queue = planned.steps;
              p.phase = "quiet";
              p.quietCyclesLeft = 6 + Math.floor(Math.random() * 5);
            } else {
              const perches = discoverPerches(minX, vw, floorY);
              const planned = planProceduralEpisode({
                tab: curTab,
                hour: new Date().getHours(),
                energy: s.energy,
                mood: s.mood,
                points: s.points,
                activeCoat: s.activeCoat,
                activeBuff: s.activeBuff,
                hasUnfoundBallHere: Boolean(!s.weeklyBall.found && s.weeklyBall.courseCode && (curTab === "notes" || curTab === "library")),
                viewportW: vw,
                viewportH: vh,
                minX,
                floorY,
                perches,
                currentX: p.x,
                currentY: p.y,
                recentIds: p.recentIds,
                canScreenLick: now - p.lastScreenLickAt > 240_000,
                phase: p.phase,
              });
              p.recentIds.push(planned.id);
              if (p.recentIds.length > 4) p.recentIds.shift();
              p.queue = planned.steps;
              if (p.phase === "entrance") {
                p.phase = "quiet";
                // Stay calmly parked in quiet study-buddy mode for 6–10 cycles (~2–3 min) so he never distracts while studying
                p.quietCyclesLeft = 6 + Math.floor(Math.random() * 5);
              } else {
                p.quietCyclesLeft -= 1;
                if (p.quietCyclesLeft <= 0) {
                  p.phase = "entrance";
                }
              }
            }
          }
        }
        const next = p.queue.shift()!;
        p.stepStart = now;
        let computedDur = 1000;
        if (next.type === "walk") {
          const dist = Math.hypot(next.tx - p.x, next.ty - p.y);
          computedDur = Math.max(140, (dist / Math.max(30, next.speed)) * 1000);
          if (Math.abs(next.tx - p.x) > 2) p.dir = next.tx >= p.x ? 1 : -1;
          p.pose = next.pose;
          p.fx = next.fx ?? null;
          p.scale = next.fromScale ?? 1;
          p.opacity = 1;
          p.hidden = false;
        } else if (next.type === "hop") {
          computedDur = next.dur;
          if (Math.abs(next.tx - p.x) > 2) p.dir = next.tx >= p.x ? 1 : -1;
          p.pose = "hop";
          p.fx = next.fx ?? null;
          p.scale = 1;
          p.opacity = 1;
          p.hidden = false;
        } else if (next.type === "doorway") {
          computedDur = next.dur;
          if (Math.abs(next.tx - p.x) > 2) p.dir = next.tx >= p.x ? 1 : -1;
          p.pose = next.pose;
          p.fx = next.fx ?? null;
          p.scale = next.mode === "out" ? 0.62 : 1;
          p.opacity = next.mode === "out" ? 0.25 : 1;
          p.hidden = false;
        } else if (next.type === "wait") {
          computedDur = next.dur;
          p.pose = next.pose;
          p.fx = next.fx ?? null;
          p.scale = 1;
          p.opacity = 1;
          p.hidden = false;
        } else if (next.type === "chase") {
          computedDur = next.dur;
          p.pose = "bow";
          p.fx = "alert";
          p.hidden = false;
          chaseRef.current = {
            baseY: p.y,
            hopOffset: 0,
            hopVy: 0,
            nextHopAt: now + 350,
            caughtUntil: 0,
            caughtCooldownUntil: 0,
            lastFrameAt: now,
          };
        } else if (next.type === "butterfly") {
          computedDur = next.dur;
          const safeL = minX + 76;
          const safeR = Math.max(safeL, vw - 76);
          if (p.x < safeL || p.x > safeR) {
            p.x = Math.max(safeL, Math.min(safeR, minX + (vw - minX) * 0.56));
          }
          p.y = Math.min(floorY, Math.max(120, p.y));
          p.pose = "nap";
          p.fx = "zzz";
          p.scale = 1;
          p.opacity = 1;
          p.hidden = false;
          butterflyStateRef.current = { baseY: p.y, homeX: p.x, lastMode: "" };
        } else if (next.type === "screenLick") {
          computedDur = next.dur;
          p.lastScreenLickAt = now;
          p.hidden = true;
          setScreenLickCoat(s.activeCoat);
          window.setTimeout(() => setScreenLickCoat(null), next.dur);
        } else if (next.type === "offscreen") {
          computedDur = next.dur;
          p.hidden = true;
        }
        p.current = { ...next, sx: p.x, sy: p.y, computedDur };
      }

      const step = p.current;
      const t = Math.min(1, (now - p.stepStart) / Math.max(1, step.computedDur));
      if (step.type !== "butterfly") {
        hideButterfly();
      }
      if (step.type === "butterfly") {
        const bf = butterflyStateRef.current;
        const elapsed = now - p.stepStart;
        const safeL = minX + 64;
        const safeR = Math.max(safeL + 40, vw - 64);
        const span = Math.max(60, safeR - safeL);
        const midX = (safeL + safeR) / 2;
        const leftTarget = safeL + span * 0.16;
        const rightTarget = safeR - span * 0.16;
        const nodeW = nodeRef.current?.offsetWidth || (vw >= 640 ? 192 : 160);
        const nodeH = nodeRef.current?.offsetHeight || (vw >= 640 ? 138 : 116);
        const noseAt = (px: number, py: number, dir: 1 | -1) => ({
          x: px - nodeW / 2 + ((24.8 * dir + 34) / 72) * nodeW,
          y: py - nodeH + ((-10.2 + 46) / 52) * nodeH,
        });

        let bx = p.x;
        let by = bf.baseY - 70;
        let bRot = 0;
        let bOpacity = 1;
        let bMode: "fly" | "rest" = "fly";

        if (elapsed < 2800) {
          // Beat 1: Peanut sleeps while butterfly flutters gracefully down onto his nose
          p.pose = "nap";
          p.fx = "zzz";
          p.y = bf.baseY;
          const nose = noseAt(p.x, bf.baseY, p.dir);
          const u = Math.min(1, elapsed / 2550);
          const ease = 1 - Math.pow(1 - u, 3);
          const startX = nose.x + p.dir * 115;
          const startY = nose.y - 110;
          const wobbleX = Math.sin(u * Math.PI * 3.5) * (1 - u) * 34;
          const wobbleY = Math.cos(u * Math.PI * 3) * (1 - u) * 20;
          bx = startX + (nose.x - startX) * ease + wobbleX;
          by = startY + (nose.y - startY) * ease + wobbleY;
          bRot = Math.sin(elapsed / 120) * (1 - u) * 18;
          bOpacity = Math.min(1, elapsed / 380);
          bMode = u >= 0.96 ? "rest" : "fly";
        } else if (elapsed < 4700) {
          // Beat 2: Peanut opens his eyes cross-eyed staring at the butterfly perched on his nose!
          try {
            if (localStorage.getItem(BUTTERFLY_DEBUT_KEY) !== "1") {
              localStorage.setItem(BUTTERFLY_DEBUT_KEY, "1");
            }
          } catch {
            /* ignore storage errors */
          }
          p.pose = "napCrossEyed";
          p.fx = null;
          p.y = bf.baseY;
          const nose = noseAt(p.x, bf.baseY, p.dir);
          bx = nose.x;
          by = nose.y;
          bRot = Math.sin(elapsed / 420) * 4;
          bMode = "rest";
        } else if (elapsed < 5250) {
          // Takeoff! Butterfly darts up off his nose & Peanut springs to alert!
          const u = (elapsed - 4700) / 550;
          const nose = noseAt(p.x, bf.baseY, p.dir);
          p.pose = "bow";
          p.fx = "alert";
          p.y = bf.baseY;
          bx = nose.x + p.dir * (38 * u) + Math.sin(u * Math.PI * 2) * 14;
          by = nose.y - 72 * (1 - Math.pow(1 - u, 2));
          bRot = p.dir * -18;
          bMode = "fly";
        } else if (elapsed < 7450) {
          // Beat 3a: Butterfly darts to far side; Peanut dashes after it and jumps trying to catch it!
          const u = (elapsed - 5250) / 2200;
          const chaseTo = bf.homeX >= midX ? leftTarget : rightTarget;
          const dogU = Math.min(1, u / 0.85);
          const prevX = p.x;
          p.x = bf.homeX + (chaseTo - bf.homeX) * (1 - Math.pow(1 - dogU, 2));
          if (Math.abs(p.x - prevX) > 0.3) p.dir = p.x >= prevX ? 1 : -1;
          const jumpU = u > 0.42 && u < 0.88 ? (u - 0.42) / 0.46 : 0;
          const jumpArc = jumpU > 0 ? Math.sin(Math.PI * jumpU) * 56 : 0;
          p.y = bf.baseY - jumpArc;
          p.pose = jumpArc > 8 ? "hop" : "dash";
          p.fx = null;
          bx = Math.max(safeL, Math.min(safeR, p.x + p.dir * 38 + Math.sin(u * Math.PI * 4) * 20));
          by = bf.baseY - 94 - Math.sin(u * Math.PI * 3) * 24;
          bRot = Math.cos(elapsed / 95) * 16;
          bMode = "fly";
        } else if (elapsed < 9150) {
          // Beat 3b: Butterfly loops in tight circles overhead; Peanut spins in circles trying to catch it!
          const u = (elapsed - 7450) / 1700;
          p.y = bf.baseY;
          p.pose = "tailSpin";
          p.fx = null;
          const angle = u * Math.PI * 4;
          bx = Math.max(safeL, Math.min(safeR, p.x + Math.cos(angle) * 44));
          by = bf.baseY - 88 + Math.sin(angle) * 20;
          bRot = Math.cos(angle) * 20;
          bMode = "fly";
        } else if (elapsed < 11450) {
          // Beat 3c: Butterfly swoops back the other way; Peanut dashes & leaps again!
          const u = (elapsed - 9150) / 2300;
          const startX = bf.homeX >= midX ? leftTarget : rightTarget;
          const targetX = bf.homeX >= midX ? rightTarget : leftTarget;
          const prevX = p.x;
          p.x = startX + (targetX - startX) * (1 - Math.pow(1 - Math.min(1, u / 0.88), 2));
          if (Math.abs(p.x - prevX) > 0.3) p.dir = p.x >= prevX ? 1 : -1;
          const jumpU = u > 0.36 && u < 0.84 ? (u - 0.36) / 0.48 : 0;
          const jumpArc = jumpU > 0 ? Math.sin(Math.PI * jumpU) * 62 : 0;
          p.y = bf.baseY - jumpArc;
          p.pose = jumpArc > 8 ? "hop" : "dash";
          p.fx = null;
          bx = Math.max(safeL, Math.min(safeR, p.x + p.dir * 34 + Math.cos(u * Math.PI * 4) * 22));
          by = bf.baseY - 102 - Math.sin(u * Math.PI * 2.5) * 22;
          bRot = Math.sin(elapsed / 90) * 18;
          bMode = "fly";
        } else if (elapsed < 13200) {
          // Beat 3d: One last dizzy circle spin -> gives up & sits down tired
          const u = (elapsed - 11450) / 1750;
          p.y = bf.baseY;
          p.pose = u < 0.56 ? "tailSpin" : "sitTilt";
          p.fx = null;
          const angle = u * Math.PI * 3;
          bx = Math.max(safeL, Math.min(safeR, p.x + Math.cos(angle) * 48));
          by = bf.baseY - 106 - u * 14 + Math.sin(angle) * 14;
          bRot = Math.sin(elapsed / 110) * 14;
          bMode = "fly";
        } else if (elapsed < 15400) {
          // Beat 4a: Peanut curls back up to sleep; butterfly drifts softly down back onto his nose
          const u = (elapsed - 13200) / 2200;
          p.y = bf.baseY;
          p.pose = "nap";
          p.fx = "zzz";
          const nose = noseAt(p.x, bf.baseY, p.dir);
          const ease = 1 - Math.pow(1 - u, 3);
          const startX = nose.x + p.dir * 52;
          const startY = nose.y - 104;
          bx = startX + (nose.x - startX) * ease + Math.sin(u * Math.PI * 3) * (1 - u) * 22;
          by = startY + (nose.y - startY) * ease + Math.cos(u * Math.PI * 2.5) * (1 - u) * 12;
          bRot = Math.sin(elapsed / 120) * (1 - u) * 14;
          bMode = u >= 0.94 ? "rest" : "fly";
        } else {
          // Beat 4b: Butterfly rests calmly on Peanut's nose — this time Peanut stays peacefully asleep!
          const u = Math.min(1, (elapsed - 15400) / 2200);
          p.y = bf.baseY;
          p.pose = "nap";
          p.fx = "zzz";
          const nose = noseAt(p.x, bf.baseY, p.dir);
          bx = nose.x;
          by = nose.y;
          bRot = Math.sin(elapsed / 480) * 3;
          bOpacity = u > 0.84 ? Math.max(0, 1 - (u - 0.84) / 0.16) : 1;
          bMode = "rest";
        }

        if (butterflyRef.current && butterflySvgRef.current) {
          butterflyRef.current.style.opacity = bOpacity.toFixed(3);
          butterflyRef.current.style.transform = `translate3d(${bx.toFixed(1)}px, ${by.toFixed(1)}px, 0) translate(-50%, -68%) rotate(${bRot.toFixed(1)}deg)`;
          if (bf.lastMode !== bMode) {
            bf.lastMode = bMode;
            butterflySvgRef.current.innerHTML = `<g class="sp-bf-${bMode}">${buildButterflyMarkup()}</g>`;
          }
        }
      } else if (step.type === "walk") {
        p.x = step.sx + (step.tx - step.sx) * t;
        p.y = step.sy + (step.ty - step.sy) * t;
        if (step.fromScale != null || step.toScale != null) {
          const fromS = step.fromScale ?? 1;
          const toS = step.toScale ?? 1;
          p.scale = fromS + (toS - fromS) * t;
        }
      } else if (step.type === "hop") {
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        p.x = step.sx + (step.tx - step.sx) * ease;
        p.y = step.sy + (step.ty - step.sy) * ease - Math.sin(Math.PI * t) * step.arc;
      } else if (step.type === "doorway") {
        const ease = step.mode === "out" ? 1 - Math.pow(1 - t, 2) : t * t;
        p.x = step.sx + (step.tx - step.sx) * ease;
        p.y = step.sy + (step.ty - step.sy) * ease - Math.sin(Math.PI * t) * (step.mode === "out" ? 16 : 10);
        if (step.mode === "out") {
          p.scale = 0.62 + 0.38 * ease;
          p.opacity = 0.25 + 0.75 * Math.min(1, t * 2.2);
        } else {
          p.scale = 1 - 0.38 * ease;
          p.opacity = 1 - 0.85 * Math.max(0, (t - 0.35) / 0.65);
        }
      } else if (step.type === "chase") {
        const ch = chaseRef.current;
        const dt = Math.min(0.05, Math.max(0.004, (now - ch.lastFrameAt) / 1000));
        ch.lastFrameAt = now;
        const ptr = pointerRef.current;
        const hasFreshPtr = ptr.lastAt > 0 && now - ptr.lastAt < 8000;
        const safeL = minX + 46;
        const safeR = vw - 46;
        const tx = hasFreshPtr ? Math.max(safeL, Math.min(safeR, ptr.x)) : (safeL + safeR) / 2;
        const ty = hasFreshPtr ? Math.max(118, Math.min(floorY, ptr.y + 38)) : floorY;
        const dx = tx - p.x;
        const dy = ty - ch.baseY;
        const dist = Math.hypot(dx, dy);

        if (Math.abs(dx) > 4) p.dir = dx >= 0 ? 1 : -1;

        // Celebrate briefly when Spot boops the cursor/finger!
        if (hasFreshPtr && dist < 40 && now >= ch.caughtCooldownUntil) {
          ch.caughtUntil = now + 520;
          ch.caughtCooldownUntil = now + 1350;
          ch.hopVy = -260;
        }

        if (now < ch.caughtUntil) {
          p.pose = ch.hopOffset < -4 ? "hop" : "lick";
          p.fx = "hearts";
        } else if (!hasFreshPtr) {
          // Excitedly waiting for you to wiggle your mouse or finger
          p.pose = "bow";
          p.fx = "alert";
        } else {
          // Steer horizontally toward pointer
          const speed = Math.abs(dx) > 130 ? 320 : Math.abs(dx) > 40 ? 210 : 95;
          if (Math.abs(dx) > 8) {
            p.x += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
          }

          // Launch playful small hops when chasing close or when pointer is above Spot!
          if (ch.hopOffset >= 0 && now >= ch.nextHopAt && (ty < ch.baseY - 22 || dist < 145)) {
            const wantHigh = ty < ch.baseY - 28;
            ch.hopVy = wantHigh ? -(360 + Math.random() * 110) : -(240 + Math.random() * 90);
            ch.nextHopAt = now + (wantHigh ? 460 : 780) + Math.random() * 340;
          }

          // Glide baseline vertically toward cursor while hopping (or gently settle toward floor)
          const targetBaseY = Math.max(124, Math.min(floorY, ty));
          const ySpeed = ch.hopOffset < 0 ? 230 : 120;
          if (Math.abs(targetBaseY - ch.baseY) > 3) {
            ch.baseY += Math.sign(targetBaseY - ch.baseY) * Math.min(Math.abs(targetBaseY - ch.baseY), ySpeed * dt);
          }

          if (ch.hopOffset < -4) {
            p.pose = "hop";
            p.fx = "sparks";
          } else if (Math.abs(dx) > 120) {
            p.pose = "dash";
            p.fx = "sparks";
          } else if (Math.abs(dx) > 16) {
            p.pose = "trot";
            p.fx = null;
          } else {
            p.pose = "bow";
            p.fx = "hearts";
          }
        }

        // Integrate playful hop arc with crisp gravity
        if (ch.hopOffset < 0 || ch.hopVy < 0) {
          ch.hopOffset += ch.hopVy * dt;
          ch.hopVy += 1550 * dt;
          if (ch.hopOffset >= 0) {
            ch.hopOffset = 0;
            ch.hopVy = 0;
          }
        }

        p.x = Math.max(safeL, Math.min(safeR, p.x));
        p.y = Math.max(92, Math.min(floorY, ch.baseY + ch.hopOffset));
      }

      if (t >= 1) {
        if (step.type === "offscreen") {
          // Prepare clean off-screen entry coordinates at floor height so he walks back in smoothly
          p.x = Math.random() < 0.5 ? minX - 68 : vw + 68;
          p.y = floorY;
          p.hidden = false;
        } else if (step.type === "doorway") {
          p.scale = 1;
          p.opacity = 1;
          if (step.mode === "in") {
            p.hidden = true;
            if (doghouseTimer.current != null) {
              window.clearTimeout(doghouseTimer.current);
              doghouseTimer.current = null;
            }
            setDoghouseAnim(null);
            step.onDone?.();
          }
        } else if (step.type === "screenLick") {
          p.hidden = false;
        } else if (step.type === "butterfly") {
          hideButterfly();
        }
        p.current = null;
      }

      renderDogDom();

      // Sleep rAF during stationary poses (Quiet Mode nap/sit/scratch, offscreen, screenLick)
      // so GPU CSS keyframes run with ~0% JS CPU; stay at 60fps during active movement!
      const active = p.current;
      if (!active) {
        scheduleNext(0);
      } else if (active.type === "wait" || active.type === "offscreen" || active.type === "screenLick") {
        const remaining = Math.max(16, active.computedDur - (now - p.stepStart));
        scheduleNext(Math.min(remaining, 450));
      } else {
        scheduleNext(0);
      }
    };

    scheduleNext(0);
    return () => {
      clearScheduled();
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("resize", onResize);
      wakeRef.current = () => {};
      renderNowRef.current = () => {};
    };
  }, [shouldRunOverlay, doghouseAnim]);

  const handlePetPointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    if (dragRef.current.active || doghouseAnimRef.current) return;
    hoverPetRef.current = true;
    const p = petRef.current;
    p.pose = "petted";
    p.fx = "hearts";
    p.scale = 1;
    p.opacity = 1;
    p.hidden = false;
    renderNowRef.current();
  };

  const handlePetPointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !hoverPetRef.current) return;
    hoverPetRef.current = false;
    if (dragRef.current.active && dragRef.current.mode === "dragging") return;
    const p = petRef.current;
    p.current = null;
    p.phase = "quiet";
    p.quietCyclesLeft = 6;
    p.queue = [{ type: "wait", pose: "sitTilt", dur: 950, fx: "hearts" }];
    wakeRef.current();
  };

  const handlePetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore capture failure */
    }
    const d = dragRef.current;
    if (d.petTimer != null) window.clearTimeout(d.petTimer);
    d.active = true;
    d.pointerId = e.pointerId;
    d.mode = "pending";
    d.startX = e.clientX;
    d.startY = e.clientY;
    d.lastX = e.clientX;
    d.petTimer = window.setTimeout(() => {
      if (!dragRef.current.active || dragRef.current.mode !== "pending") return;
      dragRef.current.mode = "petting";
      const p = petRef.current;
      p.pose = "petted";
      p.fx = "hearts";
      p.scale = 1;
      p.opacity = 1;
      p.hidden = false;
      renderNowRef.current();
    }, 230);
  };

  const handlePetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
    // Petting deadzone (~half Spot's body width): rubbing inside lets you pet him; moving outside picks him up!
    const pickupDeadzone = window.innerWidth < 640 ? 48 : 56;
    if (d.mode === "pending" && dist >= 10 && dist < pickupDeadzone) {
      if (d.petTimer != null) {
        window.clearTimeout(d.petTimer);
        d.petTimer = null;
      }
      d.mode = "petting";
      const p = petRef.current;
      p.pose = "petted";
      p.fx = "hearts";
      p.scale = 1;
      p.opacity = 1;
      p.hidden = false;
      renderNowRef.current();
    } else if (d.mode !== "dragging" && dist >= pickupDeadzone) {
      if (d.petTimer != null) {
        window.clearTimeout(d.petTimer);
        d.petTimer = null;
      }
      hoverPetRef.current = false;
      d.mode = "dragging";
      const p = petRef.current;
      p.pose = "carried";
      p.fx = null;
      p.scale = 1.05;
      p.opacity = 1;
      p.hidden = false;
      p.current = null;
      p.queue = [];
    }
    if (d.mode === "dragging") {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const minX = layoutRef.current === "sidebar" ? 248 : layoutRef.current === "rail" ? 76 : 12;
      const floorY = layoutRef.current === "phone" ? vh - 74 : vh - 14;
      const safeL = minX + 60;
      const safeR = Math.max(safeL, vw - 60);
      const p = petRef.current;
      p.x = Math.max(safeL, Math.min(safeR, e.clientX));
      p.y = Math.max(108, Math.min(floorY, e.clientY + 56));
      if (Math.abs(e.clientX - d.lastX) > 3) {
        p.dir = e.clientX >= d.lastX ? 1 : -1;
        d.lastX = e.clientX;
      }
      renderNowRef.current();
    }
  };

  const handlePetPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    if (d.petTimer != null) {
      window.clearTimeout(d.petTimer);
      d.petTimer = null;
    }
    const mode = d.mode;
    d.active = false;
    d.mode = "pending";
    d.pointerId = -1;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const p = petRef.current;
    if (mode === "pending") {
      hoverPetRef.current = false;
      setPouchOpen(true);
    } else if (mode === "petting") {
      p.current = null;
      p.phase = "quiet";
      p.quietCyclesLeft = 6;
      p.queue = [
        { type: "wait", pose: "petted", dur: 750, fx: "hearts" },
        { type: "wait", pose: "sitTilt", dur: 1300, fx: "hearts" },
      ];
      wakeRef.current();
    } else if (mode === "dragging") {
      p.scale = 1;
      p.opacity = 1;
      p.current = null;
      p.phase = "quiet";
      p.quietCyclesLeft = 8;
      p.queue = [
        { type: "wait", pose: "land", dur: 180 },
        { type: "wait", pose: "headShake", dur: 520 },
        { type: "wait", pose: "sit", dur: 7000 },
      ];
      wakeRef.current();
    }
  };

  if (!shouldRunOverlay || tab === "trail" || (tab === "settings" && !doghouseAnim)) return null;

  const petLabel = resolvePetName(state?.petName, lang);

  const floorOffset = layout === "phone" ? "calc(4.5rem + env(safe-area-inset-bottom))" : "0.75rem";
  const leftRailOffset = layout === "sidebar" ? 240 : layout === "rail" ? 72 : 0;

  return (
    <div
      aria-label={isTh ? `น้องหมาหุ่นยนต์ ${petLabel}` : `${petLabel} companion overlay`}
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
    >
      {/* Recyclable dropped nuts/bolts/golden-gears/coolant puddles along floor edge */}
      {state && state.messes.map((m) => (
        <button
          key={m.id}
          type="button"
          onClick={() => void cleanMess(m.id)}
          title={
            m.kind === "coolant" || m.kind === "chayen_coolant"
              ? isTh ? "เช็ดคราบน้ำหล่อเย็น (+5 แต้ม)" : "Wipe up coolant drip (+5 pts)"
              : isTh ? "เก็บน็อตรีไซเคิล (+5 แต้ม)" : "Recycle spare nut & bolt (+5 pts)"
          }
          className="pointer-events-auto fixed z-30 w-9 h-9 flex items-center justify-center rounded-full transition-transform hover:scale-125 active:scale-95"
          style={{
            bottom: floorOffset,
            left: `calc(${leftRailOffset}px + (100vw - ${leftRailOffset}px) * ${(m.xPct / 100).toFixed(2)})`,
          }}
        >
          <svg
            viewBox="0 0 28 28"
            className="w-7 h-7 drop-shadow-sm overflow-visible"
            dangerouslySetInnerHTML={{ __html: buildMessMarkup(m.kind) }}
          />
        </button>
      ))}

      {/* Flying glowing Holo-Ball during catch */}
      {ballPos && (
        <div
          className="fixed z-30 pointer-events-none transition-all duration-700 ease-out"
          style={{ left: ballPos.x, top: ballPos.y, transform: "translate(-50%, -50%)" }}
        >
          <svg viewBox="0 0 22 22" className="w-5 h-5 drop-shadow">
            <circle cx="11" cy="11" r="8" fill="#38bdf8" stroke="#fef08a" strokeWidth="2.2" />
            <circle cx="8" cy="8" r="2.4" fill="#fff" opacity=".88" />
          </svg>
        </div>
      )}

      {/* Animated fluttering butterfly for Peanut's nose-landing & chase vignette */}
      <div
        ref={butterflyRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-30 w-8 h-8"
        style={{ opacity: 0, willChange: "transform" }}
      >
        <svg ref={butterflySvgRef} viewBox="0 0 28 28" className="w-full h-full overflow-visible drop-shadow-sm" />
      </div>

      {/* Persistent free-roaming Desktop-Pet Spot (50% larger, matched 1:1 to TourPup scale; tap=pouch, hold=pet, drag=pick up!) */}
      <div
        ref={nodeRef}
        role="button"
        tabIndex={-1}
        aria-label={isTh ? `แตะน้อง ${petLabel} เพื่อเปิดกระเป๋าขนม หรือกดค้างเพื่อลูบ/อุ้มย้าย` : `Tap ${petLabel} for Treat Pouch, hold to pet, or drag to move`}
        onPointerEnter={handlePetPointerEnter}
        onPointerLeave={handlePetPointerLeave}
        onPointerDown={handlePetPointerDown}
        onPointerMove={handlePetPointerMove}
        onPointerUp={handlePetPointerEnd}
        onPointerCancel={handlePetPointerEnd}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") setPouchOpen(true);
        }}
        className="pointer-events-auto fixed left-0 top-0 cursor-grab active:cursor-grabbing select-none w-[160px] h-[116px] sm:w-[192px] sm:h-[138px]"
        style={{
          opacity: 0,
          touchAction: "none",
          willChange: "transform",
        }}
      >
        <svg ref={svgRef} viewBox="-34 -46 72 52" className="w-full h-full overflow-visible" />
      </div>

      {/* Interactive Close-Up Treat Feeding Stage */}
      {feedSession && state && (
        <Suspense fallback={null}>
          <SpotFeedStage
            phase={feedSession.phase}
            treatId={feedSession.treatId}
            coat={state.activeCoat}
            hat={state.wornHat}
            costume={state.wornCostume}
            petName={petLabel}
            isTh={isTh}
            onCall={handleCallSpotForTreat}
            onCloseUpDone={() => finishFeedToNap(false)}
            onSkip={() => finishFeedToNap(true)}
          />
        </Suspense>
      )}

      {/* Surprise Close-Up Screen Lick (~70% of viewport, right up in your face leaving glistening saliva!) */}
      {screenLickCoat && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 flex items-end justify-center overflow-hidden"
        >
          <svg
            viewBox="0 0 292 260"
            className="w-[min(92vw,76vh)] max-w-[780px] h-auto overflow-visible"
            dangerouslySetInnerHTML={{ __html: buildScreenLickSvg(screenLickCoat) }}
          />
        </div>
      )}
    </div>
  );
}
