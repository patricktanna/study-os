/**
 * Fonts ship with the app (owner 2026-12-02, decision 4(l)): no request to fonts.googleapis.com or
 * fonts.gstatic.com from the app, for any font choice. Every font is an SIL Open Font License font
 * bundled from its Fontsource package (client/src/fonts.ts), with its licence shipped beside it.
 */
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../../", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");
const GOOGLE_FONTS = /fonts\.googleapis\.com|fonts\.gstatic\.com/;
const TEXT = /\.(html|js|mjs|cjs|ts|tsx|css|json|md|txt|svg|webmanifest|xml|plist|swift|java)$/;

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/** FONTS in client/src/theme.ts: id and family name, in order. */
const fonts = [...read("client/src/theme.ts").matchAll(/\{ id: "([\w-]+)", kind: "\w+", loops: \w+, family: "([^"]+)" \}/g)].map((m) => ({ id: m[1]!, family: m[2]! }));
const DEFAULT = /export const DEFAULT_FONT: FontId = "([\w-]+)"/.exec(read("client/src/theme.ts"))![1]!;
const fontsTs = read("client/src/fonts.ts");
/** The body of one of fonts.ts's maps. */
const block = (name: string) => fontsTs.slice(fontsTs.indexOf(`export const ${name}`), fontsTs.indexOf("};", fontsTs.indexOf(`export const ${name}`)));
/** The Fontsource files one entry of a map loads: [package, file]. */
const loads = (map: string, id: string) => {
  const line = block(map).split("\n").find((l) => l.trimStart().startsWith(id.includes("-") ? `"${id}":` : `${id}:`)) ?? "";
  return [...line.matchAll(/import\("@fontsource\/([\w-]+)\/([\w-]+\.css)"\)/g)].map((m) => [m[1]!, m[2]!] as const);
};
const packageDir = (pkg: string) => join(root, "node_modules/@fontsource", pkg);
const familyOf = (pkg: string) => /font-family: '([^']+)'/.exec(readFileSync(join(packageDir(pkg), "400.css"), "utf8"))?.[1];
const WEIGHTS = ["300.css", "400.css", "500.css", "600.css", "700.css"];

describe("no page of the app asks Google for fonts", () => {
  it("names neither Google font host anywhere the app is built from or shipped", () => {
    const files = [
      join(root, "client/index.html"),
      ...walk(join(root, "client/src")),
      ...walk(join(root, "client/public")),
      ...walk(join(root, "native/www")),
      ...walk(join(root, "server/src")),
      // The built app, when there is one. deploy/update.sh builds into client/dist.next and tests
      // BEFORE swapping it in, so during a deploy that is the build about to ship (client/dist is still
      // the live, older one; the first deploy of 2026-12-03 failed here on the old build's font links).
      ...walk(join(root, existsSync(join(root, "client/dist.next")) ? "client/dist.next" : "client/dist")),
    ].filter((f) => TEXT.test(f));
    expect(files.length).toBeGreaterThan(50);
    const offenders = files.filter((f) => GOOGLE_FONTS.test(readFileSync(f, "utf8"))).map((f) => f.slice(root.length));
    expect(offenders, "a Google font address is back (or client/dist is from before this change: run npm run build)").toEqual([]);
  });

  it("loads nothing from another site in index.html, and tells the browser to refuse fonts from other sites", () => {
    const html = read("client/index.html");
    expect(html).not.toMatch(/<link[^>]+href="(https?:)?\/\//);
    expect(html).not.toMatch(/<script[^>]+src="(https?:)?\/\//);
    const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1];
    expect(csp).toBeDefined();
    const rule = (name: string) => csp!.split(";").map((r) => r.trim()).find((r) => r.startsWith(`${name} `));
    expect(rule("font-src")).toBe("font-src 'self' data:");
    expect(rule("style-src")).toBe("style-src 'self' 'unsafe-inline' https://accounts.google.com");
    // Before anything that could load a stylesheet or font.
    expect(html.indexOf("Content-Security-Policy")).toBeLessThan(html.indexOf("<link"));
  });
});

describe("every font choice ships with the app", () => {
  it("reads the eight choices from theme.ts", () => {
    expect(fonts.map((f) => f.id)).toEqual(["plex-looped", "sarabun", "noto-looped", "plex", "noto-sans", "noto-serif", "trirong", "taviraj"]);
    expect(DEFAULT).toBe("plex-looped");
  });

  it("bundles the default's five weights in the main CSS", () => {
    const main = read("client/src/main.tsx");
    const imported = [...main.matchAll(/^import "@fontsource\/([\w-]+)\/([\w-]+\.css)";$/gm)].map((m) => [m[1], m[2]]);
    expect(imported.map((i) => i[1])).toEqual(WEIGHTS);
    const pkg = imported[0]![0]!;
    for (const i of imported) expect(i[0]).toBe(pkg);
    expect(familyOf(pkg)).toBe(fonts.find((f) => f.id === DEFAULT)!.family);
  });

  it("has every other choice's five weights, and one for the picker, from the package of that very family", () => {
    for (const font of fonts.filter((f) => f.id !== DEFAULT)) {
      const all = loads("FONT_FILES", font.id);
      expect(all.map((l) => l[1]), font.id).toEqual(WEIGHTS);
      const pkg = all[0]![0];
      for (const l of all) expect(l[0], font.id).toBe(pkg);
      expect(familyOf(pkg), font.id).toBe(font.family);
      expect(loads("PREVIEW_FILES", font.id), font.id).toEqual([[pkg, "500.css"]]);
    }
  });

  it("loads them through fonts.ts only, never by a link to another site", () => {
    const theme = read("client/src/theme.ts");
    expect(theme).toContain("FONT_FILES[font.id]()");
    expect(theme).toContain("Object.values(PREVIEW_FILES)");
    expect(theme).not.toMatch(/createElement\("link"\)|https?:\/\//);
  });
});

describe("every bundled font may be shipped", () => {
  it("is under the SIL Open Font License, pinned, and its licence is shipped with the app", () => {
    const client = JSON.parse(read("client/package.json")) as { dependencies: Record<string, string> };
    const packages = [...new Set([...fontsTs.matchAll(/@fontsource\/([\w-]+)\//g), ...read("client/src/main.tsx").matchAll(/@fontsource\/([\w-]+)\//g)].map((m) => m[1]!))];
    expect(packages.length).toBe(8);
    for (const pkg of packages) {
      expect(client.dependencies[`@fontsource/${pkg}`], pkg).toMatch(/^\d+\.\d+\.\d+$/);
      const licence = readFileSync(join(packageDir(pkg), "LICENSE"), "utf8");
      expect(licence, pkg).toContain("SIL OPEN FONT LICENSE");
      expect(JSON.parse(readFileSync(join(packageDir(pkg), "package.json"), "utf8")).license, pkg).toBe("OFL-1.1");
      expect(read(`client/public/licenses/fonts/${pkg}.txt`), pkg).toBe(licence);
    }
  });
});
