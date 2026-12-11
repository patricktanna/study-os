import type { DB } from "./db.js";
import { hasCatalog } from "./api.js";
import { previousOnDemandTerm } from "./onDemand.js";
import { canReadSharedLectures } from "./savedLectures.js";

export type CourseReadiness = {
  has_summary: boolean;
  has_practice: boolean;
  has_ondemand: boolean;
  popular_open: boolean;
};

/**
 * Widely-taken introductory / open-admission RU courses (primarily 1000-level
 * Ramkhamhaeng general & introductory electives with no prerequisites) surfaced
 * as starting points when the course sits in an elective pool.
 * Never claims pass rates or "easy grades".
 */
export const POPULAR_OPEN_ELECTIVES = new Set<string>([
  "RAM1101", "RAM1103", "RAM1111", "RAM1112", "RAM1131", "RAM1132", "RAM1141",
  "RAM1201", "RAM1202", "RAM1203", "RAM1204", "RAM1205", "RAM1212", "RAM1213", "RAM1214",
  "RAM1301", "RAM1302", "RAM1303", "RAM1311", "RAM1312",
  "PSY1001", "SOC1003", "POL1100", "POL1101", "LIS1001", "HPR1001", "ART1003",
  "PHI1003", "HIS1001", "HIS1201", "INT1004", "INT1005", "LAW1104", "LAW1004",
  "MCS1151", "MCS1250", "MCS1350", "MCS1460", "MGT1001", "ECO1003", "BIO1001",
  "SCI1003", "THA1001", "THA1003", "ENG1001", "ENG1002", "HED2502", "CMS1101",
  "CMS1103",
]);

const COMPULSORY_CATEGORIES = new Set(["CORE", "MAJOR_REQ", "PROFESSIONAL"]);

/** Returns true when a course sits in an elective/flexible pool rather than compulsory core/major requirements. */
export function isElectiveCategory(category: string | null | undefined): boolean {
  return !category || !COMPULSORY_CATEGORIES.has(category);
}

export type ReadinessIndex = {
  summaryCodes: Set<string>;
  practiceCodes: Set<string>;
  onDemandCodes: Set<string>;
};

/**
 * Batch-loads honest study-readiness signals for course pickers.
 * - `has_summary` and `has_practice` are strictly gated by `canReadSharedLectures(userId)` + `hasCatalog`
 *   so App Review accounts and unauthorized users never see shared lecture/mock availability.
 * - `has_ondemand` reflects public RU On-Demand recording index entries in the current or previous term.
 */
export function getCourseReadinessIndex(
  db: DB,
  userId: string,
  campus: "central" | "regional",
  currentTerm: string,
): ReadinessIndex {
  const summaryCodes = new Set<string>();
  const practiceCodes = new Set<string>();
  const onDemandCodes = new Set<string>();

  const campusClause = campus === "regional" ? "" : " AND cl.source <> 'ru-ondemand-regional'";
  const canShared = hasCatalog(db, userId) && canReadSharedLectures(userId);

  if (canShared) {
    try {
      const rows = db.prepare(
        `SELECT DISTINCT cl.course_code AS code
         FROM course_lectures cl
         JOIN shared_lecture_summaries sls ON sls.transcript_id = cl.shared_transcript_id
         WHERE cl.source IN ('ru-vod-subtitle', 'ru-ondemand', 'ru-ondemand-regional')${campusClause}`,
      ).all() as { code: string }[];
      for (const r of rows) summaryCodes.add(r.code);
    } catch { /* optional in minimal test schemas */ }

    try {
      const noteRows = db.prepare(
        `SELECT DISTINCT course_code AS code FROM official_study_notes`,
      ).all() as { code: string }[];
      for (const r of noteRows) summaryCodes.add(r.code);
    } catch { /* optional in minimal test schemas */ }

    try {
      const quizRows = db.prepare(
        `SELECT DISTINCT cl.course_code AS code
         FROM course_lectures cl
         JOIN lecture_quiz_banks lqb ON lqb.shared_transcript_id = cl.shared_transcript_id
         WHERE cl.source IN ('ru-vod-subtitle', 'ru-ondemand', 'ru-ondemand-regional')${campusClause}`,
      ).all() as { code: string }[];
      for (const r of quizRows) practiceCodes.add(r.code);
    } catch { /* optional in minimal test schemas */ }

    try {
      const mockRows = db.prepare(
        `SELECT DISTINCT course_code AS code
         FROM course_mock_papers
         WHERE active = 1 AND valid = 1`,
      ).all() as { code: string }[];
      for (const r of mockRows) practiceCodes.add(r.code);
    } catch { /* optional in minimal test schemas */ }
  }

  try {
    const prevTerm = previousOnDemandTerm(currentTerm);
    const terms = prevTerm ? [currentTerm, prevTerm] : [currentTerm];
    const rows = db.prepare(
      `SELECT DISTINCT code
       FROM on_demand_entries
       WHERE campus = ? AND lecture_count > 0 AND term_id IN (${terms.map(() => "?").join(",")})`,
    ).all(campus, ...terms) as { code: string }[];
    for (const r of rows) onDemandCodes.add(r.code);
  } catch { /* optional in minimal test schemas */ }

  return { summaryCodes, practiceCodes, onDemandCodes };
}

/** Resolves the per-course readiness flags, suppressing `popular_open` on compulsory categories. */
export function courseReadinessFlags(
  index: ReadinessIndex,
  code: string,
  category: string | null | undefined,
): CourseReadiness {
  return {
    has_summary: index.summaryCodes.has(code),
    has_practice: index.practiceCodes.has(code),
    has_ondemand: index.onDemandCodes.has(code),
    popular_open: isElectiveCategory(category) && POPULAR_OPEN_ELECTIVES.has(code),
  };
}
