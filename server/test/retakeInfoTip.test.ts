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
    expect(src).toContain("สาขาวิทยบริการฯ");
    expect(src).toContain("RU e-Service");
    expect(src).toContain("แก้วันสอบ/ที่นั่ง");
    expect(src).toContain("Edit date/seat");
    expect(src).toContain("ไม่ได้ยื่นลงทะเบียนสอบซ่อม");
    expect(src).toContain("does not submit RU registration");
    expect(src).toContain("w-24 min-w-[6rem]");
  });

  it("mentions checking venue/room in RU e-Service in the retake subtitle", () => {
    const i18n = read("client/src/i18n.tsx");
    expect(i18n).toContain("สนามสอบ/ห้องสอบเช็กใน RU e-Service");
    expect(i18n).toContain("check venue/room in RU e-Service");
  });
});
