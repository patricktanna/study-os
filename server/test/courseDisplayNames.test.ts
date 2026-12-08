import { describe, expect, it, afterEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { readFileSync, readdirSync } from 'node:fs';
import { seedDatabase } from '../src/seed.js';
import { findOrCreateUser } from '../src/auth.js';

const migrations = new URL('../migrations/', import.meta.url);
const sql = readFileSync(new URL('087_verified_course_display_names.sql', migrations), 'utf8');
const audit = JSON.parse(readFileSync(new URL('../../docs/research/course-picker-c-fixes-2026-12-06.json', import.meta.url), 'utf8')) as { courses: { code: string; previous_name_th: string; previous_name_en: string; name_th: string; name_en: string; credits_unchanged: number; source?: { url: string; pdfPage: number; sha256: string; evidence: string } }[] };
afterEach(() => vi.unstubAllGlobals());

describe('verified Thai names and honest English fallbacks', () => {
  it('changes display names only, preserves every other fact and student record, and is idempotent', () => {
    const db = new Database(':memory:');
    try {
      db.pragma('foreign_keys=OFF');
      for (const name of readdirSync(migrations).filter(name => name.endsWith('.sql') && name < '087_').sort()) db.exec(readFileSync(new URL(name, migrations), 'utf8'));
      db.pragma('foreign_keys=ON'); seedDatabase(db, { reset: false });
      const user = findOrCreateUser(db, { email: 'display-name-preservation@test.invalid' });
      db.prepare("INSERT INTO plan_items(user_id,course_code,term_id) VALUES (?,'ACC2133','2/69')").run(user);
      db.prepare("INSERT INTO passed_courses(user_id,course_code,term_id) VALUES (?,'ACC3255','S/67')").run(user);
      const names = new Map(audit.courses.map(row => [row.code, row]));
      const before = db.prepare('SELECT * FROM courses ORDER BY code').all() as { code: string; name_th: string; name_en: string | null }[];
      const tables = ['term_offerings','regional_term_offerings','class_sessions','exams','curriculum_programs','curriculum_minors','user_profiles','passed_courses','plan_items','fee_structure'];
      const snapshot = () => Object.fromEntries(tables.map(table => [table, db.prepare(`SELECT * FROM ${table}`).all()]));
      const old = snapshot(); db.exec(sql);
      expect(snapshot()).toEqual(old);
      const after = db.prepare('SELECT * FROM courses ORDER BY code').all();
      expect(after).toEqual(before.map(row => { const update = names.get(row.code); return update ? { ...row, name_th: update.name_th, name_en: update.name_en } : row; }));
      expect(audit.courses.filter(row => row.source)).toHaveLength(107);
      expect(audit.courses.filter(row => !row.name_th)).toHaveLength(553);
      for (const row of audit.courses.filter(row => row.source)) {
        expect(row.source!.url).toMatch(/^https:\/\/www\.ru\.ac\.th\//);
        expect(row.source!.pdfPage).toBeGreaterThan(0);
        expect(row.source!.sha256).toMatch(/^[a-f0-9]{64}$/);
        expect(row.source!.evidence).toContain(row.code);
      }
      expect(db.prepare("SELECT name_th,name_en FROM courses WHERE code='ACC2133'").get()).toEqual({ name_th: 'การบัญชีสินทรัพย์ หนี้สินและส่วนของเจ้าของ', name_en: "Assets Liabilities and Owners' Equity" });
      expect(db.prepare("SELECT name_th,name_en,credits FROM courses WHERE code='ACC3255'").get()).toEqual({ name_th: 'การฝึกหัดงานทางการบัญชี', name_en: 'Accounting Internship', credits: 0 });
      expect(db.prepare("SELECT name_th,name_en FROM courses WHERE code='ANT4068'").get()).toEqual({ name_th: '', name_en: 'Business Anthropology' });
      expect(db.prepare("SELECT name_en FROM courses WHERE code='CMA4112'").get()).toEqual({ name_en: 'Teaching Behavior in Mathematics II' });
      expect(db.prepare("SELECT name_en FROM courses WHERE code='LAW4032'").get()).toEqual({ name_en: 'ASEAN Law' });
      expect(db.prepare("SELECT code FROM courses WHERE COALESCE(NULLIF(name_th,''),NULLIF(name_en,'')) IS NULL").all()).toEqual([]);
      db.exec(sql); expect(db.prepare('SELECT * FROM courses ORDER BY code').all()).toEqual(after);
      expect(db.pragma('foreign_key_check')).toEqual([]);
    } finally { db.close(); }
  });

  it.each(['th', 'en'])('renders an English fallback exactly once in %s, including inline course labels', async lang => {
    vi.stubGlobal('localStorage', { getItem: () => lang });
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { LanguageProvider } = await import(new URL('../../client/src/i18n.tsx', import.meta.url).href);
    const { CourseTitle } = await import(new URL('../../client/src/components/CourseTitle.tsx', import.meta.url).href);
    for (const inline of [false, true]) {
      const html = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CourseTitle, { code: 'ANT4068', name_th: '', name_en: 'Business Anthropology', inline })));
      expect(html).toContain('ANT4068'); expect(html.match(/Business Anthropology/g)).toHaveLength(1);
    }
  });
  it('keeps an English-only section title visible in both day and week calendar grids', async () => {
    vi.stubGlobal('localStorage', { getItem: () => 'th' });
    vi.stubGlobal('window', { innerWidth: 1024, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { LanguageProvider } = await import(new URL('../../client/src/i18n.tsx', import.meta.url).href);
    const { default: TimeGrid } = await import(new URL('../../client/src/components/TimeGrid.tsx', import.meta.url).href);
    const eventsOn = () => [{ type: 'class', course_code: 'CTL4005', name_th: '', name_en: 'Teaching Practicum 1 · SEC.1', start_time: '09:00', end_time: '11:30' }];
    for (const dates of [['2026-12-07'], ['2026-12-07', '2026-12-08']]) {
      const html = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(TimeGrid, { dates, eventsOn, today: '2026-12-07', now: '08:00' })));
      expect(html).toContain('Teaching Practicum 1 · SEC.1');
    }
  });
});

