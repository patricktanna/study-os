/**
 * Grades: the student's results term by term, the grade average, the "what if" calculator and
 * the grade scale. (This file began as the degree planner. The plan to graduate, the verdict on
 * it and the progress through the curriculum now belong to the trail: trail.ts, trailRoutes.ts.
 * Results themselves are read and written through results.ts.)
 */
import { Router } from "express";
import type { DB } from "./db.js";
import { getSetting, setSetting } from "./api.js";
import { courseResults, setResult, type CourseResult } from "./results.js";
import { termIndex } from "./trail.js";
import { creditExemptionsByCategory, courseOverridesForUser } from "./curriculum/service.js";

type GradeScale = { grade: string; points: number };

function getGradeScale(db: DB, userId: string): GradeScale[] {
  const raw = getSetting(db, "grade_scale", "[]", userId);
  try {
    return JSON.parse(raw) as GradeScale[];
  } catch {
    return [];
  }
}

export type GpaResult = { gpa: number | null; totalCredits: number; totalPoints: number; courseCount: number };

/** The grade average over the courses that carry a grade on the scale, weighted by credits. */
export function calculateGpa(courses: Array<{ credits: number; grade: string | null }>, scale: GradeScale[]): GpaResult {
  let totalCredits = 0;
  let totalPoints = 0;
  let courseCount = 0;
  for (const c of courses) {
    if (!c.grade) continue;
    const pts = scale.find((s) => s.grade === c.grade)?.points;
    if (pts == null) continue;
    totalCredits += c.credits;
    totalPoints += c.credits * pts;
    courseCount++;
  }
  return {
    gpa: totalCredits > 0 ? Math.round((totalPoints / totalCredits) * 100) / 100 : null,
    totalCredits,
    totalPoints,
    courseCount,
  };
}

const passedWithGrades = (results: CourseResult[]) => results.filter((r) => r.status === "PASSED").map((r) => ({ credits: r.credits, grade: r.grade }));

type Item = {
  course_code: string | null; placeholder_label: string | null; name_th: string | null; name_en: string | null;
  credits: number; category: string | null; status: "PLANNED" | "PASSED" | "FAILED" | null; grade: string | null;
};

