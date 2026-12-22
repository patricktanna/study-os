import type { CourseDefinition, CurriculumProgram, CurriculumTrack, MinorDefinition, Requirement, CourseRule, CourseFilter } from './types.js';
import { codesSatisfying, conflictCodesFor } from '../courseEquivalencies.js';

export type Choices = Record<string, string>;
export type ChoicePrompt = { id: string; name_th: string; name_en: string; options: { id: string; name_th: string; name_en: string }[]; selected: string | null };
export type Resolved = { leaves: Requirement[]; choices: ChoicePrompt[]; pending: Requirement[]; rules: CourseRule[] };
export function ruleAppliesToRequirements(rule: CourseRule, resolved: Resolved): boolean {
  return !rule.whenRequirement || resolved.leaves.some(r => r.id === rule.whenRequirement || r.id.startsWith(rule.whenRequirement + '/'));
}
export const creditsOf = (codes: Iterable<string>, courses: Map<string, CourseDefinition>) => {
  let total = 0;
  for (const c of codes) total += courses.get(c)?.credits ?? 0;
  return total;
};
export function matchesFilter(code: string, f: CourseFilter): boolean {
  const level = Number(code.slice(3));
  return (!f.prefixes?.length || f.prefixes.some(p => code.startsWith(p))) &&
    (f.minLevel === undefined || level >= f.minLevel) && (f.maxLevel === undefined || level <= f.maxLevel) && !f.exclude?.includes(code);
}
type CourseIndex = { size: number; active: CourseDefinition[]; byPrefix3: Map<string, CourseDefinition[]> };
const courseIndexes = new WeakMap<Map<string, CourseDefinition>, CourseIndex>();
function courseIndexFor(courses: Map<string, CourseDefinition>): CourseIndex {
  const cached = courseIndexes.get(courses);
  if (cached && cached.size === courses.size) return cached;
  const active: CourseDefinition[] = [];
  const byPrefix3 = new Map<string, CourseDefinition[]>();
  for (const course of courses.values()) {
    if (course.catalogueOnly) continue;
    active.push(course);
    const p3 = course.code.slice(0, 3);
    let bucket = byPrefix3.get(p3);
    if (!bucket) { bucket = []; byPrefix3.set(p3, bucket); }
    bucket.push(course);
  }
  const index = { size: courses.size, active, byPrefix3 };
  courseIndexes.set(courses, index);
  return index;
}
export function allowedCodes(r: Requirement, courses: Map<string, CourseDefinition>, regionalCodes?: Set<string>): string[] {
  const filter = r.filter;
  const creditFilter = filter?.credits;
  // Explicit handbook lists establish degree eligibility, including courses passed
  // before the current offering archive. Scheduling checks availability separately.
  if (r.codes) {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const c of r.codes) {
      if (seen.has(c)) continue;
      seen.add(c);
      const course = courses.get(c);
      if (!course) continue;
      if (filter && !matchesFilter(c, filter)) continue;
      if (creditFilter && !creditFilter.includes(course.credits)) continue;
      out.push(c);
    }
    return out;
  }
  const index = courseIndexFor(courses);
  const out: string[] = [];
  if (filter?.prefixes?.length && filter.prefixes.every(p => p.length >= 3)) {
    const seenPrefixes = new Set<string>();
    for (const p of filter.prefixes) {
      const p3 = p.slice(0, 3);
      if (seenPrefixes.has(p3)) continue;
      seenPrefixes.add(p3);
      const bucket = index.byPrefix3.get(p3);
      if (!bucket) continue;
      for (const course of bucket) {
        const c = course.code;
        if (regionalCodes && !regionalCodes.has(c)) continue;
        if (!matchesFilter(c, filter)) continue;
        if (creditFilter && !creditFilter.includes(course.credits)) continue;
        out.push(c);
      }
    }
    return out;
  }
  for (const course of index.active) {
    const c = course.code;
    if (regionalCodes && !regionalCodes.has(c)) continue;
    if (filter && !matchesFilter(c, filter)) continue;
    if (creditFilter && !creditFilter.includes(course.credits)) continue;
    out.push(c);
  }
  return out;
}
const fixedCodes = (rs: Requirement[], selections: Choices): string[] => rs.flatMap(r => r.kind === 'required' ? r.codes ?? [] : r.kind === 'all' ? fixedCodes(r.children ?? [], selections) : r.kind === 'select' ? fixedCodes(r.options?.find(o => o.id === selections[r.id])?.requirements ?? [], selections) : []);
const sum = (rs: Requirement[]) => rs.reduce((n, r) => n + r.credits, 0);

