import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { curriculumInput, programmeDefinition } from '../src/curriculum/service.js';
import { allocate, creditsOf, resolveRequirements } from '../src/curriculum/requirements.js';
import { buildCurriculumTrail, checkEligibility, type CurriculumInput } from '../src/curriculum/engine.js';
import { createStagePolicy, stageContext } from '../src/curriculum/stagePolicy.js';

let db: DB;
beforeAll(() => { db = openDb(':memory:'); seedDatabase(db, { reset: false }); });
afterAll(() => db.close());
let sequence = 0;
function inputFor(programmeId: string, track: string, selections: Record<string, string> = {}, overrides: Partial<CurriculumInput> = {}) {
  const p = programmeDefinition(db, programmeId)!;
  const user = findOrCreateUser(db, { email: `audit-fixes-${++sequence}@test` });
  db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id=?,program_id=?,entry_year='69',entry_term='1',curriculum_track=?,curriculum_selections=?,curriculum_approvals='[]',curriculum_preferences='[]',trail_summers=0,trail_max=22,trail_target='2/80' WHERE user_id=?")
    .run(p.facultyId, p.id, track, JSON.stringify(selections), user);
  return { ...curriculumInput(db, user)!, ...overrides };
}
function completedPlan(input: CurriculumInput) {
  const courses = new Map(input.courses.map(c => [c.code, c]));
  const resolved = resolveRequirements(input.programme, input.track, input.selections, input.minors, courses);
  const policy = createStagePolicy(input, resolved, courses);
  const regional = input.regionalCodes ? new Set(input.regionalCodes) : undefined;
  const trail = buildCurriculumTrail(input);
  const codes = trail.terms.flatMap(t => t.items.flatMap(i => i.code ? [i.code] : []));
  const completed = new Set([...input.passed, ...(input.firstTerm === input.currentTerm ? [] : input.current)]);
  const registered = new Set([...input.registered, ...completed]);
  for (const term of trail.terms) {
    const concurrent = new Set([...term.items.flatMap(i => i.code ? [i.code] : []), ...(term.term === input.currentTerm ? input.current : [])]);
    const planningStage = stageContext(policy, completed, resolved, courses, term.term, regional);
    expect(creditsOf(concurrent, courses), term.term).toBeLessThanOrEqual(term.max);
    for (const code of concurrent) {
      const result = checkEligibility(code, resolved.rules, { passed: completed, concurrent, registered: new Set(registered), approvals: new Set(input.approvals), courses, resolved, future: term.term !== input.currentTerm,
        planningStage: term.term === input.currentTerm && input.current.includes(code) ? undefined : planningStage }, term.term);
      expect(result.eligible, `${code} in ${term.term}: ${result.reasons.join('; ')}`).toBe(true);
    }
    concurrent.forEach(c => { completed.add(c); registered.add(c); });
  }
  expect(new Set(codes).size).toBe(codes.length);
  const allocation = allocate(resolved, new Set([...input.passed, ...input.current, ...codes]), courses);
  expect(trail.unplaced).toEqual([]);
  expect(allocation.complete).toBe(true);
  return { trail, codes, allocation, courses, resolved };
}

