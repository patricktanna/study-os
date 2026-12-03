/**
 * The public help and support pages (store launch, STORE_FIX_SPEC D21 and 3.4; client/src/support/):
 * https://termtrail.com/support/ and /support/en/, the "Support URL" of both store listings. They
 * are made by the legal pages' own strict parser and renderer (imported unchanged), so: the texts are
 * complete and say the same thing in both languages; they say the app is independent of every
 * university; they give one contact, the address the privacy policy already publishes, and no phone
 * number; they never name a store or platform a listing would object to, nor "beta" or "trial" (D28);
 * they link to the privacy and delete-account pages in their own language; the pages load nothing
 * from another site and keep every address inside a sub-path; the offline worker lets a visit reach
 * them; and the privacy work's four legal pages are left exactly as they were.
 *
 * Client modules are imported at run time and typed by hand (as in legalPages.test.ts): they import
 * each other with .ts extensions, which the server's typecheck does not take.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const url = (rel: string) => new URL(`../../${rel}`, import.meta.url);
const read = (rel: string) => readFileSync(url(rel), "utf8");
const readSupport = (name: string) => read(`client/src/support/${name}`);
const readLegal = (name: string) => read(`client/src/legal/${name}`);

type Inline = { t: "text" | "b"; v: string } | { t: "a"; v: string; href: string };
type Block = { t: "h1" | "h2" | "h3"; id: string; inl: Inline[] } | { t: "p"; inl: Inline[] } | { t: "ul" | "ol"; items: Inline[][] };
type Lang = "th" | "en";
type Page = { fileName: string; html: string };
type Pages = (a: { base: string; read: (n: string) => string; appName: (l: Lang) => string }) => Page[];

const { parseLegal, docTitle } = (await import(url("client/src/legal/legalDoc.ts").href)) as {
  parseLegal: (source: string, vars: { app: string; version: string }) => Block[];
  docTitle: (blocks: Block[]) => string;
};
const policy = (await import(url("client/src/legal/policy.ts").href)) as {
  CONTACT_EMAIL: string;
  POLICY_VERSION: string;
  formatPolicyDate: (iso: string, lang: Lang) => string;
};
const { legalPageFiles, noscriptLinks } = (await import(url("client/src/legal/legalHtml.ts").href)) as {
  legalPageFiles: Pages;
  noscriptLinks: (a: { base: string; read: (n: string) => string; appName: (l: Lang) => string }) => string;
};
const { SUPPORT_LANGS, supportPath, supportPageFiles } = (await import(url("client/src/support/supportPages.ts").href)) as {
  SUPPORT_LANGS: readonly Lang[];
  supportPath: (lang: Lang) => string;
  supportPageFiles: Pages;
};
const { appName } = (await import(url("client/src/brand.ts").href)) as { appName: (l: Lang) => string };

const LANGS: Lang[] = ["th", "en"];
const vars = (lang: Lang) => ({ app: appName(lang), version: policy.formatPolicyDate(policy.POLICY_VERSION, lang) });
const source = (lang: Lang) => readSupport(`support.${lang}.md`);
const blocks = (lang: Lang) => parseLegal(source(lang), vars(lang));
const inlines = (bs: Block[]) => bs.flatMap((b) => ("inl" in b ? [b.inl] : b.items)).flat();
const hrefs = (bs: Block[]) => inlines(bs).flatMap((p) => (p.t === "a" ? [p.href] : []));

/** The owner's sentence (STORE_FIX_SPEC 3.4), word for word. */
const NOT_AFFILIATED: Record<Lang, string> = {
  en: "{app} is an independent app. It is not affiliated with Ramkhamhaeng University or any other university.",
  th: "{app} เป็นแอปอิสระ ไม่มีส่วนเกี่ยวข้องกับมหาวิทยาลัยรามคำแหงหรือมหาวิทยาลัยอื่นใด",
};

