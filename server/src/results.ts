/**
 * The one record of how a student's courses went: passed, failed, and with what grade.
 *
 * It lives in two tables, by what is known about the course:
 *   - `enrollments`     a course taken in a term the app knows about (she chose it for that term)
 *   - `passed_courses`  a historical pass, with an optional academic term and grade
 * Everything that reads or writes a result goes through this file, so the trail planner, the
 * grades page, the "courses passed" list and the new-term question always agree.
 */
import type { DB } from "./db.js";
import { creditExemptionsByCategory, curriculumState, courseOverridesForUser, profileEntryYear } from "./curriculum/service.js";
import { allocate } from "./curriculum/requirements.js";
import { allocateTrailCredits, termIndex, type Category } from "./trail.js";
import { classifyPre2565LegacyCourse, LEGACY_BBA_33_GE_PROGRAMS, LEGACY_BBA_GE_CODES } from "./legacyPre2565.js";
import { loadLegacyAllocationBase } from "./legacyAllocation.js";

export type ResultStatus = "PASSED" | "FAILED";
export type CourseResult = { course_code: string; term_id: string | null; status: ResultStatus; grade: string | null; credits: number };

const hasCreditTransfersTable = (db: DB) =>
  !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='credit_transfers'").get();

/** Every course with a result. A course passed in a term is listed once, with that term. */
export function courseResults(db: DB, userId: string): CourseResult[] {
  const inTerm = db.prepare(
    `SELECT e.course_code, e.term_id, e.status, e.grade, c.credits
     FROM enrollments e JOIN courses c ON c.code = e.course_code
     WHERE e.user_id = ? AND e.status IN ('PASSED', 'FAILED')`,
  ).all(userId) as CourseResult[];
  const earlier = db.prepare(
    `SELECT p.course_code, p.term_id, 'PASSED' AS status, p.grade, c.credits
     FROM passed_courses p JOIN courses c ON c.code = p.course_code WHERE p.user_id = ?`,
  ).all(userId) as CourseResult[];
  const transfers = hasCreditTransfersTable(db)
    ? (db.prepare(
        `SELECT t.course_code, t.approved_term_id AS term_id, 'PASSED' AS status,
                CASE WHEN t.counts_in_gpa = 1 THEN t.grade ELSE NULL END AS grade, c.credits
         FROM credit_transfers t JOIN courses c ON c.code = t.course_code WHERE t.user_id = ?`,
      ).all(userId) as CourseResult[])
    : [];
  // Every failed attempt stays visible. One exact course code earns credit/GPA only once,
  // including legacy duplicates across enrollments, passed_courses and credit_transfers.
  // Prefer an enrollment or passed_courses pass first, then fall back to credit_transfers.
  const order = (r: CourseResult) => r.term_id ? termIndex(r.term_id) : -1;
  const passes = new Map<string, CourseResult>();
  for (const row of [...inTerm, ...earlier].filter(r => r.status === "PASSED").sort((a, b) => order(b) - order(a))) {
    if (!passes.has(row.course_code)) passes.set(row.course_code, row);
  }
  for (const row of transfers) {
    if (!passes.has(row.course_code)) passes.set(row.course_code, row);
  }
  const overrides=courseOverridesForUser(db,userId);
  return [...inTerm.filter(r => r.status === "FAILED"), ...passes.values()].map(row=>({...row,credits:overrides.get(row.course_code)?.credits??row.credits}));
}

/** The saved plan uses the same entry-year course credits as the results ledger. */
export function plannedCredits(db: DB, userId: string): number {
  const overrides = courseOverridesForUser(db, userId);
  const rows = db.prepare(`SELECT pi.course_code, COALESCE(c.credits, 3) AS credits
    FROM plan_items pi LEFT JOIN courses c ON c.code = pi.course_code WHERE pi.user_id = ?`)
    .all(userId) as { course_code: string | null; credits: number }[];
  return rows.reduce((total, row) => total + (row.course_code ? overrides.get(row.course_code)?.credits ?? row.credits : row.credits), 0);
}

/** The courses the student has passed. */
export function passedCourses(db: DB, userId: string): string[] {
  return [...new Set(courseResults(db, userId).filter((r) => r.status === "PASSED").map((r) => r.course_code))];
}

