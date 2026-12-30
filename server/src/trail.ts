/**
 * The trail planner: from where a student is now to their degree, term by term.
 *
 * It answers two questions. Can I graduate by the term I want? And what would I
 * take each term to get there? It works from official records only:
 *   - what the major requires, and the order the faculty recommends (migrations 033, 035);
 *   - which terms each course has actually been offered in (migration 034);
 *   - the university's limit on credits per term.
 * The past does not bind the future: a course placed in a "first term" because it
 * has always run in first terms may not run next year. Every placed course
 * therefore carries how often it has been offered in that kind of term, and the
 * plan should be looked at again when each new course list is published.
 *
 * This file is the engine: a pure function with no database in it (see
 * trailRoutes.ts for the routes), so it can be tested with made-up curricula.
 */
import { finalYearPlanningPolicy, finalYearStanding, lateStageSignals } from "./planningStage.js";
import { reservedAfterTerm } from "./termPlans.js";
import { conflictCodesFor, hasEquivalentInSet, satisfiedTargetsFor } from "./courseEquivalencies.js";

export type TermKind = "1" | "2" | "S";
export type Category = "GE" | "CORE" | "MAJOR_REQ" | "MAJOR_ELEC" | "FREE";

/** "2/69" -> second term of academic year 2569; "S/69" is the summer term after it. */
export function parseTerm(id: string): { kind: TermKind; year: number } {
  const m = /^([12S])\/(\d{2})$/.exec(id);
  if (!m) throw new Error(`not a term: ${id}`);
  return { kind: m[1] as TermKind, year: +m[2] };
}
const ORDER: Record<TermKind, number> = { "1": 0, "2": 1, S: 2 };
/** A number that grows with time, for comparing terms. */
export const termIndex = (id: string) => { const t = parseTerm(id); return t.year * 3 + ORDER[t.kind]; };
export function nextTerm(id: string, summers: boolean): string {
  const t = parseTerm(id);
  if (t.kind === "1") return `2/${t.year}`;
  if (t.kind === "2") return summers ? `S/${t.year}` : `1/${t.year + 1}`;
  return `1/${t.year + 1}`;
}

/**
 * Candidate graduation target terms for Trail's "Graduate by" selector:
 * includes the current term, the current academic year's summer term (e.g. S/69),
 * the next 16 regular terms (8 academic years), future summer terms when `summers`
 * is enabled, and any valid saved target at or after `currentTerm`.
 */
export function targetTerms(currentTerm: string, summers = false, savedTarget?: string | null): string[] {
  const set = new Set<string>([currentTerm]);
  const { year, kind } = parseTerm(currentTerm);
  if (kind !== "S") set.add(`S/${year}`);
  let t = currentTerm;
  for (let i = 0; i < 16; i++) {
    t = nextTerm(t, false);
    set.add(t);
    if (summers && parseTerm(t).kind === "2") set.add(`S/${parseTerm(t).year}`);
  }
  if (savedTarget && /^[12S]\/\d{2}$/.test(savedTarget) && termIndex(savedTarget) >= termIndex(currentTerm)) {
    set.add(savedTarget);
  }
  return [...set].sort((a, b) => termIndex(a) - termIndex(b));
}

/**
 * The university's limits on credits a student may register for in one term: at least 9 and at
 * most 22 in a regular term, at most 9 in a summer term. Regulation of Ramkhamhaeng University
 * on Bachelor's Degree Study B.E. 2560 (ข้อบังคับมหาวิทยาลัยรามคำแหง ว่าด้วยการศึกษาระดับปริญญาตรี
 * พ.ศ. 2560), clause 13.4, http://www.oasc.ru.ac.th/images/doc/post/study2560.pdf; repeated in the
 * registrar's 2569 handbook (http://www.regis.ru.ac.th/campus/Ca69/Campus_p0369.pdf, p. 6).
 * (24 and 12 were the limits before 2560.) A student graduating that term may be allowed more
 * by the dean; that is not assumed. Clause 15.1: a summer is 8 weeks, 7 of classes and 1 of
 * exams, and is optional.
 */
export const CREDIT_LIMITS = { regular: 22, summer: 9, regularMin: 9 } as const;
/** Upper bound for a single graduating regular term with special faculty/dean approval. */
export const GRADUATING_REGULAR_MAX = 30;
/** Upper bound for a single graduating summer term (กาขอจบการศึกษา, RU B.E. 2560). */
export const GRADUATING_SUMMER_MAX = 18;

/** A specific term overrides the default pace, within the university's ceiling.
 * Routes validate saved values strictly; this also protects direct engine calls.
 * At most one term total (the latest such override) may use the graduating-term
 * ceiling — up to GRADUATING_REGULAR_MAX (30) for a regular term, or up to
 * GRADUATING_SUMMER_MAX (18) for a summer term.
 * A zero summer is an intentional break, not a missing value.
 */
