/**
 * Routes of the trail planner. The planning itself is in trail.ts; this file
 * reads what it needs from the database and stores the student's goal and the
 * courses they say they have passed.
 */
import { Router } from "express";
import { z } from "zod";
import type { DB } from "./db.js";
import { getSetting, hasCatalog, termCourses, termCourseSections } from "./api.js";
import { buildTrail, nextTerm, parseTerm, termCreditLimit, termIndex, CREDIT_LIMITS, GRADUATING_REGULAR_MAX, GRADUATING_SUMMER_MAX, type Category, type TrailInput } from "./trail.js";
import { courseResults, passedCourses, setPassedList, setResult } from "./results.js";
import { courseExams, etestingBefore, termExamWindows, type CourseExam } from "./termExams.js";
import { curriculumPayload } from "./curriculum/payload.js";
import { buildCurriculumTrailCached, campusOf, creditExemptionsByCategory, curriculumInput, curriculumState, curriculumSuggested, programmeDefinition, courseOverridesForUser } from "./curriculum/service.js";
import { courseReadinessFlags, getCourseReadinessIndex } from "./courseReadiness.js";
import { buildCurriculumTrail, checkEligibility, type RuleContext } from "./curriculum/engine.js";
import { allowedCodes } from "./curriculum/requirements.js";
import { createCourseHistoryRouter } from "./courseHistory.js";
import { readTermLimits, TERM_ID, TERM_LIMIT_HORIZON, validTermLimitsMap } from "./termLimits.js";
import { COURSE_CODE, MAX_COURSES_PER_TERM_PLAN, readTermPlans } from "./termPlans.js";
import { applyPre2565CreditRequirements, classifyPre2565LegacyCourse, LEGACY_BBA_GE_CODES, LEGACY_BBA_PRE2565_SUBSTITUTIONS, PRE_2565_RU_GE_CODES, shouldDrop2565Course } from "./legacyPre2565.js";
import { codesSatisfying, conflictCodesFor, hasEquivalentInSet, satisfiedTargetsFor } from "./courseEquivalencies.js";

export { passedCourses };

const currentTerm = (db: DB) => getSetting(db, "current_term_id", "2/69");

type Profile = { program_id: string | null; entry_year: string | null; entry_term: string | null; target_years: number | null; trail_target: string | null; trail_summers: number; trail_max: number | null; trail_term_limits: string; trail_term_plans?: string };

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

type Goal = { target: string; summers: boolean; maxPerTerm: number; termLimits: Record<string, number>; termPlans?: Record<string, string[]>; isDefault: boolean };
/** The first regular term at or after a term (a summer is followed by the next year's first term). */
const regularFrom = (t: string) => (parseTerm(t).kind === "S" ? nextTerm(t, false) : t);
const regularAfter = (t: string, n: number) => { let x = t; for (let i = 0; i < n; i++) x = nextTerm(x, false); return x; };

/**
 * What she saved, as the screen can send it back. `target` is null when she has not set one (or
 * it is no longer in the future); `entryGuess` is four years from her entry year, if known.
 */
function storedGoal(db: DB, userId: string): { target: string | null; entryGuess: string | null; summers: boolean; maxPerTerm: number; termLimits: Record<string, number>; termPlansRaw: string | undefined; paceToTarget: boolean } {
  const p = db.prepare("SELECT program_id, entry_year, entry_term, target_years, trail_target, trail_summers, trail_max, trail_term_limits, trail_term_plans FROM user_profiles WHERE user_id = ?").get(userId) as Profile | undefined;
  const now = currentTerm(db);
  // A target that is no longer in the future (the term has moved on) counts as not set.
  const target = p?.trail_target && termIndex(p.trail_target) > termIndex(now) ? p.trail_target : null;
  // Four years from entry: in term 1 of 67 it ends with term 2 of 70; in term 2 of 69, with term 1 of 73.
  const entry = entryYearOf(p?.entry_year);
  const years = Math.ceil(p?.target_years ?? 4);
  const guess = entry === null ? null : p?.entry_term === "2" ? `1/${+entry + years}` : `2/${+entry + years - 1}`;
  // A ceiling saved under the old rules (3 to 24) is read as one the menu offers today: a
  // multiple of 3 from 9, or the limit (22).
  const stored = p?.trail_max ?? CREDIT_LIMITS.regular;
  const max = stored >= CREDIT_LIMITS.regular ? CREDIT_LIMITS.regular : Math.max(CREDIT_LIMITS.regularMin, Math.floor(stored / 3) * 3);
  const termLimits = readTermLimits(p?.trail_term_limits, now);
  return { target, entryGuess: guess && termIndex(guess) > termIndex(now) ? guess : null, summers: !!p?.trail_summers, maxPerTerm: max, termLimits, termPlansRaw: p?.trail_term_plans, paceToTarget: p?.trail_max == null };
}

/**
 * The goal to plan for. What she set; otherwise a STARTING goal that the plan can meet, so the
 * first thing a new student sees is a plan, not "not on track" for a date nobody chose
 * (owner 2026-11-15, north star: calm defaults):
 *   four years from her entry year, when that can still be met;
 *   else the faculty's own pace (its plan spreads the degree over its regular terms, e.g. 132
 *   credits over 8: 17 a term, or her ceiling if lower), from the first term the plan fills;
 *   never sooner than the earliest finish at her ceiling.
 */
export function trailGoal(db: DB, userId: string): Goal {
  const curriculum = curriculumPayload(db, userId);
  if (curriculum?.available) return curriculum.goal;
  const g = storedGoal(db, userId);
  if (g.target) return { target: g.target, summers: g.summers, maxPerTerm: g.maxPerTerm, termLimits: g.termLimits, isDefault: false };
  const input = loadTrailInput(db, userId);
  return { target: input?.targetTerm ?? g.entryGuess ?? regularAfter(currentTerm(db), 2), summers: g.summers, maxPerTerm: g.maxPerTerm, termLimits: g.termLimits, isDefault: true };
}

/**
 * The starting goal for a plan she has not set a target for (see trailGoal): the latest of four
 * years from her entry, the faculty's own pace for what is left, and her earliest finish — so it
 * is never a crammed plan, and always one the plan can meet.
 */
function startingTarget(input: TrailInput, entryGuess: string | null): string {
  const now = input.currentTerm;
  // Plan towards a far target to learn what is left and the earliest finish.
  const open = buildTrail({ ...input, targetTerm: regularAfter(now, 30) });
  const planTerms = 2 * Math.max(0, ...input.courses.map((c) => c.planYear ?? 0)) || 8;
  const perTerm = Math.min(Math.ceil(open.credits.total / planTerms), input.maxPerTerm ?? CREDIT_LIMITS.regular);
  const terms = Math.max(1, Math.ceil(open.credits.left / perTerm));
  const candidates = [regularAfter(regularFrom(input.firstTerm ?? nextTerm(now, false)), terms - 1)];
  if (entryGuess) candidates.push(entryGuess);
  if (open.earliestTerm) candidates.push(regularFrom(open.earliestTerm));
  const target = candidates.sort((a, b) => termIndex(b) - termIndex(a))[0];
  // The goal is always a term still ahead (the screen offers targets from next term on).
  return termIndex(target) > termIndex(now) ? target : nextTerm(now, false);
}

/**
 * Everything the engine needs about one student, read from the database. Null if they have
 * no major with a curriculum. `ignoreChosen` plans as if this term's courses were not chosen
 * yet: that is how the course picker gets its suggestions.
 */
