/**
 * What this device keeps for one student, and THE one place that clears all of it: after Reset
 * account and after Delete account (owner 2026-12-02, decision 1). Sign-out and another person
 * signing in on the device delete the offline copy (offlineCopy.ts, decision 4(a)) and the busy
 * times (busyTimes.ts); her unsaved drafts stay, under her account, for when she signs in again.
 * Every step is on its own, so blocked storage in one never stops the rest.
 *
 * Cleared: drafts and work in progress keyed by her id (quiz, reminder, lecture quiz, notes and
 * pen pages in IndexedDB), a practice mock in progress, busy times read from her calendar, the
 * browser's push subscription, the offline copy of Today and the flashcards due (the service
 * worker's "studyos-api" cache, and every other cache but the app's own files: offlineCopy.ts),
 * anything shared into the app and not yet used, and in the Android app the camera's copies of her
 * note photos (forgetCameraCopies).
 * Kept: how the app looks on this device (theme, colours, font, time format, language), which is
 * the device's, not hers.
 */
import { clearNoteDraftsOf } from "./noteDraft.ts";
import { forgetBusyTimes } from "./busyTimes.ts";
import { dropBrowserPush } from "./push.ts";
import { forgetOfflineCopy } from "./offlineCopy.ts";
import { forgetCameraCopies } from "./cameraCopies.ts";
import { JUST_ONBOARDED } from "./components/TermCourses.tsx";
import { FIRST_TOUR_PENDING_KEY, tourAnnouncedKey, tourSeenKey } from "./tourScripts.ts";

/** Drafts and work in progress in local and session storage, keyed by her id. */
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
    k === `studyos.lawCase:${userId}` ||                       // a law case essay draft in progress (components/LawCasePractice.tsx)
    k === `studyos.reminderDraft:${userId}` ||                 // a new reminder being written (components/Reminders.tsx)
    k.startsWith(`studyos.lectureQuiz.answers:${userId}:`) ||  // answers in a lecture quiz (components/LectureQuizzes.tsx)
    k === `studyos.trailMilestones:${userId}` ||               // celebrated trail milestones (trailMilestones.ts)
    k === tourSeenKey(userId) ||                               // first-sign-in tour completion flag (TermieTour.tsx)
    k === tourAnnouncedKey(userId) ||                          // existing-user help-button announcement flag (TermieTour.tsx)
    k === "studyos_mock_session");                             // a practice mock in progress (screens/Mock.tsx)
  drop(sessionStorage, (k) =>
    k === `studyos.lectureQuiz.open:${userId}` || k === JUST_ONBOARDED || k === FIRST_TOUR_PENDING_KEY || k === "studyos.alerted" ||
    k === "studyos.activeTab" ||                               // active screen remembered across refresh (App.tsx)
    k === "studyos.pendingShare");                             // something shared into the app, not yet used (shareIntake.ts)
}

/** Clear everything this device keeps for her. Never throws. */
export async function forgetThisDevice(userId: string): Promise<void> {
  const step = async (work: () => unknown) => { try { await work(); } catch { /* the next step still runs */ } };
  await step(() => clearLocal(userId));
  await step(() => clearNoteDraftsOf(userId));
  await step(() => forgetBusyTimes());
  await step(() => dropBrowserPush());
  // The service worker's copies: Today and the flashcards due (vite.config.ts runtimeCaching),
  // files shared into the app (public/share-sw.js), and which account they belonged to.
  await step(() => forgetOfflineCopy());
  // The Android app's camera copies of her note photos.
  await step(() => forgetCameraCopies());
}
