import { courseName } from "./courseNames.ts";

export type CourseSelectOption = {
  code: string;
  name_th: string;
  name_en?: string | null;
  tag?: string | null;
};

/** Normalize course code queries so "ram 1211" or "RAM-1211" matches "RAM1211". */
export function normalizeCourseQueryCode(value: string): string {
  return value.normalize("NFKC").replace(/[\s-]+/g, "").toUpperCase();
}

const haystackCache = new WeakMap<CourseSelectOption, string>();
function normalizedNames(course: CourseSelectOption): string {
  let cached = haystackCache.get(course);
  if (cached === undefined) {
    cached = `${course.name_th} ${course.name_en ?? ""}`.normalize("NFKC").toLocaleLowerCase();
    haystackCache.set(course, cached);
  }
  return cached;
}

/** Display label for a course option, avoiding duplicate code when no title is known. */
export function courseSelectLabel(course: CourseSelectOption, lang: string): string {
  const title = courseName(course, lang).trim();
  const base = title && title !== course.code ? `${course.code} ${title}` : course.code;
  return course.tag ? `${base} (${course.tag})` : base;
}

/**
 * Filter and rank courses by code (ignoring spaces/hyphens) or Thai/English name.
 * Current-term courses are prioritized first when browsing and ranked above non-current matches.
 */
export function filterCourseOptions<T extends CourseSelectOption>(
  courses: readonly T[],
  query: string,
  currentCodes?: ReadonlySet<string>,
): T[] {
  const words = query.normalize("NFKC").trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const codeQuery = normalizeCourseQueryCode(query);
  const isCurrent = (code: string) => Boolean(currentCodes?.has(code));

  if (words.length === 0) {
    return [...courses].sort(
      (a, b) => Number(isCurrent(b.code)) - Number(isCurrent(a.code)) || a.code.localeCompare(b.code),
    );
  }

  const score = (course: T): number => {
    const normCode = normalizeCourseQueryCode(course.code);
    if (codeQuery && normCode === codeQuery) return 0;
    if (codeQuery && normCode.startsWith(codeQuery)) return 1;
    return isCurrent(course.code) ? 2 : 3;
  };

  return courses
    .filter((course) => {
      if (codeQuery && normalizeCourseQueryCode(course.code).includes(codeQuery)) return true;
      const names = normalizedNames(course);
      return words.every((word) => names.includes(word));
    })
    .sort(
      (a, b) =>
        score(a) - score(b) ||
        Number(isCurrent(b.code)) - Number(isCurrent(a.code)) ||
        a.code.localeCompare(b.code),
    );
}
