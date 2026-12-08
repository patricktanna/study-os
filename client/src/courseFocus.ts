import { navigateTo } from "./destinations.tsx";

/**
 * One-shot course handoff when opening Library, Notes, or Quiz from Today's classes or Timetable.
 * Kept in memory so each destination consumes it once on mount without leaving stale filters behind.
 */
export type CourseFocus = {
  dest: "library" | "notes" | "quiz";
  code: string;
  action?: "new-note" | "lecture-quiz" | "personal-quiz";
};

let pending: CourseFocus | null = null;

export function navigateToCourse(
  dest: CourseFocus["dest"],
  code: string,
  action?: CourseFocus["action"],
) {
  pending = { dest, code, action };
  navigateTo(dest);
}

export function consumeCourseFocus(dest: CourseFocus["dest"]): CourseFocus | null {
  if (!pending || pending.dest !== dest) return null;
  const hit = pending;
  pending = null;
  return hit;
}
