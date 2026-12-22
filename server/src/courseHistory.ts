/** Editable past passes share the results ledger used by grades and both planners. */
import { createHash } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import type { DB } from "./db.js";
import { currentTermId } from "./api.js";
import { courseResults, passedCourses, resultRecords, type CourseResult } from "./results.js";
import { parseTerm, termIndex, type TermKind } from "./trail.js";
import { curriculumState } from "./curriculum/service.js";
import { allowedCodes } from "./curriculum/requirements.js";
import { LEGACY_BBA_PRE2565_SUBSTITUTIONS, shouldDrop2565Course } from "./legacyPre2565.js";
import { allEquivalentCodes } from "./courseEquivalencies.js";

export type HistoryEntry = { code: string; term_id: string | null };
type Profile = { university_id: string | null; program_id: string | null; entry_year: string | null; entry_term: string | null; curriculum_track: string | null; curriculum_selections: string };
type HistoryCourse = { code: string; name_th: string; name_en: string | null; credits: number; category: string; required: boolean; planYear: number | null; inProgramme: boolean };
const termPattern = /^[12S]\/\d{2}$/;
const before = (term: string | null, now: string) => term === null || (termPattern.test(term) && termIndex(term) < termIndex(now));

const hasCreditTransfersTable = (db: DB) =>
  !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='credit_transfers'").get();

function state(db: DB, userId: string) {
  const profile = db.prepare("SELECT university_id, program_id, entry_year, entry_term, curriculum_track, curriculum_selections FROM user_profiles WHERE user_id = ?").get(userId) as Profile | undefined;
  const currentTerm = currentTermId(db);
  const records = resultRecords(db, userId);
  const transferredSet = hasCreditTransfersTable(db)
    ? new Set((db.prepare("SELECT course_code FROM credit_transfers WHERE user_id = ?").all(userId) as { course_code: string }[]).map(r => r.course_code))
    : new Set<string>();
  const results = courseResults(db, userId).filter(r => r.status === "PASSED");
  const locked = new Set(results.filter(r => !transferredSet.has(r.course_code) && !before(r.term_id, currentTerm)).map(r => r.course_code));
  const transferred = results.filter(r => transferredSet.has(r.course_code));
  const editable = results.filter(r => !locked.has(r.course_code) && !transferredSet.has(r.course_code) && before(r.term_id, currentTerm));
  const revision = createHash("sha256").update(JSON.stringify({ userId, profile, currentTerm, records, transferred: [...transferredSet].sort() })).digest("hex");
  return { profile, currentTerm, records, editable, locked, transferred, transferredSet, results, revision };
}

function summarize(editable: CourseResult[], transferred: CourseResult[] = []) {
  const all = [...editable, ...transferred];
  const groups = new Map<string | null, { term_id: string | null; count: number; credits: number }>();
  for (const row of editable) {
    const group = groups.get(row.term_id) ?? { term_id: row.term_id, count: 0, credits: 0 };
    group.count++; group.credits += row.credits; groups.set(row.term_id, group);
  }
  return {
    count: all.length,
    credits: all.reduce((n, r) => n + r.credits, 0),
    undatedCount: editable.filter(r => r.term_id === null).length,
    ...(transferred.length ? { transferredCount: transferred.length, transferredCredits: transferred.reduce((n, r) => n + r.credits, 0) } : {}),
    terms: [...groups.values()].sort((a, b) => (a.term_id === null ? Infinity : termIndex(a.term_id)) - (b.term_id === null ? Infinity : termIndex(b.term_id))),
  };
}
export function courseHistorySummary(db: DB, userId: string) {
  const history = state(db, userId);
  return { ...summarize(history.editable, history.transferred), entryYear: entryYear(history.profile?.entry_year),
    entryTerm: history.profile?.entry_term ?? '1', currentTerm: history.currentTerm };
}

export function lockedPassedCourseCodes(db: DB, userId: string): string[] {
  return [...state(db, userId).locked].sort();
}

function entryYear(raw: string | null | undefined): number | null {
  const s = String(raw ?? "").trim().replace(/[๐-๙]/g, d => String(d.charCodeAt(0) - 0x0e50));
  if (/^\d{2}$/.test(s)) return 2500 + Number(s);
  if (/^25\d{2}$/.test(s)) return Number(s);
  if (/^20\d{2}$/.test(s)) return Number(s) + 543;
  return null;
}

