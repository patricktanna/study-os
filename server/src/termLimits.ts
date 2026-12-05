import { CREDIT_LIMITS, termIndex } from "./trail.js";

export const TERM_ID = /^[12S]\/\d{2}$/;
export const TERM_LIMIT_HORIZON = 48;

export function validTermLimit(term: string, value: unknown): value is number {
  if (!TERM_ID.test(term) || typeof value !== "number" || !Number.isInteger(value)) return false;
  return term.startsWith("S/")
    ? value >= 0 && value <= CREDIT_LIMITS.summer
    : value >= CREDIT_LIMITS.regularMin && value <= CREDIT_LIMITS.regular;
}

/** Old terms remain in the stored history until the next save, but cannot constrain
 * today's plan or make a later edit fail validation after the term rolls over. */
export function readTermLimits(raw: string | null | undefined, currentTerm: string): Record<string, number> {
  let parsed: unknown;
  try { parsed = JSON.parse(raw ?? "{}"); } catch { return {}; }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const now = termIndex(currentTerm);
  return Object.fromEntries(Object.entries(parsed)
    .filter(([term, value]) => validTermLimit(term, value) && termIndex(term) >= now && termIndex(term) <= now + TERM_LIMIT_HORIZON)
    .sort(([a], [b]) => termIndex(a) - termIndex(b))) as Record<string, number>;
}
