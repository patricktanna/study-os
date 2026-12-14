/** Published choice counts. These warnings describe degree credit, never registration permission. */
export type ChoiceQuotaGroup = {
  id: string; name_th: string; name_en: string; maxCourses: number;
  limitCredits: number | null; codes: string[]; passedCodes: string[];
};
export type ChoiceQuotaWarning = ChoiceQuotaGroup & { selectedCodes: string[]; alreadyPassedCodes: string[]; excessCourses: number };
export function choiceQuotaWarnings(groups: readonly ChoiceQuotaGroup[], selected: ReadonlySet<string>): ChoiceQuotaWarning[] {
  return groups.flatMap(group => {
    if (!Number.isInteger(group.maxCourses) || group.maxCourses < 1) return [];
    const members = new Set(group.codes);
    const passed = [...new Set(group.passedCodes)].filter(code => members.has(code));
    const selectedCodes = [...selected].filter(code => members.has(code));
    const newCodes = selectedCodes.filter(code => !passed.includes(code));
    const excessCourses = Math.min(newCodes.length, Math.max(0, passed.length + newCodes.length - group.maxCourses));
    return excessCourses ? [{ ...group, selectedCodes, alreadyPassedCodes: passed, excessCourses }] : [];
  });
}
export type CreditAllocation = {
  passed: { registered: number; applied: number; excess: number };
  current: { registered: number; applied: number; excess: number };
  excess: { code: string | null; credits: number; phase: 'passed' | 'current'; category: string; group: string | null; reason: 'GROUP_QUOTA' | 'CATEGORY_QUOTA' | 'FREE_EXCLUDED' }[];
};
