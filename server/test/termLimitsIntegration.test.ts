import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { createApiRouter } from '../src/api.js';
import { createTrailRouter } from '../src/trailRoutes.js';
import { createPlannerRouter } from '../src/planner.js';
import { programmeDefinition } from '../src/curriculum/service.js';
import { resultRecords } from '../src/results.js';
import { termIndex } from '../src/trail.js';

let db: DB, server: Server, base = '', serial = 0;
const programmes = ['bus-mkt', 'central-science-computerscience', 'reg-mgt'];
beforeAll(async () => {
  db = openDb(':memory:'); seedDatabase(db, { reset: false });
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: { id: string } }).user = { id: String(req.headers['x-student']) }; next(); });
  app.use('/api', createApiRouter(db)); app.use('/api', createTrailRouter(db)); app.use('/api', createPlannerRouter(db));
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => { server?.close(); db?.close(); });
function student(programme: string) {
  db.prepare("UPDATE settings SET value='2/69' WHERE key='current_term_id'").run();
  const p = programmeDefinition(db, programme);
  const user = findOrCreateUser(db, { email: `term-limits-integration-${++serial}@test` });
  const faculty = (db.prepare('SELECT faculty_id FROM programs WHERE id=?').get(programme) as { faculty_id: string }).faculty_id;
  db.prepare("UPDATE user_profiles SET university_id='ru',faculty_id=?,program_id=?,entry_year='69',entry_term='2',curriculum_track=?,curriculum_selections='{}',trail_target='2/80',trail_max=22,trail_summers=1,onboarded=1 WHERE user_id=?")
    .run(faculty, programme, p?.tracks[0].id ?? null, user);
  return user;
}
async function request(user: string, path: string, body?: unknown, method = 'PUT') {
  const response = await fetch(base + path, { method: body === undefined ? 'GET' : method, headers: { 'x-student': user, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, body: await response.json() as any };
}
const codes = (payload: any) => payload.trail.terms.flatMap((term: any) => term.items.flatMap((item: any) => item.code ? [item.code] : []));
function checkPlan(payload: any, limits: Record<string, number>) {
  expect(payload.available).toBe(true); expect(payload.goal.termLimits).toEqual(limits);
  expect(payload.trail.unplaced).toEqual([]);
  expect(payload.trail.finishTerm).not.toBeNull();
  expect(new Set(codes(payload)).size).toBe(codes(payload).length);
  for (const term of payload.trail.terms) {
    const max = limits[term.term] ?? (term.kind === 'S' ? 9 : 22);
    expect(term.max, term.term).toBe(max);
    expect(term.credits, term.term).toBeLessThanOrEqual(max);
    expect(term.credits).toBe(term.items.reduce((n: number, item: any) => n + item.credits, 0));
    if (max === 0) {
      expect(term.kind).toBe('S'); expect(term.credits).toBe(0); expect(term.items).toEqual([]);
    }
  }
  expect(payload.trail.terms.reduce((n: number, term: any) => n + term.credits, 0)).toBe(payload.trail.credits.left);
}

describe('saved term loads reach all downstream planning consumers', () => {
  it.each(programmes)('%s returns one consistent recomputed plan and recommendation after a save', async programme => {
    const user = student(programme);
    const before = (await request(user, '/trail')).body;
    const limits = { '2/69': 9, 'S/69': 0, '1/70': 12, '2/70': 18, 'S/70': 6 };
    const saved = await request(user, '/trail/term-limits', { termLimits: limits });
    expect(saved.status).toBe(200); checkPlan(saved.body, limits);
    expect(saved.body.goal).toMatchObject({ target: '2/80', maxPerTerm: 22, summers: true });
    expect(saved.body.trail.terms).not.toEqual(before.trail.terms);
    expect(saved.body.trail.terms.find((term: any) => term.term === 'S/69')).toMatchObject({ max: 0, credits: 0, items: [] });
    expect(termIndex(saved.body.trail.finishTerm)).toBeGreaterThanOrEqual(termIndex(before.trail.finishTerm));
    const reloaded = (await request(user, '/trail')).body;
    expect(reloaded.trail).toEqual(saved.body.trail); expect(reloaded.thisTerm).toEqual(saved.body.thisTerm);
    const suggestions = (await request(user, '/trail/suggested')).body;
    const thisTerm = saved.body.trail.terms.find((term: any) => term.term === '2/69');
    expect([...suggestions.codes].sort()).toEqual(thisTerm.items.map((item: any) => item.code).filter(Boolean).sort());
    expect(suggestions.credits).toBe(thisTerm.credits); expect(suggestions.credits).toBeLessThanOrEqual(9);
    expect(saved.body.thisTerm.courses.filter((course: any) => course.suggested).map((course: any) => course.code).sort()).toEqual([...suggestions.codes].sort());
    // Recommendations do not silently become actual registrations or inflate dashboard counts.
    expect((await request(user, '/today')).body.chosenCourses).toBe(0);
    expect((await request(user, '/term-courses')).body.chosen).toEqual([]);
  });

  it.each(programmes)('%s preserves current registrations, earned credits and grades while future terms change', async programme => {
    const user = student(programme);
    db.prepare("INSERT INTO passed_courses(user_id,course_code,term_id,grade) VALUES(?,'RAM1111','S/65','A')").run(user);
    const suggestions = (await request(user, '/trail/suggested')).body;
    const chosen = suggestions.codes.slice(0, 2);
    expect(chosen).toHaveLength(2);
    expect((await request(user, '/term-courses', { codes: chosen })).status).toBe(200);
    const gradeBefore = (await request(user, '/plan')).body;
    const resultsBefore = resultRecords(db, user);
    const limits = { '1/70': 9, '2/70': 12, 'S/69': 0 };
    const saved = await request(user, '/trail/term-limits', { termLimits: limits });
    expect(saved.status).toBe(200); checkPlan(saved.body, limits);
    expect(saved.body.chosenThisTerm).toBe(chosen.length);
    expect((await request(user, '/today')).body.chosenCourses).toBe(chosen.length);
    expect((await request(user, '/term-courses')).body.chosen.sort()).toEqual([...chosen].sort());
    expect(saved.body.thisTerm.courses.filter((c: any) => c.registered).map((c: any) => c.code).sort()).toEqual([...chosen].sort());
    expect(saved.body.trail.credits.done).toBe(3);
    expect(saved.body.trail.credits.thisTerm).toBe(chosen.reduce((n: number, code: string) => n + (db.prepare('SELECT credits FROM courses WHERE code=?').get(code) as { credits: number }).credits, 0));
    for (const code of [...chosen, 'RAM1111']) expect(codes(saved.body)).not.toContain(code);
    expect((await request(user, '/plan')).body).toEqual(gradeBefore);
    expect(resultRecords(db, user)).toEqual(resultsBefore);
    const other = student(programme);
    expect((await request(other, '/trail')).body.goal.termLimits).toEqual({});
    const cleared = await request(user, '/trail/term-limits', { termLimits: {} });
    expect(cleared.status).toBe(200); checkPlan(cleared.body, {});
    expect(cleared.body.goal).toMatchObject({ target: '2/80', maxPerTerm: 22, summers: true });
    expect((await request(user, '/today')).body.chosenCourses).toBe(chosen.length);
  });

  it('applies the saved next-term cap to enrolment recommendations when the calendar advances', async () => {
    const user = student('bus-mkt');
    const limits = { '2/69': 9, 'S/69': 0, '1/70': 12, '2/70': 18 };
    expect((await request(user, '/trail/term-limits', { termLimits: limits })).status).toBe(200);
    // Synthetic publication fixture: a newly announced regular term uses this known course set.
    db.prepare("INSERT OR REPLACE INTO term_offerings(term_id,course_code,name_en,sessions,credits,exam_date,exam_slot,notes) SELECT '1/70',course_code,name_en,sessions,credits,exam_date,exam_slot,notes FROM term_offerings WHERE term_id='2/69'").run();
    db.prepare("UPDATE settings SET value='1/70' WHERE key='current_term_id'").run();
    const payload = (await request(user, '/trail')).body;
    expect(payload.currentTerm).toBe('1/70');
    expect(payload.goal.termLimits).toEqual({ '1/70': 12, '2/70': 18 });
    const suggestions = (await request(user, '/trail/suggested')).body;
    expect(suggestions.term).toBe('1/70'); expect(suggestions.credits).toBe(12);
    expect(suggestions.codes).toHaveLength(4);
    expect(payload.thisTerm.courses.filter((c: any) => c.suggested).map((c: any) => c.code).sort()).toEqual([...suggestions.codes].sort());
    expect((await request(user, '/today')).body.chosenCourses).toBe(0);
    expect((await request(user, '/term-courses', { codes: suggestions.codes })).status).toBe(200);
    expect((await request(user, '/today')).body.chosenCourses).toBe(4);
    const registered = (await request(user, '/trail')).body;
    expect(registered.chosenThisTerm).toBe(4); expect(registered.trail.credits.thisTerm).toBe(12);
    expect(registered.trail.terms[0].term).not.toBe('1/70');
  });

  it('allows one graduating term up to 30 regular / 18 summer credits and rejects multiple over-limit terms or values above cap', async () => {
    const user = student('bus-mkt');
    const ok = await request(user, '/trail/term-limits', { termLimits: { '2/71': 30 } });
    expect(ok.status).toBe(200);
    expect(ok.body.goal.termLimits).toEqual({ '2/71': 30 });
    expect(ok.body.limits.graduatingRegular).toBe(30);
    expect(ok.body.limits.graduatingSummer).toBe(18);
    const okSummer = await request(user, '/trail/term-limits', { termLimits: { 'S/70': 18 } });
    expect(okSummer.status).toBe(200);
    expect(okSummer.body.goal.termLimits).toEqual({ 'S/70': 18 });
    // Rejects two over-limit terms (regular+regular, summer+regular, summer+summer), regular > 30, and summer > 18.
    expect((await request(user, '/trail/term-limits', { termLimits: { '1/71': 25, '2/71': 28 } })).status).toBe(400);
    expect((await request(user, '/trail/term-limits', { termLimits: { 'S/70': 15, '2/71': 28 } })).status).toBe(400);
    expect((await request(user, '/trail/term-limits', { termLimits: { 'S/69': 15, 'S/70': 12 } })).status).toBe(400);
    expect((await request(user, '/trail/term-limits', { termLimits: { '2/71': 31 } })).status).toBe(400);
    expect((await request(user, '/trail/term-limits', { termLimits: { 'S/70': 19 } })).status).toBe(400);
  });
});
