/**
 * The public help and support pages (store launch, STORE_FIX_SPEC D21), made at build time
 * (vite.config.ts → dist/support/…): /support/ in Thai and /support/en/ in English, the "Support
 * URL" both store listings give. Written in support.th.md and support.en.md and turned into pages by
 * the legal pages' own strict parser and renderer, so they look like the privacy pages, work
 * without JavaScript, load nothing from another site, and an unfinished text stops the build.
 *
 * The legal modules (src/legal/*) are imported unchanged, never edited: they belong to the privacy
 * work, whose tests count exactly four legal pages and four <noscript> links in index.html. So the
 * support pages are not one of the legal documents: they have their own files, this module, their
 * own build plugin and their own test (server/test/supportPage.test.ts).
 * Pure: imports only the legal renderer.
 */
import { SUPPORT_STYLE, supportContactHtml } from "./supportContact.ts";
import type { PublicDocId } from "../legal/legalDoc.ts";
import { renderLegalPage } from "../legal/legalHtml.ts";

export const SUPPORT_LANGS = ["th", "en"] as const;

/** The support page, from the top of the site (always with the trailing slash). */
export function supportPath(lang: "th" | "en"): string {
  return `/support/${lang === "en" ? "en/" : ""}`;
}

/**
 * Both pages: [{ fileName: "support/index.html", html }, { fileName: "support/en/index.html", html }].
 * `base` is "" or a sub-path such as "/termtrail" (no trailing slash); `read` gets a file of
 * src/support/ by name (the build reads them from disk, the test too).
 *
 * Why the cast of "support" to PublicDocId is safe: renderLegalPage uses `doc` for one thing only,
 * the link to the other language, legalPath(doc, lang), which is `/${doc}/` or `/${doc}/en/`, that
 * is exactly supportPath(). Links inside the text are resolved from their own address (a link to
 * /privacy/ or /delete-account/ goes to that page in the page's language), never from `doc`.
 * The test checks both language links, so a change to the renderer that used `doc` otherwise fails.
 */
export function supportPageFiles({ base, read, appName }: { base: string; read: (fileName: string) => string; appName: (lang: "th" | "en") => string }): { fileName: string; html: string }[] {
  return SUPPORT_LANGS.map((lang) => ({
    fileName: `${supportPath(lang).slice(1)}index.html`,
    html: renderLegalPage({ doc: "support" as unknown as PublicDocId, lang, base, appName: appName(lang), source: read(`support.${lang}.md`) }).replace("</style>", `${SUPPORT_STYLE}</style>`).replace(/(<h1[^>]*>.*?<\/h1>)/, `$1\n${supportContactHtml(lang, base, false)}`),
  }));
}
