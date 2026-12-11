import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

describe("practice screens discoverability (Mock & Review)", () => {
  it("keeps Thai and English i18n parity for locked mock hint and review guide keys", () => {
    const src = read("client/src/i18n.tsx");
    for (const key of [
      "mock.lockedHint",
      "mock.goToQuiz",
      "review.infoAria",
      "review.infoBody",
      "quiz.infoAria",
      "quiz.infoBody",
      "quiz.lectureInfoAria",
      "quiz.lectureInfoBody",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
  });

  it("shows an auto-hiding Quiz shortcut when all mock exams are locked and in empty Review state", () => {
    const mockSrc = read("client/src/screens/Mock.tsx");
    expect(mockSrc).toContain('navigateTo("quiz")');
    expect(mockSrc).toContain("courses.every((c) => !c.available && c.daysToExam > 21)");
    expect(mockSrc).toContain('t("mock.lockedHint")');
    expect(mockSrc).toContain('t("mock.goToQuiz")');

    const reviewSrc = read("client/src/screens/Review.tsx");
    expect(reviewSrc).toContain('<InfoTip label={t("review.infoAria")}');
    expect(reviewSrc).toContain('t("review.infoBody")');
    expect(reviewSrc).toContain('navigateTo("quiz")');
    expect(reviewSrc).toContain('t("mock.goToQuiz")');

    const quizSrc = read("client/src/screens/Quiz.tsx");
    expect(quizSrc).toContain('<InfoTip label={t("quiz.infoAria")}>{t("quiz.infoBody")}</InfoTip>');
    expect(quizSrc).toContain('mode !== "material" && formatSelect');
    expect(quizSrc).toContain("type: qType");

    const lectureQuizSrc = read("client/src/components/LectureQuizzes.tsx");
    expect(lectureQuizSrc).toContain('<InfoTip label={t("quiz.lectureInfoAria")} align="left">{t("quiz.lectureInfoBody")}</InfoTip>');
    expect(read("client/src/i18n.tsx")).toContain("ไม่ใช่ข้อสอบเก่าจริงจากห้องสอบ");
  });
});