export function loadTrailInput(db: DB, userId: string, { ignoreChosen = false } = {}): TrailInput | null {
  const profile = db.prepare("SELECT program_id, entry_year FROM user_profiles WHERE user_id = ?").get(userId) as { program_id: string | null; entry_year: string | null } | undefined;
  const programId = profile?.program_id;
  if (!programId || !hasCatalog(db, userId)) return null;
  if (programmeDefinition(db, programId)) return null;
  const required = Object.fromEntries(
    (db.prepare("SELECT category, required_credits FROM program_credit_requirements WHERE program_id = ?").all(programId) as { category: Category; required_credits: number }[]).map((r) => [r.category, r.required_credits]),
  ) as Record<Category, number>;
  if (!("CORE" in required)) return null;
  const entryYear = entryYearOf(profile?.entry_year) === null ? null : Number(entryYearOf(profile?.entry_year));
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
  const slots = db.prepare("SELECT kind, plan_year AS planYear, plan_sem AS planSem, label FROM program_plan_slots WHERE program_id = ?").all(programId) as TrailInput["slots"];
  const groups = Object.fromEntries((db.prepare("SELECT id, choose FROM course_groups").all() as { id: string; choose: number }[]).map((g) => [g.id, g.choose]));
  const history: Record<string, string[]> = {};
  for (const r of db.prepare(
    "SELECT h.course_code, h.term_id FROM course_offering_history h WHERE h.course_code IN (SELECT course_code FROM program_courses WHERE program_id = ?)",
  ).all(programId) as { course_code: string; term_id: string }[]) (history[r.course_code] ??= []).push(r.term_id);
  const historyTerms = (db.prepare("SELECT DISTINCT term_id FROM course_offering_history").all() as { term_id: string }[]).map((r) => r.term_id);

  const now = currentTerm(db);
  const passed = passedCourses(db, userId);
  const current = ignoreChosen ? [] : termCourses(db, userId, now).filter((c) => !passed.includes(c));
  const touched = new Set([...passed, ...current]);
  // For pre-2565 BBA cohorts with verified 2560–2564 substitutions (e.g. bus-ib: 2564 GE list,
  // ACC1101/ACC1102/BUS2101, and INB3102/INB3108/INB3110/INB3114), substitute out superseded
  // 2565+ codes unless already taken.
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
        }
        const addedCodes = toAdd.map((x) => x.code);
        for (const r of db.prepare(
          `SELECT course_code, term_id FROM course_offering_history WHERE course_code IN (${addedCodes.map(() => "?").join(",")})`,
        ).all(...addedCodes) as { course_code: string; term_id: string }[]) {
          (history[r.course_code] ??= []).push(r.term_id);
        }
      }
    }
  }
  const inMajor = new Set(courses.map((c) => c.code));
  const satisfiesMajor = (code: string) => satisfiedTargetsFor(code).some((t) => inMajor.has(t) && (t === code || !touched.has(t)));
  // For pre-2565 BBA cohorts (entry year <= 64), recognize official pre-2565 RU GE codes
  // and legacy major-prefix courses already passed or registered instead of overflowing into FREE.
  // Preserve passed-before-current order and keep overflow beyond GE quota in FREE when GE pool isn't fixed.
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
  const goal = storedGoal(db, userId);
  const termPlans = readTermPlans(goal.termPlansRaw, now, [...passed, ...current]);
  const pinnedOutside = [...new Set(Object.values(termPlans).flat())].filter((c) => !inMajor.has(c));
  // Passed or current courses outside the major's lists count towards free electives;
  // pinned future outside courses also need their credits and offering history in `buildTrail`.
  const outside = [...new Set([...passed, ...current])].filter((c) => !inMajor.has(c));
  const outsideSet = new Set(outside);
  const allOutside = [...new Set([...outside, ...pinnedOutside])];
  const otherCourses = allOutside.length === 0 ? [] : db.prepare(
    `SELECT code, credits FROM courses WHERE code IN (${allOutside.map(() => "?").join(",")})`,
  ).all(...allOutside) as NonNullable<TrailInput["otherCourses"]>;
  const otherCredits = otherCourses.reduce((sum, course) => sum + (outsideSet.has(course.code) ? course.credits : 0), 0);
  const missingHistCodes = allOutside.filter((c) => !(c in history));
  if (missingHistCodes.length > 0) {
    for (const r of db.prepare(
      `SELECT course_code, term_id FROM course_offering_history WHERE course_code IN (${missingHistCodes.map(() => "?").join(",")})`,
    ).all(...missingHistCodes) as { course_code: string; term_id: string }[]) {
      (history[r.course_code] ??= []).push(r.term_id);
    }
  }
  // Nothing chosen for this term yet: the plan starts with this term, and uses its published
  // course list (what really runs, and when each exam is) if there is one.
  const fromNow = current.length === 0;
  const listed = fromNow
    ? (db.prepare("SELECT course_code, exam_date, exam_slot FROM term_offerings WHERE term_id = ?").all(now) as { course_code: string; exam_date: string | null; exam_slot: string | null }[])
    : [];
  const published = listed.length > 0
    ? { term: now, offered: listed.map((r) => r.course_code).filter((c) => inMajor.has(c)), exams: Object.fromEntries(listed.filter((r) => r.exam_date && inMajor.has(r.course_code)).map((r) => [r.course_code, `${r.exam_date} ${r.exam_slot}`])) }
    : undefined;
  const input: TrailInput = {
    firstTerm: fromNow ? now : nextTerm(now, goal.summers), published,
    required, courses, slots, groups, history, historyTerms,
    passed, current, otherCredits, otherCourses,
    currentTerm: now, entryYear,
    targetTerm: goal.target ?? goal.entryGuess ?? regularAfter(now, 2), summers: goal.summers, maxPerTerm: goal.maxPerTerm, termLimits: goal.termLimits,
    ...(Object.keys(termPlans).length ? { termPlans } : {}),
    ...(Object.keys(appliedExemptions).length ? { appliedExemptions } : {}),
    paceToTarget: goal.paceToTarget,
  };
  if (!goal.target) input.targetTerm = startingTarget(input, goal.entryGuess);
  return input;
}

/**
 * The same plan with summer terms the other way round, so the screen can say what switching
 * them changes ("without summers the earliest is …").
 */
export function otherSummers(input: TrailInput): { summers: boolean; achievable: boolean; earliestTerm: string | null } {
  const summers = !input.summers;
  // A plan that starts next term starts in the summer straight after this term when summers are on.
  const firstTerm = input.firstTerm === input.currentTerm ? input.firstTerm : nextTerm(input.currentTerm, summers);
  const t = buildTrail({ ...input, summers, firstTerm });
  return { summers, achievable: t.achievable, earliestTerm: t.earliestTerm };
}

export type LastRun = {
  /** The past summer it ran in, e.g. "S/68". */
  term: string;
  /** Its classes then: days (1 = Monday … 7 = Sunday), times and room; `text` when no day was printed ("ไม่มีบรรยาย"). */
  classes: Array<{ days: number[]; start: string | null; end: string | null; room: string; kind: string; text: string }>;
  exam_date: string | null;
  exam_slot: string | null;
  exam_note: string | null;
};

/**
 * How each course ran in the latest past summer on record (the registrar's ม.ร.30, migration
 * 039). A future summer's own list is published only shortly before it, so this is the best
 * guide to its days and times. Courses that ran in no recorded summer are left out.
 */
