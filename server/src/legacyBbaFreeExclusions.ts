/**
 * Verified Free Elective (หมวดวิชาเลือกเสรี) exclusion lists for Central RU
 * Faculty of Business Administration programmes (fac-bus).
 *
 * Sources:
 * - 2565+ curricula: Official RU 2569 Faculty of Business Administration Admission Handbook
 *   (https://www.ru.ac.th/th/Center_study_plan/21/05_69.pdf):
 *   - bus-mgt (p. 96), bus-fin (p. 99), bus-mkt (p. 102), bus-adpr (p. 105),
 *     bus-tour (p. 110), bus-hrm (p. 115), bus-ib (p. 118), bus-sbm (p. 121),
 *     bus-acc (p. 125), bus-accfin (p. 128).
 *   Every 2565+ programme permits any open RU course or uncounted Major Elective as
 *   Free Electives (including extra 2565+ RAM11xx–RAM13xx GE courses) except the
 *   explicitly excluded legacy/service/overlapping codes below.
 * - Pre-2565 (2560–2564) curricula: Official RU 2564 Handbook (04_64.pdf p. 94).
 */

const COMMON_OLD_GE_2565_PLUS = [
  "ENG1001", "ENG1002", "ENG2001", "ENG2002",
  "HPR1001", "INT1004", "LIS1001", "MTH1003",
  "POL1101", "PSY1001", "RAM1000", "THA1003",
] as const;

const PRE_2565_BBA_FREE_EXCLUDED: readonly string[] = [
  "ACC1130", "ECO1003", "INT1005",
  "LAW2015", "LAW3015", "LAW2033", "LAW2034", "LAW3035", "LAW3036",
  "MTH1101", "MTH1102", "MTH1103",
  "MGT1001", "MGT4004", "STA1003",
];

const BBA_2565_PLUS_FREE_EXCLUDED: Readonly<Record<string, readonly string[]>> = {
  "bus-mgt": [
    ...COMMON_OLD_GE_2565_PLUS,
    "ACC1101", "ACC1102", "ACC1130", "ECO1101", "ECO1102",
    "LAW2016", "LAW2115", "MGT1001", "MGT4004",
  ],
  "bus-fin": [
    ...COMMON_OLD_GE_2565_PLUS,
    "ACC1101", "ACC1102", "ACC2134", "BUS2101", "ECO1101", "ECO1102",
    "ENS3202", "LAW2016", "LAW2115",
    "ACC1103", "ACC1130", "MGT1001",
    "ECO1003", "INT1005", "STA1003",
  ],
  "bus-mkt": [
    ...COMMON_OLD_GE_2565_PLUS,
    "ACC1130", "ACC1101", "ACC1102", "BUS2101", "ECO1101", "ECO1102",
    "LAW2016", "LAW2115", "MGT1001", "INB3319", "INB3314",
  ],
  "bus-adpr": [
    ...COMMON_OLD_GE_2565_PLUS,
    "MTH1103", "HIS1003", "PSY1003", "THA1001", "THA1002",
    "ENG2101", "ENG2102", "ENG2401", "ENS3101", "ENS4101", "SCI3001", "SCI4001",
    "INT1001", "INT1005", "LIS1003", "EIT1901", "HED1101", "GAS1001",
    "PHI1002", "PHI1005", "PHI1007", "ART1003", "MSA1003", "MCS1150",
    "ACC1130", "HRM2101", "ECO1003", "MGT1001", "MKT2101", "POL1100", "LAW1004", "SOC4077",
    "BIO1001", "BIO2202", "BIO1105", "GLY1003", "CMS1004", "CMS1103", "MET1003",
    "MTH1004", "MTH1101", "PHY1001", "PHY1105", "PHY1106", "SCI1002", "SCI1003",
    "STA1003", "STA2003", "AGR1003", "HIS1002", "HIS1001", "HIS1201",
    "PHI1000", "PHI1001", "PHI1003", "PHI2103", "SOC1003", "SOC2033",
    "ACC1101", "ACC1102", "APR2101", "ECO1101", "ECO1102", "LAW2015", "BUS2101", "LAW2016",
  ],
  "bus-tour": [
    ...COMMON_OLD_GE_2565_PLUS,
    "ACC1101", "ACC1102", "ACC1130", "ACC2134", "ACC2248",
    "ECO1101", "ECO1102", "ECO1103", "INT1005",
    "LAW2016", "LAW2115", "LAW3115", "LAW3153", "LAW3136",
    "MGT1001", "MGT3312", "MKT3328", "MTH1103", "STA1003",
  ],
  "bus-hrm": [
    ...COMMON_OLD_GE_2565_PLUS,
    "LAW2016", "LAW2015", "ACC1130", "ACC1101", "ACC1102",
    "ECO1101", "ECO1102", "MGT1001",
  ],
  "bus-ib": [
    ...COMMON_OLD_GE_2565_PLUS,
    "LAW2016", "LAW2015", "ACC1130", "ACC1101", "ACC1102",
    "ECO1101", "ECO1102", "MGT1001",
  ],
  "bus-sbm": [
    ...COMMON_OLD_GE_2565_PLUS,
    "ACC1101", "ACC1102", "ACC1130", "ACC2134",
    "ECO1101", "ECO1102", "ECO1103", "INB3103", "INB4115", "INT1005",
    "LAW2016", "LAW2115", "LAW3115", "LAW3158", "LAW3159", "LAW3153", "LAW3156",
    "MGT1001", "MGT3303", "MGT3306", "MGT3310", "MGT3312", "MKT4303",
    "MTH1103", "SOC2033", "STA1003",
  ],
  "bus-acc": [
    ...COMMON_OLD_GE_2565_PLUS,
    "MTH1103", "ECO1101", "ECO1102", "LAW2016", "LAW2015",
    "ACC1103", "ACC1104", "ACC1130", "ACC2130", "ACC2133", "ACC2134",
    "ECO1103", "INT1005", "MGT1001", "LAW3015", "STA1003",
  ],
  "bus-accfin": [
    ...COMMON_OLD_GE_2565_PLUS,
    "MTH1103", "ECO1101", "ECO1102", "LAW2016", "LAW2015",
    "ACC1103", "ACC1104", "ACC1130", "ACC2130", "ACC2133", "ACC2134",
    "ECO1103", "INT1005", "MGT1001", "LAW3015", "STA1003",
  ],
};

/**
 * Returns official Free Elective exclusion codes for legacy Central fac-bus programmes.
 * Normalizes 4-digit BE entry years (e.g. 2564) and 2-digit entry years (e.g. 64).
 */
export function legacyBbaFreeExcludedCodes(programId: string, entryYear: number | null): readonly string[] {
  const twoDigitYear = entryYear === null ? null : entryYear >= 2500 ? entryYear - 2500 : entryYear;
  if (twoDigitYear !== null && twoDigitYear <= 64) {
    return programId.startsWith("bus-") ? PRE_2565_BBA_FREE_EXCLUDED : [];
  }
  return BBA_2565_PLUS_FREE_EXCLUDED[programId] ?? [];
}
