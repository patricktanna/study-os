/**
 * Shared client context for Spot (Robodog) companion state, treat actions, study point triggers,
 * and live animation commands (feed reactions, nap, catch, screen-lick, mess cleanup).
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { getJSON, patchJSON, postJSON } from "../../api.ts";
import type { SpotBaseCoat, SpotCoat, SpotMessKind } from "./spotArtwork.ts";

export type SpotTreatInfo = {
  id: string;
  tier: 1 | 2 | 3 | 4;
  cost: number;
  energyGain: number;
  moodGain: number;
  coat?: SpotCoat;
  coatMinutes?: number;
  buff?: string;
  buffMinutes?: number;
  reaction: string;
};

export type SpotShopKind = "color" | "hat" | "costume" | "house";
export type SpotShopItem = { id: string; kind: SpotShopKind; cost: number; level?: number };

export type SpotFeatureId = "lectures" | "quizzes" | "tasks" | "mocks";
export type SpotProgress = {
  features: Array<{ id: SpotFeatureId; done: number; total: number }>;
  quizPasses: number;
  quizPassesNeeded: number;
  colorActiveDays: number;
  colorDaysNeeded: number;
  houseGates: Array<{ level: number; pct: number; requiredFeatures: number; qualifying: number; met: boolean }>;
};

export type SpotMessItem = {
  id: string;
  kind: SpotMessKind;
  xPct: number;
  createdAt: string;
};

export type SpotState = {
  available: boolean;
  enabled: boolean;
  petName: string;
  baseCoat: SpotBaseCoat;
  sweaterOwned: boolean;
  sweaterOn: boolean;
  sweaterCost: number;
  ownedItems: string[];
  wornHat: string | null;
  wornCostume: string | null;
  /** 1 = starter doghouse … 5 = doggie mansion */
  doghouseLevel: number;
  hintsUnlocked: number;
  progress: SpotProgress;
  points: number;
  lifetimePoints: number;
  energy: number;
  mood: number;
  sleepyStandby: boolean;
  activeCoat: SpotCoat;
  coatExpiresAt: string | null;
  activeBuff: string | null;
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
  treats: SpotTreatInfo[];
  shop: SpotShopItem[];
};

export const DEFAULT_PET_NAME_EN = "Spot";
export const DEFAULT_PET_NAME_TH = "พีนัท";

/** Localized default name: when the student hasn't set a custom name ("Spot"), show "พีนัท" in Thai. */
export function resolvePetName(petName: string | null | undefined, lang: string): string {
  const clean = (petName ?? "").trim();
  if (!clean || clean === DEFAULT_PET_NAME_EN) {
    return lang === "th" ? DEFAULT_PET_NAME_TH : DEFAULT_PET_NAME_EN;
  }
  return clean;
}

export type SpotCommand =
  | { kind: "treat"; treatId: string; reaction: string; messX?: number; messKind?: SpotMessKind }
  | { kind: "nap" }
  | { kind: "catch" }
  | { kind: "pet" }
  | { kind: "chase"; dur?: number }
  | { kind: "letOut"; originX?: number; originY?: number }
  | { kind: "goInside"; targetX: number; targetY: number; onEntered?: () => void }
  | { kind: "screenLick" };

type SpotCtxValue = {
  state: SpotState | null;
  pouchOpen: boolean;
  setPouchOpen: (open: boolean) => void;
  dismissedForSession: boolean;
  dismissForSession: (message?: string) => void;
  wakeFromSession: () => void;
  toast: string | null;
  showToast: (msg: string, durationMs?: number) => void;
  refresh: () => Promise<void>;
  setEnabled: (enabled: boolean, toastMsg?: string) => Promise<void>;
  setBaseCoat: (baseCoat: SpotBaseCoat) => Promise<void>;
  renamePet: (name: string) => Promise<{ ok: boolean; code?: string; errorEn?: string; errorTh?: string }>;
  updateSweater: (action: "buy" | "toggle", wear?: boolean) => Promise<{ ok: boolean; code?: string }>;
  buyTreat: (treatId: string) => Promise<boolean>;
  buyShopItem: (itemId: string) => Promise<{ ok: boolean; code?: string }>;
  wearItem: (slot: "hat" | "costume", itemId: string | null) => Promise<{ ok: boolean; code?: string }>;
  feedTreat: (treatId: string, screen: string, buyIfNeeded?: boolean) => Promise<{ ok: boolean; code?: string; error?: string }>;
  takeNap: (screen: string) => Promise<{ ok: boolean; code?: string }>;
  playCatch: (courseCode: string) => Promise<{ ok: boolean; awarded: number }>;
  cleanMess: (messId: string) => Promise<number>;
  recordStudyEvent: (kind: "lecture_review" | "annotate", refId: string) => Promise<void>;
  triggerCommand: (cmd: SpotCommand) => void;
  subscribeCommands: (fn: (cmd: SpotCommand) => void) => () => void;
};

