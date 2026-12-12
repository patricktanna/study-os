import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

describe("TermCourses empty search state helper note", () => {
  it("provides TH and EN i18n parity for tc.noneHint without literal brand name", () => {
    const i18n = read("client/src/i18n.tsx");
    const matches = [...i18n.matchAll(/"tc\.noneHint":\s*"([^"]+)"/g)];
    expect(matches).toHaveLength(2);
    for (const [, value] of matches) {
      expect(value).not.toContain("Termtrail");
    }
    expect(i18n).toContain("ม.ร.30");
    expect(i18n).toContain("ปริญญา → เส้นทาง → วิชาที่ผ่านแล้ว");
    expect(i18n).toContain("ชั้นเรียน → ตารางสอบ → สอบซ่อม");
    expect(i18n).toContain("MR30");
    expect(i18n).toContain("Degree → Trail → Courses passed");
    expect(i18n).toContain("Classes → Exams → Retake exams");
  });

  it("renders tc.noneHint right below tc.none only when !onlyPicked && query.trim()", () => {
    const src = read("client/src/components/TermCourses.tsx");
    expect(src).toContain('{!onlyPicked && query.trim() && (');
    expect(src).toContain('{t("tc.noneHint")}');
    const noneIdx = src.indexOf('t("tc.none")');
    const hintIdx = src.indexOf('t("tc.noneHint")');
    expect(noneIdx).toBeGreaterThan(-1);
    expect(hintIdx).toBeGreaterThan(noneIdx);
  });
});
