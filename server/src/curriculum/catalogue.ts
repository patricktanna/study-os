import type { DB } from '../db.js';
import { allocate } from './requirements.js';
import { cachedCurriculumCatalogue, curriculumState, profileEntryYear, regionalOfferedCodes } from './service.js';

/** Catalogue membership uses the same resolved leaves and campus filters as degree progress. */
export function curriculumCatalogue(db: DB, userId: string, programmeId?: string) {
  const state = curriculumState(db, userId, programmeId);
  if (!state || (programmeId && state.programme.id !== programmeId)) return null;
  const selKeys = Object.keys(state.selections).sort();
  const selKey = selKeys.map(k => `${k}=${state.selections[k]}`).join('&');
  const key = `${state.programme.id}:${state.programme.cohort.entryFrom}:${state.programme.cohort.entryTo ?? ''}:${state.track?.id ?? ''}:${profileEntryYear(state.profile) ?? ''}:${state.cohortSupported ? 1 : 0}:${state.programme.campus}:${selKey}`;
  return cachedCurriculumCatalogue(db, key, () => {
    const regionalCodes = state.programme.campus === 'regional'
      ? new Set(regionalOfferedCodes(db))
      : undefined;
    const progress = state.cohortSupported && state.resolved
      ? allocate(state.resolved, new Set(), state.courses, regionalCodes) : null;
    const groups = (progress?.groups ?? []).map(({ id, name_th, name_en, category }) => ({ id, name_th, name_en, category }));
    // allocate() orders compulsory and narrow groups before minor/free alternatives.
    const membershipByCode = new Map<string, typeof groups>();
    for (const group of progress?.groups ?? []) for (const code of group.allowed) {
      const memberships = membershipByCode.get(code) ?? [];
      memberships.push({ id: group.id, name_th: group.name_th, name_en: group.name_en, category: group.category });
      membershipByCode.set(code, memberships);
    }
    const courses = state.courseRows.flatMap(course => {
      const memberships = membershipByCode.get(course.code) ?? [];
      if (!memberships.length) return [];
      const primary = memberships[0];
      return [{ ...course, category: primary.category, choose_group: null,
        group_id: primary.id, group_name_th: primary.name_th, group_name_en: primary.name_en,
        curriculum_groups: memberships }];
    }).sort((a, b) => a.code.localeCompare(b.code));
    return { groups, courses };
  });
}
