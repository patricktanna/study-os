/**
 * THE reader of the legal texts (client/src/legal/*.md): the privacy policy, the delete-account
 * page, the privacy notice and the "what changed" text. Nothing else reads those files.
 *
 * A deliberately small, strict Markdown: `# ` title (once, first), `## ` and `### ` headings,
 * paragraphs, `- ` and `1. ` lists, `**bold**` and `[text](address)`. Anything else is an error,
 * with its line number, and so is anything that looks unfinished: a `[placeholder]`, an unknown
 * `{name}`, TODO/TBD/FIXME/XXX, raw HTML, or a link that is not https:, mailto: or a page of this
 * site. The build reads the files through here too (vite.config.ts), so an unfinished text stops
 * the build, not only a test. Pure: no imports, safe for the build, the app and the server's tests.
 */

export type Inline = { t: "text"; v: string } | { t: "b"; v: string } | { t: "a"; v: string; href: string };
type Heading<T extends string> = { t: T; id: string; inl: Inline[] };
type List<T extends string> = { t: T; items: Inline[][] };
export type Block = Heading<"h1"> | Heading<"h2"> | Heading<"h3"> | { t: "p"; inl: Inline[] } | List<"ul"> | List<"ol">;
export type LegalDocId = "privacy" | "delete-account" | "notice" | "changes";
/** The documents that are also public pages of their own. */
export type PublicDocId = "privacy" | "delete-account";
export type LegalLang = "th" | "en";

const HTTPS = /^https:\/\/[^\s"'<>\\]+$/;
const MAILTO = /^mailto:[^\s@"'<>\\]+@[^\s@"'<>\\]+$/;
// A page of this site; never "//host…", which a browser reads as another site.
const SAME_SITE = /^\/(?!\/)[A-Za-z0-9/_#.-]*$/;

/** Is this an address a legal text may link to? */
export function allowedHref(href: string): boolean {
  return HTTPS.test(href) || MAILTO.test(href) || SAME_SITE.test(href);
}

function fail(line: number, why: string): never {
  throw new Error(`legal text, line ${line}: ${why}`);
}

/** `**bold**` and `[text](address)`; anything else bracket-like left over is a placeholder. */
function inline(text: string, line: number): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*([^*]+?)\*\*|\[([^\][]+)\]\(([^()\s]+)\)/g;
  let at = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > at) out.push({ t: "text", v: text.slice(at, m.index) });
    if (m[1] !== undefined) out.push({ t: "b", v: m[1] });
    else {
      const href = m[3]!;
      if (!allowedHref(href)) fail(line, `link to "${href}" (only https:, mailto: or a page of this site)`);
      out.push({ t: "a", v: m[2]!, href });
    }
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ t: "text", v: text.slice(at) });
  for (const part of out) {
    if (/[[\]]/.test(part.v)) fail(line, `"[" or "]" left in the text (a placeholder?): ${part.v.trim()}`);
    if (part.v.includes("**")) fail(line, `unclosed "**": ${part.v.trim()}`);
  }
  return out;
}

/**
 * Parse a legal text. `{app}` and `{version}` are filled in; any other `{…}` is an error. Throws on
 * anything unfinished or outside the small syntax above.
 */