export function lastSummer(db: DB, codes: string[], now: string): Record<string, LastRun> {
  if (codes.length === 0) return {};
  const rows = db.prepare(
    `SELECT term_id, course_code, sessions, exam_date, exam_slot, exam_note FROM term_offerings
     WHERE term_id LIKE 'S/%' AND course_code IN (${codes.map(() => "?").join(",")})`,
  ).all(...codes) as { term_id: string; course_code: string; sessions: string; exam_date: string | null; exam_slot: string | null; exam_note: string | null }[];
  const out: Record<string, LastRun> = {};
  for (const r of rows) {
    if (termIndex(r.term_id) > termIndex(now)) continue; // only summers that have happened
    if (out[r.course_code] && termIndex(out[r.course_code].term) >= termIndex(r.term_id)) continue;
    // One line per class as printed: "MWF 0830-1020" became three sessions, one a day.
    const byLine = new Map<string, LastRun["classes"][number]>();
    for (const x of JSON.parse(r.sessions) as { kind: string; text: string; weekday: number | null; start: string | null; end: string | null; room: string }[]) {
      const key = `${x.kind}|${x.text}|${x.room}`;
      const line = byLine.get(key) ?? byLine.set(key, { days: [], start: x.start, end: x.end, room: x.room, kind: x.kind, text: x.text }).get(key)!;
      if (x.weekday) line.days.push(x.weekday);
    }
    out[r.course_code] = { term: r.term_id, classes: [...byLine.values()], exam_date: r.exam_date, exam_slot: r.exam_slot, exam_note: r.exam_note };
  }
  return out;
}

/**
 * What the trail says to take THIS term, for the course picker: the plan as it would be with
 * nothing chosen yet. Empty when there is no plan, or the plan does not start this term.
 */
export function suggestedCourses(db: DB, userId: string): { term: string; codes: string[]; credits: number } {
  if (curriculumState(db, userId)) return curriculumSuggested(db, userId);
  const input = loadTrailInput(db, userId, { ignoreChosen: true });
  if (!input) return { term: currentTerm(db), codes: [], credits: 0 };
  const first = buildTrail(input).terms[0];
  const here = first && first.term === input.currentTerm ? first.items.filter((i) => i.code) : [];
  return { term: input.currentTerm, codes: here.map((i) => i.code!), credits: here.reduce((n, i) => n + i.credits, 0) };
}

/**
 * This term on the trail screen: the courses she has registered for, and the ones the trail
 * would have her take this term that she has not. Ticking or unticking one there saves this
 * term's courses (PUT /api/term-courses), and the terms after it are planned again around them.
 * In order of code, whichever they are, so a row does not jump away when it is ticked or unticked.
 */
export type ThisTermCourse = { code: string; name_th: string; name_en: string | null; credits: number; category: string | null; classes: string | null; registered: boolean; suggested: boolean } & CourseExam;
export function thisTermCourses(db: DB, userId: string): { term: string; courses: ThisTermCourse[] } {
  const term = currentTerm(db);
  const registered = termCourses(db, userId, term);
  const suggested = suggestedCourses(db, userId).codes;
  const codes = [...new Set([...registered, ...suggested])];
  if (codes.length === 0) return { term, courses: [] };
  const profile = db.prepare("SELECT program_id, entry_year FROM user_profiles WHERE user_id = ?").get(userId) as { program_id: string | null; entry_year: string | null } | undefined;
  const programId = profile?.program_id ?? null;
  const parsedEntry = entryYearOf(profile?.entry_year);
  const entryYear = parsedEntry === null ? null : Number(parsedEntry);
  const majorPrefixes = programId && entryYear !== null && entryYear <= 64
    ? new Set(
        (db.prepare("SELECT course_code FROM program_courses WHERE program_id = ? AND category IN ('MAJOR_REQ', 'MAJOR_ELEC')").all(programId) as { course_code: string }[])
          .map((r) => r.course_code.slice(0, 3)),
      )
    : new Set<string>();
  const classMap = new Map<string, string[]>();
  for (const cs of db.prepare(
    `SELECT course_code, weekday, start_time, end_time, kind FROM class_sessions WHERE term_id = ? AND course_code IN (${codes.map(() => "?").join(",")}) ORDER BY id`,
  ).all(term, ...codes) as { course_code: string; weekday: number; start_time: string; end_time: string; kind: string | null }[]) {
    let list = classMap.get(cs.course_code);
    if (!list) { list = []; classMap.set(cs.course_code, list); }
    list.push(`${cs.weekday} ${cs.start_time}-${cs.end_time}|${cs.kind ?? ""}`);
  }
  const rows = db.prepare(
    `SELECT c.code, c.name_th, c.name_en, c.credits, pc.category AS programCategory, c.category AS courseCategory
     FROM courses c
     LEFT JOIN program_courses pc ON pc.course_code = c.code
          AND pc.program_id = ?
     WHERE c.code IN (${codes.map(() => "?").join(",")})`,
  ).all(programId, ...codes) as (Omit<ThisTermCourse, "registered" | "suggested" | "category" | "classes" | keyof CourseExam> & { programCategory: string | null; courseCategory: string | null })[];
  const programCategories = programId
    ? new Map(
        (db.prepare("SELECT course_code, category FROM program_courses WHERE program_id = ?").all(programId) as { course_code: string; category: string }[])
          .map((r) => [r.course_code, r.category]),
      )
    : new Map<string, string>();
  const mine = new Set(registered), plan = new Set(suggested);
  const chosenSections = termCourseSections(db, userId, term);
  const exams = courseExams(db, term, rows.map((r) => r.code));
  const overrides=courseOverridesForUser(db,userId);
  return {
    term,
    courses: rows
      .map(({ programCategory, courseCategory, ...r }) => {
        const equivCategory = !programCategory
          ? satisfiedTargetsFor(r.code).map((t) => programCategories.get(t)).find((cat) => cat && cat !== "FREE") ?? null
          : null;
        const legacy = !programCategory && !equivCategory && programId && entryYear !== null && entryYear <= 64
          ? classifyPre2565LegacyCourse(programId, r.code, majorPrefixes)
          : null;
        return { ...r, classes: classMap.get(r.code)?.join(";") ?? null, category: programCategory ?? equivCategory ?? legacy ?? courseCategory, ...overrides.get(r.code), ...exams[r.code], ...(chosenSections[r.code] ? { section: chosenSections[r.code] } : {}), registered: mine.has(r.code), suggested: plan.has(r.code) };
      })
      .sort((a, b) => a.code.localeCompare(b.code)),
  };
}

// ---- a new term: which of last term's courses were passed? ----
export type TermCheck = { term: string; due: boolean; courses: { term_id: string; code: string; name_th: string; name_en: string | null }[] };
/** Courses the student chose in an EARLIER term that have no result yet: not passed, and not marked "not passed" for that term. */
function unsettled(db: DB, userId: string, now: string): TermCheck["courses"] {
  const results = courseResults(db, userId);
  const passed = new Set(results.filter((r) => r.status === "PASSED").map((r) => r.course_code));
  const settled = new Set(results.filter((r) => r.term_id).map((r) => `${r.course_code} ${r.term_id}`));
  return (db.prepare(
    `SELECT DISTINCT pi.term_id, c.code, c.name_th, c.name_en
     FROM plan_items pi JOIN courses c ON c.code = pi.course_code
     WHERE pi.user_id = ? AND pi.course_code IS NOT NULL ORDER BY c.code`,
  ).all(userId) as TermCheck["courses"])
    .filter((r) => termIndex(r.term_id) < termIndex(now) && !passed.has(r.code) && !settled.has(`${r.code} ${r.term_id}`));
}
/** Asked once per term (`user_profiles.term_reviewed`), so the new term's plan starts from what is really done. */
export function termCheck(db: DB, userId: string): TermCheck {
  const now = currentTerm(db);
  const reviewed = (db.prepare("SELECT term_reviewed FROM user_profiles WHERE user_id = ?").get(userId) as { term_reviewed: string | null } | undefined)?.term_reviewed;
  const courses = reviewed === now ? [] : unsettled(db, userId, now);
  return { term: now, due: courses.length > 0, courses };
}
/**
 * Her answer: the ticked courses were passed, the others were not. Each is recorded against the
 * term it was taken in (results.ts), so the grades page shows the same thing and she is not asked
 * about them again. Only courses that were asked about are touched.
 */
