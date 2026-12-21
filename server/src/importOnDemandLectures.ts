import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { openDb, type DB } from "./db.js";

/**
 * Publishes reviewed summaries of RU on-demand recordings (ondemand.ru.ac.th) transcribed by the
 * lecture pipeline. Per the 7 December 2026 release policy, individually approved and reviewed
 * lectures can be published as soon as they pass every per-lecture quality, coverage and hash gate;
 * pending, unreviewed or invalid sessions stay withheld and are reported alongside the import.
 */
export const ON_DEMAND_SOURCE = "ru-ondemand";
/** Kept equal to client/src/lectureLabel.ts. */
export const TERM_BASE = 100;
export type Campus = "central" | "regional";
export const sourceOf = (campus: Campus) => (campus === "regional" ? "ru-ondemand-regional" : ON_DEMAND_SOURCE);

const sha256 = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

type Source = { course: string; aliases?: string[]; session: number; status: string; campus?: string; source_url: string; offering_id?: string; year?: number; term?: string };
export type ReadyLecture = { course: string; aliases?: string[]; campus: Campus; session: number; offering: string; section: number; multiSection?: boolean; previousTerm?: boolean; url: string; cues: Cue[]; summary: string; model: string; reviewedAt: string };
export type ReadyCourseResult = { lectures: ReadyLecture[]; blocked: string[]; totalAvailable: number; multiSection: boolean };
type Cue = { startMs: number; endMs: number; text: string };

/** `[mm:ss]` or `[h:mm:ss]` paragraphs → cues, each running to the next paragraph's start. */
export function paragraphsToCues(text: string, chunkMs = 20_000): Cue[] {
  const starts: { ms: number; text: string }[] = [];
  for (const line of text.split(/\n+/)) {
    const m = line.match(/^\[(?:(\d+):)?(\d{1,2}):(\d{2})\]\s*(.*)$/);
    if (!m) { if (line.trim()) throw new Error(`Paragraph without a timestamp: ${line.slice(0, 40)}`); continue; }
    const ms = ((Number(m[1] ?? 0) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000;
    if (starts.length && ms <= starts[starts.length - 1].ms) throw new Error(`Timestamps out of order at ${line.slice(0, 12)}`);
    if (m[4].trim()) starts.push({ ms, text: m[4].trim() });
  }
  return starts.map((p, i) => ({ startMs: p.ms, endMs: starts[i + 1]?.ms ?? p.ms + chunkMs, text: p.text }));
}

function sessionFolders(courseDir: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, depth: number) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (!statSync(path).isDirectory()) continue;
      if (/^session-\d+$/.test(name)) out.push(path);
      else if (depth < 4 && !/^(chunks|third-pass|editorial)/.test(name)) walk(path, depth + 1);
    }
  };
  walk(courseDir, 0);
  return out;
}

/**
 * Validated, ready-to-publish lectures for one course/campus, plus every withheld/pending item.
 * Section numbers are assigned across ALL non-cancelled offerings of the course/campus so partial
 * releases never shift section numbers when other sections finish later.
 */
