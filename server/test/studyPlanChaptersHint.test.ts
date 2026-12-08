import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

afterEach(() => vi.unstubAllGlobals());

describe("StudyPlan courses & chapters discoverability", () => {
  it("renders CoursesChaptersHeading with an unobtrusive InfoTip in Thai and English", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { CoursesChaptersHeading } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlTh = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CoursesChaptersHeading)));
    expect(htmlTh).toContain("วิชาและบท");
    expect(htmlTh).toContain("วิธีดูจำนวนบทของแต่ละวิชา");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlEn = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CoursesChaptersHeading)));
    expect(htmlEn).toContain("Courses &amp; chapters");
    expect(htmlEn).toContain("Where to find chapter counts");
  });

  it("keeps Thai and English i18n parity for chapter info tip keys", () => {
    const src = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of ["sp.chaptersInfoAria", "sp.chaptersInfoBody"]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches).toHaveLength(2);
    }
  });
});
