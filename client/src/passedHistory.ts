/** Local draft helpers shared by the past-course picker and its tests. */
export type HistoryCourse = {
  code: string;
  name_th: string;
  name_en: string | null;
  credits: number | null;
  recommended?: boolean;
  equivalent_codes?: string[];
};
export type HistoryRecord = { code: string; term: string | null };
export type HistoryTerm = { id: string; academicYear: number; term: "1" | "2" | "S" };

export function normalizeCourseCode(value: string): string {
  return value.normalize("NFKC").replace(/\s+/g, "").toUpperCase();
}

const haystackCache = new WeakMap<HistoryCourse, string>();
function normalizedNames(course: HistoryCourse): string {
  let cached = haystackCache.get(course);
  if (cached === undefined) {
    cached = `${course.name_th} ${course.name_en ?? ""}`.normalize("NFKC").toLocaleLowerCase();
    haystackCache.set(course, cached);
  }
  return cached;
}

/** Code search ignores spaces; names can be searched in either language. */
export function findHistoryCourses<T extends HistoryCourse>(courses: T[], query: string, picked: ReadonlySet<string>): T[] {
  const words = query.normalize("NFKC").trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const codeQuery = normalizeCourseCode(query);
  const score = (course: T) => {
    if (codeQuery && course.code === codeQuery) return 0;
    if (codeQuery && course.code.startsWith(codeQuery)) return 1;
    if (codeQuery && course.equivalent_codes?.some(eq => eq === codeQuery)) return 2;
    return course.recommended ? 3 : 4;
  };
  return courses.filter(course => {
    if (words.length === 0) return true;
    if (course.code.includes(codeQuery)) return true;
    if (codeQuery.length >= 3 && course.equivalent_codes?.some(eq => eq.includes(codeQuery))) return true;
    const names = normalizedNames(course);
    return words.every(word => names.includes(word));
  }).sort((a, b) => score(a) - score(b) || (words.length ? 0 : Number(picked.has(a.code)) - Number(picked.has(b.code))) || a.code.localeCompare(b.code));
}

/** Re-adding a course must never overwrite its previously selected term. */
export function addHistoryCourse(records: HistoryRecord[], code: string, term: string | null): HistoryRecord[] {
  const normalized = normalizeCourseCode(code);
  return records.some(record => record.code === normalized) ? records : [...records, { code: normalized, term }];
}

export function historySignature(records: HistoryRecord[]): string {
  return JSON.stringify(records.map(({ code, term }) => [code, term]).sort((a, b) => a[0]!.localeCompare(b[0]!)));
}

export function historyCredits(records: HistoryRecord[], courses: ReadonlyMap<string, HistoryCourse>): { credits: number; unknown: number } {
  return records.reduce((sum, record) => {
    const credits = courses.get(record.code)?.credits;
    return credits === null || credits === undefined
      ? { ...sum, unknown: sum.unknown + 1 }
      : { ...sum, credits: sum.credits + credits };
  }, { credits: 0, unknown: 0 });
}

/** An academic year's summer follows term 2, even when it falls in the next calendar year. */
export function historyTermOrder(term: string | null): number {
  if (!term) return Number.POSITIVE_INFINITY;
  const match = /^([12S])\/(\d{2}|\d{4})$/.exec(term);
  const year = match ? Number(match[2]) + (match[2].length === 2 ? 2500 : 0) : 0;
  return match ? year * 3 + (match[1] === "S" ? 2 : Number(match[1]) - 1) : -1;
}

export function groupHistory(records: HistoryRecord[]): { term: string | null; records: HistoryRecord[] }[] {
  const groups = new Map<string | null, HistoryRecord[]>();
  for (const record of records) groups.set(record.term, [...(groups.get(record.term) ?? []), record]);
  return [...groups].sort(([a], [b]) => historyTermOrder(b) - historyTermOrder(a)).map(([term, items]) => ({
    term, records: [...items].sort((a, b) => a.code.localeCompare(b.code)),
  }));
}

