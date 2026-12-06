export type OfferingWarning = { kind: 'cohort' | 'programme'; name_th: string; name_en: string };

/** Registrar notes are advice to check, never a reason to erase an actual registration. */
export function offeringWarnings(note: string | null | undefined, entryYear: string | null | undefined, programme: string | null | undefined): OfferingWarning[] {
  if (!note) return [];
  const text = note.replace(/[๐-๙]/g, digit => String(digit.charCodeAt(0) - 0x0e50));
  const rawYear = String(entryYear ?? '').trim().replace(/[๐-๙]/g, digit => String(digit.charCodeAt(0) - 0x0e50));
  const year = /^(?:20|25)?\d{2}$/.test(rawYear) ? Number(rawYear) < 100 ? Number(rawYear) + 2500 : Number(rawYear) < 2100 ? Number(rawYear) + 543 : Number(rawYear) : null;
  const hasRegistrationClause = [...text.matchAll(/(?:นักศึกษา|น\.\s*ศ\.|นศ\.)\s*รหัส\s*(\d{2})(?!\d)(?:\s*[-–—]\s*(\d{2})(?!\d)|[\s.…]*เป็นต้นไป)?/g)].some(match => {
    const after = text.slice(match.index! + match[0].length).split('\n')[0];
    const before = text.slice(0, match.index!).split('\n').at(-1) ?? '';
    // A range attached to PR, a faculty/major, credits or a quota does not say the
    // whole course is restricted. Only interpret the literal registration clause.
    return !/\b(?:PR|CR)\s*:|ห้าม|ไม่อนุญาต|ไม่เปิด|ยกเว้น/i.test(before) && /^\s*ลงทะเบียนเรียน\s*$/.test(after);
  });
  // A scoped alternative may widen admission (e.g. ART1003 additionally accepts
  // Education65). Do not warn anyone inside an explicitly mentioned alternative.
  const ranges = (hasRegistrationClause ? [...text.matchAll(/รหัส\s*(\d{2})(?!\d)(?:\s*[-–—]\s*(\d{2})(?!\d)|[\s.…]*เป็นต้นไป)?/g)] : []).map(match => ({
    from: Number(match[1]) + 2500,
    to: match[2] ? Number(match[2]) + 2500 : match[0].includes('เป็นต้นไป') ? Infinity : Number(match[1]) + 2500,
  })).filter(range => range.from <= range.to);
  const warnings: OfferingWarning[] = [];
  // Multiple clauses can describe alternatives or cohort-specific prerequisites. Only
  // flag a year outside every literal range; leave the original note visible for context.
  if (year !== null && ranges.length && !ranges.some(range => year >= range.from && year <= range.to)) warnings.push({
    kind: 'cohort',
    name_th: `ปีเข้าของคุณคือ ${year} ซึ่งอยู่นอกช่วงรหัสนักศึกษาที่ระบุในหมายเหตุ โปรดตรวจสอบกับคณะก่อนลงทะเบียน`,
    name_en: `Your entry year is ${year}, outside the student-ID ranges in this note. Check with the faculty before registering.`,
  });
  const excludesAccounting = /NOT\s+OPEN\s+FOR\s+(?:BUSINESS\s+)?ACCOUNTING\s+STUDENTS/i.test(text) || /ยกเว้นนักศึกษา[^\n]*(?:สาขาวิชา)?การบัญชี/.test(text);
  const excludesAccountingFinance = /ยกเว้น[\s\S]*สาขาวิชา(?:เอก)?การบัญชีและการเงิน/.test(text);
  if (programme === 'bus-acc' && excludesAccounting || programme === 'bus-accfin' && excludesAccountingFinance) warnings.push({
    kind: 'programme',
    name_th: 'หมายเหตุระบุว่าไม่เปิดให้นักศึกษาสาขาการบัญชีหรือการบัญชีและการเงิน โปรดตรวจสอบกับคณะก่อนลงทะเบียน',
    name_en: 'This note excludes Accounting and Accounting and Finance students. Check with the faculty before registering.',
  });
  return warnings;
}
