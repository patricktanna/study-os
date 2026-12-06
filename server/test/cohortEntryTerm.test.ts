import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { createApiRouter } from '../src/api.js';
import { createProfileCatalogRouter } from '../src/profileCatalog.js';
import { createTrailRouter } from '../src/trailRoutes.js';
import { curriculumInput, curriculumState, curriculumSupport, curriculumView, programmeDefinition } from '../src/curriculum/service.js';

let db: DB, server: Server, base: string, serial = 0;
const programmes = [
  ['central-education-health-physical', 151, 160],
  ['central-education-industrial-agriculture', 152, 157],
] as const;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-06T10:00:00Z'));
  db = openDb(':memory:'); seedDatabase(db, { reset: false });
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { req.user = { id: String(req.headers['x-student']) } as Express.User; next(); });
  for (const router of [createApiRouter(db), createProfileCatalogRouter(db), createTrailRouter(db)]) app.use('/api', router);
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => { server?.close(); db?.close(); vi.useRealTimers(); });

function student(programme: string, year = '67', term: string | null = '1') {
  const user = findOrCreateUser(db, { email: `cohort-entry-term-${++serial}@test.invalid` });
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,faculty_id=(SELECT faculty_id FROM programs WHERE id=?),entry_year=?,entry_term=?,curriculum_track=NULL,onboarded=1 WHERE user_id=?")
    .run(programme, programme, year, term, user);
  return user;
}
async function request(user: string, path: string, body?: unknown) {
  const response = await fetch(base + path, { method: body === undefined ? 'GET' : 'PUT', headers: { 'content-type': 'application/json', 'x-student': user }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, body: await response.json() as any };
}
function studyRecords(user: string) {
  return {
    passed: db.prepare('SELECT * FROM passed_courses WHERE user_id=? ORDER BY course_code').all(user),
    enrolled: db.prepare('SELECT * FROM enrollments WHERE user_id=? ORDER BY course_code,term_id').all(user),
    planned: db.prepare('SELECT * FROM plan_items WHERE user_id=? ORDER BY id').all(user),
    goal: db.prepare('SELECT trail_target,trail_max,trail_summers,trail_term_limits,target_years FROM user_profiles WHERE user_id=?').get(user),
  };
}

describe('official curriculum eligibility starts at the documented entry term', () => {
  it.each(programmes)('%s accepts only term2/summer of2567, including Gregorian and shortened years', (programme, total) => {
    for (const year of ['67', '2567', '2024']) for (const term of [null, '1', '2', 'S']) {
      const user = student(programme, year, term);
      const supported = term === '2' || term === 'S';
      expect(curriculumSupport(db, { program_id: programme, entry_year: year, entry_term: term }).status, `${year}/${term}`).toBe(supported ? 'verified' : 'unsupported_cohort');
      const state = curriculumState(db, user)!;
      expect(state.cohortSupported).toBe(supported);
      const view = curriculumView(db, user)!;
      expect(view.cohortSupported).toBe(supported);
      if (supported) {
        expect(state.programme).toMatchObject({ totalCredits: total, cohort: { entryFrom: 2567, entryTo: 2567, entryFromTerm: '2' } });
        expect(view.groups.length).toBeGreaterThan(0);
        expect(curriculumInput(db, user)?.programme.totalCredits).toBe(total);
      } else {
        expect(view).toMatchObject({ groups: [], tracks: [], trackId: null, approvals: [], selections: {} });
        expect(curriculumInput(db, user)).toBeNull();
      }
    }
  });

  it.each(programmes)('%s keeps the independently verified earlier and later cohorts available', (programme, total, oldTotal) => {
    for (const year of [2565, 2566, 2568, 2569]) for (const term of ['1', '2', 'S']) {
      expect(curriculumSupport(db, { program_id: programme, entry_year: String(year), entry_term: term }).status).toBe('verified');
      expect(programmeDefinition(db, programme, year, term)?.totalCredits).toBe(year <= 2566 ? oldTotal : total);
    }
  });

  it.each(programmes)('%s term1 entrants can still save current classes and see their timetable/exams', async programme => {
    const user = student(programme);
    expect((await request(user, '/profile')).body.curriculum_support.status).toBe('unsupported_cohort');
    const picker = (await request(user, '/term-courses')).body;
    const offered = db.prepare("SELECT course_code FROM term_offerings WHERE term_id='2/69' ORDER BY course_code").all() as { course_code: string }[];
    expect(picker.planningState).toBe('UNSUPPORTED_COHORT');
    expect(picker.options.map((course: any) => course.code)).toEqual(offered.map(course => course.course_code));
    expect(picker.options.every((course: any) => course.category === 'OFFERED' && course.curriculum_groups.length === 0)).toBe(true);
    const course = picker.options.find((option: any) => option.classes && option.exam_date && option.exam_slot);
    expect(course).toBeTruthy();
    expect((await request(user, '/term-courses', { codes: [course.code] })).status).toBe(200);
    expect((await request(user, '/schedule/week')).body.classes.some((item: any) => item.course_code === course.code)).toBe(true);
    expect((await request(user, '/exams')).body.exams).toContainEqual(expect.objectContaining({ course_code: course.code, date: course.exam_date, slot: course.exam_slot }));
    expect((await request(user, '/trail')).body).toMatchObject({ available: false, reason: 'UNSUPPORTED_COHORT' });
  });

  it.each(programmes)('%s profile term edits select the right curriculum without changing study records or goals', async (programme, total) => {
    const user = student(programme);
    db.prepare("UPDATE user_profiles SET curriculum_selections=?,curriculum_approvals='[\"old-consent\"]',curriculum_preferences='[\"RAM1101\"]',trail_target='2/73',trail_summers=1,trail_max=21,trail_term_limits='{\"1/70\":18}',target_years=5 WHERE user_id=?")
      .run(JSON.stringify({ 'old-choice': 'old-option' }), user);
    db.prepare("INSERT INTO passed_courses(user_id,course_code,term_id,grade) VALUES(?,'LAW1102','1/67','A')").run(user);
    db.prepare("INSERT INTO enrollments(user_id,course_code,term_id,status,grade) VALUES(?,'MKT2101','2/68','FAILED','F')").run(user);
    expect((await request(user, '/term-courses', { codes: ['ACC1103'] })).status).toBe(200);
    const before = studyRecords(user);
    const saved = await request(user, '/profile', { entry_term: '2' });
    expect(saved.status).toBe(200);
    expect(saved.body.curriculum_support).toMatchObject({ status: 'verified', entryYear: 2567, entryFromTerm: '2' });
    expect(curriculumState(db, user)?.programme.totalCredits).toBe(total);
    expect(db.prepare('SELECT entry_year,entry_term,curriculum_selections,curriculum_approvals,curriculum_preferences FROM user_profiles WHERE user_id=?').get(user))
      .toEqual({ entry_year: '67', entry_term: '2', curriculum_selections: '{}', curriculum_approvals: '[]', curriculum_preferences: '[]' });
    expect(studyRecords(user)).toEqual(before);
    const picker = (await request(user, '/term-courses')).body;
    expect(picker.planningState).toBe('READY'); expect(picker.chosen).toEqual(['ACC1103']);
    expect(picker.options.length).toBeGreaterThan(0);
    expect(picker.options.some((option: any) => option.code === 'ACC1103')).toBe(true);
    expect(picker.groups.some((group: any) => group.id === 'CURRENT_OFFERINGS')).toBe(false);

    db.prepare("UPDATE user_profiles SET curriculum_track=?,curriculum_selections='{\"choice\":\"saved\"}',curriculum_approvals='[\"saved\"]',curriculum_preferences='[\"RAM1101\"]' WHERE user_id=?")
      .run(curriculumState(db, user)!.track!.id, user);
    const reverted = await request(user, '/profile', { entry_term: '1' });
    expect(reverted.status).toBe(200);
    expect(reverted.body.curriculum_support.status).toBe('unsupported_cohort');
    expect(db.prepare('SELECT curriculum_track,curriculum_selections,curriculum_approvals,curriculum_preferences FROM user_profiles WHERE user_id=?').get(user))
      .toEqual({ curriculum_track: null, curriculum_selections: '{}', curriculum_approvals: '[]', curriculum_preferences: '[]' });
    expect(studyRecords(user)).toEqual(before);
    expect((await request(user, '/term-courses')).body).toMatchObject({ planningState: 'UNSUPPORTED_COHORT', chosen: ['ACC1103'] });
  });

  it('publishes term boundaries and historical totals in the programme catalogue', async () => {
    const user = student('law');
    const catalogue = (await request(user, '/catalog/programs')).body;
    for (const [id, total] of programmes) {
      const programme = catalogue.find((row: any) => row.id === id);
      const variant = programmeDefinition(db, id, 2567, '2')!;
      expect(programme.cohort_variants).toContainEqual(expect.objectContaining({ entry_from: 2567, entry_to: 2567, entry_from_term: '2', total_credits: total, tracks: variant.tracks.map(({ id, name_th, name_en }) => ({ id, name_th, name_en })) }));
      const base = programmeDefinition(db, id)!;
      expect(programme.entry_from_term).toBe(base.cohort.entryFromTerm);
      expect(programme.entry_to_term).toBe(base.cohort.entryToTerm);
    }
  });

  it('treats a legacy missing entry term as term1 without clearing choices on an unrelated save', async () => {
    const user = student('law', '67', null);
    db.prepare("UPDATE user_profiles SET curriculum_track='standard',curriculum_selections='{\"choice\":\"saved\"}',curriculum_approvals='[\"saved\"]',curriculum_preferences='[\"LAW1102\"]' WHERE user_id=?").run(user);
    expect((await request(user, '/profile', { target_years: 5 })).status).toBe(200);
    expect(db.prepare('SELECT entry_term,curriculum_selections,curriculum_approvals,curriculum_preferences FROM user_profiles WHERE user_id=?').get(user))
      .toEqual({ entry_term: null, curriculum_selections: '{"choice":"saved"}', curriculum_approvals: '["saved"]', curriculum_preferences: '["LAW1102"]' });
  });
});
