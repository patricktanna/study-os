/**
 * Free-roaming z-30 desktop-pet overlay for Spot (Robodog).
 *
 * Lives persistently above all screens (pointer-events-none everywhere except Spot's own
 * hitbox and recyclable nut/bolt/coolant drops) so Spot NEVER teleports, NEVER clips behind
 * cards, and NEVER interferes with student taps.
 */
import { useEffect, useRef, useState } from "react";
import type { Layout } from "../ui.tsx";
import { useT } from "../../i18n.tsx";
import { useSpot, type SpotCommand } from "./SpotContext.tsx";
import {
  buildMessMarkup,
  buildScreenLickSvg,
  buildSpotMarkup,
  injectSpotCss,
  type SpotCoat,
  type SpotFx,
  type SpotPose,
} from "./spotArtwork.ts";
import {
  buildTreatReactionSteps,
  hopSteps,
  planProceduralEpisode,
  type PerchRect,
  type PetStep,
} from "./spotBehaviors.ts";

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
  const { state, setPouchOpen, cleanMess, subscribeCommands, toast } = useSpot();
  const { lang } = useT();
  const isTh = lang === "th";

  const nodeRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [screenLickCoat, setScreenLickCoat] = useState<SpotCoat | null>(null);
  const [ballPos, setBallPos] = useState<{ x: number; y: number } | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const suppressedRef = useRef(suppressed);
  suppressedRef.current = suppressed;

  useEffect(() => {
    if (suppressed) {
      setScreenLickCoat(null);
      setBallPos(null);
      setPouchOpen(false);
    }
  }, [suppressed, setPouchOpen]);

  const petRef = useRef({
    x: -55,
    y: 160,
    dir: 1 as 1 | -1,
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
      p.phase = "quiet";
      p.quietCyclesLeft = 3;
      if (p.x < minX - 24) {
        p.x = minX - 64;
        p.y = floorY;
      } else if (p.x > vw + 24) {
        p.x = vw + 64;
        p.y = floorY;
      }

      if (cmd.kind === "treat") {
        p.queue = buildTreatReactionSteps(cmd.reaction, {
          minX,
          viewportW: vw,
          floorY,
          perch: perches[0],
          messX: cmd.messX,
          messKind: cmd.messKind,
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
          { type: "wait", pose: "tailSpin", dur: 1200, fx: "sparks" },
          { type: "wait", pose: "sit", dur: 1600, fx: "hearts" },
        ];
      } else if (cmd.kind === "pet") {
        p.queue = [
          { type: "wait", pose: "lick", dur: 1100, fx: "hearts" },
          { type: "wait", pose: "sitTilt", dur: 1400, fx: "hearts" },
        ];
      } else if (cmd.kind === "screenLick") {
        p.queue = [{ type: "screenLick", dur: 4500 }];
      }
    });
  }, [subscribeCommands]);

  // Main smooth rAF animation loop (never teleports, pauses on hidden tab / modal / active quiz / tour / reduced motion)
  useEffect(() => {
    if (!state?.enabled || suppressed) return;
    petRef.current.lastKey = "";
    let rafId = 0;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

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
        node.style.opacity = "0";
        node.style.pointerEvents = "none";
        return;
      }
      node.style.opacity = "1";
      node.style.pointerEvents = "auto";
      node.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -100%)`;

      const coat: SpotCoat = stateRef.current?.activeCoat ?? "silver";
      const key = `${p.pose}|${p.fx}|${coat}|${p.dir}`;
      if (key !== p.lastKey) {
        p.lastKey = key;
        svg.innerHTML = `<g class="sp-pose-${p.pose}" transform="scale(${p.dir}, 1)">${buildSpotMarkup(p.pose, coat, p.fx)}</g>`;
      }
    };

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);

      // Pause cleanly if browser tab is backgrounded, or a modal / active quiz is open, or on Trail/Settings
      const s = stateRef.current;
      const curTab = tabRef.current;
      const modalOpen = Boolean(document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"], [data-quiz-active="true"]'));
      if (
        !s?.enabled ||
        suppressedRef.current ||
        document.visibilityState === "hidden" ||
        modalOpen ||
        curTab === "trail" ||
        curTab === "settings"
      ) {
        if (nodeRef.current) {
          nodeRef.current.style.opacity = "0";
          nodeRef.current.style.pointerEvents = "none";
        }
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
        const next = p.queue.shift()!;
        p.stepStart = now;
        let computedDur = 1000;
        if (next.type === "walk") {
          const dist = Math.hypot(next.tx - p.x, next.ty - p.y);
          computedDur = Math.max(140, (dist / Math.max(30, next.speed)) * 1000);
          if (Math.abs(next.tx - p.x) > 2) p.dir = next.tx >= p.x ? 1 : -1;
          p.pose = next.pose;
          p.fx = next.fx ?? null;
          p.hidden = false;
        } else if (next.type === "hop") {
          computedDur = next.dur;
          if (Math.abs(next.tx - p.x) > 2) p.dir = next.tx >= p.x ? 1 : -1;
          p.pose = "hop";
          p.fx = next.fx ?? null;
          p.hidden = false;
        } else if (next.type === "wait") {
          computedDur = next.dur;
          p.pose = next.pose;
          p.fx = next.fx ?? null;
          p.hidden = false;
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
      if (step.type === "walk") {
        p.x = step.sx + (step.tx - step.sx) * t;
        p.y = step.sy + (step.ty - step.sy) * t;
      } else if (step.type === "hop") {
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        p.x = step.sx + (step.tx - step.sx) * ease;
        p.y = step.sy + (step.ty - step.sy) * ease - Math.sin(Math.PI * t) * step.arc;
      }

      if (t >= 1) {
        if (step.type === "offscreen") {
          // Prepare clean off-screen entry coordinates at floor height so he walks back in smoothly
          p.x = Math.random() < 0.5 ? minX - 68 : vw + 68;
          p.y = floorY;
          p.hidden = false;
        } else if (step.type === "screenLick") {
          p.hidden = false;
        }
        p.current = null;
      }

      renderDogDom();
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [state?.enabled, suppressed]);

  if (!state?.enabled || suppressed || tab === "trail" || tab === "settings") return null;

  const floorOffset = layout === "phone" ? "calc(4.5rem + env(safe-area-inset-bottom))" : "0.75rem";
  const leftRailOffset = layout === "sidebar" ? 240 : layout === "rail" ? 72 : 0;

  return (
    <div
      aria-label={isTh ? "น้องหมาหุ่นยนต์ Spot" : "Spot companion overlay"}
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
    >
      {/* Recyclable dropped nuts/bolts/golden-gears/coolant puddles along floor edge */}
      {state.messes.map((m) => (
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

      {/* Persistent free-roaming Desktop-Pet Spot (matched 1:1 to TourPup pixel scale: 1.77px/u desktop, 1.48px/u phone) */}
      <div
        ref={nodeRef}
        role="button"
        tabIndex={-1}
        aria-label={isTh ? "แตะน้อง Spot เพื่อเปิดกระเป๋าขนม" : "Tap Spot to open Treat Pouch"}
        onClick={() => setPouchOpen(true)}
        className="pointer-events-auto fixed left-0 top-0 cursor-pointer select-none w-[107px] h-[77px] sm:w-[128px] sm:h-[92px]"
        style={{
          opacity: 0,
          willChange: "transform",
        }}
      >
        <svg ref={svgRef} viewBox="-34 -46 72 52" className="w-full h-full overflow-visible" />
      </div>

      {/* Rare Surprise Close-Up Screen Lick (leaves translucent saliva streak fading over ~4s) */}
      {screenLickCoat && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 flex items-end justify-center overflow-hidden"
        >
          <svg
            viewBox="0 0 292 260"
            className="w-72 sm:w-80 h-auto overflow-visible"
            dangerouslySetInnerHTML={{ __html: buildScreenLickSvg(screenLickCoat) }}
          />
        </div>
      )}

      {/* Subtle floating +pts toast */}
      {toast && (
        <div
          role="status"
          className="fixed left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full text-xs font-bold shadow-lg border backdrop-blur-md"
          style={{
            bottom: layout === "phone" ? "calc(5.2rem + env(safe-area-inset-bottom))" : "1.5rem",
            backgroundColor: "color-mix(in srgb, var(--bg-surface) 92%, transparent)",
            borderColor: "var(--accent)",
            color: "var(--accent-text)",
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
