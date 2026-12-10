/**
 * A course can have recordings from an older term (numbered 1, 2, 3…) and this term's on-demand
 * recordings. Where both exist, or a course has several sections this term, this term's are
 * numbered 101, 102… for the first section, 201, 202… for the second (importOnDemandLectures.ts).
 */
export const TERM_BASE = 100;

export function lectureParts(no: number): { section: number; n: number } | null {
  return no >= TERM_BASE ? { section: Math.floor(no / TERM_BASE), n: no % TERM_BASE } : null;
}

export interface LectureLabelContext {
  multiSection?: boolean;
  hasCurrentTerm?: boolean;
}

/**
 * Derive display context from all lecture numbers in a course so:
 * - older-term lectures (< 100) are labeled "Previous term" when current-term lectures (>= 100) also exist, and
 * - section 1 is explicitly labeled "section 1" when another section is also present.
 */
export function lectureLabelContext(nos: readonly number[]): LectureLabelContext {
  let hasCurrentTerm = false;
  const sections = new Set<number>();
  for (const no of nos) {
    const p = lectureParts(no);
    if (p) {
      hasCurrentTerm = true;
      sections.add(p.section);
    }
  }
  return {
    multiSection: sections.size > 1 || [...sections].some((s) => s > 1),
    hasCurrentTerm,
  };
}

export function partitionLectures<T extends { no: number }>(lectures: readonly T[]): {
  currentTerm: T[];
  previousTerm: T[];
} {
  const currentTerm: T[] = [];
  const previousTerm: T[] = [];
  for (const lecture of lectures) {
    if (lectureParts(lecture.no) !== null) currentTerm.push(lecture);
    else previousTerm.push(lecture);
  }
  return { currentTerm, previousTerm };
}

export function lectureLabel(
  t: (key: string, vars?: Record<string, string | number>) => string,
  no: number,
  ctx?: LectureLabelContext,
): string {
  const p = lectureParts(no);
  if (!p) return t(ctx?.hasCurrentTerm ? "lib.lectureNoPrevious" : "lib.lectureNo", { n: no });
  if (p.section === 1 && !ctx?.multiSection) return t("lib.lectureNoTerm", { n: p.n });
  return t("lib.lectureNoTermSection", { n: p.n, s: p.section });
}
