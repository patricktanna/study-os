/**
 * "Report this AI result" (STORE_FIX_SPEC D19, D30): a student tells the owner that something the AI
 * wrote is wrong or harmful. The report carries the AI text she saw (at most 2000 characters), her
 * reason, an optional comment and a reference to where it was shown; nothing goes to the AI.
 * The server stores it under her account (server/src/aiReports.ts, its own copy of these lists).
 * OFF until the server says `aiReports: true` in /api/auth/config (AI_REPORTS=on there).
 */
import { useEffect, useState } from "react";
import { getJSON, postJSON } from "./api.ts";

export const AI_REPORT_KINDS = [
  "note_summary", "note_reading", "quiz_question", "quiz_marking", "course_summary",
  "chapter_suggestion", "document_reading", "lecture_summary", "lecture_notes", "ink_reading",
  "lecture_quiz", "mock_question",
] as const;
export const AI_REPORT_REASONS = ["wrong", "harmful", "other"] as const;

export type AiReportKind = (typeof AI_REPORT_KINDS)[number];
export type AiReportReason = (typeof AI_REPORT_REASONS)[number];

/** The server's own pattern for `ref`: a reference that does not fit is left out, never sent to fail. */
const REF = /^[a-z]+:[A-Za-z0-9:_.-]{1,90}$/;

/** Send one report. Throws the server's error (`code` "TOO_MANY" after 20 in a day). */
export function sendAiReport(report: { kind: AiReportKind; reason: AiReportReason; excerpt: string; comment?: string; ref?: string }): Promise<unknown> {
  const comment = report.comment?.trim();
  return postJSON("/api/ai/reports", {
    kind: report.kind,
    reason: report.reason,
    excerpt: report.excerpt.slice(0, 2000),
    ...(comment ? { comment: comment.slice(0, 1000) } : {}),
    ...(report.ref && REF.test(report.ref) ? { ref: report.ref } : {}),
  });
}

/** One question to the server for the whole page: is reporting on? */
let reportsOn: Promise<boolean> | null = null;

function askReportsOn(): Promise<boolean> {
  reportsOn ??= getJSON<{ aiReports?: boolean }>("/api/auth/config").then(
    (c) => c?.aiReports === true,
    () => {
      reportsOn = null; // offline or the server was away: the next screen asks again
      return false;
    },
  );
  return reportsOn;
}

/** False until the server answers, on an error, and on an older server that does not say. */
export function useAiReportsOn(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    void askReportsOn().then((v) => { if (live) setOn(v); });
    return () => { live = false; };
  }, []);
  return on;
}
