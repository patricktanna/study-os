import type { DB } from "../db.js";
import { courseExams, etestingBefore, termExamWindows } from "../termExams.js";
import { formatClassSessions, lectureStatus, type Offering } from "../termSchedule.js";
import { termCourseSections } from "../api.js";
import { CREDIT_LIMITS, GRADUATING_REGULAR_MAX, GRADUATING_SUMMER_MAX, nextTerm, parseTerm, targetTerms, termIndex } from "../trail.js";
import { lockedPassedCourseCodes } from "../courseHistory.js";
import { allocate } from "./requirements.js";
import { buildCurriculumTrailCached, curriculumInput, curriculumState, curriculumView, offeringTable, pendingCurriculumView } from "./service.js";
import type { Campus } from "./types.js";

const regular = (term: string) => parseTerm(term).kind === "S" ? nextTerm(term, false) : term;
const advance = (term: string, count: number) => { for (let i = 0; i < count; i++) term = nextTerm(term, false); return term; };
type SummerRun = {
  term: string;
  classes: { days: number[]; start: string | null; end: string | null; room: string; kind: string; text: string }[];
  exam_date: string | null; exam_slot: string | null; exam_note: string | null;
};
function summerRuns(db: DB, codes: string[], now: string, campus: Campus): Record<string, SummerRun> {
  if (!codes.length) return {};
  const rows = db.prepare(`SELECT term_id, course_code, sessions, exam_date, exam_slot, exam_note FROM ${offeringTable(campus)} WHERE term_id LIKE 'S/%' AND course_code IN (${codes.map(() => "?").join(",")})`)
    .all(...codes) as { term_id: string; course_code: string; sessions: string; exam_date: string | null; exam_slot: string | null; exam_note: string | null }[];
  const latestByCode = new Map<string, (typeof rows)[number]>();
  const statusByTerm = new Map<string, string>();
  for (const row of rows) {
    if (termIndex(row.term_id) > termIndex(now)) continue;
    const prev = latestByCode.get(row.course_code);
    if (prev && termIndex(prev.term_id) >= termIndex(row.term_id)) continue;
    // An unverified regional lecture table cannot supply a last-summer class preview.
    if (campus === "regional") {
      let status = statusByTerm.get(row.term_id);
      if (status === undefined) {
        status = lectureStatus(db, row.term_id, campus);
        statusByTerm.set(row.term_id, status);
      }
      if (status !== "verified") continue;
    }
    latestByCode.set(row.course_code, row);
  }
  const result: Record<string, SummerRun> = {};
  for (const [code, record] of latestByCode) {
    const sessions = JSON.parse(record.sessions) as Offering["sessions"];
    const lines = new Map<string, SummerRun["classes"][number]>();
    for (const s of sessions) {
      const key = `${s.kind}|${s.text}|${s.room}`;
      const line = lines.get(key) ?? { days: [], start: s.start, end: s.end, room: s.room, kind: s.kind, text: s.text };
      if (s.weekday && !line.days.includes(s.weekday)) line.days.push(s.weekday);
      lines.set(key, line);
    }
    result[code] = { term: record.term_id, classes: [...lines.values()], exam_date: record.exam_date, exam_slot: record.exam_slot, exam_note: record.exam_note };
  }
  return result;
}

