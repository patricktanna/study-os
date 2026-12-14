import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { readFileSync, readdirSync } from 'node:fs';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { buildCurriculumTrail } from '../src/curriculum/engine.js';
import { allocate } from '../src/curriculum/requirements.js';
import { courseHistory, saveCourseHistory } from '../src/courseHistory.js';
import { curriculumCatalogue } from '../src/curriculum/catalogue.js';
import { curriculumInput, curriculumState, curriculumSupport, curriculumView, programmeDefinition } from '../src/curriculum/service.js';

const migrationDirectory = new URL('../migrations/', import.meta.url);
const migration = readFileSync(new URL('083_law_cohorts_2567_2568.sql', migrationDirectory), 'utf8');
let db: DB;
beforeAll(() => { db = openDb(':memory:'); seedDatabase(db, { reset: false }); });
afterAll(() => db.close());

describe('central Law admission handbooks for 2567–2569', () => {
  it('extends only the verified cohort boundary and source references, preserving all requirements and student records', () => {
    const previous = new Database(':memory:');
    try {
      previous.pragma('foreign_keys=OFF');
      for (const file of readdirSync(migrationDirectory).filter(f => f.endsWith('.sql') && f < '083_').sort()) previous.exec(readFileSync(new URL(file, migrationDirectory), 'utf8'));
      previous.pragma('foreign_keys=ON');
      seedDatabase(previous, { reset: false });
      const user = findOrCreateUser(previous, { email: 'law-cohort-preservation@test.invalid' });
      previous.prepare("UPDATE user_profiles SET program_id='law',entry_year='67',entry_term='1',onboarded=1 WHERE user_id=?").run(user);
      previous.prepare("INSERT INTO passed_courses(user_id,course_code,grade,term_id) VALUES (?,'LAW1101','A','1/67')").run(user);
      previous.prepare("INSERT INTO plan_items(user_id,course_code,term_id) VALUES (?,'LAW1102','2/69')").run(user);
      const records = () => Object.fromEntries(['user_profiles','passed_courses','plan_items'].map(table => [table, previous.prepare(`SELECT * FROM ${table} WHERE user_id=?`).all(user)]));
      const before = records(), lawBefore = programmeDefinition(previous, 'law')!;
      const others = previous.prepare("SELECT * FROM curriculum_programs WHERE program_id<>'law' ORDER BY program_id").all();
      previous.exec(migration);
      const lawAfter = programmeDefinition(previous, 'law')!;
      expect(lawAfter).toEqual({ ...lawBefore, cohort: { ...lawBefore.cohort, entryFrom: 2567, note: lawAfter.cohort.note }, sources: lawAfter.sources });
      expect(lawAfter.sources).toHaveLength(lawBefore.sources.length + 2);
      expect(lawAfter.sources.slice(0, lawBefore.sources.length)).toEqual(lawBefore.sources);
      for (const year of [2567,2568]) expect(lawAfter.sources.some(source => source.url.includes(`/${year}/`) && source.pages.includes(19))).toBe(true);
      expect(records()).toEqual(before);
      expect(previous.prepare("SELECT * FROM curriculum_programs WHERE program_id<>'law' ORDER BY program_id").all()).toEqual(others);
      expect(previous.pragma('foreign_key_check')).toEqual([]);
    } finally { previous.close(); }
  });

  it.each(['67','2567','2024','68','69'])('provides the same complete 140-credit Law requirements and remaining plan for entry %s', year => {
    const user = findOrCreateUser(db, { email: `law-cohort-${year}@test.invalid` });
    db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id='fac-law',program_id='law',entry_year=?,entry_term='1',trail_target='2/80',trail_max=22,onboarded=1 WHERE user_id=?").run(year, user);
    const profile = { university_id: 'ru', program_id: 'law', entry_year: year };
    expect(curriculumSupport(db, profile).status).toBe('verified');
    const view = curriculumView(db, user)!;
    expect(view).toMatchObject({ cohortSupported: true, trackId: 'standard', programme: { totalCredits: 140 } });
    const state = curriculumState(db, user)!, input = curriculumInput(db, user)!;
    const required = view.groups.find(group => group.id === 'law-required')!;
    expect(required.required).toBe(92); expect(required.allowed).toHaveLength(40); expect(required.allowed).toContain('LAW1102');
    expect(view.groups.filter(group => group.category === 'GE').reduce((total, group) => total + group.required, 0)).toBe(30);
    expect(view.groups.find(group => group.category === 'MAJOR_ELEC')?.required).toBe(12);
    expect(view.groups.find(group => group.category === 'FREE')?.required).toBe(6);
    const plan = buildCurriculumTrail(input);
    expect(plan.unplaced).toEqual([]); expect(plan.finishTerm).not.toBeNull();
    expect(plan.credits).toEqual({ total: 140, done: 0, thisTerm: 0, left: 140 });
    expect(plan.terms.reduce((total, term) => total + term.credits, 0)).toBe(140);
    expect(plan.terms.every(term => term.credits <= term.max)).toBe(true);
    const plannedCodes = new Set(plan.terms.flatMap(term => term.items.flatMap(item => item.code ? [item.code] : [])));
    expect(allocate(state.resolved!, plannedCodes, state.courses).complete).toBe(true);
    db.prepare("INSERT INTO passed_courses(user_id,course_code,grade,term_id) VALUES (?,'LAW1101','A','1/67')").run(user);
    const after = buildCurriculumTrail(curriculumInput(db, user)!);
    expect(after.credits).toEqual({ total: 140, done: 2, thisTerm: 0, left: 138 });
    expect(after.terms.flatMap(term => term.items).some(item => item.code === 'LAW1101')).toBe(false);
  });

  it('does not infer an unverified earlier or future cohort from the audited admission years', () => {
    for (const entry_year of ['61','2570']) expect(curriculumSupport(db, { program_id: 'law', entry_year }).status).toBe('unsupported_cohort');
  });

  it.each([
    { year: '62', total: 139, reqCredits: 94, reqCount: 38, sampleReq: 'LAW1001', elecCredits: 9, elecCount: 89 },
    { year: '63', total: 140, reqCredits: 92, reqCount: 40, sampleReq: 'LAW1102', elecCredits: 12, elecCount: 101 },
    { year: '64', total: 140, reqCredits: 92, reqCount: 40, sampleReq: 'LAW1102', elecCredits: 12, elecCount: 101 },
  ])('provides verified historical Law requirements and complete plan for entry $year', ({ year, total, reqCredits, reqCount, sampleReq, elecCredits, elecCount }) => {
    const user = findOrCreateUser(db, { email: `law-historical-${year}@test.invalid` });
    const choices = JSON.stringify({ 'ge-humanities': 'hum-with-civ', 'ge-foreign-language': 'english' });
    db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id='fac-law',program_id='law',entry_year=?,entry_term='1',curriculum_selections=?,trail_target='2/80',trail_max=22,onboarded=1 WHERE user_id=?").run(year, choices, user);
    expect(curriculumSupport(db, { university_id: 'ru', program_id: 'law', entry_year: year }).status).toBe('verified');
    const view = curriculumView(db, user)!;
    expect(view).toMatchObject({ cohortSupported: true, trackId: 'standard', programme: { totalCredits: total } });
    const required = view.groups.find(group => group.id === 'law-required')!;
    expect(required.required).toBe(reqCredits);
    expect(required.allowed).toHaveLength(reqCount);
    expect(required.allowed).toContain(sampleReq);
    expect(view.groups.filter(group => group.category === 'GE').reduce((sum, group) => sum + group.required, 0)).toBe(30);
    const elec = view.groups.find(group => group.id === 'law-elective')!;
    expect(elec.required).toBe(elecCredits);
    expect(elec.allowed).toHaveLength(elecCount);
    expect(view.groups.find(group => group.category === 'FREE')?.required).toBe(6);
    const state = curriculumState(db, user)!, input = curriculumInput(db, user)!;
    const plan = buildCurriculumTrail(input);
    expect(plan.unplaced).toEqual([]);
    expect(plan.finishTerm).not.toBeNull();
    expect(plan.credits).toEqual({ total, done: 0, thisTerm: 0, left: total });
    expect(plan.terms.reduce((sum, term) => sum + term.credits, 0)).toBe(total);
    expect(plan.terms.every(term => term.credits <= term.max)).toBe(true);
    const plannedCodes = new Set(plan.terms.flatMap(term => term.items.flatMap(item => item.code ? [item.code] : [])));
    expect(allocate(state.resolved!, plannedCodes, state.courses).complete).toBe(true);
  });

  it('allocates LAW4148/LAW3148 to 2563 law electives and pre-2565 GE courses like SOC1003/HIS1001 to 2563 free electives without widening 2565+', () => {
    const user63 = findOrCreateUser(db, { email: 'law-2563-electives-free@test.invalid' });
    const choices = JSON.stringify({ 'ge-humanities': 'hum-general-only', 'ge-foreign-language': 'english' });
    db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id='fac-law',program_id='law',entry_year='2563',entry_term='1',curriculum_selections=?,trail_target='2/80',trail_max=22,onboarded=1 WHERE user_id=?").run(choices, user63);
    const state63 = curriculumState(db, user63)!;
    const passed63 = new Set([
      'POL1100', 'PHI1003', 'PSY1001',
      'LAW3131', 'LAW3132', 'LAW3133', 'LAW4148',
      'SOC1003', 'HIS1001',
    ]);
    const alloc63 = allocate(state63.resolved!, passed63, state63.courses);
    expect(alloc63.groups.find(g => g.id === 'ge-social-elective')?.codes).toEqual(['POL1100']);
    expect(alloc63.groups.find(g => g.id === 'law-elective')).toMatchObject({ required: 12, earned: 12, complete: true });
    expect(alloc63.groups.find(g => g.id === 'law-elective')?.codes).toContain('LAW4148');
    expect(alloc63.groups.find(g => g.id === 'free')).toMatchObject({ required: 6, earned: 6, complete: true });
    expect(alloc63.groups.find(g => g.id === 'free')?.codes).toEqual(expect.arrayContaining(['SOC1003', 'HIS1001']));
    expect(alloc63.unallocated).toEqual([]);
    expect(state63.resolved!.leaves.find(l => l.id === 'law-elective')?.codes).toEqual(expect.arrayContaining(['LAW3148', 'LAW4148']));

    const user68 = findOrCreateUser(db, { email: 'law-2568-legacy-ge-free@test.invalid' });
    db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id='fac-law',program_id='law',entry_year='2568',entry_term='2',trail_target='2/80',trail_max=22,onboarded=1 WHERE user_id=?").run(user68);
    const state68 = curriculumState(db, user68)!;
    const alloc68 = allocate(state68.resolved!, new Set(['SOC1003', 'HIS1001']), state68.courses);
    expect(alloc68.groups.find(g => g.id === 'free')).toMatchObject({ required: 6, earned: 6, codes: ['HIS1001', 'SOC1003'], complete: true });
    expect(alloc68.unallocated).toEqual([]);
    // Unpassed pre-2565 catalogue_only courses still must never be recommended for 2565+ cohorts.
    expect(alloc68.groups.find(g => g.id === 'free')?.allowed).not.toContain('SOC1003');
    expect(alloc68.groups.find(g => g.id === 'free')?.allowed).not.toContain('HIS1001');
    expect(curriculumCatalogue(db, user68)?.courses.some(c => c.code === 'SOC1003' || c.code === 'HIS1001')).toBe(false);
    // Excluded Law-for-non-law service courses (e.g. LAW1104) remain excluded from Law 2565+ FREE electives.
    const allocExcluded = allocate(state68.resolved!, new Set(['LAW1104', 'SOC1003']), state68.courses);
    expect(allocExcluded.groups.find(g => g.id === 'free')?.codes).toEqual(['SOC1003']);
    expect(allocExcluded.unallocated).toEqual(['LAW1104']);
    // Only 1 remaining 3-cr FREE course should be planned once SOC1003 is passed, without recommending SOC1003.
    saveCourseHistory(db, user68, { entries: [{ code: 'SOC1003', term_id: '2/67' }], revision: courseHistory(db, user68).revision });
    const view68 = curriculumView(db, user68)!;
    expect(view68.groups.find(g => g.id === 'free')).toMatchObject({ required: 6, earned: 3, codes: ['SOC1003'] });
    expect((view68.courseMeta as Record<string, { name_th: string }>).SOC1003?.name_th).toBe('สังคมวิทยาและมานุษยวิทยาเบื้องต้น');
    expect(view68.unallocatedPassed).toEqual([]);
    const plan68 = buildCurriculumTrail(curriculumInput(db, user68)!);
    expect(plan68.credits).toEqual({ total: 140, done: 3, thisTerm: 0, left: 137 });
    expect(plan68.unallocatedPassed).toEqual([]);
    expect(plan68.terms.flatMap(t => t.items).filter(i => i.category === 'FREE')).toHaveLength(1);
    expect(plan68.terms.flatMap(t => t.items).some(i => i.code === 'SOC1003')).toBe(false);
  });

  it('preserves all nine passed Accounting credits for Law2568 while allocating only the six allowed free credits', () => {
    const user = findOrCreateUser(db, { email: 'law-2568-passed-accounting@test.invalid' });
    db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id='fac-law',program_id='law',entry_year='2568',entry_term='1',trail_target='2/80',trail_max=22 WHERE user_id=?").run(user);
    const entries = ['ACC1101','ACC1103','ACC1130'].map(code => ({ code, term_id: code === 'ACC1130' ? null : '2/68' }));
    const history = saveCourseHistory(db, user, { entries, revision: courseHistory(db, user).revision });
    expect(history.summary).toMatchObject({ count: 3, credits: 9, undatedCount: 1 });
    expect(history.entries).toEqual(entries);
    const state = curriculumState(db, user)!, input = curriculumInput(db, user)!;
    const allocation = allocate(state.resolved!, new Set(input.passed), state.courses);
    expect(allocation.groups.find(group => group.id === 'free')).toMatchObject({ required: 6, earned: 6, allocatedCredits: 6, complete: true });
    expect(allocation.unallocated).toEqual(['ACC1130']);
    const plan = buildCurriculumTrail(input);
    expect(plan.credits).toEqual({ total: 140, done: 6, thisTerm: 0, left: 134 });
    expect(plan.terms.flatMap(term => term.items).some(item => item.code && input.passed.includes(item.code))).toBe(false);
    expect(courseHistory(db, user).summary).toMatchObject({ count: 3, credits: 9 });
  });
});