describe('Agriculture preserves known category totals before a route is chosen', () => {
  it.each(['plant', 'pests'])('%s keeps the route undecided with 15 major and 6 free credits', track => {
    const input = inputFor('central-science-agriculture', track);
    const courses = new Map(input.courses.map(c => [c.code, c]));
    const resolved = resolveRequirements(input.programme, input.track, {}, input.minors, courses);
    expect(resolved.choices.find(c => c.id === 'elective-route')?.selected).toBeNull();
    expect(resolved.pending.map(r => [r.category, r.credits])).toEqual([['MAJOR_ELEC', 15], ['FREE', 6]]);
    expect(new Set(resolved.pending.map(r => r.id)).size).toBe(2);
    expect(new Set(resolved.pending.map(r => r.name_th)).size).toBe(2);
    expect(new Set(resolved.pending.map(r => r.name_en)).size).toBe(2);
    expect(resolved.pending.every(r => !r.codes?.length)).toBe(true);
    const groups = allocate(resolved, new Set(), courses).groups;
    expect(groups.reduce((n, g) => n + g.required, 0)).toBe(125);
    expect(groups.filter(g => g.category === 'MAJOR_ELEC').reduce((n, g) => n + g.required, 0)).toBe(15);
    expect(groups.filter(g => g.category === 'FREE').reduce((n, g) => n + g.required, 0)).toBe(6);
  });
  it.each(['plant', 'pests'].flatMap(track => ['regular', 'major-apprenticeship', 'free-apprenticeship'].map(route => ({ track, route }))))('$track / $route keeps its source-defined split', ({ track, route }) => {
    const input = inputFor('central-science-agriculture', track, { 'elective-route': route });
    const courses = new Map(input.courses.map(c => [c.code, c]));
    const resolved = resolveRequirements(input.programme, input.track, input.selections, input.minors, courses);
    expect(resolved.pending).toEqual([]);
    expect(resolved.leaves.reduce((n, r) => n + r.credits, 0)).toBe(125);
    expect(resolved.leaves.filter(r => r.category === 'MAJOR_ELEC').reduce((n, r) => n + r.credits, 0)).toBe(15);
    expect(resolved.leaves.filter(r => r.category === 'FREE').reduce((n, r) => n + r.credits, 0)).toBe(6);
  });
  it('does not invent a category split when the options disagree', () => {
    const input = inputFor('central-science-agriculture', 'plant');
    const track = structuredClone(input.track);
    const route = track.requirements.find(r => r.id === 'elective-route')!;
    route.options![1].requirements = [{ id: 'different', kind: 'pool', category: 'MAJOR_ELEC', credits: 21, codes: [], name_th: 'อื่น', name_en: 'Other' }];
    const resolved = resolveRequirements(input.programme, track, {}, input.minors, new Map(input.courses.map(c => [c.code, c])));
    expect(resolved.pending.map(r => r.id)).toEqual(['elective-route']);
  });
});

describe('Summer recommendations do not become registration restrictions', () => {
  it.each([
    { id: 'central-education-health-physical', track: 'standard', total: 151 },
    { id: 'central-education-industrial-agriculture', track: 'dual', total: 152 },
  ].flatMap(p => [21, 22].map(max => ({ ...p, max }))))('$id completes without summer at $max credits', ({ id, track, total, max }) => {
    const { trail, allocation } = completedPlan(inputFor(id, track, {}, { summers: false, maxPerTerm: max }));
    expect(trail.terms.some(t => t.kind === 'S')).toBe(false);
    expect(trail.mandatorySummer).toBe(false);
    expect(allocation.credits).toBe(total);
  });
  it('keeps an actual summer-only requirement unplaced and explains the course restriction', () => {
    const input = inputFor('central-science-biology', 'standard');
    const code = 'BIO1001';
    input.track = { ...input.track, requirements: [{ id: 'summer-fieldwork', kind: 'pool', codes: [code], category: 'MAJOR_ELEC', credits: 3, name_th: 'ภาคสนาม', name_en: 'Fieldwork' }], plan: [], rules: [{ code, offeredTerms: ['S'] }] };
    input.courses = [{ code, credits: 3, name_th: code, name_en: code }];
    input.published = undefined;
    const trail = buildCurriculumTrail(input);
    expect(trail.finishTerm).toBeNull();
    expect(trail.mandatorySummer).toBe(true);
    expect(trail.unplaced).toHaveLength(1);
    expect(trail.unplaced[0].details.join(' ')).toContain(code);
    expect(trail.unplaced[0].details.join(' ')).toContain('ภาคฤดูร้อน');
    expect(trail.terms).toEqual([]);
    const summer = completedPlan({ ...input, summers: true });
    expect(summer.trail.terms.every(t => t.kind === 'S')).toBe(true);
  });
  it('can move a recommended summer course into regular study when no formal term restriction exists', () => {
    const input = inputFor('central-science-biology', 'standard');
    const code = 'FLD3001';
    input.track = { ...input.track, requirements: [{ id: 'fieldwork', kind: 'required', codes: [code], category: 'MAJOR_REQ', credits: 3, name_th: 'ภาคสนาม', name_en: 'Fieldwork' }], plan: [{ year: 3, semester: 'S', code }], rules: [] };
    input.courses = [{ code, credits: 3, name_th: code, name_en: code }]; input.published = undefined;
    const regular = completedPlan(input);
    expect(regular.trail.mandatorySummer).toBe(false);
    expect(regular.trail.terms.every(t => t.kind !== 'S')).toBe(true);
    const summer = completedPlan({ ...input, summers: true });
    expect(summer.trail.terms.every(t => t.kind === 'S')).toBe(true);
  });
  it('does not call an exhausted, insufficient pool a summer requirement', () => {
    const input = inputFor('central-science-biology', 'standard');
    const code = 'TST1001';
    input.track = { ...input.track, requirements: [{ id: 'insufficient', kind: 'pool', codes: [code], category: 'MAJOR_ELEC', credits: 3, name_th: 'วิชาเลือก', name_en: 'Electives' }], plan: [], rules: [] };
    input.courses = [{ code, credits: 2, name_th: code, name_en: code }]; input.passed = [code];
    const trail = buildCurriculumTrail(input);
    expect(trail.finishTerm).toBeNull();
    expect(trail.mandatorySummer).toBe(false);
    expect(trail.unplaced[0].details.length).toBeGreaterThan(0);
    expect(trail.unplaced[0].details.join(' ')).toContain('1 หน่วยกิต');
  });
});

