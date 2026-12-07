/**
 * Automatic credit classification for pre-2565 (entry years 2562–2564) BBA cohorts.
 *
 * In B.E. 2565, Ramkhamhaeng University replaced the university-wide General Education (GE)
 * course codes (RAM1000, ENG1001–2002, THA1001–1003, HIS1001–1003, HPR1001, INT1004–1005,
 * LIS1001–1003, MTH1003, POL1100–1101, PSY1001, SOC1003, etc.) with RAM11xx–RAM13xx, and
 * retired/renamed several 2562–2564 BBA department courses (e.g. INB3108, INB3114, BAP3xxx,
 * TOM3xxx, BUS2101).
 *
 * For students whose recorded entry year is 2564 or earlier on legacy BBA programmes, passed
 * or currently registered courses from those official pre-2565 lists are allocated to their
 * real degree categories (GE / CORE / MAJOR_ELEC) instead of overflowing into FREE excess.
 * They are never added as future suggestions for 2565+ cohorts.
 */
import type { Category } from "./trail.js";

/**
 * Standard 132-credit RU BBA programmes revised in B.E. 2565 where 2560–2564 cohorts
 * required 33 General Education (GE) credits and 3 fewer Major Elective credits
 * (33 GE + 42 CORE + 51 Major + 6 Free = 132) before the 2565 GE reduction to 30.
 */
export const LEGACY_BBA_33_GE_PROGRAMS: ReadonlySet<string> = new Set([
  "bus-mgt",
  "bus-fin",
  "bus-mkt",
  "bus-adpr",
  "bus-hrm",
  "bus-ib",
  "bus-sbm",
]);

export function applyPre2565CreditRequirements(
  programId: string,
  entryYear: number | null,
  required: Record<Category, number>,
): void {
  if (entryYear === null || entryYear > 64) return;
  if (!LEGACY_BBA_33_GE_PROGRAMS.has(programId)) return;
  if (required.GE === 30 && required.MAJOR_ELEC >= 12) {
    required.GE = 33;
    required.MAJOR_ELEC -= 3;
  }
}

/** Official university-wide RU General Education codes (2560–2564 curricula). */
export const PRE_2565_RU_GE_CODES: ReadonlySet<string> = new Set([
  // Compulsory university GE
  "RAM1000",
  // Thai language
  "THA1001", "THA1002", "THA1003",
  // English & foreign language GE sequences
  "ENG1001", "ENG1002", "ENG2001", "ENG2002", "ENG2003",
  "CHI1001", "CHI1002", "CHI2001", "CHI2002",
  "FRE1001", "FRE1002", "FRE2001", "FRE2002",
  "GER1001", "GER1002", "GER2001", "GER2002",
  "JPN1001", "JPN1002", "JPN2001", "JPN2002",
  "KOR1001", "KOR1002", "KOR2001", "KOR2002",
  "RUS1001", "RUS1002", "RUS2001", "RUS2002",
  "SPA1001", "SPA1002", "SPA2001", "SPA2002",
  // Humanities
  "HIS1001", "HIS1002", "HIS1003", "HIS1201",
  "HPR1001", "HPR1002",
  "LIS1001", "LIS1003",
  "PHI1003", "ART1003", "MCS1150",
  // Social sciences
  "POL1100", "POL1101", "LAW1004", "ECO1003", "SOC1003", "PSY1001", "GEO1001", "GEO1002",
  // Science, mathematics & IT
  "MTH1003", "STA1003", "STA2003", "INT1004", "INT1005",
  "SCI1003", "BIO1001", "CMS1003", "PHY1001", "AGR1003", "ENV1003", "HED1101", "COS1101",
]);

/** Pre-2565 BBA core courses superseded by newer codes in 2565+. */
export const LEGACY_BBA_CORE_CODES: ReadonlySet<string> = new Set([
  "BUS2101",
  "MTH1103",
]);

/** Additional pre-2565 department prefixes per legacy BBA programme (for renamed prefixes). */
export const LEGACY_BBA_MAJOR_PREFIXES: Readonly<Record<string, readonly string[]>> = {
  "bus-mkt": ["MKT"],
  "bus-mgt": ["MGT"],
  "bus-fin": ["FIN"],
  "bus-ib": ["INB"],
  "bus-adpr": ["BAP", "DBC"],
  "bus-sbm": ["SBM", "LOG"],
  "bus-tour": ["TOM", "HOT", "HIT"],
  "bus-acc": ["ACC"],
  "bus-accfin": ["ACC", "FIN"],
  "bus-hrm": ["HRM"],
};

export function classifyPre2565LegacyCourse(
  programId: string,
  code: string,
  majorPrefixes: ReadonlySet<string>,
): Exclude<Category, "FREE"> | null {
  if (PRE_2565_RU_GE_CODES.has(code)) return "GE";
  if (LEGACY_BBA_CORE_CODES.has(code)) return "CORE";
  const prefix = code.slice(0, 3);
  if (majorPrefixes.has(prefix) || LEGACY_BBA_MAJOR_PREFIXES[programId]?.includes(prefix)) {
    return "MAJOR_ELEC";
  }
  return null;
}
