type SearchableCourse = { code: string; name_th: string; name_en?: string | null };

/** Accept codes copied from a handbook, while preserving spaces in name searches. */
export function courseMatchesQuery(course: SearchableCourse, query: string): boolean {
  const q = query.trim().toLowerCase();
  return !q || course.code.toLowerCase().includes(q.replace(/\s+/g, '')) ||
    course.name_th.toLowerCase().includes(q) || (course.name_en ?? '').toLowerCase().includes(q);
}

/** Keep both draft additions and removals; drop a course just recorded as passed. */
export function reconcileCourseDraft(picked: ReadonlySet<string>, available: ReadonlySet<string>): Set<string> {
  return new Set([...picked].filter(code => available.has(code)));
}

/** React portal events bubble to the parent editor even from a separate dialog. */
export const isBackdropClick = (event: { target: unknown; currentTarget: unknown }) => event.target === event.currentTarget;

/**
 * Hide already-passed courses by default so the picker stays focused on remaining courses,
 * while keeping currently picked courses, pending retakes, explicit searches, and toggled-on views visible.
 */
export function isTermOptionVisible(
  option: { code: string; already_passed?: boolean },
  state: {
    query: string;
    showPassed: boolean;
    picked: ReadonlySet<string>;
    pendingRetakes: ReadonlySet<string>;
  },
): boolean {
  if (!option.already_passed) return true;
  if (state.query.trim().length > 0) return true;
  if (state.showPassed) return true;
  return state.picked.has(option.code) || state.pendingRetakes.has(option.code);
}
