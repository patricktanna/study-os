type NamedCourse = { name_th?: string | null; name_en?: string | null };
/** A missing verified translation must never hide the available official course title. */
export function courseName(course: NamedCourse, lang: string): string {
  return lang === 'en' ? course.name_en || course.name_th || '' : course.name_th || course.name_en || '';
}
