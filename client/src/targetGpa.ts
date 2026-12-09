export type GradeScaleEntry = { grade: string; points: number };

export type TargetGpaStatus = "guaranteed" | "maintain" | "achievable" | "unreachable";

export type TargetGpaEvaluation = {
  targetGpa: number;
  futureCredits: number;
  currentCredits: number;
  currentGpa: number | null;
  requiredAvg: number;
  maxGradePoints: number;
  maxPossibleGpa: number;
  status: TargetGpaStatus;
  /** Letter grade band matching `requiredAvg` (e.g. "B+" or "B – B+"). */
  gradeBand: string | null;
  /** When unreachable in `futureCredits`, minimum additional credits at max grade needed to hit `targetGpa`. */
  minCreditsAtMax: number | null;
};

/**
 * Finds the human-friendly letter grade or adjacent grade band (e.g. "B – B+")
 * corresponding to a required average GPA against the student's grade scale.
 */
export function gradeBandForAverage(avg: number, gradeScale: readonly GradeScaleEntry[]): string | null {
  const sorted = [...gradeScale]
    .filter((g) => Number.isFinite(g.points))
    .sort((a, b) => a.points - b.points);
  if (sorted.length === 0) return null;
  const clamped = Math.max(sorted[0].points, Math.min(sorted[sorted.length - 1].points, avg));
  // Exact match (within 0.05)
  for (const g of sorted) {
    if (Math.abs(g.points - clamped) <= 0.05) return g.grade;
  }
  // Between two adjacent grades
  for (let i = 0; i < sorted.length - 1; i++) {
    const lo = sorted[i];
    const hi = sorted[i + 1];
    if (clamped > lo.points && clamped < hi.points) {
      return `${lo.grade} – ${hi.grade}`;
    }
  }
  return sorted[sorted.length - 1].grade;
}

/**
 * Pure reverse-GPA calculator: given current graded credits/points, a desired cumulative GPA,
 * and planned future credits, returns the exact average GPA needed and whether it is achievable.
 */
export function evaluateTargetGpa(params: {
  currentCredits: number;
  currentPoints: number;
  targetGpa: number;
  futureCredits: number;
  gradeScale: readonly GradeScaleEntry[];
}): TargetGpaEvaluation | null {
  const { currentCredits, currentPoints, targetGpa, futureCredits, gradeScale } = params;
  if (!Number.isFinite(targetGpa) || !Number.isFinite(futureCredits) || futureCredits <= 0) return null;
  const maxGradePoints = gradeScale.reduce((m, g) => (Number.isFinite(g.points) && g.points > m ? g.points : m), 4.0);
  if (targetGpa < 0 || targetGpa > maxGradePoints + 1e-9) return null;

  const c = Math.max(0, Number.isFinite(currentCredits) ? currentCredits : 0);
  const p = Math.max(0, Number.isFinite(currentPoints) ? currentPoints : 0);
  const currentGpa = c > 0 ? p / c : null;

  const totalCreditsAfter = c + futureCredits;
  const requiredAvg = (targetGpa * totalCreditsAfter - p) / futureCredits;
  const maxPossibleGpa = (p + maxGradePoints * futureCredits) / totalCreditsAfter;

  const EPS = 1e-6;
  let status: TargetGpaStatus;
  let minCreditsAtMax: number | null = null;

  if (requiredAvg > maxGradePoints + EPS) {
    status = "unreachable";
    if (targetGpa < maxGradePoints - EPS) {
      const needed = Math.ceil((targetGpa * c - p) / (maxGradePoints - targetGpa) - EPS);
      if (Number.isFinite(needed) && needed > 0) minCreditsAtMax = needed;
    }
  } else if (requiredAvg <= EPS) {
    status = "guaranteed";
  } else if (currentGpa !== null && currentGpa >= targetGpa - EPS) {
    status = "maintain";
  } else {
    status = "achievable";
  }

  return {
    targetGpa,
    futureCredits,
    currentCredits: c,
    currentGpa,
    requiredAvg: Math.max(0, requiredAvg),
    maxGradePoints,
    maxPossibleGpa,
    status,
    gradeBand: status === "unreachable" || status === "guaranteed" ? null : gradeBandForAverage(requiredAvg, gradeScale),
    minCreditsAtMax,
  };
}