describe("the support texts", () => {
  it("exist in Thai and English and pass the legal texts' strict parser, each with one title first", () => {
    expect([...SUPPORT_LANGS]).toEqual(LANGS);
    for (const lang of LANGS) {
      const bs = blocks(lang);
      expect(bs[0]?.t, lang).toBe("h1");
      expect(bs.filter((b) => b.t === "h1"), lang).toHaveLength(1);
      expect(docTitle(bs).length, lang).toBeGreaterThan(0);
    }
    expect(docTitle(blocks("en"))).toBe(`${appName("en")}: help and support`);
    expect(docTitle(blocks("th"))).toBe(`ความช่วยเหลือของ ${appName("th")}`);
  });

  it("never spell the product's name (only {app}; the address termtrail.com is fine)", () => {
    for (const lang of LANGS) {
      for (const name of new Set([appName("th"), appName("en"), "StudyOS"])) expect(source(lang).includes(name), `${lang}: ${name}`).toBe(false);
    }
  });

  it("say the same thing in both languages: the same headings, lists, bold words and links, in the same order", () => {
    const shape = (bs: Block[]) => bs.map((b) => (b.t === "ul" || b.t === "ol" ? `${b.t}${b.items.length}` : b.t));
    const bolds = (bs: Block[]) => inlines(bs).filter((p) => p.t === "b").length;
    const [th, en] = LANGS.map(blocks);
    expect(shape(th!)).toEqual(shape(en!));
    expect(bolds(th!)).toBe(bolds(en!));
    // The same links, each to the page in its own language.
    expect(hrefs(th!)).toEqual(hrefs(en!).map((h) => h.replace(/\/en\/$/, "/")));
  });

  it("say that the app is independent of every university, in the owner's words, and who makes it", () => {
    for (const lang of LANGS) {
      expect(source(lang), lang).toContain(NOT_AFFILIATED[lang]);
      expect(source(lang), lang).toContain("Patrick Tanna");
    }
  });

  it("give one contact: hello@termtrail.com, the address the privacy policy already publishes", () => {
    expect(policy.CONTACT_EMAIL).toBe("hello@termtrail.com");
    for (const lang of LANGS) {
      const text = source(lang);
      const addresses = [...text.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)].map((m) => m[0]);
      expect(addresses.length, lang).toBeGreaterThan(0);
      expect(new Set(addresses), lang).toEqual(new Set([policy.CONTACT_EMAIL]));
      expect(text, lang).toContain(`[${policy.CONTACT_EMAIL}](mailto:${policy.CONTACT_EMAIL})`);
    }
  });

  it("give no phone number, never name Android or Google Play, and never say beta or trial (D28)", () => {
    for (const lang of LANGS) {
      const text = source(lang);
      // A phone-number-like run: 9 or more digits, whatever spaces, dots, dashes or brackets are between them.
      for (const m of text.matchAll(/[+\d][\d\s().-]*\d/g)) expect(m[0].replace(/\D/g, "").length, `${lang}: ${m[0]}`).toBeLessThan(9);
      expect(text, lang).not.toMatch(/android|google play/i);
      expect(text, lang).not.toMatch(/beta|trial|เบต้า|ทดลอง/i);
    }
  });

  it("link to the privacy policy and the delete-account page in their own language", () => {
    expect(hrefs(blocks("th")).filter((h) => h.startsWith("/")).sort()).toEqual(["/delete-account/", "/privacy/"]);
    expect(hrefs(blocks("en")).filter((h) => h.startsWith("/")).sort()).toEqual(["/delete-account/en/", "/privacy/en/"]);
  });
});

