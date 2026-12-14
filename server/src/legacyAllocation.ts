import type { DB } from "./db.js";
import type { Category, TrailInput } from "./trail.js";
import { creditExemptionsByCategory, programmeDefinition } from "./curriculum/service.js";
import { applyPre2565CreditRequirements, classifyPre2565LegacyCourse, LEGACY_BBA_GE_CODES, LEGACY_BBA_PRE2565_SUBSTITUTIONS, shouldDrop2565Course } from "./legacyPre2565.js";
import { legacyBbaFreeExcludedCodes } from "./legacyBbaFreeExclusions.js";
import { satisfiedTargetsFor } from "./courseEquivalencies.js";

/**
 * The entry year as the two digits of its Buddhist-era year ("69"), however it was typed: "69",
 * "2569", Thai digits, or a Christian-era year ("2026"). Null when it cannot be read.
 */
export function entryYearOf(raw: string | null | undefined): string | null {
  const s = String(raw ?? "").trim().replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50));
  if (/^\d{2}$/.test(s)) return s;
  if (/^25\d{2}$/.test(s)) return s.slice(2);
  if (/^20\d{2}$/.test(s)) return String(+s + 543).slice(2);
  return null;
}

export type LegacyAllocationBase = {
  programId: string;
  entryYear: number | null;
  required: Record<Category, number>;
  courses: TrailInput["courses"];
  groups: Record<string, number>;
  passed: string[];
  current: string[];
  otherCourses: NonNullable<TrailInput["otherCourses"]>;
  otherCredits: number;
  outsideSet: Set<string>;
  inMajor: Set<string>;
  appliedExemptions: Partial<Record<Category, number>>;
  freeExclude: readonly string[];
  addedPre2565Codes: string[];
};

