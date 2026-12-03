/**
 * Before Walking directions sends her position to Google Maps, the button says so (owner 2026-12-02,
 * decision 4(i)). Her position is read in two places only: the campus map's "Where am I?" (drawn on
 * the map, sent nowhere) and the directions sheet, which puts it in the Google map's address. The
 * line under the button is shown before the tap; the position is read only after it.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../../", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");
const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
const clientFiles = walk(join(root, "client/src")).filter((f) => /\.(ts|tsx)$/.test(f));
const rel = (f: string) => f.slice(root.length);

/** "key": "value" pairs of one language in client/src/i18n.tsx. */
function strings(lang: "th" | "en"): Map<string, string> {
  const i18n = read("client/src/i18n.tsx");
  const enAt = i18n.indexOf("\n  en: {");
  const part = lang === "th" ? i18n.slice(0, enAt) : i18n.slice(enAt);
  return new Map([...part.matchAll(/^\s+"([\w.-]+)": ("(?:[^"\\]|\\.)*"),?$/gm)].map((m) => [m[1]!, JSON.parse(m[2]!) as string]));
}

describe("her position goes to Google in one place only", () => {
  it("is read only on the campus map and in the directions sheet", () => {
    const reading = clientFiles.filter((f) => /getCurrentPosition\(|watchPosition\(/.test(readFileSync(f, "utf8"))).map(rel).sort();
    expect(reading).toEqual(["client/src/components/Directions.tsx", "client/src/screens/CampusMap.tsx"]);
  });

  it("goes into a Google address only in the directions sheet, and the campus map sends it nowhere", () => {
    const embedding = clientFiles.filter((f) => !f.endsWith("maps/locate.ts") && /\bembedUrl\(/.test(readFileSync(f, "utf8"))).map(rel);
    expect(embedding).toEqual(["client/src/components/Directions.tsx"]);
    const map = read("client/src/screens/CampusMap.tsx");
    expect(map).not.toMatch(/\bembedUrl\(|postJSON|putJSON|fetch\(/);
  });
});

describe("the button says so before the tap", () => {
  const source = read("client/src/components/Directions.tsx");
  const button = source.slice(source.indexOf("export function DirectionsButton"), source.indexOf("function DirectionsSheet"));
  const sheet = source.slice(source.indexOf("function DirectionsSheet"));

  it("shows the line under the button, tied to it for screen readers, whether or not the sheet is open", () => {
    expect(button).toContain('"map.sendsPosition"');
    expect(button).toContain('"map.opensGoogle"');
    expect(button).toMatch(/aria-describedby=\{key !== undefined \? noteId : undefined\}/);
    expect(button).toMatch(/<p id=\{noteId\}/);
    // The line is not inside the `open &&` branch: it is there before any tap.
    const line = button.indexOf("<p id={noteId}");
    const opened = button.indexOf("{open && key && <DirectionsSheet");
    expect(line).toBeGreaterThan(0);
    expect(line).toBeLessThan(opened);
  });

  it("reads her position only once the sheet is open, after the tap", () => {
    expect(button).not.toMatch(/geolocation|getCurrentPosition/);
    expect(sheet).toContain("getCurrentPosition(");
    // An ordinary tap opens the sheet only when the site has a map key; otherwise it is a plain link.
    expect(button).toMatch(/if \(!key \|\| e\.metaKey/);
  });

  it("has the words in Thai and English, naming Google Maps and the app", () => {
    const i18n = read("client/src/i18n.tsx");
    for (const key of ["map.sendsPosition", "map.opensGoogle"]) expect(i18n.split(`"${key}":`).length - 1, key).toBe(2);
    for (const lang of ["th", "en"] as const) {
      const words = strings(lang);
      expect(words.get("map.sendsPosition"), lang).toContain("Google Maps");
      expect(words.get("map.sendsPosition"), lang).toContain("{app}");
      expect(words.get("map.opensGoogle"), lang).toContain("Google Maps");
    }
  });
});
