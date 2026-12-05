import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { readdirSync, readFileSync } from 'node:fs';
import { openDb } from '../src/db.js';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';
import { curriculumState, curriculumView } from '../src/curriculum/service.js';
import { curriculumCatalogue } from '../src/curriculum/catalogue.js';
import { freeElectiveRank } from '../src/curriculum/suggestions.js';

describe('curriculum display corrections', () => {
  it('uses descriptive English subject groups consistently in Trail and the course picker', () => {
    const db = openDb(':memory:'); seedDatabase(db, { reset: false });
    try {
      const user = findOrCreateUser(db, { email: 'group-labels@test' });
      db.prepare("UPDATE user_profiles SET university_id='ru',program_id='hum-english',entry_year='69' WHERE user_id=?").run(user);
      const groups = curriculumView(db, user)!.groups;
      const byId = new Map(groups.map(g => [g.id, g]));
      expect(byId.get('literature-fixed')?.name_th).toBe('วิชาบังคับวรรณคดี');
      expect(byId.get('linguistics-fixed')?.name_th).toBe('วิชาบังคับภาษาศาสตร์');
      expect(byId.get('translation-choice')?.name_th).toBe('วิชาเลือกการแปล');
      expect(new Set(groups.map(g => g.name_th)).size).toBe(groups.length);
      expect(curriculumCatalogue(db, user)!.groups).toEqual(groups.map(({ id, category, name_th, name_en }) => ({ id, category, name_th, name_en })));
      expect(db.prepare("SELECT name_th FROM faculties WHERE id='fac-eco'").get()).toEqual({ name_th: 'คณะเศรษฐศาสตร์' });
    } finally { db.close(); }
  });
  it('changes labels only, preserving curriculum rules, course credits, exam and teaching records, programmes and fees', () => {
    const db = new Database(':memory:');
    try {
      const dir = new URL('../migrations/', import.meta.url);
      db.pragma('foreign_keys=OFF');
      for (const name of readdirSync(dir).filter(n => n.endsWith('.sql') && n < '075_').sort()) db.exec(readFileSync(new URL(name, dir), 'utf8'));
      const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[]).map(r => r.name);
      const before = new Map(tables.map(name => [name, db.prepare(`SELECT * FROM "${name}"`).all()]));
      db.exec(readFileSync(new URL('075_curriculum_display_labels.sql', dir), 'utf8'));
      const stripLabels = (value: unknown): unknown => Array.isArray(value) ? value.map(stripLabels) : value && typeof value === 'object'
        ? Object.fromEntries(Object.entries(value).filter(([key]) => !['name_th', 'name_en', 'facultyName_th'].includes(key)).map(([key, item]) => [key, stripLabels(item)])) : value;
      for (const table of tables) {
        const after = db.prepare(`SELECT * FROM "${table}"`).all();
        if (table === 'curriculum_programs' || table === 'curriculum_minors') {
          const normalized = (rows: any[]) => rows.map(r => ({ ...r, definition_json: stripLabels(JSON.parse(r.definition_json)) }));
          expect(normalized(after), table).toEqual(normalized(before.get(table)!));
        } else if (table === 'faculties') {
          expect(after).toEqual((before.get(table)! as any[]).map(f => f.id === 'fac-eco' ? { ...f, name_th: 'คณะเศรษฐศาสตร์' } : f));
        } else expect(after, table).toEqual(before.get(table));
      }
    } finally { db.close(); }
  });
  it.each(['bus-minor-accounting', 'hum-minor-english'])('labels the selected %s minor without repeating indistinguishable group names', minor => {
    const db = openDb(':memory:'); seedDatabase(db, { reset: false });
    try {
      const user = findOrCreateUser(db, { email: `minor-labels-${minor}@test` });
      db.prepare("UPDATE user_profiles SET university_id='ru',program_id='hum-history',entry_year='69',curriculum_selections=? WHERE user_id=?")
        .run(JSON.stringify({ minor }), user);
      const state = curriculumState(db, user)!;
      expect(state.resolved!.choices.find(c => c.id === 'minor')?.selected).toBe(minor);
      const groups = curriculumView(db, user)!.groups;
      expect(new Set(groups.map(g => g.name_th)).size).toBe(groups.length);
      for (const group of groups.filter(g => g.category === 'MINOR')) expect(group.name_th).toMatch(/^วิชาโท/);
    } finally { db.close(); }
  });
  it.each(['law', 'reg-law'])('%s ranks relevant free-elective subjects before unrelated BBA courses', id => {
    const db = openDb(':memory:'); seedDatabase(db, { reset: false });
    try {
      const user = findOrCreateUser(db, { email: `free-${id}@test` });
      db.prepare("UPDATE user_profiles SET university_id='ru',program_id=?,entry_year='69' WHERE user_id=?").run(id, user);
      const state = curriculumState(db, user)!;
      const rank = freeElectiveRank(state.resolved!, state.courses);
      expect(rank('LAW4104')).toBeLessThan(rank('ACC1101'));
      expect(rank('ENG1001')).toBeLessThan(rank('ACC1102'));
      // Ranking leaves the official eligibility pools untouched.
      const free = curriculumView(db, user)!.groups.filter(g => g.category === 'FREE').flatMap(g => g.allowed);
      expect(free.length).toBeGreaterThan(0);
    } finally { db.close(); }
  });
});
