/**
 * Verified Ramkhamhaeng University (RU) old/new course-code equivalencies.
 *
 * Every entry here is grounded in official RU handbooks and MR30 registration tables:
 * - Bidirectional groups: exact same subject renumbered across curriculum revisions.
 * - Directional substitutions: verified older-curriculum course accepted in place of a
 *   newer course in non-accounting revisions, never vice versa.
 */

export type SymmetricEquivalency = {
  codes: readonly string[];
  source: string;
};

export type DirectionalEquivalency = {
  from: string;
  to: string;
  source: string;
};

/** Verified bidirectional same-subject RU renumberings. */
export const SYMMETRIC_EQUIVALENCIES: readonly SymmetricEquivalency[] = [
  {
    codes: ["ACC1104", "ACC2134"],
    source: "RU 2569 BA Handbook (05_69.pdf p. 132) & 2/2569 MR30: Management Accounting (การบัญชีบริหาร, 3 cr)",
  },
  {
    codes: ["LAW2116", "LAW2016"],
    source: "RU 2/2569 MR30 & RU 2564/2569 BA Handbooks: Business Law (กฎหมายธุรกิจ, 3 cr)",
  },
  {
    codes: ["DBC2101", "BUS2101"],
    source: "RU 2569 BA Handbook (05_69.pdf p. 132 sec. 2.1) & 2/2569 MR30: Business Communication (3 cr)",
  },
  {
    codes: ["LAW1104", "LAW1004"],
    source: "RU 2/2569 MR30 & Faculty of Law 2/2569 amendments: Introduction to Law (ความรู้เบื้องต้นเกี่ยวกับกฎหมายทั่วไป, 3 cr)",
  },
  {
    codes: ["INB3118", "INB4110"],
    source: "RU 2/2569 MR30 & RU 2564/2569 BA Handbooks: SME in International Trade (3 cr)",
  },
  // Verified Faculty of Mass Communication 2560 (MCS*) <-> 2565+ (CDM*) renumberings (11_69.pdf pp. 499–501, 10_64.pdf pp. 417–419, 2/2569 MR30).
  ...(
    [
      ["CDM1101", "MCS1150"], ["CDM2102", "MCS2160"], ["CDM2103", "MCS1151"],
      ["CDM2104", "MCS3190"], ["CDM2105", "MCS2390"], ["CDM3106", "MCS4170"],
      ["CDM2201", "MCS1450"], ["CDM2203", "MCS1460"], ["CDM2204", "MCS1250"],
      ["CDM3205", "MCS3185"], ["CDM3206", "MCS4350"], ["CDM3207", "MCS4450"],
      ["CDM3208", "MCS2170"], ["CDM3209", "MCS4151"], ["CDM3210", "MCS3380"],
      ["CDM4211", "MCS4190"], ["CDM4212", "MCS4150"], ["CDM4213", "MCS4362"],
      ["CDM4214", "MCS4470"], ["CDM4216", "MCS3473"], ["CDM2301", "MCS2250"],
      ["CDM2302", "MCS2260"], ["CDM2303", "MCS1350"], ["CDM2304", "MCS3250"],
      ["CDM2305", "MCS3281"], ["CDM3305", "MCS3182"], ["CDM3306", "MCS2471"],
      ["CDM3307", "MCS3292"], ["CDM3308", "MCS3451"], ["CDM3309", "MCS3472"],
      ["CDM4310", "MCS3261"], ["CDM4311", "MCS3271"], ["CDM4312", "MCS3251"],
      ["CDM4313", "MCS3470"], ["CDM4314", "MCS3471"], ["CDM4316", "MCS2462"],
      ["CDM2402", "MCS2150"], ["CDM2403", "MCS3151"], ["CDM3404", "MCS2161"],
      ["CDM3405", "MCS4360"], ["CDM3406", "MCS3181"], ["CDM3407", "MCS2162"],
      ["CDM4408", "MCS3461"], ["CDM4409", "MCS3184"], ["CDM4410", "MCS3354"],
    ] as const
  ).map((codes) => ({
    codes,
    source: "RU 2569 Mass Communication Handbook (11_69.pdf pp. 499–501), 2564 Handbook (10_64.pdf pp. 417–419) & 2/2569 MR30",
  })),
];