/** What the grades page shows: each term she has courses in, courses passed before the app, and the average. */
export function gradesFor(db: DB, userId: string) {
  const results = courseResults(db, userId);
  const overrides=courseOverridesForUser(db,userId);
  const scale = getGradeScale(db, userId);
  const inTerm = new Map(results.filter((r) => r.term_id).map((r) => [`${r.course_code} ${r.term_id}`, r]));
  const earlier = results.filter((r) => r.term_id === null);
  const earlierByCourse = new Map(earlier.map((r) => [r.course_code, r]));

  const termRows = db.prepare("SELECT term_id, ord, max_credits FROM plan_terms ORDER BY ord").all() as Array<{ term_id: string; ord: number; max_credits: number }>;
  // Past result terms need no timetable or plan row. Their dates are academic labels,
  // not claims that the archived class/exam schedule has been verified.
  const knownTerms = new Set(termRows.map(t => t.term_id));
  for (const result of results) if (result.term_id && !knownTerms.has(result.term_id)) {
    termRows.push({ term_id: result.term_id, ord: termIndex(result.term_id), max_credits: 0 });
    knownTerms.add(result.term_id);
  }
  termRows.sort((a, b) => termIndex(a.term_id) - termIndex(b.term_id));
  const allItems = db.prepare(
    `SELECT pi.term_id, pi.course_code, pi.placeholder_label, c.name_th, c.name_en, c.credits, c.category
     FROM plan_items pi LEFT JOIN courses c ON c.code = pi.course_code
     WHERE pi.user_id = ? ORDER BY pi.id`,
  ).all(userId) as Array<Omit<Item, "status" | "grade" | "credits"> & { term_id: string; credits: number | null }>;
  const itemsByTerm = new Map<string, typeof allItems>();
  for (const it of allItems) {
    let list = itemsByTerm.get(it.term_id);
    if (!list) { list = []; itemsByTerm.set(it.term_id, list); }
    list.push(it);
  }
  const notPassed = new Set(results.filter((r) => r.status === "FAILED").map((r) => r.course_code));
  for (const r of results) if (r.status === "PASSED") notPassed.delete(r.course_code);
  const blockedMap = new Map<string, string[]>();
  for (const p of db.prepare("SELECT course_code, requires_code FROM prerequisites").all() as Array<{ course_code: string; requires_code: string }>) {
    if (notPassed.has(p.requires_code)) blockedMap.set(p.course_code, [...(blockedMap.get(p.course_code) ?? []), p.requires_code]);
  }
  const metaCodes = [...new Set([
    ...results.map((r) => r.course_code),
    ...blockedMap.keys(),
  ])];
  const courseMetaByCode = new Map<string, { name_th: string; name_en: string | null; category: string }>();
  if (metaCodes.length > 0) {
    const marks = metaCodes.map(() => "?").join(",");
    for (const row of db.prepare(`SELECT code, name_th, name_en, category FROM courses WHERE code IN (${marks})`).all(...metaCodes) as Array<{ code: string; name_th: string; name_en: string | null; category: string }>) {
      courseMetaByCode.set(row.code, { name_th: row.name_th, name_en: row.name_en, category: row.category });
    }
  }
  const sortedResults = [...results].sort((a, b) => Number(b.status === "PASSED") - Number(a.status === "PASSED"));
  const resultsByTerm = new Map<string, CourseResult[]>();
  for (const r of sortedResults) {
    if (!r.term_id) continue;
    let list = resultsByTerm.get(r.term_id);
    if (!list) { list = []; resultsByTerm.set(r.term_id, list); }
    list.push(r);
  }
  const placed = new Set<string>();
  const terms = termRows.map((t) => {
    const rawItems = itemsByTerm.get(t.term_id) ?? [];
    const items: Item[] = rawItems.map(({ term_id: _tid, ...it }) => {
      if (it.course_code) placed.add(it.course_code);
      // The result in THIS term; failing that, a course passed before the app shows as passed.
      const r = it.course_code ? inTerm.get(`${it.course_code} ${t.term_id}`) ?? earlierByCourse.get(it.course_code) : undefined;
      return { ...it, credits: (it.course_code?overrides.get(it.course_code)?.credits:undefined) ?? it.credits ?? 3, status: it.course_code ? r?.status ?? "PLANNED" : null, grade: r?.grade ?? null };
    });
    const placedHere = new Set(items.map(it => it.course_code));
    for (const result of resultsByTerm.get(t.term_id) ?? []) if (!placedHere.has(result.course_code)) {
      const course = courseMetaByCode.get(result.course_code) ?? { name_th: result.course_code, name_en: null, category: "FREE" };
      items.push({ course_code: result.course_code, placeholder_label: null, ...course, credits: result.credits, status: result.status, grade: result.grade });
      placedHere.add(result.course_code);
    }
    return {
      term_id: t.term_id, ord: t.ord, max_credits: t.max_credits,
      credits: items.reduce((s, it) => s + it.credits, 0),
      items,
      gpa: calculateGpa(items.filter((it) => it.status === "PASSED"), scale).gpa,
    };
  }).filter((t) => t.items.length > 0);

  // Passed before she used the app: no term to show them under.
  const before = earlier.filter((r) => !placed.has(r.course_code)).sort((a, b) => a.course_code.localeCompare(b.course_code)).map((r) => {
    const meta = courseMetaByCode.get(r.course_code);
    return {
      course_code: r.course_code, name_th: meta?.name_th ?? r.course_code, name_en: meta?.name_en ?? null, credits: r.credits, grade: r.grade,
    };
  });

  // A course whose prerequisite she did not pass (only where prerequisites are recorded).
  const blocked = [...blockedMap].map(([course_code, dueTo]) => {
    const meta = courseMetaByCode.get(course_code);
    return {
      course_code, name_th: meta?.name_th ?? course_code, name_en: meta?.name_en ?? null, dueTo,
    };
  });

  const exemptionCredits = Object.values(creditExemptionsByCategory(db, userId)).reduce((s, n) => s + n, 0);
  const hasTransfersTable = !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='credit_transfers'").get();
  const ungradedTransferCodes = hasTransfersTable
    ? new Set((db.prepare("SELECT course_code FROM credit_transfers WHERE user_id = ? AND counts_in_gpa = 0").all(userId) as { course_code: string }[]).map((r) => r.course_code))
    : new Set<string>();
  const ungradedTransferCourseCredits = results
    .filter((r) => r.status === "PASSED" && !r.grade && ungradedTransferCodes.has(r.course_code))
    .reduce((s, r) => s + r.credits, 0);
  const ungradedTransferCredits = exemptionCredits + ungradedTransferCourseCredits;

  return {
    terms,
    before,
    blocked,
    gpa: calculateGpa(passedWithGrades(results), scale),
    gradeScale: scale,
    ...(ungradedTransferCredits > 0 ? { ungradedTransferCredits } : {}),
  };
}

