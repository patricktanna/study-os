/**
 * Dedicated credit transfers and category-level / block credit exemptions (การเทียบโอนหน่วยกิต).
 *
 * Follows official RU credit-transfer rules (e.g. rule 8.6):
 * - Credits transferred from another institution (`transfer_type = 'external'`) are excluded from
 *   cumulative GPA by default (`counts_in_gpa = 0`), while keeping any reference grade on the
 *   transfer record itself (`passed_courses.grade` stays NULL).
 * - RU-internal transfers (`transfer_type = 'internal'`) may retain grades in cumulative GPA when
 *   explicitly marked `counts_in_gpa = 1`.
 * - Category-level / block exemptions (`credit_exemptions`) credit unfilled requirements in that
 *   category (e.g. GE or FREE) in the degree allocator without inventing prerequisite course passes.
 */
import { Router } from "express";
import { z } from "zod";
import type { DB } from "./db.js";
import { courseOverridesForUser, programmeDefinition } from "./curriculum/service.js";
import { resolveRequirements } from "./curriculum/requirements.js";
import { courseResults } from "./results.js";
import { allEquivalentCodes } from "./courseEquivalencies.js";

export const EXEMPTION_CATEGORIES = [
  "GE", "CORE", "PROFESSIONAL", "MAJOR_REQ", "MAJOR_ELEC", "MINOR", "FACULTY_ELEC", "FREE",
] as const;
export type ExemptionCategory = (typeof EXEMPTION_CATEGORIES)[number];

export type CreditTransferRecord = {
  id: number;
  course_code: string;
  name_th: string;
  name_en: string | null;
  credits: number;
  source_institution: string | null;
  source_course_code: string | null;
  transfer_type: "external" | "internal";
  counts_in_gpa: boolean;
  grade: string | null;
  approved_term_id: string | null;
  note: string | null;
};

export type CreditExemptionRecord = {
  id: number;
  category: ExemptionCategory;
  credits: number;
  source_institution: string | null;
  note: string | null;
};

const termPattern = /^[12S]\/\d{2}$/;
const courseTransferSchema = z.object({
  course_code: z.string().transform((s) => s.normalize("NFKC").replace(/\s+/g, "").toUpperCase()).pipe(z.string().min(1).max(32)),
  transfer_type: z.enum(["external", "internal"]).default("external"),
  counts_in_gpa: z.boolean().optional(),
  grade: z.string().trim().max(4).nullable().optional(),
  source_institution: z.string().trim().max(160).nullable().optional(),
  source_course_code: z.string().trim().max(40).nullable().optional(),
  approved_term_id: z.string().trim().regex(termPattern).nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
});

const exemptionSchema = z.object({
  category: z.enum(EXEMPTION_CATEGORIES),
  credits: z.number().int().min(1).max(150),
  source_institution: z.string().trim().max(160).nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
});

const hasTables = (db: DB) =>
  !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='credit_transfers'").get() &&
  !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='credit_exemptions'").get();

export function listCreditTransfers(db: DB, userId: string) {
  if (!hasTables(db)) {
    return {
      transfers: [] as CreditTransferRecord[],
      exemptions: [] as CreditExemptionRecord[],
      summary: { transferCount: 0, transferCredits: 0, exemptionCount: 0, exemptionCredits: 0, totalCredits: 0 },
    };
  }
  const overrides = courseOverridesForUser(db, userId);
  const transferRows = db.prepare(
    `SELECT t.id, t.course_code, c.name_th, c.name_en, c.credits,
            t.source_institution, t.source_course_code, t.transfer_type,
            t.counts_in_gpa, t.grade, t.approved_term_id, t.note
     FROM credit_transfers t
     JOIN courses c ON c.code = t.course_code
     WHERE t.user_id = ?
     ORDER BY t.course_code`,
  ).all(userId) as Array<Omit<CreditTransferRecord, "counts_in_gpa"> & { counts_in_gpa: number }>;
  const transfers: CreditTransferRecord[] = transferRows.map((r) => ({
    ...r,
    credits: overrides.get(r.course_code)?.credits ?? r.credits,
    counts_in_gpa: r.counts_in_gpa === 1,
  }));
  const exemptions = db.prepare(
    `SELECT id, category, credits, source_institution, note
     FROM credit_exemptions WHERE user_id = ? ORDER BY category, id`,
  ).all(userId) as CreditExemptionRecord[];
  const transferCredits = transfers.reduce((n, r) => n + r.credits, 0);
  const exemptionCredits = exemptions.reduce((n, r) => n + r.credits, 0);
  return {
    transfers,
    exemptions,
    summary: {
      transferCount: transfers.length,
      transferCredits,
      exemptionCount: exemptions.length,
      exemptionCredits,
      totalCredits: transferCredits + exemptionCredits,
    },
  };
}

