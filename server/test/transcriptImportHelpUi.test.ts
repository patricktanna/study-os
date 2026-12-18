import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

afterEach(() => vi.unstubAllGlobals());

describe("transcript import help clarify & i18n parity", () => {
  it("renders ready-made notes and desktop bookmarklet drag instructions in TH and EN", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { TranscriptImportHelp } = await import(new URL("../../client/src/screens/Library.tsx", import.meta.url).href);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlTh = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(TranscriptImportHelp),
    ));
    expect(htmlTh).toContain("โน้ต");
    expect(htmlTh).toContain("ไม่ต้องนำเข้าเอง");
    expect(htmlTh).toContain("Ctrl+Shift+B");
    expect(htmlTh).toContain("Cmd+Shift+B");
    expect(htmlTh).toContain("sub-demo.ru.ac.th");
    expect(htmlTh).toContain("ลาก");
    expect(htmlTh).toContain("อย่าเพิ่งคลิก");
    expect(htmlTh).toContain("ไม่เห็นและไม่เก็บรหัสผ่านมหาวิทยาลัยของคุณ");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlEn = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(TranscriptImportHelp),
    ));
    expect(htmlEn).toContain("Notes");
    expect(htmlEn).toContain("no manual import needed");
    expect(htmlEn).toContain("Ctrl+Shift+B");
    expect(htmlEn).toContain("Cmd+Shift+B");
    expect(htmlEn).toContain("sub-demo.ru.ac.th");
    expect(htmlEn).toContain("drag (don&#x27;t click)");
    expect(htmlEn).toContain("never sees or stores your university password");
  });

  it("keeps Thai and English i18n parity for all lib.help.* keys", () => {
    const src = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of [
      "lib.help.intro",
      "lib.help.step1",
      "lib.help.bookmark",
      "lib.help.dragTitle",
      "lib.help.clickNotice",
      "lib.help.step2",
      "lib.help.step3",
      "lib.help.step4",
      "lib.help.privacy",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(/\./g, "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
  });
});