const SpotContext = createContext<SpotCtxValue | null>(null);

export const SPOT_EVENT = "termtrail:spot-event";
export const SPOT_REFRESH_EVENT = "termtrail:spot-refresh";

/** Helper screens can call without importing context directly (e.g. after saving an annotation or opening a summary). */
export function emitSpotStudyEvent(kind: "lecture_review" | "annotate", refId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(SPOT_EVENT, { detail: { kind, refId } }));
}

/** Ask SpotProvider to re-sync points/streaks/early-bird bonuses (e.g. right after finishing a quiz or mock exam). */
export function emitSpotRefresh() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SPOT_REFRESH_EVENT));
}

const SESSION_DISMISS_KEY = "termtrail.spot.dismissedSession";

function readSessionDismissed(): boolean {
  try {
    return sessionStorage.getItem(SESSION_DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

export function SpotProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SpotState | null>(null);
  const [pouchOpen, setPouchOpen] = useState(false);
  const [dismissedForSession, setDismissedForSession] = useState<boolean>(readSessionDismissed);
  const [toast, setToast] = useState<string | null>(null);
  const listeners = useRef(new Set<(cmd: SpotCommand) => void>());
  const toastTimer = useRef<number | null>(null);

  const flashToast = useCallback((msg: string, durationMs = 3400) => {
    setToast(msg);
    if (toastTimer.current != null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), durationMs);
  }, []);

  const dismissForSession = useCallback(
    (message?: string) => {
      try {
        sessionStorage.setItem(SESSION_DISMISS_KEY, "1");
      } catch {
        /* ignore storage block */
      }
      setDismissedForSession(true);
      setPouchOpen(false);
      if (message) flashToast(message, 5200);
    },
    [flashToast],
  );

  const wakeFromSession = useCallback(() => {
    try {
      sessionStorage.removeItem(SESSION_DISMISS_KEY);
    } catch {
      /* ignore */
    }
    setDismissedForSession(false);
  }, []);

  const triggerCommand = useCallback((cmd: SpotCommand) => {
    for (const fn of listeners.current) fn(cmd);
  }, []);

  const subscribeCommands = useCallback((fn: (cmd: SpotCommand) => void) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  const prevLifetime = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await getJSON<SpotState>("/api/spot/state");
      if (prevLifetime.current !== null && next.lifetimePoints > prevLifetime.current) {
        flashToast(`+${next.lifetimePoints - prevLifetime.current} pts`);
      }
      prevLifetime.current = next.lifetimePoints;
      setState(next);
    } catch {
      /* offline or unauthenticated — keep quiet */
    }
  }, [flashToast]);

  useEffect(() => {
    void refresh();
    const onFocus = () => { void refresh(); };
    window.addEventListener("focus", onFocus);
    window.addEventListener(SPOT_REFRESH_EVENT, onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(SPOT_REFRESH_EVENT, onFocus);
    };
  }, [refresh]);

  const stateRef = useRef<SpotState | null>(null);
  stateRef.current = state;

  const recordStudyEvent = useCallback(
    async (kind: "lecture_review" | "annotate", refId: string) => {
      if (!stateRef.current?.available) return;
      try {
        const res = await postJSON<{ awarded: number; state: SpotState }>("/api/spot/event", { kind, refId });
        setState(res.state);
        if (res.awarded > 0) flashToast(`+${res.awarded} pts`);
      } catch {
        /* ignore offline */
      }
    },
    [flashToast],
  );

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ kind: "lecture_review" | "annotate"; refId: string }>).detail;
      if (detail?.kind && detail?.refId) void recordStudyEvent(detail.kind, detail.refId);
    };
    window.addEventListener(SPOT_EVENT, handler);
    return () => window.removeEventListener(SPOT_EVENT, handler);
  }, [recordStudyEvent]);

  const setEnabled = useCallback(
    async (enabled: boolean, toastMsg?: string) => {
      const next = await patchJSON<SpotState>("/api/spot/settings", { enabled });
      setState(next);
      if (enabled) {
        wakeFromSession();
      } else {
        setPouchOpen(false);
      }
      if (toastMsg) flashToast(toastMsg, 5200);
    },
    [flashToast, wakeFromSession],
  );

  const setBaseCoat = useCallback(async (baseCoat: SpotBaseCoat) => {
    const next = await patchJSON<SpotState>("/api/spot/settings", { baseCoat });
    setState(next);
  }, []);

  const renamePet = useCallback(async (name: string) => {
    try {
      const res = await patchJSON<{ petName: string; state: SpotState }>("/api/spot/name", { name });
      setState(res.state);
      return { ok: true };
    } catch (err: unknown) {
      const e = err as { code?: string; errorEn?: string; errorTh?: string; error?: string };
      return {
        ok: false,
        code: e?.code,
        errorEn: e?.errorEn || e?.error,
        errorTh: e?.errorTh || e?.error,
      };
    }
  }, []);

  const updateSweater = useCallback(async (action: "buy" | "toggle", wear?: boolean) => {
    try {
      const res = await postJSON<{ state: SpotState }>("/api/spot/sweater", { action, wear });
      setState(res.state);
      return { ok: true };
    } catch (err: unknown) {
      const e = err as { code?: string };
      return { ok: false, code: e?.code };
    }
  }, []);

  const buyTreat = useCallback(async (treatId: string): Promise<boolean> => {
    try {
      const res = await postJSON<{ state: SpotState }>("/api/spot/buy", { treatId });
      setState(res.state);
      return true;
    } catch {
      return false;
    }
  }, []);

  const buyShopItem = useCallback(async (itemId: string) => {
    try {
      const res = await postJSON<{ state: SpotState }>("/api/spot/shop/buy", { itemId });
      setState(res.state);
      return { ok: true };
    } catch (err: unknown) {
      const e = err as { code?: string; state?: SpotState };
      if (e?.state) setState(e.state);
      return { ok: false, code: e?.code };
    }
  }, []);

  const wearItem = useCallback(async (slot: "hat" | "costume", itemId: string | null) => {
    try {
      const res = await postJSON<{ state: SpotState }>("/api/spot/wear", { slot, itemId });
      setState(res.state);
      return { ok: true };
    } catch (err: unknown) {
      const e = err as { code?: string };
      return { ok: false, code: e?.code };
    }
  }, []);

  const feedTreat = useCallback(
    async (treatId: string, screen: string, buyIfNeeded = true) => {
      try {
        const res = await postJSON<{
          reaction: string;
          spawnedMess?: SpotMessItem | null;
          state: SpotState;
        }>("/api/spot/feed", { treatId, screen, buyIfNeeded });
        setState(res.state);
        const messX = res.spawnedMess ? (res.spawnedMess.xPct / 100) * window.innerWidth : undefined;
        triggerCommand({
          kind: "treat",
          treatId,
          reaction: res.reaction,
          messX,
          messKind: res.spawnedMess?.kind,
        });
        return { ok: true };
      } catch (err: unknown) {
        const e = err as { code?: string; error?: string; state?: SpotState };
        if (e?.state) setState(e.state);
        return { ok: false, code: e?.code, error: e?.error };
      }
    },
    [triggerCommand],
  );

  const takeNap = useCallback(
    async (screen: string) => {
      try {
        const res = await postJSON<{ state: SpotState }>("/api/spot/nap", { screen });
        setState(res.state);
        triggerCommand({ kind: "nap" });
        return { ok: true };
      } catch (err: unknown) {
        const e = err as { code?: string; state?: SpotState };
        if (e?.state) setState(e.state);
        return { ok: false, code: e?.code };
      }
    },
    [triggerCommand],
  );

  const playCatch = useCallback(
    async (courseCode: string) => {
      try {
        const res = await postJSON<{ awarded: number; state: SpotState }>("/api/spot/catch", { courseCode });
        setState(res.state);
        triggerCommand({ kind: "catch" });
        if (res.awarded > 0) flashToast(`+${res.awarded} pts · Holo-Ball!`);
        return { ok: true, awarded: res.awarded };
      } catch {
        return { ok: false, awarded: 0 };
      }
    },
    [flashToast, triggerCommand],
  );

  const cleanMess = useCallback(
    async (messId: string) => {
      try {
        const res = await postJSON<{ awarded: number; state: SpotState }>("/api/spot/clean", { messId });
        setState(res.state);
        if (res.awarded > 0) flashToast(`+${res.awarded} pts`);
        return res.awarded;
      } catch {
        return 0;
      }
    },
    [flashToast],
  );

  return (
    <SpotContext.Provider
      value={{
        state,
        pouchOpen,
        setPouchOpen,
        dismissedForSession,
        dismissForSession,
        wakeFromSession,
        toast,
        showToast: flashToast,
        refresh,
        setEnabled,
        setBaseCoat,
        renamePet,
        updateSweater,
        buyTreat,
        buyShopItem,
        wearItem,
        feedTreat,
        takeNap,
        playCatch,
        cleanMess,
        recordStudyEvent,
        triggerCommand,
        subscribeCommands,
      }}
    >
      {children}
    </SpotContext.Provider>
  );
}

export function useSpot() {
  const ctx = useContext(SpotContext);
  if (!ctx) throw new Error("useSpot must be used inside SpotProvider");
  return ctx;
}

export function useSpotOptional() {
  return useContext(SpotContext);
}
