import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const helpers = await import(new URL('../../client/src/onDemand.ts', import.meta.url).href) as {
  onDemandNotice: (data: Record<string, unknown> | null, loading?: boolean, failed?: boolean) => string | null;
  onDemandUpdatedDate: (value: string | null, lang: 'th' | 'en') => string | null;
};
const base = {
  code: 'RAM1101', campus: 'regional', currentTerm: '2/69', previousTerm: '1/69',
  status: 'not_found', currentTermVerified: true, indexState: 'fresh', links: [],
  searchUrl: 'https://ondemand.ru.ac.th/courses/?s=RAM1101',
  lastSuccessAt: '2026-12-05T10:00:00Z', lastAttemptAt: '2026-12-05T10:00:00Z', indexError: null,
};
const link = {
  url: 'https://ondemand.ru.ac.th/course/ram1101-269/', offeringId: 'ram1101-269', term: '2/69',
  campus: 'regional', briefing: true, lectureCount: 8, label: 'BRIEFING_RAM1101', title: 'Thai',
};

afterEach(() => vi.unstubAllGlobals());

describe('RU On Demand availability messages', () => {
  it('directs Notes readers to the new video buttons while clarifying no RU student ID is needed for in-app notes',()=>{
    const dictionary=readFileSync(new URL('../../client/src/i18n.tsx',import.meta.url),'utf8');
    const hints=[...dictionary.matchAll(/"lib\.lecturesHint": "([^"]+)"/g)].map(m=>m[1]);
    expect(hints).toHaveLength(2);
    for(const hint of hints){expect(hint).toContain('RU On Demand');expect(hint).not.toContain('e-service');}
    expect(hints[0]).toContain('โน้ต');
    expect(hints[0]).toContain('ไม่ต้องใช้รหัสนักศึกษา');
    expect(hints[1]).toContain('Notes');
    expect(hints[1]).toContain('without an RU student ID');
    for (const key of ['onDemand.loginHint', 'onDemand.infoAria', 'onDemand.infoBody', 'onDemand.retakeSource', 'sp.useOnDemandCountTerm', 'lib.lecturesHint']) {
      const matches = [...dictionary.matchAll(new RegExp(`"${key.replace('.', '\\.')}":\\s*"`, 'g'))];
      expect(matches).toHaveLength(2);
    }
  });
  it('never claims videos are absent before verification or after a failed refresh', () => {
    expect(helpers.onDemandNotice(null, true)).toBe('loading');
    expect(helpers.onDemandNotice(null, false, true)).toBe('unverified');
    expect(helpers.onDemandNotice({ ...base, currentTermVerified: false })).toBe('unverified');
    expect(helpers.onDemandNotice({ ...base, indexState: 'stale' })).toBe('stale');
    expect(helpers.onDemandNotice(base, false, true)).toBe('stale');
    expect(helpers.onDemandNotice({ ...base, indexState: 'unavailable', lastSuccessAt: null })).toBe('unverified');
  });
  it('distinguishes fresh current videos from previous-term fallback and an unverified rollover', () => {
    expect(helpers.onDemandNotice({ ...base, status: 'current', links: [link] })).toBeNull();
    const previous = { ...base, status: 'previous', links: [{ ...link, term: '1/69' }] };
    expect(helpers.onDemandNotice(previous)).toBe('missing');
    expect(helpers.onDemandNotice({ ...previous, currentTermVerified: false })).toBe('unverified');
    expect(helpers.onDemandNotice(base)).toBe('missing');
    expect(helpers.onDemandNotice({ ...base, links: [{ ...link, lectureCount: 0 }] })).toBe('missing');
  });
  it('formats the verified update date in Bangkok and omits invalid dates', () => {
    expect(helpers.onDemandUpdatedDate('2026-12-04T22:00:00Z', 'en')).toBe('5 Dec 2026');
    expect(helpers.onDemandUpdatedDate('2026-12-04T22:00:00Z', 'th')).toContain('2569');
    expect(helpers.onDemandUpdatedDate(null, 'th')).toBeNull();
    expect(helpers.onDemandUpdatedDate('not-a-date', 'en')).toBeNull();
  });
  it('renders direct links with exact lecture counts and preserves the server’s regional priority', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { LanguageProvider } = await import(new URL('../../client/src/i18n.tsx', import.meta.url).href);
    const { OnDemandLinks } = await import(new URL('../../client/src/components/OnDemandLinks.tsx', import.meta.url).href);
    vi.stubGlobal('localStorage', { getItem: () => 'th' });
    const data = { ...base, status: 'current', links: [link, { ...link, offeringId: 'central', url: 'https://ondemand.ru.ac.th/course/central/', campus: 'central', briefing: false, lectureCount: 12, label: 'RAM1101' }] };
    const html = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(OnDemandLinks, { code: base.code, data })));
    expect(html).toContain('ดูวิดีโอ (8 ครั้ง)');
    expect(html).toContain('ดูวิดีโอ (12 ครั้ง)');
    expect(html).toContain('target="_blank" rel="noreferrer"');
    expect(html).toContain('เทอม 2/69');
    expect(html).toContain('คลิปส่วนภูมิภาค');
    expect(html).toContain('คลิปส่วนกลาง (ดูเสริมเพิ่มเติมได้)');
    expect(html.indexOf('BRIEFING_RAM1101')).toBeLessThan(html.indexOf('ส่วนกลาง'));
    expect(html).toContain('อัปเดตรายชื่อวิดีโอล่าสุด:');
    expect(html).not.toMatch(/<iframe|<video|ยังไม่อัปโหลด/);
    expect(data.links.map(row => row.lectureCount)).toEqual([8, 12]);
  });
  it('flags missing current-term regional videos when only current central links exist', () => {
    expect(helpers.onDemandNotice({ ...base, status: 'previous', links: [{ ...link, term: '1/69' }, { ...link, offeringId: 'c2', term: '2/69', campus: 'central' }] })).toBe('missing');
  });
  it('keeps stale links usable and offers the official search instead of a false absence claim', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { LanguageProvider } = await import(new URL('../../client/src/i18n.tsx', import.meta.url).href);
    const { OnDemandLinks } = await import(new URL('../../client/src/components/OnDemandLinks.tsx', import.meta.url).href);
    vi.stubGlobal('localStorage', { getItem: () => 'en' });
    const html = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(OnDemandLinks, {
      code: base.code, data: { ...base, indexState: 'stale', links: [{ ...link, term: '1/69' }] },
    })));
    expect(html).toContain('Watch videos (8 lectures)');
    expect(html).toContain('Previous term');
    expect(html).toContain('previously verified list');
    expect(html).toContain('Search this course on RU On Demand');
    expect(html).not.toContain('Not yet uploaded');
  });
  it('labels supplemental regional videos clearly for central students with an unobtrusive info toggle', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { LanguageProvider } = await import(new URL('../../client/src/i18n.tsx', import.meta.url).href);
    const { OnDemandLinks } = await import(new URL('../../client/src/components/OnDemandLinks.tsx', import.meta.url).href);
    vi.stubGlobal('localStorage', { getItem: () => 'th' });
    const centralData = {
      ...base,
      code: 'LAW1102',
      campus: 'central',
      status: 'current',
      links: [
        { ...link, offeringId: 'c1', url: 'https://ondemand.ru.ac.th/course/c1/', campus: 'central', briefing: false, lectureCount: 3, label: 'LAW1002_LAW1102_S1' },
        { ...link, offeringId: 'r1', url: 'https://ondemand.ru.ac.th/course/r1/', campus: 'regional', briefing: false, lectureCount: 12, label: 'LAW1102_LAW1002' },
      ],
    };
    const html = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(OnDemandLinks, { code: 'LAW1102', data: centralData })));
    expect(html).toContain('คลิปส่วนภูมิภาค (ดูเสริมเพิ่มเติมได้)');
    expect(html).toContain('คำอธิบายคลิปเสริมจากอีกวิทยาเขต');
    expect(html).toContain('ต้องล็อกอินรหัสนักศึกษาบนเว็บรามฯ');
    expect(html).toContain('คำอธิบายการดูวิดีโอ RU On Demand และการอ่านโน้ต');
    expect(html.indexOf('LAW1002_LAW1102_S1')).toBeLessThan(html.indexOf('LAW1102_LAW1002'));
  });
  it('shows the RU student ID login hint and InfoTip in English as well', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { LanguageProvider } = await import(new URL('../../client/src/i18n.tsx', import.meta.url).href);
    const { OnDemandLinks } = await import(new URL('../../client/src/components/OnDemandLinks.tsx', import.meta.url).href);
    vi.stubGlobal('localStorage', { getItem: () => 'en' });
    const html = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(OnDemandLinks, { code: 'LAW1101', data: { ...base, code: 'LAW1101' } })));
    expect(html).toContain('Requires RU student ID login');
    expect(html).toContain('About RU On Demand videos and in-app notes');
  });
  it('explains multi-major rollout and LINE prioritization without promising a tomorrow-evening deadline', () => {
    const dictionary = readFileSync(new URL('../../client/src/i18n.tsx', import.meta.url), 'utf8');
    for (const key of ['lec.summaryUnavailable', 'lec.summaryPendingNotice']) {
      const values = [...dictionary.matchAll(new RegExp(`"${key.replace('.', '\\.')}":\\s*"([^"]+)"`, 'g'))].map(m => m[1]);
      expect(values).toHaveLength(2);
      for (const value of values) {
        expect(value).not.toContain('เย็นพรุ่งนี้');
        expect(value).not.toContain('tomorrow evening');
        expect(value).toContain('LINE');
      }
      expect(values[0]).toContain('ดูวิดีโอ');
      expect(values[0]).toContain('คลังเอกสาร');
    expect(values[1]).toContain('Watch');
      expect(values[1]).toContain('Document Library');
    }
  });
  it('suppresses missing-current-term notice and labels retake source videos clearly when retakeTerm has links', async () => {
    const retakeOnlyPrev = { ...base, campus: 'central', retakeTerm: '1/69', status: 'previous', links: [{ ...link, term: '1/69', campus: 'central', lectureCount: 15 }] };
    expect(helpers.onDemandNotice(retakeOnlyPrev)).toBeNull();

    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { LanguageProvider } = await import(new URL('../../client/src/i18n.tsx', import.meta.url).href);
    const { OnDemandLinks } = await import(new URL('../../client/src/components/OnDemandLinks.tsx', import.meta.url).href);
    vi.stubGlobal('localStorage', { getItem: () => 'th' });
    const data = {
      ...base,
      code: 'LAW2101',
      campus: 'central',
      retakeTerm: '1/69',
      status: 'current',
      links: [
        { ...link, offeringId: 'prev-169', url: 'https://ondemand.ru.ac.th/course/prev-169/', term: '1/69', campus: 'central', briefing: false, lectureCount: 15, label: 'LAW2101' },
        { ...link, offeringId: 'curr-269', url: 'https://ondemand.ru.ac.th/course/curr-269/', term: '2/69', campus: 'central', briefing: false, lectureCount: 4, label: 'LAW2101' },
      ],
    };
    const html = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(OnDemandLinks, { code: 'LAW2101', data })));
    expect(html).toContain('ดูวิดีโอ (15 ครั้ง)');
    expect(html).toContain('ดูวิดีโอ (4 ครั้ง)');
    expect(html).toContain('เทอม 1/69 · เทอมก่อนหน้า · สำหรับสอบซ่อม');
    expect(html.indexOf('ดูวิดีโอ (15 ครั้ง)')).toBeLessThan(html.indexOf('ดูวิดีโอ (4 ครั้ง)'));
  });
  it('renders retake RU On Demand links inside recorded LectureCourseItem only for pending retakes when showOnDemand is enabled', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { LanguageProvider } = await import(new URL('../../client/src/i18n.tsx', import.meta.url).href);
    const { LectureCourseItem } = await import(new URL('../../client/src/screens/Library.tsx', import.meta.url).href);

    const onDemandRetake = {
      ...base,
      code: 'LAW3110',
      campus: 'central',
      retakeTerm: '1/69',
      status: 'current',
      links: [
        { ...link, offeringId: 'law3110-169', url: 'https://ondemand.ru.ac.th/course-offerings/law3110-169/', term: '1/69', campus: 'central', briefing: false, lectureCount: 15, label: 'LAW3110' },
        { ...link, offeringId: 'law3110-269', url: 'https://ondemand.ru.ac.th/course-offerings/law3110-269/', term: '2/69', campus: 'central', briefing: false, lectureCount: 5, label: 'LAW3110' },
      ],
    };
    const course = {
      code: 'LAW3110',
      name_th: 'กฎหมายวิธีพิจารณาความแพ่ง 1',
      name_en: 'Civil Procedure Law I',
      mine: true,
      lectures: [
        { no: 101, url: 'https://ondemand.ru.ac.th/lessons/101/', has_summary: true, transcript: { cues: 10, minutes: 90 } },
        { no: 102, url: 'https://ondemand.ru.ac.th/lessons/102/', has_summary: true, transcript: { cues: 12, minutes: 85 } },
      ],
      onDemand: onDemandRetake,
    };

    vi.stubGlobal('localStorage', { getItem: () => 'th' });
    const htmlTh = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(LectureCourseItem, { course, isOpen: true, onToggle: () => {}, onRead: () => {}, showOnDemand: true }),
    ));
    expect(htmlTh).toContain('ภาคเรียนนี้ ครั้งที่ 1');
    expect(htmlTh).toContain('data-ondemand-course="LAW3110"');
    expect(htmlTh).toContain('ดูวิดีโอ (15 ครั้ง)');
    expect(htmlTh).toContain('เทอม 1/69 · เทอมก่อนหน้า · สำหรับสอบซ่อม');
    expect(htmlTh.indexOf('ภาคเรียนนี้ ครั้งที่ 1')).toBeLessThan(htmlTh.indexOf('data-ondemand-course="LAW3110"'));

    vi.stubGlobal('localStorage', { getItem: () => 'en' });
    const htmlEn = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(LectureCourseItem, { course, isOpen: true, onToggle: () => {}, onRead: () => {}, showOnDemand: true }),
    ));
    expect(htmlEn).toContain('This term, No. 1');
    expect(htmlEn).toContain('Watch videos (15 lectures)');
    expect(htmlEn).toContain('Term 1/69 · Previous term · For retake');

    const { retakeTerm: _omit, ...onDemandRegular } = onDemandRetake;
    const htmlRegular = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(LectureCourseItem, {
        course: { ...course, onDemand: onDemandRegular },
        isOpen: true,
        onToggle: () => {},
        onRead: () => {},
        showOnDemand: true,
      }),
    ));
    expect(htmlRegular).not.toContain('data-ondemand-course="LAW3110"');

    const htmlHiddenInNotes = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(LectureCourseItem, { course, isOpen: true, onToggle: () => {}, onRead: () => {}, showOnDemand: false }),
    ));
    expect(htmlHiddenInNotes).not.toContain('data-ondemand-course="LAW3110"');
  });
});