describe('Automatic electives use a valid whole-course combination without surplus credits', () => {
  function smallPool(overrides: Partial<CurriculumInput> = {}): CurriculumInput {
    const input = inputFor('central-science-biology', 'standard');
    const codes = ['TST1001', 'TST1002', 'TST1003', 'TST1004'];
    return { ...input, courses: codes.map((code, index) => ({ code, credits: index === 0 ? 3 : 2, name_th: code, name_en: code })),
      track: { ...input.track, requirements: [{ id: 'six', kind: 'pool' as const, category: 'MAJOR_ELEC' as const, name_th: 'วิชาเลือก', name_en: 'Electives', credits: 6, codes }], rules: [], plan: [] },
      published: undefined, regionalCodes: undefined, history: {}, maxPerTerm: 5, ...overrides };
  }
  it('exchanges a 3-credit suggestion for a valid 2-credit option when no one-course deletion can work', () => {
    const { codes, courses } = completedPlan(smallPool());
    expect(creditsOf(codes, courses)).toBe(6);
    expect(codes.sort()).toEqual(['TST1002', 'TST1003', 'TST1004']);
  });
  it.each(['passed', 'current', 'registered', 'preferences'] as const)('never swaps a protected %s course', field => {
    const input = smallPool({ [field]: ['TST1001'] });
    const { codes, courses } = completedPlan(input);
    const all = new Set([...input.passed, ...input.current, ...codes]);
    expect(all.has('TST1001')).toBe(true);
    // The remaining valid 2-credit options cannot make exactly 6 with this 3-credit choice.
    expect(creditsOf(all, courses)).toBe(7);
  });
  it.each(['prerequisite', 'corequisite'] as const)('retains a course used by a later %s', rule => {
    const input = smallPool();
    input.courses.push({ code: 'TST2001', credits: 3, name_th: 'ต่อเนื่อง', name_en: 'Later course' });
    input.track.requirements.push({ id: 'later', kind: 'required', category: 'MAJOR_REQ', name_th: 'บังคับ', name_en: 'Required', credits: 3, codes: ['TST2001'] });
    input.track.rules = [{ code: 'TST2001', [rule]: { course: 'TST1001' } }];
    const { codes, courses } = completedPlan(input);
    expect(codes).toContain('TST1001');
    expect(creditsOf(codes, courses)).toBe(10);
  });
  it('does not make a replacement that clashes with an actual exam or violates a term-only rule', () => {
    const input = smallPool({ published: { term: '2/69', offered: ['TST1001', 'TST1002', 'TST1003', 'TST1004'], exams: { TST1002: 'same-slot', TST1004: 'same-slot' } } });
    input.track.rules = [{ code: 'TST1004', offeredTerms: ['2'] }];
    const { codes, courses } = completedPlan(input);
    expect(creditsOf(codes, courses)).toBe(7);
    expect(codes).not.toContain('TST1004');
  });
  it('can replace an optional course together with its otherwise unnecessary prerequisite', () => {
    const input = smallPool();
    input.courses = ['TST1001', 'TST1002', 'TST2001'].map((code, i) => ({ code, credits: i === 0 ? 2 : 3, name_th: code, name_en: code }));
    input.track.requirements = [{ id: 'elective', kind: 'pool', category: 'MAJOR_ELEC', credits: 3, name_th: 'เลือก', name_en: 'Elective', codes: ['TST1002', 'TST2001'] }];
    input.track.rules = [{ code: 'TST1002', corequisite: { course: 'TST1001' } }];
    const { codes, courses } = completedPlan(input);
    expect(codes).toEqual(['TST2001']);
    expect(creditsOf(codes, courses)).toBe(3);
  });
  it('finishes Biology at 135 credits while retaining the verified 2-credit course data', () => {
    const input = inputFor('central-science-biology', 'standard', {}, { maxPerTerm: 22, summers: false });
    const { trail, allocation, courses, codes } = completedPlan(input);
    expect(courses.get('BIO4804')?.credits).toBe(2);
    expect(allocation.credits).toBe(135);
    expect(creditsOf(codes, courses)).toBe(135);
    expect(trail.finishTerm).toBe('2/72');
    expect(allocation.groups.every(g => g.allocatedCredits === g.required)).toBe(true);
  });
  it.each([18, 21, 22].flatMap(max => [false, true].map(summers => ({ max, summers }))))('Health/Physical has exactly 151 credits at $max, summers=$summers', ({ max, summers }) => {
    const { allocation, courses, codes } = completedPlan(inputFor('central-education-health-physical', 'standard', {}, { maxPerTerm: max, summers }));
    expect(allocation.credits).toBe(151);
    expect(creditsOf(codes, courses)).toBe(151);
    expect(allocation.groups.find(g => g.id === 'physical-elective/physical-sports')?.allocatedCredits).toBe(6);
  });
  it.each([false, true])('regional Communication Arts has exactly 126 credits, summers=%s', summers => {
    const input = inputFor('reg-cdm', 'standard', { minor: 'reg-minor-law' }, { maxPerTerm: 22, summers });
    const { allocation, courses, codes } = completedPlan(input);
    expect(allocation.credits).toBe(126);
    expect(creditsOf(codes, courses)).toBe(126);
  });
  it('keeps Chemistry’s eight successive prerequisite terms at the 21-credit pace', () => {
    const { trail, courses, codes, resolved } = completedPlan(inputFor('central-science-chemistry', 'standard', {}, { maxPerTerm: 21, summers: false }));
    const chain = ['CMS1101', 'CMS1102', 'CMS2201', 'CMS2202', 'CMS3501', 'CMS3502', 'CMS4900', 'CMS4903'];
    expect(trail.terms.map(t => t.credits)).toEqual([21, 21, 20, 21, 21, 12, 14, 2]);
    expect(chain.map(code => trail.terms.find(t => t.items.some(i => i.code === code))?.term)).toEqual(['2/69', '1/70', '2/70', '1/71', '2/71', '1/72', '2/72', '1/73']);
    expect(trail.finishTerm).toBe('1/73');
    expect(creditsOf(codes, courses)).toBe(132);
    const beforeSeminar = new Set(codes.filter(code => !['CMS4900', 'CMS4903'].includes(code)));
    const reason = checkEligibility('CMS4903', resolved.rules, { passed: beforeSeminar, concurrent: new Set(['CMS4900', 'CMS4903']), registered: new Set(codes), approvals: new Set(), courses, resolved, future: true }, '2/72');
    expect(reason.eligible).toBe(false);
    expect(reason.reasons).toContain('CMS4900');
  });
  it.each([18, 21, 22].flatMap(max => [false, true].map(summers => ({ max, summers }))))('Chemistry avoids unnecessary optional preparation at $max, summers=$summers', ({ max, summers }) => {
    const { courses, codes } = completedPlan(inputFor('central-science-chemistry', 'standard', {}, { maxPerTerm: max, summers }));
    expect(creditsOf(codes, courses)).toBe(132);
  });
});
