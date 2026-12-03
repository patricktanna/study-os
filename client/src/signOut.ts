/**
 * Sign out (the account menu, and the privacy notice screen).
 *
 * The server ends the session first. Only then is the offline copy of her screens deleted
 * (offlineCopy.ts, owner 2026-12-02, decision 4(a)), the app told (busy times are forgotten on
 * SIGNED_OUT, busyTimes.ts), and the page loaded again from the start, so nothing of hers stays in
 * the page's memory for whoever signs in next.
 *
 * Without a connection the server cannot end the session, and she would still be signed in the next
 * time the app opens online. So nothing pretends: it answers false, and the menu says to connect
 * and try again. Unsaved drafts stay on the device under her account, as before.
 */
import { postJSON, SIGNED_OUT } from "./api.ts";
import { withBase } from "./base.ts";
import { forgetOfflineCopy } from "./offlineCopy.ts";
import { forgetCameraCopies } from "./cameraCopies.ts";

/** Sign her out. False (and nothing changed) when the server could not be reached. */
export async function signOut(): Promise<boolean> {
  try {
    await postJSON("/api/auth/logout", {});
  } catch {
    return false;
  }
  await forgetOfflineCopy();
  await forgetCameraCopies(); // the Android app's camera copies of her note photos
  window.dispatchEvent(new Event(SIGNED_OUT));
  window.location.replace(withBase("/"));
  return true;
}
