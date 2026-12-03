/**
 * The public legal pages as plain HTML, made at build time (vite.config.ts → dist/privacy/…,
 * dist/delete-account/…): /privacy/ and /delete-account/ in Thai, /privacy/en/ and
 * /delete-account/en/ in English. They work signed out, without JavaScript, inside both apps and
 * for Google's and Apple's checks, and they load NOTHING from another site: no script, no image, no
 * web font (the system's own Thai and Latin fonts), so reading the policy tells nobody else.
 * Pure: imports only the other legal modules.
 */
import { docTitle, legalDocOfPath, legalPath, parseLegal, sitePathIn, type Block, type Inline, type LegalLang, type PublicDocId } from "./legalDoc.ts";
import { formatPolicyDate, POLICY_VERSION } from "./policy.ts";

/** The pages' own colours (they do not follow the app's theme). Each text colour is at least 4.5:1 on its background (legalPages.test.ts). */
export const PAGE_COLOURS = {
  light: { bg: "#ffffff", fg: "#1f2937", link: "#3730a3" },
  dark: { bg: "#0f172a", fg: "#e5e7eb", link: "#a5b4fc" },
} as const;

const PUBLIC_DOCS: readonly PublicDocId[] = ["privacy", "delete-account"];
const LANGS: readonly LegalLang[] = ["th", "en"];

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Where a link in a legal text goes on the built site. */
function hrefOf(href: string, base: string, lang: LegalLang): string {
  const doc = legalDocOfPath(href);
  if (doc) return `${base}${legalPath(doc, lang)}`;
  if (href.startsWith("/")) return `${base}${sitePathIn(href, lang)}`;
  return href; // https: or mailto:
}

function inlineHtml(inl: Inline[], base: string, lang: LegalLang): string {
  return inl.map((p) => {
    if (p.t === "text") return esc(p.v);
    if (p.t === "b") return `<strong>${esc(p.v)}</strong>`;
    const external = p.href.startsWith("https:") ? ' rel="noopener noreferrer"' : "";
    return `<a href="${esc(hrefOf(p.href, base, lang))}"${external}>${esc(p.v)}</a>`;
  }).join("");
}

function blocksHtml(blocks: Block[], base: string, lang: LegalLang): string {
  return blocks.map((b) => {
    if (b.t === "p") return `<p>${inlineHtml(b.inl, base, lang)}</p>`;
    if (b.t === "ul" || b.t === "ol") return `<${b.t}>${b.items.map((i) => `<li>${inlineHtml(i, base, lang)}</li>`).join("")}</${b.t}>`;
    return `<${b.t} id="${b.id}">${inlineHtml(b.inl, base, lang)}</${b.t}>`;
  }).join("\n");
}

const STYLE = `
:root{color-scheme:light dark;--bg:${PAGE_COLOURS.light.bg};--fg:${PAGE_COLOURS.light.fg};--link:${PAGE_COLOURS.light.link}}
@media (prefers-color-scheme:dark){:root{--bg:${PAGE_COLOURS.dark.bg};--fg:${PAGE_COLOURS.dark.fg};--link:${PAGE_COLOURS.dark.link}}}
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.75 system-ui,-apple-system,"Segoe UI","Noto Sans Thai","Sukhumvit Set","Leelawadee UI",Tahoma,sans-serif;padding:max(.75rem,env(safe-area-inset-top)) max(1.25rem,env(safe-area-inset-right)) max(2.5rem,env(safe-area-inset-bottom)) max(1.25rem,env(safe-area-inset-left))}
header,main{max-width:42rem;margin:0 auto}
header{display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap}
a{color:var(--link);text-decoration:underline;text-underline-offset:2px}
.nav{display:inline-flex;align-items:center;min-height:44px;padding:0 .25rem;font-weight:600}
h1{font-size:1.75rem;line-height:1.3;margin:1.25rem 0 1rem}
h2{font-size:1.25rem;line-height:1.4;margin:2rem 0 .5rem}
h3{font-size:1.05rem;line-height:1.4;margin:1.5rem 0 .25rem}
p{margin:.75rem 0}
ul,ol{padding-left:1.4rem;margin:.75rem 0}
li{margin:.4rem 0}
`.trim();

/** One public page, complete. `base` is "" or a sub-path such as "/termtrail" (no trailing slash). */
export function renderLegalPage({ doc, lang, base, appName, source }: { doc: PublicDocId; lang: LegalLang; base: string; appName: string; source: string }): string {
  const blocks = parseLegal(source, { app: appName, version: formatPolicyDate(POLICY_VERSION, lang) });
  const title = docTitle(blocks);
  const other: LegalLang = lang === "th" ? "en" : "th";
  const otherName = other === "th" ? "ภาษาไทย" : "English"; // always in its own language, as the app's language button
  return `<!doctype html>
<html lang="${lang}" translate="no">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<title>${esc(title)}</title>
<link rel="icon" type="image/svg+xml" href="${esc(base)}/favicon.svg">
<style>${STYLE}</style>
</head>
<body>
<header>
<a class="nav" href="${esc(base)}/">← ${esc(appName)}</a>
<a class="nav" href="${esc(base + legalPath(doc, other))}" lang="${other}" hreflang="${other}">${otherName}</a>
</header>
<main>
${blocksHtml(blocks, base, lang)}
</main>
</body>
</html>
`;
}

/** The legal markdown files, read by the caller (the build reads them from disk, tests too). */
type Read = (fileName: string) => string;

/** Every public page: [{ fileName: "privacy/index.html", html }, …]. */
export function legalPageFiles({ base, read, appName }: { base: string; read: Read; appName: (lang: LegalLang) => string }): { fileName: string; html: string }[] {
  return PUBLIC_DOCS.flatMap((doc) => LANGS.map((lang) => ({
    fileName: `${legalPath(doc, lang).slice(1)}index.html`,
    html: renderLegalPage({ doc, lang, base, appName: appName(lang), source: read(`${doc}.${lang}.md`) }),
  })));
}

/**
 * For index.html: the four pages as plain links in a <noscript>, so a visitor (or a checker) without
 * JavaScript still finds the policy and the delete page from the front page. Each link is named by
 * its document's own title, so there is no second copy of any wording.
 */
export function noscriptLinks({ base, read, appName }: { base: string; read: Read; appName: (lang: LegalLang) => string }): string {
  const links = PUBLIC_DOCS.flatMap((doc) => LANGS.map((lang) => {
    const title = docTitle(parseLegal(read(`${doc}.${lang}.md`), { app: appName(lang), version: POLICY_VERSION }));
    return `<a href="${esc(base + legalPath(doc, lang))}" lang="${lang}">${esc(title)}</a>`;
  }));
  return `<noscript><p>${links.join(" · ")}</p></noscript>`;
}
