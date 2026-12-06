export type EntryTermRelation = 'prior' | 'current' | 'future' | 'unknown';
type EntryYear = string | number | null | undefined;
const latinDigits = (value: string) => value.replace(/[๐-๙]/g, digit => String(digit.charCodeAt(0) - 0x0e50));

/** Accept the year formats used by saved profiles and the Thai admission form. */
export function normalizeEntryYear(value: EntryYear): number | null {
  const year = latinDigits(String(value ?? '').trim());
  if (!/^(?:20|25)?\d{2}$/.test(year)) return null;
  const number = Number(year);
  return number < 100 ? 2500 + number : number < 2100 ? 543 + number : number;
}

function termOrder(term: string | null | undefined): number | null {
  switch (latinDigits(String(term ?? '').trim()).toUpperCase()) {
    case '1': return 0;
    case '2': return 1;
    case 'S': return 2;
    default: return null;
  }
}

/** Compare academic terms in the order 1, 2, summer, then the next academic year. */
export function entryTermRelation(entryYear: EntryYear, entryTerm: string | null | undefined, currentTerm: string | null | undefined): EntryTermRelation {
  const current = latinDigits(String(currentTerm ?? '').trim()).split('/');
  if (current.length !== 2) return 'unknown';
  const year = normalizeEntryYear(entryYear), term = termOrder(entryTerm);
  const currentYear = normalizeEntryYear(current[1]), currentOrder = termOrder(current[0]);
  if (year === null || term === null || currentYear === null || currentOrder === null) return 'unknown';
  const difference = (year - currentYear) * 3 + term - currentOrder;
  return difference < 0 ? 'prior' : difference > 0 ? 'future' : 'current';
}

/** Existing history stays editable even if the student's admission details change. */
export function shouldOfferPastCourses(entryYear: EntryYear, entryTerm: string | null | undefined, currentTerm: string | null | undefined, savedCount = 0): boolean {
  return savedCount > 0 || entryTermRelation(entryYear, entryTerm, currentTerm) === 'prior';
}
