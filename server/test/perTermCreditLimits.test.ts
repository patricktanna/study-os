import { describe, expect, it } from 'vitest';
import { buildTrail, termCreditLimit, type TrailInput } from '../src/trail.js';
import { buildCurriculumTrail, checkEligibility, type CurriculumInput } from '../src/curriculum/engine.js';
import { allocate, creditsOf, resolveRequirements } from '../src/curriculum/requirements.js';
import type { CurriculumProgram, CurriculumTrack } from '../src/curriculum/types.js';
import { openDb } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { loadTrailInput, trailPayload } from '../src/trailRoutes.js';

const codes = Array.from({ length: 12 }, (_, i) => `TST${1001+i}`);
const history = Object.fromEntries(codes.map(code => [code, ['1/68', '2/68', 'S/68']]));
function legacy(extra: Partial<TrailInput> = {}): TrailInput {
  return { required: { GE: 0, CORE: 36, MAJOR_REQ: 0, MAJOR_ELEC: 0, FREE: 0 },
    courses: codes.map(code => ({ code, credits: 3, category: 'CORE', planYear: 1, planSem: 1, group: null })),
    slots: [], groups: {}, history, historyTerms: ['1/68', '2/68', 'S/68'], passed: [], current: [], otherCredits: 0,
    currentTerm: '2/69', firstTerm: '2/69', targetTerm: '2/75', summers: false, maxPerTerm: 18, paceToTarget: false, ...extra };
}
function curriculum(extra: Partial<CurriculumInput> = {}): CurriculumInput {
  const track: CurriculumTrack = { id: 'test', name_th: 'ทดสอบ', name_en: 'Test', requirements: [{ id: 'core', kind: 'required', category: 'CORE', credits: 36, codes, name_th: 'วิชาแกน', name_en: 'Core' }], rules: [], plan: [] };
  const programme: CurriculumProgram = { id: 'test', name_th: 'ทดสอบ', name_en: 'Test', facultyId: 'test', facultyName_th: 'ทดสอบ', facultyName_en: 'Test', degree: 'BSc', campus: 'central', totalCredits: 36, cohort: { entryFrom: 2569, entryTo: 2569 }, sources: [], tracks: [track] };
  return { programme, track, courses: codes.map(code => ({ code, credits: 3, name_th: code, name_en: code })), minors: [], selections: {}, approvals: [], preferences: [], passed: [], current: [], registered: [], history,
    currentTerm: '2/69', firstTerm: '2/69', targetTerm: '2/75', summers: false, maxPerTerm: 18, ...extra };
}
const engines = ['legacy', 'curriculum'] as const;
type Common = Pick<CurriculumInput, 'maxPerTerm'|'termLimits'|'summers'|'passed'|'current'|'firstTerm'>;
function build(engine: typeof engines[number], extra: Partial<Common> = {}) {
  return engine === 'legacy' ? buildTrail(legacy(extra)) : buildCurriculumTrail(curriculum(extra));
}
function verifyTotals(trail: ReturnType<typeof build>, total = 36) {
  expect(trail.unplaced).toEqual([]);
  expect(trail.terms.reduce((n,t) => n+t.credits,0)).toBe(total);
  for (const term of trail.terms) expect(term.credits,term.term).toBeLessThanOrEqual(term.max);
  const planned = trail.terms.flatMap(t=>t.items.map(i=>i.code));
  expect(new Set(planned).size).toBe(planned.length);
}