export function termCreditLimit(term: string, defaultLimit: number, termLimits?: Record<string, number>): number {
  const summer = parseTerm(term).kind === 'S';
  let graduatingTerm: string | null = null;
  if (termLimits) {
    let bestIdx = -1;
    for (const [t, val] of Object.entries(termLimits)) {
      const normalCap = t.startsWith('S/') ? CREDIT_LIMITS.summer : CREDIT_LIMITS.regular;
      if (!Number.isInteger(val) || val <= normalCap) continue;
      const idx = termIndex(t);
      if (idx > bestIdx) { bestIdx = idx; graduatingTerm = t; }
    }
  }
  const ceiling = term === graduatingTerm
    ? (summer ? GRADUATING_SUMMER_MAX : GRADUATING_REGULAR_MAX)
    : (summer ? CREDIT_LIMITS.summer : CREDIT_LIMITS.regular);
  const override = termLimits?.[term];
  if (Number.isInteger(override)) return Math.max(summer ? 0 : CREDIT_LIMITS.regularMin, Math.min(ceiling, override!));
  return Math.min(defaultLimit, summer ? CREDIT_LIMITS.summer : CREDIT_LIMITS.regular);
}

export type TrailCourse = {
  code: string;
  credits: number;
  category: Exclude<Category, "FREE">;
  /** Where the faculty's four-year plan puts it (1..4, 1..2); null for electives. */
  planYear: number | null;
  planSem: number | null;
  /** General education: the "choose N of these" group it belongs to, if any. */
  group: string | null;
  /** For matching an elective place that names a kind of elective. */
  name_en?: string | null;
  name_th?: string | null;
};
export type TrailSlot = { kind: "MAJOR_ELEC" | "FREE"; planYear: number; planSem: number; label: string };

export type TrailInput = {
  required: Record<Category, number>;
  courses: TrailCourse[];
  slots: TrailSlot[];
  /** How many courses must be taken from each choose-group. */
  groups: Record<string, number>;
  /** Terms each course has been offered in, from the registrar's past lists. */
  history: Record<string, string[]>;
  /** Every term those lists cover (so "never offered" can be told from "no record"). */
  historyTerms: string[];
  /** Courses already passed, and those being taken this term (counted as done). */
  passed: string[];
  current: string[];
  /** Credits of passed or current courses that are outside the major's lists (they count as free electives). */
  otherCredits: number;
  /** Exact metadata for outside-major courses, so passed and current credit remain separate.
   * When omitted, otherCredits is the older aggregate of completed free-elective credit.
   */
  otherCourses?: Array<{ code: string; credits: number }>;
  currentTerm: string;
  /** Used only for automatic planning order, never as a registration prerequisite. */
  entryYear?: number | null;
  /**
   * The first term to plan. The term after the current one once this term's courses are
   * chosen; the current term itself while they are not (the plan then says what to take now).
   */
  firstTerm?: string;
  /**
   * The published course list of one term (the current one), when there is one: exactly which
   * courses run, and each one's exam ("2027-03-15 A"). In that term the plan uses this instead
   * of what past terms suggest, and does not put two exams in the same period.
   */
  published?: { term: string; offered: string[]; exams: Record<string, string> };
  publishedTerms?: Record<string, { term: string; offered: string[]; exams: Record<string, string> }>;
  targetTerm: string;
  summers: boolean;
  /** The student's own ceiling per regular term, if lower than the university's. */
  maxPerTerm?: number;
  /** Saved ceilings for individual terms; summer zero means no study that summer. */
  termLimits?: Record<string, number>;
  /** Saved student course selections for individual future terms. */
  termPlans?: Record<string, string[]>;
  /** Gentle default pacing; false after the student saves a credit-limit choice. */
  paceToTarget?: boolean;
  /** Category-level exemption credits already deducted from `required`. */
  appliedExemptions?: Partial<Record<Category, number>>;
  /** Courses excluded from counting toward Free Electives (e.g. RU 05_69.pdf / 04_64.pdf). */
  freeExclude?: readonly string[];
};

