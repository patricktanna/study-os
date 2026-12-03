/**
 * The iPhone app's page in the App Store, once it is released there. Until then this is null
 * and the front page's App Store button says "coming soon". The app's Apple ID is 6835044878,
 * so on release this becomes "https://apps.apple.com/app/id6835044878".
 */
export const APP_STORE_URL: string | null = null;

/** The two apps in native/: the iPhone and iPad app, and the Android app. */
export type NativePlatform = "ios" | "android";

/**
 * Which app the page is running in, or null in a browser. Both apps (native/, docs/IOS_APP.md,
 * docs/ANDROID_APP.md) put a `Capacitor` object on every page they show, before the page's own
 * code runs, and show the same web app from the same server, so almost nothing needs to know.
 * Ask this only where the two apps, or an app and a browser, really differ: what a web view
 * cannot do (notifications when the app is closed, Google's sign-in page) and words that name
 * the phone ("the iPhone's calendars", "Settings → Apps").
 */
export function nativePlatform(): NativePlatform | null {
  try {
    // globalThis is the page's window; written so, the server's tests can run this too.
    const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string } }).Capacitor;
    if (cap?.isNativePlatform?.() !== true) return null;
    return cap.getPlatform?.() === "android" ? "android" : "ios";
  } catch {
    return null;
  }
}

/** Inside either app, rather than in a browser. */
export function inNativeApp(): boolean {
  return nativePlatform() !== null;
}

/**
 * Signing in with Google from inside the iPhone or Android app.
 *
 * Google refuses a sign-in inside an app's web view, so each app has a small plugin
 * that opens the sign-in in a real browser: the system's sign-in sheet on iOS
 * (native/ios/App/App/AppSignIn.swift), a Custom Tab on Android
 * (native/android/app/src/main/java/com/patrick/termtrail/AppSignInPlugin.java).
 * That browser cannot hand over a session: it comes back with a one-time code, and
 * this page exchanges the code for its own session. The verifier made here never
 * leaves the page until that exchange, so the code is no use to anyone else
 * (server/src/appSignIn.ts).
 */
interface AppSignInPlugin {
  start(options: { url: string }): Promise<{ url: string }>;
}

function appSignInPlugin(): AppSignInPlugin | null {
  try {
    const plugin = (globalThis as { Capacitor?: { Plugins?: { AppSignIn?: AppSignInPlugin } } }).Capacitor?.Plugins?.AppSignIn;
    return plugin && typeof plugin.start === "function" ? plugin : null;
  } catch {
    return null;
  }
}

/** False in a browser, and in a copy of the app from before it could do this. */
export function canGoogleSignInInApp(): boolean {
  return appSignInPlugin() !== null;
}

const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** "cancelled" when the student closed the sheet; throws when the sign-in did not finish. */
export async function googleSignInInApp(
  startAddress: (challenge: string) => string,
  redeem: (code: string, verifier: string) => Promise<unknown>,
): Promise<"done" | "cancelled"> {
  const plugin = appSignInPlugin();
  if (!plugin) throw new Error("the app cannot open a sign-in sheet");
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  let back: string;
  try {
    back = (await plugin.start({ url: startAddress(challenge) })).url;
  } catch (err) {
    if ((err as { code?: string } | null)?.code === "CANCELLED") return "cancelled";
    throw err;
  }
  const returned = new URL(back).searchParams;
  // Sign-ups closed and this Google account has no account here (server/src/auth.ts).
  if (returned.get("error") === "signups_closed") throw Object.assign(new Error("sign-ups are closed"), { code: "SIGNUPS_CLOSED" });
  // Not on the trial's invite list: nothing was made (server/src/auth.ts signIn).
  if (returned.get("error") === "not_invited") throw Object.assign(new Error("not invited"), { code: "NOT_INVITED" });
  const code = returned.get("code");
  if (!code) throw new Error("the sign-in did not finish");
  await redeem(code, verifier);
  return "done";
}
