import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { setSetting } from '../src/api.js';
import { curriculumInput } from '../src/curriculum/service.js';
import { buildCurriculumTrail } from '../src/curriculum/engine.js';

let db: DB;
let serial = 0;

beforeAll(() => {
  db = openDb(':memory:');
  seedDatabase(db, { reset: false });
  setSetting(db, 'current_term_id', '2/69');
});

afterAll(() => db.close());

function regionalStudent(
  programme: string,
  {
    summers = true,
    maxPerTerm = 21,
    termLimits = {},
    selections = {},
    currentCourses = ['RAM1213', 'RAM1301', 'RAM1302', 'RAM1311'],
  }: {
    summers?: boolean;
    maxPerTerm?: number;
    termLimits?: Record<string, number>;
    selections?: Record<string, string>;
    currentCourses?: string[];
  } = {},
) {
  const id = findOrCreateUser(db, { email: `regional-summer-${++serial}@test.invalid` });
  db.prepare(
    "UPDATE user_profiles SET university_id='ru',program_id=?,entry_year='69',entry_term='2',curriculum_track='standard',curriculum_selections=?,trail_max=?,trail_target='2/72',trail_summers=?,trail_term_limits=?,onboarded=1 WHERE user_id=?",
  ).run(programme, JSON.stringify(selections), maxPerTerm, summers ? 1 : 0, JSON.stringify(termLimits), id);
  const ins = db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', ?)");
  for (const code of currentCourses) ins.run(id, code);
  return id;
}

describe('regional campus summer term planning', () => {
  it.each<{ programme: string; selections: Record<string, string> }>([
    { programme: 'reg-law', selections: {} },
    { programme: 'reg-mgt', selections: {} },
    { programme: 'reg-pa', selections: {} },
    { programme: 'reg-cdm', selections: { minor: 'reg-minor-law' } },
  ])('$programme schedules S/69 when summers are enabled and omits summers when disabled', ({ programme, selections }) => {
    const withSummerId = regionalStudent(programme, { summers: true, selections });
    const withSummerInput = curriculumInput(db, withSummerId)!;
    const withSummerTrail = buildCurriculumTrail(withSummerInput);

    const s69 = withSummerTrail.terms.find((t) => t.term === 'S/69');
    expect(s69).toBeDefined();
    expect(s69!.kind).toBe('S');
    expect(s69!.credits).toBeGreaterThan(0);
    expect(s69!.credits).toBeLessThanOrEqual(9);
    expect(s69!.items.every((i) => i.confirmed === false)).toBe(true);
    expect(withSummerTrail.unplaced).toEqual([]);
    expect(withSummerTrail.finishTerm).not.toBeNull();

    const noSummerId = regionalStudent(programme, { summers: false, selections });
    const noSummerTrail = buildCurriculumTrail(curriculumInput(db, noSummerId)!);
    expect(noSummerTrail.terms.some((t) => t.kind === 'S')).toBe(false);
    expect(noSummerTrail.unplaced).toEqual([]);
  });

  it('respects a zero-credit skip override on S/69 for regional students', () => {
    const id = regionalStudent('reg-mgt', { summers: true, termLimits: { 'S/69': 0 } });
    const trail = buildCurriculumTrail(curriculumInput(db, id)!);
    const s69 = trail.terms.find((t) => t.term === 'S/69');
    expect(s69?.credits ?? 0).toBe(0);
    expect(trail.terms.some((t) => t.term === 'S/70' && t.credits > 0)).toBe(true);
  });
});
