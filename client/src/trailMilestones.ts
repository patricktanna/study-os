/**
 * Per-account milestone celebration tracker for My Trail & Grades.
 * Remembers the highest earned milestones on this device so genuine progress
 * (passing a course, finishing a term, completing a category, hitting 25/50/75/100%)
 * triggers a warm celebration from Nong Termie — while editing future plan settings
 * never fires false or repeat popups.
 */
import { draftOwner } from "./noteDraft.ts";

export type CelebrationTier = "course" | "category" | "term" | "milestone" | "summit";

export type CelebrationEvent = {
  tier: CelebrationTier;
  label?: string;
  pct?: number;
  delta?: number;
};

type StoredMilestones = {
  initialized: boolean;
  passedCount: number;
  doneCredits: number;
  milestones: number[];
  completedCategories: string[];
  completedTerms: string[];
};

const MILESTONE_MARKS = [25, 50, 75, 100] as const;

export function milestoneKey(userId: string = draftOwner()): string {
  return `studyos.trailMilestones:${userId}`;
}

function readState(): StoredMilestones | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(milestoneKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredMilestones>;
    if (!parsed || typeof parsed !== "object" || !parsed.initialized) return null;
    return {
      initialized: true,
      passedCount: Number(parsed.passedCount) || 0,
      doneCredits: Number(parsed.doneCredits) || 0,
      milestones: Array.isArray(parsed.milestones) ? parsed.milestones.filter((n): n is number => typeof n === "number") : [],
      completedCategories: Array.isArray(parsed.completedCategories) ? parsed.completedCategories.filter((s): s is string => typeof s === "string") : [],
      completedTerms: Array.isArray(parsed.completedTerms) ? parsed.completedTerms.filter((s): s is string => typeof s === "string") : [],
    };
  } catch {
    return null;
  }
}

function writeState(next: StoredMilestones): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(milestoneKey(), JSON.stringify(next));
  } catch { /* storage unavailable */ }
}

/**
 * Inspect the latest Trail snapshot and return the highest newly reached celebration, if any.
 * On first visit for an account, records the current progress as baseline without popping a toast.
 */
export function detectTrailCelebration(snapshot: {
  totalCredits: number;
  doneCredits: number;
  passedCount: number;
  completedCategories: { id: string; name: string }[];
  complete: boolean;
}): CelebrationEvent | null {
  const total = Math.max(1, snapshot.totalCredits);
  const pct = snapshot.complete ? 100 : Math.min(100, Math.floor((Math.max(0, snapshot.doneCredits) / total) * 100));
  const reachedMarks = MILESTONE_MARKS.filter((m) => pct >= m);
  const doneCatIds = snapshot.completedCategories.map((c) => c.id);

  const prev = readState();
  if (!prev) {
    writeState({
      initialized: true,
      passedCount: snapshot.passedCount,
      doneCredits: snapshot.doneCredits,
      milestones: reachedMarks,
      completedCategories: doneCatIds,
      completedTerms: [],
    });
    return null;
  }

  let event: CelebrationEvent | null = null;
  const newMarks = reachedMarks.filter((m) => !prev.milestones.includes(m));
  const newCat = snapshot.completedCategories.find((c) => !prev.completedCategories.includes(c.id));
  const gainedCredits = snapshot.doneCredits - prev.doneCredits;
  const gainedCourses = snapshot.passedCount - prev.passedCount;

  if (snapshot.complete && !prev.milestones.includes(100)) {
    event = { tier: "summit", pct: 100 };
  } else if (newMarks.length > 0) {
    const top = Math.max(...newMarks);
    event = top >= 100 ? { tier: "summit", pct: 100 } : { tier: "milestone", pct: top };
  } else if (newCat) {
    event = { tier: "category", label: newCat.name };
  } else if (gainedCourses > 0 || gainedCredits > 0) {
    event = { tier: "course", delta: Math.max(gainedCourses, 1) };
  }

  writeState({
    initialized: true,
    passedCount: Math.max(prev.passedCount, snapshot.passedCount),
    doneCredits: Math.max(prev.doneCredits, snapshot.doneCredits),
    milestones: [...new Set([...prev.milestones, ...reachedMarks])],
    completedCategories: [...new Set([...prev.completedCategories, ...doneCatIds])],
    completedTerms: prev.completedTerms,
  });

  return event;
}

/**
 * Triggered immediately when a student marks a course as PASSED in Grades/Planner.
 * Celebrates completing an entire term plan with a larger milestone if every course in that term is passed.
 */
export function recordCourseOrTermPass(opts: {
  courseCode: string;
  termId?: string;
  termNowComplete?: boolean;
}): CelebrationEvent {
  const prev = readState() ?? {
    initialized: true,
    passedCount: 0,
    doneCredits: 0,
    milestones: [],
    completedCategories: [],
    completedTerms: [],
  };
  if (opts.termNowComplete && opts.termId && !prev.completedTerms.includes(opts.termId)) {
    writeState({
      ...prev,
      passedCount: prev.passedCount + 1,
      completedTerms: [...prev.completedTerms, opts.termId],
    });
    return { tier: "term", label: opts.termId };
  }
  writeState({ ...prev, passedCount: prev.passedCount + 1 });
  return { tier: "course", label: opts.courseCode, delta: 1 };
}
