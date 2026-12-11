import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("Trail current-term Edit courses discoverability", () => {
  it("keeps Thai and English i18n parity for current-term over-limit clarification keys", () => {
    const src = read("client/src/i18n.tsx");
    for (const key of [
      "trail.nowOverLimitTitle",
      "trail.nowOverLimitBody",
      "trail.nowOverLimitPassedBtn",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
  });

  it("supports compact header sizing and optional tourTarget on EditCoursesButton (TH & EN)", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { EditCoursesButton } = await import(
      new URL("../../client/src/components/TermCourses.tsx", import.meta.url).href
    );

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const headerBtn = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(EditCoursesButton, { count: 14, onClick: () => {}, compact: true })),
    );
    expect(headerBtn).toContain("แก้ไขวิชา (14)");
    expect(headerBtn).toContain('data-tour="trail-courses-btn"');
    expect(headerBtn).toContain("min-h-11");
    expect(headerBtn).toContain("text-xs");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const bottomBtn = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(EditCoursesButton, { count: 14, onClick: () => {}, tourTarget: false })),
    );
    expect(bottomBtn).toContain("Edit courses (14)");
    expect(bottomBtn).not.toContain('data-tour="trail-courses-btn"');
    expect(bottomBtn).toContain("text-sm");
  });

  it("places compact EditCoursesButton in the current-term header above the course list and surfaces over-limit passed-courses hint", () => {
    const src = read("client/src/screens/Trail.tsx");
    const headerRowIdx = src.indexOf('t("trail.adjustTermLoad")');
    const compactBtnIdx = src.indexOf("<EditCoursesButton count={registeredCount} onClick={() => setEditing(true)} disabled={busy} compact />");
    const listIdx = src.indexOf("nowCourses.map((c) =>");
    const overLimitIdx = src.indexOf("data-current-over-limit-hint");
    const bottomBtnIdx = src.indexOf("<EditCoursesButton count={registeredCount} onClick={() => setEditing(true)} disabled={busy} tourTarget={false} />");

    expect(headerRowIdx).toBeGreaterThan(-1);
    expect(compactBtnIdx).toBeGreaterThan(-1);
    expect(listIdx).toBeGreaterThan(-1);
    expect(overLimitIdx).toBeGreaterThan(-1);
    expect(bottomBtnIdx).toBeGreaterThan(-1);

    expect(compactBtnIdx).toBeLessThan(headerRowIdx);
    expect(headerRowIdx).toBeLessThan(overLimitIdx);
    expect(overLimitIdx).toBeLessThan(listIdx);
    expect(listIdx).toBeLessThan(bottomBtnIdx);
    expect(src).toContain("nowCredits > currentMaxCap");
    expect(src).toContain('t("trail.nowOverLimitPassedBtn")');
  });
});
