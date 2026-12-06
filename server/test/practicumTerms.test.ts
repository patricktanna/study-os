import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { readFileSync, readdirSync } from 'node:fs';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { curriculumInput, programmeDefinition } from '../src/curriculum/service.js';
import { allocate, creditsOf, resolveRequirements } from '../src/curriculum/requirements.js';
import { buildCurriculumTrail, checkEligibility, type CurriculumInput } from '../src/curriculum/engine.js';
import type { CurriculumBundle, CourseRule } from '../src/curriculum/types.js';

const migrationDir = new URL('../migrations/', import.meta.url);
const correction = readFileSync(new URL('076_registrar_practicum_terms.sql', migrationDir), 'utf8');
const guideUrl = 'https://www.ru.ac.th/th/Center_study_plan/21/08_69.pdf';
const mr30Url = 'https://www.ru.ac.th/th/images/Mr30/1772764837.pdf';
let db: DB;
let sequence = 0;
beforeAll(() => { db = openDb(':memory:'); seedDatabase(db, { reset: false }); });
afterAll(() => db.close());
function inputFor(programme: string, maxPerTerm = 22): CurriculumInput {
  const p = programmeDefinition(db, programme)!;
  const user = findOrCreateUser(db, { email: `practicum-${++sequence}@test` });
  db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id=?,program_id=?,entry_year='69',entry_term='2',curriculum_track=?,curriculum_selections='{}',curriculum_approvals='[]',curriculum_preferences='[]',trail_summers=0,trail_max=?,trail_target='2/80' WHERE user_id=?")
    .run(p.facultyId, p.id, p.tracks[0].id, maxPerTerm, user);
  return curriculumInput(db, user)!;
}
function setup(input: CurriculumInput) {
  const courses = new Map(input.courses.map(c => [c.code, c]));
  return { courses, resolved: resolveRequirements(input.programme, input.track, input.selections, input.minors, courses) };
}

describe('Registrar-backed practicum terms', () => {
  it.each([
    { programme: 'central-science-computerscience', code: 'COS3110', credits: 0 },
  ].flatMap(p => [18, 21, 22].map(cap => ({ ...p, cap }))))('$programme completes without summer at $cap credits', ({ programme, code, credits, cap }) => {
    const input = inputFor(programme, cap);
    const { courses, resolved } = setup(input);
    const trail = buildCurriculumTrail(input);
    const passed = new Set<string>();
    for (const term of trail.terms) {
      expect(term.kind).not.toBe('S');
      const concurrent = new Set(term.items.flatMap(i => i.code ? [i.code] : []));
      expect(creditsOf(concurrent, courses)).toBeLessThanOrEqual(cap);
      for (const course of concurrent) {
        expect(checkEligibility(course, resolved.rules, { passed, concurrent, registered: new Set([...passed, ...concurrent]), approvals: new Set(), courses, resolved, future: term.term !== input.currentTerm }, term.term).eligible, `${course} in ${term.term}`).toBe(true);
      }
      if (concurrent.has('COS3110')) expect(creditsOf(passed, courses)).toBeGreaterThanOrEqual(100);
      concurrent.forEach(c => passed.add(c));
    }
    expect(trail.mandatorySummer).toBe(false);
    expect(trail.unplaced).toEqual([]);
    expect(trail.finishTerm).not.toBeNull();
    expect(passed.has(code)).toBe(true);
    expect(courses.get(code)?.credits).toBe(credits);
    expect(allocate(resolved, passed, courses).complete).toBe(true);
    expect(creditsOf(passed, courses)).toBe(trail.credits.total);
  });

  it('requires 100 earned credits for COS3110, including outside its home degree', () => {
    const input = inputFor('central-science-computerscience');
    const { resolved } = setup(input);
    const global = db.prepare("SELECT definition_json FROM curriculum_global_rules WHERE json_extract(definition_json,'$.code')='COS3110'").all() as { definition_json: string }[];
    expect(global).toHaveLength(1);
    const rule = JSON.parse(global[0].definition_json) as CourseRule;
    expect(rule.prerequisite).toEqual({ earnedCredits: 100 });
    expect(rule.source).toMatchObject({ url: mr30Url, pages: [37] });
    for (const rules of [resolved.rules, [rule]]) for (const credits of [99, 100]) {
      const courses = new Map([['TST1000', { code: 'TST1000', name_th: 'Test', name_en: 'Test', credits }]]);
      const result = checkEligibility('COS3110', rules, { passed: new Set(['TST1000']), concurrent: new Set(['COS3110']), registered: new Set(['TST1000', 'COS3110']), approvals: new Set(), courses, resolved, future: true }, '1/70');
      expect(result.eligible, `${credits} earned credits`).toBe(credits >= 100);
    }
  });

  it('keeps Materials instructor consent and Environmental Science summer fieldwork', () => {
    const materials = inputFor('central-science-materials');
    const mtt = materials.track.rules.find(r => r.code === 'MTT3901')!;
    expect(mtt.consent?.id).toBe('ci-mtt3901');
    expect(mtt.offeredTerms).toBeUndefined();
    expect(mtt.plannedTerms).toEqual(['S']);
    expect(buildCurriculumTrail(materials).mandatorySummer).toBe(true);
    const environment = inputFor('central-science-environment');
    expect(environment.track.rules.find(r => r.code === 'ENV3901')?.offeredTerms).toEqual(['S']);
    const trail = buildCurriculumTrail(environment);
    expect(trail.mandatorySummer).toBe(true);
    expect(trail.finishTerm).toBeNull();
    expect(trail.unplaced.some(r => r.details.join(' ').includes('ENV3901'))).toBe(true);
  });

  it('keeps regenerated source bundle and migrated course rules equal', () => {
    const bundle = JSON.parse(readFileSync(new URL('../data/curricula/science.json', import.meta.url), 'utf8')) as CurriculumBundle;
    for (const id of ['central-science-computerscience', 'central-science-materials', 'central-science-environment']) {
      expect(programmeDefinition(db, id)?.tracks.map(t => t.rules)).toEqual(bundle.programmes.find(p => p.id === id)?.tracks.map(t => t.rules));
    }
  });
});

