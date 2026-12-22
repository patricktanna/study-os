import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it.each(['th','en'])('does not flash the past-course prompt before the entry term is known in %s', async lang => {
  vi.stubGlobal('localStorage',{getItem:() => lang});
  const { createElement } = await import('react');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { LanguageProvider } = await import(new URL('../../client/src/i18n.tsx',import.meta.url).href);
  const { default:PastCoursesCard } = await import(new URL('../../client/src/components/PastCoursesCard.tsx',import.meta.url).href);
  expect(renderToStaticMarkup(createElement(LanguageProvider,null,createElement(PastCoursesCard,{onOpen:vi.fn()})))).toBe('');
});

it('keeps Thai and English i18n parity for passed.gradeHint and wires it in PastCoursesCard and PassedPicker', () => {
  const i18nSrc = readFileSync(new URL('../../client/src/i18n.tsx', import.meta.url), 'utf8');
  const matches = [...i18nSrc.matchAll(/"passed\.gradeHint":\s*"([^"]+)"/g)];
  expect(matches).toHaveLength(2);
  for (const [, text] of matches) expect(text).not.toContain('Termtrail');
  expect(matches[0][1]).toContain('ปริญญา → เกรด → ผลการเรียน');
  expect(matches[1][1]).toContain('Degree → Grades → Results');

  const cardSrc = readFileSync(new URL('../../client/src/components/PastCoursesCard.tsx', import.meta.url), 'utf8');
  const pickerSrc = readFileSync(new URL('../../client/src/components/PassedPicker.tsx', import.meta.url), 'utf8');
  expect(cardSrc).toContain('t("passed.gradeHint")');
  expect(pickerSrc).toContain('t("passed.gradeHint")');
  expect(cardSrc).toContain('data-past-card-locked-note');
  expect(cardSrc).toContain('ปริญญา → เกรด → ผลการเรียน');
  expect(cardSrc).toContain('Degree → Grades → Results');
});
