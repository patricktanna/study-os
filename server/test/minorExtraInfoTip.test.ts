import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

const makeGroup = (id: string) => ({
  id,
  name_th: "วิชาโทสาขาเดียว — วิชาเพิ่มเติมในสาขาเดียวกัน",
  name_en: "One minor subject — same-field additional credits",
  category: "MINOR",
  kind: "pool" as const,
  required: 3,
  earned: 0,
  complete: false,
  missingCodes: [],
  codes: [],
  allowed: ["MGT3101", "MGT3201"],
});

describe("minor /top-up and /replacement InfoTip & helper hints", () => {
  it("maps only /top-up and /replacement group IDs", async () => {
    const { minorExtraInfoKeys } = await import(new URL("../../client/src/components/CurriculumControls.tsx", import.meta.url).href);
    expect(minorExtraInfoKeys("minor/top-up")).toEqual({
      aria: "trail.minorTopUpAria",
      body: "trail.minorTopUpBody",
      hint: "trail.minorTopUpHint",
    });
    expect(minorExtraInfoKeys("track/minor/replacement")).toEqual({
      aria: "trail.minorReplacementAria",
      body: "trail.minorReplacementBody",
      hint: "trail.minorReplacementHint",
    });
    expect(minorExtraInfoKeys("minor/fixed")).toBeNull();
    expect(minorExtraInfoKeys("free")).toBeNull();
  });

  it.each(["th", "en"] as const)("renders InfoTip in CurriculumProgress and helper hint in CurriculumOutline for %s", async (lang) => {
    vi.stubGlobal("localStorage", { getItem: () => lang });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { CurriculumOutline, CurriculumProgress } = await import(new URL("../../client/src/components/CurriculumControls.tsx", import.meta.url).href);

    const groups = [makeGroup("minor/top-up"), makeGroup("minor/replacement")];
    const view = {
      programme: { id: "hrd", name_th: "พัฒนาทรัพยากรมนุษย์", name_en: "HRD", campus: "central" as const, totalCredits: 120, cohort: { entryFrom: 2569 }, sources: [] },
      tracks: [],
      trackId: null,
      cohortSupported: true,
      selections: { minor: "bus-minor-management" },
      choices: [],
      approvals: [],
      preferences: [],
      groups,
      notes: [],
      unallocatedPassed: [],
    };

    const progressHtml = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CurriculumProgress, { view })));
    const outlineHtml = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CurriculumOutline, { groups })));

    if (lang === "th") {
      expect(progressHtml).toContain("คำอธิบายวิชาเพิ่มเติมในสาขาเดียวกัน (เติมหน่วยกิตวิชาโท)");
      expect(progressHtml).toContain("คำอธิบายวิชาเพิ่มเติมในสาขาเดียวกัน (ทดแทนวิชาซ้ำ)");
      expect(outlineHtml).toContain("วิชาโทที่เลือกมีหน่วยกิตน้อยกว่าเกณฑ์ของหลักสูตร");
      expect(outlineHtml).toContain("มีวิชาโทบางตัวซ้ำกับวิชาบังคับหรือวิชาแกนของหลักสูตร");
    } else {
      expect(progressHtml).toContain("About same-field additional minor credits");
      expect(progressHtml).toContain("About same-field replacement minor credits");
      expect(outlineHtml).toContain("Your chosen minor has fewer credits than your degree requires");
      expect(outlineHtml).toContain("Some minor courses overlap with your major or core");
    }
  });

  it("keeps Thai/English i18n parity and wires TermCourses + TrailHero cleanly", () => {
    const i18nSrc = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of [
      "trail.minorTopUpAria",
      "trail.minorTopUpBody",
      "trail.minorTopUpHint",
      "trail.minorReplacementAria",
      "trail.minorReplacementBody",
      "trail.minorReplacementHint",
    ]) {
      const escaped = key.replace(".", "\\.");
      const matches = [...i18nSrc.matchAll(new RegExp(`"${escaped}":\\s*"([^"]+)"`, "g"))];
      expect(matches, key).toHaveLength(2);
      for (const [, text] of matches) expect(text).not.toContain("Termtrail");
    }

    const termCoursesSrc = readFileSync(new URL("../../client/src/components/TermCourses.tsx", import.meta.url), "utf8");
    expect(termCoursesSrc).toContain("minorExtraInfoKeys(g.id)");

    const heroSrc = readFileSync(new URL("../../client/src/components/TrailHero.tsx", import.meta.url), "utf8");
    expect(heroSrc).toContain('<Card className="p-0">');
    expect(heroSrc).toContain('<div className="relative overflow-hidden rounded-t-2xl">');
  });
});
