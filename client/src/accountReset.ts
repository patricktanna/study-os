/**
 * Reset account (Settings): the server deletes everything she made or chose (server/src/accountReset.ts),
 * then what this device keeps for her is cleared too and the app opens again at onboarding.
 * Her sign-in stays. How the app looks on this device (theme, colours, font, time format,
 * language) is the device's, not hers, and stays.
 */
import { postJSON } from "./api.ts";
import { withBase } from "./base.ts";
import { clearNoteDraftsOf } from "./noteDraft.ts";
import { forgetBusyTimes } from "./busyTimes.ts";
import { disablePush } from "./push.ts";
import { JUST_ONBOARDED } from "./components/TermCourses.tsx";

/** What this device keeps for one student: drafts and work in progress, keyed by her id. */
function clearLocal(userId: string): void {
  const drop = (store: Storage, match: (key: string) => boolean) => {
    try {
      const keys: string[] = [];
      for (let i = 0; i < store.length; i++) { const k = store.key(i); if (k && match(k)) keys.push(k); }
      keys.forEach((k) => store.removeItem(k));
    } catch { /* storage blocked: nothing kept */ }
  };
  drop(localStorage, (k) =>
    k === `studyos.quiz:${userId}` ||                          // a quiz in progress (screens/Quiz.tsx)
    k === `studyos.reminderDraft:${userId}` ||                 // a new reminder being written (components/Reminders.tsx)
    k.startsWith(`studyos.lectureQuiz.answers:${userId}:`) ||  // answers in a lecture quiz (components/LectureQuizzes.tsx)
    k === "studyos_mock_session");                             // a practice mock in progress (screens/Mock.tsx)
  drop(sessionStorage, (k) =>
    k === `studyos.lectureQuiz.open:${userId}` || k === JUST_ONBOARDED || k === "studyos.alerted");
}

/** Reset her account. Throws (nothing cleared here) if the server did not reset it. */
export async function resetAccount(userId: string): Promise<void> {
  await postJSON("/api/account/reset", { confirm: true });
  clearLocal(userId);
  await clearNoteDraftsOf(userId);
  forgetBusyTimes();
  // The server forgot this device's notifications; stop the browser's subscription as well.
  await disablePush().catch(() => undefined);
  // A fresh start: every screen's memory goes, and AuthGate opens onboarding (onboarded = 0).
  window.location.replace(withBase("/"));
}
