import { nextTerm, parseTerm, termIndex, termCreditLimit, CREDIT_LIMITS } from '../trail.js';
import { reservedAfterTerm } from '../termPlans.js';
import type { CourseDefinition, CourseRule, CurriculumProgram, CurriculumTrack, MinorDefinition, RuleExpression, Requirement } from './types.js';
import { allocate, creditsOf, resolveRequirements, ruleAppliesToRequirements, type Choices, type Resolved } from './requirements.js';
import { freeElectiveRank } from './suggestions.js';
import { finalYearPlanningPolicy, finalYearPlanningReason } from '../planningStage.js';
import { createStagePolicy, stageContext, isSeniorApproval, type StageContext } from './stagePolicy.js';
import { conflictCodesFor, findEquivalentInSet, hasEquivalentInSet, satisfiedTargetsFor } from '../courseEquivalencies.js';

export type CurriculumInput = {
  programme: CurriculumProgram; track: CurriculumTrack; courses: CourseDefinition[]; minors: MinorDefinition[];
  selections: Choices; approvals: string[]; preferences: string[];
  passed: string[]; current: string[]; registered: string[];
  /** Actual entry academic year; used for scheduling guidance, never inferred from the target date. */
  entryYear?:number|null;
  currentTerm: string; firstTerm: string; targetTerm: string; summers: boolean; maxPerTerm: number;
  termLimits?: Record<string, number>;
  termPlans?: Record<string, string[]>;
  published?: { term: string; offered: string[]; exams: Record<string, string> };
  publishedTerms?: Record<string, { term: string; offered: string[]; exams: Record<string, string> }>;
  history: Record<string, string[]>;
  regionalCodes?: string[];
  exemptions?: Record<string, number>;
};
export type Eligibility = { eligible: boolean; reasons: string[]; conditions: string[] };
export type RuleContext = {
  passed: Set<string>; concurrent: Set<string>;
  /** Actual registration history plus earlier planned terms; never this term's proposed courses. */
  registered: Set<string>; approvals: Set<string>;
  courses: Map<string, CourseDefinition>; resolved: Resolved; future: boolean;
  /** Present only during automatic planning; omitted for official registration validation. */
  planningStage?:StageContext;
};
const withoutCoursesCache = new WeakMap<Resolved, WeakMap<Map<string, CourseDefinition>, Map<string, Resolved>>>();
function withoutCourses(resolved: Resolved, except: string[], courses: Map<string, CourseDefinition>): Resolved {
  let byCourses = withoutCoursesCache.get(resolved);
  if (!byCourses) { byCourses = new WeakMap(); withoutCoursesCache.set(resolved, byCourses); }
  let byKey = byCourses.get(courses);
  if (!byKey) { byKey = new Map(); byCourses.set(courses, byKey); }
  const key = except.join('\0');
  let hit = byKey.get(key);
  if (hit) return hit;
  const exceptSet = new Set(except);
  hit = {
    ...resolved,
    leaves: resolved.leaves.map(r => r.kind !== 'required' ? r : {
      ...r,
      credits: Math.max(0, r.credits - creditsOf((r.codes ?? []).filter(c => exceptSet.has(c)), courses)),
      codes: r.codes?.filter(c => !exceptSet.has(c)),
    }),
  };
  byKey.set(key, hit);
  return hit;
}
function expression(e: RuleExpression, c: RuleContext, simultaneous = false): Eligibility {
  const result = (eligible: boolean, reason = ''): Eligibility => ({ eligible, reasons: eligible ? [] : [reason], conditions: [] });
  if ('concurrent' in e) return expression(e.concurrent, c, true);
  if ('course' in e) return result(hasEquivalentInSet(e.course, c.passed) || (simultaneous && hasEquivalentInSet(e.course, c.concurrent)), e.course);
  if ('earnedCredits' in e) return result(creditsOf(c.passed, c.courses) >= e.earnedCredits, `ต้องผ่านอย่างน้อย ${e.earnedCredits} หน่วยกิต`);
  if ('registeredCredits' in e) {
    const r = e.registeredCredits;
    const cs = [...c.registered].filter(code => (!r.codes || satisfiedTargetsFor(code).some(t => r.codes!.includes(t))) && (!r.prefixes || r.prefixes.some(p => code.startsWith(p))));
    return result(creditsOf(cs, c.courses) >= r.credits, `ต้องมีประวัติลงทะเบียน ${r.credits} หน่วยกิต${r.prefixes ? ' (' + r.prefixes.join(', ') + ')' : ''}`);
  }
  if ('approval' in e) {
    if (c.approvals.has(e.approval.id)) return result(true);
    const eligible=c.future&&(!isSeniorApproval(e.approval)||c.planningStage?.standing.eligible===true);
    return { eligible, reasons: eligible ? [] : [e.approval.name_th], conditions: [e.approval.name_th] };
  }
  if ('curriculumCompleteExcept' in e) return result(allocate(withoutCourses(c.resolved, e.curriculumCompleteExcept, c.courses), c.passed, c.courses).complete, 'ต้องผ่านวิชาอื่นตามหลักสูตรก่อนฝึกปฏิบัติ');
  const rs = 'all' in e ? e.all.map(x => expression(x, c, simultaneous)) : 'any' in e ? e.any.map(x => expression(x, c, simultaneous)) : e.atLeast.of.map(x => expression(x, c, simultaneous));
  const count = 'all' in e ? rs.length : 'any' in e ? 1 : e.atLeast.count;
  const pass = rs.filter(x => x.eligible).sort((a,b) => a.conditions.length - b.conditions.length);
  return { eligible: pass.length >= count, reasons: pass.length >= count ? [] : rs.flatMap(x => x.reasons), conditions: pass.length >= count ? pass.slice(0,count).flatMap(x => x.conditions) : [] };
}
const rulesByCodeCache = new WeakMap<CourseRule[], Map<string, CourseRule[]>>();
function rulesByCodeFor(rules: CourseRule[]): Map<string, CourseRule[]> {
  let cached = rulesByCodeCache.get(rules);
  if (cached) return cached;
  cached = new Map<string, CourseRule[]>();
  for (const r of rules) {
    let list = cached.get(r.code);
    if (!list) { list = []; cached.set(r.code, list); }
    list.push(r);
  }
  rulesByCodeCache.set(rules, cached);
  return cached;
}
export function checkEligibility(code: string, rules: CourseRule[], context: RuleContext, term: string): Eligibility {
  const stage = context.planningStage;
  const isLate = !!stage?.lateCourses.has(code) && !stage.confirmedOverrides.has(code);
  const codeRules = rulesByCodeFor(rules).get(code);
  if (!isLate && !codeRules) return { eligible: true, reasons: [], conditions: [] };
  const results: Eligibility[] = [];
  if (isLate && !stage!.standing.eligible) results.push({ eligible: false, reasons: [finalYearPlanningReason(stage!.standing.minimumEarnedCredits)], conditions: [] });
  if (isLate && (stage!.remainingEarlier.get(code)?.length ?? 0) > 0) results.push({ eligible: false, reasons: [`แผนจะจัดหลังวิชาบังคับจากชั้นปีก่อนหน้า: ${stage!.remainingEarlier.get(code)!.join(', ')}`], conditions: [] });
  if (codeRules) for (const r of codeRules) {
    if (!ruleAppliesToRequirements(r, context.resolved)) continue;
    if (r.blockedReason) results.push({ eligible: false, reasons: [r.blockedReason.th], conditions: [] });
    if (r.prerequisite) results.push(expression(r.prerequisite, context));
    if (r.corequisite) results.push(expression(r.corequisite, context, true));
    if (r.consent) results.push(expression({ approval: r.consent }, context));
    if (r.subjectCredits) {
      const s = r.subjectCredits;
      const codes = [...context.passed].filter(c => (!s.codes || satisfiedTargetsFor(c).some(t => s.codes!.includes(t))) && (!s.prefixes || s.prefixes.some(p => c.startsWith(p))));
      const enough = creditsOf(codes, context.courses) >= s.credits;
      results.push({ eligible: enough, reasons: enough ? [] : [`ต้องผ่านวิชาในกลุ่มที่กำหนด ${s.credits} หน่วยกิต`], conditions: [] });
    }
    if (r.offeredTerms && !r.offeredTerms.includes(parseTerm(term).kind)) results.push({ eligible: false, reasons: ['ไม่ใช่ภาคเรียนที่หลักสูตรกำหนด'], conditions: [] });
    if (r.finalTermOnly) {
      const done = new Set([...context.passed, ...context.concurrent, code]);
      const complete = allocate(context.resolved, done, context.courses).complete;
      results.push({ eligible: complete, reasons: complete ? [] : ['เรียนได้ในภาคสุดท้ายตามเงื่อนไขหลักสูตร'], conditions: [] });
    }
  }
  if (!results.length) return { eligible: true, reasons: [], conditions: [] };
  return { eligible: results.every(r => r.eligible), reasons: [...new Set(results.flatMap(r => r.reasons))], conditions: [...new Set(results.flatMap(r => r.conditions))] };
}
function referenced(e?: RuleExpression): string[] {
  if (!e) return [];
  if ('concurrent' in e) return referenced(e.concurrent);
  if ('course' in e) return [e.course];
  if ('all' in e) return e.all.flatMap(referenced);
  if ('any' in e) return e.any.flatMap(referenced);
  if ('atLeast' in e) return e.atLeast.of.flatMap(referenced);
  return [];
}
export type CurriculumItem = { type: 'course'|'choice'|'free'; code: string | null; credits: number; category: string; label?: string; alternatives?: string[]; offered: number | null; of: number; confirmed?: boolean; conditions?: string[]; warnings?: string[]; requirementId?: string; extra?: boolean };
export function buildCurriculumTrail(input: CurriculumInput) {
  const original = buildCurriculumTrailOnce(input);
  const load = (plan: typeof original) => plan.terms.reduce((sum, term) => sum + term.credits, 0);
  if (!original.finishTerm || load(original)<=original.credits.left) return original;
  const pinnedCodes = Object.values(input.termPlans ?? {}).flat();
  const protectedCodes = new Set([...input.passed, ...input.current, ...input.registered, ...input.preferences, ...pinnedCodes]);
  const originalItems = new Map(original.terms.flatMap(term => term.items.flatMap(item => item.code ? [[item.code, item] as const] : [])));
  const { courses, resolved, regional, policy } = prepareTrailContext(input);
  let completed = new Set([...input.passed,...input.current,...originalItems.keys()]);
  const allocation = allocate(resolved,completed,courses,regional,input.exemptions);
  const overfilled = allocation.groups.filter(group=>group.allocatedCredits>group.required&&resolved.leaves.find(leaf=>leaf.id===group.id)?.kind!=='required').flatMap(group=>group.codes);
  const candidates = [...new Set([...original.extraCourses,...overfilled])].filter(code=>!protectedCodes.has(code)&&originalItems.has(code))
    .sort((a,b)=>(courses.get(a)?.credits??0)-(courses.get(b)?.credits??0)||a.localeCompare(b));
  const removable = new Set<string>();
  for(const code of candidates){
    const without=new Set([...completed].filter(c=>c!==code));
    if(allocate(resolved,without,courses,regional,input.exemptions).complete){removable.add(code);completed=without;}
  }
  if (!removable.size) return original;
  const retained = new Set([...originalItems.keys(), ...protectedCodes].filter(code => !removable.has(code)));
  // A spare-credit filler can be unnecessary for the degree yet prop up a later
  // accumulated-credit gate at its original date. Try one complete rebuild using
  // only the retained courses, allowing that gate to move later. The ordinary
  // planner still enforces prerequisites, offerings, exams and every term limit.
  // There is no recursive search and no change to actual records or preferences.
  const repaired = buildCurriculumTrailOnce({ ...input, courses: input.courses.filter(course => retained.has(course.code)) });
  const repairedCodes = new Set(repaired.terms.flatMap(term => term.items.flatMap(item => item.code ? [item.code] : [])));
  if (!repaired.finishTerm || repaired.unplaced.length || load(repaired) >= load(original)
    || Object.keys(original.credits).some(key => original.credits[key as keyof typeof original.credits] !== repaired.credits[key as keyof typeof repaired.credits])
    || [...protectedCodes].some(code => originalItems.has(code) && !repairedCodes.has(code))
    || [...repairedCodes].some(code => !originalItems.has(code))) return original;
  // Recheck against the full catalogue, including existing current registrations
  // which are deliberately omitted from the suggested items. Moving a course
  // must not introduce an approval condition the original plan did not need.
  const passed = new Set([...input.passed,...(input.firstTerm === input.currentTerm ? [] : input.current)]);
  const registered = new Set([...input.registered,...passed]);
  if (input.firstTerm===input.currentTerm && input.current.length) {
    const concurrent=new Set([...input.current,...(repaired.terms.find(term=>term.term===input.currentTerm)?.items??[]).flatMap(item=>item.code?[item.code]:[])]);
    const context:RuleContext={passed,registered,concurrent,approvals:new Set(input.approvals),courses,resolved,future:false};
    if(input.current.some(code=>!checkEligibility(code,resolved.rules,context,input.currentTerm).eligible))return original;
  }
  for (const term of repaired.terms) {
    if (termIndex(term.term)>termIndex(input.currentTerm)) for (const code of input.current) { passed.add(code);registered.add(code); }
    const concurrent = new Set([...(term.term===input.currentTerm?input.current:[]),...term.items.flatMap(item=>item.code?[item.code]:[])]);
    const context: RuleContext = {passed,registered,concurrent,approvals:new Set(input.approvals),courses,resolved,future:term.term!==input.currentTerm,planningStage:stageContext(policy,passed,resolved,courses,term.term,regional,input.exemptions)};
    for (const code of concurrent) {
      const check = checkEligibility(code,resolved.rules,input.current.includes(code)?{...context,planningStage:undefined}:context,term.term);
      if (!check.eligible || check.conditions.some(condition=>!originalItems.get(code)?.conditions?.includes(condition))) return original;
    }
    for (const code of concurrent) { passed.add(code);registered.add(code); }
  }
  if (!allocate(resolved,passed,courses,regional,input.exemptions).complete) return original;
  // The restricted catalogue is private to the repair: keep the full published
  // choices and group metadata in the response and in each course's alternatives.
  for (const term of repaired.terms) for (const item of term.items) if (item.code) item.alternatives = originalItems.get(item.code)?.alternatives;
  return { ...repaired, groups: original.groups, choices: original.choices, unallocatedPassed: original.unallocatedPassed, mandatorySummer: original.mandatorySummer };
}