/** Suggestions come from the chosen degree; the searchable catalogue is never offering-gated. */
function courses(db: DB, userId: string, profile: Profile | undefined): HistoryCourse[] {
  const rows = db.prepare("SELECT code, name_th, name_en, credits FROM courses ORDER BY code").all() as Array<Pick<HistoryCourse, "code" | "name_th" | "name_en" | "credits">>;
  const suggested = new Map<string, Pick<HistoryCourse, "category" | "required" | "planYear">>();
  const curriculum = curriculumState(db, userId);
  if (curriculum) {
    // Free electives can draw from the whole catalogue; that does not make all of it a
    // programme recommendation. Keep zero-credit requirements and selected minors.
    const leaves = [...(curriculum.cohortSupported ? curriculum.resolved?.leaves ?? [] : [])].filter(r => r.category !== "FREE").sort((a, b) => Number(b.kind === "required") - Number(a.kind === "required"));
    for (const requirement of leaves) for (const code of allowedCodes(requirement, curriculum.courses)) {
      if (!suggested.has(code)) suggested.set(code, { category: requirement.category, required: requirement.kind === "required", planYear: curriculum.track?.plan.find(p => p.code === code)?.year ?? null });
    }
  } else if (profile?.program_id) {
    const programme = db.prepare("SELECT pc.course_code, pc.category, pc.plan_year, CASE WHEN pc.category = 'GE' THEN c.choose_group END AS choice_group FROM program_courses pc JOIN courses c ON c.code = pc.course_code WHERE pc.program_id = ?").all(profile.program_id) as { course_code: string; category: string; plan_year: number | null; choice_group: string | null }[];
    const choose = new Map((db.prepare("SELECT id, choose FROM course_groups").all() as { id: string; choose: number }[]).map(r => [r.id, r.choose]));
    const sizes = new Map<string, number>();
    for (const row of programme) if (row.choice_group) sizes.set(row.choice_group, (sizes.get(row.choice_group) ?? 0) + 1);
    const parsedYear = entryYear(profile.entry_year);
    const twoDigitYear = parsedYear === null ? null : parsedYear % 100;
    const touched = new Set(passedCourses(db, userId));
    for (const row of programme) {
      if (row.category === "FREE") continue;
      if (shouldDrop2565Course(profile.program_id, twoDigitYear, row.course_code, row.category, touched)) continue;
      suggested.set(row.course_code, { category: row.category, planYear: row.plan_year, required: !row.choice_group || (choose.get(row.choice_group) ?? 1) >= (sizes.get(row.choice_group) ?? 1) });
    }
    if (twoDigitYear !== null && twoDigitYear <= 64) {
      for (const item of LEGACY_BBA_PRE2565_SUBSTITUTIONS[profile.program_id]?.addPre2565 ?? []) {
        if (!suggested.has(item.code)) suggested.set(item.code, { category: item.category, planYear: null, required: item.category !== "MAJOR_ELEC" });
      }
    }
  }
  return rows.map(row => {
    const eq = allEquivalentCodes(row.code);
    return { ...row, ...(curriculum?.courses.get(row.code) ?? {}), ...(suggested.get(row.code) ?? { category: "OTHER", required: false, planYear: null }), inProgramme: suggested.has(row.code), ...(eq.length > 0 ? { equivalent_codes: eq } : {}) };
  });
}

export function courseHistory(db: DB, userId: string) {
  const s = state(db, userId);
  const now = parseTerm(s.currentTerm);
  const terms = new Map<string, { id: string; academicYear: number; term: TermKind }>();
  for (let year = now.year - 7; year <= now.year; year++) for (const term of ["1", "2", "S"] as const) {
    const id = `${term}/${String(year).padStart(2, "0")}`;
    if (termIndex(id) < termIndex(s.currentTerm)) terms.set(id, { id, academicYear: 2500 + year, term });
  }
  for (const row of s.editable) if (row.term_id && !terms.has(row.term_id)) {
    const parsed = parseTerm(row.term_id); terms.set(row.term_id, { id: row.term_id, academicYear: 2500 + parsed.year, term: parsed.kind });
  }
  return {
    courses: courses(db, userId, s.profile), entries: s.editable.map(r => ({ code: r.course_code, term_id: r.term_id })).sort((a, b) => a.code.localeCompare(b.code)),
    lockedEntries: s.results.filter(r => s.locked.has(r.course_code)).map(r => ({ code: r.course_code, term_id: r.term_id! })),
    transferredEntries: s.transferred.map(r => ({ code: r.course_code, term_id: r.term_id })).sort((a, b) => a.code.localeCompare(b.code)),
    currentTerm: s.currentTerm, entryYear: entryYear(s.profile?.entry_year), entryTerm: s.profile?.entry_term ?? "1",
    terms: [...terms.values()].sort((a, b) => termIndex(a.id) - termIndex(b.id)), revision: s.revision, summary: summarize(s.editable, s.transferred),
  };
}

