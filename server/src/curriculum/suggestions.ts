import { allowedCodes, type Resolved } from './requirements.js';
import type { CourseDefinition } from './types.js';

/** A preference among equally valid free electives, never a degree-eligibility rule. */
export function freeElectiveRank(resolved: Resolved, courses: Map<string, CourseDefinition>) {
  const prefixes = (categories: string[]) => new Set(resolved.leaves
    .filter(r => categories.includes(r.category))
    .flatMap(r => allowedCodes(r, courses).map(code => code.slice(0, 3))));
  const major = prefixes(['MAJOR_REQ', 'MAJOR_ELEC']);
  const minor = prefixes(['MINOR']);
  const generalSkills = new Set(['ENG', 'ENL', 'ENS', 'THA']);
  const business = new Set(['ACC', 'FIN', 'MKT', 'MGT', 'HRM', 'BUS', 'INB', 'IBS']);
  return (code: string) => {
    const prefix = code.slice(0, 3);
    return major.has(prefix) ? 0 : minor.has(prefix) ? 1 : generalSkills.has(prefix) ? 2 : prefix === 'RAM' ? 5 : business.has(prefix) ? 4 : 3;
  };
}