/** The term the student took (chose) a course in: the latest, if she has taken it more than once. */
function termTaken(db: DB, userId: string, courseCode: string): string | null {
  return (db.prepare(
    `SELECT pi.term_id FROM plan_items pi JOIN plan_terms t ON t.term_id = pi.term_id
     WHERE pi.course_code = ? AND pi.user_id = ? ORDER BY t.ord DESC LIMIT 1`,
  ).get(courseCode, userId) as { term_id: string } | undefined)?.term_id ?? null;
}

/**
 * Record how a course went in a term, or clear that (`null`: not taken yet, or still being taken).
 * `termId` is the term it was taken in; left out, a saved history term stays attached, otherwise
 * it is the latest term she chose the course for (or undated if she never chose it in the app).
 * `grade` undefined keeps the grade already recorded. An earlier term's result is left alone, so
 * a course failed once and passed later keeps both. Returns false for a course that does not exist.
 */
export function setResult(db: DB, userId: string, courseCode: string, status: ResultStatus | null, grade?: string | null, termId?: string | null): boolean {
  if (!db.prepare("SELECT 1 FROM courses WHERE code = ?").get(courseCode)) return false;
  const historical = db.prepare("SELECT term_id, grade FROM passed_courses WHERE user_id = ? AND course_code = ?").get(userId, courseCode) as { term_id: string | null; grade: string | null } | undefined;
  // Editing the grade of a historical pass must not silently move it to a planned term.
  const term = termId !== undefined ? termId : historical ? historical.term_id : termTaken(db, userId, courseCode);
  if (term !== null && !/^[12S]\/\d{2}$/.test(term)) return false;
  db.transaction(() => {
    // Read the attempt being edited, not the deduplicated earned-credit view: a later
    // passing attempt can hide this older grade there, but must not erase it here.
    const existingAttempt = term ? db.prepare("SELECT grade FROM enrollments WHERE user_id = ? AND course_code = ? AND term_id = ? AND status = 'PASSED'").get(userId, courseCode, term) as { grade: string | null } | undefined : undefined;
    const existingGrade = existingAttempt ? existingAttempt.grade : historical && (historical.term_id === term || historical.term_id === null) ? historical.grade : null;
    const keep = grade === undefined ? existingGrade : grade;
    if (historical && historical.term_id === term && status === "PASSED" && !db.prepare("SELECT 1 FROM enrollments WHERE user_id = ? AND course_code = ? AND term_id = ? AND status = 'PASSED'").get(userId, courseCode, term)) {
      db.prepare("UPDATE passed_courses SET grade = ? WHERE user_id = ? AND course_code = ?").run(keep, userId, courseCode);
      return;
    }
    // An undated legacy pass can be reconciled with a newly specified attempt. A dated
    // pass belongs to its own term: changing a different failed/planned attempt must
    // not remove those earned credits or that grade.
    if (term === null || historical?.term_id == null || historical.term_id === term) {
      db.prepare("DELETE FROM passed_courses WHERE user_id = ? AND course_code = ?").run(userId, courseCode);
    }
    if (term) {
      db.prepare("DELETE FROM enrollments WHERE user_id = ? AND course_code = ? AND term_id = ?").run(userId, courseCode, term);
      if (status) {
        db.prepare("INSERT INTO enrollments (user_id, course_code, term_id, status, grade) VALUES (?, ?, ?, ?, ?)")
          .run(userId, courseCode, term, status, status === "PASSED" ? keep : null);
      }
    } else if (status === "PASSED") {
      db.prepare("INSERT INTO passed_courses (user_id, course_code, grade) VALUES (?, ?, ?)").run(userId, courseCode, keep);
    }
  })();
  return true;
}

/**
 * Make the passed courses exactly this list (the "courses passed" tick list). A course newly
 * ticked is passed with no grade yet; one already passed keeps its grade; one unticked is no
 * longer passed in any term.
 */
export function setPassedList(db: DB, userId: string, codes: string[]): void {
  const wanted = new Set(codes);
  const now = new Set(passedCourses(db, userId));
  const transferred = hasCreditTransfersTable(db)
    ? new Set((db.prepare("SELECT course_code FROM credit_transfers WHERE user_id = ?").all(userId) as { course_code: string }[]).map((r) => r.course_code))
    : new Set<string>();
  db.transaction(() => {
    for (const c of now) {
      if (wanted.has(c) || transferred.has(c)) continue;
      db.prepare("DELETE FROM enrollments WHERE user_id = ? AND course_code = ? AND status = 'PASSED'").run(userId, c);
      db.prepare("DELETE FROM passed_courses WHERE user_id = ? AND course_code = ?").run(userId, c);
    }
    for (const c of wanted) if (!now.has(c)) setResult(db, userId, c, "PASSED");
  })();
}

