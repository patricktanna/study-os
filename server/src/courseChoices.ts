import type { DB } from './db.js';
import { passedCourses } from './results.js';
import { curriculumState } from './curriculum/service.js';
import { allowedCodes } from './curriculum/requirements.js';

export type CourseChoiceGroup = {
  id: string; name_th: string; name_en: string;
  maxCourses: number; limitCredits: number | null;
  codes: string[]; passedCodes: string[];
};

/** Source-defined count limits, independent of the picker’s unsaved selection.
 * These are warnings about allocation, not bans on registering another course.
 */
export function courseChoiceGroups(db: DB, userId: string): CourseChoiceGroup[] {
  const passed = new Set(passedCourses(db, userId));
  const state = curriculumState(db, userId);
  if (state) {
    if (!state.cohortSupported || !state.resolved) return [];
    const regional = state.programme.campus === 'regional'
      ? new Set((db.prepare('SELECT DISTINCT course_code FROM regional_term_offerings').all() as { course_code: string }[]).map(row => row.course_code)) : undefined;
    return state.resolved.leaves.flatMap(group => {
      // Free electives are a fallback allocation pool. Counting every eligible code here
      // would warn that required/GE courses already filling their own groups exceed FREE.
      // Actual excess free credits are reported by the allocator after saving.
      if (group.kind === 'required' || group.category === 'FREE' || group.maxCourses === undefined) return [];
      const codes = allowedCodes(group, state.courses, regional).sort();
      if (codes.length <= group.maxCourses) return [];
      const credits = codes.map(code => state.courses.get(code)!.credits);
      return [{ id: group.id, name_th: group.name_th, name_en: group.name_en,
        maxCourses: group.maxCourses, limitCredits: group.maxCredits
          ?? (credits.every(value => value === credits[0]) ? credits[0] * group.maxCourses : null),
        codes, passedCodes: codes.filter(code => passed.has(code)) }];
    });
  }
  const rows = db.prepare(`SELECT c.code, c.credits, g.id, g.choose AS maxCourses
    FROM user_profiles p JOIN program_courses pc ON pc.program_id=p.program_id
    JOIN courses c ON c.code=pc.course_code JOIN course_groups g ON g.id=c.choose_group
    WHERE p.user_id=? AND pc.category='GE' ORDER BY g.id,c.code`).all(userId) as { code: string; credits: number; id: string; maxCourses: number }[];
  const groups = new Map<string, typeof rows>();
  for (const row of rows) groups.set(row.id, [...(groups.get(row.id) ?? []), row]);
  return [...groups.values()].filter(group => group.length > group[0].maxCourses).map(group => {
    const codes = group.map(row => row.code), first = group[0];
    return { id: first.id, name_th: 'กลุ่มวิชาเลือกศึกษาทั่วไป', name_en: 'General education choice group',
      maxCourses: first.maxCourses,
      limitCredits: group.every(row => row.credits === first.credits) ? first.credits * first.maxCourses : null,
      codes, passedCodes: codes.filter(code => passed.has(code)) };
  });
}