/** Verified one-way substitutions (never symmetric). */
export const DIRECTIONAL_EQUIVALENCIES: readonly DirectionalEquivalency[] = [
  {
    from: "ACC1101",
    to: "ACC1103",
    source: "RU 2569 BA Handbook (05_69.pdf p. 132 sec. 2.2.2): ACC1101 satisfies ACC1103 in 2565+ non-accounting BBA; ACC1103 never satisfies ACC1101",
  },
];

const symmetricPeers = new Map<string, string[]>();
for (const group of SYMMETRIC_EQUIVALENCIES) {
  for (const code of group.codes) {
    const others = group.codes.filter((c) => c !== code);
    const prev = symmetricPeers.get(code) ?? [];
    symmetricPeers.set(code, [...new Set([...prev, ...others])]);
  }
}

const directionalFromMap = new Map<string, string[]>(); // target -> [accepted sources]
const directionalToMap = new Map<string, string[]>();   // source -> [satisfied targets]
for (const { from, to } of DIRECTIONAL_EQUIVALENCIES) {
  directionalFromMap.set(to, [...(directionalFromMap.get(to) ?? []), from]);
  directionalToMap.set(from, [...(directionalToMap.get(from) ?? []), to]);
}

/** Codes that satisfy a requirement or prerequisite for `targetCode` (exact match first). */
export function codesSatisfying(targetCode: string): string[] {
  const sym = symmetricPeers.get(targetCode) ?? [];
  const dir = directionalFromMap.get(targetCode) ?? [];
  return sym.length || dir.length ? [targetCode, ...sym, ...dir] : [targetCode];
}

/** Target requirement codes that taking/passing `passedCode` can satisfy (exact match first). */
export function satisfiedTargetsFor(passedCode: string): string[] {
  const sym = symmetricPeers.get(passedCode) ?? [];
  const dir = directionalToMap.get(passedCode) ?? [];
  return sym.length || dir.length ? [passedCode, ...sym, ...dir] : [passedCode];
}

/**
 * Codes that share the exact same subject identity across revisions and must never double-count.
 * One-way curriculum substitutions (e.g. ACC1101 -> ACC1103) satisfy target requirements without
 * making the two distinct courses mutually exclusive in open free electives.
 */
export function conflictCodesFor(code: string): string[] {
  const sym = symmetricPeers.get(code) ?? [];
  return sym.length ? [code, ...sym] : [code];
}

/** Other related equivalent codes (excluding `code` itself), for search and UI hints. */
export function allEquivalentCodes(code: string): string[] {
  const sym = symmetricPeers.get(code) ?? [];
  const dirTo = directionalToMap.get(code) ?? [];
  const dirFrom = directionalFromMap.get(code) ?? [];
  return [...new Set([...sym, ...dirTo, ...dirFrom])].filter((c) => c !== code);
}

/** True when `set` contains `targetCode` or a verified equivalent that satisfies it. */
export function hasEquivalentInSet(targetCode: string, set: ReadonlySet<string>): boolean {
  if (set.has(targetCode)) return true;
  for (const candidate of codesSatisfying(targetCode)) {
    if (candidate !== targetCode && set.has(candidate)) return true;
  }
  return false;
}

/** Returns the matching code in `set` that satisfies `targetCode` (preferring exact match). */
export function findEquivalentInSet(targetCode: string, set: ReadonlySet<string>): string | undefined {
  if (set.has(targetCode)) return targetCode;
  for (const candidate of codesSatisfying(targetCode)) {
    if (candidate !== targetCode && set.has(candidate)) return candidate;
  }
  return undefined;
}
