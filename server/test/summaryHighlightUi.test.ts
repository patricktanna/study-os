import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

describe("Summary key-point highlight and underline rendering", () => {
  it("parses bold, ==highlight==, <u>underline</u>, and nested runs without altering plain text length", async () => {
    const { parseInlineRuns, emphasizeCueRuns } = await import(
      new URL("../../client/src/inlineMarkdown.tsx", import.meta.url).href
    );

    const sample = "หัวใจของ **การสื่อสาร** คือ ==ผู้ส่งสาร== และ <u>ผู้รับสาร</u> ที่ **==เข้าใจตรงกัน==**";
    const runs = parseInlineRuns(sample);
    expect(runs.map((r: { text: string }) => r.text).join("")).toBe(
      "หัวใจของ การสื่อสาร คือ ผู้ส่งสาร และ ผู้รับสาร ที่ เข้าใจตรงกัน",
    );
    expect(runs.some((r: { bold: boolean; text: string }) => r.bold && r.text === "การสื่อสาร")).toBe(true);
    expect(runs.some((r: { highlight: boolean; text: string }) => r.highlight && r.text === "ผู้ส่งสาร")).toBe(true);
    expect(runs.some((r: { underline: boolean; text: string }) => r.underline && r.text === "ผู้รับสาร")).toBe(true);
    expect(runs.some((r: { bold: boolean; highlight: boolean; text: string }) => r.bold && r.highlight && r.text === "เข้าใจตรงกัน")).toBe(true);

    const unclosed = parseInlineRuns("ข้อความ **ไม่ปิด และ <u>ปกติ");
    expect(unclosed.map((r: { text: string }) => r.text).join("")).toBe("ข้อความ **ไม่ปิด และ <u>ปกติ");

    const italicSample = "รากศัพท์มาจาก *philosophia* และ ***love of wisdom*** กับ **คำว่า *sophia* ที่สำคัญ**";
    const italicRuns = parseInlineRuns(italicSample);
    expect(italicRuns.map((r: { text: string }) => r.text).join("")).toBe(
      "รากศัพท์มาจาก philosophia และ love of wisdom กับ คำว่า sophia ที่สำคัญ",
    );
    expect(italicRuns.some((r: { bold: boolean; italic: boolean; text: string }) => !r.bold && r.italic && r.text === "philosophia")).toBe(true);
    expect(italicRuns.some((r: { bold: boolean; italic: boolean; text: string }) => r.bold && r.italic && r.text === "love of wisdom")).toBe(true);
    expect(italicRuns.some((r: { bold: boolean; italic: boolean; text: string }) => r.bold && r.italic && r.text === "sophia")).toBe(true);

    const literalStars = parseInlineRuns("2 * 3 * 4 และ *ไม่ปิด และ **ไม่ปิด และ *เอียง*");
    expect(literalStars.map((r: { text: string }) => r.text).join("")).toBe(
      "2 * 3 * 4 และ *ไม่ปิด และ **ไม่ปิด และ เอียง",
    );
    expect(literalStars.filter((r: { italic: boolean }) => r.italic).map((r: { text: string }) => r.text)).toEqual(["เอียง"]);

    const cueRuns = emphasizeCueRuns(parseInlineRuns("สรุป: ต้องระบุแหล่งอ้างอิงเสมอ"));
    expect(cueRuns[0]).toMatchObject({ text: "สรุป: ต้องระบุแหล่งอ้างอิงเสมอ", highlight: true, underline: true });
    expect(cueRuns.map((r: { text: string }) => r.text).join("")).toBe("สรุป: ต้องระบุแหล่งอ้างอิงเสมอ");
  });

  it("renders ### and #### headings and *italic* cleanly without literal markers", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { Markdown } = await import(new URL("../../client/src/components/Markdown.tsx", import.meta.url).href);

    const md = [
      "### 1. รากศัพท์และความหมาย",
      "#### ข้อย่อย *philosophia*",
      "- คำว่า *philosophia* มาจาก ***philos*** และ **sophia**",
    ].join("\n");

    const officialHtml = renderToStaticMarkup(createElement(Markdown, { source: md, highlightKeyPoints: true }));
    expect(officialHtml).toContain("<h5");
    expect(officialHtml).toContain("1. รากศัพท์และความหมาย</h5>");
    expect(officialHtml).toContain("<h6");
    expect(officialHtml).toContain('<em class="italic">philosophia</em>');
    expect(officialHtml).toContain('<strong class="font-semibold italic summary-key-emphasis"');
    expect(officialHtml).not.toContain("### ");
    expect(officialHtml).not.toContain("#### ");
    expect(officialHtml).not.toContain("*philosophia*");
    expect(officialHtml).not.toContain("***philos***");

    const annotatedPlain = renderToStaticMarkup(
      createElement(Markdown, { source: md, annotationKey: "s:0", highlightKeyPoints: false }),
    );
    const annotatedHighlighted = renderToStaticMarkup(
      createElement(Markdown, { source: md, annotationKey: "s:0", highlightKeyPoints: true }),
    );
    expect(annotatedPlain).toContain("data-annotation-block=");
    expect(annotatedPlain).toContain('<em class="italic">philosophia</em>');
    const textOnly = (html: string) => html.replace(/<[^>]+>/g, "");
    expect(textOnly(annotatedPlain)).toBe(
      "1. รากศัพท์และความหมายข้อย่อย philosophia•คำว่า philosophia มาจาก philos และ sophia",
    );
    expect(textOnly(annotatedHighlighted)).toBe(textOnly(annotatedPlain));
  });

  it("renders highlights/underlines in Markdown & LectureSentences while preserving annotation blocks and headings", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { Markdown } = await import(new URL("../../client/src/components/Markdown.tsx", import.meta.url).href);

    const md = [
      "# **หัวข้อหลัก**",
      "- **ใจความสำคัญ:** การสื่อสารที่มีประสิทธิภาพ ==ต้องฟังอย่างตั้งใจ== และ <u>สรุปประเด็น</u> [01:20]",
      "ข้อควรจำ: ตรวจคำสะกดก่อนส่งเสมอ",
    ].join("\n");

    const plainHtml = renderToStaticMarkup(
      createElement(Markdown, { source: md, annotationKey: "s:0", highlightKeyPoints: false }),
    );
    expect(plainHtml).toContain("data-annotation-block=");
    expect(plainHtml).toContain("data-annotation-text=");
    expect(plainHtml).toContain("data-personal-passage=");
    expect(plainHtml).toContain('class="summary-key-highlight"');
    expect(plainHtml).toContain('class="summary-key-underline"');
    expect(plainHtml).not.toContain("summary-key-emphasis");

    const highlightedHtml = renderToStaticMarkup(
      createElement(Markdown, { source: md, annotationKey: "s:0", highlightKeyPoints: true }),
    );
    expect(highlightedHtml).toContain("summary-key-emphasis");
    expect(highlightedHtml).toContain("summary-key-highlight");
    expect(highlightedHtml).toContain("summary-key-underline");
    // Headings stay bold without key-point underline clutter
    expect(highlightedHtml).toMatch(/<h3[^>]*>.*<strong class="font-semibold"[^>]*>หัวข้อหลัก<\/strong>.*<\/h3>/);
    // Plain-text concatenation across annotation spans remains unchanged
    const textOnly = (html: string) => html.replace(/<[^>]+>/g, "");
    expect(textOnly(highlightedHtml)).toBe(textOnly(plainHtml));
  });

  it("renders accessible HighlightKeyPointsToggle in TH/EN and persists preference cleanly", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { HighlightKeyPointsToggle, setHighlightKeyPointsPreference } = await import(
      new URL("../../client/src/highlightKeyPoints.tsx", import.meta.url).href
    );

    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });

    setHighlightKeyPointsPreference(true);
    expect(store.get("studyos.highlightKeyPoints")).toBe("1");
    setHighlightKeyPointsPreference(false);
    expect(store.has("studyos.highlightKeyPoints")).toBe(false);

    store.set("studyos.lang", "th");
    const thOff = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(HighlightKeyPointsToggle, { enabled: false, onToggle: () => {} })),
    );
    expect(thOff).toContain("ขีดเส้นจุดสำคัญ");
    expect(thOff).toContain('aria-pressed="false"');
    expect(thOff).toContain("min-h-11");

    store.set("studyos.lang", "en");
    const enOn = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(HighlightKeyPointsToggle, { enabled: true, onToggle: () => {} })),
    );
    expect(enOn).toContain("Highlight key points");
    expect(enOn).toContain('aria-pressed="true"');
  });

  it("wires HighlightKeyPointsToggle across summary screens, keeps i18n parity, and keeps annotation styles distinct", () => {
    const i18nSrc = read("client/src/i18n.tsx");
    for (const key of ["lec.highlightKeyPoints", "lec.highlightKeyPointsAria"]) {
      const matches = [...i18nSrc.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"([^"]+)"`, "g"))];
      expect(matches, key).toHaveLength(2);
      for (const [, value] of matches) {
        expect(value).not.toContain("Termtrail");
      }
    }

    const css = read("client/src/index.css");
    expect(css).toContain(".summary-key-highlight");
    expect(css).toContain(".summary-key-underline");
    expect(css).toContain(".summary-key-emphasis");
    expect(css).toContain("--accent-2");

    const savedLecture = read("client/src/components/SavedLecture.tsx");
    expect(savedLecture).toContain("HighlightKeyPointsToggle");
    expect(savedLecture).toContain("highlightKeyPoints={highlightKeyPoints}");
    expect(savedLecture).toContain("<\\/?u>|==");

    expect(read("client/src/components/OfficialStudyNotes.tsx")).toContain("HighlightKeyPointsToggle");
    expect(read("client/src/components/PrivateNoteSummary.tsx")).toContain("HighlightKeyPointsToggle");
    expect(read("client/src/screens/Notes.tsx")).toContain("HighlightKeyPointsToggle");
  });
});
