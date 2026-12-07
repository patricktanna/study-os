/**
 * Debounced, privacy-gated reporter for zero-result course-catalogue searches.
 * Sends ZERO network requests while server `statsSignals` is off (before updated privacy disclosures
 * take effect). Only used on public course-catalogue pickers — never on personal note searches.
 */
import { useEffect } from "react";
import { getJSON } from "./api.ts";
import { withBase } from "./base.ts";

export type CourseSearchSurface = "term_courses" | "passed_courses" | "study_notes";

let signalsOn: Promise<boolean> | null = null;
const reported = new Set<string>();

function isSignalsEnabled(): Promise<boolean> {
  signalsOn ??= getJSON<{ statsSignals?: boolean }>("/api/auth/config")
    .then((c) => c.statsSignals === true)
    .catch(() => false);
  return signalsOn;
}

export function useCourseSearchMiss(
  surface: CourseSearchSurface,
  query: string,
  resultCount: number,
  ready: boolean,
) {
  useEffect(() => {
    const trimmed = query.trim();
    if (!ready || resultCount > 0 || trimmed.length < 3) return;
    const key = `${surface}:${trimmed.toLowerCase()}`;
    if (reported.has(key)) return;
    const timer = window.setTimeout(() => {
      void isSignalsEnabled().then((enabled) => {
        if (!enabled || reported.has(key)) return;
        reported.add(key);
        void fetch(withBase("/api/site-signals/course-search-miss"), {
          method: "POST",
          credentials: "same-origin",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ surface, query: trimmed.slice(0, 64) }),
        }).catch(() => {});
      });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [surface, query, resultCount, ready]);
}