export type IisTransferVerdict = "ge_exact" | "free_eligible" | "major_unverified" | "iis_exact" | "unknown";

/** Classify Pre-degree / RU courses against an official IIS-RU programme curriculum. */
export function previewIisTransfer(db: DB, userId: string, requestedProgramId?: string, rawCodes?: string) {
  const programs = db.prepare(
    `SELECT p.id, p.name_th, p.name_en, p.degree, p.total_credits
     FROM programs p
     JOIN curriculum_programs cp ON cp.program_id = p.id
     WHERE p.faculty_id = 'fac-iis'
     ORDER BY p.rowid`,
  ).all() as Array<{ id: string; name_th: string; name_en: string; degree: string; total_credits: number }>;

  if (programs.length === 0) {
    return { programs: [], selectedProgramId: null, geCredits: 0, freeCredits: 0, geCourses: [], results: [] };
  }

  const profile = db.prepare("SELECT program_id FROM user_profiles WHERE user_id = ?").get(userId) as { program_id: string | null } | undefined;
  const programIds = new Set(programs.map((p) => p.id));
  const selectedProgramId = requestedProgramId && programIds.has(requestedProgramId)
    ? requestedProgramId
    : profile?.program_id && programIds.has(profile.program_id)
      ? profile.program_id
      : programIds.has("central-iis-bba-badge")
        ? "central-iis-bba-badge"
        : programs[0].id;

  const prog = programmeDefinition(db, selectedProgramId, 2569);
  const resolved = prog?.tracks[0] ? resolveRequirements(prog, prog.tracks[0], {}, [], new Map()) : null;

  const geCodes: string[] = [];
  const geCodeSet = new Set<string>();
  const iisMajorCodes = new Set<string>();
  let geCredits = 0;
  let freeCredits = 0;
  for (const leaf of resolved?.leaves ?? []) {
    if (leaf.category === "GE") {
      geCredits += leaf.credits;
      for (const code of leaf.codes ?? []) {
        if (!geCodeSet.has(code)) {
          geCodeSet.add(code);
          geCodes.push(code);
        }
      }
    } else if (leaf.category === "FREE") {
      freeCredits += leaf.credits;
    } else {
      for (const code of leaf.codes ?? []) iisMajorCodes.add(code);
    }
  }

  const passedSet = new Set(
    (db.prepare(
      `SELECT course_code FROM passed_courses WHERE user_id = ?
       UNION SELECT course_code FROM enrollments WHERE user_id = ? AND status = 'PASSED'
       UNION SELECT course_code FROM credit_transfers WHERE user_id = ?`,
    ).all(userId, userId, userId) as Array<{ course_code: string }>).map((r) => r.course_code),
  );
  const currentTerm = (db.prepare("SELECT value FROM settings WHERE key = 'current_term_id'").get() as { value: string } | undefined)?.value ?? "2/69";
  const currentSet = new Set(
    (db.prepare(
      "SELECT DISTINCT course_code FROM plan_items WHERE user_id = ? AND term_id = ? AND course_code IS NOT NULL",
    ).all(userId, currentTerm) as Array<{ course_code: string }>).map((r) => r.course_code),
  );

  const queryCodes: string[] = [];
  const seenQuery = new Set<string>();
  if (rawCodes) {
    for (const token of rawCodes.split(/[,;\s]+/)) {
      const code = token.normalize("NFKC").replace(/\s+/g, "").toUpperCase();
      if (!code || code.length > 32 || seenQuery.has(code)) continue;
      seenQuery.add(code);
      queryCodes.push(code);
      if (queryCodes.length >= 30) break;
    }
  }

  const allWanted = [...new Set([...geCodes, ...queryCodes, ...passedSet, ...currentSet])];
  const courseMap = new Map<string, { code: string; name_th: string; name_en: string | null; credits: number; catalogue_only: number }>();
  if (allWanted.length > 0) {
    const placeholders = allWanted.map(() => "?").join(",");
    for (const row of db.prepare(
      `SELECT code, name_th, name_en, credits, catalogue_only FROM courses WHERE code IN (${placeholders})`,
    ).all(...allWanted) as Array<{ code: string; name_th: string; name_en: string | null; credits: number; catalogue_only: number }>) {
      courseMap.set(row.code, row);
    }
  }

  const geCourses = geCodes.map((code) => {
    const row = courseMap.get(code);
    return {
      code,
      name_th: row?.name_th ?? code,
      name_en: row?.name_en ?? null,
      credits: row?.credits ?? 3,
      status: passedSet.has(code) ? ("passed" as const) : currentSet.has(code) ? ("current" as const) : ("pending" as const),
    };
  });

  const classify = (code: string): IisTransferVerdict => {
    if (geCodeSet.has(code)) return "ge_exact";
    if (iisMajorCodes.has(code)) return "iis_exact";
    const row = courseMap.get(code);
    if (!row) return "unknown";
    return row.catalogue_only === 0 ? "free_eligible" : "major_unverified";
  };

  const resultsCodes: Array<{ code: string; source: "query" | "passed" | "current" }> = [];
  const seenResult = new Set<string>();
  for (const code of queryCodes) {
    seenResult.add(code);
    resultsCodes.push({ code, source: "query" });
  }
  for (const code of [...passedSet].sort()) {
    if (!seenResult.has(code)) {
      seenResult.add(code);
      resultsCodes.push({ code, source: "passed" });
    }
  }
  for (const code of [...currentSet].sort()) {
    if (!seenResult.has(code)) {
      seenResult.add(code);
      resultsCodes.push({ code, source: "current" });
    }
  }

  const results = resultsCodes.map(({ code, source }) => {
    const row = courseMap.get(code);
    return {
      code,
      name_th: row?.name_th ?? null,
      name_en: row?.name_en ?? null,
      credits: row?.credits ?? null,
      source,
      userStatus: passedSet.has(code) ? ("passed" as const) : currentSet.has(code) ? ("current" as const) : null,
      verdict: classify(code),
    };
  });

  return { programs, selectedProgramId, geCredits, freeCredits, geCourses, results };
}

