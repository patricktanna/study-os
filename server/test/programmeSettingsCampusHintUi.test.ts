import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("ProgrammeSettings campus switch reminder & collapsed summary", () => {
  it("keeps Thai and English i18n parity for profile.campusStudyPlanHint without branding literals", async () => {
    const src = read("client/src/i18n.tsx");
    const matches = [...src.matchAll(/"profile\.campusStudyPlanHint":\s*"([^"]+)"/g)];
    expect(matches).toHaveLength(2);
    for (const [, text] of matches) {
      expect(text).not.toContain("Termtrail");
    }

    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider, useT } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const Probe = () => createElement("p", null, useT().t("profile.campusStudyPlanHint"));

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const thHtml = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(Probe)));
    expect(thHtml).toContain("วันนี้ → แผนอ่าน");
    expect(thHtml).toContain("อัปเดตแผน");
    expect(thHtml).toContain("สร้างแผนใหม่");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const enHtml = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(Probe)));
    expect(enHtml).toContain("Today → Study plan");
    expect(enHtml).toContain("Update plan");
    expect(enHtml).toContain("Regenerate plan");
  });

  it("formats saved campus, programme, and entry term for the collapsed card summary (TH & EN)", async () => {
    const { formatSavedProgrammeSummary } = await import(
      new URL("../../client/src/components/CurriculumControls.tsx", import.meta.url).href
    );
    expect(
      formatSavedProgrammeSummary(
        { campus: "regional", programName: "การจัดการ", entryYear: "69", entryTerm: "1" },
        "th",
      ),
    ).toBe("ส่วนภูมิภาค · การจัดการ · 1/2569");
    expect(
      formatSavedProgrammeSummary(
        { campus: "central", programName: "Management", entryYear: "2569", entryTerm: "2" },
        "en",
      ),
    ).toBe("Central · Management · 2/2569");
  });

  it("wires collapsed summary and campus-change Study Plan reminder into ProgrammeSettings", () => {
    const src = read("client/src/components/CurriculumControls.tsx");
    expect(src).toContain("data-saved-programme-summary");
    expect(src).toContain("const campusDidChange = savedCampus !== campus;");
    expect(src).toContain("setSavedCampusChanged(campusDidChange);");
    expect(src).toContain("saved && savedCampusChanged");
    expect(src).toContain("data-campus-studyplan-hint");
    expect(src).toContain('t("profile.campusStudyPlanHint")');
  });
});
