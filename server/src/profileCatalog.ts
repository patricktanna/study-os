import { Router } from "express";
import { z } from "zod";
import type { DB } from "./db.js";
import { entryYearOf } from "./trailRoutes.js";
import { campusOf, curriculumSupport, isPendingVerificationProgramme, offeringTable, programmeDefinition, profileEntryYear, courseOverridesForUser } from "./curriculum/service.js";
import { getSetting } from "./api.js";
import { parseTerm } from "./trail.js";
import { testingDays } from "./etestingBookings.js";
import type { Campus } from "./curriculum/types.js";
import { curriculumCatalogue } from "./curriculum/catalogue.js";

const profileChange = z.object({
  university_id: z.string().regex(/^[a-z]{2,12}$/).optional(),
  faculty_id: z.string().min(1).max(160).optional(),
  program_id: z.string().min(1).max(160).optional(),
  curriculum_track: z.string().min(1).max(160).nullable().optional(),
  campus: z.enum(["central", "regional"]).optional(),
  entry_year: z.string().max(20).optional(),
  entry_term: z.enum(["1", "2", "S"]).optional(),
  target_years: z.number().finite().positive().optional(),
  finish_onboarding: z.boolean().optional(),
});

type StoredProfile = { program_id: string | null; faculty_id: string | null; entry_year: string | null; entry_term?: string | null; university_id: string | null; curriculum_track: string | null };
type Program = { id: string; faculty_id: string; campus: Campus };

export function entryYearChoices(db: DB) {
  const currentTerm = getSetting(db, "current_term_id", "2/69");
  const currentYear = 2500 + parseTerm(currentTerm).year;
  // RU allows up to 8 academic years for an undergraduate degree (e.g. 2562–2569 in 2/69).
  return { years: Array.from({ length: 8 }, (_, i) => currentYear - i), currentTerm };
}