export function parseLegal(source: string, vars: { app: string; version: string }): Block[] {
  const text = source.replace(/\r\n?/g, "\n").replace(/\{(app|version)\}/g, (_, k: "app" | "version") => vars[k]);
  const lines = text.split("\n");
  const blocks: Block[] = [];
  let para: { text: string; line: number } | null = null;
  let list: { t: "ul" | "ol"; items: { text: string; line: number }[] } | null = null;
  let headings = 0;

  const flush = () => {
    if (para) blocks.push({ t: "p", inl: inline(para.text, para.line) });
    if (list) blocks.push({ t: list.t, items: list.items.map((i) => inline(i.text, i.line)) });
    para = null;
    list = null;
  };

  lines.forEach((raw, i) => {
    const n = i + 1;
    if (/[{}]/.test(raw)) fail(n, `unknown placeholder: ${raw.trim()}`);
    if (/\b(TODO|TBD|FIXME|XXX)\b|lorem/i.test(raw)) fail(n, `unfinished text: ${raw.trim()}`);
    if (raw.trim() === "") return flush();

    if (/^\s/.test(raw)) {
      // A continuation of the paragraph or list item above.
      const more = raw.trim();
      if (list) { const last = list.items[list.items.length - 1]!; last.text += ` ${more}`; return; }
      if (para) { para.text += ` ${more}`; return; }
      fail(n, "an indented line with nothing above it to continue");
    }

    const heading = /^(#{1,3}) (.+)$/.exec(raw);
    if (heading) {
      flush();
      const level = heading[1]!.length as 1 | 2 | 3;
      if (level === 1 && blocks.length > 0) fail(n, "the title (# ) must be the first thing, and only once");
      const id = level === 1 ? "title" : `s${++headings}`;
      blocks.push({ t: level === 1 ? "h1" : level === 2 ? "h2" : "h3", id, inl: inline(heading[2]!.trim(), n) });
      return;
    }
    if (/^(>|\||<|```|---|\*\*\*|#|\* |\+ )/.test(raw)) fail(n, `not allowed in a legal text: ${raw.trim()}`);

    const ul = /^- (.+)$/.exec(raw);
    const ol = /^\d+\. (.+)$/.exec(raw);
    if (ul || ol) {
      const kind = ul ? "ul" : "ol";
      if (para || (list && list.t !== kind)) flush();
      if (!list) list = { t: kind, items: [] };
      list.items.push({ text: (ul ?? ol)![1]!.trim(), line: n });
      return;
    }

    // Ordinary text: a paragraph. Right after a list it needs a blank line, so the structure is never a guess.
    if (list) fail(n, "put a blank line between a list and the text after it");
    if (para) para.text += ` ${raw.trim()}`;
    else para = { text: raw.trim(), line: n };
  });
  flush();
  return blocks;
}

/** The plain text of some inline content. */
export function inlineText(inl: Inline[]): string {
  return inl.map((p) => p.v).join("");
}

/** The document's title: the text of its `# ` heading ("" without one). */
export function docTitle(blocks: Block[]): string {
  const h1 = blocks.find((b) => b.t === "h1");
  return h1 && "inl" in h1 ? inlineText(h1.inl) : "";
}

/** The public page of a document, from the top of the site (always with the trailing slash). */
export function legalPath(doc: PublicDocId, lang: LegalLang): string {
  return `/${doc}/${lang === "en" ? "en/" : ""}`;
}

/** A link inside a legal text that points at one of the public documents: which one (else null). */
export function legalDocOfPath(href: string): PublicDocId | null {
  const m = /^\/(privacy|delete-account)(?:\/en)?\/?(?:#.*)?$/.exec(href);
  return m ? (m[1] as PublicDocId) : null;
}

/**
 * Other pages of this site that also have an English version at `<page>en/`: the help pages
 * (/support/ and /support/en/, from the store branch). Both languages of a legal text must link the
 * same address (legalPages.test.ts), so they link the Thai one; sitePathIn sends an English reader
 * to the English one, in the app's sheet and on the public pages alike.
 */
const PAGES_WITH_ENGLISH: readonly string[] = ["/support/"];

/**
 * Where a same-site link (not one of the legal documents) goes for a reader of `lang`. The closing
 * slash is optional, as the legal texts write their other same-site links (`/privacy`): `/support`
 * gives `/support/en/` too, never the server's redirect to the Thai page.
 */
export function sitePathIn(href: string, lang: LegalLang): string {
  const m = /^\/([a-z-]+)(?:\/en)?\/?(#.*)?$/.exec(href);
  if (!m || !PAGES_WITH_ENGLISH.includes(`/${m[1]}/`)) return href;
  return `/${m[1]}/${lang === "en" ? "en/" : ""}${m[2] ?? ""}`;
}
