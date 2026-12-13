import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import Database from 'better-sqlite3';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { buildCurriculumTrail } from '../src/curriculum/engine.js';
import { allocate } from '../src/curriculum/requirements.js';
import { curriculumInput, curriculumState, curriculumSupport, programmeDefinition } from '../src/curriculum/service.js';
import type { CurriculumBundle, Requirement } from '../src/curriculum/types.js';

const bundle = JSON.parse(readFileSync(new URL('../data/curricula/humanities-other.json', import.meta.url), 'utf8')) as CurriculumBundle;
const programmes = bundle.programmes.filter(p => p.id !== 'political-science');
let db: DB, serial = 0;
beforeAll(() => { db = openDb(':memory:'); seedDatabase(db, { reset: false }); });
afterAll(() => db.close());
function student(id: string, year: number, track: string, cap = 22) {
  const user = findOrCreateUser(db, { email: `historical-humanities-${++serial}@test.invalid` });
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,entry_year=?,entry_term='1',curriculum_track=?,trail_target='2/80',trail_summers=1,trail_max=?,onboarded=1 WHERE user_id=?").run(id, String(year), track, cap, user);
  const selections: Record<string, string> = {};
  for (let attempt = 0; attempt < 8; attempt++) {
    const pending = curriculumState(db, user)!.resolved!.choices.filter(choice => !choice.selected);
    if (!pending.length) break;
    const minor = id === 'mass-communication' ? 'eco-minor-economics' : 'hum-minor-history';
    for (const choice of pending) selections[choice.id] = (choice.options.find(option => option.id === minor || option.id === 'regular') ?? choice.options[0]).id;
    db.prepare('UPDATE user_profiles SET curriculum_selections=? WHERE user_id=?').run(JSON.stringify(selections), user);
  }
  return user;
}
function find(nodes: Requirement[], id: string): Requirement | undefined {
  for (const node of nodes) {
    if (node.id === id) return node;
    const nested = find(node.children ?? [], id);
    if (nested) return nested;
  }
}

