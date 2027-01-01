/**
 * The iPhone & iPad app's public page in the Thailand App Store (Apple ID 6835044878).
 * Uses the /th/ storefront path because storefront-less /app/id6835044878 defaults to US (404).
 */
export const APP_STORE_URL: string | null = "https://apps.apple.com/th/app/termtrail/id6835044878";

/** The verified public Google Play listing (Thailand). */
export const GOOGLE_PLAY_URL: string | null = "https://play.google.com/store/apps/details?id=com.patrick.termtrail";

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

/** Bytes as base64url, without padding (the form the server's sign-in routes expect). */
export const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** `bytes` random bytes as base64url: 32 bytes make 43 characters. */
export function randomB64url(bytes = 32): string {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** base64url(SHA-256(text)): a verifier's challenge, or a raw nonce's hash. */
export async function sha256B64url(text: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
}

/** "cancelled" when the student closed the sheet; throws when the sign-in did not finish. */
export async function googleSignInInApp(
  startAddress: (challenge: string) => string,
  redeem: (code: string, verifier: string) => Promise<unknown>,
): Promise<"done" | "cancelled"> {
  const plugin = appSignInPlugin();
  if (!plugin) throw new Error("the app cannot open a sign-in sheet");
  const verifier = randomB64url();
  const challenge = await sha256B64url(verifier);
  let back: string;
  try {
    back = (await plugin.start({ url: startAddress(challenge) })).url;
  } catch (err) {
    if ((err as { code?: string } | null)?.code === "CANCELLED") return "cancelled";
    throw err;
  }
  const returned = new URL(back).searchParams;
  // Closed Apple's page in the sheet (the Apple sign-in sheet path, appleSignIn.ts): nothing happened.
  if (returned.get("error") === "cancelled") return "cancelled";
  // Apple gave no email address, so no account could be found or made (server/src/appleSignIn.ts).
  if (returned.get("error") === "apple_no_email") throw Object.assign(new Error("Apple gave no email"), { code: "APPLE_NO_EMAIL" });
  // Sign-ups closed and this Google account has no account here (server/src/auth.ts).
  if (returned.get("error") === "signups_closed") throw Object.assign(new Error("sign-ups are closed"), { code: "SIGNUPS_CLOSED" });
  // Not on the trial's invite list: nothing was made (server/src/auth.ts signIn).
  if (returned.get("error") === "not_invited") throw Object.assign(new Error("not invited"), { code: "NOT_INVITED" });
  const code = returned.get("code");
  if (!code) throw new Error("the sign-in did not finish");
  await redeem(code, verifier);
  return "done";
}

/**
 * Sign in with Apple inside the iPhone app (native/ios/App/App/AppAppleSignIn.swift): Apple's own
 * sheet, no web page. The page makes a raw nonce and gives the plugin only its SHA-256, which Apple
 * copies into the signed token; the server gets the raw one and checks the two match, so a token
 * is good only for the page that asked for it (server/src/appleSignIn.ts). The plugin asks Apple for
 * the email scope only and never returns anything but the token and the one-time code.
 */
interface AppAppleSignInPlugin {
  start(options: { nonce: string }): Promise<{ identityToken: string; authorizationCode: string }>;
}

function appAppleSignInPlugin(): AppAppleSignInPlugin | null {
  try {
    const plugin = (globalThis as { Capacitor?: { Plugins?: { AppAppleSignIn?: AppAppleSignInPlugin } } }).Capacitor?.Plugins?.AppAppleSignIn;
    return plugin && typeof plugin.start === "function" ? plugin : null;
  } catch {
    return null;
  }
}

/** In the iPhone app, and a copy of it new enough to have the plugin. */
export function canAppleSignInNatively(): boolean {
  return nativePlatform() === "ios" && appAppleSignInPlugin() !== null;
}

/** "cancelled" when she closed Apple's sheet (or one was already open); throws when it did not finish. */
export async function appleSignInNatively(
  send: (body: { identityToken: string; authorizationCode: string; nonce: string }) => Promise<unknown>,
): Promise<"done" | "cancelled"> {
  const plugin = appAppleSignInPlugin();
  if (!plugin) throw new Error("the app cannot open Apple's sign-in");
  const nonce = randomB64url();
  let got: { identityToken: string; authorizationCode: string };
  try {
    got = await plugin.start({ nonce: await sha256B64url(nonce) });
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code === "CANCELLED" || code === "BUSY") return "cancelled";
    throw err;
  }
  if (typeof got?.identityToken !== "string" || typeof got?.authorizationCode !== "string") throw new Error("Apple's sign-in did not finish");
  await send({ identityToken: got.identityToken, authorizationCode: got.authorizationCode, nonce });
  return "done";
}