describe('course-picker notices describe the student’s current state', () => {
  it.each(['th', 'en'])('shows only graduation-planning limitations after courses have been selected in %s', async lang => {
    vi.stubGlobal('localStorage', { getItem: () => lang });
    vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() });
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { LanguageProvider } = await import(new URL('../../client/src/i18n.tsx', import.meta.url).href);
    const { CohortPlanningNotice } = await import(new URL('../../client/src/components/TermCourses.tsx', import.meta.url).href);
    const render = (chosen: number) => renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CohortPlanningNotice, { chosen })));
    expect(render(0)).toContain(lang === 'th' ? 'เลือกวิชาที่เปิดสอนเทอมนี้' : 'Choose this term');
    expect(render(6)).not.toContain(lang === 'th' ? 'เลือกวิชาที่เปิดสอนเทอมนี้' : 'Choose this term');
    expect(render(6)).toContain(lang === 'th' ? 'แผนจบการศึกษา' : 'Graduation planning');
  });
  it.each(['th', 'en'])('renders explicitly unscheduled courses below the timetable in %s', async lang => {
    vi.stubGlobal('localStorage', { getItem: () => lang });
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { LanguageProvider } = await import(new URL('../../client/src/i18n.tsx', import.meta.url).href);
    const { NoScheduledLectures } = await import(new URL('../../client/src/screens/Week.tsx', import.meta.url).href);
    const render = (courses: unknown[]) => renderToStaticMarkup(createElement(LanguageProvider, null, createElement(NoScheduledLectures, { courses })));
    expect(render([])).toBe('');
    const html = render([{ course_code: 'ACC2133', name_th: 'การบัญชีสินทรัพย์ หนี้สินและส่วนของเจ้าของ', name_en: "Assets Liabilities and Owners' Equity" }]);
    expect(html).toContain('ACC2133'); expect(html).toContain(lang === 'th' ? 'วิชาที่ไม่มีบรรยายตามตาราง' : 'No scheduled lecture');
    expect(html).toContain(lang === 'th' ? 'ตารางสอบ' : 'Exams page');
  });
  it.each(['th', 'en'])('explains regional campus timetable absence under unscheduledCourses in %s', async lang => {
    vi.stubGlobal('localStorage', { getItem: () => lang });
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { LanguageProvider } = await import(new URL('../../client/src/i18n.tsx', import.meta.url).href);
    const { UnscheduledCourses } = await import(new URL('../../client/src/screens/Week.tsx', import.meta.url).href);
    const courses = [{ course_code: 'LAW1102', name_th: 'หลักกฎหมายเอกชน', name_en: 'Principle of Private Law' }];
    const regionalHtml = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(UnscheduledCourses, { courses, campus: 'regional' })));
    expect(regionalHtml).toContain('LAW1102');
    expect(regionalHtml).toContain(lang === 'th' ? 'ส่วนภูมิภาค' : 'Regional Campus');
    const centralHtml = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(UnscheduledCourses, { courses, campus: 'central' })));
    expect(centralHtml).not.toContain(lang === 'th' ? 'ส่วนภูมิภาค' : 'Regional Campus');
  });
});