// An undecided route can still have a known category breakdown. Only expose it
// when every route agrees; a minor's published size can differ from its floor.
function categoryCredits(rs: Requirement[]): Map<Requirement['category'], number> | null {
  const result = new Map<Requirement['category'], number>();
  for (const r of rs) {
    let parts: Map<Requirement['category'], number> | null;
    if (r.kind === 'minor') return null;
    if (r.kind === 'all') parts = categoryCredits(r.children ?? []);
    else if (r.kind === 'select') {
      const options = (r.options ?? []).map(o => categoryCredits(o.requirements));
      parts = options[0] ?? null;
      if (!parts || options.some(option => !option || option.size !== parts!.size || [...parts!].some(([category, credits]) => option.get(category) !== credits))) return null;
    } else parts = new Map([[r.category, r.credits]]);
    if (!parts || [...parts.values()].reduce((n, credits) => n + credits, 0) !== r.credits) return null;
    for (const [category, credits] of parts) result.set(category, (result.get(category) ?? 0) + credits);
  }
  return result;
}

/** Resolve only choices the student made. An unchosen minor is a question, not a guessed subject. */
export function resolveRequirements(programme: CurriculumProgram, track: CurriculumTrack, selections: Choices, minors: MinorDefinition[], courses: Map<string, CourseDefinition>): Resolved {
  const out: Resolved = { leaves: [], choices: [], pending: [], rules: [...track.rules] };
  const homeFixed = new Set(fixedCodes(track.requirements, selections));
  const minorRequirementsFor = (m: MinorDefinition) => m.homeMajorOverrides?.find(o => o.allCompulsoryCodes.every(c => homeFixed.has(c)))?.requirements ?? m.requirements;
  const avoidsCompulsoryOverlap = (r: Requirement): boolean => {
    if (r.kind === 'required') return !(r.codes ?? []).some(c => homeFixed.has(c));
    if (r.kind === 'all') return (r.children ?? []).every(avoidsCompulsoryOverlap);
    if (r.kind === 'select') return (r.options ?? []).some(o => o.requirements.every(avoidsCompulsoryOverlap));
    if (r.kind === 'pool') {
      const available = allowedCodes(r,courses).filter(c => !homeFixed.has(c));
      return creditsOf(available,courses) >= r.credits && available.length >= (r.minCourses ?? 0);
    }
    return true;
  };

  const scope = (r: Requirement, prefix: string): Requirement => ({ ...r, id: `${prefix}/${r.id}`, children: r.children?.map(c => scope(c, prefix)), options: r.options?.map(o => ({ ...o, requirements: o.requirements.map(c => scope(c, prefix)) })) });
  function visit(r: Requirement): void {
    if (r.kind === 'all') { for (const child of r.children ?? []) visit(child); return; }
    if (r.kind === 'select') {
      const options = r.options ?? [], id = selections[r.id];
      const selected = options.find(o => o.id === id);
      out.choices.push({ id: r.id, name_th: r.name_th, name_en: r.name_en, options: options.map(({ id, name_th, name_en }) => ({ id, name_th, name_en })), selected: selected?.id ?? null });
      if (!selected) {
        const breakdown = categoryCredits([r]);
        if (breakdown && breakdown.size > 1) {
          const categoryNames: Record<Requirement['category'], [string, string]> = {
            GE: ['วิชาศึกษาทั่วไป', 'General education'], CORE: ['วิชาแกน', 'Core courses'],
            PROFESSIONAL: ['วิชาชีพ', 'Professional courses'], MAJOR_REQ: ['วิชาเอกบังคับ', 'Required major courses'],
            MAJOR_ELEC: ['วิชาเอกเลือก', 'Major electives'], MINOR: ['วิชาโท', 'Minor courses'],
            FACULTY_ELEC: ['วิชาเลือกของคณะ', 'Faculty electives'], FREE: ['วิชาเลือกเสรี', 'Free electives'], NON_CREDIT: ['กิจกรรมไม่นับหน่วยกิต', 'Non-credit requirements'],
          };
          for (const [category, credits] of breakdown) out.pending.push({
            id: `${r.id}/pending-category-${category}`, kind: 'pool', codes: [],
            name_th: `${categoryNames[category][0]} — ${r.name_th}`, name_en: `${categoryNames[category][1]} — ${r.name_en}`, category, credits,
          });
        } else out.pending.push(r);
      } else selected.requirements.forEach(visit);
      return;
    }
    if (r.kind === 'minor') {
      const options = minors.filter(m => m.campuses.includes(programme.campus) && (!r.allowedMinorIds || r.allowedMinorIds.includes(m.id)) && !r.excludedMinorIds?.includes(m.id) && !m.excludedProgramIds?.includes(programme.id) && (!m.allowedFacultyIds || m.allowedFacultyIds.includes(programme.facultyId)) && !m.excludedFacultyIds?.includes(programme.facultyId) && (!!m.overlapSubstitution || minorRequirementsFor(m).every(avoidsCompulsoryOverlap)));
      const selected = options.find(m => m.id === selections[r.id]);
      out.choices.push({ id: r.id, name_th: r.name_th, name_en: r.name_en, options: options.map(({ id, name_th, name_en }) => ({ id, name_th, name_en })), selected: selected?.id ?? null });
      if (!selected) { out.pending.push(r); return; }
      const minorRequirements = minorRequirementsFor(selected);
      let replacements = 0;
      const transform = (x: Requirement): Requirement => {
        const describe = (node: Requirement): Requirement => {
          const generic = node.name_th === 'วิชาโท';
          const th = generic ? node.kind === 'required' ? 'วิชาบังคับ' : 'วิชาเลือก' : node.name_th;
          const en = generic ? node.kind === 'required' ? 'Required courses' : 'Elective courses' : node.name_en;
          return { ...node, name_th: `วิชาโท${selected.name_th.replace(/^วิชาโท\s*/, '')} — ${th}`, name_en: `${selected.name_en} minor — ${en}`,
            children: node.children?.map(describe), options: node.options?.map(o => ({ ...o, requirements: o.requirements.map(describe) })) };
        };
        const y = describe(scope(x, `${r.id}/${selected.id}`));
        const replace = (node: Requirement): Requirement => {
          if (node.kind === 'required' && selected.overlapSubstitution) {
            const overlap = (node.codes ?? []).filter(c => homeFixed.has(c));
            const cr = creditsOf(overlap, courses); replacements += cr;
            return { ...node, category: 'MINOR', codes: node.codes?.filter(c => !homeFixed.has(c)), credits: Math.max(0, node.credits - cr) };
          }
          if (node.kind === 'pool' && selected.overlapSubstitution) {
            const available = allowedCodes(node, courses).filter(c => !homeFixed.has(c));
            const availableCredits = creditsOf(available, courses);
            const shortfall = Math.max(0, node.credits - availableCredits);
            if (shortfall > 0) {
              replacements += shortfall;
              return { ...node, category: 'MINOR', codes: available, credits: node.credits - shortfall,
                minCourses: node.minCourses === undefined ? undefined : Math.min(node.minCourses, available.length),
                maxCourses: node.maxCourses === undefined ? undefined : Math.min(node.maxCourses, available.length) };
            }
          }
          return { ...node, category: 'MINOR', children: node.children?.map(replace), options: node.options?.map(o => ({ ...o, requirements: o.requirements.map(replace) })) };
        };
        return replace({ ...y, category: 'MINOR' });
      };
      minorRequirements.map(transform).forEach(visit);
      const topUp = Math.max(0, r.credits - sum(minorRequirements));
      const extra = (id: string, credits: number, rule: MinorDefinition['topUp']) => {
        if (!credits) return;
        if (!rule) { out.pending.push({ ...r, id, credits }); return; }
        visit({ id, name_th: `${r.name_th} — วิชาเพิ่มเติมในสาขาเดียวกัน`, name_en: `${r.name_en} — same-field additional credits`, category: 'MINOR', credits, kind: 'pool', ...rule });
      };
      extra(`${r.id}/replacement`, replacements, selected.overlapSubstitution);
      extra(`${r.id}/top-up`, topUp, selected.topUp);
      out.rules.push(...(selected.rules ?? []));
      return;
    }
    out.leaves.push(r);
  }
  track.requirements.forEach(visit);
  out.rules = out.rules.filter(rule => ruleAppliesToRequirements(rule, out));
  return out;
}
export type RequirementProgress = { id: string; name_th: string; name_en: string; category: string; kind: 'required' | 'pool'; required: number; earned: number; allocatedCredits: number; exemptCredits?: number; codes: string[]; missingCodes: string[]; satisfiedBy?: Record<string, string>; complete: boolean; remainingCourses: number; allowed: string[] };
type AllocationMetadata = {
  courses: Map<string, CourseDefinition>;
  regionalCodes?: Set<string>;
  eligibility: Map<string, string[]>;
  sortedEligibility: Map<string, string[]>;
  eligibilityRank: Map<string, Map<string, number>>;
  ordered: Requirement[];
  scarcity: Map<string, number>;
};
// A plan reuses the same immutable requirements/catalogue for every tentative course.
// Only catalogue-derived metadata is cached; passed courses and allocations are always recomputed.
const allocationMetadata = new WeakMap<Resolved, AllocationMetadata>();
function metadataFor(resolved: Resolved, courses: Map<string, CourseDefinition>, regionalCodes?: Set<string>): AllocationMetadata {
  const cached = allocationMetadata.get(resolved);
  if (cached?.courses === courses && cached.regionalCodes === regionalCodes) return cached;
  const eligibility = new Map(resolved.leaves.map(r => [r.id, allowedCodes(r, courses, regionalCodes)]));
  const rank = (r: Requirement) => r.kind === 'required' ? 0 : r.category === 'FREE' ? 3 : r.category === 'MINOR' ? 1 : 2;
  const ordered = [...resolved.leaves].sort((a, b) => rank(a) - rank(b) || eligibility.get(a.id)!.length - eligibility.get(b.id)!.length);
  const scarcity = new Map<string, number>();
  for (const codes of eligibility.values()) for (const code of codes) scarcity.set(code, (scarcity.get(code) ?? 0) + 1);
  const sortedEligibility = new Map<string, string[]>();
  const eligibilityRank = new Map<string, Map<string, number>>();
  for (const r of ordered) {
    const codes = eligibility.get(r.id)!;
    const sorted = [...codes].sort((a, b) => (scarcity.get(a) ?? 0) - (scarcity.get(b) ?? 0) || courses.get(b)!.credits - courses.get(a)!.credits || a.localeCompare(b));
    sortedEligibility.set(r.id, sorted);
    const rankMap = new Map<string, number>();
    for (let idx = 0; idx < sorted.length; idx++) rankMap.set(sorted[idx], idx);
    eligibilityRank.set(r.id, rankMap);
  }
  const result = { courses, regionalCodes, eligibility, sortedEligibility, eligibilityRank, ordered, scarcity };
  allocationMetadata.set(resolved, result);
  return result;
}