export function createCreditTransfersRouter(db: DB): Router {
  const router = Router();

  router.get("/credit-transfers", (req, res) => {
    res.json(listCreditTransfers(db, req.user!.id));
  });

  router.get("/credit-transfers/iis-preview", (req, res) => {
    const programId = typeof req.query.program_id === "string" ? req.query.program_id : undefined;
    const codes = typeof req.query.codes === "string" ? req.query.codes : undefined;
    res.json(previewIisTransfer(db, req.user!.id, programId, codes));
  });

  router.get("/credit-transfers/search", (req, res) => {
    const raw = String(req.query.q ?? "").normalize("NFKC").trim();
    if (!raw) return res.json({ courses: [] });
    const codeQ = raw.replace(/\s+/g, "").toUpperCase();
    const textQ = raw.toLocaleLowerCase();
    const overrides = courseOverridesForUser(db, req.user!.id);
    const equivMatches = allEquivalentCodes(codeQ);
    const equivSql = equivMatches.length > 0
      ? ` OR code IN (${equivMatches.map(() => "?").join(",")})`
      : "";
    const rows = db.prepare(
      `SELECT code, name_th, name_en, credits
       FROM courses
       WHERE code LIKE ? OR lower(name_th) LIKE ? OR lower(coalesce(name_en, '')) LIKE ?${equivSql}
       ORDER BY CASE
         WHEN code = ? THEN 0
         WHEN code LIKE ? THEN 1
         ${equivMatches.length > 0 ? `WHEN code IN (${equivMatches.map(() => "?").join(",")}) THEN 2` : ""}
         ELSE 3
       END, code
       LIMIT 15`,
    ).all(
      `%${codeQ}%`,
      `%${textQ}%`,
      `%${textQ}%`,
      ...equivMatches,
      codeQ,
      `${codeQ}%`,
      ...equivMatches,
    ) as Array<{
      code: string;
      name_th: string;
      name_en: string | null;
      credits: number;
    }>;
    res.json({
      courses: rows.map((r) => {
        const eq = allEquivalentCodes(r.code);
        return {
          ...r,
          credits: overrides.get(r.code)?.credits ?? r.credits,
          ...(eq.length > 0 ? { equivalent_codes: eq } : {}),
        };
      }),
    });
  });

  router.post("/credit-transfers/courses", (req, res) => {
    const userId = req.user!.id;
    const parsed = courseTransferSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ code: "BAD_INPUT", error: "ข้อมูลการเทียบโอนรายวิชาไม่ถูกต้อง" });
    const v = parsed.data;
    if (!db.prepare("SELECT 1 FROM courses WHERE code = ?").get(v.course_code)) {
      return res.status(400).json({ code: "UNKNOWN_COURSE", error: "ไม่พบรหัสวิชานี้ในหลักสูตรของรามคำแหง" });
    }
    // External transfers default to excluded from GPA per RU rule 8.6; internal transfers default to keeping grade if given.
    const countsInGpa = v.counts_in_gpa ?? (v.transfer_type === "internal" && !!v.grade);
    const storedGrade = v.grade || null;
    const gpaGrade = countsInGpa ? storedGrade : null;

    db.transaction(() => {
      db.prepare(
        `INSERT INTO credit_transfers (user_id, course_code, source_institution, source_course_code, transfer_type, counts_in_gpa, grade, approved_term_id, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, course_code) DO UPDATE SET
           source_institution = excluded.source_institution,
           source_course_code = excluded.source_course_code,
           transfer_type = excluded.transfer_type,
           counts_in_gpa = excluded.counts_in_gpa,
           grade = excluded.grade,
           approved_term_id = excluded.approved_term_id,
           note = excluded.note,
           updated_at = datetime('now')`,
      ).run(
        userId, v.course_code, v.source_institution || null, v.source_course_code || null,
        v.transfer_type, countsInGpa ? 1 : 0, storedGrade, v.approved_term_id ?? null, v.note || null,
      );

      // Sync with passed_courses so degree progress, prerequisites and GPA reflect the approved transfer.
      // Never overwrite an in-term enrollment pass; update or insert passed_courses cleanly.
      const hasEnrollmentPass = courseResults(db, userId).some((r) => r.course_code === v.course_code && r.status === "PASSED" &&
        !!db.prepare("SELECT 1 FROM enrollments WHERE user_id = ? AND course_code = ? AND status = 'PASSED'").get(userId, v.course_code));
      if (!hasEnrollmentPass) {
        const existingPass = db.prepare("SELECT term_id FROM passed_courses WHERE user_id = ? AND course_code = ?").get(userId, v.course_code) as { term_id: string | null } | undefined;
        if (existingPass) {
          db.prepare("UPDATE passed_courses SET grade = ?, term_id = COALESCE(?, term_id) WHERE user_id = ? AND course_code = ?")
            .run(gpaGrade, v.approved_term_id ?? null, userId, v.course_code);
        } else {
          db.prepare("INSERT INTO passed_courses (user_id, course_code, term_id, grade) VALUES (?, ?, ?, ?)")
            .run(userId, v.course_code, v.approved_term_id ?? null, gpaGrade);
        }
      }
    })();

    res.status(201).json(listCreditTransfers(db, userId));
  });

  router.delete("/credit-transfers/courses/:code", (req, res) => {
    const userId = req.user!.id;
    const code = String(req.params.code).trim().toUpperCase();
    const keepPassed = req.query.keepPassed === "1";
    db.transaction(() => {
      const deleted = db.prepare("DELETE FROM credit_transfers WHERE user_id = ? AND course_code = ?").run(userId, code);
      if (deleted.changes > 0 && !keepPassed) {
        const hasEnrollmentPass = !!db.prepare("SELECT 1 FROM enrollments WHERE user_id = ? AND course_code = ? AND status = 'PASSED'").get(userId, code);
        if (!hasEnrollmentPass) {
          db.prepare("DELETE FROM passed_courses WHERE user_id = ? AND course_code = ?").run(userId, code);
        }
      }
    })();
    res.json(listCreditTransfers(db, userId));
  });

  router.post("/credit-transfers/exemptions", (req, res) => {
    const userId = req.user!.id;
    const parsed = exemptionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ code: "BAD_INPUT", error: "ข้อมูลการยกเว้นหมวดวิชาไม่ถูกต้อง" });
    const v = parsed.data;
    db.prepare(
      `INSERT INTO credit_exemptions (user_id, category, credits, source_institution, note) VALUES (?, ?, ?, ?, ?)`,
    ).run(userId, v.category, v.credits, v.source_institution || null, v.note || null);
    res.status(201).json(listCreditTransfers(db, userId));
  });

  router.delete("/credit-transfers/exemptions/:id", (req, res) => {
    const userId = req.user!.id;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ code: "BAD_ID", error: "ไม่พบรายการยกเว้นหน่วยกิต" });
    db.prepare("DELETE FROM credit_exemptions WHERE id = ? AND user_id = ?").run(id, userId);
    res.json(listCreditTransfers(db, userId));
  });

  return router;
}