/** Same screen contract as legacy /trail; null deliberately hands legacy BBA back to its existing planner. */
export function curriculumPayload(db: DB, userId: string) {
  const state = curriculumState(db, userId);
  if (!state) {
    const pending = pendingCurriculumView(db, userId);
    return pending ? { available: false as const, reason: 'UNSUPPORTED_COHORT' as const, curriculum: pending } : null;
  }
  const input = curriculumInput(db, userId, false, state);
  const curriculum = curriculumView(db, userId, state, input)!;
  if (!input) return { available: false as const, reason: state.cohortSupported ? 'CHOOSE_TRACK' as const : 'UNSUPPORTED_COHORT' as const, curriculum };
  const stored = state.profile;
  input.maxPerTerm = input.maxPerTerm >= CREDIT_LIMITS.regular ? CREDIT_LIMITS.regular
    : Math.max(CREDIT_LIMITS.regularMin, Math.floor(input.maxPerTerm / 3) * 3);
  const hasTarget = !!stored.trail_target && /^[12S]\/\d{2}$/.test(stored.trail_target) && termIndex(stored.trail_target) >= termIndex(input.currentTerm);
  let trail = buildCurriculumTrailCached(db, { ...input, targetTerm: hasTarget ? input.targetTerm : advance(input.currentTerm, 30) });
  if (!hasTarget) {
    const profile = db.prepare("SELECT entry_year, entry_term, target_years FROM user_profiles WHERE user_id = ?").get(userId) as { entry_year: string | null; entry_term: string | null; target_years: number | null };
    const years = Math.ceil(profile.target_years ?? 4), entry = Number(profile.entry_year);
    const guess = profile.entry_year ? `${profile.entry_term === "2" ? "1" : "2"}/${entry + years - (profile.entry_term === "2" ? 0 : 1)}` : null;
    const regularTerms = Math.max(1, ...input.track.plan.map(p => p.year)) * 2;
    const pace = Math.max(1, Math.min(input.maxPerTerm, Math.ceil(input.programme.totalCredits / regularTerms)));
    const candidates = [nextTerm(input.currentTerm, false), advance(regular(input.firstTerm), Math.max(0, Math.ceil(trail.credits.left / pace) - 1))];
    if (guess && /^[12]\/\d{2}$/.test(guess)) candidates.push(guess);
    if (trail.finishTerm) candidates.push(regular(trail.finishTerm));
    input.targetTerm = candidates.sort((a, b) => termIndex(b) - termIndex(a))[0];
    trail = { ...trail, target: input.targetTerm, achievable: !!trail.finishTerm && termIndex(trail.finishTerm) <= termIndex(input.targetTerm) };
  }
  const goal = { target: input.targetTerm, summers: input.summers, maxPerTerm: input.maxPerTerm, termLimits: input.termLimits ?? {}, termPlans: input.termPlans ?? {}, isDefault: !hasTarget };
  // "Earliest" uses the university ceiling for uncustomized terms while respecting
  // the student's availability for each specifically adjusted term.
  const fastest = input.maxPerTerm === CREDIT_LIMITS.regular ? trail : buildCurriculumTrailCached(db, { ...input, maxPerTerm: CREDIT_LIMITS.regular });
  trail = { ...trail, earliestTerm: fastest.finishTerm };
  const opposite = !input.summers;
  const other = buildCurriculumTrailCached(db, { ...input, summers: opposite, firstTerm: input.current.length ? nextTerm(input.currentTerm, opposite) : input.currentTerm });
  const otherFastest = input.maxPerTerm === CREDIT_LIMITS.regular ? other : buildCurriculumTrailCached(db, { ...input, summers: opposite, maxPerTerm: CREDIT_LIMITS.regular, firstTerm: input.current.length ? nextTerm(input.currentTerm, opposite) : input.currentTerm });
  const targets = targetTerms(input.currentTerm, input.summers, goal.target);
  const campus = input.programme.campus;
  const registered = new Set((db.prepare("SELECT DISTINCT course_code FROM plan_items WHERE user_id = ? AND term_id = ? AND course_code IS NOT NULL").all(userId, input.currentTerm) as { course_code: string }[]).map(r => r.course_code));
  const suggestion = input.current.length ? buildCurriculumTrailCached(db, { ...input, current: [], firstTerm: input.currentTerm }) : trail;
  const suggestedItems = suggestion.terms.find(t => t.term === input.currentTerm)?.items ?? [];
  const suggested = new Set(suggestedItems.flatMap(i => i.code ? [i.code] : []));
  const currentCodes = [...new Set([...registered, ...suggested])];
  const exams = courseExams(db, input.currentTerm, currentCodes, campus);
  const progress = allocate(state.resolved!, new Set(input.passed), state.courses, input.regionalCodes ? new Set(input.regionalCodes) : undefined, input.exemptions);
  const withCurrent = allocate(state.resolved!, new Set([...input.passed, ...registered]), state.courses, input.regionalCodes ? new Set(input.regionalCodes) : undefined, input.exemptions);
  const lecture_status = lectureStatus(db, input.currentTerm, campus);
  const chosenSections = termCourseSections(db, userId, input.currentTerm);
  const currentSessions = new Map<string, Offering["sessions"]>();
  if (currentCodes.length > 0) {
    const marks = currentCodes.map(() => "?").join(",");
    for (const r of db.prepare(`SELECT course_code, sessions FROM ${offeringTable(campus)} WHERE term_id = ? AND course_code IN (${marks})`).all(input.currentTerm, ...currentCodes) as { course_code: string; sessions: string }[]) {
      if (!currentSessions.has(r.course_code)) currentSessions.set(r.course_code, JSON.parse(r.sessions) as Offering["sessions"]);
    }
  }
  const thisTerm = { term: input.currentTerm, campus, lecture_status, courses: currentCodes.flatMap(code => {
    const course = state.courses.get(code); if (!course) return [];
    const sessions = currentSessions.get(code);
    const classes = campus === "regional" && lecture_status !== "verified" ? null
      : sessions ? formatClassSessions(sessions) : null;
    const group = withCurrent.groups.find(g => g.codes.includes(code));
    const category = group?.category ?? suggestedItems.find(i => i.code === code)?.category ?? null;
    const class_status = campus === "regional" && lecture_status !== "verified" ? "unverified" : classes ? "known" : sessions ? "none" : "unknown";
    const section = chosenSections[code] ?? null;
    return [{ ...course, ...exams[code], category, classes, ...(section ? { section } : {}), class_status, lecture_status, registered: registered.has(code), suggested: suggested.has(code) }];
  }).sort((a, b) => a.code.localeCompare(b.code)) };
  const mentioned = new Set(trail.terms.flatMap(t => t.items.flatMap(i => [i.code, ...(i.alternatives ?? [])])).filter((c): c is string => !!c));
  currentCodes.forEach(c => mentioned.add(c));
  const names = [...mentioned].flatMap(code => { const c = state.courses.get(code); return c ? [{ code, name_th: c.name_th, name_en: c.name_en }] : []; });
  const summerCodes = [...new Set(trail.terms.filter(t => t.kind === "S").flatMap(t => t.items.flatMap(i => i.code ? [i.code] : [])))];
  const categories = new Map<string, { category: string; required: number; passed: number }>();
  const exemptByCategory: Record<string, number> = {};
  let exemptionCredits = 0;
  for (const g of progress.groups) {
    const c = categories.get(g.category) ?? { category: g.category, required: 0, passed: 0 };
    c.required += g.required; c.passed += g.earned; categories.set(g.category, c);
    if ((g.exemptCredits ?? 0) > 0) {
      exemptionCredits += g.exemptCredits!;
      exemptByCategory[g.category] = (exemptByCategory[g.category] ?? 0) + g.exemptCredits!;
    }
  }
  const lockedPassedCodes = lockedPassedCourseCodes(db, userId);
  return {
    available: true as const, curriculum, currentTerm: input.currentTerm, goal, targets, limits: { ...CREDIT_LIMITS, graduatingRegular: GRADUATING_REGULAR_MAX, graduatingSummer: GRADUATING_SUMMER_MAX }, trail, names,
    otherSummers: { summers: opposite, achievable: other.achievable, earliestTerm: otherFastest.finishTerm },
    lastSummer: summerRuns(db, summerCodes, input.currentTerm, campus), examWindows: termExamWindows(db, input.currentTerm, campus),
    etestingBefore: etestingBefore(db, trail.terms.filter(t => t.term !== input.currentTerm).flatMap(t => t.items.flatMap(i => i.code ? [i.code] : [])), input.currentTerm),
    history: [...new Set(Object.values(input.history).flat())].sort((a, b) => termIndex(a) - termIndex(b)),
    chosenThisTerm: registered.size, passedCount: input.passed.length, thisTerm, categories: [...categories.values()],
    ...(lockedPassedCodes.length > 0 ? { lockedPassedCodes } : {}),
    ...(exemptionCredits > 0 ? {
      exemptionSummary: {
        credits: exemptionCredits,
        fullTotalCredits: trail.credits.total,
        byCategory: exemptByCategory,
      },
    } : {}),
  };
}