/** Each passed course is consumed once. Compulsory and narrow pools take priority over free electives. Category-level credit exemptions apply to remaining unfilled credits in that category without fabricating prerequisite course passes. */
export function allocate(resolved: Resolved, done: Set<string>, courses: Map<string, CourseDefinition>, regionalCodes?: Set<string>, exemptions?: Record<string, number>): { groups: RequirementProgress[]; used: Set<string>; unallocated: string[]; complete: boolean; credits: number; remaining: number } {
  const { eligibility, sortedEligibility, eligibilityRank, ordered } = metadataFor(resolved, courses, regionalCodes);
  const assignments: string[][] = ordered.map(() => []);
  const assignedCreditTotals = new Array<number>(ordered.length).fill(0);
  const owner = new Map<string, number>();
  const credit = (code: string) => courses.get(code)!.credits;
  const equivTargets = ordered.map(() => new Map<string, string>());
  const available = ordered.map((r, i) => {
    if (done.size === 0) return [];
    const sorted = sortedEligibility.get(r.id)!;
    let exact: string[];
    if (sorted.length <= done.size * 4) {
      exact = sorted.filter(c => done.has(c));
    } else {
      const rankMap = eligibilityRank.get(r.id)!;
      const matched: string[] = [];
      for (const c of done) if (rankMap.has(c)) matched.push(c);
      matched.sort((a, b) => rankMap.get(a)! - rankMap.get(b)!);
      exact = matched;
    }
    if (r.kind !== 'required' && r.codes === undefined && (r.category === 'FREE' || r.category === 'MINOR')) {
      // Allow already-completed or credit-transferred catalogueOnly courses (e.g., pre-2565 GE
      // courses such as SOC1003 transferred from Pre-degree into a 2565+ degree) to fill open
      // FREE or prefix-filtered MINOR pools when they satisfy the pool's campus/credit/exclusion
      // filters, while keeping them out of allowedCodes() so 2565+ curricula never suggest them
      // as unpassed options.
      const matchedSet = new Set(exact);
      const extra: string[] = [];
      for (const c of done) {
        if (matchedSet.has(c)) continue;
        const course = courses.get(c);
        if (!course) continue;
        if (regionalCodes && !regionalCodes.has(c)) continue;
        if (r.filter && !matchesFilter(c, r.filter)) continue;
        if (r.filter?.credits && !r.filter.credits.includes(course.credits)) continue;
        extra.push(c);
      }
      if (extra.length) {
        extra.sort((a, b) => a.localeCompare(b));
        exact = [...exact, ...extra];
      }
      if (r.category === 'FREE') return exact;
    }
    const seenInGroup = new Set(exact);
    const equivs: string[] = [];
    for (const reqCode of sorted) {
      if (done.has(reqCode)) continue;
      for (const candidate of codesSatisfying(reqCode)) {
        if (candidate === reqCode || !done.has(candidate) || seenInGroup.has(candidate)) continue;
        if (!courses.has(candidate) || r.filter?.exclude?.includes(candidate)) continue;
        seenInGroup.add(candidate);
        equivTargets[i].set(candidate, reqCode);
        equivs.push(candidate);
      }
    }
    return equivs.length ? [...exact, ...equivs] : exact;
  });
  const conflictsOwned = (code: string) => conflictCodesFor(code).some(c => owner.has(c));
  const assignedCredits = (i: number) => assignedCreditTotals[i];
  const full = (i: number) => ordered[i].kind === 'required'
    ? (ordered[i].codes ?? []).every(c => codesSatisfying(c).some(cand => assignments[i].includes(cand)))
    : assignedCreditTotals[i] >= ordered[i].credits && assignments[i].length >= (ordered[i].minCourses ?? 0);
  const fits = (i: number, code: string) => (ordered[i].maxCourses === undefined || assignments[i].length < ordered[i].maxCourses!) &&
    (ordered[i].maxCredits === undefined || assignedCreditTotals[i] + credit(code) <= ordered[i].maxCredits!);
  const candidatesFor = (i: number) => [...available[i].filter(c => !conflictsOwned(c)), ...available[i].filter(c => owner.has(c))];
  const add = (i: number, code: string) => { assignments[i].push(code); assignedCreditTotals[i] += credit(code); owner.set(code, i); };
  const remove = (i: number, code: string) => {
    const idx = assignments[i].indexOf(code);
    if (idx !== -1) { assignments[i].splice(idx, 1); assignedCreditTotals[i] -= credit(code); }
    owner.delete(code);
  };
  // Reserve compulsory courses first; all later repairs move only elective allocations.
  for (let i = 0; i < ordered.length; i++) {
    for (const code of available[i]) {
      if (conflictsOwned(code)) continue;
      if (ordered[i].kind !== 'required' && full(i)) break;
      if (!fits(i, code)) continue;
      add(i, code);
    }
  }
  // Whole-course augmenting paths recover valid allocations missed by a greedy pass.
  // Unlike a fractional credit flow, a2/4/6-credit course can never be split across groups.
  let repairBudget = 20000;
  const restore = (snapshot: string[][]) => {
    owner.clear();
    snapshot.forEach((codes, i) => {
      assignments[i] = [...codes];
      let sumCr = 0;
      for (const c of codes) { owner.set(c, i); sumCr += credit(c); }
      assignedCreditTotals[i] = sumCr;
    });
  };
  const repair = (i: number, targetCredits: number, targetCount: number, protectedGroups: Set<number>, seen: Set<string>): boolean => {
    if (assignedCredits(i) >= targetCredits && assignments[i].length >= targetCount) return true;
    if (--repairBudget < 0) return false;
    const state = `${i}|${targetCredits}|${targetCount}|${assignments.map(cs=>[...cs].sort().join(',')).join(';')}`;
    if (seen.has(state)) return false;
    seen.add(state);
    for (const code of candidatesFor(i)) {
      if (assignments[i].includes(code)) continue;
      const previousOwner = owner.get(code);
      if (previousOwner !== undefined && (ordered[previousOwner].kind === 'required' || protectedGroups.has(previousOwner))) continue;
      const removals: string[][] = fits(i,code) ? [[]] : assignments[i].map(c => [c]);
      if (!fits(i,code) && assignments[i].length > 1) removals.push([...assignments[i]]);
      for (const removed of removals) {
        const snapshot = assignments.map(cs=>[...cs]);
        const priorCredits = previousOwner === undefined ? 0 : Math.min(assignedCredits(previousOwner), ordered[previousOwner].credits);
        const priorCount = previousOwner === undefined ? 0 : Math.min(assignments[previousOwner].length, ordered[previousOwner].minCourses ?? 0);
        removed.forEach(c=>remove(i,c));
        if (!fits(i,code)) { restore(snapshot); continue; }
        if (previousOwner !== undefined) remove(previousOwner,code);
        if (conflictsOwned(code)) { restore(snapshot); continue; }
        add(i,code);
        const protectedNext = new Set([...protectedGroups,i]);
        const donorRestored = previousOwner === undefined || repair(previousOwner,priorCredits,priorCount,protectedNext,seen);
        if (donorRestored && repair(i,targetCredits,targetCount,protectedGroups,seen)) return true;
        restore(snapshot);
      }
    }
    return false;
  };
  for (let i=0;i<ordered.length;i++) {
    if (ordered[i].kind === 'required' || full(i)) continue;
    repair(i,ordered[i].credits,ordered[i].minCourses ?? 0,new Set(),new Set());
  }
  const used = new Set(owner.keys());
  const remainingExemption = new Map<string, number>(Object.entries(exemptions ?? {}).filter(([, cr]) => cr > 0));
  const groups: RequirementProgress[] = ordered.map((r,i) => {
    const picked=assignments[i], courseEarned=assignedCredits(i);
    const satisfiedBy: Record<string, string> = {};
    const missingCodes = r.kind === 'required' ? (r.codes ?? []).filter(req => {
      if (picked.includes(req)) return false;
      const match = codesSatisfying(req).find(c => c !== req && picked.includes(c));
      if (match) { satisfiedBy[req] = match; return false; }
      return true;
    }) : [];
    if (r.kind !== 'required') {
      for (const c of picked) {
        const target = equivTargets[i].get(c);
        if (target && !picked.includes(target)) satisfiedBy[target] = c;
      }
    }
    const baseEarned = Math.min(courseEarned, r.credits);
    const availExempt = remainingExemption.get(r.category) ?? 0;
    const exemptUsed = availExempt > 0 && baseEarned < r.credits ? Math.min(availExempt, r.credits - baseEarned) : 0;
    if (exemptUsed > 0) remainingExemption.set(r.category, availExempt - exemptUsed);
    const earned = baseEarned + exemptUsed;
    const complete = r.kind === 'required'
      ? (missingCodes.length === 0 || (exemptUsed > 0 && earned >= r.credits))
      : earned >= r.credits && (exemptUsed > 0 || picked.length >= (r.minCourses ?? 0));
    const remainingCourses = complete ? 0 : Math.max(0, (r.minCourses ?? 0) - picked.length);
    return { id:r.id,name_th:r.name_th,name_en:r.name_en,category:r.category,kind:r.kind === 'required' ? 'required' : 'pool',required:r.credits,earned,allocatedCredits:courseEarned,...(exemptUsed > 0 ? { exemptCredits: exemptUsed } : {}),codes:picked,missingCodes:complete ? [] : missingCodes,...(Object.keys(satisfiedBy).length ? { satisfiedBy } : {}),complete,remainingCourses,allowed:eligibility.get(r.id)! };
  });
  for (const r of resolved.pending) {
    const availExempt = remainingExemption.get(r.category) ?? 0;
    const exemptUsed = availExempt > 0 && r.credits > 0 ? Math.min(availExempt, r.credits) : 0;
    if (exemptUsed > 0) remainingExemption.set(r.category, availExempt - exemptUsed);
    groups.push({ id: r.id, name_th: r.name_th, name_en: r.name_en, category: r.category, kind: r.kind === 'required' ? 'required' : 'pool', required: r.credits, earned: exemptUsed, allocatedCredits: 0, ...(exemptUsed > 0 ? { exemptCredits: exemptUsed } : {}), codes: [], missingCodes: [], complete: exemptUsed >= r.credits && r.credits > 0, remainingCourses: exemptUsed >= r.credits ? 0 : (r.minCourses ?? 0), allowed: [] });
  }
  return { groups, used, unallocated: [...done].filter(c => !used.has(c)), complete: groups.every(g => g.complete), credits: groups.reduce((n, g) => n + g.earned, 0), remaining: groups.reduce((n, g) => n + Math.max(0, g.required - g.earned), 0) };
}
