/**
 * A course can have recordings from an older term (numbered 1, 2, 3…) and this term's on-demand
 * recordings. Where both exist, or a course has several sections this term, this term's are
 * numbered 101, 102… for the first section, 201, 202… for the second (importOnDemandLectures.ts).
 */
export const TERM_BASE = 100;

export function lectureParts(no: number): { section: number; n: number } | null {
  return no >= TERM_BASE ? { section: Math.floor(no / TERM_BASE), n: no % TERM_BASE } : null;
}

export function lectureLabel(t: (key: string, vars?: Record<string, string | number>) => string, no: number): string {
  const p = lectureParts(no);
  if (!p) return t("lib.lectureNo", { n: no });
  return p.section === 1 ? t("lib.lectureNoTerm", { n: p.n }) : t("lib.lectureNoTermSection", { n: p.n, s: p.section });
}
