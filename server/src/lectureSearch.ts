import type { DB } from "./db.js";
import { hasCatalog } from "./api.js";
import {
  canReadSharedLectures,
  lectureFilter,
  ownCoursesOnly,
  userChosenLectureCourses,
} from "./savedLectures.js";

export type LectureSearchHit = {
  course_code: string;
  course_name_th: string;
  course_name_en: string | null;
  mine: boolean;
  session_no: number;
  url: string;
  has_summary: boolean;
  transcript: { cues: number; minutes: number } | null;
  source: "summary" | "transcript";
  snippet: string;
  heading?: string;
  line?: number;
  startMs?: number;
  time_label?: string;
  cue_index?: number;
};

type Cue = { startMs: number; endMs: number; text: string };

type CandidateRow = {
  course_code: string;
  name_th: string;
  name_en: string | null;
  session_no: number;
  url: string;
  cue_count: number | null;
  duration_ms: number | null;
  has_summary: number;
  summary_md: string | null;
  cues_json: string | null;
};

/** Format milliseconds as m:ss or h:mm:ss matching SavedLecture's clock display. */
export function formatLectureClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return (h ? `${h}:${String(m).padStart(2, "0")}` : String(m)) + ":" + String(s % 60).padStart(2, "0");
}

function cleanSummaryLine(raw: string): string {
  return raw
    .replace(/\r$/, "")
    .replace(/^\s*#{1,6}\s+/, "")
    .replace(/^\s*(?:[-*]|\d+\.)\s+/, "")
    .replace(/<\/?u>|==|\*\*|__|`/g, "")
    .replace(/\s*\[(\d{1,3}:\d{2}(?::\d{2})?)\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function excerptAround(text: string, words: readonly string[], maxLen = 140): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= maxLen) return flat;
  const lower = flat.toLowerCase();
  let firstIdx = flat.length;
  for (const w of words) {
    const idx = lower.indexOf(w);
    if (idx >= 0 && idx < firstIdx) firstIdx = idx;
  }
  if (firstIdx === flat.length) return flat.slice(0, maxLen - 1).trimEnd() + "…";
  const start = Math.max(0, firstIdx - 36);
  const end = Math.min(flat.length, start + maxLen);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < flat.length ? "…" : "";
  return `${prefix}${flat.slice(start, end).trim()}${suffix}`;
}

function findSummaryMatch(
  summaryMd: string,
  words: readonly string[],
): { line: number; heading?: string; snippet: string; rank: number } | null {
  const lowerFull = summaryMd.normalize("NFC").toLowerCase();
  if (!words.every((w) => lowerFull.includes(w))) return null;

  const rawLines = summaryMd.split("\n");
  let currentHeading = "";
  let best: { line: number; heading?: string; snippet: string; score: number } | null = null;

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i].replace(/\r$/, "");
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const hashHeading = trimmed.match(/^#{1,6}\s+(.+)$/);
    const boldHeading = hashHeading ? null : trimmed.match(/^\*\*([^*]+)\*\*$/);
    const isHeading = Boolean(hashHeading || boldHeading);
    const cleaned = cleanSummaryLine(raw);
    if (!cleaned) continue;

    if (isHeading) {
      currentHeading = cleanSummaryLine(hashHeading ? hashHeading[1] : boldHeading![1]);
    }

    const lowerLine = cleaned.normalize("NFC").toLowerCase();
    const matchedInLine = words.filter((w) => lowerLine.includes(w)).length;
    if (matchedInLine === 0) continue;

    const combinedLower = `${currentHeading.normalize("NFC").toLowerCase()} ${lowerLine}`;
    const allInLine = matchedInLine === words.length;
    const allWithHeading = !allInLine && words.every((w) => combinedLower.includes(w));

    let score = matchedInLine / words.length;
    if (allInLine) score = isHeading ? 4 : 3;
    else if (allWithHeading) score = 2;

    if (!best || score > best.score) {
      best = {
        line: i,
        heading: currentHeading && !isHeading ? currentHeading : undefined,
        snippet: excerptAround(cleaned, words),
        score,
      };
      if (score === 4) break;
    }
  }

  if (!best) return null;
  return {
    line: best.line,
    heading: best.heading,
    snippet: best.snippet,
    rank: best.score >= 4 ? 0 : 1,
  };
}

function findTranscriptMatches(
  cuesJson: string,
  words: readonly string[],
  maxPerLecture: number,
): Array<{ cueIndex: number; startMs: number; snippet: string }> {
  let cues: Cue[];
  try {
    cues = JSON.parse(cuesJson) as Cue[];
  } catch {
    return [];
  }
  if (!Array.isArray(cues) || cues.length === 0) return [];

  const hits: Array<{ cueIndex: number; startMs: number; snippet: string }> = [];
  let lastPicked = -10;

  for (let i = 0; i < cues.length; i++) {
    const text = cues[i]?.text;
    if (typeof text !== "string") continue;
    const lower = text.normalize("NFC").toLowerCase();
    if (words.every((w) => lower.includes(w))) {
      if (i - lastPicked >= 3 || hits.length === 0) {
        hits.push({
          cueIndex: i,
          startMs: Number(cues[i].startMs) || 0,
          snippet: excerptAround(text, words),
        });
        lastPicked = i;
        if (hits.length >= maxPerLecture) return hits;
      }
    }
  }

  if (hits.length === 0 && words.length > 1) {
    for (let i = 0; i < cues.length - 1; i++) {
      const a = cues[i]?.text;
      const b = cues[i + 1]?.text;
      if (typeof a !== "string" || typeof b !== "string") continue;
      const combined = `${a} ${b}`.replace(/\s+/g, " ").trim();
      const lower = combined.normalize("NFC").toLowerCase();
      if (words.every((w) => lower.includes(w))) {
        hits.push({
          cueIndex: i,
          startMs: Number(cues[i].startMs) || 0,
          snippet: excerptAround(combined, words),
        });
        break;
      }
    }
  }

  return hits;
}

/**
 * Search across lecture summaries (shared + student edits) and transcripts (shared + private imports)
 * visible to the student, respecting program, campus, shared-access, and OWN_COURSES_ONLY_USERS rules.
 */
export function searchLectures(
  db: DB,
  userId: string,
  query: string,
  options?: { course?: string; limit?: number },
): LectureSearchHit[] {
  if (!hasCatalog(db, userId)) return [];

  const normalized = query.normalize("NFC").trim();
  if (normalized.length < 2) return [];
  const words = normalized.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  if (words.length === 0) return [];

  const course = options?.course?.trim().toUpperCase();
  const mine = lectureFilter(db, userId);
  const canShared = Number(canReadSharedLectures(userId));
  const { active, chosen } = userChosenLectureCourses(db, userId);
  const restrictOwn = ownCoursesOnly(userId) && active.length > 0;

  if (restrictOwn && course && !chosen.has(course)) return [];

  const like = (w: string) => `%${w.replace(/[\\%_]/g, "\\$&")}%`;
  const likeParams = words.map(like);
  const summaryExpr =
    "lower(coalesce(CASE WHEN summary.transcript_id IS NOT NULL THEN coalesce(student_sum.summary_md, summary.summary_md) END, ''))";
  const cuesExpr = "lower(coalesce(st.cues, lt.cues, ''))";
  const summaryWhere = words.map(() => `${summaryExpr} LIKE ? ESCAPE '\\'`).join(" AND ");
  const cuesWhere = words.map(() => `${cuesExpr} LIKE ? ESCAPE '\\'`).join(" AND ");

  const courseSql = course ? " AND cl.course_code = ?" : "";
  const chosenList = [...chosen];
  const mineOrderSql =
    chosenList.length > 0
      ? `CASE WHEN cl.course_code IN (${chosenList.map(() => "?").join(",")}) THEN 0 ELSE 1 END, `
      : "";

  const rows = db
    .prepare(
      `SELECT cl.course_code,
              c.name_th,
              c.name_en,
              cl.session_no,
              cl.url,
              COALESCE(st.cue_count, lt.cue_count) AS cue_count,
              COALESCE(st.duration_ms, lt.duration_ms) AS duration_ms,
              summary.transcript_id IS NOT NULL AS has_summary,
              CASE WHEN summary.transcript_id IS NOT NULL
                   THEN COALESCE(student_sum.summary_md, summary.summary_md)
                   ELSE NULL END AS summary_md,
              COALESCE(st.cues, lt.cues) AS cues_json
       FROM course_lectures cl
       JOIN courses c ON c.code = cl.course_code
       LEFT JOIN shared_lecture_transcripts st ON st.id = cl.shared_transcript_id AND ? = 1
       LEFT JOIN shared_lecture_summaries summary ON summary.transcript_id = st.id
       LEFT JOIN student_lecture_summaries student_sum
         ON student_sum.user_id = ? AND student_sum.lecture_id = cl.id AND summary.transcript_id IS NOT NULL
       LEFT JOIN lecture_transcripts lt
         ON lt.user_id = ? AND lt.course_code = cl.course_code AND lt.session_no = cl.session_no
       WHERE 1 = 1${mine.sql}${courseSql}
         AND ((${summaryWhere}) OR (${cuesWhere}))
       ORDER BY ${mineOrderSql}cl.course_code, cl.session_no
       LIMIT 120`,
    )
    .all(
      canShared,
      userId,
      userId,
      ...mine.params,
      ...(course ? [course] : []),
      ...likeParams,
      ...likeParams,
      ...chosenList,
    ) as CandidateRow[];

  const maxPerTranscript = course ? 3 : 1;
  const maxTotal = options?.limit ?? (course ? 50 : 40);
  const ranked: Array<{ hit: LectureSearchHit; rank: number }> = [];

  for (const row of rows) {
    const isMine = chosen.has(row.course_code);
    if (restrictOwn && !isMine) continue;

    const transcriptMeta = row.cue_count
      ? { cues: row.cue_count, minutes: Math.round((row.duration_ms ?? 0) / 60000) }
      : null;

    if (row.summary_md) {
      const summaryHit = findSummaryMatch(row.summary_md, words);
      if (summaryHit) {
        ranked.push({
          rank: summaryHit.rank,
          hit: {
            course_code: row.course_code,
            course_name_th: row.name_th,
            course_name_en: row.name_en,
            mine: isMine,
            session_no: row.session_no,
            url: row.url,
            has_summary: Boolean(row.has_summary),
            transcript: transcriptMeta,
            source: "summary",
            snippet: summaryHit.snippet,
            ...(summaryHit.heading ? { heading: summaryHit.heading } : {}),
            line: summaryHit.line,
          },
        });
      }
    }

    if (row.cues_json) {
      const cueHits = findTranscriptMatches(row.cues_json, words, maxPerTranscript);
      for (const cueHit of cueHits) {
        ranked.push({
          rank: 2,
          hit: {
            course_code: row.course_code,
            course_name_th: row.name_th,
            course_name_en: row.name_en,
            mine: isMine,
            session_no: row.session_no,
            url: row.url,
            has_summary: Boolean(row.has_summary),
            transcript: transcriptMeta,
            source: "transcript",
            snippet: cueHit.snippet,
            startMs: cueHit.startMs,
            time_label: formatLectureClock(cueHit.startMs),
            cue_index: cueHit.cueIndex,
          },
        });
      }
    }
  }

  ranked.sort(
    (a, b) =>
      Number(b.hit.mine) - Number(a.hit.mine) ||
      a.rank - b.rank ||
      a.hit.course_code.localeCompare(b.hit.course_code) ||
      a.hit.session_no - b.hit.session_no ||
      (a.hit.cue_index ?? 0) - (b.hit.cue_index ?? 0),
  );

  return ranked.slice(0, maxTotal).map((r) => r.hit);
}