export function historyTermLabel(term: string | null, lang: string): string {
  if (!term) return lang === "th" ? "ยังไม่ระบุภาคเรียน" : "Term not recorded";
  const match = /^([12S])\/(\d{2}|\d{4})$/.exec(term);
  if (!match) return term;
  const semester = match[1] === "S" ? (lang === "th" ? "ภาคฤดูร้อน" : "Summer") : (lang === "th" ? `ภาค ${match[1]}` : `Term ${match[1]}`);
  const year = Number(match[2]) + (match[2].length === 2 ? 2500 : 0);
  return `${semester} · ${year}`;
}

/** The server supplies terms; older existing terms may only be retained for their original courses. */
export function termsForHistoryEdit(terms: HistoryTerm[], currentTerm: string, original: HistoryRecord[], codes: string[] = []): HistoryTerm[] {
  const current = historyTermOrder(currentTerm);
  const firstYear = Math.floor(current / 3) - 7;
  return terms.filter(term => {
    if (historyTermOrder(term.id) >= current) return false;
    if (term.academicYear >= firstYear) return true;
    return codes.length > 0 && codes.every(code => original.some(record => record.code === code && record.term === term.id));
  });
}

export type LockedPassesSummary = {
  records: HistoryRecord[];
  credits: number;
  unknown: number;
  allCurrent: boolean;
  groupTitle: string;
  groupSubtitle: string;
  footerHint: string;
};

/** Summarize current/future-term passes managed under Degree -> Grades -> Results so they stay visible in PassedPicker. */
export function summarizeLockedPasses(
  entries: readonly { code: string; term_id: string }[],
  currentTerm: string,
  courses: ReadonlyMap<string, HistoryCourse>,
  lang: "th" | "en",
): LockedPassesSummary | null {
  if (entries.length === 0) return null;
  const records: HistoryRecord[] = [...entries]
    .map(entry => ({ code: entry.code, term: entry.term_id }))
    .sort((a, b) => historyTermOrder(b.term) - historyTermOrder(a.term) || a.code.localeCompare(b.code));
  const { credits, unknown } = historyCredits(records, courses);
  const allCurrent = records.every(record => record.term === currentTerm);
  const count = records.length;
  const showCredits = credits > 0 || unknown === 0;
  const creditSuffix = showCredits
    ? (lang === "th" ? ` (${credits} หน่วยกิต)` : ` (${credits} ${credits === 1 ? "credit" : "credits"})`)
    : "";
  const countLabel = lang === "th"
    ? `${count} วิชา${showCredits ? ` · ${credits} หน่วยกิต` : ""}`
    : `${count} ${count === 1 ? "course" : "courses"}${showCredits ? ` · ${credits} ${credits === 1 ? "credit" : "credits"}` : ""}`;
  return {
    records,
    credits,
    unknown,
    allCurrent,
    groupTitle: allCurrent
      ? (lang === "th" ? `ผ่านในเทอมนี้ (${currentTerm})` : `Passed this term (${currentTerm})`)
      : (lang === "th" ? "ผ่านในเทอมนี้หรือเทอมถัดไป" : "Current or later term passes"),
    groupSubtitle: lang === "th"
      ? `${countLabel} · นับเป็นวิชาที่ผ่านแล้ว · แก้ไขได้ที่ ปริญญา → เกรด → ผลการเรียน`
      : `${countLabel} · Counted as passed · Edit under Degree → Grades → Results`,
    footerHint: lang === "th"
      ? `และอีก ${count} วิชา${creditSuffix} ที่ทำเครื่องหมายผ่านใน${allCurrent ? `เทอมนี้ (${currentTerm})` : "เทอมนี้หรือเทอมถัดไป"} (แก้ไขได้ที่ ปริญญา → เกรด → ผลการเรียน)`
      : `Plus ${count} ${count === 1 ? "course" : "courses"}${creditSuffix} marked passed in ${allCurrent ? `this term (${currentTerm})` : "the current or a later term"} (edit under Degree → Grades → Results).`,
  };
}