export function answerTermCheck(db: DB, userId: string, codes: string[]): void {
  const now = currentTerm(db);
  const passed = new Set(codes);
  db.transaction(() => {
    for (const c of unsettled(db, userId, now)) setResult(db, userId, c.code, passed.has(c.code) ? "PASSED" : "FAILED", undefined, c.term_id);
    db.prepare("UPDATE user_profiles SET term_reviewed = ? WHERE user_id = ?").run(now, userId);
  })();
}

/**
 * What the new-term answer changed, for the sheet that follows it (owner 2026-11-15, north star:
 * a failed course gets a plan, not a red verdict): where each course not passed now sits in the
 * plan, the finish with and without them, and the earliest finish if the goal is out of reach.
 */
export function failEffect(db: DB, userId: string, failed: string[]) {
  const curriculum = curriculumInput(db, userId);
  if (curriculum && failed.length) {
    const payload = curriculumPayload(db, userId);
    if (!payload?.available) return null;
    const input = { ...curriculum, targetTerm: payload.goal.target, maxPerTerm: payload.goal.maxPerTerm };
    const now = payload.trail;
    const was = buildCurriculumTrail({ ...input, passed: [...new Set([...input.passed, ...failed])] });
    const movedTo = Object.fromEntries(failed.map(c => [c, now.terms.find(t => t.items.some(i => i.code === c || i.alternatives?.includes(c)))?.term ?? null]));
    return { failed, movedTo, wasFinish: was.achievable ? was.finishTerm : null, nowFinish: now.finishTerm, achievable: now.achievable,
      earliestTerm: now.earliestTerm, aim: now.earliestTerm ? regularFrom(now.earliestTerm) : null,
      goal: { target: input.targetTerm, summers: input.summers, maxPerTerm: input.maxPerTerm } };
  }
  const input = loadTrailInput(db, userId);
  if (!input || failed.length === 0) return null;
  const inMajor = new Set(input.courses.map((c) => c.code));
  const now = buildTrail(input);
  // The same plan had she passed them: the finish she would have had.
  const was = buildTrail({ ...input, passed: [...new Set([...input.passed, ...failed.filter((c) => inMajor.has(c))])] });
  const movedTo = Object.fromEntries(failed.map((c) => [c, now.terms.find((t) => t.items.some((i) => i.code === c || i.alternatives?.includes(c)))?.term ?? null]));
  return {
    failed, movedTo, wasFinish: was.achievable ? was.finishTerm : null, nowFinish: now.finishTerm, achievable: now.achievable,
    earliestTerm: now.earliestTerm, aim: now.earliestTerm ? regularFrom(now.earliestTerm) : null,
    goal: { target: input.targetTerm, summers: input.summers, maxPerTerm: input.maxPerTerm ?? CREDIT_LIMITS.regular },
  };
}

const TERM = /^[12S]\/\d{2}$/;
const goalSchema = z.object({
  /** Null keeps the starting goal (worked out again from the new ceiling and summers). */
  target: z.string().regex(TERM).nullable(),
  summers: z.boolean(),
  // A multiple of 3 (most courses are 3 credits), or the university's limit itself.
  maxPerTerm: z.number().int().min(CREDIT_LIMITS.regularMin).max(CREDIT_LIMITS.regular).refine((n) => n % 3 === 0 || n === CREDIT_LIMITS.regular, "a multiple of 3, or the limit"),
});
const passedSchema = z.object({ codes: z.array(z.string().regex(/^[A-Z]{3}\d{4}$/)).max(200) });
const termLimitsSchema = z.object({
  termLimits: z.record(z.string().regex(TERM_ID), z.number().int())
    .refine(validTermLimitsMap),
}).strict();
const termPlanSchema = z.object({
  term: z.string().regex(TERM_ID),
  codes: z.array(z.string().regex(COURSE_CODE)).max(MAX_COURSES_PER_TERM_PLAN).nullable(),
}).strict();

const LEGACY_CATEGORY_NAMES: Record<Category, { th: string; en: string }> = {
  GE: { th: "วิชาศึกษาทั่วไป", en: "General education" },
  CORE: { th: "วิชาแกน", en: "Core courses" },
  MAJOR_REQ: { th: "วิชาเอกบังคับ", en: "Required major courses" },
  MAJOR_ELEC: { th: "วิชาเอกเลือก", en: "Major electives" },
  FREE: { th: "วิชาเลือกเสรี", en: "Free electives" },
};

function buildLegacyCurriculumOutline(db: DB, input: TrailInput, trail: ReturnType<typeof buildTrail>) {
  const passedSet = new Set(input.passed);
  const courseMeta: Record<string, { name_th: string; name_en: string | null; credits: number }> = {};
  for (const c of input.courses) {
    if (!courseMeta[c.code]) courseMeta[c.code] = { name_th: c.name_th ?? c.code, name_en: c.name_en ?? null, credits: c.credits };
  }
  const outsidePassed = (input.otherCourses ?? []).map((o) => o.code).filter((c) => passedSet.has(c));
  const extraMetaCodes = [...new Set([...outsidePassed, ...input.passed])].filter((c) => !courseMeta[c]);
  if (extraMetaCodes.length > 0) {
    const rows = db.prepare(`SELECT code, name_th, name_en, credits FROM courses WHERE code IN (${extraMetaCodes.map(() => "?").join(",")})`).all(...extraMetaCodes) as { code: string; name_th: string; name_en: string | null; credits: number }[];
    for (const r of rows) courseMeta[r.code] = { name_th: r.name_th, name_en: r.name_en, credits: r.credits };
  }
  const consumedEquivs = new Set<string>();
  const markConsumed = (code: string) => {
    for (const c of conflictCodesFor(code)) consumedEquivs.add(c);
  };
  const groups = (["GE", "CORE", "MAJOR_REQ", "MAJOR_ELEC", "FREE"] as Category[])
    .filter((cat) => (input.required[cat] ?? 0) > 0 || (input.appliedExemptions?.[cat] ?? 0) > 0 || input.courses.some((c) => c.category === cat && hasEquivalentInSet(c.code, passedSet)))
    .map((cat) => {
      const catCourses = input.courses.filter((c) => c.category === cat).sort((a, b) => a.code.localeCompare(b.code));
      const exempt = input.appliedExemptions?.[cat] ?? 0;
      const required = (input.required[cat] ?? 0) + exempt;
      const earned = trail.creditAllocation.byCategory[cat].passed + exempt;
      if (cat === "FREE") {
        const codes = [...new Set([...catCourses.filter((c) => passedSet.has(c.code) && !consumedEquivs.has(c.code)).map((c) => c.code), ...outsidePassed.filter((c) => !consumedEquivs.has(c))])].sort();
        return {
          id: `legacy-${cat}`,
          name_th: LEGACY_CATEGORY_NAMES[cat].th,
          name_en: LEGACY_CATEGORY_NAMES[cat].en,
          category: cat,
          kind: "pool" as const,
          required,
          earned,
          ...(exempt > 0 ? { exemptCredits: exempt } : {}),
          complete: earned >= required,
          codes,
          missingCodes: [] as string[],
          allowed: [] as string[],
        };
      }
      const allowed = catCourses.map((c) => c.code);
      const poolCredits = catCourses.reduce((sum, c) => sum + c.credits, 0);
      const kind: "required" | "pool" = (cat === "CORE" || cat === "MAJOR_REQ") && poolCredits <= required ? "required" : "pool";
      const codes: string[] = [];
      const missingCodes: string[] = [];
      const satisfiedBy: Record<string, string> = {};
      for (const reqCode of allowed) {
        if (passedSet.has(reqCode) && !consumedEquivs.has(reqCode)) {
          codes.push(reqCode);
          markConsumed(reqCode);
        } else {
          const eq = codesSatisfying(reqCode).find((c) => c !== reqCode && passedSet.has(c) && !consumedEquivs.has(c));
          if (eq) {
            codes.push(eq);
            satisfiedBy[reqCode] = eq;
            markConsumed(eq);
            markConsumed(reqCode);
          } else if (kind === "required") {
            missingCodes.push(reqCode);
          }
        }
      }
      return {
        id: `legacy-${cat}`,
        name_th: LEGACY_CATEGORY_NAMES[cat].th,
        name_en: LEGACY_CATEGORY_NAMES[cat].en,
        category: cat,
        kind,
        required,
        earned,
        ...(exempt > 0 ? { exemptCredits: exempt } : {}),
        complete: earned >= required && (kind !== "required" || missingCodes.length === 0),
        codes,
        missingCodes,
        ...(Object.keys(satisfiedBy).length ? { satisfiedBy } : {}),
        allowed,
      };
    });
  return { groups, courseMeta };
}