export function readyCourse(root: string, course: string, campus: Campus = "central", options: { partial?: boolean } = {}): ReadyCourseResult {
  const partial = options.partial ?? true;
  const blocked: string[] = [];
  const lectures: ReadyLecture[] = [];
  const dir = join(root, course);
  if (!existsSync(dir)) return { lectures: [], blocked: [`${course}: no folder`], totalAvailable: 0, multiSection: false };

  // First pass: discover all non-cancelled matching folders so section numbering stays stable
  // across partial-course releases.
  const matching: { folder: string; source: Source }[] = [];
  for (const folder of sessionFolders(dir)) {
    const sourcePath = join(folder, "source.json");
    if (!existsSync(sourcePath)) { blocked.push(`${folder}: no source.json`); continue; }
    const source = JSON.parse(readFileSync(sourcePath, "utf8")) as Source;
    if ((source.campus ?? "central") !== campus || source.course !== course) continue;
    if (source.status === "cancelled") continue;
    matching.push({ folder, source });
  }
  const termKeyOf = (s: Source) => {
    const y = Number(s.year ?? 2569);
    const t = String(s.term ?? "2").trim();
    return `${String(y).padStart(4, "0")}/${t.padStart(2, "0")}`;
  };
  const allTerms = [...new Set(matching.map(({ source }) => termKeyOf(source)))].sort();
  const latestTerm = allTerms[allTerms.length - 1] ?? "";
  const hasMultipleTerms = allTerms.length > 1;
  const currentTermOfferings = [
    ...new Set(matching.filter(({ source }) => termKeyOf(source) === latestTerm).map(({ source }) => source.offering_id ?? "")),
  ].sort();
  const multiSection = currentTermOfferings.length > 1;
  const totalAvailable = matching.length;

  for (const { folder, source } of matching) {
    const need = (file: string) => existsSync(join(folder, file)) || (blocked.push(`${folder}: no ${file}`), false);
    if (!["approval.json", "transcript-reviewed.txt", "summary-draft.md", "summary-review.json", "summary-manifest.json"].every(need)) continue;
    if (existsSync(join(folder, "needs-decode-repair.json"))) { blocked.push(`${folder}: decode repair pending`); continue; }
    const approval = JSON.parse(readFileSync(join(folder, "approval.json"), "utf8"));
    const review = JSON.parse(readFileSync(join(folder, "summary-review.json"), "utf8"));
    const manifest = JSON.parse(readFileSync(join(folder, "summary-manifest.json"), "utf8"));
    const transcriptSha = sha256(join(folder, "transcript-reviewed.txt"));
    if (approval.transcript_sha256 !== transcriptSha || approval.unresolved_items !== 0 ||
        approval.boundaries_reviewed !== true || approval.technical_terms_reviewed !== true) {
      blocked.push(`${folder}: approval does not match the transcript`); continue;
    }
    if (review.status !== "summary_reviewed_ready_to_publish_not_published" || review.transcript_sha256 !== transcriptSha ||
        (review.reviewed_sha256 ?? review.reviewed_draft_sha256) !== sha256(join(folder, "summary-draft.md"))) {
      blocked.push(`${folder}: summary not reviewed, or changed since review`); continue;
    }
    if (manifest.source_url !== source.source_url || manifest.session !== source.session) {
      blocked.push(`${folder}: manifest does not match source.json`); continue;
    }
    const summary = readFileSync(join(folder, "summary-draft.md"), "utf8").trim();
    const cues = paragraphsToCues(readFileSync(join(folder, "transcript-reviewed.txt"), "utf8"));
    if (!summary || !cues.length) { blocked.push(`${folder}: empty summary or transcript`); continue; }
    const offering = source.offering_id ?? "";
    const previousTerm = hasMultipleTerms && termKeyOf(source) !== latestTerm;
    if (lectures.some((l) => l.session === source.session && l.offering === offering)) { blocked.push(`${folder}: two ${campus} recordings for session ${source.session}`); continue; }
    const section = previousTerm ? 1 : (currentTermOfferings.indexOf(offering) + 1);
    const aliases = source.aliases?.length ? [...new Set([course, ...source.aliases])] : undefined;
    lectures.push({ course, ...(aliases ? { aliases } : {}), campus, session: source.session, offering, section, multiSection, ...(previousTerm ? { previousTerm: true } : {}), url: source.source_url, cues, summary, model: String(manifest.model), reviewedAt: review.reviewed_at ? String(review.reviewed_at)
      : new Date(Number(review.reviewed_unix) * 1000).toISOString() });
  }
  if (!totalAvailable && !blocked.length) blocked.push(`${course}: no recordings`);
  const sorted = lectures.sort((a, b) => Number(Boolean(b.previousTerm)) - Number(Boolean(a.previousTerm)) || a.section - b.section || a.session - b.session);
  if (!partial && blocked.length) return { lectures: [], blocked, totalAvailable, multiSection };
  return { lectures: sorted, blocked, totalAvailable, multiSection };
}

