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

export type ExamDateFilter = {
  /** Keep only courses whose final exam is on or after this ISO date ("YYYY-MM-DD"). */
  examFrom: string;
  /** Exclude courses whose final exam falls on any of these ISO dates ("YYYY-MM-DD"). */
  excludedDates: ReadonlySet<string>;
};

export function hasActiveExamDateFilter(filter: ExamDateFilter): boolean {
  return filter.examFrom.trim().length > 0 || filter.excludedDates.size > 0;
}

/**
 * Filter current-term options by earliest exam date and/or excluded exam dates,
 * while keeping already-picked and pending-retake courses visible so students can still untick or manage them.
 */
export function optionMatchesExamDateFilter(
  option: { code: string; exam_date?: string | null },
  filter: ExamDateFilter,
  state: {
    picked: ReadonlySet<string>;
    pendingRetakes: ReadonlySet<string>;
  },
): boolean {
  if (!hasActiveExamDateFilter(filter)) return true;
  if (state.picked.has(option.code) || state.pendingRetakes.has(option.code)) return true;
  return isExamDateWithinFilter(option.exam_date, filter);
}

/** True when a course's own exam_date satisfies the active exam-date filter (ignoring picked/retake bypass). */
export function isExamDateWithinFilter(examDate: string | null | undefined, filter: ExamDateFilter): boolean {
  if (!hasActiveExamDateFilter(filter)) return true;
  const from = filter.examFrom.trim();
  if (from && (!examDate || examDate < from)) return false;
  if (examDate && filter.excludedDates.has(examDate)) return false;
  return true;
}
