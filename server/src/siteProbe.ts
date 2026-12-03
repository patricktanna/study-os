/**
 * Can a student reach the site and sign in with Google right now, and does this server's clock agree
 * with Cloudflare's? (owner 2026-12-03; noticeFollowUp.ts asks before every run and every check,
 * FOLLOW_UP.checkMinutes apart.)
 *
 * The privacy-notice email gives a date, and time after the email in which she could not sign in
 * and read the notice is added to it (privacy policy section 6). The server cannot see that from
 * inside: it keeps running while the tunnel, Cloudflare or this Mac's internet is down, and Google
 * shows its own error page, never coming back to this server, when it does not know the site's
 * client or return address. So each run first asks from OUTSIDE, the way a student's phone does:
 *
 * 1. Through Cloudflare and the tunnel back to this server: `${APP_URL}/api/health` must be this
 *    app's answer ({ ok: true, app: "StudyOS" }, not a page Cloudflare or anything else puts in its
 *    place), and `${APP_URL}/api/auth/config` must offer Google sign-in (the only way an emailed
 *    student can sign in). Otherwise "unreachable".
 * 2. Cloudflare's clock (`/cdn-cgi/trace` on the site's host, which Cloudflare's edge answers for
 *    every site it carries, with `ts=` its own time). If this Mac's clock is more than
 *    CLOCK_TOLERANCE_MS from it, "clock": a clock running ahead could otherwise send emails early or
 *    delete accounts before their date (noticeFollowUp.ts also waits CLOCK_TOLERANCE_MS past every
 *    date). If Cloudflare's time cannot be read, "unchecked": not proof that the clock is wrong.
 * 3. Google, with exactly what this server's own sign-in uses (auth.ts googleSignInSettings): the
 *    start of a sign-in (GOOGLE_AUTH, as a student's browser opens it; Google answers with its
 *    sign-in page when it knows the client ID and the return address, and with its error page when
 *    it does not: a wrong or deleted client, or a return address not among the client's Authorized
 *    redirect URIs), and the client ID and secret at GOOGLE_TOKEN with a made-up code (Google
 *    answers `invalid_grant`, "no such code", only when the ID and secret are right). Anything else,
 *    Google not answering included, is "sign-in".
 *
 * Any of these skips the run before it records its time, so the next run counts the whole gap as
 * time she could not act. (A refusal a student meets on the way back is seen where it happens too:
 * signInHealth.ts.)
 *
 * Only the site's own address (APP_URL, https only, no redirects followed), Cloudflare's trace on the
 * same host and those two Google addresses, 15 seconds each; nothing about any student is sent.
 */
const TIMEOUT_MS = 15_000;
export const CLOCK_TOLERANCE_MS = 10 * 60_000;

export type ProbeResult =
  | { ok: true }
  | { ok: false; reason: "unreachable" | "clock" | "unchecked" | "sign-in"; detail: string };
/** `now`: the time the run believes it is (compared with Cloudflare's). */
export type SiteProbe = (now: Date) => Promise<ProbeResult>;

/** What this server's Google sign-in uses (auth.ts googleSignInSettings), which the probe asks Google about. */
export interface GoogleSignIn {
  clientId: string;
  clientSecret: string;
  /** The return address Google sends a student back to (auth.ts callbackURL). */
  callbackUrl: string;
  scope: readonly string[];
}
const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
/** Sent as the state and as the made-up code: never a real one, and says what it is. */
const PROBE_MARK = "termtrail-site-check";

/**
 * Google's error page carries the error in `authError`: base64url of a small protobuf whose first
 * field is the error's name (`redirect_uri_mismatch`, `invalid_client`, ...). Null if it is not that.
 */
export function googleAuthError(authError: string): string | null {
  try {
    const bytes = Buffer.from(authError, "base64url");
    if (bytes[0] !== 0x0a || bytes.length < 2 || bytes[1]! > 0x7f) return null;
    const name = bytes.subarray(2, 2 + bytes[1]!).toString("latin1");
    return /^[a-z_]{3,40}$/.test(name) ? name : null;
  } catch { return null; }
}