type PreparedTrailContext = {
  programme: CurriculumProgram;
  track: CurriculumTrack;
  minors: MinorDefinition[];
  entryYear: number | null | undefined;
  regionalCodes: string[] | undefined;
  courses: Map<string, CourseDefinition>;
  regional: Set<string> | undefined;
  resolved: Resolved;
  policy: ReturnType<typeof createStagePolicy>;
  freeRank: (code: string) => number;
};
const PREPARED_VARIANTS_MAX = 64;
const preparedTrailCache = new WeakMap<CourseDefinition[], Map<string, PreparedTrailContext>>();
function prepareTrailContext(input: CurriculumInput): PreparedTrailContext {
  let byVariant = preparedTrailCache.get(input.courses);
  const selKeys = Object.keys(input.selections).sort();
  const selKey = selKeys.map(k => `${k}=${input.selections[k]}`).join('&');
  const appKey = input.approvals.length ? [...input.approvals].sort().join(',') : '';
  const variantKey = `${input.programme.id}|${input.track.id}|${input.entryYear ?? ''}|${selKey}|${appKey}`;
  const cached = byVariant?.get(variantKey);
  if (
    cached &&
    cached.programme === input.programme &&
    cached.track === input.track &&
    cached.minors === input.minors &&
    cached.entryYear === input.entryYear &&
    cached.regionalCodes === input.regionalCodes
  ) {
    return cached;
  }
  const courses = new Map(input.courses.map(c => [c.code, c]));
  const regional = input.regionalCodes ? new Set(input.regionalCodes) : undefined;
  const resolved = resolveRequirements(input.programme, input.track, input.selections, input.minors, courses);
  const policy = createStagePolicy(input, resolved, courses);
  const freeRank = freeElectiveRank(resolved, courses);
  const prepared: PreparedTrailContext = {
    programme: input.programme,
    track: input.track,
    minors: input.minors,
    entryYear: input.entryYear,
    regionalCodes: input.regionalCodes,
    courses,
    regional,
    resolved,
    policy,
    freeRank,
  };
  if (!byVariant) {
    byVariant = new Map();
    preparedTrailCache.set(input.courses, byVariant);
  }
  if (byVariant.size >= PREPARED_VARIANTS_MAX) {
    const oldest = byVariant.keys().next().value;
    if (oldest !== undefined) byVariant.delete(oldest);
  }
  byVariant.set(variantKey, prepared);
  return prepared;
}

