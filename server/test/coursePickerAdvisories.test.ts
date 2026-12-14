import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { createApiRouter } from '../src/api.js';
import { offeringWarnings } from '../src/offeringWarnings.js';
import { noScheduledLectures } from '../src/termSchedule.js';
import { curriculumCatalogue } from '../src/curriculum/catalogue.js';
import { curriculumProgress, curriculumState } from '../src/curriculum/service.js';
import { allocate } from '../src/curriculum/requirements.js';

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
function student(programme = 'law', year = '68') {
  const user = findOrCreateUser(db, { email: `course-advisories-${++serial}@test.invalid` });
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,entry_year=?,entry_term='1',onboarded=1 WHERE user_id=?").run(programme, year, user);
  return user;
}
async function request(user: string, path: string, body?: unknown) {
  const result = await fetch(base + path, { method: body === undefined ? 'GET' : 'PUT', headers: { 'x-student': user, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: result.status, body: await result.json() as any };
}
const bounded = 'สำหรับนักศึกษารหัส 62-64 ลงทะเบียนเรียน';

describe('registrar student-ID warnings remain advisory', () => {
  it.each(['68', '2568', '2025', '๒๕๖๘'])('warns an entrant recorded as %s about the official62–64 range', year => {
    expect(offeringWarnings(bounded, year, 'law')).toMatchObject([{ kind: 'cohort' }]);
  });
  it.each(['62', '63', '64'])('includes both endpoints and interior year%s', year => {
    expect(offeringWarnings(bounded, year, 'law')).toEqual([]);
  });
  it('handles onwards, spaced ranges, Thai digits and alternative clauses without inventing a single cutoff', () => {
    const onward = 'สำหรับนักศึกษารหัส 65... เป็นต้นไปลงทะเบียนเรียน';
    expect(offeringWarnings(onward, '64', 'law')).toMatchObject([{ kind: 'cohort' }]);
    expect(offeringWarnings(onward, '65', 'law')).toEqual([]);
    expect(offeringWarnings(onward, '69', 'law')).toEqual([]);
    expect(offeringWarnings('สำหรับนักศึกษารหัส ๖๒ – ๖๔ ลงทะเบียนเรียน', '64', 'law')).toEqual([]);
    expect(offeringWarnings(`${bounded}\n${onward}`, '68', 'law')).toEqual([]);
    for (const year of [null, undefined, '', 'invalid']) expect(offeringWarnings(bounded, year, 'law')).toEqual([]);
    expect(offeringWarnings('PR: ACC1101', '68', 'law')).toEqual([]);
  });
  it('warns both excluded Accounting programmes but does not exclude another faculty', () => {
    const note = (db.prepare("SELECT notes FROM term_offerings WHERE term_id='2/69' AND course_code='ACC2133'").get() as { notes: string }).notes;
    for (const programme of ['bus-acc', 'bus-accfin']) expect(offeringWarnings(note, '64', programme)).toMatchObject([{ kind: 'programme' }]);
    expect(offeringWarnings(note, '64', 'law')).toEqual([]);
    expect(offeringWarnings(note, '68', 'bus-acc').map(warning => warning.kind)).toEqual(['cohort', 'programme']);
    expect(offeringWarnings('NOT OPEN FOR ACCOUNTING STUDENTS', '64', 'bus-accfin')).toEqual([]);
  });
  it('does not turn a faculty quota or an old cohort’s prerequisite into course-wide eligibility', () => {
    for (const code of ['ENS3101', 'MTT4804']) {
      const note = (db.prepare("SELECT notes FROM term_offerings WHERE term_id='2/69' AND course_code=?").get(code) as { notes: string }).notes;
      expect(offeringWarnings(note, '68', 'law'), code).toEqual([]);
    }
    expect(offeringWarnings('PR: สำหรับนักศึกษารหัส 62-64 ลงทะเบียนเรียน', '68', 'law')).toEqual([]);
    expect(offeringWarnings('สำหรับนักศึกษารหัส 62-64 ลงทะเบียนเรียนได้เพียง1วิชา', '68', 'law')).toEqual([]);
    for (const [code, year] of [['ART1003', '65'], ['RAM1000', '66']]) {
      const note = (db.prepare("SELECT notes FROM term_offerings WHERE term_id='2/69' AND course_code=?").get(code) as { notes: string }).notes;
      expect(offeringWarnings(note, year, 'central-education-physical'), code).toEqual([]);
    }
    expect(offeringWarnings('ห้ามนักศึกษารหัส 67 เป็นต้นไปลงทะเบียนเรียน', '66', 'law')).toEqual([]);
  });
  it('offers ACC2133 with its warning before saving for Law2568 without widening the degree curriculum', async () => {
    const user = student();
    const passed = ['LAW1102', 'LAW1103', 'RAM1111'];
    for (const code of passed) db.prepare("INSERT INTO passed_courses(user_id,course_code,term_id) VALUES (?,?,'1/68')").run(user, code);
    const catalogue = curriculumCatalogue(db, user)!;
    const progress = curriculumProgress(db, user)!;
    const before = (await request(user, '/term-courses')).body;
    expect(before.chosen).toEqual([]);
    expect(before.options.find((course: any) => course.code === 'ACC2133')).toMatchObject({ category: 'OTHER', group_id: null, curriculum_groups: [], degree_eligibility: 'unverified', class_status: 'none', registration_warnings: [{ kind: 'cohort' }] });
    expect(before.options.find((course: any) => course.code === 'ANT4068')).toMatchObject({ category: 'OTHER', degree_eligibility: 'unverified', offering_status: 'listed' });
    expect(before.options.every((course: any) => !!course.category)).toBe(true);
    expect(before.groups).toEqual(catalogue.groups);
    expect(catalogue.courses.some(course => course.code === 'ACC2133')).toBe(false);
    const state = curriculumState(db, user)!;
    // If already passed (e.g. transferred from Pre-degree), ACC2133 can fill an open FREE slot,
    // while unpassed ACC2133 still stays out of allowed recommendations and curriculumCatalogue.
    const freeGroup = state.resolved!.leaves.find(leaf => leaf.id === 'free')!;
    expect(allocate(state.resolved!, new Set([...passed, 'ACC2133']), state.courses).credits).toBe(progress.credits + 3);
    expect(allocate(state.resolved!, new Set(passed), state.courses).groups.find(group => group.id === freeGroup.id)?.allowed).not.toContain('ACC2133');
    expect((await request(user, '/term-courses', { codes: ['ACC2133', 'RAM1101'] })).status).toBe(200);
    const picker = (await request(user, '/term-courses')).body;
    expect(picker.chosen).toEqual(['ACC2133', 'RAM1101']);
    expect(picker.options.find((course: any) => course.code === 'ACC2133')).toMatchObject({ class_status: 'none', registration_warnings: [{ kind: 'cohort' }] });
    expect((await request(user, '/exams')).body.facultyArranged.some((course: any) => course.course_code === 'ACC2133')).toBe(true);
    expect(curriculumCatalogue(db, user)).toEqual(catalogue);
    expect(curriculumProgress(db, user)).toEqual(progress);
    expect(db.prepare("SELECT catalogue_only FROM courses WHERE code='ACC2133'").get()).toEqual({ catalogue_only: 1 });
  });
});

describe('weekly timetable retains chosen courses with an explicit no-lecture announcement', () => {
  it('lists ACC2133 separately while keeping timed classes and faculty-arranged exams', async () => {
    const user = student();
    await request(user, '/term-courses', { codes: ['ACC2133', 'RAM1101'] });
    const schedule = (await request(user, '/schedule/week')).body;
    expect(schedule.noScheduledLectures).toEqual([expect.objectContaining({ course_code: 'ACC2133', name_th: 'การบัญชีสินทรัพย์ หนี้สินและส่วนของเจ้าของ' })]);
    expect(schedule.classes.some((course: any) => course.course_code === 'RAM1101')).toBe(true);
    expect(schedule.classes.some((course: any) => course.course_code === 'ACC2133')).toBe(false);
    expect((await request(user, '/term-courses', { codes: [] })).status).toBe(200);
    expect((await request(user, '/schedule/week')).body.noScheduledLectures).toEqual([]);
  });
  it('never treats empty, unknown or another campus’s teaching record as no lecture', () => {
    const user = student('reg-law');
    for (const code of ['ACC2133', 'ACC3255']) db.prepare("INSERT INTO plan_items(user_id,course_code,term_id) VALUES (?,?,'2/69')").run(user, code);
    expect(noScheduledLectures(db, user, '2/69', 'regional')).toEqual([]);
    db.prepare("INSERT OR REPLACE INTO regional_term_offerings(term_id,course_code,credits,name_en,sessions) VALUES('2/69','ACC2133',3,'Fixture','[]')").run();
    expect(noScheduledLectures(db, user, '2/69', 'regional')).toEqual([]);
    db.prepare("UPDATE regional_term_offerings SET sessions=? WHERE term_id='2/69' AND course_code='ACC2133'").run(JSON.stringify([{ text: 'ไม่มีบรรยาย', weekday: null, start: null, end: null }]));
    expect(noScheduledLectures(db, user, '2/69', 'regional')).toEqual([]);
    db.prepare("UPDATE regional_terms SET lecture_status='verified' WHERE term_id='2/69'").run();
    expect(noScheduledLectures(db, user, '2/69', 'regional').map(course => course.course_code)).toEqual(['ACC2133']);
  });
  it('hides retained RU course data after the profile switches to another university', async () => {
    const user = student();
    await request(user, '/term-courses', { codes: ['ACC2133'] });
    db.prepare("UPDATE user_profiles SET university_id='cu' WHERE user_id=?").run(user);
    expect((await request(user, '/schedule/week')).body).toMatchObject({ classes: [], noScheduledLectures: [] });
  });
});