/** Does Google accept this site's sign-ins? A detail for "sign-in" if not, null if it does. */
async function askGoogle(google: GoogleSignIn | null, ask: (url: string, init?: RequestInit) => Promise<Response>): Promise<string | null> {
  if (!google?.clientId) return "Google sign-in is not set up on this server (GOOGLE_CLIENT_ID)";
  if (!google.clientSecret) return "GOOGLE_CLIENT_SECRET is not set, so Google refuses every sign-in";
  // 1. The start of a sign-in, as a student's browser opens it (no cookies: a stranger's browser).
  const start = new URL(GOOGLE_AUTH);
  start.search = new URLSearchParams({
    client_id: google.clientId, redirect_uri: google.callbackUrl, response_type: "code", scope: google.scope.join(" "), state: PROBE_MARK,
  }).toString();
  let res: Response;
  try { res = await ask(start.href, { redirect: "manual" }); } catch { return "Google's sign-in page could not be reached from this server"; }
  await res.body?.cancel().catch(() => {});
  let to: URL | null = null;
  try { to = new URL(res.headers.get("location") ?? ""); } catch { /* none */ }
  if (res.status < 300 || res.status > 399 || !to || to.protocol !== "https:" || to.hostname !== "accounts.google.com") {
    return `Google's answer to the start of a sign-in could not be read (it answered ${res.status})`;
  }
  if (/\/error\b/.test(to.pathname) || to.searchParams.has("authError")) {
    const code = googleAuthError(to.searchParams.get("authError") ?? "");
    if (code === "redirect_uri_mismatch") {
      return `Google refuses sign-ins that return to ${google.callbackUrl}: it is not one of the client's Authorized redirect URIs (redirect_uri_mismatch)`;
    }
    if (code === "invalid_client" || code === "deleted_client" || code === "unauthorized_client") {
      return `Google does not accept this site's client (${code}): GOOGLE_CLIENT_ID is wrong, or the client was deleted or disabled`;
    }
    return `Google shows its error page instead of the sign-in (${code ?? "no reason given"})`;
  }
  // 2. The client ID and secret, with a made-up code: "no such code" means both are right.
  try {
    res = await ask(GOOGLE_TOKEN, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code", code: PROBE_MARK, client_id: google.clientId, client_secret: google.clientSecret, redirect_uri: google.callbackUrl,
      }).toString(),
    });
  } catch { return "Google's sign-in service could not be reached from this server"; }
  let error = "";
  try { error = String(((await res.json()) as { error?: unknown }).error ?? ""); } catch { /* not JSON */ }
  if (res.status === 400 && error === "invalid_grant") return null;
  if (["invalid_client", "unauthorized_client", "deleted_client"].includes(error)) {
    return `Google refuses this site's client ID and secret (${error}): is GOOGLE_CLIENT_SECRET right, and does the client still exist?`;
  }
  return `Google's answer about this site's client could not be read (it answered ${res.status}${error ? ` ${error}` : ""})`;
}

export function siteProbe(appUrl: string, google: GoogleSignIn | null, fetchImpl: typeof fetch = globalThis.fetch): SiteProbe {
  return async (now) => {
    let site: URL;
    try { site = new URL(appUrl); } catch { return { ok: false, reason: "unreachable", detail: "APP_URL is not an address" }; }
    if (site.protocol !== "https:" || site.username || site.password) {
      return { ok: false, reason: "unreachable", detail: "APP_URL is not a plain https address" };
    }
    const base = `${site.origin}${site.pathname.replace(/\/+$/, "")}`;
    const get = (url: string) => fetchImpl(url, {
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "cache-control": "no-cache" },
    });
    /** Google's two addresses only (askGoogle). */
    const ask = (url: string, init: RequestInit = {}) => fetchImpl(url, { redirect: "error", ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    /** The JSON the site answers from outside, or why not (an "unreachable" detail). */
    const json = async (path: string): Promise<{ body: Record<string, unknown> } | { why: string }> => {
      let res: Response;
      try { res = await get(`${base}${path}`); } catch { return { why: "the site could not be reached from outside" }; }
      const text = await res.text().catch(() => "");
      if (!res.ok) return { why: `the site answered ${res.status} from outside` };
      try {
        const body = JSON.parse(text) as unknown;
        if (body && typeof body === "object" && !Array.isArray(body)) return { body: body as Record<string, unknown> };
      } catch { /* not JSON */ }
      return { why: "the site's address answers from outside, but not with this app" };
    };
    const started = Date.now();
    const health = await json("/api/health");
    if ("why" in health) return { ok: false, reason: "unreachable", detail: health.why };
    if (health.body.ok !== true || health.body.app !== "StudyOS") {
      return { ok: false, reason: "unreachable", detail: "the site's address answers from outside, but not with this app" };
    }
    const config = await json("/api/auth/config");
    if ("why" in config) return { ok: false, reason: "unreachable", detail: `${config.why} (sign-in settings)` };
    if (config.body.google !== true || typeof config.body.googleClientId !== "string" || !config.body.googleClientId) {
      return { ok: false, reason: "unreachable", detail: "the site does not offer Google sign-in, the only way an emailed student can sign in (GOOGLE_CLIENT_ID)" };
    }
    let text: string;
    try {
      const trace = await get(`${site.origin}/cdn-cgi/trace`);
      text = await trace.text();
      if (!trace.ok) return { ok: false, reason: "unchecked", detail: `Cloudflare's time could not be read (it answered ${trace.status})` };
    } catch {
      return { ok: false, reason: "unchecked", detail: "Cloudflare's time could not be read" };
    }
    const ts = /^ts=(\d{9,11}(?:\.\d+)?)$/m.exec(text);
    if (!ts) return { ok: false, reason: "unchecked", detail: "Cloudflare's time could not be read" };
    const ours = now.getTime() + (Date.now() - started);
    const off = ours - Number(ts[1]) * 1000;
    if (Math.abs(off) > CLOCK_TOLERANCE_MS) {
      const minutes = Math.round(Math.abs(off) / 60_000);
      return { ok: false, reason: "clock", detail: `this server's clock is ${minutes} minutes ${off > 0 ? "ahead of" : "behind"} Cloudflare's` };
    }
    const refused = await askGoogle(google, ask);
    if (refused) return { ok: false, reason: "sign-in", detail: refused };
    return { ok: true };
  };
}
