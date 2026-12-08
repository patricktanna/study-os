import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

describe("retake exams InfoTip discoverability", () => {
  it("documents 1/69 central and regional retake windows in both Thai and English", () => {
    const src = read("client/src/screens/Exams.tsx");
    expect(src).toContain('<InfoTip label={t("exams.retakeInfoAria")}');
    expect(src).toContain("21–26 ม.ค. 2570");
    expect(src).toContain("30–31 ม.ค. และ 6–7 ก.พ. 2570");
    expect(src).toContain("21–26 Jan 2027");
    expect(src).toContain("30–31 Jan & 6–7 Feb 2027");
    expect(src).toContain("แจ้งเตือนแม้ปิดแอป");
    expect(src).toContain("Notify me when the app is closed");
  });
});
