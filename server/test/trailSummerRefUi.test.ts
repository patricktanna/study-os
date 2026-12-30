import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("Trail future summer prior-year reference disclaimer", () => {
  it("keeps Thai and English i18n parity for summer reference keys without branding literals", async () => {
    const src = read("client/src/i18n.tsx");
    for (const key of [
      "trail.summerScheduleInfoAria",
      "trail.summerScheduleInfoBody",
      "trail.summerOfficialInfoAria",
      "trail.summerOfficialInfoBody",
      "trail.lastSummer",
      "trail.lastSummerExam",
      "trail.officialSummer",
      "trail.officialSummerExam",
      "trail.futureFilterOffered",
      "trail.futureNotOffered",
      "trail.futureExamClash",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"([^"]+)"`, "g"))];
      expect(matches, key).toHaveLength(2);
      for (const [, text] of matches) {
        expect(text).not.toContain("Termtrail");
      }
    }

    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider, useT } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);

    const Probe = () => {
      const { t } = useT();
      return createElement(
        "div",
        null,
        createElement("span", null, t("trail.summerScheduleInfoAria")),
        createElement("p", null, t("trail.summerScheduleInfoBody", { term: t("trail.summerOf", { year: "2569" }) })),
        createElement("span", null, t("trail.lastSummer", { term: t("trail.summerOf", { year: "2568" }) })),
        createElement("span", null, t("trail.lastSummerExam", { date: "23 พ.ค. 2569", slot: "B" })),
      );
    };

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const thHtml = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(Probe)));
    expect(thHtml).toContain("อ้างอิงจากภาคฤดูร้อน 2568 (รอประกาศ ม.ร.30 จริง):");
    expect(thHtml).toContain("สอบเดิม 23 พ.ค. 2569 ช่วง B");
    expect(thHtml).toContain("ประกาศ ม.ร.30 ของภาคฤดูร้อน 2569 ยังไม่ออก");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const enHtml = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(Probe)));
    expect(enHtml).toContain("Past reference (Summer 2568, official schedule pending):");
    expect(enHtml).toContain("prior exam");
    expect(enHtml).toContain("The official course schedule for Summer 2569 is not out yet.");
  });

  it("renders both official summer schedule and past-summer reference UI in Trail.tsx", () => {
    const trailSrc = read("client/src/screens/Trail.tsx");
    expect(trailSrc).toContain('t("trail.summerScheduleInfoAria")');
    expect(trailSrc).toContain('t("trail.summerScheduleInfoBody", { term: termName(term.term) })');
    expect(trailSrc).toContain('t("trail.summerOfficialInfoAria")');
    expect(trailSrc).toContain('t("trail.summerOfficialInfoBody", { term: termName(term.term) })');
    expect(trailSrc).toContain("data-last-summer-ref");
    expect(trailSrc).toContain("data-official-summer-schedule");
    expect(trailSrc).toContain("trail.lastSummer");
    expect(trailSrc).toContain("trail.officialSummer");
    expect(trailSrc).toContain("trail.lastSummerExam");
    expect(trailSrc).toContain("trail.officialSummerExam");
  });
});