export function createPlannerRouter(db: DB): Router {
  const router = Router();

  router.get("/plan", (req, res) => res.json(gradesFor(db, req.user!.id)));

  // How a course went: PASSED (with a grade or none yet), FAILED, or PLANNED to clear it.
  router.post("/enrollments", (req, res) => {
    const courseCode = String(req.body.course_code || "");
    const status = String(req.body.status || "");
    const grade: string | null | undefined = req.body.grade === undefined ? undefined : req.body.grade === null || req.body.grade === "" ? null : String(req.body.grade).slice(0, 4);
    const termId: string | undefined = typeof req.body.term_id === "string" ? req.body.term_id : undefined;
    if (!["PASSED", "FAILED", "PLANNED"].includes(status)) return res.status(400).json({ error: "สถานะไม่ถูกต้อง" });
    // Removing the timetable foreign key enables editing a genuine historical result,
    // not creating arbitrary/future result terms through this older endpoint.
    if (termId !== undefined && (!/^[12S]\/\d{2}$/.test(termId) ||
      (!db.prepare("SELECT 1 FROM plan_terms WHERE term_id = ?").get(termId) && !courseResults(db, req.user!.id).some(r => r.course_code === courseCode && r.term_id === termId)))) {
      return res.status(400).json({ error: "ไม่พบภาคเรียนของวิชานี้", code: "BAD_RESULT_TERM" });
    }
    const ok = setResult(db, req.user!.id, courseCode, status === "PLANNED" ? null : (status as "PASSED" | "FAILED"), grade, termId);
    if (!ok) return res.status(404).json({ error: "ไม่พบวิชานี้" });
    res.json({ ok: true });
  });

  router.post("/plan/what-if", (req, res) => {
    const userId = req.user!.id;
    const hypothetical = req.body.courses as Array<{ course_code: string; grade: string }>;
    if (!Array.isArray(hypothetical)) return res.status(400).json({ error: "courses must be an array" });

    const scale = getGradeScale(db, userId);
    const current = passedWithGrades(courseResults(db, userId));
    const currentGpa = calculateGpa(current, scale);

    const withHypo = [...current];
    const overrides=courseOverridesForUser(db,userId);
    for (const h of hypothetical) {
      const course = db.prepare("SELECT credits FROM courses WHERE code = ?").get(h.course_code) as { credits: number } | undefined;
      if (course) withHypo.push({ credits: overrides.get(h.course_code)?.credits??course.credits, grade: h.grade });
    }
    const whatIfGpa = calculateGpa(withHypo, scale);

    res.json({
      currentGpa: currentGpa.gpa,
      whatIfGpa: whatIfGpa.gpa,
      currentCredits: currentGpa.totalCredits,
      whatIfCredits: whatIfGpa.totalCredits,
      change: whatIfGpa.gpa != null && currentGpa.gpa != null
        ? Math.round((whatIfGpa.gpa - currentGpa.gpa) * 100) / 100
        : null,
    });
  });

  router.get("/plan/grade-scale", (req, res) => {
    const userId = req.user!.id;
    res.json({ scale: getGradeScale(db, userId) });
  });

  router.put("/plan/grade-scale", (req, res) => {
    const userId = req.user!.id;
    const scale = req.body.scale as GradeScale[];
    if (!Array.isArray(scale)) return res.status(400).json({ error: "scale must be an array" });
    setSetting(db, "grade_scale", JSON.stringify(scale), userId);
    res.json({ ok: true, scale });
  });

  return router;
}
