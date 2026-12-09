import { describe, expect, it } from "vitest";
import { evaluateTargetGpa, gradeBandForAverage } from "../../client/src/targetGpa.js";

const RU_SCALE = [
  { grade: "A", points: 4.0 },
  { grade: "B+", points: 3.5 },
  { grade: "B", points: 3.0 },
  { grade: "C+", points: 2.5 },
  { grade: "C", points: 2.0 },
  { grade: "D+", points: 1.5 },
  { grade: "D", points: 1.0 },
  { grade: "F", points: 0.0 },
];

describe("targetGpa reverse calculator", () => {
  it("computes required future average and grade band when target is achievable", () => {
    // 30 credits at 2.80 (84 pts), want 3.00 after 18 more credits -> need (3.00*48 - 84)/18 = 60/18 = 3.333...
    const res = evaluateTargetGpa({
      currentCredits: 30,
      currentPoints: 84,
      targetGpa: 3.0,
      futureCredits: 18,
      gradeScale: RU_SCALE,
    });
    expect(res).not.toBeNull();
    expect(res!.status).toBe("achievable");
    expect(res!.requiredAvg).toBeCloseTo(3.3333, 3);
    expect(res!.gradeBand).toBe("B – B+");
    expect(res!.minCreditsAtMax).toBeNull();
  });

  it("returns maintain when student is already at or above target GPA", () => {
    // 30 credits at 3.40 (102 pts), want 3.25 after 18 credits -> need (3.25*48 - 102)/18 = 54/18 = 3.00
    const res = evaluateTargetGpa({
      currentCredits: 30,
      currentPoints: 102,
      targetGpa: 3.25,
      futureCredits: 18,
      gradeScale: RU_SCALE,
    });
    expect(res!.status).toBe("maintain");
    expect(res!.requiredAvg).toBeCloseTo(3.0, 4);
    expect(res!.gradeBand).toBe("B");
  });

  it("reports unreachable with max possible GPA and minimum straight-A credits needed", () => {
    // 60 credits at 2.50 (150 pts), want 3.00 in 18 credits -> need (3.00*78 - 150)/18 = 4.67 (>4.0)
    // Max possible in 18 cr = (150 + 72) / 78 = 2.846
    // Min straight-A credits to hit 3.00: (3.00*60 - 150) / (4.0 - 3.0) = 30 credits
    const res = evaluateTargetGpa({
      currentCredits: 60,
      currentPoints: 150,
      targetGpa: 3.0,
      futureCredits: 18,
      gradeScale: RU_SCALE,
    });
    expect(res!.status).toBe("unreachable");
    expect(res!.maxPossibleGpa).toBeCloseTo(222 / 78, 3);
    expect(res!.minCreditsAtMax).toBe(30);
    expect(res!.gradeBand).toBeNull();
  });

  it("handles zero prior graded credits cleanly", () => {
    const res = evaluateTargetGpa({
      currentCredits: 0,
      currentPoints: 0,
      targetGpa: 3.5,
      futureCredits: 18,
      gradeScale: RU_SCALE,
    });
    expect(res!.status).toBe("achievable");
    expect(res!.requiredAvg).toBeCloseTo(3.5, 4);
    expect(res!.gradeBand).toBe("B+");
  });

  it("returns guaranteed when requiredAvg <= 0 and null on invalid inputs", () => {
    const g = evaluateTargetGpa({
      currentCredits: 90,
      currentPoints: 360,
      targetGpa: 2.0,
      futureCredits: 18,
      gradeScale: RU_SCALE,
    });
    expect(g!.status).toBe("guaranteed");
    expect(evaluateTargetGpa({ currentCredits: 30, currentPoints: 90, targetGpa: 4.5, futureCredits: 18, gradeScale: RU_SCALE })).toBeNull();
    expect(evaluateTargetGpa({ currentCredits: 30, currentPoints: 90, targetGpa: 3.0, futureCredits: 0, gradeScale: RU_SCALE })).toBeNull();
    expect(gradeBandForAverage(4.0, RU_SCALE)).toBe("A");
  });
});