/**
 * Everything the trail screen shows: the goal, the plan, this term's courses and what switching
 * summers would change. Sent by GET /trail and, after a change, by PUT /trail/goal itself, so the
 * screen never depends on a second request to see what it just saved.
 */
export function trailPayload(db: DB, userId: string) {
  const curriculum = curriculumPayload(db, userId);
  if (curriculum) return curriculum;
  const input = loadTrailInput(db, userId);
  if (!input) return { available: false as const };
  const stored = storedGoal(db, userId);
  const goal: Goal = { target: input.targetTerm, summers: input.summers, maxPerTerm: stored.maxPerTerm, termLimits: stored.termLimits, termPlans: input.termPlans ?? {}, isDefault: !stored.target };
  const trail = buildTrail(input);
  const thisTerm = thisTermCourses(db, userId);
  // Terms she may aim for: every regular term from the next one, eight years on.
  const targets: string[] = [];
  for (let t = nextTerm(input.currentTerm, false), i = 0; i < 16; i++, t = nextTerm(t, false)) targets.push(t);
  if (!targets.includes(goal.target) && parseTerm(goal.target).kind !== "S") targets.push(goal.target);
  // Names for every course the plan mentions.
  const codes = [...new Set([
    ...trail.terms.flatMap(t => t.items.flatMap(i => [i.code, ...(i.alternatives ?? [])])),
    ...trail.creditAllocation.excess.map(item => item.code),
  ].filter((code): code is string => !!code))];
  const names = codes.length === 0 ? [] : db.prepare(`SELECT code, name_th, name_en FROM courses WHERE code IN (${codes.map(() => "?").join(",")})`).all(...codes);
  const summerCodes = [...new Set(trail.terms.filter((t) => t.kind === "S").flatMap((t) => t.items.map((i) => i.code)).filter((c): c is string => !!c))];
  const exemptionEntries = (Object.entries(input.appliedExemptions ?? {}) as [Category, number][]).filter(([, cr]) => cr > 0);
  const exemptionCredits = exemptionEntries.reduce((sum, [, cr]) => sum + cr, 0);
  return {
    available: true as const, currentTerm: input.currentTerm, goal, targets, limits: { ...CREDIT_LIMITS, graduatingRegular: GRADUATING_REGULAR_MAX, graduatingSummer: GRADUATING_SUMMER_MAX }, trail, names,
    otherSummers: otherSummers(input), lastSummer: lastSummer(db, summerCodes, input.currentTerm),
    // This term's finals fortnight and e-Testing window; for later terms, which planned
    // courses were on an e-Testing list before (a term's own list is announced each term).
    examWindows: termExamWindows(db, input.currentTerm),
    etestingBefore: etestingBefore(db, trail.terms.filter((t) => t.term !== input.currentTerm).flatMap((t) => t.items.map((i) => i.code)).filter((c): c is string => !!c), input.currentTerm),
    history: [...input.historyTerms].sort((a, b) => termIndex(a) - termIndex(b)),
    chosenThisTerm: input.current.length, passedCount: input.passed.length, thisTerm,
    // Credits passed in each part of the curriculum (the bars the degree planner used to show).
    categories: (() => {
      return (["GE", "CORE", "MAJOR_REQ", "MAJOR_ELEC", "FREE"] as Category[]).filter((c) => input.required[c] > 0).map((c) => ({ category: c, required: input.required[c], passed: trail.creditAllocation.byCategory[c].passed }));
    })(),
    ...(exemptionCredits > 0 ? {
      exemptionSummary: {
        credits: exemptionCredits,
        fullTotalCredits: trail.credits.total + exemptionCredits,
        byCategory: Object.fromEntries(exemptionEntries),
      },
    } : {}),
    outline: buildLegacyCurriculumOutline(db, input, trail),
  };
}

