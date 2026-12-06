import { describe, expect, it } from 'vitest';

const { normalizeEntryYear, entryTermRelation, shouldOfferPastCourses } = await import(new URL('../../client/src/entryHistoryFlow.ts', import.meta.url).href) as {
  normalizeEntryYear: (year: string | number | null | undefined) => number | null;
  entryTermRelation: (year: string | number | null | undefined, term: string | null | undefined, current: string | null | undefined) => 'prior' | 'current' | 'future' | 'unknown';
  shouldOfferPastCourses: (year: string | number | null | undefined, term: string | null | undefined, current: string | null | undefined, count?: number) => boolean;
};

describe('past-course entry follows the student’s admission year and term', () => {
  it.each(['2567', '2024', '67', '๒๕๖๗', '๒๐๒๔', '๖๗', 2567, 2024, 67])('offers history for a Law entrant recorded as %s', year => {
    expect(normalizeEntryYear(year)).toBe(2567);
    expect(entryTermRelation(year, '1', '2/69')).toBe('prior');
    expect(shouldOfferPastCourses(year, '1', '2/69')).toBe(true);
  });

  it.each([
    ['2569', '1', '2/69', 'prior', true],
    ['2569', '2', '2/69', 'current', false],
    ['2569', 'S', '2/69', 'future', false],
    ['2568', 'S', '1/69', 'prior', true],
    ['2569', '1', 'S/68', 'future', false],
    ['2569', '2', 'S/69', 'prior', true],
    ['2569', 'S', 'S/69', 'current', false],
    ['2570', '1', 'S/69', 'future', false],
    ['๒๕๖๙', '๑', '๒/๒๕๖๙', 'prior', true],
    ['2026', '2', '2/2026', 'current', false],
    [' 2569 ', 's', '1/70', 'prior', true],
  ] as const)('compares entry %s/%s with current %s as %s', (year, term, current, relation, show) => {
    expect(entryTermRelation(year, term, current)).toBe(relation);
    expect(shouldOfferPastCourses(year, term, current, 0)).toBe(show);
  });

  it.each([
    ['', '1', '2/69'],
    [null, '1', '2/69'],
    [undefined, '1', '2/69'],
    ['2567', '', '2/69'],
    ['2567', null, '2/69'],
    ['2567', undefined, '2/69'],
    ['2567', '3', '2/69'],
    ['2567', '1', null],
    ['2567', '1', undefined],
    ['2567', '1', ''],
    ['2567', '1', '2/invalid'],
    ['2567', '1', '3/69'],
    ['2567', '1', '2/69/1'],
    ['2567x', '1', '2/69'],
    ['NaN', '1', '2/69'],
    ['2567.5', '1', '2/69'],
  ] as const)('does not infer a past admission from incomplete or invalid %s/%s and current %s', (year, term, current) => {
    expect(entryTermRelation(year, term, current)).toBe('unknown');
    expect(shouldOfferPastCourses(year, term, current, 0)).toBe(false);
  });

  it.each([
    ['2569', '2', '2/69'],
    ['2569', 'S', '2/69'],
    [null, null, null],
  ] as const)('keeps saved history editable for current, future or unknown admission %s/%s', (year, term, current) => {
    expect(shouldOfferPastCourses(year, term, current, 3)).toBe(true);
  });
});
