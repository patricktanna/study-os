import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

const sampleCourses = [
  {
    code: "ACC1103",
    form_key: "A",
    name_th: "การบัญชีการเงิน",
    name_en: "Financial Accounting",
    question_count: 80,
    duration_min: 150,
    active_attempt_id: null,
    latest_completed_id: null,
  },
  {
    code: "ACC1103",
    form_key: "B",
    name_th: "การบัญชีการเงิน",
    name_en: "Financial Accounting",
    question_count: 80,
    duration_min: 150,
    active_attempt_id: null,
    latest_completed_id: null,
  },
  {
    code: "LAW1102",
    form_key: "A-regional",
    name_th: "กฎหมายแพ่งและพาณิชย์ว่าด้วยทรัพย์สิน",
    name_en: "Civil and Commercial Law: Property",
    question_count: 100,
    duration_min: 150,
    active_attempt_id: null,
    latest_completed_id: null,
  },
];

describe("CourseMockExams search bar UI and i18n parity", () => {
  it("groups multi-form papers by course and filters by code (ignoring spaces/hyphens/case) and Thai/English name", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { CourseMockCourseList, groupCourseMockPapers } = await import(
      new URL("../../client/src/components/CourseMockExams.tsx", import.meta.url).href
    );

    const groups = groupCourseMockPapers(sampleCourses);
    expect(groups).toHaveLength(2);
    expect(groups[0].forms).toHaveLength(2);

    const renderList = (lang: "th" | "en", query: string) => {
      vi.stubGlobal("localStorage", { getItem: () => lang });
      return renderToStaticMarkup(
        createElement(
          LanguageProvider,
          null,
          createElement(CourseMockCourseList, {
            groups,
            query,
            onQueryChange: () => {},
            busy: false,
            onOpen: () => {},
          }),
        ),
      );
    };

    const emptyQueryTh = renderList("th", "");
    expect(emptyQueryTh).toContain(">ACC1103<");
    expect(emptyQueryTh).toContain(">LAW1102<");
    expect(emptyQueryTh).toContain("min-h-11");
    expect(emptyQueryTh).toContain("ค้นหารหัสวิชา หรือชื่อวิชา เช่น ACC1103");
    expect(emptyQueryTh).not.toContain("ล้างคำค้นหา");

    const codeMatch = renderList("th", "acc 1103");
    expect(codeMatch).toContain(">ACC1103<");
    expect(codeMatch).toContain("การบัญชีการเงิน");
    expect(codeMatch).not.toContain(">LAW1102<");
    expect(codeMatch).toContain("ล้างคำค้นหา");
    expect(codeMatch).toContain("w-11 h-11");
    expect(codeMatch).toContain("พบ 1 วิชา");

    const hyphenCodeMatch = renderList("th", "law-1102");
    expect(hyphenCodeMatch).toContain(">LAW1102<");
    expect(hyphenCodeMatch).toContain("กฎหมายแพ่งและพาณิชย์ว่าด้วยทรัพย์สิน");
    expect(hyphenCodeMatch).not.toContain(">ACC1103<");

    const thaiNameMatch = renderList("th", "ทรัพย์สิน");
    expect(thaiNameMatch).toContain(">LAW1102<");
    expect(thaiNameMatch).not.toContain(">ACC1103<");

    const englishNameMatch = renderList("en", "financial accounting");
    expect(englishNameMatch).toContain(">ACC1103<");
    expect(englishNameMatch).not.toContain(">LAW1102<");
    expect(englishNameMatch).toContain("Clear search");
    expect(englishNameMatch).toContain("Courses found: 1");

    const noMatchTh = renderList("th", "XYZ9999");
    expect(noMatchTh).toContain("ไม่พบข้อสอบจำลองที่ตรงกับ “XYZ9999”");
    expect(noMatchTh).not.toContain(">ACC1103<");
    expect(noMatchTh).not.toContain(">LAW1102<");
    expect(noMatchTh).toContain("ล้างคำค้นหา");

    const noMatchEn = renderList("en", "XYZ9999");
    expect(noMatchEn).toContain("No mock exams match “XYZ9999”");
    expect(noMatchEn).not.toContain(">ACC1103<");
    expect(noMatchEn).not.toContain(">LAW1102<");
    expect(noMatchEn).toContain("Clear search");
  });

  it("keeps Thai and English i18n parity for paper search keys without literal brand name", () => {
    const i18nSrc = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of ["paper.search", "paper.searchClear", "paper.searchCount", "paper.searchEmpty"]) {
      const matches = [...i18nSrc.matchAll(new RegExp(`"${key}":\\s*"([^"]+)"`, "g"))];
      expect(matches, key).toHaveLength(2);
      for (const [, value] of matches) {
        expect(value).not.toContain("Termtrail");
      }
    }
  });
});
