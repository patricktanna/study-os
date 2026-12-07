import { useEffect, useRef } from "react";
import { signedInAccount } from "./offlineCopy.ts";

/** Invalidation only: no course choices, limits, grades, or other student data travel in this event. */
export const PLANNING_CHANGED = "studyos:planning-changed";
export type PlanningChange = { source: string; external: boolean };
const CHANNEL = "studyos:planning-invalidations";
const MUTATIONS: Record<string, string[]> = {
  "/api/trail/goal": ["PUT"],
  "/api/trail/term-limits": ["PUT"],
  "/api/trail/history": ["PUT"],
  "/api/trail/passed": ["PUT"],
  "/api/trail/term-check": ["POST"],
  "/api/term-courses": ["PUT"],
  "/api/enrollments": ["POST"],
  "/api/curriculum": ["PUT"],
  "/api/profile": ["PUT"],
  "/api/retake-exams": ["POST", "PATCH", "DELETE"],
  "/api/etesting/bookings": ["PUT", "PATCH", "DELETE"],
};

export function planningMutationSource(url: string, method: string): string | null {
  const path = url.split("?")[0];
  const source = path.startsWith("/api/retake-exams/")
    ? "/api/retake-exams"
    : path.startsWith("/api/etesting/bookings/")
      ? "/api/etesting/bookings"
      : path;
  return MUTATIONS[source]?.includes(method.toUpperCase()) ? source : null;
}
/** A load preference changes recommendations, not the courses already registered for this term. */
export function affectsCurrentCourses(change: PlanningChange): boolean {
  return change.source !== "/api/trail/goal" && change.source !== "/api/trail/term-limits";
}
function emit(change: PlanningChange) {
  window.dispatchEvent(new CustomEvent<PlanningChange>(PLANNING_CHANGED, { detail: change }));
  // Existing calendar/reminder consumers also depend on actual course selections and results.
  if (affectsCurrentCourses(change)) window.dispatchEvent(new Event("studyos:reminders-changed"));
}
let channel: BroadcastChannel | null = null;
function syncChannel(): BroadcastChannel | null {
  if (channel || typeof window === "undefined" || !window.BroadcastChannel) return channel;
  try {
    channel = new window.BroadcastChannel(CHANNEL);
    channel.onmessage = (event: MessageEvent<unknown>) => {
      const data = event.data as { account?: unknown; source?: unknown } | null;
      if (!data || !signedInAccount() || data.account !== signedInAccount() || typeof data.source !== "string" || !MUTATIONS[data.source]) return;
      emit({ source: data.source, external: true });
    };
  } catch { /* Same-page invalidation still works when cross-tab messaging is unavailable. */ }
  return channel;
}

/** Call only after the server has confirmed a successful save. api.ts handles the shared mutations. */
export function announcePlanningChanged(source: string): void {
  if (typeof window === "undefined" || !MUTATIONS[source]) return;
  emit({ source, external: false });
  const account = signedInAccount();
  try { if (account) syncChannel()?.postMessage({ account, source }); }
  catch { /* A messaging failure must never turn a confirmed save into an error. */ }
}

export function subscribePlanningChanges(refresh: (change: PlanningChange) => void): () => void {
  if (typeof window === "undefined") return () => {};
  syncChannel();
  const changed = (event: Event) => refresh((event as CustomEvent<PlanningChange>).detail);
  window.addEventListener(PLANNING_CHANGED, changed);
  return () => window.removeEventListener(PLANNING_CHANGED, changed);
}

/** Stable subscription; listeners use the current callback without remounting editors or losing drafts. */
export function usePlanningChanged(refresh: (change: PlanningChange) => void): void {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => subscribePlanningChanges(change => latest.current(change)), []);
}
