/**
 * Is Google refusing THIS SITE's sign-ins? (owner 2026-12-03; noticeFollowUp.ts.)
 *
 * The privacy-notice email gives a date, and time after the email in which she could not sign in is
 * added to it (privacy policy section 6). siteProbe.ts asks Google every few minutes whether it
 * accepts this site's client ID, secret and return address; this is the second signal, from a
 * student's own sign-in: when the server trades her sign-in code, Google may refuse the site's
 * settings (`invalid_client`, `unauthorized_client`: a wrong or rotated GOOGLE_CLIENT_SECRET), which
 * auth.ts sees on the way back as passport's TokenError. Only that counts: Google's own answer to
 * this server. An error named in the address she comes back with (`?error=…`) is not: anyone can
 * type one. The first such answer is kept in `settings` (the time and Google's code word only, never
 * who was signing in), and the next sign-in that works clears it. While it is set, the
 * privacy-notice job does nothing (and so the time counts as time she could not act). A student
 * pressing Cancel, an expired or reused code, or Google being unreachable is not this.
 */
import type { DB } from "./db.js";

const KEY = "auth:google-refused-since";
/** Google's answers that mean this site's own settings are wrong, not the student's sign-in. */
const SETTINGS_ERRORS = new Set(["invalid_client", "unauthorized_client"]);

/** Back from Google with an error: kept if it is about this site's settings (the first time only). */
export function noteGoogleSignInError(db: DB, err: unknown, now = new Date()): void {
  // passport-oauth2 names Google's answer at the token exchange "TokenError"; an AuthorizationError
  // is built from the return address's own `?error=`, which anyone can send.
  if ((err as { name?: unknown } | null)?.name !== "TokenError") return;
  const code = (err as { code?: unknown } | null)?.code;
  if (typeof code !== "string" || !SETTINGS_ERRORS.has(code)) return;
  db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)").run(KEY, `${now.toISOString()} ${code}`);
}

/** A Google sign-in worked: whatever was wrong is fixed. */
export function noteGoogleSignInWorked(db: DB): void {
  db.prepare("DELETE FROM settings WHERE key = ?").run(KEY);
}

/** Since when Google has refused this site's sign-ins, and with which word; null if it has not. */
export function googleSignInRefused(db: DB): { since: string; code: string } | null {
  const value = db.prepare("SELECT value FROM settings WHERE key = ?").pluck().get(KEY) as string | undefined;
  if (!value) return null;
  const [since = "", code = "?"] = value.split(" ");
  return { since, code };
}