/** Published catalogues and profile choices; saving a programme never rewrites study records. */
export function createProfileCatalogRouter(db: DB): Router {
  const router = Router();
  router.get("/catalog/entry-years", (_req, res) => res.json(entryYearChoices(db)));
  router.get("/catalog/faculties", (req, res) => {
    const campus = req.query.campus;
    if (campus !== undefined && campus !== "central" && campus !== "regional") {
      return res.status(400).json({ code: "BAD_CAMPUS", error: "เลือกส่วนกลางหรือส่วนภูมิภาค" });
    }
    const rows = campus
      ? db.prepare(`SELECT f.id, f.code, f.name_th, f.name_en FROM faculties f
          WHERE EXISTS (SELECT 1 FROM programs p WHERE p.faculty_id = f.id AND p.campus = ?)
          ORDER BY f.name_th`).all(campus)
      : db.prepare("SELECT id, code, name_th, name_en FROM faculties ORDER BY name_th").all();
    return res.json(rows);
  });

  router.get("/catalog/programs", (req, res) => {
    const campus = req.query.campus;
    const faculty = req.query.faculty_id;
    if (campus !== undefined && campus !== "central" && campus !== "regional") {
      return res.status(400).json({ code: "BAD_CAMPUS", error: "เลือกส่วนกลางหรือส่วนภูมิภาค" });
    }
    if (faculty !== undefined && typeof faculty !== "string") return res.status(400).json({ error: "Invalid faculty_id" });
    const rows = db.prepare(`SELECT p.id, p.faculty_id, p.code, p.name_th, p.name_en, p.degree,
        p.total_credits, p.campus,
        json_extract(cp.definition_json, '$.cohort.entryFrom') AS entry_from,
        json_extract(cp.definition_json, '$.cohort.entryTo') AS entry_to,
        cp.definition_json,
        EXISTS(SELECT 1 FROM program_credit_requirements pcr WHERE pcr.program_id = p.id) AS has_legacy
      FROM programs p LEFT JOIN curriculum_programs cp ON cp.program_id = p.id
      WHERE (? IS NULL OR p.faculty_id = ?) AND (? IS NULL OR p.campus = ?)
      ORDER BY p.rowid`).all(faculty ?? null, faculty ?? null, campus ?? null, campus ?? null);
    return res.json((rows as (Record<string, unknown> & { definition_json: string | null; has_legacy: number })[]).map(({ definition_json, has_legacy, ...programme }) => {
      const definition=definition_json?JSON.parse(definition_json) as import('./curriculum/types.js').CurriculumProgram:null;
      const describe=(version:Omit<NonNullable<typeof definition>,'cohortVariants'>)=>({
        ...(definition && version !== definition && (version.name_th !== definition.name_th || version.name_en !== definition.name_en)
          ? { name_th: version.name_th, name_en: version.name_en }
          : {}),
        entry_from:version.cohort.entryFrom,entry_to:version.cohort.entryTo??null,entry_from_term:version.cohort.entryFromTerm,entry_to_term:version.cohort.entryToTerm,total_credits:version.totalCredits,tracks:version.tracks.map(({id,name_th,name_en})=>({id,name_th,name_en}))
      });
      return {...programme,...(definition?describe(definition):{tracks:[]}),...(!definition && !has_legacy ? { verification_pending: true } : {}),cohort_variants:definition?.cohortVariants?.map(describe)??[]};
    }));
  });

  router.get("/catalog/courses", (req, res) => {
    if (req.query.program_id !== undefined && typeof req.query.program_id !== "string") return res.status(400).json({ error: "Invalid program_id" });
    const profile = db.prepare("SELECT program_id, university_id FROM user_profiles WHERE user_id = ?").get(req.user!.id) as (StoredProfile & { university_id: string | null }) | undefined;
    if (req.query.program_id === undefined && profile?.university_id && profile.university_id !== "ru") return res.json([]);
    const programId = (req.query.program_id as string | undefined) ?? profile?.program_id;
    if (!programId) return res.json([]);
    // Category belongs to a degree requirement, never to the university-wide course row.
    const rows = programmeDefinition(db, programId)
      ? curriculumCatalogue(db, req.user!.id, programId)?.courses ?? []
      : db.prepare(`SELECT c.code, c.name_th, c.name_en, c.credits, pc.category, c.choose_group
          FROM program_courses pc JOIN courses c ON c.code = pc.course_code
          WHERE pc.program_id = ? ORDER BY pc.category, c.code`).all(programId);
    return res.json(rows);
  });

  router.get("/etesting", (req, res) => {
    if (req.query.term_id !== undefined && typeof req.query.term_id !== "string") return res.status(400).json({ error: "Invalid term_id" });
    const userId = req.user!.id;
    const term = (req.query.term_id as string | undefined) ?? "2/69";
    const profile = db.prepare("SELECT program_id, university_id FROM user_profiles WHERE user_id = ?").get(userId) as (StoredProfile & { university_id: string | null }) | undefined;
    if (profile?.university_id && profile.university_id !== "ru") return res.json({ schedule: null, courses: [] });
    const programId = profile?.program_id;
    const campus = campusOf(db, userId);
    const raw = db.prepare("SELECT * FROM etesting_schedule WHERE term_id = ?").get(term) as
      { exam_start: string; exam_end: string; central_closed: string | null; regional_dates: string | null } | undefined;
    const dates = raw ? testingDays(raw, campus) : [];
    const schedule = raw ? { ...raw, campus, exam_start: dates[0] ?? null, exam_end: dates.at(-1) ?? null,
      exam_dates: dates, ...(campus === "regional" ? { central_closed: "[]" } : {}) } : null;
    const versioned = programId ? programmeDefinition(db, programId) : null;
    const pendingProgramme = programId ? isPendingVerificationProgramme(db, programId) : false;
    // Other-faculty minor/free courses are legitimate candidates. Offering availability comes
    // from the selected campus; actual registration is checked by the registration endpoint.
    const courses = versioned || pendingProgramme || campus === "regional"
      ? db.prepare(`SELECT ec.course_code, ec.fee_central, ec.fee_regional, ec.has_essay,
          c.name_th, COALESCE(c.name_en, o.name_en) AS name_en, COALESCE(c.credits, o.credits) AS credits
        FROM etesting_courses ec JOIN ${offeringTable(campus)} o ON o.term_id = ec.term_id AND o.course_code = ec.course_code
        LEFT JOIN courses c ON c.code = ec.course_code WHERE ec.term_id = ? ORDER BY ec.course_code`).all(term)
      : programId
        ? db.prepare(`SELECT ec.course_code, ec.fee_central, ec.fee_regional, ec.has_essay, c.name_th, c.name_en, c.credits
            FROM etesting_courses ec LEFT JOIN courses c ON c.code = ec.course_code
            INNER JOIN program_courses pc ON pc.course_code = ec.course_code AND pc.program_id = ?
            WHERE ec.term_id = ? ORDER BY ec.course_code`).all(programId, term)
        : db.prepare(`SELECT ec.course_code, ec.fee_central, ec.fee_regional, ec.has_essay, c.name_th, c.name_en, c.credits
            FROM etesting_courses ec LEFT JOIN courses c ON c.code = ec.course_code
            WHERE ec.term_id = ? ORDER BY ec.course_code`).all(term);
    const overrides=courseOverridesForUser(db,userId);
    return res.json({ schedule, courses:(courses as {course_code:string}[]).map(course=>({...course,...overrides.get(course.course_code)})), campus });
  });

  router.get("/profile", (req, res) => {
    const userId = req.user!.id;
    const profile = db.prepare(`SELECT up.*, p.name_th AS program_name, p.name_en AS program_name_en,
        p.degree, COALESCE(p.campus, 'central') AS campus,
        f.name_th AS faculty_name, f.name_en AS faculty_name_en
      FROM user_profiles up LEFT JOIN programs p ON p.id = up.program_id
      LEFT JOIN faculties f ON f.id = up.faculty_id WHERE up.user_id = ?`).get(userId) as (StoredProfile & { program_name?: string | null; program_name_en?: string | null }) | undefined;
    if (!profile) return res.json({ user_id: userId, campus: "central" });
    const support = curriculumSupport(db, profile);
    const cohortDef = profile.program_id && support.status === "verified"
      ? programmeDefinition(db, profile.program_id, profileEntryYear(profile), profile.entry_term)
      : null;
    return res.json({
      ...profile,
      ...(cohortDef ? { program_name: cohortDef.name_th, program_name_en: cohortDef.name_en } : {}),
      curriculum_support: support,
    });
  });

  router.put("/profile", (req, res) => {
    const parsed = profileChange.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ code: "BAD_PROFILE", error: "ข้อมูลการศึกษาไม่ถูกต้อง" });
    const body = parsed.data;
    const userId = req.user!.id;
    const previous = db.prepare("SELECT program_id, faculty_id, entry_year, entry_term, university_id, curriculum_track FROM user_profiles WHERE user_id = ?").get(userId) as StoredProfile | undefined;
    if (!previous) return res.status(404).json({ error: "Profile not found" });
    const programId = body.program_id ?? previous.program_id;
    const program = programId ? db.prepare("SELECT id, faculty_id, campus FROM programs WHERE id = ?").get(programId) as Program | undefined : undefined;
    if (programId && !program) return res.status(400).json({ code: "BAD_PROGRAMME", error: "ไม่พบหลักสูตรที่เลือก" });
    if (program && body.faculty_id !== undefined && body.faculty_id !== program.faculty_id) {
      return res.status(400).json({ code: "PROGRAMME_FACULTY_MISMATCH", error: "หลักสูตรไม่อยู่ในคณะที่เลือก" });
    }
    if (program && body.campus !== undefined && body.campus !== program.campus) {
      return res.status(400).json({ code: "PROGRAMME_CAMPUS_MISMATCH", error: "หลักสูตรไม่อยู่ในส่วนกลางหรือส่วนภูมิภาคที่เลือก" });
    }
    if (body.faculty_id && !db.prepare("SELECT 1 FROM faculties WHERE id = ?").get(body.faculty_id)) {
      return res.status(400).json({ code: "BAD_FACULTY", error: "ไม่พบคณะที่เลือก" });
    }
    const university = body.university_id ?? previous.university_id;
    const ruProfile = !university || university === "ru";
    const suppliedEntry = body.entry_year === undefined || body.entry_year.trim() === "" ? null : entryYearOf(body.entry_year);
    if (body.entry_year !== undefined && !suppliedEntry && (ruProfile || body.entry_year.trim() !== "")) return res.status(400).json({ code: "BAD_ENTRY_YEAR", error: "ระบุปีที่เข้าศึกษาจริง" });
    const entry = suppliedEntry ?? entryYearOf(previous.entry_year);
    const choices = entryYearChoices(db);
    // Existing older profiles remain editable without changing the student's actual entry year.
    const retainsOlderYear = entry !== null && entry === entryYearOf(previous.entry_year) && 2500 + Number(entry) < choices.years.at(-1)!;
    if (ruProfile && entry !== null && !retainsOlderYear && !choices.years.includes(2500 + Number(entry))) {
      return res.status(400).json({ code: "ENTRY_YEAR_OUT_OF_RANGE", error: `เลือกปีที่เข้าศึกษาตั้งแต่ ${choices.years.at(-1)} ถึง ${choices.years[0]}`, ...choices });
    }
    if ((body.finish_onboarding ?? true) && programId && ruProfile && entry === null) {
      return res.status(400).json({ code: "BAD_ENTRY_YEAR", error: "ระบุปีที่เข้าศึกษาจริงก่อนเริ่มใช้งาน" });
    }
    const changed = programId !== previous.program_id;
    const entryTerm = body.entry_term ?? previous.entry_term ?? '1';
    const support = curriculumSupport(db, { program_id: programId, university_id: university, entry_year: entry, entry_term: entryTerm });
    const definition = programId ? programmeDefinition(db, programId, profileEntryYear({entry_year:entry}), entryTerm) : null;
    const applicable = ruProfile && support.status === 'verified';
    if (body.curriculum_track && (!applicable || !definition?.tracks.some(track => track.id === body.curriculum_track))) {
      return res.status(400).json({ code: applicable ? 'BAD_TRACK' : 'UNSUPPORTED_COHORT', error: applicable ? 'แผนการเรียนไม่อยู่ในหลักสูตรที่เลือก' : 'ยังไม่ได้ตรวจสอบแผนการเรียนสำหรับปีที่คุณเข้าศึกษา บันทึกปีที่เข้าจริงและประวัติวิชาที่ผ่านได้โดยไม่ต้องเลือกแผน' });
    }
    const track = applicable ? (body.curriculum_track !== undefined ? body.curriculum_track : changed ? null : previous.curriculum_track) : null;
    const validTrack = definition?.tracks.some(option => option.id === track) ? track : null;
    if ((body.finish_onboarding ?? true) && applicable && definition!.tracks.length > 1 && !validTrack) {
      return res.status(400).json({ code: 'TRACK_REQUIRED', error: 'เลือกวิชาเอก / แผนการเรียนก่อนเริ่มใช้งาน' });
    }
    const previousDefinition = previous.program_id ? programmeDefinition(db, previous.program_id, profileEntryYear(previous), previous.entry_term) : null;
    const termChangedRules = entryTerm !== (previous.entry_term ?? '1') && (
      JSON.stringify(previousDefinition?.cohort) !== JSON.stringify(definition?.cohort) || curriculumSupport(db, previous).status !== support.status
    );
    const curriculumChanged = changed || validTrack !== previous.curriculum_track || entry !== entryYearOf(previous.entry_year) || termChangedRules;
    db.prepare(`UPDATE user_profiles SET
        university_id = COALESCE(?, university_id), faculty_id = COALESCE(?, faculty_id),
        program_id = COALESCE(?, program_id), entry_year = COALESCE(?, entry_year),
        entry_term = COALESCE(?, entry_term), target_years = COALESCE(?, target_years),
        onboarded = CASE WHEN ? THEN 1 ELSE onboarded END,
        curriculum_track = ?,
        curriculum_selections = CASE WHEN ? THEN '{}' ELSE curriculum_selections END,
        curriculum_approvals = CASE WHEN ? THEN '[]' ELSE curriculum_approvals END,
        curriculum_preferences = CASE WHEN ? THEN '[]' ELSE curriculum_preferences END
      WHERE user_id = ?`).run(body.university_id ?? null, program?.faculty_id ?? body.faculty_id ?? null,
        body.program_id ?? null, suppliedEntry, body.entry_term ?? null, body.target_years ?? null, Number(body.finish_onboarding ?? true),
        validTrack, Number(curriculumChanged), Number(curriculumChanged), Number(curriculumChanged), userId);
    return res.json({ ok: true, curriculum_track: validTrack, curriculum_support: support });
  });
  return router;
}
