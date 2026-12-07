import { termIndex } from "./trail.js";
import { TERM_ID, TERM_LIMIT_HORIZON } from "./termLimits.js";

export const COURSE_CODE = /^[A-Z]{3}\d{4}$/;
export const MAX_COURSES_PER_TERM_PLAN = 16;

/**
 * Parse and sanitize stored future-term course plans (`user_profiles.trail_term_plans`).
 * Only future terms within the planning horizon are kept; courses already passed or
 * registered this term (in `exclude`) are omitted, and each course appears in at most
 * one future term (earliest term wins).
 */
export function readTermPlans(
  raw: string | null | undefined,
  currentTerm: string,
  exclude?: Iterable<string>,
): Record<string, string[]> {
  let parsed: unknown;
  try { parsed = JSON.parse(raw ?? "{}"); } catch { return {}; }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const now = termIndex(currentTerm);
  const blocked = new Set(exclude ?? []);
  const seen = new Set<string>();
  const entries = Object.entries(parsed as Record<string, unknown>)
    .filter(([term, value]) =>
      TERM_ID.test(term) &&
      termIndex(term) > now &&
      termIndex(term) <= now + TERM_LIMIT_HORIZON &&
      Array.isArray(value),
    )
    .sort(([a], [b]) => termIndex(a) - termIndex(b));
  const out: Record<string, string[]> = {};
  for (const [term, value] of entries) {
    const codes: string[] = [];
    for (const item of value as unknown[]) {
      if (typeof item !== "string" || !COURSE_CODE.test(item)) continue;
      if (blocked.has(item) || seen.has(item)) continue;
      seen.add(item);
      codes.push(item);
      if (codes.length >= MAX_COURSES_PER_TERM_PLAN) break;
    }
    if (codes.length > 0) out[term] = codes;
  }
  return out;
}

/**
 * Return all course codes pinned to future terms strictly AFTER `term`
 * (ignoring summer terms when `summers` is false).
 */
export function reservedAfterTerm(
  termPlans: Record<string, string[]> | undefined,
  term: string,
  summers: boolean,
): Set<string> {
  const reserved = new Set<string>();
  if (!termPlans) return reserved;
  const idx = termIndex(term);
  for (const [t, codes] of Object.entries(termPlans)) {
    if (!summers && t.startsWith("S/")) continue;
    if (termIndex(t) > idx) {
      for (const c of codes) reserved.add(c);
    }
  }
  return reserved;
}