const bodySchema = z.object({
  entries: z.array(z.object({ code: z.string().min(1).max(32), term_id: z.string().regex(termPattern).nullable() }).strict()).max(5000),
  revision: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
export class HistoryError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
const bad = (code: string, message: string): never => { throw new HistoryError(400, code, message); };
const requireRu = (profile: Profile | undefined) => { if (profile?.university_id !== "ru") throw new HistoryError(403, "RU_REQUIRED", "เลือกมหาวิทยาลัยรามคำแหงก่อนบันทึกประวัติวิชา"); };

/** A single checked replacement; unchanged source rows and every failed attempt stay intact. */
export function saveCourseHistory(db: DB, userId: string, body: unknown) {
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) bad("BAD_HISTORY", "รายการวิชาหรือภาคเรียนไม่ถูกต้อง");
  const { entries, revision } = parsed.data!;
  db.transaction(() => {
    const s = state(db, userId); requireRu(s.profile);
    if (revision !== s.revision) throw new HistoryError(409, "HISTORY_CHANGED", "ประวัติมีการเปลี่ยนแปลง กรุณาโหลดใหม่ก่อนบันทึก");
    const originals = new Map(s.editable.map(r => [r.course_code, r]));
    const known = new Set((db.prepare("SELECT code FROM courses").all() as { code: string }[]).map(r => r.code));
    const wanted = new Map<string, HistoryEntry>();
    const floor = (parseTerm(s.currentTerm).year - 7) * 3;
    for (const entry of entries) {
      if (wanted.has(entry.code)) bad("DUPLICATE_COURSE", "บันทึกแต่ละวิชาได้เพียงครั้งเดียว");
      if (!known.has(entry.code)) bad("UNKNOWN_COURSE", "ไม่พบรหัสวิชานี้ในรายการ");
      if (s.locked.has(entry.code) || s.transferredSet.has(entry.code)) bad("PROTECTED_RESULT", "แก้ไขวิชาที่เทียบโอนได้ในส่วนเทียบโอนหน่วยกิต หรือผลภาคปัจจุบันในหน้าผลการเรียน");
      if (!before(entry.term_id, s.currentTerm)) bad("NOT_PAST_TERM", "เลือกภาคเรียนที่ผ่านมาแล้ว");
      // Pre-degree passes within the 8-year window (matching RU's 8-year study limit) are valid
      // student history. Older saved records remain editable/removable, but cannot become a new old-term claim.
      if (entry.term_id && termIndex(entry.term_id) < floor && originals.get(entry.code)?.term_id !== entry.term_id) bad("TERM_OUT_OF_RANGE", "เลือกภาคเรียนภายในแปดปีย้อนหลัง หรือคงภาคเรียนเดิมของวิชานี้");
      wanted.set(entry.code, entry);
    }
    const removeEarlier = (code: string) => {
      const historical = s.records.passed_courses.find(r => r.course_code === code);
      if (historical && before(historical.term_id as string | null, s.currentTerm)) db.prepare("DELETE FROM passed_courses WHERE user_id = ? AND course_code = ?").run(userId, code);
      for (const row of s.records.enrollments) if (row.course_code === code && row.status === "PASSED" && before(row.term_id as string, s.currentTerm)) {
        db.prepare("DELETE FROM enrollments WHERE user_id = ? AND course_code = ? AND term_id = ? AND status = 'PASSED'").run(userId, code, row.term_id);
      }
    };
    for (const [code, original] of originals) {
      const next = wanted.get(code);
      if (next && next.term_id === original.term_id) continue;
      removeEarlier(code);
      if (next) db.prepare("INSERT INTO passed_courses (user_id, course_code, term_id, grade) VALUES (?, ?, ?, ?)").run(userId, code, next.term_id, original.grade);
    }
    for (const entry of entries) if (!originals.has(entry.code)) {
      db.prepare("INSERT INTO passed_courses (user_id, course_code, term_id, grade) VALUES (?, ?, ?, NULL)").run(userId, entry.code, entry.term_id);
    }
  }).immediate();
  return courseHistory(db, userId);
}

export function createCourseHistoryRouter(db: DB): Router {
  const router = Router();
  router.use((req, res, next) => {
    try { requireRu(state(db, req.user!.id).profile); next(); }
    catch (error) { if (error instanceof HistoryError) return res.status(error.status).json({ error: error.message, code: error.code }); next(error); }
  });
  router.get("/summary", (req, res) => res.json(courseHistorySummary(db, req.user!.id)));
  router.get("/", (req, res) => res.json(courseHistory(db, req.user!.id)));
  router.put("/", (req, res, next) => {
    try { res.json(saveCourseHistory(db, req.user!.id, req.body)); }
    catch (error) { if (error instanceof HistoryError) return res.status(error.status).json({ error: error.message, code: error.code }); next(error); }
  });
  return router;
}