export function loadLegacyAllocationBase(
  db: DB,
  userId: string,
  { passed, current, extraPinned = [] }: { passed: string[]; current: string[]; extraPinned?: string[] },
): LegacyAllocationBase | null {
  const profile = db.prepare("SELECT university_id, program_id, entry_year FROM user_profiles WHERE user_id = ?").get(userId) as { university_id: string | null; program_id: string | null; entry_year: string | null } | undefined;
  const programId = profile?.program_id;
  if (!programId || (profile?.university_id && profile.university_id !== "ru")) return null;
  if (programmeDefinition(db, programId)) return null;
  const required = Object.fromEntries(
    (db.prepare("SELECT category, required_credits FROM program_credit_requirements WHERE program_id = ?").all(programId) as { category: Category; required_credits: number }[]).map((r) => [r.category, r.required_credits]),
  ) as Record<Category, number>;
  if (!("CORE" in required)) return null;
  const parsedEntry = entryYearOf(profile?.entry_year);
  const entryYear = parsedEntry === null ? null : Number(parsedEntry);
  applyPre2565CreditRequirements(programId, entryYear, required);
  const appliedExemptions: Partial<Record<Category, number>> = {};
  for (const [cat, exempt] of Object.entries(creditExemptionsByCategory(db, userId))) {
    if (cat in required && exempt > 0) {
      const applied = Math.min(required[cat as Category], exempt);
      if (applied > 0) {
        required[cat as Category] -= applied;
        appliedExemptions[cat as Category] = applied;
      }
    }
  }
  const courses = db.prepare(
    `SELECT c.code, c.credits, pc.category, pc.plan_year AS planYear, pc.plan_sem AS planSem, c.name_en, c.name_th,
            CASE WHEN pc.category = 'GE' THEN c.choose_group END AS "group"
     FROM program_courses pc JOIN courses c ON c.code = pc.course_code WHERE pc.program_id = ?`,
  ).all(programId) as TrailInput["courses"];
  const groups = Object.fromEntries((db.prepare("SELECT id, choose FROM course_groups").all() as { id: string; choose: number }[]).map((g) => [g.id, g.choose]));
  const touched = new Set([...passed, ...current]);
  const addedPre2565Codes: string[] = [];
  if (entryYear !== null && entryYear <= 64) {
    for (let i = courses.length - 1; i >= 0; i--) {
      if (shouldDrop2565Course(programId, entryYear, courses[i].code, courses[i].category, touched)) {
        courses.splice(i, 1);
      }
    }
    const sub = LEGACY_BBA_PRE2565_SUBSTITUTIONS[programId];
    if (sub) {
      const existingCodes = new Set(courses.map((c) => c.code));
      const toAdd = sub.addPre2565.filter((item) => !existingCodes.has(item.code));
      if (toAdd.length > 0) {
        const metaRows = db.prepare(
          `SELECT code, credits, name_en, name_th FROM courses WHERE code IN (${toAdd.map(() => "?").join(",")})`,
        ).all(...toAdd.map((x) => x.code)) as Array<{ code: string; credits: number; name_en: string | null; name_th: string | null }>;
        const metaByCode = new Map(metaRows.map((r) => [r.code, r]));
        for (const item of toAdd) {
          const meta = metaByCode.get(item.code);
          courses.push({
            code: item.code,
            credits: meta?.credits ?? 3,
            category: item.category,
            planYear: null,
            planSem: null,
            group: null,
            name_en: meta?.name_en ?? null,
            name_th: meta?.name_th ?? null,
          });
          addedPre2565Codes.push(item.code);
        }
      }
    }
  }
  const inMajor = new Set(courses.map((c) => c.code));
  const satisfiesMajor = (code: string) => satisfiedTargetsFor(code).some((t) => inMajor.has(t) && (t === code || !touched.has(t)));
  const rawOutside = [...new Set([...passed, ...current])].filter((c) => !satisfiesMajor(c));
  if (entryYear !== null && entryYear <= 64 && rawOutside.length > 0) {
    const majorPrefixes = new Set(
      courses
        .filter((c) => c.category === "MAJOR_REQ" || c.category === "MAJOR_ELEC")
        .map((c) => c.code.slice(0, 3)),
    );
    const metaByCode = new Map(
      (db.prepare(
        `SELECT code, credits, name_en, name_th FROM courses WHERE code IN (${rawOutside.map(() => "?").join(",")})`,
      ).all(...rawOutside) as Array<{ code: string; credits: number; name_en: string | null; name_th: string | null }>)
        .map((r) => [r.code, r]),
    );
    const hasExplicitGe = Boolean(LEGACY_BBA_GE_CODES[programId]);
    let geUsed = courses
      .filter((c) => c.category === "GE" && touched.has(c.code))
      .reduce((sum, c) => sum + c.credits, 0);
    for (const code of rawOutside) {
      const cat = classifyPre2565LegacyCourse(programId, code, majorPrefixes);
      if (!cat) continue;
      const meta = metaByCode.get(code);
      const credits = meta?.credits ?? 3;
      if (cat === "GE" && !hasExplicitGe) {
        if (geUsed + credits > (required.GE ?? 0)) continue;
        geUsed += credits;
      }
      courses.push({
        code,
        credits,
        category: cat,
        planYear: null,
        planSem: null,
        group: null,
        name_en: meta?.name_en ?? null,
        name_th: meta?.name_th ?? null,
      });
      inMajor.add(code);
    }
  }
  const outside = [...new Set([...passed, ...current])].filter((c) => !inMajor.has(c));
  const outsideSet = new Set(outside);
  const pinnedOutside = extraPinned.filter((c) => !inMajor.has(c));
  const allOutside = [...new Set([...outside, ...pinnedOutside])];
  const otherCourses = allOutside.length === 0 ? [] : db.prepare(
    `SELECT code, credits FROM courses WHERE code IN (${allOutside.map(() => "?").join(",")})`,
  ).all(...allOutside) as NonNullable<TrailInput["otherCourses"]>;
  const otherCredits = otherCourses.reduce((sum, course) => sum + (outsideSet.has(course.code) ? course.credits : 0), 0);
  return {
    programId,
    entryYear,
    required,
    courses,
    groups,
    passed,
    current,
    otherCourses,
    otherCredits,
    outsideSet,
    inMajor,
    appliedExemptions,
    freeExclude: legacyBbaFreeExcludedCodes(programId, entryYear),
    addedPre2565Codes,
  };
}