export function importOnDemandCourse(db: DB, lectures: ReadyLecture[], collectedAt = new Date().toISOString()) {
  if (!lectures.length) return { course: undefined, campus: undefined, recordings: 0, numbering: "plain" as const };
  const addLecture = db.prepare(
    `INSERT INTO course_lectures (course_code, session_no, url, source) VALUES (?, ?, ?, ?)
     ON CONFLICT(course_code, session_no, source) DO UPDATE SET url = excluded.url RETURNING id`);
  const save = db.prepare(
    `INSERT INTO shared_lecture_transcripts (id, course_code, session_no, source_url, cues, cue_count, duration_ms, collected_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET cues = excluded.cues, cue_count = excluded.cue_count,
       duration_ms = excluded.duration_ms, collected_at = excluded.collected_at, source_url = excluded.source_url`);
  const saveSummary = db.prepare(
    `INSERT INTO shared_lecture_summaries (transcript_id, summary_md, model, prompt_version, created_at)
     VALUES (?, ?, ?, 'v3-ondemand-reviewed', ?) ON CONFLICT(transcript_id) DO UPDATE SET summary_md = excluded.summary_md,
       model = excluded.model, prompt_version = excluded.prompt_version, created_at = excluded.created_at
     WHERE summary_md <> excluded.summary_md OR model <> excluded.model`);
  const link = db.prepare("UPDATE course_lectures SET shared_transcript_id = ? WHERE id = ?");
  const inCatalog = db.prepare("SELECT 1 FROM courses WHERE code = ?");
  const inProgram = db.prepare("SELECT 1 FROM program_courses WHERE course_code = ? LIMIT 1");
  const existingShared = db.prepare(
    "SELECT id, shared_transcript_id FROM course_lectures WHERE course_code = ? AND session_no = ? AND source = ?");
  const existingByUrl = db.prepare(
    "SELECT id, session_no, shared_transcript_id FROM course_lectures WHERE course_code = ? AND url = ? AND source = ?");
  const rehomeLecture = db.prepare("UPDATE course_lectures SET session_no = ? WHERE id = ?");
  const rehomeTranscript = db.prepare("UPDATE shared_lecture_transcripts SET session_no = ? WHERE id = ?");
  const resolveCodes = (l: ReadyLecture) => {
    const candidates = [...new Set([l.course, ...(l.aliases ?? [])])];
    return candidates.filter((c) => !!inCatalog.get(c));
  };
  // A course that already has recordings from another source (an older term), or previous-term
  // on-demand recordings alongside current-term ones, or several sections this term, gets
  // current-term recordings numbered section × 100 + session (101, 102…; 201…), while previous-term
  // recordings stay plain (1, 2, …) so Display (lectureLabel.ts) partitions both cleanly.
  const firstCodes = resolveCodes(lectures[0]);
  const course = firstCodes.includes(lectures[0].course) ? lectures[0].course : (firstCodes[0] ?? lectures[0].course);
  const campus = lectures[0]?.campus ?? "central";
  const hasPreviousTerm = lectures.some((l) => l.previousTerm);
  const older = firstCodes.some((c) => !!db.prepare(
    "SELECT 1 FROM course_lectures WHERE course_code = ? AND source NOT LIKE 'ru-ondemand%' LIMIT 1").get(c));
  const alreadyTermNumbered = firstCodes.some((c) => !!db.prepare(
    "SELECT 1 FROM course_lectures WHERE course_code = ? AND source = ? AND session_no >= ? LIMIT 1").get(c, sourceOf(campus), TERM_BASE));
  const offset = older || hasPreviousTerm || alreadyTermNumbered || lectures.some((l) => l.section > 1 || l.multiSection);
  const numberOf = (l: ReadyLecture) => (l.previousTerm ? l.session : (offset ? l.section * TERM_BASE + l.session : l.session));
  // Process current-term (>= 100) lectures first so any re-homed 2/69 rows (e.g. 1 -> 101)
  // vacate plain session numbers before previous-term (1/69) rows occupy 1..N.
  const ordered = [...lectures].sort((a, b) => Number(Boolean(a.previousTerm)) - Number(Boolean(b.previousTerm)) || a.section - b.section || a.session - b.session);
  return db.transaction(() => {
    for (const l of ordered) {
      if (l.session >= TERM_BASE) throw new Error(`${l.course} session ${l.session} is too large to number`);
      const codes = resolveCodes(l);
      if (!codes.length) throw new Error(`${l.course} is not in the catalogue`);
      const sessionNo = numberOf(l);
      const src = sourceOf(l.campus);
      // Re-home any existing row matching this lecture's URL whose session_no changed (e.g. 1 -> 101)
      // so student edits, annotations, and quiz banks stay attached to the same IDs.
      for (const code of codes) {
        const byUrl = existingByUrl.get(code, l.url, src) as { id: number; session_no: number; shared_transcript_id: number | null } | undefined;
        if (byUrl && byUrl.session_no !== sessionNo) {
          rehomeLecture.run(sessionNo, byUrl.id);
          if (byUrl.shared_transcript_id != null) {
            rehomeTranscript.run(sessionNo, byUrl.shared_transcript_id);
          }
        }
      }
      // Preserve an existing shared_transcript_id if this lecture was already published under any
      // alias so re-imports and alias backfills never orphan student notes/edits; otherwise prefer
      // the current programme code (matching importSavedLectures.ts).
      let existingPrimaryId: number | null = null;
      let existingPrimaryCode: string | null = null;
      for (const code of codes) {
        const row = existingShared.get(code, sessionNo, src) as { id: number; shared_transcript_id: number | null } | undefined;
        if (row?.shared_transcript_id != null) {
          existingPrimaryId = row.shared_transcript_id;
          existingPrimaryCode = code;
          break;
        }
      }
      const primaryCode = existingPrimaryCode
        ?? [...codes].reverse().find((c) => !!inProgram.get(c))
        ?? codes[0];
      const rows = codes.map((code) => ({
        code,
        id: (addLecture.get(code, sessionNo, l.url, src) as { id: number }).id,
      }));
      const primaryId = existingPrimaryId ?? rows.find((r) => r.code === primaryCode)!.id;
      save.run(primaryId, primaryCode, sessionNo, l.url, JSON.stringify(l.cues), l.cues.length, Math.max(...l.cues.map((c) => c.endMs)), collectedAt);
      saveSummary.run(primaryId, l.summary, l.model, l.reviewedAt);
      for (const r of rows) link.run(primaryId, r.id);
    }
    return { course, campus, recordings: lectures.length, numbering: offset ? "term" : "plain" };
  })();
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const args = process.argv.slice(2);
  const wholeCourse = args.includes("--whole-course");
  const positional = args.filter((a) => a !== "--whole-course");
  const [root, database, ...courses] = positional;
  if (!root || !database || !existsSync(database) || !courses.length) {
    throw new Error("Usage: tsx src/importOnDemandLectures.ts [--whole-course] <lectures root> <existing SQLite database> <COURSE[@regional]> […]");
  }
  const db = openDb(database);
  try {
    for (const arg of courses) {
      // COURSE for the central offering, COURSE@regional for the regional one.
      const [course, campus = "central"] = arg.split("@") as [string, Campus?];
      if (campus !== "central" && campus !== "regional") throw new Error(`Unknown campus in ${arg}`);
      const ready = readyCourse(root, course, campus, { partial: !wholeCourse });
      const imported = ready.lectures.length ? importOnDemandCourse(db, ready.lectures) : null;
      console.log({ course, campus, available: ready.totalAvailable, ready: ready.lectures.length, withheld: ready.blocked, imported });
    }
  } finally { db.close(); }
}