function buildCurriculumTrailOnce(input: CurriculumInput) {
  const { courses, regional, resolved, policy, freeRank } = prepareTrailContext(input);
  const passed = new Set(input.passed), current = new Set(input.current.filter(c => !passed.has(c)));
  const actual = allocate(resolved, passed, courses, regional, input.exemptions);
  const expected = allocate(resolved, new Set([...passed,...current]), courses, regional, input.exemptions);
  const approvals = new Set(input.approvals);
  const preference = new Set(input.preferences);
  const leavesById = new Map(resolved.leaves.map(r => [r.id, r]));
  const rulesByCode = rulesByCodeFor(resolved.rules);
  const coreqRulesByCode = new Map<string, CourseRule[]>();
  const summerRuleCodes = new Set<string>();
  const blockedCodes = new Set<string>();
  for (const r of resolved.rules) {
    if (r.corequisite) {
      let list = coreqRulesByCode.get(r.code);
      if (!list) { list = []; coreqRulesByCode.set(r.code, list); }
      list.push(r);
    }
    if (r.offeredTerms?.includes('S')) summerRuleCodes.add(r.code);
    if (r.blockedReason) blockedCodes.add(r.code);
  }
  const publishedMap = new Map<string, { term: string; offered: string[]; exams: Record<string, string>; offeredSet: Set<string> }>();
  if (input.publishedTerms) {
    for (const [t, p] of Object.entries(input.publishedTerms)) {
      if (t !== input.currentTerm) publishedMap.set(t, { ...p, offeredSet: new Set(p.offered) });
    }
  }
  if (input.published) publishedMap.set(input.published.term, { ...input.published, offeredSet: new Set(input.published.offered) });
  const publishedFor = (t: string) => publishedMap.get(t);
  const plan = input.track.plan;
  // Resolve parent plan slots through the student's active option, including scoped minor leaves.
  const descendants = new Map<string, Set<string>>();
  const collect = (r: Requirement): Set<string> => {
    const children = r.kind === 'all' ? r.children ?? [] : r.kind === 'select' ? r.options?.find(o => o.id === input.selections[r.id])?.requirements ?? [] : [];
    const ids = new Set([r.id, ...children.flatMap(c => [...collect(c)])]);
    descendants.set(r.id, ids); return ids;
  };
  input.track.requirements.forEach(collect);
  const descendantLists = new Map<string, string[]>();
  for (const [k, s] of descendants) descendantLists.set(k, [...s]);
  const inGroupCache = new Map<string, boolean>();
  const inGroup = (parent: string, leaf: string): boolean => {
    const key = `${parent}\0${leaf}`;
    let hit = inGroupCache.get(key);
    if (hit !== undefined) return hit;
    const list = descendantLists.get(parent);
    hit = list ? list.some(id => leaf === id || leaf.startsWith(id + '/')) : (leaf === parent || leaf.startsWith(parent + '/'));
    inGroupCache.set(key, hit);
    return hit;
  };
  const codeRankMap = new Map<string, number>();
  const planReqEntries: { requirementId: string; rank: number }[] = [];
  for (const p of plan) {
    const r = p.year * 3 + (p.semester === 'S' ? 2 : Number(p.semester) - 1);
    if (p.code && !codeRankMap.has(p.code)) codeRankMap.set(p.code, r);
    if (p.requirementId) planReqEntries.push({ requirementId: p.requirementId, rank: r });
  }
  const groupRankCache = new Map<string, number>();
  const groupRankOf = (id?: string): number => {
    if (!id) return 99;
    let hit = groupRankCache.get(id);
    if (hit !== undefined) return hit;
    hit = 99;
    for (const p of planReqEntries) {
      if (inGroup(p.requirementId, id)) { hit = p.rank; break; }
    }
    groupRankCache.set(id, hit);
    return hit;
  };
  const nonFreeGroupCodes = new Set(expected.groups.filter(g => g.category !== 'FREE').flatMap(g => g.allowed));
  const rankOf = (code: string, id?: string, isFree = false): number => (!isFree || !nonFreeGroupCodes.has(code) ? codeRankMap.get(code) : undefined) ?? groupRankOf(id);
  const recommendedSummer = new Set(plan.filter(p => p.semester === 'S' && p.code).map(p => p.code!));
  const summerOnly = new Set(resolved.rules.filter(r => (r.plannedTerms ?? r.offeredTerms)?.length === 1 && (r.plannedTerms ?? r.offeredTerms)![0] === 'S').map(r => r.code));
  const summerPlacement = new Set([...summerOnly, ...(input.summers ? recommendedSummer : [])]);
  const summerPools = plan.filter(p => p.semester === 'S' && p.requirementId).reduce<Record<string, number>>((a, p) => { a[p.requirementId!] = (a[p.requirementId!] ?? 0) + (p.credits ?? 0); return a; }, {});
  const summerPoolEntries = Object.entries(summerPools);
  const allowedSetByGroup = new Map<string, Set<string>>();
  const summerPoolCodes = new Set<string>();
  for (const g of expected.groups) {
    allowedSetByGroup.set(g.id, new Set(g.allowed));
    if (summerPoolEntries.some(([parent]) => inGroup(parent, g.id))) {
      for (const c of g.allowed) summerPoolCodes.add(c);
    }
  }
  const dependencyCodes = new Set<string>();
  const mandatory = resolved.leaves.filter(r => r.kind === 'required').flatMap(r => r.codes ?? []);
  const knownInRequirements = new Set(expected.groups.flatMap(g => g.allowed));
  const passedAndCurrent = new Set([...passed, ...current]);
  const initialRegisteredSet = new Set(input.registered);
  const expressionCourses = (e?: RuleExpression): string[] => {
    if (!e) return [];
    if ('concurrent' in e) return expressionCourses(e.concurrent);
    if ('course' in e) return courses.has(e.course) ? [e.course] : [];
    if ('all' in e) return e.all.flatMap(expressionCourses);
    if ('any' in e || 'atLeast' in e) {
      const variants = ('any' in e ? e.any : e.atLeast.of).map(x => ({ codes: expressionCourses(x), satisfied: expression(x, { passed: passedAndCurrent, concurrent: new Set(), registered: initialRegisteredSet, approvals, courses, resolved, future: false }).eligible }));
      const score = (cs: string[]) => cs.length === 0 ? 100000 : cs.reduce((n, c) => n + (hasEquivalentInSet(c, passed) || hasEquivalentInSet(c, current) ? 0 : blockedCodes.has(c) ? 10000 : knownInRequirements.has(c) ? 1 : 10) + (courses.get(c)?.credits ?? 100), 0);
      variants.sort((a, b) => (a.satisfied ? -1 : score(a.codes)) - (b.satisfied ? -1 : score(b.codes)));
      return variants.slice(0, 'any' in e ? 1 : e.atLeast.count).flatMap(v => v.satisfied ? [] : v.codes);
    }
    return [];
  };
  const visitDependency = (code: string, seen = new Set<string>(), bucket = dependencyCodes) => {
    if (seen.has(code) || hasEquivalentInSet(code, passed) || hasEquivalentInSet(code, current)) return;
    seen.add(code);
    for (const rule of rulesByCode.get(code) ?? []) for (const c of [...expressionCourses(rule.prerequisite), ...expressionCourses(rule.corequisite)]) {
      bucket.add(c); visitDependency(c, seen, bucket);
    }
  };
  const activeManualTerms = Object.entries(input.termPlans ?? {})
    .filter(([t, codes]) => codes.length > 0 && t !== input.currentTerm && (input.summers || parseTerm(t).kind !== 'S'));
  const activePinnedCodes = activeManualTerms.flatMap(([, codes]) => codes);
  [...mandatory, ...input.preferences.filter(c => knownInRequirements.has(c)), ...activePinnedCodes].forEach(c => visitDependency(c));
  // Some compulsory choice pools need the same preparatory course whichever option is chosen
  // (Economics theory: ECO2121 or ECO2122 both require ECO1123). Reserve that preparation early
  // so it can count in a legal free-elective slot, without expanding every optional/free course.
  for (const group of expected.groups.filter(g => !g.complete && g.category !== 'FREE' && leavesById.get(g.id)?.kind === 'pool')) {
    let shared: Set<string> | undefined;
    for (const code of group.allowed) {
      const dependencies = new Set<string>(); visitDependency(code, new Set(), dependencies);
      shared = shared === undefined ? dependencies : new Set([...shared].filter(c => dependencies.has(c)));
      if (!shared.size) break;
    }
    for (const code of shared ?? []) { dependencyCodes.add(code); visitDependency(code); }
  }
  const freeRankCache = new Map<string, number>();
  const cachedFreeRank = (code: string): number => {
    let r = freeRankCache.get(code);
    if (r === undefined) { r = freeRank(code); freeRankCache.set(code, r); }
    return r;
  };
  const compareCodesInGroup = (groupId: string, isFree: boolean) => (a: string, b: string) =>
    (Number(dependencyCodes.has(b)) - Number(dependencyCodes.has(a))) ||
    (Number(preference.has(b)) - Number(preference.has(a))) ||
    (rankOf(a, groupId, isFree) - rankOf(b, groupId, isFree)) ||
    (isFree ? cachedFreeRank(a) - cachedFreeRank(b) : 0) ||
    a.localeCompare(b);
  const sortedAllowedByGroup = new Map<string, string[]>();
  for (const g of expected.groups) {
    sortedAllowedByGroup.set(g.id, [...g.allowed].sort(compareCodesInGroup(g.id, g.category === 'FREE')));
  }
  const summerPoolInitial = summerPoolEntries.map(([id, quota]) => ({
    id,
    quota,
    initial: expected.groups.filter(g => inGroup(id, g.id)).reduce((n, g) => n + Math.max(0, g.required - g.earned), 0),
  }));
  const historyTerms = [...new Set(Object.values(input.history).flat())];
  const recorded = { '1':0, '2':0, S:0 };
  for (const t of historyTerms) recorded[parseTerm(t).kind]++;
  const terms: { term: string; kind: '1'|'2'|'S'; max: number; credits: number; items: CurriculumItem[]; manual?: boolean }[] = [];
  const done = new Set([...passed, ...(input.firstTerm === input.currentTerm ? [] : current)]);
  const registered = new Set([...input.registered, ...done]);
  const conditional = new Set<string>();
  const max = Math.max(1,Math.min(input.maxPerTerm,CREDIT_LIMITS.regular));
  let term = input.firstTerm;
  if (!input.summers && parseTerm(term).kind === 'S') term = nextTerm(term, false);
  const maxManualIdx = activeManualTerms.reduce((m, [t]) => Math.max(m, termIndex(t)), -1);
  const supplementary = new Set<string>();
  // Keep the last attempted placement's concrete blockers for unfinished pools,
  // whose missingCodes is intentionally empty (there is no one compulsory code).
  const placementBlockers = new Map<string, string[]>();
  for (let n=0;n<48;n++,term=nextTerm(term,input.summers)) {
    let status = allocate(resolved,done,courses,regional,input.exemptions);
    if (status.complete && termIndex(term) > maxManualIdx) break;
    placementBlockers.clear();
    const kind = parseTerm(term).kind, cap = termCreditLimit(term,max,input.termLimits);
    const published = publishedFor(term);
    const offered = published ? published.offeredSet : null;
    const existing = term === input.currentTerm ? current : new Set<string>();
    const chosen = new Set(existing), usedExams = new Set([...existing].flatMap(c => published?.exams[c] ? [published.exams[c]] : []));
    const initialLoad = creditsOf(existing,courses);
    const planningStage=stageContext(policy,done,resolved,courses,term,regional,input.exemptions);
    const items: CurriculumItem[] = []; let load = initialLoad;
    // Prior-registration thresholds cannot be reached by merely suggesting more courses now.
    const context = (): RuleContext => ({ passed: done, concurrent: chosen, registered: new Set(registered), approvals, courses, resolved, future: term !== input.currentTerm,planningStage });
    const manualCodes = term !== input.currentTerm ? input.termPlans?.[term] : undefined;
    if (manualCodes && manualCodes.length > 0 && cap > 0) {
      const manualValid = manualCodes.filter(c => courses.has(c) && !hasEquivalentInSet(c, done) && !hasEquivalentInSet(c, chosen));
      const ctx = { ...context(), concurrent: new Set([...chosen, ...manualValid]) };
      for (const c of manualValid) {
        const curStatus = allocate(resolved, new Set([...done, ...chosen]), courses, regional, input.exemptions);
        const targets = satisfiedTargetsFor(c);
        const matchesGroup = (id: string) => {
          const allowed = allowedSetByGroup.get(id);
          return allowed ? targets.some(t => allowed.has(t)) : false;
        };
        const progressGroup = curStatus.groups.find(g => !g.complete && (allowedSetByGroup.get(g.id)?.has(c) ?? false))
          ?? curStatus.groups.find(g => !g.complete && matchesGroup(g.id))
          ?? curStatus.groups.find(g => matchesGroup(g.id));
        const extra = !progressGroup;
        if (extra) supplementary.add(c);
        const course = courses.get(c)!;
        const check = checkEligibility(c, resolved.rules, { ...ctx, planningStage: undefined }, term);
        chosen.add(c); load += course.credits;
        check.conditions.forEach(x => conditional.add(x));
        const hist = input.history[c] ?? [];
        items.push({
          type: progressGroup && leavesById.get(progressGroup.id)?.kind === 'required' ? 'course' : 'choice',
          code: c,
          credits: course.credits,
          category: progressGroup?.category ?? 'FREE',
          label: progressGroup?.name_th,
          requirementId: progressGroup?.id,
          extra,
          conditions: check.conditions,
          ...(check.reasons.length ? { warnings: check.reasons } : {}),
          alternatives: [],
          offered: hist.length ? hist.filter(t => parseTerm(t).kind === kind).length : null,
          of: recorded[kind],
          confirmed: !!offered,
        });
      }
      if (items.length) terms.push({ term, kind, max: cap, credits: load - initialLoad, items, manual: true });
      for (const c of chosen) { done.add(c); registered.add(c); }
      continue;
    }
    const reservedForLater = reservedAfterTerm(input.termPlans, term, input.summers);
    const fitsOffering = (code: string) => {
      if (summerPlacement.has(code) && kind !== 'S') return false;
      if (offered) return offered.has(code);
      if (summerPlacement.has(code)) return kind === 'S';
      const history = input.history[code] ?? [];
      // A source-mandated summer placement can be planned conditionally even without a future list.
      // When a regional campus has no recorded summer offering history yet (recorded.S === 0),
      // allow eligible regional courses conditionally (labelled unconfirmed), matching regular terms.
      if (kind === 'S') {
        if (recorded.S === 0 && regional) return true;
        return recommendedSummer.has(code) || summerPoolCodes.has(code) || history.some(t => parseTerm(t).kind === kind) || summerRuleCodes.has(code);
      }
      // Absence from one old list does not prove a course cannot run in another regular term.
      // Explicit term-only rules below remain binding; future offerings are labelled unconfirmed.
      return true;
    };
    const examFits = (code: string, local: Set<string>) => !published?.exams[code] || (!usedExams.has(published.exams[code]) && !local.has(published.exams[code]));
    function coreqBundle(code: string, seen = new Set<string>()): string[] {
      if (done.has(code) || chosen.has(code) || seen.has(code)) return [];
      seen.add(code);
      const coreqs = coreqRulesByCode.get(code);
      if (!coreqs) return [code];
      const bundle = [code];
      for (const r of coreqs) {
        const add = (e: RuleExpression): string[] => {
          if (expression(e, { ...context(), concurrent: new Set([...chosen, ...seen]) }, true).eligible) return [];
          if ('concurrent' in e) return add(e.concurrent);
          if ('course' in e) return coreqBundle(e.course, seen);
          if ('all' in e) return e.all.flatMap(add);
          if ('any' in e) {
            const possibility = e.any.find(x => referenced(x).every(c => courses.has(c) && fitsOffering(c)));
            return possibility ? add(possibility) : [];
          }
          if ('atLeast' in e) return e.atLeast.of.slice(0, e.atLeast.count).flatMap(add);
          return [];
        };
        bundle.push(...add(r.corequisite!));
      }
      return bundle.length <= 1 ? bundle : [...new Set(bundle)];
    }
    const summerDoneByPool = input.summers && kind !== 'S' && summerPoolInitial.length
      ? summerPoolInitial.map(sp => ({
          ...sp,
          reserved: Math.max(0, Math.min(sp.quota, sp.initial) - terms.filter(t => t.kind === 'S').flatMap(t => t.items).filter(i => i.requirementId && inGroup(sp.id, i.requirementId)).reduce((n, i) => n + i.credits, 0)),
        }))
      : [];
    // Re-evaluate after each selection so a course cannot fill two pools or overfill a capped group.
    // Include courses pinned to later terms in quota allocation (never in prerequisite eligibility)
    // so earlier auto-planned terms leave room for the student's pinned electives and fill with other needed courses.
    for (let loop = 0; cap > 0 && loop < 150; loop++) {
      status = allocate(resolved, new Set([...done, ...chosen, ...reservedForLater]), courses, regional, input.exemptions);
      type GroupRow = (typeof status.groups)[number];
      type Head = { code: string; group: GroupRow; dep: number; pref: number; rank: number; isFree: boolean; fRank: number; allowedLen: number };
      type Stream = {
        codes: string[];
        cursor: number;
        group: GroupRow;
        source: Requirement | undefined;
        isFree: boolean;
        allowedLen: number;
        head: Head | null;
        extraList?: Head[];
      };
      const makeHead = (code: string, group: GroupRow, isFree: boolean, allowedLen: number): Head => ({
        code,
        group,
        dep: dependencyCodes.has(code) ? 1 : 0,
        pref: preference.has(code) ? 1 : 0,
        rank: rankOf(code, group.id, isFree),
        isFree,
        fRank: isFree ? cachedFreeRank(code) : 0,
        allowedLen,
      });
      const codeAllowedInGroup = (code: string, g: GroupRow, source: Requirement): boolean => {
        if (hasEquivalentInSet(code, done) || hasEquivalentInSet(code, chosen) || hasEquivalentInSet(code, reservedForLater)) return false;
        if (conflictCodesFor(code).some(c => done.has(c) || chosen.has(c) || reservedForLater.has(c))) return false;
        if (source.kind !== 'required' && courses.get(code)?.credits === 0 && g.remainingCourses === 0) return false;
        return source.maxCredits === undefined || g.allocatedCredits + courses.get(code)!.credits <= source.maxCredits;
      };
      const advanceStream = (s: Stream): void => {
        if (s.extraList) {
          s.head = s.cursor < s.extraList.length ? s.extraList[s.cursor++] : null;
          return;
        }
        const { codes, group, source, isFree, allowedLen } = s;
        while (s.cursor < codes.length) {
          const code = codes[s.cursor++];
          if (codeAllowedInGroup(code, group, source!)) {
            s.head = makeHead(code, group, isFree, allowedLen);
            return;
          }
        }
        s.head = null;
      };
      const streams: Stream[] = [];
      for (const g of status.groups) {
        if (g.complete) continue;
        const source = leavesById.get(g.id);
        if (!source || (source.maxCourses !== undefined && g.codes.length >= source.maxCourses)) continue;
        const isFree = g.category === 'FREE';
        const codes = g.missingCodes.length
          ? [...g.missingCodes].sort(compareCodesInGroup(g.id, isFree))
          : (sortedAllowedByGroup.get(g.id) ?? []);
        const stream: Stream = { codes, cursor: 0, group: g, source, isFree, allowedLen: g.allowed.length, head: null };
        advanceStream(stream);
        if (stream.head) streams.push(stream);
      }
      if (dependencyCodes.size) {
        const extraHeads: Head[] = [];
        for (const code of dependencyCodes) {
          if (done.has(code) || chosen.has(code) || reservedForLater.has(code) || hasEquivalentInSet(code, done) || hasEquivalentInSet(code, chosen) || hasEquivalentInSet(code, reservedForLater) || !courses.has(code)) continue;
          const alreadyCandidate = streams.some(s => {
            const inList = s.group.missingCodes.length ? s.group.missingCodes.includes(code) : (allowedSetByGroup.get(s.group.id)?.has(code) ?? false);
            return inList && codeAllowedInGroup(code, s.group, s.source!);
          });
          if (alreadyCandidate) continue;
          const existing = status.groups.find(g => !g.complete && (allowedSetByGroup.get(g.id)?.has(code) ?? false));
          const grp: GroupRow = existing ?? { id: 'preparatory', name_th: 'วิชาเพิ่มเติมเพื่อให้ครบเงื่อนไข', name_en: 'Prerequisite course', category: 'FREE', kind: 'required', required: 0, earned: 0, allocatedCredits: 0, codes: [], missingCodes: [code], complete: false, remainingCourses: 0, allowed: [code] };
          extraHeads.push(makeHead(code, grp, grp.category === 'FREE', grp.allowed.length));
        }
        if (extraHeads.length) {
          extraHeads.sort((a, b) => (b.dep - a.dep) || (b.pref - a.pref) || (a.rank - b.rank) || (a.isFree && b.isFree ? a.fRank - b.fRank : 0) || (a.allowedLen - b.allowedLen) || a.code.localeCompare(b.code));
          const extraStream: Stream = { codes: [], cursor: 0, group: extraHeads[0].group, source: undefined, isFree: false, allowedLen: 0, head: null, extraList: extraHeads };
          advanceStream(extraStream);
          if (extraStream.head) streams.push(extraStream);
        }
      }
      const summerRemainingByPool = summerDoneByPool.length
        ? summerDoneByPool.map(sp => ({
            ...sp,
            remaining: status.groups.filter(g => inGroup(sp.id, g.id)).reduce((n, g) => n + Math.max(0, g.required - g.earned), 0),
          }))
        : [];
      let placed = false;
      while (streams.length) {
        let bestIdx = 0;
        let best = streams[0].head!;
        for (let i = 1; i < streams.length; i++) {
          const h = streams[i].head!;
          const diff =
            (best.dep - h.dep) ||
            (best.pref - h.pref) ||
            (h.rank - best.rank) ||
            (h.isFree && best.isFree ? h.fRank - best.fRank : 0) ||
            (h.allowedLen - best.allowedLen) ||
            h.code.localeCompare(best.code);
          if (diff < 0) { bestIdx = i; best = h; }
        }
        const chosenStream = streams[bestIdx];
        advanceStream(chosenStream);
        if (!chosenStream.head) streams.splice(bestIdx, 1);
        const { code, group } = best;
        if (summerRemainingByPool.length && summerRemainingByPool.some(sp => inGroup(sp.id, group.id) && sp.remaining - (courses.get(code)?.credits ?? 0) < sp.reserved)) {
          placementBlockers.set(code, ['แผนกำลังเก็บหน่วยกิตส่วนนี้ไว้สำหรับภาคฤดูร้อนที่เปิดใช้']); continue;
        }
        const bundle = coreqBundle(code);
        if (!bundle.length) continue;
        const unavailable = bundle.filter(c => reservedForLater.has(c) || !courses.has(c) || !fitsOffering(c) || regional && !regional.has(c));
        if (unavailable.length) {
          placementBlockers.set(code, unavailable.map(c => !courses.has(c) ? `${c}: ยังไม่มีข้อมูลรายวิชาที่ตรวจสอบแล้ว` : regional && !regional.has(c) ? `${c}: ไม่มีในรายวิชาส่วนภูมิภาคที่ตรวจสอบแล้ว` : summerOnly.has(c) && kind !== 'S' ? `${c}: หลักสูตรกำหนดให้เรียนภาคฤดูร้อน${!input.summers ? ' แต่ยังไม่ได้เปิดใช้ภาคฤดูร้อน' : ''}` : recommendedSummer.has(c) && input.summers && kind !== 'S' ? `${c}: แผนกำลังเก็บวิชานี้ไว้สำหรับภาคฤดูร้อนที่เปิดใช้` : `${c}: ไม่มีในรายวิชาที่เปิดสอนของภาคเรียน ${term}`));
          continue;
        }
        const bundleCredits = creditsOf(bundle, courses);
        if (load + bundleCredits > cap) { placementBlockers.set(code, [`วิชานี้พร้อมวิชาที่ต้องเรียนร่วมกันใช้ ${bundleCredits} หน่วยกิต แต่ภาคเรียน ${term} เหลือ ${Math.max(0, cap - load)} จากเพดาน ${cap} หน่วยกิต`]); continue; }
        const localExams = new Set<string>(); let noClash = true;
        for (const c of bundle) { if (!examFits(c, localExams)) noClash = false; if (published?.exams[c]) localExams.add(published.exams[c]); }
        if (!noClash) { placementBlockers.set(code, [`เวลาสอบชนกับวิชาอื่นในภาคเรียน ${term}`]); continue; }
        const ctx = { ...context(), concurrent: new Set([...chosen, ...bundle]) };
        const checks = bundle.map(c => checkEligibility(c, resolved.rules, ctx, term));
        if (checks.some(c => !c.eligible)) { placementBlockers.set(code, [...new Set(checks.flatMap(c => c.reasons))]); continue; }
        placementBlockers.delete(code);
        for (let j = 0; j < bundle.length; j++) {
          const c = bundle[j], course = courses.get(c)!;
          const progressGroup = status.groups.find(g => !g.complete && (allowedSetByGroup.get(g.id)?.has(c) ?? false));
          const extra = !progressGroup;
          if (extra) supplementary.add(c);
          chosen.add(c); load += course.credits;
          if (published?.exams[c]) usedExams.add(published.exams[c]);
          checks[j].conditions.forEach(x => conditional.add(x));
          const hist = input.history[c] ?? [];
          items.push({ type: progressGroup && leavesById.get(progressGroup.id)?.kind === 'required' ? 'course' : 'choice', code: c, credits: course.credits, category: progressGroup?.category ?? 'FREE', label: progressGroup?.name_th ?? 'วิชาเพิ่มเติมเพื่อให้ครบเงื่อนไข', requirementId: progressGroup?.id, extra, conditions: checks[j].conditions, alternatives: c === code ? group.allowed.filter(x => x !== code && !hasEquivalentInSet(x, done) && !hasEquivalentInSet(x, chosen)).slice(0, 100) : [], offered: hist.length ? hist.filter(t => parseTerm(t).kind === kind).length : null, of: recorded[kind], confirmed: !!offered });
        }
        placed = true; break;
      }
      if (!placed) break;
    }
    if(items.length||cap===0)terms.push({term,kind,max:cap,credits:load-initialLoad,items});
    for(const c of chosen){done.add(c);registered.add(c);}
  }
  let after = allocate(resolved,done,courses,regional,input.exemptions);
  // A small elective can fill a spare credit in an early term, then become redundant
  // when a later whole course completes the same pool. Remove only automatic
  // suggestions whose absence leaves every later registration valid as planned.
  const protectedCourses = new Set([...passed,...current,...input.registered,...preference,...Object.values(input.termPlans ?? {}).flat()]);
  const canRemove = (code: string): boolean => {
    const completed = new Set([...passed,...(input.firstTerm === input.currentTerm ? [] : current)]);
    const registrations = new Set([...input.registered,...completed]);
    for (const planned of terms) {
      if (termIndex(planned.term) > termIndex(input.currentTerm)) {
        for (const c of current) { completed.add(c); registrations.add(c); }
      }
      const concurrent = new Set([
        ...(planned.term === input.currentTerm ? current : []),
        ...planned.items.flatMap(item => item.code && item.code !== code ? [item.code] : []),
      ]);
      const ctx: RuleContext = { passed:completed, concurrent, registered:new Set(registrations), approvals,courses,resolved,future:planned.term !== input.currentTerm,planningStage:stageContext(policy,completed,resolved,courses,planned.term,regional,input.exemptions) };
      // Existing registrations are not repeated in items, but may depend on an
      // automatic co-requisite suggested for this same term.
      if (planned.term === input.currentTerm) {
        for (const existing of current) if (!checkEligibility(existing,resolved.rules,{...ctx,planningStage:undefined},planned.term).eligible) return false;
      }
      for (const item of planned.items) {
        if (!item.code || item.code === code) continue;
        const eligibility = checkEligibility(item.code,resolved.rules,ctx,planned.term);
        if (!eligibility.eligible || eligibility.conditions.some(condition => !item.conditions?.includes(condition))) return false;
      }
      for (const c of concurrent) { completed.add(c); registrations.add(c); }
    }
    return true;
  };
  const pruneUnallocated = () => {
    let changed: boolean;
    do {
      changed=false;
      for (const code of after.unallocated) {
        if (protectedCourses.has(code) || !terms.some(t => t.items.some(i => i.code === code)) || !canRemove(code)) continue;
        const reduced = new Set(done); reduced.delete(code);
        const allocation = allocate(resolved,reduced,courses,regional,input.exemptions);
        if (allocation.groups.some(g => {
          const before = after.groups.find(previous => previous.id === g.id)!;
          return g.earned < before.earned || g.remainingCourses > before.remainingCourses || before.complete && !g.complete;
        })) continue;
        for (const planned of terms) {
          planned.items = planned.items.filter(item => item.code !== code);
          planned.credits = planned.items.reduce((total,item) => total + item.credits,0);
        }
        done.delete(code); registered.delete(code); after = allocation; changed=true;
      }
    } while(changed);
  };
  pruneUnallocated();
  // Greedy whole-course choices can cover an 18-credit pool with 19 credits,
  // even though no single course is redundant. Search small replacements among
  // automatic electives, then replay the complete timetable before accepting.
  // Real results, registrations and explicit preferences are never exchanged.
  let replacementBudget = 1800;
  const noProgressLost = (allocation: typeof after) => allocation.groups.every(g => {
    const before = after.groups.find(previous => previous.id === g.id)!;
    return g.earned >= before.earned && g.remainingCourses <= before.remainingCourses && (!before.complete || g.complete);
  });
  const offeringFits = (code: string, planned: typeof terms[number]): boolean => {
    const pub = publishedFor(planned.term);
    if (pub) return pub.offeredSet.has(code);
    if (summerPlacement.has(code)) return planned.kind === 'S';
    if (planned.kind === 'S' && recorded.S === 0 && regional) return true;
    return planned.kind !== 'S' || recommendedSummer.has(code) || summerPoolCodes.has(code) ||
      (input.history[code] ?? []).some(t => parseTerm(t).kind === 'S') || summerRuleCodes.has(code);
  };
  const replay = (proposed: typeof terms, added: Set<string>): boolean => {
    const completed = new Set([...passed,...(input.firstTerm === input.currentTerm ? [] : current)]);
    const registrations = new Set([...input.registered,...completed]);
    for (const planned of proposed) {
      if (termIndex(planned.term) > termIndex(input.currentTerm)) for (const code of current) { completed.add(code); registrations.add(code); }
      const concurrent = new Set([...(planned.term === input.currentTerm ? current : []),...planned.items.flatMap(i=>i.code?[i.code]:[])]);
      if (creditsOf(concurrent,courses) > planned.max) return false;
      const published = publishedFor(planned.term);
      const exams = new Set<string>();
      for (const code of concurrent) {
        const exam = published?.exams[code];
        if (exam && exams.has(exam)) return false;
        if (exam) exams.add(exam);
      }
      const context: RuleContext = {passed:completed,concurrent,registered:new Set(registrations),approvals,courses,resolved,future:planned.term!==input.currentTerm,planningStage:stageContext(policy,completed,resolved,courses,planned.term,regional,input.exemptions)};
      for (const code of current) if (planned.term===input.currentTerm && !checkEligibility(code,resolved.rules,{...context,planningStage:undefined},planned.term).eligible) return false;
      for (const item of planned.items) {
        if (!item.code || hasEquivalentInSet(item.code, completed) || !offeringFits(item.code,planned) || regional && !regional.has(item.code)) return false;
        const check = checkEligibility(item.code,resolved.rules,context,planned.term);
        if (!check.eligible || !added.has(item.code) && check.conditions.some(c=>!item.conditions?.includes(c))) return false;
        if (added.has(item.code)) item.conditions = check.conditions;
      }
      for (const code of concurrent) { completed.add(code); registrations.add(code); }
    }
    return true;
  };
  const tryReplacement = (removed: string[], added: string[], group: typeof after.groups[number]): boolean => {
    if (--replacementBudget < 0) return false;
    const removedSet = new Set(removed), addedSet = new Set(added);
    const nextDone = new Set([...done].filter(c=>!removedSet.has(c)).concat(added));
    const allocation = allocate(resolved,nextDone,courses,regional,input.exemptions);
    if (!noProgressLost(allocation)) return false;
    const proposed = terms.map(t=>({...t,items:t.items.filter(i=>!i.code||!removedSet.has(i.code)).map(i=>({...i}))}));
    const place = (index: number): boolean => {
      if (index===added.length) return --replacementBudget>=0 && replay(proposed,addedSet);
      const code=added[index],course=courses.get(code)!;
      for (const planned of proposed) {
        if (planned.manual) continue;
        const currentCredits=planned.term===input.currentTerm?creditsOf(current,courses):0;
        if (currentCredits+planned.items.reduce((n,i)=>n+i.credits,0)+course.credits>planned.max || !offeringFits(code,planned)) continue;
        const history=input.history[code]??[];
        planned.items.push({type:'choice',code,credits:course.credits,category:group.category,label:group.name_th,requirementId:group.id,conditions:[],alternatives:[],offered:history.length?history.filter(t=>parseTerm(t).kind===planned.kind).length:null,of:recorded[planned.kind],confirmed:!!publishedFor(planned.term)});
        if (place(index+1)) return true;
        planned.items.pop();
        if (replacementBudget<0) return false;
      }
      return false;
    };
    if (!place(0)) return false;
    proposed.forEach(t=>{t.credits=t.items.reduce((n,i)=>n+i.credits,0);});
    terms.splice(0,terms.length,...proposed);
    removed.forEach(code=>{done.delete(code);registered.delete(code);});
    added.forEach(code=>{done.add(code);registered.add(code);});
    after=allocation;
    return true;
  };
  if (after.complete) for (let round=0;round<8 && replacementBudget>0;round++) {
    let improved=false;
    for (const group of after.groups.filter(g => leavesById.get(g.id)?.kind !== 'required')) {
      // An optional course may bring extra prerequisite/co-requisite credits.
      // Consider that dependency bundle together; compulsory dependencies remain
      // protected by the full replay and requirement allocation below.
      const dependencies = new Set<string>();
      const collectDependencies = (code: string) => {
        if (dependencies.has(code)) return;
        dependencies.add(code);
        for (const rule of rulesByCode.get(code) ?? []) for (const c of [...referenced(rule.prerequisite), ...referenced(rule.corequisite)]) if (done.has(c)) collectDependencies(c);
      };
      group.codes.forEach(collectDependencies);
      const extras = after.unallocated.filter(c => dependencies.has(c) && !protectedCourses.has(c));
      const effectiveCredits = group.allocatedCredits + creditsOf(extras, courses);
      if (effectiveCredits <= group.required) continue;
      const removable = [...group.codes, ...extras].filter(c => !protectedCourses.has(c) && courses.get(c)!.credits > 0 && terms.some(t => t.items.some(i => i.code === c)))
        .sort((a, b) => courses.get(a)!.credits - courses.get(b)!.credits || a.localeCompare(b));
      const alternatives = group.allowed.filter(c => !hasEquivalentInSet(c, done) && !conflictCodesFor(c).some(x => done.has(x)) && courses.get(c)!.credits > 0 && (!regional || regional.has(c)) && terms.some(t => offeringFits(c, t) && checkEligibility(c, resolved.rules, { passed: done, concurrent: new Set([c]), registered, approvals, courses, resolved, future: true }, t.term).eligible))
        .sort((a, b) => rankOf(a, group.id, group.category === 'FREE') - rankOf(b, group.id, group.category === 'FREE') || (group.category === 'FREE' ? cachedFreeRank(a) - cachedFreeRank(b) : 0) || a.localeCompare(b));
      const exchange = (removed: string[]): boolean => {
        const removedCredits=creditsOf(removed,courses), minimum=Math.max(0,group.required-effectiveCredits+removedCredits);
        if (minimum===0 && tryReplacement(removed,[],group)) return true;
        const combinations = (start:number,left:number,chosen:string[]):boolean => {
          if(--replacementBudget<0)return false;
          if (left===0) return chosen.length>0 && tryReplacement(removed,chosen,group);
          if (chosen.length===3 || replacementBudget<0) return false;
          for(let i=start;i<alternatives.length;i++){
            const code=alternatives[i],credit=courses.get(code)!.credits;
            if(credit<=left && combinations(i+1,left-credit,[...chosen,code]))return true;
            if(replacementBudget<0)return false;
          }
          return false;
        };
        for(let credits=Math.max(1,minimum);credits<removedCredits;credits++)if(combinations(0,credits,[]))return true;
        return false;
      };
      const removals = (start:number,count:number,chosen:string[]):boolean => {
        if(count===0)return exchange(chosen);
        if(--replacementBudget<0)return false;
        for(let i=start;i<=removable.length-count;i++)if(removals(i+1,count-1,[...chosen,removable[i]]))return true;
        return false;
      };
      for(let count=1;count<=Math.min(4,removable.length);count++)if(removals(0,count,[])){improved=true;break;}
      if(improved||replacementBudget<0)break;
    }
    if(!improved)break;
  }
  // A replacement can move another already-planned course into a different
  // pool and expose a formerly allocated spare course. Recheck those too.
  pruneUnallocated();
  let lastStudyTerm = terms.length-1;
  while(lastStudyTerm>=0&&!terms[lastStudyTerm].items.length)lastStudyTerm--;
  for (let i=terms.length-1;i>=0;i--) if (!terms[i].items.length && (terms[i].max!==0 || after.complete&&i>lastStudyTerm)) terms.splice(i,1);
  // Pool allocations may change as the plan grows; show the final role of each
  // retained course, including necessary preparation outside the degree total.
  supplementary.clear(); conditional.clear();
  const assignedGroups = new Map(after.groups.flatMap(group => group.codes.map(code => [code,group] as const)));
  for (const item of terms.flatMap(t => t.items)) {
    if (!item.code) continue;
    const group = assignedGroups.get(item.code);
    item.extra = !group;
    item.requirementId = group?.id;
    item.category = group?.category ?? 'FREE';
    item.label = group?.name_th ?? 'วิชาเพิ่มเติม';
    item.type = group && resolved.leaves.find(r => r.id === group.id)?.kind === 'required' ? 'course' : 'choice';
    if (!group) supplementary.add(item.code);
    item.conditions?.forEach(condition => conditional.add(condition));
  }
  const finishTerm = after.complete ? (terms.at(-1)?.term ?? input.currentTerm) : null;
  const finalContext:RuleContext={passed:done,concurrent:new Set(),registered,approvals,courses,resolved,future:true,planningStage:stageContext(policy,done,resolved,courses,term,regional,input.exemptions)};
  const unplaced=after.groups.filter(g=>!g.complete).map(g=>{
    const pending=resolved.pending.some(r=>r.id===g.id);
    const candidates=(g.missingCodes.length?g.missingCodes:g.allowed).filter(c=>!hasEquivalentInSet(c, done));
    const detailSet = new Set<string>();
    if (pending) {
      detailSet.add(`เลือก ${g.name_th} ก่อน จึงจะจัดรายวิชาในกลุ่มนี้ได้`);
    } else {
      const capDetails = candidates.length > 100;
      for (const code of candidates) {
        // Preserve source/eligibility blockers even when the final attempted term was an unavailable summer.
        const reasons = [...new Set([...checkEligibility(code, resolved.rules, finalContext, term).reasons, ...(placementBlockers.get(code) ?? [])])];
        for (const reason of reasons) {
          detailSet.add(reason.startsWith(`${code}:`) ? reason : `${code}: ${reason}`);
          if (capDetails && detailSet.size >= 8) break;
        }
        if (capDetails && detailSet.size >= 8) break;
      }
    }
    const details = [...detailSet];
    if(!details.length){
      const source=resolved.leaves.find(r=>r.id===g.id);
      const unknown=(source?.codes??[]).filter(code=>!courses.has(code));
      if(unknown.length)details.push(`ยังไม่มีข้อมูลรายวิชาที่ตรวจสอบแล้ว: ${unknown.join(', ')}`);
      else if(source?.maxCourses!==undefined&&g.codes.length>=source.maxCourses)details.push(`ครบเพดาน ${source.maxCourses} วิชาในกลุ่มนี้แล้ว แต่ยังขาด ${Math.max(0,g.required-g.earned)} หน่วยกิต ต้องปรับชุดวิชาที่เลือก`);
      else if(!candidates.length)details.push(`ยังขาด ${Math.max(0,g.required-g.earned)} หน่วยกิต แต่ไม่มีวิชาที่เหลือในกลุ่มนี้ซึ่งใช้กับศูนย์การศึกษาที่เลือกได้`);
      else details.push(`ยังจัดวิชาที่เหลือในกลุ่มนี้ไม่ได้ภายใน 48 ภาคเรียน ตามเงื่อนไขรายวิชาและ${Object.keys(input.termLimits??{}).length?'เพดานหน่วยกิตรายภาคที่ตั้งไว้':`เพดาน ${max} หน่วยกิต`}: ${candidates.slice(0,6).join(', ')}`);
    }
    return {code:g.missingCodes.length===1?g.missingCodes[0]:null,category:g.category,requirementId:g.id,label:g.name_th,reason:pending?'CHOOSE_REQUIREMENT':'ELIGIBILITY_OR_OFFERING',details:[...new Set(details)].slice(0,8)};
  });
  return {
    achievable: !!finishTerm && termIndex(finishTerm)<=termIndex(input.targetTerm),finishTerm,earliestTerm:finishTerm,target:input.targetTerm,
    credits:{total:actual.groups.reduce((n,g)=>n+g.required,0),done:actual.credits,thisTerm:Math.max(0,expected.credits-actual.credits),left:expected.remaining},
    pace:max,terms,unplaced,recorded,
    conditional:[...conditional],extraCourses:[...supplementary],groups:actual.groups,choices:resolved.choices,
    unallocatedPassed:actual.unallocated,requirementsComplete:actual.complete,
    planningPolicy:finalYearPlanningPolicy(input.entryYear,policy.requiredCredits),
    mandatorySummer: expected.groups.some(g=>{
      if(g.complete)return false;
      const onlySummer=(code:string)=>summerOnly.has(code)||resolved.rules.some(r=>r.code===code&&(r.plannedTerms??r.offeredTerms)?.length===1&&(r.plannedTerms??r.offeredTerms)![0]==='S');
      const remaining=g.allowed.filter(c=>!hasEquivalentInSet(c, passed)&&!hasEquivalentInSet(c, current));
      return g.missingCodes.length?g.missingCodes.some(onlySummer):remaining.length>0&&remaining.every(onlySummer);
    }),
  };
}