export type TrailItem = {
  /** A course the major names, or a place for an elective of the student's choice. */
  type: "course" | "choice" | "free";
  code: string | null;
  credits: number;
  category: Category;
  /** For a choice: the other courses that would fill the same requirement. */
  alternatives?: string[];
  /** For an elective place: the label the faculty's plan prints. */
  label?: string;
  /** Out of `of` recorded terms of this kind, how many offered the course. Null when there is no record at all. */
  offered: number | null;
  of: number;
  /** True when the term's own course list is published and the course is on it. */
  confirmed?: boolean;
};
export type TrailTerm = { term: string; kind: TermKind; max: number; credits: number; items: TrailItem[]; manual?: boolean };
export type Trail = {
  achievable: boolean;
  /** The term the plan below finishes in. */
  finishTerm: string | null;
  /** The earliest finish possible at the full credit limit every term. */
  earliestTerm: string | null;
  target: string;
  credits: { total: number; done: number; thisTerm: number; left: number };
  /** Degree allocation is separate from the raw registered workload. */
  creditAllocation: TrailCreditAllocation;
  planningPolicy: ReturnType<typeof finalYearPlanningPolicy>;
  /** Credits per regular term the plan is paced at. */
  pace: number;
  terms: TrailTerm[];
  /** Requirements that could not be placed in any term (the records show no term they run in). */
  unplaced: Array<{ code: string | null; category: Category; reason: "NEVER_IN_THESE_TERMS" }>;
  /** Kinds of term the past lists cover, e.g. { "1": 3, "2": 2, "S": 2 }. */
  recorded: Record<TermKind, number>;
};

export type TrailCreditAllocation = {
  passed: { registered: number; applied: number; excess: number };
  current: { registered: number; applied: number; excess: number };
  byCategory: Record<Category, { passed: number; current: number }>;
  allocatedCodes: Record<Category, { passed: string[]; current: string[] }>;
  excess: Array<{ code: string | null; credits: number; phase: "passed" | "current"; category: Category; group: string | null; reason: "GROUP_QUOTA" | "CATEGORY_QUOTA" | "FREE_EXCLUDED" }>;
};

/** Allocate earned work before in-progress work. A choose-one group never creates a
 * second degree place just because both alternatives were registered. Within each phase,
 * primary requirements fill first, then dedicated FREE courses, then eligible non-excluded
 * GE/MAJOR_ELEC overflow spills into any remaining FREE quota.
 */
