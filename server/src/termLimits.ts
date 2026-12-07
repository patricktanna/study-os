import { CREDIT_LIMITS, GRADUATING_REGULAR_MAX, termIndex } from "./trail.js";

export const TERM_ID = /^[12S]\/\d{2}$/;
export const TERM_LIMIT_HORIZON = 48;

export function validTermLimit(term: string, value: unknown): value is number {
  if (!TERM_ID.test(term) || typeof value !== "number" || !Number.isInteger(value)) return false;
  return term.startsWith("S/")
    ? value >= 0 && value <= CREDIT_LIMITS.summer
    : value >= CREDIT_LIMITS.regularMin && value <= GRADUATING_REGULAR_MAX;
}

/** At most one regular term may exceed the normal 22-credit limit (graduating-term special approval). */
export function validTermLimitsMap(limits: Record<string, number>): boolean {
  const entries = Object.entries(limits);
  if (entries.length > 64) return false;
  let overRegular = 0;
  for (const [term, value] of entries) {
    if (!validTermLimit(term, value)) return false;
    if (!term.startsWith("S/") && value > CREDIT_LIMITS.regular) overRegular++;
  }
  return overRegular <= 1;
}

/** Old terms remain in the stored history until the next save, but cannot constrain
 * today's plan or make a later edit fail validation after the term rolls over. */
export function readTermLimits(raw: string | null | undefined, currentTerm: string): Record<string, number> {
  let parsed: unknown;
  try { parsed = JSON.parse(raw ?? "{}"); } catch { return {}; }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const now = termIndex(currentTerm);
  const valid = Object.entries(parsed)
    .filter(([term, value]) => validTermLimit(term, value) && termIndex(term) >= now && termIndex(term) <= now + TERM_LIMIT_HORIZON)
    .sort(([a], [b]) => termIndex(a) - termIndex(b)) as [string, number][];
  // Defensively keep at most one regular term above 22 (the latest such term).
  let seenGraduating = false;
  for (let i = valid.length - 1; i >= 0; i--) {
    const [term, value] = valid[i];
    if (!term.startsWith("S/") && value > CREDIT_LIMITS.regular) {
      if (seenGraduating) valid[i][1] = CREDIT_LIMITS.regular;
      else seenGraduating = true;
    }
  }
  return Object.fromEntries(valid);
}
