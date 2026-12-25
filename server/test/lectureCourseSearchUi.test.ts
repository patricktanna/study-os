import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

const sampleCourses = [
  {
    code: "LAW1101",
    name_th: "หลักกฎหมายมหาชน",
    name_en: "Principles of Public Law",
    mine: true,
    lectures: [{ no: 1, url: "https://ondemand.ru.ac.th/law1101", has_summary: true, transcript: null }],
  },
  {
    code: "RAM1111",
    name_th: "ภาษาอังกฤษในชีวิตประจำวัน",
    name_en: "English in Daily Life",
    mine: false,
    lectures: [{ no: 1, url: "https://ondemand.ru.ac.th/ram1111", has_summary: true, transcript: null }],
  },
  {
    code: "RAM1211",
    name_th: "ศาสตร์แห่งความคิด",
    name_en: "Science of Thinking",
    mine: false,
    lectures: [{ no: 1, url: "https://ondemand.ru.ac.th/ram1211", has_summary: false, transcript: null }],
  },
];

const sampleUnrecorded = [
  {
    code: "POL1101",
    name_th: "รัฐศาสตร์ทั่วไป",
    name_en: "General Political Science",
  },
];

describe("LectureLinks course search filter UI and i18n parity", () => {
  it("folds other subjects while browsing and auto-expands matching results across code and title searches", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { LectureCourseList } = await import(new URL("../../client/src/screens/Library.tsx", import.meta.url).href);

    const renderList = (lang: "th" | "en", query: string, courses = sampleCourses, unrecorded = sampleUnrecorded) => {
      vi.stubGlobal("localStorage", { getItem: () => lang });
      return renderToStaticMarkup(
        createElement(
          LanguageProvider,
          null,
          createElement(LectureCourseList, {
            courses,
            unrecorded,
            query,
            onQueryChange: () => {},
            open: null,
            onOpenChange: () => {},
            showOthers: false,
            onShowOthersChange: () => {},
            onRead: () => {},
          }),
        ),
      );
    };

    const browsingTh = renderList("th", "");
    expect(browsingTh).toContain(">LAW1101<");
    expect(browsingTh).toContain(">POL1101<");
    expect(browsingTh).toContain("วิชาอื่น (2)");
    expect(browsingTh).not.toContain(">RAM1111<");
    expect(browsingTh).not.toContain(">RAM1211<");
    expect(browsingTh).toContain("ค้นหารหัสวิชา หรือชื่อวิชา เช่น RAM1111");
    expect(browsingTh).toContain("min-h-11");
    expect(browsingTh).not.toContain("ล้างคำค้นหา");

    const codeSearch = renderList("th", "ram 1111");
    expect(codeSearch).toContain(">RAM1111<");
    expect(codeSearch).toContain("ภาษาอังกฤษในชีวิตประจำวัน");
    expect(codeSearch).toContain("วิชาอื่น (1)");
    expect(codeSearch).toContain("พบ 1 วิชา");
    expect(codeSearch).toContain("ล้างคำค้นหา");
    expect(codeSearch).toContain("w-11 h-11");
    expect(codeSearch).not.toContain(">LAW1101<");
    expect(codeSearch).not.toContain(">POL1101<");
    expect(codeSearch).not.toContain(">RAM1211<");

    const hyphenSearch = renderList("en", "ram-1211");
    expect(hyphenSearch).toContain(">RAM1211<");
    expect(hyphenSearch).toContain("Science of Thinking");
    expect(hyphenSearch).toContain("Courses found: 1");
    expect(hyphenSearch).toContain("Clear search");
    expect(hyphenSearch).not.toContain(">RAM1111<");

    const titleSearch = renderList("en", "daily life");
    expect(titleSearch).toContain(">RAM1111<");
    expect(titleSearch).not.toContain(">LAW1101<");

    const broadSearch = renderList("th", "11");
    expect(broadSearch).toContain(">LAW1101<");
    expect(broadSearch).toContain(">POL1101<");
    expect(broadSearch).toContain(">RAM1111<");
    expect(broadSearch).toContain(">RAM1211<");
    expect(broadSearch).toContain("พบ 4 วิชา");

    const ungroupedSearch = renderList("th", "ram1111", sampleCourses.map((c) => ({ ...c, mine: false })), []);
    expect(ungroupedSearch).toContain(">RAM1111<");
    expect(ungroupedSearch).not.toContain(">LAW1101<");

    const noMatchTh = renderList("th", "XYZ9999");
    expect(noMatchTh).toContain("ไม่พบวิชาที่ตรงกับ “XYZ9999”");
    expect(noMatchTh).not.toContain(">LAW1101<");
    expect(noMatchTh).not.toContain(">RAM1111<");
    expect(noMatchTh).toContain("ล้างคำค้นหา");

    const noMatchEn = renderList("en", "XYZ9999");
    expect(noMatchEn).toContain("No courses match “XYZ9999”");
    expect(noMatchEn).toContain("Clear search");
  });

  it("keeps Thai and English i18n parity for course search keys without literal brand name", () => {
    const i18nSrc = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of ["lib.courseSearch", "lib.courseSearchClear", "lib.courseSearchCount", "lib.courseSearchEmpty"]) {
      const matches = [...i18nSrc.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"([^"]+)"`, "g"))];
      expect(matches, key).toHaveLength(2);
      for (const [, value] of matches) {
        expect(value).not.toContain("Termtrail");
      }
    }
  });
});
