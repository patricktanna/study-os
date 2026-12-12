/**
 * Termie Interactive Tour & Robot Pup Guide Overlay.
 *
 * - Corner-anchored Termie dock (auto-flips bottom/top so it never obscures the highlighted field,
 *   and collapses cleanly to a slim pill if the user minimizes it or opens a mobile keyboard).
 * - Non-blocking spotlight highlight ring (`pointer-events: none`) so users can interact with the
 *   live page freely while Termie coaches them step-by-step.
 * - 5-state animated Robot Pup (run -> sniff -> sit / hop / curious) that trots across the screen
 *   to each highlighted field, sniffs it, sits next to it, and hops happily when the user acts.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useT } from "../i18n.tsx";
import TourGuideTermie from "./TourGuideTermie.tsx";
import TourPup, { type PupState } from "./TourPup.tsx";
import Icon from "./Icon.tsx";
import {
  buildExistingUserAnnouncement,
  buildFirstRunSteps,
  FIRST_TOUR_PENDING_KEY,
  getScreenOverview,
  GUIDES,
  pickText,
  tourAnnouncedKey,
  tourSeenKey,
  type GuideId,
  type TourBranch,
  type TourStep,
  type TourTab,
} from "../tourScripts.ts";
import type { Layout } from "./ui.tsx";
import { SUPPORT_LINKS } from "../support/supportContact.ts";
import "./tour.css";

export type TourMode =
  | { kind: "first-run" }
  | { kind: "announce-help" }
  | { kind: "overview"; tab: TourTab; initialStepIdx?: number }
  | { kind: "guide"; guideId: GuideId; returnOverview?: TourTab };

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface PupCoords {
  left: number;
  top: number;
  onRight: boolean;
}

function pupDims(vw: number): { w: number; h: number } {
  // 50% larger so all 5 animations (run, sniff, sit, hop, curious) feel expressive and lively on mobile & desktop
  const w = vw < 640 ? 138 : 165;
  return { w, h: Math.round(w * 0.92) };
}

function prefersReducedMotion(): boolean {
  try {
    return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function isPinnedInViewport(el: HTMLElement): boolean {
  for (let cur: HTMLElement | null = el; cur && cur !== document.body; cur = cur.parentElement) {
    const pos = window.getComputedStyle(cur).position;
    if (pos === "fixed" || pos === "sticky") return true;
  }
  return false;
}

/** Find the first visible DOM element matching a comma-separated list of `data-tour` keys. */
function findTargetElement(targetSpec?: string): HTMLElement | null {
  if (!targetSpec) return null;
  const keys = targetSpec.split(",").map((s) => s.trim()).filter(Boolean);
  for (const key of keys) {
    const nodes = document.querySelectorAll<HTMLElement>(`[data-tour="${key}"]`);
    for (const el of Array.from(nodes)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return null;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/** Compute where the robot pup should sit right next to a highlighted rect without clipping off-screen. */
function computePupAnchor(rect: RectBox, vw: number, vh: number): PupCoords {
  const { w: pupW, h: pupH } = pupDims(vw);
  const pad = 8;
  // Prefer sitting right beside the upper-right edge of the target; if cramped, try upper-left;
  // if target spans the full width (mobile card), perch cleanly on its top-right corner!
  const spaceRight = vw - (rect.left + rect.width);
  const spaceLeft = rect.left;

  if (spaceRight >= pupW + pad) {
    return {
      left: clamp(rect.left + rect.width + 4, pad, vw - pupW - pad),
      top: clamp(rect.top + Math.min(rect.height - pupH, Math.max(-18, rect.height * 0.12)), 48, vh - pupH - 72),
      onRight: true,
    };
  }
  if (spaceLeft >= pupW + pad) {
    return {
      left: clamp(rect.left - pupW - 4, pad, vw - pupW - pad),
      top: clamp(rect.top + Math.min(rect.height - pupH, Math.max(-18, rect.height * 0.12)), 48, vh - pupH - 72),
      onRight: false,
    };
  }
  // Full-width element: perch neatly on top-right corner (or bottom-right if near top bar)
  const aboveTop = rect.top - pupH + 16;
  const perchTop = aboveTop >= 48 ? aboveTop : clamp(rect.top + rect.height - 12, 56, vh - pupH - 72);
  return {
    left: clamp(rect.left + rect.width - pupW - 8, pad, vw - pupW - pad),
    top: perchTop,
    onRight: true,
  };
}

export interface TermieTourProps {
  mode: TourMode | null;
  currentTab: TourTab;
  layout: Layout;
  userId?: string;
  onNavigate: (tab: TourTab) => void;
  onChangeMode: (next: TourMode | null) => void;
}

export default function TermieTour({
  mode,
  currentTab,
  layout,
  userId,
  onNavigate,
  onChangeMode,
}: TermieTourProps) {
  const { lang } = useT();
  const l = lang === "en" ? "en" : "th";

  const steps: TourStep[] = useMemo(() => {
    if (!mode) return [];
    if (mode.kind === "first-run") return buildFirstRunSteps();
    if (mode.kind === "announce-help") return buildExistingUserAnnouncement();
    if (mode.kind === "overview") return getScreenOverview(mode.tab);
    return GUIDES[mode.guideId]?.steps ?? [];
  }, [mode]);

  const [stepIdx, setStepIdx] = useState(0);
  const [minimized, setMinimized] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [pupCoords, setPupCoords] = useState<PupCoords | null>(null);
  const [pupState, setPupState] = useState<PupState>("sit");
  const [pupFacing, setPupFacing] = useState<"left" | "right">("right");
  const [historyStack, setHistoryStack] = useState<number[]>([]);
  const [missingRequiredAnchor, setMissingRequiredAnchor] = useState(false);

  const prevPupCoords = useRef<PupCoords | null>(null);
  const timersRef = useRef<number[]>([]);
  const scrolledStepRef = useRef<string | null>(null);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  }, []);

  // Give the page extra bottom scroll runway while tour mode is active so mobile users can
  // scroll bottom items well above Termie's floating dock.
  useEffect(() => {
    if (!mode) {
      delete document.body.dataset.tourActive;
      return;
    }
    document.body.dataset.tourActive = "1";
    return () => {
      delete document.body.dataset.tourActive;
    };
  }, [mode]);

  // Reset index & history whenever the tour mode switches.
  useEffect(() => {
    setStepIdx(mode?.kind === "overview" && mode.initialStepIdx != null ? mode.initialStepIdx : 0);
    setHistoryStack([]);
    setMinimized(false);
    scrolledStepRef.current = null;
  }, [mode]);

  const step = steps[stepIdx] ?? null;

  // Detect mobile soft keyboard via visualViewport so Termie never collides with typing.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const check = () => {
      const inset = window.innerHeight - vv.height - vv.offsetTop;
      setKeyboardOpen(inset > 110);
    };
    check();
    vv.addEventListener("resize", check);
    return () => vv.removeEventListener("resize", check);
  }, []);

  // Mark first-run tour / announcement as seen whenever dismissed or completed.
  const markSeen = useCallback(() => {
    try { sessionStorage.removeItem(FIRST_TOUR_PENDING_KEY); } catch { /* ok */ }
    if (userId) {
      try {
        localStorage.setItem(tourAnnouncedKey(userId), "1");
        if (mode?.kind === "first-run") localStorage.setItem(tourSeenKey(userId), "1");
      } catch { /* ok */ }
    }
  }, [userId, mode?.kind]);

  const closeTour = useCallback(() => {
    clearTimers();
    markSeen();
    onChangeMode(null);
  }, [clearTimers, markSeen, onChangeMode]);

  // Navigate automatically if the current step belongs to another screen.
  useEffect(() => {
    if (!mode || !step?.screen) return;
    if (step.screen !== currentTab) {
      onNavigate(step.screen);
    }
  }, [mode, step?.id, step?.screen, currentTab, onNavigate]);

  // Measure target rect, scroll into view on step/layout/resize changes, and keep glued on scroll/DOM load.
  useEffect(() => {
    if (!mode || !step) {
      setTargetRect(null);
      setPupCoords(null);
      return;
    }

    let rafId = 0;
    let resizeScrollTimer: number | null = null;
    let settleTimer: number | null = null;
    let alive = true;
    const stepKey = `${mode.kind}:${step.id}:${layout}`;

    const measure = (allowScroll: boolean, forceScroll = false) => {
      if (!alive) return;
      if (step.emptyFallback) {
        setMissingRequiredAnchor(!findTargetElement(step.emptyFallback.requiredAnchor));
      } else {
        setMissingRequiredAnchor(false);
      }
      const el = findTargetElement(step.target);
      if (!el) {
        setTargetRect(null);
        setPupCoords(null);
        return;
      }
      if (allowScroll && (forceScroll || scrolledStepRef.current !== stepKey)) {
        scrolledStepRef.current = stepKey;
        if (!isPinnedInViewport(el)) {
          const r0 = el.getBoundingClientRect();
          const vh = window.innerHeight;
          // Leave generous top clearance above the highlighted field so its card/section header
          // stays clearly visible in context (sticky top bar ~56px + ~84px header/context room).
          const headerContextTop = layout === "phone" ? 140 : 124;
          const bottomSafe = layout === "phone" ? Math.max(headerContextTop + 120, vh * 0.48) : vh - 190;
          if (r0.top < headerContextTop || r0.bottom > bottomSafe) {
            const desiredTop =
              layout === "phone"
                ? Math.max(0, window.scrollY + r0.top - headerContextTop)
                : Math.max(0, window.scrollY + r0.top - Math.max(headerContextTop, (vh - r0.height) * 0.34));
            window.scrollTo({
              top: desiredTop,
              behavior: prefersReducedMotion() || forceScroll ? "auto" : "smooth",
            });
            // Re-measure once scroll settles so spotlight ring & pup snap cleanly onto the new rect
            if (settleTimer != null) window.clearTimeout(settleTimer);
            settleTimer = window.setTimeout(() => measure(false), 360);
          }
        }
      }
      const r = el.getBoundingClientRect();
      const pad = 5;
      const box: RectBox = {
        top: r.top - pad,
        left: r.left - pad,
        width: r.width + pad * 2,
        height: r.height + pad * 2,
      };
      setTargetRect(box);
      setPupCoords(computePupAnchor(box, window.innerWidth, window.innerHeight));
    };

    const onUpdate = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => measure(false));
    };

    const onResize = () => {
      onUpdate();
      // After dragging/resizing stops (or switching desktop <-> mobile), re-scroll target into view!
      if (resizeScrollTimer != null) window.clearTimeout(resizeScrollTimer);
      resizeScrollTimer = window.setTimeout(() => {
        scrolledStepRef.current = null;
        measure(true, true);
      }, 160);
    };

    // Initial pass + short retries while lazy-loaded screens & async data cards mount.
    measure(true);
    const t1 = window.setTimeout(() => measure(true), 120);
    const t2 = window.setTimeout(() => measure(true), 360);
    const t3 = window.setTimeout(() => measure(false), 750);

    window.addEventListener("scroll", onUpdate, true);
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    const mo = new MutationObserver(onUpdate);
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      alive = false;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      if (resizeScrollTimer != null) window.clearTimeout(resizeScrollTimer);
      if (settleTimer != null) window.clearTimeout(settleTimer);
      window.removeEventListener("scroll", onUpdate, true);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      mo.disconnect();
    };
  }, [mode, step, currentTab, layout]);

  // Orchestrate the 5-state Robot Pup animation whenever the step or resolved target changes!
  useEffect(() => {
    if (!mode || !step) return;
    clearTimers();
    const rest: PupState = step.pupRest ?? "sit";

    if (!pupCoords) {
      // No on-screen target (e.g. welcome branch or feature menu): pup rests beside Termie's dock.
      setPupState(rest);
      setPupFacing("right");
      return;
    }

    const prev = prevPupCoords.current;
    const movedFar = !prev || Math.hypot(pupCoords.left - prev.left, pupCoords.top - prev.top) > 18;
    prevPupCoords.current = pupCoords;

    if (prefersReducedMotion() || !movedFar) {
      setPupFacing(pupCoords.onRight ? "left" : "right");
      setPupState(rest);
      return;
    }

    // 1. RUN toward the target!
    const runLeft = prev ? pupCoords.left < prev.left : false;
    setPupFacing(runLeft ? "left" : "right");
    setPupState("run");

    // 2. SNIFF the highlighted field upon arrival!
    schedule(() => {
      setPupFacing(pupCoords.onRight ? "left" : "right");
      setPupState("sniff");
    }, 480);

    // 3. SIT (or HOP / CURIOUS) next to the field while Termie explains!
    schedule(() => {
      setPupState(rest);
    }, 1180);

    return clearTimers;
    // Trigger choreography per step arrival (not every minor scroll pixel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, step?.id, Boolean(pupCoords)]);

  // Advance helpers
  const goNext = useCallback(() => {
    if (!mode) return;
    if (stepIdx < steps.length - 1) {
      setHistoryStack((h) => [...h, stepIdx]);
      setStepIdx((i) => i + 1);
    } else {
      // Final celebration hop before closing!
      if (!prefersReducedMotion()) {
        setPupState("hop");
        schedule(closeTour, 360);
      } else {
        closeTour();
      }
    }
  }, [mode, stepIdx, steps.length, schedule, closeTour]);

  const goPrev = useCallback(() => {
    if (historyStack.length > 0) {
      const prevIdx = historyStack[historyStack.length - 1];
      setHistoryStack((h) => h.slice(0, -1));
      setStepIdx(prevIdx);
      return;
    }
    if (stepIdx > 0) {
      setStepIdx((i) => i - 1);
      return;
    }
    // If at step 0 of a deep guide opened from a screen overview, Back returns to that overview's menu!
    if (mode?.kind === "guide" && mode.returnOverview) {
      const overviewSteps = getScreenOverview(mode.returnOverview);
      onChangeMode({
        kind: "overview",
        tab: mode.returnOverview,
        initialStepIdx: Math.max(0, overviewSteps.length - 1),
      });
    }
  }, [historyStack, stepIdx, mode, onChangeMode]);

  // Interactive completion: if `advanceOnClick` is set and user clicks the highlighted target,
  // pup does a happy hop and advances to the next step automatically!
  useEffect(() => {
    if (!mode || !step?.advanceOnClick || !step.target) return;
    const onPointerClick = (ev: MouseEvent) => {
      const targetEl = findTargetElement(step.target);
      if (!targetEl) return;
      if (ev.target instanceof Node && targetEl.contains(ev.target)) {
        clearTimers();
        setPupState("hop");
        schedule(() => {
          setHistoryStack((h) => [...h, stepIdx]);
          setStepIdx((i) => Math.min(steps.length - 1, i + 1));
        }, 420);
      }
    };
    document.addEventListener("click", onPointerClick, true);
    return () => document.removeEventListener("click", onPointerClick, true);
  }, [mode, step, stepIdx, steps.length, clearTimers, schedule]);

  // Escape key dismisses cleanly
  useEffect(() => {
    if (!mode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeTour();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, closeTour]);

  if (!mode || !step) return null;

  const canGoBack = stepIdx > 0 || historyStack.length > 0 || (mode.kind === "guide" && !!mode.returnOverview);
  const isLast = stepIdx === steps.length - 1;
  const activeGuide = mode.kind === "guide" ? GUIDES[mode.guideId] : null;
  const nextGuide = activeGuide?.nextGuideId ? GUIDES[activeGuide.nextGuideId] : null;
  const hasLaterGuideMenu =
    mode.kind === "overview" && !step.guideMenu && steps.some((s, i) => i > stepIdx && !!s.guideMenu?.length);

  // Auto-detect empty state when a step expects an active item (e.g. Today has no Class Prep rows yet)
  const emptyFallbackActive = Boolean(step.emptyFallback && missingRequiredAnchor);

  // Smart dock placement: default bottom; auto-flip to top when highlighted field is near the bottom!
  const targetNearBottom =
    targetRect != null && targetRect.top + targetRect.height * 0.5 > window.innerHeight * 0.58;
  const dockAtTop = layout === "phone" ? targetNearBottom : targetNearBottom && targetRect!.left > window.innerWidth * 0.45;
  const isCollapsed = minimized || keyboardOpen;

  const handleBranch = (b: TourBranch) => {
    if (b.startGuideId) {
      onChangeMode({ kind: "guide", guideId: b.startGuideId });
      return;
    }
    if (b.jumpToStepId) {
      const idx = steps.findIndex((s) => s.id === b.jumpToStepId);
      if (idx >= 0) {
        setHistoryStack((h) => [...h, stepIdx]);
        setStepIdx(idx);
        return;
      }
    }
    goNext();
  };

  const startGuide = (guideId: GuideId) => {
    onChangeMode({
      kind: "guide",
      guideId,
      returnOverview: mode.kind === "overview" ? mode.tab : currentTab,
    });
  };

  const jumpToGuideMenu = () => {
    const idx = steps.findIndex((s) => !!s.guideMenu?.length);
    if (idx >= 0) {
      setHistoryStack((h) => [...h, stepIdx]);
      setStepIdx(idx);
    }
  };

  // Position styles for Termie's dock
  const dockStyle: React.CSSProperties =
    layout === "phone"
      ? dockAtTop
        ? { top: "calc(3.75rem + env(safe-area-inset-top))", left: "0.75rem", right: "0.75rem" }
        : { bottom: "calc(4.5rem + env(safe-area-inset-bottom))", left: "0.75rem", right: "0.75rem" }
      : dockAtTop
        ? { top: "3.75rem", right: "1.25rem", width: "min(410px, calc(100vw - 2.5rem))" }
        : { bottom: "1.25rem", right: "1.25rem", width: "min(410px, calc(100vw - 2.5rem))" };

  const badgeLabel =
    mode.kind === "first-run"
      ? l === "en" ? "Full App Tour" : "พาชมแอปทั้งหมด"
      : mode.kind === "announce-help"
        ? l === "en" ? "New Feature" : "ฟีเจอร์ใหม่"
        : mode.kind === "guide"
          ? l === "en" ? "Step-by-step" : "สอนทีละขั้น"
          : l === "en" ? "Screen Guide" : "แนะนำหน้านี้";

  return (
    <>
      {/* Non-blocking spotlight highlight ring around the guided field */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="tour-spotlight-ring"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
          }}
        />
      )}

      {/* Animated Robot Pup running over to sniff and sit next to the highlighted field */}
      {pupCoords && (() => {
        const { w: pupW, h: pupH } = pupDims(typeof window !== "undefined" ? window.innerWidth : 1024);
        return (
          <div
            aria-hidden="true"
            className="tour-pup-stage"
            style={{
              left: pupCoords.left,
              top: pupCoords.top,
              width: pupW,
              height: pupH,
            }}
          >
            <TourPup state={pupState} facing={pupFacing} size={pupW} />
          </div>
        );
      })()}

      {/* Corner-anchored Termie coach dock */}
      <aside
        role="dialog"
        aria-modal="false"
        aria-label={l === "en" ? "Termie Guide" : "น้องเทอมแนะนำการใช้งาน"}
        className="tour-dock tour-dock-enter"
        style={dockStyle}
      >
        {isCollapsed ? (
          /* Slim 1-line pill while typing or minimized so the entire page stays open */
          <div
            className="flex items-center gap-2 rounded-full border px-3 py-1.5 shadow-lg"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--accent-2, var(--accent))",
              boxShadow: "0 10px 28px rgba(15, 23, 42, 0.22)",
            }}
          >
            <div className="w-8 h-8 overflow-hidden rounded-full shrink-0 flex items-start justify-center" style={{ backgroundColor: "color-mix(in srgb, var(--accent) 12%, var(--bg-base))" }}>
              <TourGuideTermie pose={step.pose} motion="idle" className="w-9 -mt-0.5" />
            </div>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              className="flex-1 min-w-0 text-left text-xs font-semibold truncate py-1"
              style={{ color: "var(--text-primary)" }}
            >
              {pickText(step.title, l)} ({stepIdx + 1}/{steps.length})
            </button>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              className="text-xs font-semibold px-2 py-1 rounded-full shrink-0"
              style={{ backgroundColor: "var(--accent)", color: "#fff" }}
            >
              {l === "en" ? "Show" : "เปิด"}
            </button>
            <button
              type="button"
              onClick={closeTour}
              aria-label={l === "en" ? "Close tour" : "ปิดคำแนะนำ"}
              className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
              style={{ color: "var(--text-tertiary)" }}
            >
              <Icon name="x" size={15} />
            </button>
          </div>
        ) : (
          /* Full Termie speech card */
          <div
            className="rounded-2xl border overflow-hidden"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "color-mix(in srgb, var(--accent-2, var(--accent)) 45%, var(--border))",
              boxShadow: "0 14px 36px rgba(15, 23, 42, 0.26)",
            }}
          >
            {/* Accent top strip */}
            <div style={{ height: 3, background: "var(--brand-bar, var(--accent))" }} />

            <div className="p-3.5 sm:p-4">
              {/* Top row: badge, step progress, minimize & close */}
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: "color-mix(in srgb, var(--accent) 14%, transparent)",
                      color: "var(--accent-text)",
                    }}
                  >
                    <Icon name="sparkles" size={11} />
                    {badgeLabel}
                  </span>
                  <span className="text-[11px] font-medium" style={{ color: "var(--text-tertiary)" }}>
                    {stepIdx + 1} / {steps.length}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {hasLaterGuideMenu && (
                    <button
                      type="button"
                      onClick={jumpToGuideMenu}
                      className="text-[11px] font-semibold px-2 py-1 rounded-lg transition-colors"
                      style={{ color: "var(--accent-text)" }}
                    >
                      {l === "en" ? "Guides →" : "สอนทีละขั้น →"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMinimized(true)}
                    aria-label={l === "en" ? "Minimize guide" : "ย่อคำแนะนำ"}
                    title={l === "en" ? "Minimize" : "ย่อไว้ก่อน"}
                    className="w-7 h-7 rounded-lg flex items-center justify-center transition-colors"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    <Icon name="minus" size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={closeTour}
                    aria-label={l === "en" ? "Dismiss tour" : "ปิดทัวร์ทั้งหมด"}
                    title={l === "en" ? "Dismiss" : "ปิดทัวร์ทั้งหมด"}
                    className="inline-flex items-center gap-0.5 h-7 px-1.5 rounded-lg text-[11px] font-medium transition-colors"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    <Icon name="x" size={15} />
                    <span>{l === "en" ? "Close" : "ปิด"}</span>
                  </button>
                </div>
              </div>

              {/* Character + Speech Content */}
              <div className="flex items-end gap-2.5">
                <div className="relative shrink-0 w-[86px] sm:w-[96px] -mb-1 -ml-1 select-none">
                  <TourGuideTermie
                    pose={step.pose}
                    motion={step.motion ?? "idle"}
                    className="w-full"
                  />
                  {/* When there's no target on screen, let the robot pup sit right beside Termie! */}
                  {!pupCoords && (
                    <div className="absolute -right-4 -bottom-1 pointer-events-none">
                      <TourPup state={pupState} facing="right" size={58} />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <h3 className="text-sm font-bold leading-snug" style={{ color: "var(--text-primary)" }}>
                    {pickText(step.title, l)}
                  </h3>
                  <p className="text-xs sm:text-[13px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    {pickText(step.body, l)}
                  </p>
                  {step.hint && !emptyFallbackActive && (
                    <p
                      className="text-[11px] font-medium flex items-center gap-1 pt-0.5"
                      style={{ color: "var(--accent-text)" }}
                    >
                      <Icon name="tapUp" size={12} className="shrink-0" />
                      <span>{pickText(step.hint, l)}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Empty-state helper when the student hasn't added courses/data for this feature yet */}
              {emptyFallbackActive && step.emptyFallback && (
                <div
                  className="mt-2.5 rounded-xl border px-3 py-2 space-y-1.5"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--warning, #f59e0b) 10%, var(--bg-base))",
                    borderColor: "color-mix(in srgb, var(--warning, #f59e0b) 35%, var(--border))",
                  }}
                >
                  <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    {pickText(step.emptyFallback.message, l)}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (step.emptyFallback?.ctaGuideId) {
                        startGuide(step.emptyFallback.ctaGuideId);
                      } else if (step.emptyFallback?.ctaScreen) {
                        onNavigate(step.emptyFallback.ctaScreen);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                    style={{ backgroundColor: "var(--accent)", color: "#fff" }}
                  >
                    {pickText(step.emptyFallback.ctaLabel, l)}
                  </button>
                </div>
              )}

              {/* Seamless semester flow: on the last step of a Trail Guide chapter, offer Next Chapter */}
              {mode.kind === "guide" && isLast && nextGuide && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeMode({
                        kind: "guide",
                        guideId: nextGuide.id,
                        returnOverview: mode.returnOverview,
                      })
                    }
                    className="w-full text-left rounded-xl border px-3 py-2 transition-colors flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: "color-mix(in srgb, var(--accent) 10%, var(--bg-base))",
                      borderColor: "var(--accent-2, var(--accent))",
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold" style={{ color: "var(--accent-text)" }}>
                        {l === "en" ? "Continue Trail Guide →" : "ไปบทถัดไปต่อเลย →"}
                      </div>
                      <div className="text-xs font-bold truncate" style={{ color: "var(--text-primary)" }}>
                        {pickText(nextGuide.title, l)}
                      </div>
                    </div>
                    <Icon name="chevronRight" size={16} className="shrink-0" style={{ color: "var(--accent-text)" }} />
                  </button>
                </div>
              )}

              {/* Branching starter choices (e.g. first sign-in tour) */}
              {step.branches && step.branches.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  {step.branches.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => handleBranch(b)}
                      className="w-full text-left rounded-xl border px-3 py-2 transition-colors flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: "var(--bg-base)",
                        borderColor: "var(--border)",
                      }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold leading-snug" style={{ color: "var(--text-primary)" }}>
                          {pickText(b.label, l)}
                        </div>
                        {b.subtitle && (
                          <div className="text-[11px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
                            {pickText(b.subtitle, l)}
                          </div>
                        )}
                      </div>
                      <Icon name="chevronRight" size={16} className="shrink-0" style={{ color: "var(--accent-text)" }} />
                    </button>
                  ))}
                </div>
              )}

              {/* Clickable step-by-step feature guide menu */}
              {step.guideMenu && step.guideMenu.length > 0 && (
                <div className="mt-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
                    {step.guideMenu.map((gid) => {
                      const g = GUIDES[gid];
                      if (!g) return null;
                      const isRec = step.recommendedGuideId === gid;
                      return (
                        <button
                          key={gid}
                          type="button"
                          onClick={() => startGuide(gid)}
                          className="text-left rounded-xl border px-2.5 py-2 transition-colors flex items-start gap-2"
                          style={{
                            backgroundColor: isRec
                              ? "color-mix(in srgb, var(--accent) 8%, var(--bg-base))"
                              : "var(--bg-base)",
                            borderColor: isRec ? "var(--accent-2, var(--accent))" : "var(--border)",
                          }}
                        >
                          <span
                            className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                            style={{
                              backgroundColor: "color-mix(in srgb, var(--accent) 14%, transparent)",
                              color: "var(--accent-text)",
                            }}
                          >
                            <Icon name={g.icon} size={13} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold leading-snug" style={{ color: "var(--text-primary)" }}>
                                {pickText(g.title, l)}
                              </span>
                              {isRec && (
                                <span
                                  className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none"
                                  style={{
                                    backgroundColor: "color-mix(in srgb, var(--accent) 16%, transparent)",
                                    color: "var(--accent-text)",
                                  }}
                                >
                                  {l === "en" ? "Here" : "หน้านี้"}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] leading-tight truncate" style={{ color: "var(--text-tertiary)" }}>
                              {pickText(g.subtitle, l)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {step.showFullTourButton && (
                    <button
                      type="button"
                      onClick={() => onChangeMode({ kind: "first-run" })}
                      className="mt-2 w-full text-center text-xs font-medium py-1.5 rounded-xl border transition-colors"
                      style={{
                        borderColor: "var(--border-light)",
                        color: "var(--accent-text)",
                        backgroundColor: "color-mix(in srgb, var(--accent) 6%, transparent)",
                      }}
                    >
                      {l === "en" ? "✨ Take the full app overview tour (~1 min)" : "✨ ดูภาพรวมแอปทั้งหมด (ทัวร์ผู้ใช้ใหม่ ~1 นาที)"}
                    </button>
                  )}
                </div>
              )}

              {/* Quick actions on the existing-user "?" help announcement */}
              {mode.kind === "announce-help" && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      markSeen();
                      onChangeMode({ kind: "overview", tab: currentTab });
                    }}
                    className="flex-1 min-w-[140px] text-center text-xs font-semibold py-2 px-3 rounded-xl border transition-colors"
                    style={{
                      borderColor: "var(--accent-2, var(--accent))",
                      color: "var(--accent-text)",
                      backgroundColor: "color-mix(in srgb, var(--accent) 10%, transparent)",
                    }}
                  >
                    {l === "en" ? "Try guide for this screen" : "ลองดูคู่มือหน้านี้เลย"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      markSeen();
                      onChangeMode({ kind: "first-run" });
                    }}
                    className="flex-1 min-w-[140px] text-center text-xs font-medium py-2 px-3 rounded-xl border transition-colors"
                    style={{
                      borderColor: "var(--border)",
                      color: "var(--text-secondary)",
                      backgroundColor: "var(--bg-base)",
                    }}
                  >
                    {l === "en" ? "Full app tour (~1 min)" : "ดูทัวร์แอปทั้งหมด (~1 นาที)"}
                  </button>
                </div>
              )}

              {/* Subtle LINE support link on "?" screen overview bubbles */}
              {mode.kind === "overview" && (
                <div className="mt-2.5 flex justify-end">
                  <a
                    href={SUPPORT_LINKS.friend}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors hover:opacity-90"
                    style={{
                      borderColor: "color-mix(in srgb, #06c755 32%, var(--border))",
                      backgroundColor: "color-mix(in srgb, #06c755 8%, var(--bg-base))",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="inline-block w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: "#06c755" }}
                    />
                    <span>
                      {l === "en"
                        ? "Still stuck? Chat with Termie on LINE ↗"
                        : "ติดปัญหาอื่น? ทักน้องเทอมใน LINE ↗"}
                    </span>
                  </a>
                </div>
              )}

              {/* Footer controls: Skip individual step (or Dismiss) | Back & Next */}
              <div
                className="mt-3 pt-2.5 border-t flex items-center justify-between gap-2"
                style={{ borderColor: "var(--border-light)" }}
              >
                {!isLast ? (
                  <button
                    type="button"
                    onClick={goNext}
                    className="text-xs font-medium px-2 py-1.5 rounded-lg"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {l === "en" ? "Skip step" : "ข้ามขั้นนี้"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={closeTour}
                    className="text-xs font-medium px-2 py-1.5 rounded-lg"
                    style={{ color: "var(--text-tertiary)" }}
                  >
                    {l === "en" ? "Dismiss" : "ปิดทัวร์"}
                  </button>
                )}

                <div className="flex items-center gap-1.5">
                  {canGoBack && (
                    <button
                      type="button"
                      onClick={goPrev}
                      className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold"
                      style={{
                        borderColor: "var(--border)",
                        color: "var(--text-secondary)",
                        backgroundColor: "var(--bg-base)",
                      }}
                    >
                      <Icon name="chevronLeft" size={14} />
                      {l === "en" ? "Back" : "ย้อนกลับ"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={goNext}
                    className="inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "#fff",
                    }}
                  >
                    {isLast
                      ? l === "en" ? "Got it!" : "เข้าใจแล้ว!"
                      : l === "en" ? "Next" : "ถัดไป"}
                    {!isLast && <Icon name="chevronRight" size={14} />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
