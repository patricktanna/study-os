export type TermLimits = Record<string, number>;
export type PlannedTermLoad = { term: string; max: number; credits: number; items: unknown[] };

export const termOrder = (term: string) => {
  const [kind, year] = term.split('/');
  return Number(year) * 3 + (kind === '1' ? 0 : kind === '2' ? 1 : 2);
};
const termAt = (order: number) => `${['1', '2', 'S'][order % 3]}/${Math.floor(order / 3)}`;

const hasOwn = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);

/** Include gaps and saved overrides even when a shorter plan has no course card for them. */
export function termLoadRows(terms: PlannedTermLoad[], limits: TermLimits, currentTerm: string, summers: boolean) {
  const start = termOrder(currentTerm);
  const future = [...terms.map(t => t.term), ...Object.keys(limits)].filter(t => termOrder(t) >= start);
  const end = Math.min(start + 48, Math.max(start, ...future.map(termOrder)));
  const planned = new Map(terms.map(t => [t.term, t]));
  return Array.from({ length: end - start + 1 }, (_, i) => termAt(start + i))
    .filter(term => !term.startsWith('S/') || summers || hasOwn(limits, term) || term === currentTerm)
    .map(term => ({ term, planned: planned.get(term), summer: term.startsWith('S/'), customized: hasOwn(limits, term) }));
}

/** An empty menu value restores the default; zero is a saved skipped summer.
 * Only one term (regular > regularMax or summer > summerMax) may exceed the normal cap
 * (graduating-term special approval); raising another term above its normal cap resets
 * any previous graduating-term override. */
export function changeTermLimit(limits: TermLimits, term: string, value: string, regularMax = 22, summerMax = 9): TermLimits {
  const next = { ...limits };
  if (value === '') {
    delete next[term];
    return next;
  }
  const num = Number(value);
  const normalCap = term.startsWith('S/') ? summerMax : regularMax;
  if (num > normalCap) {
    for (const [k, v] of Object.entries(next)) {
      const otherNormal = k.startsWith('S/') ? summerMax : regularMax;
      if (k !== term && v > otherNormal) delete next[k];
    }
  }
  next[term] = num;
  return next;
}

/** Toggle a single term as the student's graduating term (up to 30 regular / 18 summer credits). */
export function applyGraduatingTerm(
  limits: TermLimits,
  term: string,
  graduating: boolean,
  regularMax = 22,
  summerMax = 9,
  graduatingRegularMax = 30,
  graduatingSummerMax = 18,
): TermLimits {
  const summer = term.startsWith('S/');
  const normalCap = summer ? summerMax : regularMax;
  const gradCap = summer ? graduatingSummerMax : graduatingRegularMax;
  const current = limits[term];
  if (graduating) {
    const targetLimit = current !== undefined && current > normalCap ? Math.min(gradCap, current) : gradCap;
    return changeTermLimit(limits, term, String(targetLimit), regularMax, summerMax);
  }
  if (current !== undefined && current > normalCap) {
    return changeTermLimit(limits, term, '', regularMax, summerMax);
  }
  return { ...limits };
}

export const termLimitsEqual = (a: TermLimits, b: TermLimits) =>
  Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(term => a[term] === b[term]);

/** Rebase only local edits onto a newer saved map, preserving changes to other terms. */
export function mergeTermLimitDraft(previousSaved: TermLimits, draft: TermLimits, saved: TermLimits): TermLimits {
  const merged = { ...saved };
  for (const term of new Set([...Object.keys(previousSaved), ...Object.keys(draft)])) {
    if (previousSaved[term] === draft[term]) continue;
    if (draft[term] === undefined) delete merged[term];
    else merged[term] = draft[term];
  }
  return merged;
}
