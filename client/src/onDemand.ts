/** Public catalogue metadata; saved transcripts and summaries have a separate catalogue. */
export type OnDemandLink = {
  url: string;
  offeringId: string;
  term: string;
  campus: "central" | "regional";
  briefing: boolean;
  lectureCount: number;
  label: string;
  title: string;
};
export type OnDemandCourse = {
  code: string;
  campus: "central" | "regional";
  currentTerm: string;
  previousTerm: string;
  retakeTerm?: string | null;
  status: "current" | "previous" | "not_found" | "unverified";
  currentTermVerified: boolean;
  indexState: "fresh" | "stale" | "unavailable";
  links: OnDemandLink[];
  searchUrl: string;
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  indexError: string | null;
};

/** A cached empty result cannot establish that the university has no videos now. */
export function onDemandNotice(data: OnDemandCourse | null, loading = false, failed = false):
  "loading" | "unverified" | "stale" | "missing" | null {
  if (!data) return loading ? "loading" : "unverified";
  if (failed || data.indexState === "stale") return data.lastSuccessAt ? "stale" : "unverified";
  if (data.indexState !== "fresh" || !data.currentTermVerified) return "unverified";
  if (data.retakeTerm && data.links.some(link =>
    (link.term === data.retakeTerm || link.term === data.previousTerm)
    && link.lectureCount > 0
    && (data.campus !== "regional" || link.campus === "regional"))) {
    return null;
  }
  return data.links.some(link => link.term === data.currentTerm && link.lectureCount > 0 && (data.campus !== "regional" || link.campus === "regional")) ? null : "missing";
}

export function onDemandUpdatedDate(value: string | null, lang: "th" | "en"): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat(lang === "th" ? "th-TH" : "en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok",
  }).format(date);
}
