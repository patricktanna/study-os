/**
 * The privacy policy's versions and dates (owner 2026-12-02, decisions 13 and 14). Pure: no imports,
 * so the build (vite.config.ts), the app and the server's tests all read the same values.
 *
 * Every word a student is asked to read lives in this folder (client/src/legal/*.md, Thai and
 * English), and only legalDoc.ts reads those files. The build turns them into the public pages
 * /privacy/ and /delete-account/ (legalHtml.ts); the app shows the same text in its sheet and in
 * the privacy notice (components/LegalDoc.tsx, components/PrivacyNotice.tsx).
 *
 * HOW TO CHANGE THE POLICY (server/test/legalPages.test.ts enforces each step):
 * 1. ANNOUNCE it at least 7 days ahead: write changes.th.md and changes.en.md (what changes, in
 *    plain words), set UPCOMING_CHANGE = { version: <effective date>, announced: <today> }, deploy.
 *    Every signed-in student sees a banner until the date (components/PolicyBanner.tsx).
 * 2. ON the effective date: put the new text in the .md files, append
 *    { version, announced, sha256 } to POLICY_HISTORY, set UPCOMING_CHANGE = null, set the same
 *    POLICY_VERSION in server/src/privacyNotice.ts, deploy. Every student then sees the notice again,
 *    with "What changed", and her acknowledgement of the new version is stored.
 * 3. A TYPO ONLY (nothing a student would read differently): update the current entry's sha256 (and
 *    POLICY_SHA256 in server/src/privacyNotice.ts). Her acknowledgement is stored with the sha256 of
 *    the text she was shown and counts only for that text, so EVERYONE is asked again, with no "what
 *    changed" (the version is the same). Never use this for a change of meaning.
 * While POLICY_STATUS is "interim" (nothing published yet), the text may still change freely under
 * the first version: update its sha256. A production server neither asks for nor records the notice
 * while it is interim (server/src/privacyNotice.ts noticeState), and deploy/update.sh refuses it.
 */

export type PolicyVersion = {
  /** The day this version takes effect, YYYY-MM-DD (Bangkok). It is also the version's name. */
  version: string;
  /** The day the change was announced in the app (null for the first version). */
  announced: string | null;
  /** sha256 of the hashed files (POLICY_FILES) of this version, as server/test/legalPages.test.ts computes it. */
  sha256: string;
};

/**
 * "interim" until the owner approves the final wording; "final" once it may be published. The
 * final wording was written on 2026-12-02 (the policy step); the owner sets "final" after reading
 * it and the checklist in docs/PRIVACY_POLICY_DRAFT.md. The first version a student acknowledges
 * must be the published one.
 */
export const POLICY_STATUS: "interim" | "final" = "final";

export const POLICY_HISTORY: readonly PolicyVersion[] = [
  // Owner 2026-12-06: clarified existing AI inputs/purposes in the initial policy before its
  // effective date, matching Settings. No processing change; keep 7 December and update the
  // fingerprint so an earlier acknowledgement never stands for this clarified text.
  { version: "2026-12-07", announced: null, sha256: "8f2f647bd31a3b88487328a4a32b29f4c5d63b0dab4a15ac23d516f79f8a08ce" },
];

/** The version in force: the last entry. */
export const POLICY_VERSION: string = POLICY_HISTORY[POLICY_HISTORY.length - 1]!.version;
/** The fingerprint of its texts: sent with her acknowledgement, which counts only for this exact text. */
export const POLICY_SHA256: string = POLICY_HISTORY[POLICY_HISTORY.length - 1]!.sha256;

/** A change announced but not yet in force (banner until `version`), or null. */
export const UPCOMING_CHANGE: { version: string; announced: string } | null = {
  version: "2026-12-14",
  announced: "2026-12-07",
};

/** Where students write about their data, deletion and export (decision 13). */
export const CONTACT_EMAIL = "hello@termtrail.com";

/** The files whose text a student acknowledges or relies on; changes.*.md is not hashed. */
export const POLICY_FILES = [
  "privacy.th.md", "privacy.en.md",
  "notice.th.md", "notice.en.md",
  "delete-account.th.md", "delete-account.en.md",
] as const;

/** "2026-12-07" → "7 ธันวาคม 2569" (Thai, Buddhist year) or "7 December 2026". */
export function formatPolicyDate(iso: string, lang: "th" | "en"): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return new Intl.DateTimeFormat(lang === "th" ? "th-TH-u-ca-buddhist" : "en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(d);
}

/** Today in Bangkok, as YYYY-MM-DD. */
export function bangkokToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(now);
}

/** Show the "the policy changes on …" banner today? From the announcement until the day before it takes effect. */
export function policyBannerDue(
  today: string,
  upcoming: { version: string; announced: string } | null = UPCOMING_CHANGE,
  dismissed = false,
): boolean {
  return !!upcoming && today >= upcoming.announced && today < upcoming.version && !dismissed;
}
