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
  "KHM1001", "KHM1002",
  "KOR1001", "KOR1002", "KOR2001", "KOR2002",
  "LAO1001", "LAO1002", "LAO2001", "LAO2002",
  "RUS1001", "RUS1002", "RUS2001", "RUS2002",
  "SPA1001", "SPA1002", "SPA2001", "SPA2002",
  // Humanities
  "HIS1001", "HIS1002", "HIS1003", "HIS1201",
  "HPR1001", "HPR1002",
  "LIS1001", "LIS1003",
  "PHI1000", "PHI1001", "PHI1002", "PHI1003", "PHI1005", "PHI1007",
  "ART1003", "MSA1003", "MCS1150", "MCS1250", "MCS1350", "MCS1460",
  // Social sciences
  "POL1100", "POL1101", "LAW1004", "ECO1003", "SOC1003", "PSY1001", "GEO1001", "GEO1002",
  // Science, mathematics & IT
  "MTH1003", "STA1003", "STA2003", "INT1004", "INT1005",
  "SCI1003", "BIO1001", "CMS1003", "PHY1001", "AGR1003", "ENV1003", "HED1101", "COS1101",
]);

/** Pre-2565 BBA core courses superseded by newer codes in 2565+ (e.g. ACC1103/ACC1104/DBC2101). */
export const LEGACY_BBA_CORE_CODES: ReadonlySet<string> = new Set([
  "ACC1101",
  "ACC1102",
  "BUS2101",
  "MTH1103",
]);

/**
 * Verified pre-2565 compulsory major courses (MAJOR_REQ) that were retired or replaced
 * in the 2565 revision (RU 2564 Admission Handbook pp. 105–106 for bus-ib).
 */
export const LEGACY_BBA_MAJOR_REQ_CODES: Readonly<Record<string, ReadonlySet<string>>> = {
  "bus-ib": new Set(["INB3102", "INB3108", "INB3110", "INB3114"]),
};

/**
 * Verified fixed 33-credit General Education course sets for 2560–2564 BBA curricula
 * (RU 2564 Admission Handbook p. 105 for bus-ib). When defined for a programme, only these
 * courses count as GE so university-wide 1000/2000-level courses taken as Free Electives
 * stay in FREE instead of displacing required GE courses into excess.
 */
export const LEGACY_BBA_GE_CODES: Readonly<Record<string, ReadonlySet<string>>> = {
  "bus-ib": new Set([
    "INT1004", "MTH1003", "LIS1001", "HPR1001",
    "PSY1001", "POL1101", "RAM1000",
    "ENG1001", "ENG1002", "ENG2001", "ENG2002",
    "THA1003",
  ]),
};

/**
 * Verified 2565+ replacement codes superseded by the 2560–2564 curriculum for pre-2565 BBA cohorts,
 * together with the corresponding pre-2565 courses to substitute into the degree list.
 */
export const LEGACY_BBA_PRE2565_SUBSTITUTIONS: Readonly<
  Record<
    string,
    {
      drop2565: readonly string[];
      addPre2565: ReadonlyArray<{ code: string; category: Exclude<Category, "FREE"> }>;
    }
  >
> = {
  "bus-ib": {
    drop2565: ["ACC1103", "ACC1104", "DBC2101", "INB3116", "INB3117", "INB3118", "INB3119"],
    addPre2565: [
      ...[...LEGACY_BBA_GE_CODES["bus-ib"]].map((code) => ({ code, category: "GE" as const })),
      { code: "ACC1101", category: "CORE" },
      { code: "ACC1102", category: "CORE" },
      { code: "BUS2101", category: "CORE" },
      { code: "INB3102", category: "MAJOR_REQ" },
      { code: "INB3108", category: "MAJOR_REQ" },
      { code: "INB3110", category: "MAJOR_REQ" },
      { code: "INB3114", category: "MAJOR_REQ" },
      { code: "INB4110", category: "MAJOR_ELEC" },
      { code: "INB4116", category: "MAJOR_ELEC" },
    ],
  },
};

export function shouldDrop2565Course(
  programId: string,
  entryYear: number | null,
  code: string,
  category: string,
  touched: ReadonlySet<string>,
): boolean {
  if (entryYear === null || entryYear > 64 || touched.has(code)) return false;
  if (LEGACY_BBA_PRE2565_SUBSTITUTIONS[programId]?.drop2565.includes(code)) return true;
  const explicitGe = LEGACY_BBA_GE_CODES[programId];
  return Boolean(explicitGe && category === "GE" && !explicitGe.has(code));
}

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
  const explicitGe = LEGACY_BBA_GE_CODES[programId];
  if (explicitGe) {
    if (explicitGe.has(code)) return "GE";
  } else if (PRE_2565_RU_GE_CODES.has(code)) {
    return "GE";
  }
  if (LEGACY_BBA_CORE_CODES.has(code)) return "CORE";
  if (LEGACY_BBA_MAJOR_REQ_CODES[programId]?.has(code)) return "MAJOR_REQ";
  const prefix = code.slice(0, 3);
  if (majorPrefixes.has(prefix) || LEGACY_BBA_MAJOR_PREFIXES[programId]?.includes(prefix)) {
    return "MAJOR_ELEC";
  }
  return null;
}