describe('individual term limits in both planners', () => {
  it.each(engines)('%s keeps existing behaviour when no custom limits are set', engine => {
    expect(build(engine, { termLimits: {} })).toEqual(build(engine));
    expect(build(engine).terms.map(t=>[t.term,t.credits])).toEqual([['2/69',18],['1/70',18]]);
  });
  it.each(engines)('%s uses mixed ceilings without changing course totals', engine => {
    const result = build(engine, { termLimits: { '2/69': 9, '1/70': 22, '2/70': 12 } });
    verifyTotals(result);
    expect(result.terms.map(t=>[t.term,t.max,t.credits])).toEqual([['2/69',9,9],['1/70',22,21],['2/70',12,6]]);
    expect(result.finishTerm).toBe('2/70');
    expect(result.earliestTerm).toBe('2/70');
  });
  it.each(engines)('%s can finish earlier with overrides above a low default', engine => {
    const slower = build(engine, { maxPerTerm: 9 });
    const faster = build(engine, { maxPerTerm: 9, termLimits: { '2/69': 22, '1/70': 22 } });
    verifyTotals(faster);
    expect(slower.finishTerm).toBe('1/71');
    expect(faster.finishTerm).toBe('1/70');
    expect(faster.terms.map(t=>t.max)).toEqual([22,22]);
    expect(faster.pace).toBe(9);
  });
  it.each(engines)('%s preserves an editable skipped summer between study terms', engine => {
    const result = build(engine, { maxPerTerm: 9, summers: true, termLimits: { 'S/69': 0, '1/70': 18 } });
    verifyTotals(result);
    expect(result.terms.map(t=>[t.term,t.max,t.credits])).toEqual([['2/69',9,9],['S/69',0,0],['1/70',18,18],['2/70',9,9]]);
    expect(result.terms.find(t=>t.term==='S/69')?.items).toEqual([]);
    expect(result.finishTerm).toBe('2/70');
  });
  it.each(engines)('%s supports a smaller summer and restores its following summer default', engine => {
    const result = build(engine, { maxPerTerm: 9, summers: true, termLimits: { 'S/69': 3 } });
    verifyTotals(result);
    expect(result.terms.find(t=>t.term==='S/69')).toMatchObject({ max: 3, credits: 3 });
    expect(result.finishTerm).toBe('S/70');
    expect(result.terms.find(t=>t.term==='S/70')).toMatchObject({ max: 9, credits: 6 });
  });
  it.each(engines)('%s ignores summer overrides when summers are globally disabled', engine => {
    const result = build(engine, { firstTerm: 'S/69', termLimits: { 'S/69': 9, 'S/70': 0 } });
    verifyTotals(result);
    expect(result.terms.every(t=>t.kind!=='S')).toBe(true);
    expect(result.terms[0].term).toBe('1/70');
  });
  it.each(engines)('%s preserves passed and registered-current courses under a smaller limit', engine => {
    const current = codes.slice(1,5);
    const result = build(engine, { passed: [codes[0]], current, termLimits: { '2/69': 9 } });
    verifyTotals(result, 21);
    expect(result.credits).toMatchObject({ done: 3, thisTerm: 12, left: 21 });
    expect(result.terms.some(t=>t.term==='2/69')).toBe(false);
    const suggestions=result.terms.flatMap(t=>t.items.map(i=>i.code));
    for(const code of [codes[0],...current])expect(suggestions).not.toContain(code);
  });
  it('keeps legacy gentle and earliest comparisons subject to the same overrides', () => {
    const result = buildTrail(legacy({ paceToTarget: true, targetTerm: '2/70', termLimits: { '2/69': 9, '1/70': 12 } }));
    verifyTotals(result);
    expect(result.earliestTerm).toBe('2/70');
    expect(result.terms.slice(0,2).map(t=>t.max)).toEqual([9,12]);
  });
  it('keeps an inactive summer adjustment from changing gentle regular pacing', () => {
    const allCodes=Array.from({length:44},(_,i)=>`TST${1001+i}`);
    const input=legacy({maxPerTerm:22,paceToTarget:true,targetTerm:'1/73',
      required:{GE:0,CORE:132,MAJOR_REQ:0,MAJOR_ELEC:0,FREE:0},
      courses:allCodes.map(code=>({code,credits:3,category:'CORE',planYear:1,planSem:1,group:null})),
      history:Object.fromEntries(allCodes.map(code=>[code,['1/68','2/68']]))});
    const baseline=buildTrail(input);
    expect(baseline.pace).toBe(18);
    expect(buildTrail({...input,termLimits:{'S/69':0}})).toEqual(baseline);
    const adjusted=buildTrail({...input,termLimits:{'2/69':21,'S/69':0}});
    verifyTotals(adjusted,132);
    expect(adjusted.pace).toBe(18);
    expect(adjusted.terms[0]).toMatchObject({term:'2/69',max:21,credits:21});
    expect(adjusted.terms.slice(1).every(t=>t.max===18)).toBe(true);
  });
  it('preserves the actual Business default plan while honouring a single 21-credit term', () => {
    const db=openDb(':memory:');
    try {
      seedDatabase(db,{reset:false});
      const user=findOrCreateUser(db,{email:'per-term-default-pacing@test'});
      db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id='fac-bus',program_id='bus-mkt',entry_year='69',entry_term='2',trail_target=NULL,trail_max=NULL,trail_summers=0,trail_term_limits='{}',onboarded=1 WHERE user_id=?").run(user);
      const baseline=trailPayload(db,user);
      expect(baseline.available).toBe(true); if(!baseline.available)return;
      expect(baseline.trail.pace).toBe(18);
      db.prepare('UPDATE user_profiles SET trail_term_limits=? WHERE user_id=?').run(JSON.stringify({'S/69':0}),user);
      expect(loadTrailInput(db,user)?.paceToTarget).toBe(true);
      const inactive=trailPayload(db,user);
      expect(inactive.available).toBe(true); if(!inactive.available)return;
      expect(inactive.trail).toEqual(baseline.trail);
      db.prepare('UPDATE user_profiles SET trail_term_limits=? WHERE user_id=?').run(JSON.stringify({'2/69':21,'S/69':0}),user);
      const active=trailPayload(db,user);
      expect(active.available).toBe(true); if(!active.available)return;
      expect(active.trail.pace).toBe(18);
      expect(active.trail.terms[0]).toMatchObject({term:'2/69',max:21,credits:21});
      expect(active.trail.terms.slice(1).every(t=>t.max===18)).toBe(true);
      expect(db.prepare('SELECT trail_max FROM user_profiles WHERE user_id=?').pluck().get(user)).toBeNull();
    } finally {db.close();}
  });
  it('defensively respects university ceilings (including single graduating-term cap up to 30 regular / 18 summer) and keeps zero distinct from missing', () => {
    expect(termCreditLimit('1/70',18,{'1/70':0})).toBe(9);
    expect(termCreditLimit('1/70',18,{'1/70':30})).toBe(30);
    expect(termCreditLimit('1/70',18,{'1/70':99})).toBe(30);
    // At most one term total (the latest such override) may exceed its normal cap.
    expect(termCreditLimit('1/70',18,{'1/70':28,'2/70':30})).toBe(22);
    expect(termCreditLimit('2/70',18,{'1/70':28,'2/70':30})).toBe(30);
    expect(termCreditLimit('S/70',18,{'S/70':18})).toBe(18);
    expect(termCreditLimit('S/70',18,{'S/70':99})).toBe(18);
    expect(termCreditLimit('S/69',18,{'S/69':15,'S/70':18})).toBe(9);
    expect(termCreditLimit('S/70',18,{'S/69':15,'S/70':18})).toBe(18);
    expect(termCreditLimit('S/69',18,{'S/69':15,'1/70':28})).toBe(9);
    expect(termCreditLimit('1/70',18,{'S/69':15,'1/70':28})).toBe(28);
    expect(termCreditLimit('S/70',18,{'S/70':0})).toBe(0);
    expect(termCreditLimit('1/70',18,{'1/70':12.5})).toBe(18);
    expect(termCreditLimit('1/70',18,{'1/70':NaN})).toBe(18);
    expect(termCreditLimit('S/70',3,{'S/70':9})).toBe(9);
  });
  it.each(engines)('%s schedules up to 30 credits in a graduating regular term to finish earlier', engine => {
    // 36 credits total: 9 in 2/69 + 27 in 1/70 (graduating term) finishes in 1/70 instead of 2/70.
    const result = build(engine, { maxPerTerm: 22, termLimits: { '2/69': 9, '1/70': 27 } });
    verifyTotals(result);
    expect(result.terms.map(t => [t.term, t.max, t.credits])).toEqual([['2/69', 9, 9], ['1/70', 27, 27]]);
    expect(result.finishTerm).toBe('1/70');
  });
  it.each(engines)('%s schedules up to 18 credits in a graduating summer term to finish earlier', engine => {
    // 36 credits total: 18 in 2/69 + 18 in S/69 (graduating summer) finishes in S/69 instead of 1/70.
    const result = build(engine, { maxPerTerm: 18, summers: true, termLimits: { 'S/69': 18 } });
    verifyTotals(result);
    expect(result.terms.map(t => [t.term, t.max, t.credits])).toEqual([['2/69', 18, 18], ['S/69', 18, 18]]);
    expect(result.finishTerm).toBe('S/69');
  });
});

