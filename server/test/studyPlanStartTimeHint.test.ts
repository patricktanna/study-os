import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";

describe("StudyPlan start-time InfoTip & hint", () => {
  it("renders StudyStartTimesHint with concise caption and InfoTip in Thai and English", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { StudyStartTimesHint } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlTh = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(StudyStartTimesHint)));
    expect(htmlTh).toContain(".ics");
    expect(htmlTh).toContain("ไม่ได้ส่งแจ้งเตือนอัตโนมัติ");
    expect(htmlTh).toContain("เวลาเริ่มอ่าน (จ.–ศ. และ ส.–อา.) ใช้ทำอะไร");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlEn = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(StudyStartTimesHint)));
    expect(htmlEn).toContain("calendar (.ics) export only");
    expect(htmlEn).toContain("does not send notifications");
    expect(htmlEn).toContain("What start times (Mon–Fri &amp; Sat–Sun) are used for");
  });

  it("wires StudyStartTimesHint into StudyPlanSetup and keeps TH+EN i18n parity", () => {
    const studyPlanSrc = readFileSync(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url), "utf8");
    expect(studyPlanSrc).toContain("<StudyStartTimesHint />");

    const i18nSrc = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of ["sp.startTimeHint", "sp.startTimeInfoAria", "sp.startTimeInfoBody"]) {
      const matches = [...i18nSrc.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
    expect(i18nSrc).toContain("วันนี้ → ต้องทำ");
    expect(i18nSrc).toContain("Today → To-dos");
  });
});
