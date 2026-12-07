import { describe, expect, it } from 'vitest';

type Limits = Record<string, number>;
type Term = { term: string; max: number; credits: number; items: unknown[] };
const helpers = await import(new URL('../../client/src/termLoads.ts', import.meta.url).href) as {
  changeTermLimit: (limits: Limits, term: string, value: string) => Limits;
  termLimitsEqual: (a: Limits, b: Limits) => boolean;
  mergeTermLimitDraft: (previousSaved: Limits, draft: Limits, saved: Limits) => Limits;
  termLoadRows: (terms: Term[], limits: Limits, current: string, summers: boolean) => { term: string; summer: boolean; customized: boolean; planned?: Term }[];
  applyGraduatingTerm: (limits: Limits, term: string, graduating: boolean, regularMax?: number, summerMax?: number, graduatingRegularMax?: number, graduatingSummerMax?: number) => Limits;
};

describe('per-term load editor', () => {
  it('keeps changed values in a separate draft so Cancel can preserve the saved plan', () => {
    const saved = Object.freeze({ '1/70': 18, '2/70': 21 });
    const draft = helpers.changeTermLimit(saved, '1/70', '14');
    expect(saved).toEqual({ '1/70': 18, '2/70': 21 });
    expect(draft).toEqual({ '1/70': 14, '2/70': 21 });
    expect(helpers.termLimitsEqual(saved, draft)).toBe(false);
    expect(helpers.termLimitsEqual(saved, helpers.changeTermLimit(draft, '1/70', '18'))).toBe(true);
  });
  it('distinguishes skipping summer from resetting a term to the default', () => {
    const skip = helpers.changeTermLimit({ '1/70': 12 }, 'S/69', '0');
    expect(skip).toEqual({ '1/70': 12, 'S/69': 0 });
    const reset = helpers.changeTermLimit(skip, 'S/69', '');
    expect(reset).toEqual({ '1/70': 12 });
    expect(skip['S/69']).toBe(0);
  });
  it('retains a saved override beyond the shortened plan and a skipped summer with no course card', () => {
    const term = { term: '1/70', max: 18, credits: 18, items: Array(6).fill({}) };
    const rows = helpers.termLoadRows([term], { 'S/69': 0, '2/71': 12 }, '2/69', true);
    expect(rows.map(row => row.term)).toEqual(['2/69', 'S/69', '1/70', '2/70', 'S/70', '1/71', '2/71']);
    expect(rows.find(row => row.term === 'S/69')).toMatchObject({ customized: true, planned: undefined });
    expect(rows.find(row => row.term === '2/71')).toMatchObject({ customized: true, planned: undefined });
    expect(rows.find(row => row.term === '1/70')?.planned).toEqual(term);
  });
  it('shows inactive saved summer limits when summers are off, without offering every unused summer', () => {
    const rows = helpers.termLoadRows([], { 'S/69': 0, 'S/71': 6, '1/68': 12 }, '2/69', false);
    expect(rows.map(row => row.term)).toContain('S/69');
    expect(rows.map(row => row.term)).toContain('S/71');
    expect(rows.map(row => row.term)).not.toContain('S/70');
    expect(rows.map(row => row.term)).not.toContain('1/68');
  });
  it('keeps a current summer editable and compares override maps independently of key order', () => {
    expect(helpers.termLoadRows([], {}, 'S/69', false).map(row => row.term)).toEqual(['S/69']);
    expect(helpers.termLimitsEqual({ '1/70': 12, '2/70': 18 }, { '2/70': 18, '1/70': 12 })).toBe(true);
    expect(helpers.termLimitsEqual({ 'S/69': 0 }, {})).toBe(false);
  });
  it('preserves local changes and resets while accepting unrelated saves from another tab', () => {
    const previous = { '1/70': 18, 'S/70': 6, '2/70': 18 };
    const draft = { '1/70': 14, '2/70': 18 };
    const otherTab = { '1/70': 18, 'S/70': 3, '2/70': 15, '1/71': 12 };
    expect(helpers.mergeTermLimitDraft(previous, draft, otherTab)).toEqual({ '1/70': 14, '2/70': 15, '1/71': 12 });
    expect(draft).toEqual({ '1/70': 14, '2/70': 18 });
    expect(helpers.mergeTermLimitDraft(previous, previous, otherTab)).toEqual(otherTab);
  });
  it('enforces a single graduating term across both regular (>22) and summer (>9) overrides', () => {
    const withSummer = helpers.changeTermLimit({ '1/70': 28 }, 'S/69', '16');
    expect(withSummer).toEqual({ 'S/69': 16 });
    const backToRegular = helpers.changeTermLimit(withSummer, '2/70', '27');
    expect(backToRegular).toEqual({ '2/70': 27 });
  });
  it('toggles current-term graduating status on and off while preserving unrelated limits', () => {
    const enabled = helpers.applyGraduatingTerm({ 'S/69': 0, '1/70': 28 }, '2/69', true);
    expect(enabled).toEqual({ 'S/69': 0, '2/69': 30 });
    expect(helpers.applyGraduatingTerm(enabled, '2/69', false)).toEqual({ 'S/69': 0 });
    expect(helpers.applyGraduatingTerm({ 'S/69': 0, '2/69': 27 }, '2/69', true)).toEqual({ 'S/69': 0, '2/69': 27 });
    expect(helpers.applyGraduatingTerm({}, 'S/69', true)).toEqual({ 'S/69': 18 });
  });
});