describe('curriculum eligibility and replacement with individual limits', () => {
  it('moves a prerequisite chain and co-requisite bundle without treating same-term study as a pass', () => {
    const input = curriculum({ termLimits: { '2/69': 9, '1/70': 10, '2/70': 22 } });
    input.track.rules = [
      { code: codes[1], prerequisite: { course: codes[0] } },
      { code: codes[2], prerequisite: { course: codes[1] } },
      { code: codes[3], corequisite: { course: codes[4] } },
      { code: codes[4], corequisite: { course: codes[3] } },
    ];
    const result = buildCurriculumTrail(input); verifyTotals(result);
    const courses = new Map(input.courses.map(c=>[c.code,c]));
    const resolved = resolveRequirements(input.programme,input.track,{},[],courses);
    const passed = new Set<string>();
    for (const term of result.terms) {
      const concurrent = new Set(term.items.flatMap(i=>i.code?[i.code]:[]));
      expect(term.max).toBe(termCreditLimit(term.term,18,input.termLimits));
      for (const code of concurrent) expect(checkEligibility(code,resolved.rules,{ passed,concurrent,registered:new Set([...passed,...concurrent]),approvals:new Set(),courses,resolved,future:term.term!==input.currentTerm },term.term).eligible,code).toBe(true);
      concurrent.forEach(code=>passed.add(code));
    }
    expect(allocate(resolved,passed,courses).complete).toBe(true);
  });
  it('does not schedule a zero-credit activity in a summer explicitly set to zero', () => {
    const input = curriculum({ summers: true, firstTerm: 'S/69', termLimits: { 'S/69': 0 } });
    input.courses = [{ code: 'ACT1000', credits: 0, name_th: 'กิจกรรม', name_en: 'Activity' }];
    input.track.requirements = [{ id: 'activity', kind: 'required', category: 'NON_CREDIT', credits: 0, codes: ['ACT1000'], name_th: 'กิจกรรม', name_en: 'Activity' }];
    input.track.rules = [{ code: 'ACT1000', offeredTerms: ['S'] }];
    const result = buildCurriculumTrail(input);
    expect(result.terms[0]).toMatchObject({ term: 'S/69', max: 0, items: [] });
    expect(result.terms.find(t=>t.items.some(i=>i.code==='ACT1000'))?.term).toBe('S/70');
    expect(result.finishTerm).toBe('S/70');
  });
  it('replays a whole-course replacement against the overridden cap', () => {
    const input = curriculum({ termLimits: { '2/69': 9, '1/70': 22 } });
    input.courses = [
      { code: 'REQ1001', credits: 7, name_th: 'บังคับ', name_en: 'Required' },
      { code: 'ELE1003', credits: 3, name_th: 'เลือก', name_en: 'Elective' },
      ...['ELE1001','ELE1002'].map(code=>({code,credits:2,name_th:code,name_en:code})),
    ];
    input.track.requirements = [
      { id: 'required', kind: 'required', category: 'CORE', credits: 7, codes: ['REQ1001'], name_th: 'บังคับ', name_en: 'Required' },
      { id: 'elective', kind: 'pool', category: 'MAJOR_ELEC', credits: 3, codes: ['ELE1001','ELE1002','ELE1003'], name_th: 'เลือก', name_en: 'Elective' },
    ];
    const result = buildCurriculumTrail(input); verifyTotals(result,10);
    // The two automatic 2-credit choices are exchanged for one 3-credit choice.
    // It must go in the second term: moving it beside REQ1001 would exceed 9.
    expect(result.terms.map(t=>[t.term,t.max,t.credits])).toEqual([['2/69',9,7],['1/70',22,3]]);
    expect(result.terms[1].items.map(i=>i.code)).toEqual(['ELE1003']);
    const courseMap = new Map(input.courses.map(c=>[c.code,c]));
    expect(creditsOf(result.terms.flatMap(t=>t.items.flatMap(i=>i.code?[i.code]:[])),courseMap)).toBe(10);
  });
});
