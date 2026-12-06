import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { buildCurriculumTrail } from '../src/curriculum/engine.js';
import { allocate } from '../src/curriculum/requirements.js';
import { curriculumInput, curriculumState, programmeDefinition } from '../src/curriculum/service.js';

let db: DB;
beforeAll(() => { db = openDb(':memory:'); seedDatabase(db, { reset: false }); });
afterAll(() => db.close());
const cases = [
  ['central-education-health-physical',151],
  ['central-education-industrial-agriculture',152],
] as const;

describe('the official term-2/2567 B.Ed. admission addendum', () => {
  it('retains the explicit HED3505 requirement and paired teaching practicum', () => {
    const definition = programmeDefinition(db, 'central-education-health-physical', 2567, '2')!;
    const track = definition.tracks[0];
    const health = track.requirements.find(node => node.id === 'health-required')!;
    expect(health).toMatchObject({ credits:33, kind:'required', source:{ pages:[20] } });
    expect(health.codes).toHaveLength(11);
    expect(health.codes).toContain('HED3505');
    expect(track.rules.find(rule => rule.code === 'HED3701')?.corequisite).toEqual({ course:'HED3702' });
    expect(track.rules.find(rule => rule.code === 'HED3702')?.corequisite).toEqual({ course:'HED3701' });
  });

  it.each(cases)('plans the complete %s degree at 18, 21 and 22 credits', (program, total) => {
    for (const cap of [18,21,22]) {
      const user = findOrCreateUser(db, { email:`term2-education-${program}-${cap}@test.invalid` });
      db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,entry_year='2567',entry_term='2',curriculum_track='standard',trail_target='2/80',trail_max=?,trail_summers=1,onboarded=1 WHERE user_id=?").run(program,cap,user);
      const state = curriculumState(db,user)!;
      const trail = buildCurriculumTrail(curriculumInput(db,user)!);
      expect(state.cohortSupported).toBe(true);
      expect(trail.terms.reduce((sum,term) => sum + term.credits, 0)).toBe(total);
      expect(trail.terms.every(term => term.credits <= term.max)).toBe(true);
      expect(trail.unplaced).toEqual([]);
      const codes = new Set(trail.terms.flatMap(term => term.items.flatMap(item => item.code ? [item.code] : [])));
      expect(allocate(state.resolved!,codes,state.courses).complete).toBe(true);
    }
  });
});