describe('historical central Humanities, Law, HRD and Mass Communication', () => {
  it('adds historical versions without modifying current requirements, existing course identities, offerings or student history', () => {
    const previous = new Database(':memory:');
    const directory = new URL('../migrations/', import.meta.url);
    try {
      previous.pragma('foreign_keys=OFF');
      for (const file of readdirSync(directory).filter(file => file.endsWith('.sql') && file < '086_').sort()) previous.exec(readFileSync(new URL(file,directory),'utf8'));
      previous.pragma('foreign_keys=ON');
      seedDatabase(previous,{reset:false});
      const user = findOrCreateUser(previous,{email:'humanities-migration-preservation@test.invalid'});
      previous.prepare("UPDATE user_profiles SET program_id='hum-thai',entry_year='2565',entry_term='1',onboarded=1 WHERE user_id=?").run(user);
      previous.prepare("INSERT INTO passed_courses(user_id,course_code,grade,term_id) VALUES (?,'THA1001','A','1/65')").run(user);
      previous.prepare("INSERT INTO plan_items(user_id,course_code,term_id) VALUES (?,'THA1002','2/69')").run(user);
      const definitions = (table:string,omit:string[]) => previous.prepare(`SELECT definition_json FROM ${table} ORDER BY definition_json`).all().map((row:any) => {
        const value = JSON.parse(row.definition_json);
        for (const key of omit) delete value[key];
        return value;
      }).sort((a:any,b:any) => a.id.localeCompare(b.id));
      const records = () => Object.fromEntries(['user_profiles','passed_courses','plan_items'].map(table => [table,previous.prepare(`SELECT * FROM ${table} WHERE user_id=?`).all(user)]));
      const beforeRecords = records();
      const beforeProgrammes = definitions('curriculum_programs',['cohort','sources','cohortVariants']);
      const beforeMinors = definitions('curriculum_minors',['cohortVariants']);
      const beforeCourses = previous.prepare('SELECT * FROM courses ORDER BY code').all();
      const beforeOfferings = previous.prepare('SELECT * FROM term_offerings ORDER BY term_id,course_code').all();
      const beforeRules = previous.prepare('SELECT * FROM curriculum_global_rules ORDER BY id').all();
      previous.exec(readFileSync(new URL('086_historical_humanities_law.sql',directory),'utf8'));
      expect(definitions('curriculum_programs',['cohort','sources','cohortVariants'])).toEqual(beforeProgrammes);
      expect(definitions('curriculum_minors',['cohortVariants'])).toEqual(beforeMinors);
      for (const course of beforeCourses as {code:string}[]) expect(previous.prepare('SELECT * FROM courses WHERE code=?').get(course.code)).toEqual(course);
      expect(previous.prepare('SELECT * FROM term_offerings ORDER BY term_id,course_code').all()).toEqual(beforeOfferings);
      expect(previous.prepare('SELECT * FROM curriculum_global_rules ORDER BY id').all()).toEqual(beforeRules);
      expect(records()).toEqual(beforeRecords);
      expect(previous.pragma('foreign_key_check')).toEqual([]);
    } finally { previous.close(); }
  });
  it('selects verified 2565–2569 requirements without changing any 2569 track', () => {
    for (const programme of programmes) {
      for (const year of [2565,2566,2567,2568,2569]) expect(curriculumSupport(db, { program_id: programme.id, entry_year: String(year) }).status, `${programme.id}/${year}`).toBe('verified');
      expect(programmeDefinition(db, programme.id, 2569)?.tracks).toEqual(programme.tracks);
      expect(curriculumSupport(db, { program_id: programme.id, entry_year: programme.id === 'law' || programme.id === 'mass-communication' ? '2561' : '2564' }).status).toBe('unsupported_cohort');
    }
  });
  it('uses the nine historical compulsory Sociology track courses, rather than thirteen later alternatives', () => {
    for (const track of ['plan-1','plan-2']) {
      const old = programmeDefinition(db, 'hum-sociology-anthropology', 2567)!.tracks.find(t => t.id === track)!;
      expect(find(old.requirements, 'major-track')).toMatchObject({ kind: 'required', credits: 27 });
      expect(find(old.requirements, 'major-track')!.codes).toHaveLength(9);
      const current = programmeDefinition(db, 'hum-sociology-anthropology', 2568)!.tracks.find(t => t.id === track)!;
      expect(find(current.requirements, 'major-track')).toMatchObject({ kind: 'pool', minCourses: 9, maxCourses: 9 });
      expect(find(current.requirements, 'major-track')!.codes).toHaveLength(13);
    }
  });
  it('keeps the annual HRD, Mass Communication and Oriental choice pools distinct', () => {
    for (const year of [2565,2566,2567,2568]) {
      const hrd = programmeDefinition(db, 'hrd', year)!.tracks[0].requirements;
      expect(find(hrd, 'ge-adaptation')!.codes).not.toContain('RAM1143');
      expect(find(hrd, 'ge-entrepreneur')!.codes).not.toContain('RAM1215');
      const mass = programmeDefinition(db, 'mass-communication', year)!.tracks[0].requirements;
      expect(find(mass, 'major-elective')!.codes).not.toContain('CDM4216');
      expect(find(mass, 'major-elective')!.codes).not.toContain('CDM4412');
      expect(find(mass, 'major-elective')!.codes!.includes('CDM4316')).toBe(year === 2568);
    }
    expect(find(programmeDefinition(db, 'hrd', 2569)!.tracks[0].requirements, 'ge-adaptation')!.codes).toContain('RAM1143');
    for (const track of programmeDefinition(db, 'hum-oriental-languages-cultures', 2567)!.tracks) {
      expect(find(track.requirements, 'olc-general')!.codes).not.toContain('ANT1013');
      expect(find(track.requirements, 'olc-culture')!.codes).not.toContain('JPN1201');
    }
  });
  it('applies the 2565 Culture for Tourism minor and the later 2566 revision through the shared registry', () => {
    for (const year of [2565,2566]) {
      const user = student('hum-thai', year, 'standard');
      const minors = curriculumInput(db, user)!.minors;
      const culture = minors.find(minor => minor.id === 'hum-minor-culture-tourism')!;
      expect(find(culture.requirements, 'culture-fixed')!.codes).toEqual(year === 2565 ? ['CRT1003','CRT2009','CRT3041'] : ['CRT1003','CRT2002','CRT2009']);
      const history = minors.find(minor => minor.id === 'hum-minor-history')!;
      expect(find(history.requirements, 'history-elective')!.codes!.includes('HIS3501')).toBe(year !== 2565);
      const tourism = minors.find(minor => minor.id === 'hum-minor-history-tourism')!;
      expect(find(tourism.requirements, 'tourism-elective')!.codes!.includes('HIT3306')).toBe(year !== 2565);
      for (const code of culture.requirements.flatMap(requirement => requirement.codes ?? [])) expect(db.prepare('SELECT credits FROM courses WHERE code=?').get(code), code).toEqual({ credits: 3 });
    }
  });
  it('builds complete plans for every changed historical track at 18, 21 and 22 credits', () => {
    const failures: unknown[] = [];
    for (const programme of programmes) for (const variant of programme.cohortVariants ?? []) for (const track of variant.tracks) for (const cap of [18,21,22]) {
      const user = student(programme.id, variant.cohort.entryFrom, track.id, cap);
      const input = curriculumInput(db, user)!, state = curriculumState(db, user)!;
      const plan = buildCurriculumTrail(input);
      const codes = new Set(plan.terms.flatMap(term => term.items.flatMap(item => item.code ? [item.code] : [])));
      const allocation = allocate(state.resolved!, codes, state.courses);
      const credits = plan.terms.reduce((sum, term) => sum + term.credits, 0);
      if (!plan.finishTerm || plan.unplaced.length || !allocation.complete || credits !== variant.totalCredits || plan.terms.some(term => term.credits > term.max)) failures.push({ programme: programme.id, year: variant.cohort.entryFrom, track: track.id, cap, credits, unplaced: plan.unplaced });
    }
    expect(failures).toEqual([]);
  }, 90_000);
  it('caps bus-minor-management at 15 credits (6 required + 9 elective) for mass-communication across 2565–2569', () => {
    for (const year of [2565, 2566, 2567, 2568, 2569]) {
      const user = findOrCreateUser(db, { email: `mc-mgt-minor-${year}@test.invalid` });
      db.prepare("UPDATE user_profiles SET university_id='ru',program_id='mass-communication',entry_year=?,entry_term='1',curriculum_track='standard',curriculum_selections=?,trail_target='2/80',trail_summers=1,trail_max=22,onboarded=1 WHERE user_id=?").run(String(year), JSON.stringify({ minor: 'bus-minor-management', capstone: 'regular' }), user);
      const state = curriculumState(db, user)!;
      const minorGroups = state.resolved!.leaves.filter(leaf => leaf.category === 'MINOR');
      expect(minorGroups.reduce((sum, g) => sum + g.credits, 0), `year ${year}`).toBe(15);
      expect(state.resolved!.leaves.reduce((sum, g) => sum + g.credits, 0), `total ${year}`).toBe(126);
      const alloc = allocate(state.resolved!, new Set(['MGT1001', 'MGT2101', 'MGT2102', 'MGT3101', 'MGT3102']), state.courses);
      const minorAlloc = alloc.groups.filter(g => g.category === 'MINOR');
      expect(minorAlloc.every(g => g.complete), `complete ${year}`).toBe(true);
      expect(minorAlloc.reduce((sum, g) => sum + g.earned, 0), `earned ${year}`).toBe(15);
      const plan = buildCurriculumTrail(curriculumInput(db, user)!);
      expect(plan.unplaced).toEqual([]);
      expect(plan.terms.reduce((sum, t) => sum + t.credits, 0)).toBe(126);
    }
  });
});