export function createTrailRouter(db: DB): Router {
  const router = Router();
  router.use("/trail/history", createCourseHistoryRouter(db));

  router.get("/trail", (req, res) => res.json(trailPayload(db, req.user!.id)));

  router.get("/trail/suggested", (req, res) => res.json(suggestedCourses(db, req.user!.id)));

  router.get("/trail/term-check", (req, res) => res.json(termCheck(db, req.user!.id)));

  router.post("/trail/term-check", (req, res) => {
    const parsed = passedSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "รายการวิชาไม่ถูกต้อง", code: "BAD_COURSES" });
    const asked = unsettled(db, req.user!.id, currentTerm(db)).map((c) => c.code);
    answerTermCheck(db, req.user!.id, parsed.data.codes);
    const kept = new Set(parsed.data.codes);
    res.json({ ok: true, passed: passedCourses(db, req.user!.id), effect: failEffect(db, req.user!.id, asked.filter((c) => !kept.has(c))) });
  });

  router.put("/trail/goal", (req, res) => {
    const parsed = goalSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "เป้าหมายไม่ถูกต้อง", code: "BAD_GOAL" });
    const { target, summers, maxPerTerm } = parsed.data;
    if (target !== null && termIndex(target) <= termIndex(currentTerm(db))) return res.status(400).json({ error: "เลือกภาคเรียนในอนาคต", code: "BAD_GOAL" });
    db.prepare("UPDATE user_profiles SET trail_target = ?, trail_summers = ?, trail_max = ? WHERE user_id = ?").run(target, summers ? 1 : 0, maxPerTerm, req.user!.id);
    // The plan as it is now, so the screen shows the change straight from this answer.
    res.json({ ok: true, ...trailPayload(db, req.user!.id) });
  });

  router.put("/trail/term-limits", (req, res) => {
    const parsed = termLimitsSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "จำนวนหน่วยกิตรายเทอมไม่ถูกต้อง", code: "BAD_TERM_LIMITS" });
    const now = currentTerm(db), nowIndex = termIndex(now);
    const { termLimits } = parsed.data;
    if (Object.keys(termLimits).some(term => termIndex(term) < nowIndex || termIndex(term) > nowIndex + TERM_LIMIT_HORIZON)) {
      return res.status(400).json({ error: "เลือกเทอมปัจจุบันหรือเทอมในอนาคต", code: "BAD_TERM_LIMITS" });
    }
    // A planning preference cannot silently undo an actual course selection.
    const previous = db.prepare("SELECT trail_term_limits FROM user_profiles WHERE user_id=?").get(req.user!.id) as { trail_term_limits: string } | undefined;
    const previousCurrentLimit = readTermLimits(previous?.trail_term_limits, now)[now];
    const overrides=courseOverridesForUser(db,req.user!.id);
    const registeredCredits=(db.prepare('SELECT code,credits FROM courses WHERE code IN (SELECT course_code FROM plan_items WHERE user_id=? AND term_id=?)').all(req.user!.id,now) as {code:string;credits:number}[]).reduce((n,c)=>n+(overrides.get(c.code)?.credits??c.credits),0);
    // A later manual registration may exceed an earlier planning preference. Keep
    // that unchanged preference from blocking edits to unrelated future terms.
    if (termLimits[now] !== undefined && termLimits[now] !== previousCurrentLimit && termLimits[now] < registeredCredits) {
      return res.status(409).json({ error: "จำนวนหน่วยกิตต่ำกว่าวิชาที่เลือกไว้ในเทอมนี้ กรุณาแก้ไขวิชาเทอมนี้ก่อน", code: "CURRENT_TERM_LOAD_TOO_LOW", registeredCredits });
    }
    const saved = db.prepare("UPDATE user_profiles SET trail_term_limits=? WHERE user_id=?")
      .run(JSON.stringify(readTermLimits(JSON.stringify(termLimits), now)), req.user!.id);
    if (!saved.changes) return res.status(404).json({ error: "ไม่พบข้อมูลผู้ใช้", code: "PROFILE_NOT_FOUND" });
    res.json({ ok: true, ...trailPayload(db, req.user!.id) });
  });

  // Future-term course options & current plan for editing a single upcoming term (e.g. S/69, 1/70).
  router.get("/trail/term-plan", (req, res) => {
    const userId = req.user!.id;
    const term = String(req.query.term ?? "");
    const now = currentTerm(db), nowIdx = termIndex(now);
    if (!TERM_ID.test(term) || termIndex(term) <= nowIdx || termIndex(term) > nowIdx + TERM_LIMIT_HORIZON) {
      return res.status(400).json({ error: "เลือกภาคเรียนในอนาคต", code: "BAD_TERM" });
    }
    const kind = parseTerm(term).kind;
    const readiness = getCourseReadinessIndex(db, userId, campusOf(db, userId), now);

    type FutureOption = {
      code: string;
      name_th: string;
      name_en: string | null;
      credits: number;
      category: string;
      group_id: string | null;
      group_name_th: string | null;
      group_name_en: string | null;
      required: boolean;
      offered: number | null;
      of: number;
      plannedTerm: string | null;
      warnings: string[];
      has_summary: boolean;
      has_practice: boolean;
      has_ondemand: boolean;
      popular_open: boolean;
    };

    const state = curriculumState(db, userId);
    if (state) {
      const input = state.cohortSupported && state.resolved ? curriculumInput(db, userId, false, state) : null;
      if (!input || !state.resolved) return res.status(404).json({ error: "ยังไม่มีแผนการเรียนสำหรับสาขานี้", code: "NO_TRAIL" });
      input.maxPerTerm = input.maxPerTerm >= CREDIT_LIMITS.regular ? CREDIT_LIMITS.regular
        : Math.max(CREDIT_LIMITS.regularMin, Math.floor(input.maxPerTerm / 3) * 3);
      const storedTarget = state.profile.trail_target;
      const hasTarget = !!storedTarget && TERM_ID.test(storedTarget) && termIndex(storedTarget) > termIndex(input.currentTerm);
      const trail = buildCurriculumTrailCached(db, {
        ...input,
        targetTerm: hasTarget ? input.targetTerm : regularAfter(input.currentTerm, 30),
      });
      const termLimits = input.termLimits ?? {};
      const termPlans = input.termPlans ?? {};
      const trailTerm = trail.terms.find((t) => t.term === term);
      const max = trailTerm?.max ?? termCreditLimit(term, input.maxPerTerm, termLimits);
      const isManual = Array.isArray(termPlans[term]) && termPlans[term].length > 0;
      const planned = isManual
        ? termPlans[term]
        : (trailTerm?.items.flatMap((i) => (i.code ? [i.code] : [])) ?? []);
      const pinnedElsewhere: Record<string, string> = {};
      for (const [t, codes] of Object.entries(termPlans)) {
        if (t !== term) for (const c of codes) pinnedElsewhere[c] = t;
      }
      const plannedTermOf = new Map<string, string>();
      for (const t of trail.terms) {
        for (const item of t.items) if (item.code && !plannedTermOf.has(item.code)) plannedTermOf.set(item.code, t.term);
      }

      const doneNow = new Set([...input.passed, ...input.current]);
      const passedBefore = new Set([...input.passed, ...input.current]);
      const registeredBefore = new Set([...input.registered, ...input.passed, ...input.current]);
      for (const t of trail.terms) {
        if (termIndex(t.term) < termIndex(term)) {
          for (const item of t.items) {
            if (item.code) {
              passedBefore.add(item.code);
              registeredBefore.add(item.code);
            }
          }
        }
      }
      const regional = input.regionalCodes ? new Set(input.regionalCodes) : undefined;
      const recordedOf = [...new Set(Object.values(input.history).flat())].filter((t) => parseTerm(t).kind === kind).length;
      const rows = new Map<string, FutureOption>();
      const leaves = [...state.resolved.leaves].sort(
        (a, b) => (a.kind === "required" ? 0 : a.category === "FREE" ? 2 : 1) - (b.kind === "required" ? 0 : b.category === "FREE" ? 2 : 1),
      );
      const concurrent = new Set(planned);
      const ctx: RuleContext = {
        passed: passedBefore,
        concurrent,
        registered: registeredBefore,
        approvals: new Set(input.approvals),
        courses: state.courses,
        resolved: state.resolved,
        future: true,
      };
      const makeOption = (
        code: string,
        category: string,
        group_id: string | null,
        group_name_th: string | null,
        group_name_en: string | null,
        required: boolean,
      ): FutureOption | null => {
        const course = state.courses.get(code);
        if (!course || doneNow.has(code)) return null;
        const hist = input.history[code] ?? [];
        const wasIn = concurrent.has(code);
        if (!wasIn) concurrent.add(code);
        const check = checkEligibility(code, state.resolved!.rules, ctx, term);
        if (!wasIn) concurrent.delete(code);
        return {
          code: course.code,
          name_th: course.name_th,
          name_en: course.name_en,
          credits: course.credits,
          category,
          group_id,
          group_name_th,
          group_name_en,
          required,
          offered: hist.length ? hist.filter((t) => parseTerm(t).kind === kind).length : null,
          of: recordedOf,
          plannedTerm: plannedTermOf.get(code) ?? null,
          warnings: check.reasons,
          ...courseReadinessFlags(readiness, course.code, category),
        };
      };
      for (const leaf of leaves) {
        for (const code of allowedCodes(leaf, state.courses, regional)) {
          if (rows.has(code) || hasEquivalentInSet(code, doneNow)) continue;
          const opt = makeOption(code, leaf.category, leaf.id, leaf.name_th, leaf.name_en, leaf.kind === "required");
          if (opt) rows.set(code, opt);
        }
      }
      // Ensure any already-pinned or trail-placed course for this term is always shown so it can be edited/removed.
      for (const code of [...planned, ...Object.keys(pinnedElsewhere)]) {
        if (rows.has(code) || doneNow.has(code)) continue;
        const opt = makeOption(code, "FREE", null, null, null, false);
        if (opt) rows.set(code, opt);
      }
      return res.json({
        term,
        kind,
        max,
        isManual,
        planned,
        pinnedElsewhere,
        options: [...rows.values()].sort((a, b) => a.code.localeCompare(b.code)),
      });
    }

    // Legacy BBA path
    const legacy = loadTrailInput(db, userId);
    if (!legacy) return res.status(404).json({ error: "ยังไม่มีแผนการเรียนสำหรับสาขานี้", code: "NO_TRAIL" });
    const trail = buildTrail(legacy);
    const trailTerm = trail.terms.find((t) => t.term === term);
    const max = trailTerm?.max ?? termCreditLimit(term, legacy.maxPerTerm ?? CREDIT_LIMITS.regular, legacy.termLimits ?? {});
    const termPlans = legacy.termPlans ?? {};
    const isManual = Array.isArray(termPlans[term]) && termPlans[term].length > 0;
    const planned = isManual
      ? termPlans[term]
      : (trailTerm?.items.flatMap((i) => (i.code ? [i.code] : [])) ?? []);
    const pinnedElsewhere: Record<string, string> = {};
    for (const [t, codes] of Object.entries(termPlans)) {
      if (t !== term) for (const c of codes) pinnedElsewhere[c] = t;
    }
    const plannedTermOf = new Map<string, string>();
    for (const t of trail.terms) {
      for (const item of t.items) if (item.code && !plannedTermOf.has(item.code)) plannedTermOf.set(item.code, t.term);
    }
    const doneNow = new Set([...legacy.passed, ...legacy.current]);
    const recordedOf = legacy.historyTerms.filter((t) => parseTerm(t).kind === kind).length;
    const rows = new Map<string, FutureOption>();
    for (const c of legacy.courses) {
      if (hasEquivalentInSet(c.code, doneNow)) continue;
      const hist = legacy.history[c.code] ?? [];
      rows.set(c.code, {
        code: c.code,
        name_th: c.name_th ?? c.code,
        name_en: c.name_en ?? null,
        credits: c.credits,
        category: c.category,
        group_id: c.group,
        group_name_th: null,
        group_name_en: null,
        required: c.category === "CORE" || c.category === "MAJOR_REQ",
        offered: hist.length ? hist.filter((t) => parseTerm(t).kind === kind).length : null,
        of: recordedOf,
        plannedTerm: plannedTermOf.get(c.code) ?? null,
        warnings: [],
        ...courseReadinessFlags(readiness, c.code, c.category),
      });
    }
    // Include university-wide open courses (catalogue_only = 0) under FREE electives, matching curriculum programmes.
    // For pre-2565 (entry_year <= 64) legacy cohorts, also include official 2560–2564 RU courses (e.g. MCS1150) outside their major/GE list.
    const includePre2565Free = legacy.entryYear != null && legacy.entryYear <= 64;
    const pre2565Codes = includePre2565Free ? [...PRE_2565_RU_GE_CODES] : [];
    const pre2565Placeholders = pre2565Codes.map(() => "?").join(",");
    const freeWhere = includePre2565Free && pre2565Codes.length > 0
      ? `(COALESCE(c.catalogue_only, 0) = 0 OR c.code IN (${pre2565Placeholders}))`
      : "COALESCE(c.catalogue_only, 0) = 0";
    const freeHist = new Map<string, string[]>();
    for (const r of db.prepare(
      `SELECT h.course_code, h.term_id
       FROM course_offering_history h
       JOIN courses c ON c.code = h.course_code
       WHERE ${freeWhere}`,
    ).all(...pre2565Codes) as { course_code: string; term_id: string }[]) {
      (freeHist.get(r.course_code) ?? freeHist.set(r.course_code, []).get(r.course_code)!).push(r.term_id);
    }
    for (const c of db.prepare(
      `SELECT c.code, c.name_th, c.name_en, c.credits FROM courses c WHERE ${freeWhere}`,
    ).all(...pre2565Codes) as { code: string; name_th: string; name_en: string | null; credits: number }[]) {
      if (rows.has(c.code) || hasEquivalentInSet(c.code, doneNow) || conflictCodesFor(c.code).some((eq) => doneNow.has(eq))) continue;
      const hist = freeHist.get(c.code) ?? [];
      rows.set(c.code, {
        code: c.code,
        name_th: c.name_th,
        name_en: c.name_en,
        credits: c.credits,
        category: "FREE",
        group_id: null,
        group_name_th: null,
        group_name_en: null,
        required: false,
        offered: hist.length ? hist.filter((t) => parseTerm(t).kind === kind).length : null,
        of: recordedOf,
        plannedTerm: plannedTermOf.get(c.code) ?? null,
        warnings: [],
        ...courseReadinessFlags(readiness, c.code, "FREE"),
      });
    }
    const extraCodes = [...planned, ...Object.keys(pinnedElsewhere)].filter((c) => !rows.has(c) && !doneNow.has(c));
    if (extraCodes.length > 0) {
      const extras = db.prepare(`SELECT code, name_th, name_en, credits FROM courses WHERE code IN (${extraCodes.map(() => "?").join(",")})`).all(...extraCodes) as { code: string; name_th: string; name_en: string | null; credits: number }[];
      for (const c of extras) {
        rows.set(c.code, {
          code: c.code,
          name_th: c.name_th,
          name_en: c.name_en,
          credits: c.credits,
          category: "FREE",
          group_id: null,
          group_name_th: null,
          group_name_en: null,
          required: false,
          offered: null,
          of: recordedOf,
          plannedTerm: plannedTermOf.get(c.code) ?? null,
          warnings: [],
          ...courseReadinessFlags(readiness, c.code, "FREE"),
        });
      }
    }
    return res.json({
      term,
      kind,
      max,
      isManual,
      planned,
      pinnedElsewhere,
      options: [...rows.values()].sort((a, b) => a.code.localeCompare(b.code)),
    });
  });

  // Save (or reset) the student's chosen courses for one upcoming term, then re-plan the trail around it.
  router.put("/trail/term-plan", (req, res) => {
    const userId = req.user!.id;
    const parsed = termPlanSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "รายการวิชาไม่ถูกต้อง", code: "BAD_TERM_PLAN" });
    const now = currentTerm(db), nowIdx = termIndex(now);
    const { term, codes } = parsed.data;
    if (termIndex(term) <= nowIdx || termIndex(term) > nowIdx + TERM_LIMIT_HORIZON) {
      return res.status(400).json({ error: "เลือกภาคเรียนในอนาคต", code: "BAD_TERM_PLAN" });
    }
    const profile = db.prepare("SELECT trail_max, trail_term_limits, trail_term_plans FROM user_profiles WHERE user_id = ?").get(userId) as { trail_max: number | null; trail_term_limits: string; trail_term_plans?: string } | undefined;
    if (!profile) return res.status(404).json({ error: "ไม่พบข้อมูลผู้ใช้", code: "PROFILE_NOT_FOUND" });

    const passed = passedCourses(db, userId);
    const current = termCourses(db, userId, now).filter((c) => !passed.includes(c));
    const doneSet = new Set([...passed, ...current]);
    const plans = readTermPlans(profile.trail_term_plans, now, doneSet);

    if (codes === null || codes.length === 0) {
      delete plans[term];
    } else {
      const wanted = [...new Set(codes)];
      const alreadyDone = wanted.filter((c) => hasEquivalentInSet(c, doneSet));
      if (alreadyDone.length > 0) {
        return res.status(400).json({ error: `มีวิชาที่ผ่านหรือลงทะเบียนภาคนี้แล้ว (รวมวิชาเทียบเท่า): ${alreadyDone.join(", ")}`, code: "ALREADY_DONE" });
      }
      const rows = db.prepare(`SELECT code, credits FROM courses WHERE code IN (${wanted.map(() => "?").join(",")})`).all(...wanted) as { code: string; credits: number }[];
      const creditMap = new Map(rows.map((r) => [r.code, r.credits]));
      if (wanted.some((c) => !creditMap.has(c))) {
        return res.status(400).json({ error: "ไม่พบบางรายวิชา", code: "BAD_TERM_PLAN" });
      }
      const overrides = courseOverridesForUser(db, userId);
      const totalCredits = wanted.reduce((sum, c) => sum + (overrides.get(c)?.credits ?? creditMap.get(c) ?? 0), 0);
      const currentPayload = trailPayload(db, userId);
      const defaultMax = currentPayload.available
        ? currentPayload.goal.maxPerTerm
        : profile.trail_max == null
          ? CREDIT_LIMITS.regular
          : profile.trail_max >= CREDIT_LIMITS.regular
            ? CREDIT_LIMITS.regular
            : Math.max(CREDIT_LIMITS.regularMin, Math.floor(profile.trail_max / 3) * 3);
      const termLimits = readTermLimits(profile.trail_term_limits, now);
      const max = termCreditLimit(term, defaultMax, termLimits);
      if (totalCredits > max) {
        return res.status(400).json({
          error: `หน่วยกิตรวม (${totalCredits}) เกินเพดานของภาคเรียนนี้ (${max} หน่วยกิต) ปรับจำนวนหน่วยกิตของภาคนี้ก่อนหากต้องการลงเพิ่ม`,
          code: "OVER_CREDIT_LIMIT",
          credits: totalCredits,
          max,
        });
      }
      // Move any course previously pinned in another future term into this term.
      const wantedSet = new Set(wanted);
      for (const [otherTerm, otherCodes] of Object.entries(plans)) {
        if (otherTerm === term) continue;
        const filtered = otherCodes.filter((c) => !wantedSet.has(c));
        if (filtered.length > 0) plans[otherTerm] = filtered;
        else delete plans[otherTerm];
      }
      plans[term] = wanted;
    }

    db.prepare("UPDATE user_profiles SET trail_term_plans = ? WHERE user_id = ?").run(JSON.stringify(plans), userId);
    res.json({ ok: true, ...trailPayload(db, userId) });
  });

  // The major's courses, with the ones the student has passed ticked.
  router.get("/trail/passed", (req, res) => {
    const userId = req.user!.id;
    const state = curriculumState(db, userId);
    if (state) {
      const passed = passedCourses(db, userId);
      if (!state.cohortSupported) return res.json({
        courses: state.courseRows.map(course => ({ ...course, category: "OTHER", required: false, planYear: null, group: null })).sort((a, b) => a.code.localeCompare(b.code)), passed,
      });
      const regional = state.programme.campus === "regional" ? new Set((db.prepare("SELECT DISTINCT course_code FROM regional_term_offerings").all() as { course_code: string }[]).map(r => r.course_code)) : undefined;
      const rows = new Map<string, { code: string; name_th: string; name_en: string | null; credits: number; category: string; planYear: number | null; group: string | null; required: boolean }>();
      // Compulsory courses keep their actual category when also eligible for a broad elective pool.
      const leaves = [...(state.resolved?.leaves ?? [])].sort((a, b) => (a.kind === "required" ? 0 : a.category === "FREE" ? 2 : 1) - (b.kind === "required" ? 0 : b.category === "FREE" ? 2 : 1));
      for (const requirement of leaves) for (const code of allowedCodes(requirement, state.courses, regional)) {
        if (rows.has(code)) continue;
        const course = state.courses.get(code)!;
        const plan = state.track?.plan.find(p => p.code === code);
        rows.set(code, { ...course, category: requirement.category, planYear: plan?.year ?? null, group: requirement.kind === "required" ? null : requirement.id, required: requirement.kind === "required" });
      }
      // Keeping previous-programme results visible prevents an edit silently dropping them.
      for (const code of passed) if (!rows.has(code)) {
        const course = state.courses.get(code); if (course) rows.set(code, { ...course, category: "OTHER", planYear: null, group: null, required: false });
      }
      return res.json({ courses: [...rows.values()].sort((a, b) => a.code.localeCompare(b.code)), passed });
    }
    const profile = db.prepare("SELECT program_id, entry_year FROM user_profiles WHERE user_id = ?").get(userId) as { program_id: string | null; entry_year: string | null } | undefined;
    const programId = profile?.program_id;
    if (!programId || !hasCatalog(db, userId)) return res.json({ courses: [], passed: [] });
    const entryYear = entryYearOf(profile?.entry_year) === null ? null : Number(entryYearOf(profile?.entry_year));
    const passed = passedCourses(db, userId);
    const courses = db.prepare(
      `SELECT c.code, c.name_th, c.name_en, c.credits, pc.category, pc.plan_year AS planYear,
              CASE WHEN pc.category = 'GE' THEN c.choose_group END AS "group"
       FROM program_courses pc JOIN courses c ON c.code = pc.course_code WHERE pc.program_id = ? ORDER BY c.code`,
    ).all(programId) as Array<{ code: string; name_th: string; name_en: string | null; credits: number; category: string; planYear: number | null; group: string | null }>;
    if (entryYear !== null && entryYear <= 64) {
      const passedSet = new Set(passed);
      for (let i = courses.length - 1; i >= 0; i--) {
        if (shouldDrop2565Course(programId, entryYear, courses[i].code, courses[i].category, passedSet)) {
          courses.splice(i, 1);
        }
      }
      const sub = LEGACY_BBA_PRE2565_SUBSTITUTIONS[programId];
      if (sub) {
        const existing = new Set(courses.map((c) => c.code));
        const toAdd = sub.addPre2565.filter((x) => !existing.has(x.code));
        if (toAdd.length > 0) {
          const rows = db.prepare(
            `SELECT code, name_th, name_en, credits FROM courses WHERE code IN (${toAdd.map(() => "?").join(",")})`,
          ).all(...toAdd.map((x) => x.code)) as Array<{ code: string; name_th: string; name_en: string | null; credits: number }>;
          const byCode = new Map(rows.map((r) => [r.code, r]));
          for (const item of toAdd) {
            const meta = byCode.get(item.code);
            if (meta) courses.push({ ...meta, category: item.category, planYear: null, group: null });
          }
        }
      }
      const existing = new Set(courses.map((c) => c.code));
      const majorPrefixes = new Set(courses.filter((c) => c.category === "MAJOR_REQ" || c.category === "MAJOR_ELEC").map((c) => c.code.slice(0, 3)));
      const outsidePassed = passed.filter((c) => !existing.has(c));
      if (outsidePassed.length > 0) {
        const rows = db.prepare(
          `SELECT code, name_th, name_en, credits FROM courses WHERE code IN (${outsidePassed.map(() => "?").join(",")})`,
        ).all(...outsidePassed) as Array<{ code: string; name_th: string; name_en: string | null; credits: number }>;
        for (const r of rows) {
          const cat = classifyPre2565LegacyCourse(programId, r.code, majorPrefixes);
          if (cat) courses.push({ ...r, category: cat, planYear: null, group: null });
        }
      }
      courses.sort((a, b) => a.code.localeCompare(b.code));
    }
    // "Choose N of" groups where every course is needed (N at least the group's size in this
    // major, e.g. the one-course required English) are required like any other course.
    const choose = Object.fromEntries((db.prepare("SELECT id, choose FROM course_groups").all() as { id: string; choose: number }[]).map((g) => [g.id, g.choose]));
    const size: Record<string, number> = {};
    for (const c of courses) if (c.group) size[c.group] = (size[c.group] ?? 0) + 1;
    res.json({ courses: courses.map((c) => ({ ...c, required: !c.group || (choose[c.group] ?? 1) >= size[c.group] })), passed });
  });

  // Make the passed courses exactly this list. A course that stays passed keeps its grade.
  router.put("/trail/passed", (req, res) => {
    const userId = req.user!.id;
    const parsed = passedSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "รายการวิชาไม่ถูกต้อง", code: "BAD_COURSES" });
    const wanted = [...new Set(parsed.data.codes)];
    const known = new Set(wanted.length === 0 ? [] : (db.prepare(`SELECT code FROM courses WHERE code IN (${wanted.map(() => "?").join(",")})`).all(...wanted) as { code: string }[]).map((r) => r.code));
    if (wanted.some((c) => !known.has(c))) return res.status(400).json({ error: "ไม่พบบางวิชา", code: "BAD_COURSES" });
    setPassedList(db, userId, wanted);
    res.json({ passed: passedCourses(db, userId) });
  });

  return router;
}
