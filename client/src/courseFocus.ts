/**
 * One-shot course handoff when opening Library, Notes, or Quiz from Today's classes or Timetable.
 * Kept in memory (with no screen imports so SSR/Node tests importing Library/Notes stay pure).
 */
export type CourseFocus = {
  dest: "library" | "notes" | "quiz";
  code: string;
  action?: "new-note" | "lecture-quiz" | "personal-quiz" | "law-case";
};

const NAVIGATE_EVENT = "studyos:navigate";
let pending: CourseFocus | null = null;

export function navigateToCourse(
  dest: CourseFocus["dest"],
  code: string,
  action?: CourseFocus["action"],
) {
  pending = { dest, code, action };
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NAVIGATE_EVENT, { detail: dest }));
  }
}

export function consumeCourseFocus(dest: CourseFocus["dest"]): CourseFocus | null {
  if (!pending || pending.dest !== dest) return null;
  const hit = pending;
  pending = null;
  return hit;
}
