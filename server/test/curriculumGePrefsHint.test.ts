import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

const makeView = (groups: Array<{
  id: string;
  name_th: string;
  name_en: string;
  category: string;
  required: number;
  earned: number;
  complete: boolean;
  missingCodes: string[];
  codes: string[];
  allowed: string[];
}>) => ({
  programme: {
    id: "political-science",
    name_th: "รัฐศาสตร์",
    name_en: "Political Science",
    campus: "central" as const,
    totalCredits: 126,
    cohort: { entryFrom: 2565, entryTo: 2569 },
    sources: [],
  },
  tracks: [],
  trackId: null,
  cohortSupported: true,
  selections: {},
  choices: [],
  approvals: [],
  approvalOptions: [],
  preferences: [],
  groups,
  notes: [],
  unallocatedPassed: [],
});

describe("CurriculumControls GE preference heading & InfoTip", () => {
  it.each(["th", "en"] as const)(
    "renders heading, 1-line hint, and InfoTip when optional GE preference groups exist (%s)",
    async (lang) => {
      vi.stubGlobal("localStorage", { getItem: () => lang });
      const { createElement } = await import("react");
      const { renderToStaticMarkup } = await import("react-dom/server");
      const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
      const { default: CurriculumControls } = await import(
        new URL("../../client/src/components/CurriculumControls.tsx", import.meta.url).href
      );

      const view = makeView([
        {
          id: "ge-social",
          name_th: "กลุ่มวิชาสังคมศาสตร์",
          name_en: "Social Sciences",
          category: "GE",
          required: 3,
          earned: 0,
          complete: false,
          missingCodes: [],
          codes: [],
          allowed: ["RAM1201", "RAM1203"],
        },
        {
          id: "ge-compulsory",
          name_th: "วิชาศึกษาทั่วไปบังคับ",
          name_en: "Compulsory GE",
          category: "GE",
          required: 6,
          earned: 0,
          complete: false,
          missingCodes: ["RAM1111", "RAM1103"],
          codes: ["RAM1111", "RAM1103"],
          allowed: ["RAM1111", "RAM1103"],
        },
      ]);

      const html = renderToStaticMarkup(
        createElement(LanguageProvider, null, createElement(CurriculumControls, { view, onChanged: vi.fn() })),
      );

      if (lang === "th") {
        expect(html).toContain("เลือกวิชาศึกษาทั่วไปที่สนใจล่วงหน้า (ไม่บังคับ)");
        expect(html).toContain("วิชาบังคับแผนจัดให้อัตโนมัติ ส่วนวิชาที่ผ่านหรือลงเทอมนี้ใส่ที่ วิชาที่ผ่านแล้ว / แก้ไขวิชา");
        expect(html).toContain('aria-label="ทำไมจึงแสดงเฉพาะวิชาศึกษาทั่วไปบางกลุ่ม"');
        expect(html).toContain("กลุ่มวิชาสังคมศาสตร์");
      } else {
        expect(html).toContain("Optional GE course preferences");
        expect(html).toContain("Required courses are planned automatically; log passed or current-term courses under Courses passed or Edit courses.");
        expect(html).toContain('aria-label="Why only some GE groups appear here"');
        expect(html).toContain("Social Sciences");
      }
    },
  );

  it("omits the GE preference heading and InfoTip when no optional GE preference dropdowns are shown", async () => {
    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { default: CurriculumControls } = await import(
      new URL("../../client/src/components/CurriculumControls.tsx", import.meta.url).href
    );

    const view = makeView([
      {
        id: "ge-done",
        name_th: "กลุ่มวิชาสังคมศาสตร์",
        name_en: "Social Sciences",
        category: "GE",
        required: 3,
        earned: 3,
        complete: true,
        missingCodes: [],
        codes: [],
        allowed: ["RAM1201", "RAM1203"],
      },
      {
        id: "major-req",
        name_th: "วิชาเอกบังคับ",
        name_en: "Required major",
        category: "MAJOR_REQ",
        required: 3,
        earned: 0,
        complete: false,
        missingCodes: ["POL1101"],
        codes: ["POL1101"],
        allowed: ["POL1101", "POL1102"],
      },
    ]);

    const html = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(CurriculumControls, { view, onChanged: vi.fn() })),
    );

    expect(html).not.toContain("เลือกวิชาศึกษาทั่วไปที่สนใจล่วงหน้า");
    expect(html).not.toContain("ทำไมจึงแสดงเฉพาะวิชาศึกษาทั่วไปบางกลุ่ม");
  });

  it("keeps Thai/English i18n parity and covers compulsory, passed, and current-term guidance", () => {
    const i18nSrc = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    const keys = [
      "curriculum.gePrefsTitle",
      "curriculum.gePrefsHint",
      "curriculum.gePrefsInfoAria",
      "curriculum.gePrefsInfoBody",
    ];
    for (const key of keys) {
      const escaped = key.replace(".", "\\.");
      const matches = [...i18nSrc.matchAll(new RegExp(`"${escaped}":\\s*"([^"]+)"`, "g"))];
      expect(matches, key).toHaveLength(2);
      for (const [, text] of matches) expect(text).not.toContain("Termtrail");
    }

    const bodyMatches = [...i18nSrc.matchAll(/"curriculum\.gePrefsInfoBody":\s*"([^"]+)"/g)];
    expect(bodyMatches[0][1]).toContain("RAM1111");
    expect(bodyMatches[0][1]).toContain("POL1101");
    expect(bodyMatches[0][1]).toContain("ปริญญา → เส้นทาง → วิชาที่ผ่านแล้ว");
    expect(bodyMatches[0][1]).toContain("แก้ไขวิชา");
    expect(bodyMatches[1][1]).toContain("RAM1111");
    expect(bodyMatches[1][1]).toContain("POL1101");
    expect(bodyMatches[1][1]).toContain("Degree → Trail → Courses passed");
    expect(bodyMatches[1][1]).toContain("Edit courses");
  });
});
