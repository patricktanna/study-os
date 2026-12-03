/**
 * Reset account (Settings): the server deletes everything she made or chose (server/src/accountReset.ts),
 * then what this device keeps for her is cleared too (deviceData.ts) and the app opens again at
 * onboarding. Her sign-in stays. How the app looks on this device (theme, colours, font, time
 * format, language) is the device's, not hers, and stays.
 */
import { postJSON } from "./api.ts";
import { withBase } from "./base.ts";
import { disablePush } from "./push.ts";
import { forgetThisDevice } from "./deviceData.ts";

/** Reset her account. Throws (nothing cleared here) if the server did not reset it. */
export async function resetAccount(userId: string): Promise<void> {
  await postJSON("/api/account/reset", { confirm: true });
  // The server forgot this device's notifications; stop the browser's subscription as well (still signed in).
  await disablePush().catch(() => undefined);
  await forgetThisDevice(userId);
  // A fresh start: every screen's memory goes, and AuthGate opens onboarding (onboarded = 0).
  window.location.replace(withBase("/"));
}