export function allocateTrailCredits(input: Pick<TrailInput, "required" | "courses" | "groups" | "passed" | "current" | "otherCredits" | "otherCourses" | "freeExclude">): TrailCreditAllocation {
  const byCode = new Map(input.courses.map(course => [course.code, course]));
  const other = new Map(input.otherCourses?.map(course => [course.code, course.credits]));
  const freeExcluded = new Set(input.freeExclude ?? []);
  const byCategory = Object.fromEntries((["GE", "CORE", "MAJOR_REQ", "MAJOR_ELEC", "FREE"] as Category[])
    .map(category => [category, { passed: 0, current: 0 }])) as TrailCreditAllocation["byCategory"];
  const allocatedCodes: TrailCreditAllocation["allocatedCodes"] = {
    GE: { passed: [], current: [] },
    CORE: { passed: [], current: [] },
    MAJOR_REQ: { passed: [], current: [] },
    MAJOR_ELEC: { passed: [], current: [] },
    FREE: { passed: [], current: [] },
  };
  const result: TrailCreditAllocation = {
    passed: { registered: 0, applied: 0, excess: 0 }, current: { registered: 0, applied: 0, excess: 0 },
    byCategory, allocatedCodes, excess: [],
  };
  const seen = new Set<string>(), consumedConflicts = new Set<string>(), claimedTargets = new Set<string>(), groupCounts = new Map<string, number>();
  const resolveCourse = (code: string): TrailCourse | undefined => {
    const direct = byCode.get(code);
    if (direct) return direct;
    const rank: Record<TrailCourse["category"], number> = { CORE: 0, MAJOR_REQ: 1, GE: 2, MAJOR_ELEC: 3 };
    return satisfiedTargetsFor(code)
      .filter((t) => !claimedTargets.has(t))
      .map((t) => byCode.get(t))
      .filter((c): c is TrailCourse => !!c)
      .sort((a, b) => rank[a.category] - rank[b.category])[0];
  };
  const recordExcess = (phase: "passed" | "current", code: string | null, credits: number, category: Category, group: string | null, reason: TrailCreditAllocation["excess"][number]["reason"]) => {
    result[phase].excess += credits;
    result.excess.push({ code, credits, phase, category, group, reason });
  };
  const applyFree = (phase: "passed" | "current", code: string | null, credits: number, overflowSource?: { category: Category; group: string | null; reason: "GROUP_QUOTA" | "CATEGORY_QUOTA" }) => {
    if (code !== null && freeExcluded.has(code)) {
      recordExcess(phase, code, credits, overflowSource?.category ?? "FREE", overflowSource?.group ?? null, overflowSource?.reason ?? "FREE_EXCLUDED");
      return;
    }
    const remainingFree = Math.max(0, (input.required.FREE ?? 0) - byCategory.FREE.passed - byCategory.FREE.current);
    const applied = Math.min(credits, remainingFree);
    if (applied > 0) {
      byCategory.FREE[phase] += applied;
      result[phase].applied += applied;
      if (code !== null) allocatedCodes.FREE[phase].push(code);
    }
    const excess = credits - applied;
    if (excess > 0) {
      recordExcess(phase, code, excess, overflowSource?.category ?? "FREE", overflowSource?.group ?? null, overflowSource?.reason ?? "CATEGORY_QUOTA");
    }
  };
  for (const phase of ["passed", "current"] as const) {
    // Prefer exact curriculum codes over equivalent substitutions; keep alphabetical order within each tier.
    const sorted = [...new Set(input[phase])].sort((a, b) => (byCode.has(a) ? 0 : 1) - (byCode.has(b) ? 0 : 1) || a.localeCompare(b));
    const dedicatedFree: Array<{ code: string; credits: number }> = [];
    const spillOver: Array<{ code: string; credits: number; category: Category; group: string | null; reason: "GROUP_QUOTA" | "CATEGORY_QUOTA" }> = [];
    for (const code of sorted) {
      if (seen.has(code)) continue;
      seen.add(code);
      if (consumedConflicts.has(code)) {
        const fallbackCourse = byCode.get(code) ?? satisfiedTargetsFor(code).map((t) => byCode.get(t)).find(Boolean);
        const cr = fallbackCourse?.credits ?? other.get(code);
        if (cr !== undefined) {
          result[phase].registered += cr;
          recordExcess(phase, code, cr, fallbackCourse?.category ?? "FREE", null, "CATEGORY_QUOTA");
        }
        continue;
      }
      const course = resolveCourse(code);
      if (course) {
        const group = course.category === "GE" ? course.group : null;
        result[phase].registered += course.credits;
        const groupFull = group !== null && (groupCounts.get(group) ?? 0) >= (input.groups[group] ?? 1);
        const remaining = Math.max(0, (input.required[course.category] ?? 0) - byCategory[course.category].passed - byCategory[course.category].current);
        const applied = groupFull ? 0 : Math.min(course.credits, remaining);
        if (applied > 0 && group !== null && !groupFull) groupCounts.set(group, (groupCounts.get(group) ?? 0) + 1);
        byCategory[course.category][phase] += applied;
        result[phase].applied += applied;
        if (applied > 0) allocatedCodes[course.category][phase].push(code);
        const excess = course.credits - applied;
        if (excess > 0) {
          const reason: "GROUP_QUOTA" | "CATEGORY_QUOTA" = groupFull ? "GROUP_QUOTA" : "CATEGORY_QUOTA";
          const canSpill = applied === 0 && (course.category === "GE" || course.category === "MAJOR_ELEC") && !freeExcluded.has(code) && !freeExcluded.has(course.code);
          if (canSpill) spillOver.push({ code, credits: excess, category: course.category, group, reason });
          else recordExcess(phase, code, excess, course.category, group, reason);
        }
        claimedTargets.add(course.code);
        for (const c of conflictCodesFor(code)) consumedConflicts.add(c);
        for (const c of conflictCodesFor(course.code)) consumedConflicts.add(c);
      } else if (other.has(code)) {
        result[phase].registered += other.get(code)!;
        dedicatedFree.push({ code, credits: other.get(code)! });
        for (const c of conflictCodesFor(code)) consumedConflicts.add(c);
      }
    }
    for (const item of dedicatedFree) applyFree(phase, item.code, item.credits);
    if (phase === "passed" && input.otherCourses === undefined && input.otherCredits > 0) {
      result[phase].registered += input.otherCredits;
      applyFree(phase, null, input.otherCredits);
    }
    for (const item of spillOver) applyFree(phase, item.code, item.credits, item);
  }
  return result;
}

type Unit = {
  type: TrailItem["type"];
  category: Category;
  credits: number;
  rank: number;
  /** Courses that would satisfy it (one for a required course; several for a choice; none for a free elective). */
  candidates: string[];
  label?: string;
};

const HORIZON = 24; // terms to look ahead when working out the earliest finish

