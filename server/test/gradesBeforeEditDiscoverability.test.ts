import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("Grades 'Passed before using the app' edit-courses discoverability", () => {
  it("keeps Thai and English i18n parity without literal brand name", () => {
    const src = read("client/src/i18n.tsx");
    for (const key of ["grades.beforeEditAria", "grades.beforeEditBody", "grades.editCourses"]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"([^"]+)"`, "g"))];
      expect(matches, key).toHaveLength(2);
      for (const [, value] of matches) expect(value).not.toContain("Termtrail");
    }
    expect(src).toContain("ปริญญา → เส้นทาง → วิชาที่ผ่านแล้ว → ตรวจรายการ");
    expect(src).toContain("Degree → Trail → Courses already passed → Review");
  });

  it("renders the InfoTip and Trail edit shortcut on the grades.before card header (TH & EN)", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { ResultsTab } = await import(new URL("../../client/src/screens/Planner.tsx", import.meta.url).href);

    const sampleData = {
      gpa: { gpa: null, courseCount: 0, totalCredits: 0 },
      gradeScale: [{ grade: "A", points: 4 }, { grade: "B", points: 3 }],
      terms: [],
      before: [{ course_code: "LAW1101", name_th: "กฎหมายแพ่ง", name_en: "Civil Law", credits: 3, grade: null, status: "PASSED" }],
      blocked: [],
      ungradedTransferCredits: 0,
    };

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlTh = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(ResultsTab, {
        data: sampleData as any,
        retakes: [],
        onSetStatus: () => {},
        onScheduleRetake: async () => {},
      })),
    );
    expect(htmlTh).toContain("ผ่านมาก่อนใช้แอป");
    expect(htmlTh).toContain("วิธีลบหรือเปลี่ยนวิชาที่ผ่านมาก่อนใช้แอป");
    expect(htmlTh).toContain("แก้ไขรายวิชา →");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlEn = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(ResultsTab, {
        data: sampleData as any,
        retakes: [],
        onSetStatus: () => {},
        onScheduleRetake: async () => {},
      })),
    );
    expect(htmlEn).toContain("Passed before using the app");
    expect(htmlEn).toContain("How to remove or change past courses");
    expect(htmlEn).toContain("Edit courses →");
  });

  it("wires the grades.before edit button to navigateTo('trail') in Planner.tsx", () => {
    const src = read("client/src/screens/Planner.tsx");
    const cardStart = src.indexOf("{data.before.length > 0 && (");
    const cardEnd = src.indexOf("{!nothing &&", cardStart);
    expect(cardStart).toBeGreaterThan(-1);
    expect(cardEnd).toBeGreaterThan(cardStart);
    const cardSlice = src.slice(cardStart, cardEnd);
    expect(cardSlice).toContain('InfoTip label={t("grades.beforeEditAria")}');
    expect(cardSlice).toContain('t("grades.beforeEditBody")');
    expect(cardSlice).toContain('navigateTo("trail")');
    expect(cardSlice).toContain('t("grades.editCourses")');
  });
});
