import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openDb, type DB } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { createApiRouter } from '../src/api.js';
import { createProfileCatalogRouter } from '../src/profileCatalog.js';
import { createCurriculumRouter } from '../src/curriculum/routes.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { curriculumCatalogue } from '../src/curriculum/catalogue.js';
import { clearCurriculumCache, curriculumState } from '../src/curriculum/service.js';
import { courseExams } from '../src/termExams.js';

let db: DB, server: Server, base: string, user: string;
beforeAll(async () => {
  db = openDb(':memory:'); seedDatabase(db, { reset: false });
  user = findOrCreateUser(db, { email: 'curriculum-picker@test' });
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { req.user = { id: user } as Express.User; next(); });
  app.use('/api', createProfileCatalogRouter(db), createCurriculumRouter(db), createApiRouter(db));
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => { server?.close(); db?.close(); });
const get = async (path: string): Promise<any> => { const response = await fetch(base + path); expect(response.status).toBe(200); return response.json(); };
function select(id: string) {
  db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,entry_year='69',curriculum_track=NULL,curriculum_selections='{}',curriculum_approvals='[]' WHERE user_id=?").run(id, user);
  const state = curriculumState(db, user)!;
  db.prepare('UPDATE user_profiles SET curriculum_track=? WHERE user_id=?').run(state.programme.tracks[0].id, user);
}

describe('programme-owned picker groups', () => {
  it.each(['law', 'reg-law', 'hum-english', 'central-science-computerscience', 'reg-pa'])('%s uses the same groups and allowed courses as curriculum progress', async id => {
    select(id);
    const view = await get('/curriculum');
    const catalogue = await get(`/catalog/courses?program_id=${id}`);
    const picker = await get('/term-courses');
    expect(picker.groups).toEqual(view.groups.map(({ id, category, name_th, name_en }: any) => ({ id, category, name_th, name_en })));
    expect(catalogue.length).toBeGreaterThan(0);
    for (const course of catalogue) {
      const groups = view.groups.filter((g: any) => g.allowed.includes(course.code));
      expect(course.curriculum_groups).toEqual(groups.map(({ id, category, name_th, name_en }: any) => ({ id, category, name_th, name_en })));
      expect(course.category).toBe(groups[0].category);
      expect(course.group_id).toBe(groups[0].id);
    }
    for (const option of picker.options) {
      const course = catalogue.find((c: any) => c.code === option.code);
      if (course) {
        expect(option.category).toBe(course.category);
        expect(option.group_id).toBe(course.group_id);
      } else {
        expect(option).toMatchObject({ category: 'OTHER', group_id: null, curriculum_groups: [], degree_eligibility: 'unverified', offering_status: 'listed' });
        expect(db.prepare('SELECT catalogue_only FROM courses WHERE code=?').get(option.code)).toEqual({ catalogue_only: 1 });
      }
    }
    // The fix must not alter the registrar's exam fields.
    const exams = courseExams(db, picker.term, picker.options.map((o: any) => o.code), id.startsWith('reg-') ? 'regional' : 'central');
    for (const option of picker.options) expect(option).toMatchObject(exams[option.code]);
    if (id === 'law' || id === 'reg-law') {
      expect(catalogue.find((c: any) => c.code === 'LAW1102')).toMatchObject({ category: 'MAJOR_REQ' });
      for (const code of ['ACC1101', 'MKT2101']) expect(catalogue.find((c: any) => c.code === code)?.category).not.toMatch(/CORE|MAJOR_REQ/);
    }
  });
  it('does not apply a newer cohort to an older student or inherit choices in another programme preview', async () => {
    select('law');
    db.prepare("UPDATE user_profiles SET entry_year='61' WHERE user_id=?").run(user);
    expect(await get('/catalog/courses')).toEqual([]);
    expect((await get('/term-courses')).groups).toEqual([{id:'CURRENT_OFFERINGS',category:'OFFERED',name_th:'วิชาที่เปิดสอนเทอมนี้',name_en:'Courses offered this term'}]);
    expect((await get('/catalog/courses?program_id=reg-law')).find((c: any) => c.code === 'LAW1102')).toMatchObject({ category: 'MAJOR_REQ' });
  });
  it('preserves an existing registration outside the new requirements without calling it a BBA requirement', async () => {
    select('reg-pa');
    db.prepare("INSERT INTO courses(code,name_th,credits,category) VALUES('TST9001','Existing course',3,'CORE')").run();
    db.prepare("INSERT INTO regional_term_offerings(term_id,course_code,credits,sessions) VALUES('2/69','TST9001',3,'[]')").run();
    db.prepare("INSERT INTO plan_items(user_id,term_id,course_code) VALUES(?,'2/69','TST9001')").run(user);
    // Regional PA's free pool may accept an offered course; explicitly exclude this fixture.
    const state = curriculumState(db, user)!;
    const definition = state.programme;
    const exclude = (r: any) => { if (r.kind === 'pool') r.filter = { ...r.filter, exclude: [...(r.filter?.exclude ?? []), 'TST9001'] }; r.children?.forEach(exclude); r.options?.forEach((o: any) => o.requirements.forEach(exclude)); };
    definition.tracks.forEach(t => t.requirements.forEach(exclude));
    db.prepare('UPDATE curriculum_programs SET definition_json=? WHERE program_id=?').run(JSON.stringify(definition), definition.id);
    const picker = await get('/term-courses');
    expect(picker.chosen).toContain('TST9001');
    expect(picker.options.find((o: any) => o.code === 'TST9001')).toMatchObject({ category: 'OTHER', group_id: null, curriculum_groups: [] });
  });
  it.each(['reg-law','reg-cdm'])('labels a retained central course as unlisted for %s, so the student can untick it', async programme => {
    select(programme);
    db.prepare('DELETE FROM plan_items WHERE user_id=?').run(user);
    db.prepare("INSERT INTO plan_items(user_id,term_id,course_code) VALUES(?,'2/69','CHI1001')").run(user);
    expect(db.prepare("SELECT 1 FROM regional_term_offerings WHERE term_id='2/69' AND course_code='CHI1001'").get()).toBeUndefined();
    const picker = await get('/term-courses');
    expect(picker.chosen).toContain('CHI1001');
    expect(picker.options.find((o: any) => o.code === 'CHI1001')).toMatchObject({ category: 'UNLISTED', group_id: null, classes: null, offering_status: 'not_listed' });
    expect(picker.options.every((o:any)=>o.category!==null)).toBe(true);
    const response = await fetch(base + '/term-courses', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ codes: [] }) });
    expect(response.status).toBe(200);
    expect((await get('/term-courses')).options.some((o: any) => o.code === 'CHI1001')).toBe(false);
  });

  it('caches curriculumCatalogue on file-backed DBs and clears on invalidation', () => {
    const dir = mkdtempSync(join(tmpdir(), 'studyos-cat-cache-'));
    const fileDb = openDb(join(dir, 'test.db'));
    try {
      seedDatabase(fileDb, { reset: false });
      const u = findOrCreateUser(fileDb, { email: 'cache-test@test' });
      fileDb.prepare("UPDATE user_profiles SET university_id='ru',program_id='law',entry_year='69',curriculum_track='law-main' WHERE user_id=?").run(u);
      const first = curriculumCatalogue(fileDb, u);
      const second = curriculumCatalogue(fileDb, u);
      expect(first).not.toBeNull();
      expect(second).toBe(first);
      clearCurriculumCache(fileDb);
      const third = curriculumCatalogue(fileDb, u);
      expect(third).toEqual(first);
      expect(third).not.toBe(first);
    } finally {
      fileDb.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
