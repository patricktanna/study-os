/**
 * Sign in with Apple, from the page (STORE_FIX_SPEC D1, D4, D12; server/src/appleSignIn.ts).
 *
 * Three ways, chosen by where the page runs and what the server offers (`/api/auth/config` →
 * `apple: { native, web }`):
 * - "native": the iPhone app with the AppAppleSignIn plugin: Apple's own sheet (native.ts).
 * - "sheet": any other app copy that can open a sign-in sheet (the Android app, an iPhone app from
 *   before the Apple plugin): Apple's web page in the AppSignIn sheet, back with a one-time code.
 * - "web": a browser: the whole page goes to Apple and comes back to `/#apple=<code>`.
 *
 * Nothing about her comes back to the page but a one-time code, and that code is good only with
 * the verifier this page made (kept in sessionStorage in the browser flow, in memory in the sheet).
 * Every request is JSON (postJSON): the server's sign-in routes answer 415 to anything else.
 */
import { postJSON } from "./api.ts";
import { withBase } from "./base.ts";
import { appleSignInNatively, canAppleSignInNatively, canGoogleSignInInApp, googleSignInInApp, inNativeApp, randomB64url, sha256B64url } from "./native.ts";

export type AppleMode = "native" | "sheet" | "web" | null;

/** Where the browser flow keeps its verifier between leaving for Apple and coming back. */
const VERIFIER_KEY = "studyos.appleVerifier";

/** Which Apple button this page can offer; null: none (the server has Apple off, or nothing can work here). */
export function appleMode(cfg: { native: boolean; web: boolean } | undefined): AppleMode {
  if (!cfg) return null;
  if (canAppleSignInNatively() && cfg.native) return "native";
  if (inNativeApp() && canGoogleSignInInApp() && cfg.web) return "sheet";
  if (!inNativeApp() && cfg.web) return "web";
  return null;
}

/** The browser flow: leave for Apple. The page comes back to `/#apple=<code>` or `/?signin=<word>`. */
export async function startAppleWeb(): Promise<void> {
  const verifier = randomB64url();
  const challenge = await sha256B64url(verifier);
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  window.location.assign(withBase(`/api/auth/apple?web=${challenge}`));
}

/** Back from Apple with `#apple=<code>`: the code, read once; the fragment is removed from the address. */
export function takeAppleReturn(): string | null {
  const hash = window.location.hash;
  if (!hash.startsWith("#apple=")) return null;
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  // A code is plain base64url; anything else is not one of ours, and is dropped all the same.
  const code = hash.slice("#apple=".length);
  return /^[A-Za-z0-9_-]{1,200}$/.test(code) ? code : null;
}

/** Trade the code for a session, with the verifier this browser kept (removed first: one try only). */
export async function finishAppleWeb(code: string): Promise<void> {
  let verifier: string | null = null;
  try {
    verifier = sessionStorage.getItem(VERIFIER_KEY);
    sessionStorage.removeItem(VERIFIER_KEY);
  } catch { /* storage blocked: no verifier */ }
  if (!verifier) throw { error: "no verifier", code: "BAD_HANDOFF" };
  await postJSON("/api/auth/apple/redeem", { code, verifier });
}

/** Inside the apps: "cancelled" when she closed the sheet; throws with the server's `code` otherwise. */
export async function appleInApp(mode: "native" | "sheet"): Promise<"done" | "cancelled"> {
  if (mode === "native") return appleSignInNatively((body) => postJSON("/api/auth/apple/native", body));
  return googleSignInInApp(
    (challenge) => new URL(withBase(`/api/auth/apple?app=${challenge}`), window.location.origin).toString(),
    (code, verifier) => postJSON("/api/auth/apple/redeem", { code, verifier }),
  );
}
