import { betaHasOpened } from "./signupSchedule.js";
/**
 * Invite-only trial (owner 2026-11-16: "lock down the webapp to just these emails").
 * ALLOWED_EMAILS on the server (comma- or space-separated, any case) lists the addresses that may
 * use the app. With ALLOWED_EMAILS empty or unset, nothing is restricted (local copies, tests).
 * The list lives only in the server's environment, never in the repo.
 *
 * - Signing in (signIn in auth.ts, for Google in a browser, Google from the iPhone and Android
 *   apps, and the dev login): an address not on the list is refused BEFORE anything is read or
 *   written, so it creates no account and changes none (owner 2026-12-02, decision 3).
 * - onlyInvited (below): a session made before the list was set, for an account not on it, is
 *   ended on its next request and told it is not invited; Google's own sign-in steps still pass,
 *   so someone can switch to an invited account.
 * - The App Review account (REVIEW_LOGIN_EMAIL, reviewLogin.ts) counts as invited while the review
 *   sign-in is on, and the Apple and App Review sign-in steps pass like Google's.
 */
import type { RequestHandler } from "express";
import { isReviewEmail } from "./storeConfig.js";

export function allowedEmails(raw?: string): Set<string> {
  if (raw === undefined && betaHasOpened(process.env.BETA_OPENS)) {
    delete process.env.ALLOWED_EMAILS; // Discard the expired in-process copy as well as the launch job’s file cleanup.
    return new Set();
  }
  raw ??= process.env.ALLOWED_EMAILS ?? "";
  return new Set(raw.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean));
}

/** May this address use the app? Yes for everyone when the list is empty. Capitals and spaces do not matter. */
export function isInvited(email: string, list: Set<string> = allowedEmails()): boolean {
  return list.size === 0 || list.has(String(email ?? "").trim().toLowerCase());
}

export function onlyInvited(fixedList?: Set<string>): RequestHandler {
  return (req, res, next) => {
    const list = fixedList ?? allowedEmails();
    if (!list.size || !req.user) return next();
    const email = String((req.user as { email?: string }).email ?? "");
    if (isInvited(email, list) || isReviewEmail(email)) return next();
    // Signing in (or out) must still work, to change to an invited account.
    if (req.path.startsWith("/auth/google") || req.path.startsWith("/auth/app") || req.path === "/auth/logout" || req.path === "/auth/config" || req.path.startsWith("/auth/apple") || req.path === "/auth/review") return next();
    const refuse = () => res.status(req.path === "/auth/me" ? 403 : 401)
      .json({ code: "NOT_INVITED", error: "อีเมลนี้ยังไม่อยู่ในรายชื่อผู้ได้รับเชิญ" });
    req.logout((err) => {
      if (err || !req.session) return refuse();
      req.session.destroy(() => refuse());
    });
  };
}
