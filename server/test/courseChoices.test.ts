import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { setResult } from '../src/results.js';
import { courseChoiceGroups } from '../src/courseChoices.js';
import { createApiRouter } from '../src/api.js';

let db: DB, server: Server, base: string, serial = 0;
beforeAll(async () => {
  db = openDb(':memory:'); seedDatabase(db, { reset: false });
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { req.user = { id: String(req.headers['x-student']) } as Express.User; next(); });
  app.use('/api', createApiRouter(db));
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => { server?.close(); db?.close(); });
function student(programme: string, year = '69', track: string | null = null) {
  const id = findOrCreateUser(db, { email: `choice-warning-${++serial}@test.invalid` });
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,entry_year=?,entry_term='2',curriculum_track=?,onboarded=1 WHERE user_id=?").run(programme, year, track, id);
  return id;
}

describe('picker choice quotas use the same programme rules as progress', () => {
  it.each(['bus-mkt','bus-mgt','bus-fin','bus-hrm','bus-ib','bus-adpr','bus-sbm','bus-tour','bus-acc','bus-accfin'])('%s exposes the real select-one Thai group and its passed courses', programme => {
    const user = student(programme);
    setResult(db, user, 'RAM1103', 'PASSED', 'A', '1/69');
    expect(courseChoiceGroups(db, user).find(group => group.id === 'GE_THAI')).toMatchObject({
      maxCourses: 1, limitCredits: 3, codes: ['RAM1101','RAM1102','RAM1103'], passedCodes: ['RAM1103'],
    });
  });
  it('exposes source-defined versioned group limits without legacy BBA groups', () => {
    const user = student('central-science-biology', '69', 'standard');
    const groups = courseChoiceGroups(db, user);
    expect(groups.some(group => group.id === 'GE_THAI')).toBe(false);
    expect(groups.find(group => group.codes.includes('BID4901'))).toMatchObject({
      maxCourses: 1, limitCredits: 1, codes: ['BID4901','BOT4901','MIC4901','ZOO4901'], passedCodes: [],
    });
  });
  it('does not invent quota rules for unsupported cohorts or missing tracks', () => {
    expect(courseChoiceGroups(db, student('law', '61'))).toEqual([]);
    expect(courseChoiceGroups(db, student('political-science'))).toEqual([]);
  });
  it('does not turn a minimum requirement into a maximum when the group has mixed course credits', () => {
    const user = student('central-science-biology', '69', 'standard');
    db.prepare("UPDATE courses SET credits=2 WHERE code='BOT4901'").run();
    try {
      expect(courseChoiceGroups(db, user).find(group => group.codes.includes('BID4901'))).toMatchObject({ maxCourses: 1, limitCredits: null });
    } finally { db.prepare("UPDATE courses SET credits=1 WHERE code='BOT4901'").run(); }
  });
  it('returns actual course credits and warnings metadata while permitting an over-quota registration', async () => {
    const user = student('bus-mkt'), headers = { 'content-type': 'application/json', 'x-student': user };
    const before = await (await fetch(base + '/term-courses', { headers })).json() as any;
    expect(before.options.find((course: any) => course.code === 'RAM1101').credits).toBe(3);
    expect(before.choiceGroups.find((group: any) => group.id === 'GE_THAI').maxCourses).toBe(1);
    const response = await fetch(base + '/term-courses', { method: 'PUT', headers, body: JSON.stringify({ codes: ['RAM1101','RAM1102'] }) });
    expect(response.status).toBe(200);
    const after = await (await fetch(base + '/term-courses', { headers })).json() as any;
    expect(after.chosen).toEqual(['RAM1101','RAM1102']);
    expect(after.choiceGroups).toEqual(before.choiceGroups);
  });
});
