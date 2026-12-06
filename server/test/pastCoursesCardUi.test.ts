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
