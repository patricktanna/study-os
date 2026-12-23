import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("Trail future-term pending retake badge & discoverability", () => {
  it("keeps Thai and English i18n parity for upcoming retake badge and hints", () => {
    const src = read("client/src/i18n.tsx");
    for (const key of [
      "trail.retakeTag",
      "trail.upcomingInfoAria",
      "trail.upcomingInfoBody",
      "trail.upcomingRetakeNote",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
    expect(src).not.toContain("Termtrail");
  });

  it("renders RetakeTag in both Thai and English", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { RetakeTag } = await import(new URL("../../client/src/components/CourseTitle.tsx", import.meta.url).href);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const thHtml = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(RetakeTag)));
    expect(thHtml).toContain("data-retake-tag");
    expect(thHtml).toContain("รอสอบซ่อม");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const enHtml = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(RetakeTag)));
    expect(enHtml).toContain("data-retake-tag");
    expect(enHtml).toContain("Awaiting retake");
  });

  it("surfaces RetakeTag on future-term cards, FutureTermPicker, and adds an InfoTip + conditional note on Trail", () => {
    const trailSrc = read("client/src/screens/Trail.tsx");
    expect(trailSrc).toContain("pendingRetakes.has(c.code) && <RetakeTag />");
    expect(trailSrc).toContain("item.code && pendingRetakes.has(item.code) && <RetakeTag />");
    expect(trailSrc).toContain('<InfoTip label={t("trail.upcomingInfoAria")} align="right">');
    expect(trailSrc).toContain("data-upcoming-retake-note");
    expect(trailSrc).toContain("laterHasPendingRetake");
    expect(trailSrc).toContain("pendingRetakes={pendingRetakes}");

    const pickerSrc = read("client/src/components/FutureTermPicker.tsx");
    expect(pickerSrc).toContain("pendingRetakes?: ReadonlySet<string>");
    expect(pickerSrc).toContain("pendingRetakes?.has(opt.code) && <RetakeTag />");
  });
});