export function buildTrail(input: TrailInput): Trail {
  const done = new Set([...input.passed, ...input.current]);
  const byCode = new Map(input.courses.map(course => [course.code, course]));
  const freeExcluded = new Set(input.freeExclude ?? []);
  const creditAllocation = allocateTrailCredits(input);
  const lateStage = new Set(input.courses.filter(course => lateStageSignals(course).length > 0).map(course => course.code));
  const recorded: Record<TermKind, number> = { "1": 0, "2": 0, S: 0 };
  for (const t of input.historyTerms) recorded[parseTerm(t).kind]++;
  const offeredIn = (code: string, kind: TermKind) => (input.history[code] ?? []).filter((t) => parseTerm(t).kind === kind).length;
  const everOffered = (code: string) => (input.history[code] ?? []).length > 0;
  const rankOf = (y: number | null, s: number | null, code?: string) =>
    // No place in the faculty's plan (an elective): the first digit of a course number is its year.
    (y ?? Math.min(4, Math.max(1, +(code?.[3] ?? "4")))) * 10 + (s ?? 2);

  // ---------- what is still to do ----------
  const units: Unit[] = [];
  const credit = (category: Category) => creditAllocation.byCategory[category].passed + creditAllocation.byCategory[category].current;

  const pushCapped = (cat: "GE" | "CORE" | "MAJOR_REQ", catUnits: Unit[]) => {
    const cap = Math.max(0, (input.required[cat] ?? 0) - credit(cat));
    if (cap <= 0) return;
    catUnits.sort((a, b) => a.rank - b.rank || (a.candidates[0] ?? "~").localeCompare(b.candidates[0] ?? "~"));
    let planned = 0;
    for (const u of catUnits) {
      if (planned >= cap) break;
      const take = Math.min(u.credits, cap - planned);
      units.push(take === u.credits ? u : { ...u, credits: take });
      planned += take;
    }
  };

  const coreUnits: Unit[] = [];
  const majorReqUnits: Unit[] = [];
  for (const c of input.courses) {
    if ((c.category === "CORE" || c.category === "MAJOR_REQ") && !hasEquivalentInSet(c.code, done)) {
      const target = c.category === "CORE" ? coreUnits : majorReqUnits;
      target.push({ type: "course", category: c.category, credits: c.credits, rank: rankOf(c.planYear, c.planSem, c.code), candidates: [c.code] });
    }
  }
  pushCapped("CORE", coreUnits);
  pushCapped("MAJOR_REQ", majorReqUnits);

  // General education: so many from each group; a course outside every group is simply required.
  // Cap by remaining required GE credits so pre-2565 GE courses or GE exemptions prevent redundant RAM11xx suggestions.
  const ge = input.courses.filter((c) => c.category === "GE");
  const groups = new Map<string, TrailCourse[]>();
  const geUnits: Unit[] = [];
  for (const c of ge) {
    if (!c.group) { if (!hasEquivalentInSet(c.code, done)) geUnits.push({ type: "course", category: "GE", credits: c.credits, rank: rankOf(c.planYear, c.planSem, c.code), candidates: [c.code] }); continue; }
    (groups.get(c.group) ?? groups.set(c.group, []).get(c.group)!).push(c);
  }
  for (const [id, members] of groups) {
    const need = (input.groups[id] ?? 1) - members.filter((m) => hasEquivalentInSet(m.code, done)).length;
    const open = members.filter((m) => !hasEquivalentInSet(m.code, done));
    for (let i = 0; i < Math.max(0, need) && open.length > 0; i++) {
      const single = open.length === 1 && need === 1;
      geUnits.push({
        type: single ? "course" : "choice", category: "GE", credits: open[0].credits,
        rank: Math.min(...open.map((m) => rankOf(m.planYear, m.planSem, m.code))), candidates: open.map((m) => m.code),
      });
    }
  }
  pushCapped("GE", geUnits);
  // Major electives: enough places to make up the credits required; each offers the courses still open.
  const electives = input.courses.filter((c) => c.category === "MAJOR_ELEC");
  const electiveLeft = Math.max(0, input.required.MAJOR_ELEC - credit("MAJOR_ELEC"));
  const electiveSlots = input.slots.filter((s) => s.kind === "MAJOR_ELEC").sort((a, b) => a.planYear - b.planYear || a.planSem - b.planSem);
  const electivePlaces = Math.ceil(electiveLeft / 3);
  // The places already "used" by electives passed are the earliest ones in the plan.
  const firstOpen = Math.max(0, electiveSlots.length - electivePlaces);
  for (let i = 0; i < electivePlaces; i++) {
    const slot = electiveSlots[firstOpen + i];
    // A place that names a kind of elective ("… in Foreign Language") takes only that kind.
    const language = (c: TrailCourse) => /language|english/i.test(c.name_en ?? "");
    const wantsLanguage = slot ? /Foreign Language/i.test(slot.label) : null;
    const pool = electives.filter((c) => !hasEquivalentInSet(c.code, done) && (wantsLanguage === null || !electiveSlots.some((s) => /Foreign Language/i.test(s.label)) || language(c) === wantsLanguage));
    units.push({
      type: "choice", category: "MAJOR_ELEC", credits: Math.min(3, electiveLeft - i * 3), label: slot?.label,
      rank: slot ? rankOf(slot.planYear, slot.planSem) : 42, candidates: pool.map((c) => c.code),
    });
  }
  // Free electives: any course of the university. Courses taken outside the major's lists count.
  const freeLeft = Math.max(0, input.required.FREE - credit("FREE"));
  const freeSlots = input.slots.filter((s) => s.kind === "FREE").sort((a, b) => a.planYear - b.planYear || a.planSem - b.planSem);
  const freePlaces = Math.ceil(freeLeft / 3);
  for (let i = 0; i < freePlaces; i++) {
    const slot = freeSlots[Math.max(0, freeSlots.length - freePlaces) + i];
    units.push({ type: "free", category: "FREE", credits: Math.min(3, freeLeft - i * 3), label: slot?.label, rank: slot ? rankOf(slot.planYear, slot.planSem) : 42, candidates: [] });
  }
  units.sort((a, b) => a.rank - b.rank || (a.candidates[0] ?? "~").localeCompare(b.candidates[0] ?? "~"));

  const total = Object.values(input.required).reduce((a, b) => a + b, 0);
  const left = units.reduce((n, u) => n + u.credits, 0);
  const thisTerm = creditAllocation.current.registered;

  // ---------- placing it, term by term ----------
  const regularLimit = Math.min(CREDIT_LIMITS.regular, Math.max(3, input.maxPerTerm ?? CREDIT_LIMITS.regular));
  // How many kinds of term a requirement can go in (a free elective: any). Used to place the
  // hard-to-place first when that is what it takes to finish in time.
  const kindsInUse: TermKind[] = input.summers ? ["1", "2", "S"] : ["1", "2"];
  const freedom = (u: Unit) =>
    u.type === "free" ? 3 : kindsInUse.filter((k) => u.candidates.some((c) => offeredIn(c, k) > 0 || (!everOffered(c) && k !== "S"))).length;
  /**
   * Fill terms in order, never more than `cap` credits in a regular term. "order" takes
   * things strictly in the faculty's order. "tight" takes first, in each term, what can go in
   * the fewest kinds of term (so a summer is left for the courses that do run in summer).
   */
  const publishedMap = new Map<string, { term: string; offered: string[]; exams: Record<string, string>; offeredSet: Set<string> }>();
  if (input.publishedTerms) {
    for (const [t, p] of Object.entries(input.publishedTerms)) {
      if (t !== input.currentTerm) publishedMap.set(t, { ...p, offeredSet: new Set(p.offered) });
    }
  }
  if (input.published) publishedMap.set(input.published.term, { ...input.published, offeredSet: new Set(input.published.offered) });
  const publishedFor = (t: string) => publishedMap.get(t);
  const fill = (cap: number, strategy: "order" | "tight" = "order"): { terms: TrailTerm[]; unplaced: Unit[] } => {
    let remaining = strategy === "order" ? [...units] : [...units].sort((a, b) => freedom(a) - freedom(b) || a.rank - b.rank);
    const used = new Set<string>();
    const terms: TrailTerm[] = [];
    let plannedDegreeCredits = 0;
    let term = input.firstTerm ?? nextTerm(input.currentTerm, input.summers);
    if (!input.summers && parseTerm(term).kind === 'S') term = nextTerm(term, false);
    const activeManualTerms = Object.entries(input.termPlans ?? {})
      .filter(([t, codes]) => codes.length > 0 && t !== input.currentTerm && (input.summers || parseTerm(t).kind !== "S"));
    const maxManualIdx = activeManualTerms.reduce((m, [t]) => Math.max(m, termIndex(t)), -1);
    for (let n = 0; n < HORIZON && (remaining.length > 0 || termIndex(term) <= maxManualIdx); n++) {
      if (n > 0) term = nextTerm(term, input.summers);
      const kind = parseTerm(term).kind;
      // A term whose course list is out: what runs is known, and so is every exam period.
      const list = publishedFor(term) ?? null;
      const onList = list ? list.offeredSet : null;
      const examsTaken = new Set<string>(term === input.currentTerm ? input.current.flatMap(code => list?.exams[code] ? [list.exams[code]] : []) : []);
      const max = termCreditLimit(term, cap, input.termLimits);
      // Only work completed before this term establishes standing. Courses added
      // earlier in this same term must not unlock a capstone alongside them.
      const standing = finalYearStanding({ entryYear: input.entryYear, termYear: parseTerm(term).year,
        earnedCredits: creditAllocation.passed.applied + plannedDegreeCredits
          + (termIndex(term) > termIndex(input.currentTerm) ? creditAllocation.current.applied : 0), requiredCredits: total });
      const items: TrailItem[] = [];
      let degreeCreditsThisTerm = 0;
      const initialLoad = term === input.currentTerm ? thisTerm : 0;
      let load = initialLoad;
      if (max === 0) { terms.push({ term, kind, max, credits: 0, items }); continue; }
      const manualCodes = term !== input.currentTerm ? input.termPlans?.[term] : undefined;
      if (manualCodes && manualCodes.length > 0) {
        const otherMap = new Map((input.otherCourses ?? []).map((c) => [c.code, c.credits]));
        for (const code of manualCodes) {
          if (hasEquivalentInSet(code, done) || hasEquivalentInSet(code, used)) continue;
          const equivCourse = byCode.get(code) ?? satisfiedTargetsFor(code).map((t) => byCode.get(t)).find((c) => !!c);
          const credits = byCode.get(code)?.credits ?? equivCourse?.credits ?? otherMap.get(code) ?? 3;
          const targets = satisfiedTargetsFor(code);
          let matchedIdx = remaining.findIndex((u) => targets.some((t) => u.candidates.includes(t)));
          const canSpillToFree = !equivCourse || ((equivCourse.category === "GE" || equivCourse.category === "MAJOR_ELEC") && !freeExcluded.has(code) && !freeExcluded.has(equivCourse.code));
          if (matchedIdx < 0 && canSpillToFree) matchedIdx = remaining.findIndex((u) => u.type === "free");
          let category: Category = equivCourse?.category ?? "FREE";
          let itemType: TrailItem["type"] = equivCourse ? (equivCourse.category === "CORE" || equivCourse.category === "MAJOR_REQ" ? "course" : "choice") : "choice";
          let label: string | undefined;
          if (matchedIdx >= 0) {
            const [u] = remaining.splice(matchedIdx, 1);
            category = u.category;
            itemType = u.type === "free" ? "choice" : u.type;
            label = u.label;
            degreeCreditsThisTerm += u.credits;
          }
          used.add(code);
          items.push({
            type: itemType,
            code,
            credits,
            category,
            label,
            offered: everOffered(code) ? offeredIn(code, kind) : null,
            of: recorded[kind],
          });
          load += credits;
        }
        plannedDegreeCredits += degreeCreditsThisTerm;
        if (items.length > 0) terms.push({ term, kind, max, credits: load - initialLoad, items, manual: true });
        continue;
      }
      const reservedForLater = reservedAfterTerm(input.termPlans, term, input.summers);
      // Reserve elective/free slots that later pinned courses will satisfy so earlier terms fill with other courses.
      let reservedMajorElec = 0;
      let reservedFree = 0;
      const reservedGeGroups = new Map<string, number>();
      let spillableMajorElec = 0;
      const spillableGeGroups = new Map<string, number>();
      for (const code of reservedForLater) {
        if (hasEquivalentInSet(code, done) || hasEquivalentInSet(code, used)) continue;
        const c = byCode.get(code) ?? satisfiedTargetsFor(code).map((t) => byCode.get(t)).find((x) => !!x);
        if (!c) {
          if (!freeExcluded.has(code)) reservedFree++;
        } else if (c.category === "MAJOR_ELEC") {
          reservedMajorElec++;
          if (!freeExcluded.has(code) && !freeExcluded.has(c.code)) spillableMajorElec++;
        } else if (c.category === "GE" && c.group) {
          reservedGeGroups.set(c.group, (reservedGeGroups.get(c.group) ?? 0) + 1);
          if (!freeExcluded.has(code) && !freeExcluded.has(c.code)) spillableGeGroups.set(c.group, (spillableGeGroups.get(c.group) ?? 0) + 1);
        }
      }
      const skipReservedIndices = new Set<number>();
      if (reservedMajorElec > 0 || reservedFree > 0 || reservedGeGroups.size > 0) {
        for (let idx = remaining.length - 1; idx >= 0; idx--) {
          const u = remaining[idx];
          if (u.category === "MAJOR_ELEC" && reservedMajorElec > 0) {
            skipReservedIndices.add(idx);
            if (reservedMajorElec === spillableMajorElec) spillableMajorElec--;
            reservedMajorElec--;
          } else if (u.category === "GE" && u.candidates.length > 0) {
            const grp = byCode.get(u.candidates[0])?.group;
            const grpCount = grp ? (reservedGeGroups.get(grp) ?? 0) : 0;
            if (grp && grpCount > 0) {
              skipReservedIndices.add(idx);
              if (grpCount === (spillableGeGroups.get(grp) ?? 0)) spillableGeGroups.set(grp, grpCount - 1);
              reservedGeGroups.set(grp, grpCount - 1);
            }
          }
        }
        let totalReservedFree = reservedFree + spillableMajorElec;
        for (const n of spillableGeGroups.values()) totalReservedFree += n;
        for (let idx = remaining.length - 1; idx >= 0 && totalReservedFree > 0; idx--) {
          if (remaining[idx].type === "free" && !skipReservedIndices.has(idx)) {
            skipReservedIndices.add(idx);
            totalReservedFree--;
          }
        }
      }
      const later: Unit[] = [];
      for (let idx = 0; idx < remaining.length; idx++) {
        const u = remaining[idx];
        if (skipReservedIndices.has(idx)) { later.push(u); continue; }
        if (load + u.credits > max) { later.push(u); continue; }
        let item: TrailItem | null = null;
        if (u.type === "free") {
          item = { type: "free", code: null, credits: u.credits, category: "FREE", label: u.label, offered: null, of: recorded[kind] };
        } else {
          // A course goes in a kind of term it has run in before. With no record at all (a new
          // course), a regular term is assumed and the plan says so.
          const open = u.candidates.filter((c) => !hasEquivalentInSet(c, used) && !hasEquivalentInSet(c, reservedForLater));
          const fits = open
            .filter(c => (standing.eligible || !lateStage.has(c)) && load + (byCode.get(c)?.credits ?? u.credits) <= max)
            .filter((c) => (onList ? onList.has(c) && !(list!.exams[c] && examsTaken.has(list!.exams[c])) : offeredIn(c, kind) > 0 || (!everOffered(c) && kind !== "S")))
            .sort((a, b) => offeredIn(b, kind) - offeredIn(a, kind) || a.localeCompare(b));
          if (fits.length > 0) {
            const code = fits[0];
            used.add(code);
            if (list?.exams[code]) examsTaken.add(list.exams[code]);
            item = {
              type: u.type, code, credits: byCode.get(code)?.credits ?? u.credits, category: u.category, label: u.label,
              ...(u.type === "choice" ? { alternatives: open.filter((c) => c !== code && (standing.eligible || !lateStage.has(c)) && (!onList || onList.has(c))) } : {}),
              offered: everOffered(code) ? offeredIn(code, kind) : null, of: recorded[kind],
              ...(onList ? { confirmed: true } : {}),
            };
          }
        }
        if (item) { items.push(item); load += item.credits; degreeCreditsThisTerm += u.credits; } else later.push(u);
      }
      plannedDegreeCredits += degreeCreditsThisTerm;
      remaining = later;
      if (items.length > 0) terms.push({ term, kind, max, credits: load - initialLoad, items });
    }
    return { terms, unplaced: remaining };
  };

  // The fastest it can be done, then the gentlest pace that still meets the target.
  const finishOf = (r: { terms: TrailTerm[] }) => r.terms.filter(t => t.items.length > 0).at(-1)?.term ?? null;
  /** The faculty's order where it gets there as soon; otherwise the tighter packing. */
  const best = (cap: number) => {
    const a = fill(cap, "order"), b = fill(cap, "tight");
    const score = (r: { terms: TrailTerm[]; unplaced: Unit[] }) => r.unplaced.length * 1000 + (finishOf(r) ? termIndex(finishOf(r)!) : 0);
    return score(b) < score(a) ? b : a;
  };
  const fastest = best(regularLimit);
  const earliestTerm = left === 0 ? input.currentTerm : fastest.unplaced.length === 0 ? finishOf(fastest) : null;
  const meets = (r: { terms: TrailTerm[]; unplaced: Unit[] }) =>
    r.unplaced.length === 0 && (r.terms.length === 0 || termIndex(finishOf(r)!) <= termIndex(input.targetTerm));
  let chosen = fastest, pace = regularLimit;
  if (input.paceToTarget !== false && meets(fastest)) {
    for (let cap = 9; cap <= regularLimit; cap += 3) {
      const r = best(cap);
      if (meets(r)) { chosen = r; pace = cap; break; }
    }
  }
  const finishTerm = left === 0 ? input.currentTerm : chosen.unplaced.length === 0 ? finishOf(chosen) : null;
  return {
    achievable: meets(chosen),
    finishTerm,
    earliestTerm,
    target: input.targetTerm,
    credits: { total, done: creditAllocation.passed.applied, thisTerm: creditAllocation.current.applied, left },
    creditAllocation,
    planningPolicy: finalYearPlanningPolicy(input.entryYear, total),
    pace,
    terms: chosen.terms,
    unplaced: chosen.unplaced.map((u) => ({ code: u.candidates.length === 1 ? u.candidates[0] : null, category: u.category, reason: "NEVER_IN_THESE_TERMS" as const })),
    recorded,
  };
}