describe("the support pages", () => {
  const pages = supportPageFiles({ base: "", read: readSupport, appName });
  const byName = Object.fromEntries(pages.map((p) => [p.fileName, p.html]));

  it("are exactly /support/ and /support/en/", () => {
    expect(pages.map((p) => p.fileName).sort()).toEqual(["support/en/index.html", "support/index.html"]);
    expect(supportPath("th")).toBe("/support/");
    expect(supportPath("en")).toBe("/support/en/");
  });

  it("each has its language, its title, a way home and the other language", () => {
    for (const lang of LANGS) {
      const html = byName[`${supportPath(lang).slice(1)}index.html`]!;
      expect(html.startsWith("<!doctype html>")).toBe(true);
      expect(html).toContain(`<html lang="${lang}"`);
      expect(/<title>([^<]+)<\/title>/.exec(html)?.[1], lang).toBe(docTitle(blocks(lang)));
      expect(html).toContain('href="/"');
      // The renderer's language switch (legalPath with "support") lands on the other support page.
      expect(html).toContain(`href="${supportPath(lang === "th" ? "en" : "th")}"`);
      expect(html).toContain(lang === "th" ? ">English</a>" : ">ภาษาไทย</a>");
    }
  });

  it("load nothing from another site: no script, no image, nothing fetched from an outside address", () => {
    for (const p of pages) {
      expect(p.html, p.fileName).not.toContain("<script");
      expect(p.html, p.fileName).not.toContain('src="http');
      expect(p.html, p.fileName).not.toMatch(/<img|<iframe|<object|<embed|@import|url\(/i);
      for (const m of p.html.matchAll(/\b(src|href)="([^"]*)"/g)) {
        expect(m[1], p.fileName).toBe("href");
        expect(/^\/|^mailto:|^https:/.test(m[2]!), `${p.fileName}: ${m[2]}`).toBe(true);
      }
    }
  });

  it("link the policy and the delete page in the page's own language", () => {
    expect(byName["support/index.html"]).toContain('href="/privacy/"');
    expect(byName["support/index.html"]).toContain('href="/delete-account/"');
    expect(byName["support/en/index.html"]).toContain('href="/privacy/en/"');
    expect(byName["support/en/index.html"]).toContain('href="/delete-account/en/"');
    expect(byName["support/en/index.html"]).toContain('href="mailto:hello@termtrail.com"');
  });

  it("keep every address inside a sub-path when the site is served under one", () => {
    for (const p of supportPageFiles({ base: "/termtrail", read: readSupport, appName })) {
      const internal = [...p.html.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]!);
      expect(internal.length, p.fileName).toBeGreaterThan(3);
      for (const h of internal) expect(h.startsWith("/termtrail/"), `${p.fileName}: ${h}`).toBe(true);
    }
  });
});

describe("the build and the offline worker", () => {
  const config = read("client/vite.config.ts");

  it("vite.config.ts makes them with a plugin of their own, after the legal pages and before the offline worker", () => {
    expect(config).toContain('import { supportPageFiles } from "./src/support/supportPages.ts"');
    expect(config).toContain("./src/support/${name}");
    expect(config.indexOf("supportPages(),")).toBeGreaterThan(config.indexOf("legalPages(),"));
    expect(config.indexOf("supportPages()")).toBeLessThan(config.indexOf("VitePWA("));
  });

  it("the offline worker never answers a visit to them with the app", () => {
    // Parsed as in signIn.test.ts.
    const list = /navigateFallbackDenylist: \[([^\]]*)\]/.exec(config)!;
    const patterns = list[1]!.split(",").map((p) => p.trim()).filter(Boolean).map((p) => new RegExp(p.slice(1, p.lastIndexOf("/"))));
    expect(list[1]).toContain("/\\/support(\\/|$)/");
    const denied = (path: string) => patterns.some((p) => p.test(path));
    for (const path of ["/support", "/support/", "/support/en/", "/termtrail/support/"]) expect(denied(path), path).toBe(true);
    for (const path of ["/supporters", "/notes/support-x"]) expect(denied(path), path).toBe(false);
  });

  it("the privacy work's legal pages are left as they were: four pages, four <noscript> links, none of them support", () => {
    expect(legalPageFiles({ base: "", read: readLegal, appName }).map((p) => p.fileName).sort())
      .toEqual(["delete-account/en/index.html", "delete-account/index.html", "privacy/en/index.html", "privacy/index.html"]);
    const links = [...noscriptLinks({ base: "", read: readLegal, appName }).matchAll(/<a href="([^"]+)"/g)].map((m) => m[1]);
    expect(links.sort()).toEqual(["/delete-account/", "/delete-account/en/", "/privacy/", "/privacy/en/"]);
    expect(read("client/index.html")).not.toContain("support");
  });
});
