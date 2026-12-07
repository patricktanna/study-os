export type TermLimits = Record<string, number>;
export type PlannedTermLoad = { term: string; max: number; credits: number; items: unknown[] };

export const termOrder = (term: string) => {
  const [kind, year] = term.split('/');
  return Number(year) * 3 + (kind === '1' ? 0 : kind === '2' ? 1 : 2);
};
const termAt = (order: number) => `${['1', '2', 'S'][order % 3]}/${Math.floor(order / 3)}`;

/** Include gaps and saved overrides even when a shorter plan has no course card for them. */
export function termLoadRows(terms: PlannedTermLoad[], limits: TermLimits, currentTerm: string, summers: boolean) {
  const start = termOrder(currentTerm);
  const future = [...terms.map(t => t.term), ...Object.keys(limits)].filter(t => termOrder(t) >= start);
  const end = Math.min(start + 48, Math.max(start, ...future.map(termOrder)));
  const planned = new Map(terms.map(t => [t.term, t]));
  return Array.from({ length: end - start + 1 }, (_, i) => termAt(start + i))
    .filter(term => !term.startsWith('S/') || summers || Object.hasOwn(limits, term) || term === currentTerm)
    .map(term => ({ term, planned: planned.get(term), summer: term.startsWith('S/'), customized: Object.hasOwn(limits, term) }));
}

/** An empty menu value restores the default; zero is a saved skipped summer.
 * Only one regular term may exceed `regularMax` (graduating-term special approval);
 * raising another term above `regularMax` resets any previous graduating-term override. */
export function changeTermLimit(limits: TermLimits, term: string, value: string, regularMax = 22): TermLimits {
  const next = { ...limits };
  if (value === '') {
    delete next[term];
    return next;
  }
  const num = Number(value);
  if (!term.startsWith('S/') && num > regularMax) {
    for (const [k, v] of Object.entries(next)) {
      if (k !== term && !k.startsWith('S/') && v > regularMax) delete next[k];
    }
  }
  next[term] = num;
  return next;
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
