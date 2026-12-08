import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

afterEach(() => vi.unstubAllGlobals());

describe("track selection and document upload discoverability", () => {
  it("shows an auto-hiding track hint only while track is unselected (TH & EN)", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { ProgrammeTrackField } = await import(new URL("../../client/src/components/CurriculumControls.tsx", import.meta.url).href);
    const tracks = [
      { id: "gov", name_th: "การปกครอง", name_en: "Government" },
      { id: "ir", name_th: "ความสัมพันธ์ระหว่างประเทศ", name_en: "International Relations" },
    ];

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const emptyTh = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(ProgrammeTrackField, { tracks, value: "", onChange: () => {}, id: "ob-track" }),
    ));
    expect(emptyTh).toContain('id="ob-track"');
    expect(emptyTh).toContain("เลือกแผน/วิชาเอกก่อนเพิ่มวิชาที่ผ่านแล้วหรือดำเนินการต่อ");

    const chosenTh = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(ProgrammeTrackField, { tracks, value: "gov", onChange: () => {}, id: "ob-track" }),
    ));
    expect(chosenTh).not.toContain("เลือกแผน/วิชาเอกก่อนเพิ่มวิชาที่ผ่านแล้วหรือดำเนินการต่อ");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const emptyEn = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(ProgrammeTrackField, { tracks, value: "", onChange: () => {} }),
    ));
    expect(emptyEn).toContain("Choose your major / study track before adding past courses or continuing.");
  });

  it("renders UploadForm with InfoTip, missing-field hint, and disabled button until course and file are set", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { UploadForm } = await import(new URL("../../client/src/screens/Library.tsx", import.meta.url).href);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlTh = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(UploadForm, { courses: [{ code: "POL1101", name_th: "รัฐศาสตร์ทั่วไป", name_en: null }], onDone: () => {} }),
    ));
    expect(htmlTh).toContain("รูปแบบไฟล์และคำแนะนำการอัปโหลด");
    expect(htmlTh).toContain("เลือกวิชาด้านบนก่อนจึงจะอัปโหลดได้");
    expect(htmlTh).toContain("disabled");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlEn = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(UploadForm, { courses: [{ code: "POL1101", name_th: "รัฐศาสตร์ทั่วไป", name_en: "General Political Science" }], onDone: () => {} }),
    ));
    expect(htmlEn).toContain("Supported file types and upload tips");
    expect(htmlEn).toContain("Select a course above before uploading.");
  });

  it("keeps Thai and English i18n parity for new onboarding and upload keys", () => {
    const src = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of [
      "track.pickHint",
      "onboard.needTrack",
      "lib.uploadInfoAria",
      "lib.uploadInfoBody",
      "lib.needCourseHint",
      "lib.needFileHint",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches).toHaveLength(2);
    }
  });
});