it('076 upgrades a populated 075 database without changing student data or unrelated/source-distinct rules', () => {
  const old = new Database(':memory:');
  try {
    old.pragma('foreign_keys = OFF');
    for (const name of readdirSync(migrationDir).filter(f => f.endsWith('.sql') && f < '076_').sort()) old.exec(readFileSync(new URL(name, migrationDir), 'utf8'));
    old.pragma('foreign_keys = ON');
    seedDatabase(old, { reset: false });
    const user = findOrCreateUser(old, { email: 'practicum-existing@test' });
    old.prepare("INSERT INTO passed_courses (user_id,course_code,term_id) VALUES (?, 'RAM1101','S/68')").run(user);
    old.prepare("INSERT INTO enrollments (user_id,term_id,course_code,status,grade) VALUES (?, '2/68','RAM1111','PASSED','A')").run(user);
    const studentTables = ['user_profiles', 'passed_courses', 'enrollments'];
    const before = Object.fromEntries(studentTables.map(table => [table, old.prepare(`SELECT * FROM ${table}`).all()]));
    const environmentBefore = programmeDefinition(old, 'central-science-environment');
    const otherRule = { code: 'MTT3901', offeredTerms: ['S'], consent: { id: 'keep', name_th: 'คงไว้', name_en: 'Keep' }, source: { url: 'https://www.ru.ac.th/other-current-rule.pdf', pages: [1] } };
    const minorRule = { code: 'MTT3901', offeredTerms: ['S'], consent: otherRule.consent, prerequisite: { course: 'MTT2101' }, source: { url: guideUrl, pages: [59] } };
    old.prepare('INSERT INTO curriculum_minors (id,definition_json) VALUES (?,?)').run('practicum-migration-fixture', JSON.stringify({ id: 'fixture', rules: [minorRule, otherRule] }));
    old.prepare('INSERT INTO curriculum_global_rules (id,definition_json) VALUES (?,?)').run('practicum-global-fixture', JSON.stringify(minorRule));
    old.exec(correction);
    for (const table of studentTables) expect(old.prepare(`SELECT * FROM ${table}`).all()).toEqual(before[table]);
    expect(old.pragma('foreign_key_check')).toEqual([]);
    expect(programmeDefinition(old, 'central-science-environment')).toEqual(environmentBefore);
    const minor = JSON.parse((old.prepare("SELECT definition_json FROM curriculum_minors WHERE id='practicum-migration-fixture'").get() as { definition_json: string }).definition_json);
    expect(minor.rules).toEqual([{ ...minorRule, offeredTerms: undefined }, otherRule]);
    const global = JSON.parse((old.prepare("SELECT definition_json FROM curriculum_global_rules WHERE id='practicum-global-fixture'").get() as { definition_json: string }).definition_json);
    expect(global).toEqual({ ...minorRule, offeredTerms: undefined });
    const cs = programmeDefinition(old, 'central-science-computerscience')!.tracks[0].rules.find(r => r.code === 'COS3110')!;
    expect(cs).toMatchObject({ prerequisite: { earnedCredits: 100 }, source: { url: mr30Url, pages: [37] } });
    expect(cs.offeredTerms).toBeUndefined();
    const once = old.prepare('SELECT * FROM curriculum_global_rules ORDER BY id').all();
    old.exec(correction);
    expect(old.prepare('SELECT * FROM curriculum_global_rules ORDER BY id').all()).toEqual(once);
  } finally { old.close(); }
});