/** Credits passed in each part of the student's curriculum. A course outside her major's lists counts as a free elective. */
export function passedCreditsByCategory(db: DB, userId: string): Record<string, number> {
  const curriculum = curriculumState(db, userId);
  if (curriculum) {
    if (!curriculum.resolved || !curriculum.cohortSupported) return {};
    const regional = curriculum.programme.campus === "regional" ? new Set((db.prepare("SELECT DISTINCT course_code FROM regional_term_offerings").all() as { course_code: string }[]).map(r => r.course_code)) : undefined;
    const progress = allocate(curriculum.resolved, new Set(passedCourses(db, userId)), curriculum.courses, regional, creditExemptionsByCategory(db, userId));
    const categories: Record<string, number> = {};
    for (const group of progress.groups) categories[group.category] = (categories[group.category] ?? 0) + group.earned;
    return categories;
  }
  const legacyBase = loadLegacyAllocationBase(db, userId, { passed: passedCourses(db, userId), current: [] });
  if (legacyBase) {
    const allocation = allocateTrailCredits(legacyBase);
    const categories: Record<string, number> = {};
    for (const cat of ["GE", "CORE", "MAJOR_REQ", "MAJOR_ELEC", "FREE"] as Category[]) {
      const total = allocation.byCategory[cat].passed + (legacyBase.appliedExemptions[cat] ?? 0);
      if (total > 0) categories[cat] = total;
    }
    return categories;
  }
  const profile = db.prepare("SELECT program_id, entry_year FROM user_profiles WHERE user_id = ?").get(userId) as { program_id: string | null; entry_year: string | null } | undefined;
  const programId = profile?.program_id ?? null;
  const entryYear = profile ? profileEntryYear({ entry_year: profile.entry_year }) : null;
  const categoryOf = db.prepare("SELECT category FROM program_courses WHERE program_id = ? AND course_code = ?");
  const majorPrefixes = programId && entryYear !== null && entryYear <= 2564
    ? new Set(
        (db.prepare("SELECT course_code FROM program_courses WHERE program_id = ? AND category IN ('MAJOR_REQ', 'MAJOR_ELEC')").all(programId) as { course_code: string }[])
          .map((row) => row.course_code.slice(0, 3)),
      )
    : new Set<string>();
  const out: Record<string, number> = {};
  const seen = new Set<string>();
  const hasExplicitGe = Boolean(programId && LEGACY_BBA_GE_CODES[programId]);
  const geCap = programId && LEGACY_BBA_33_GE_PROGRAMS.has(programId) ? 33 : 30;
  for (const r of courseResults(db, userId)) {
    if (r.status !== "PASSED" || seen.has(r.course_code)) continue;
    seen.add(r.course_code);
    const direct = (categoryOf.get(programId, r.course_code) as { category: string } | undefined)?.category;
    let legacy = !direct && programId && entryYear !== null && entryYear <= 2564
      ? classifyPre2565LegacyCourse(programId, r.course_code, majorPrefixes)
      : null;
    if (legacy === "GE" && !hasExplicitGe && (out.GE ?? 0) + r.credits > geCap) {
      legacy = null;
    }
    const category = direct ?? legacy ?? "FREE";
    out[category] = (out[category] ?? 0) + r.credits;
  }
  for (const [category, credits] of Object.entries(creditExemptionsByCategory(db, userId))) {
    out[category] = (out[category] ?? 0) + credits;
  }
  return out;
}

/** Reset of the account (accountReset.ts): every result she recorded, in a term or before the app, is gone. */
export function clearResults(db: DB, userId: string): void {
  db.prepare("DELETE FROM enrollments WHERE user_id = ?").run(userId);
  db.prepare("DELETE FROM passed_courses WHERE user_id = ?").run(userId);
}

/**
 * Her results exactly as stored, both tables and every column, for a full copy of her data
 * (accountExport.ts; privacy policy section 7). Read here because only this file reads them.
 */
export function resultRecords(db: DB, userId: string): { enrollments: Record<string, unknown>[]; passed_courses: Record<string, unknown>[] } {
  return {
    enrollments: db.prepare("SELECT * FROM enrollments WHERE user_id = ? ORDER BY term_id, course_code").all(userId) as Record<string, unknown>[],
    passed_courses: db.prepare("SELECT * FROM passed_courses WHERE user_id = ? ORDER BY course_code").all(userId) as Record<string, unknown>[],
  };
}
