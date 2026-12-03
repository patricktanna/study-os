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
 */
import type { RequestHandler } from "express";

export function allowedEmails(raw = process.env.ALLOWED_EMAILS ?? ""): Set<string> {
  return new Set(raw.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean));
}

/** May this address use the app? Yes for everyone when the list is empty. Capitals and spaces do not matter. */
export function isInvited(email: string, list: Set<string> = allowedEmails()): boolean {
  return list.size === 0 || list.has(String(email ?? "").trim().toLowerCase());
}

export function onlyInvited(list: Set<string> = allowedEmails()): RequestHandler {
  return (req, res, next) => {
    if (!list.size || !req.user) return next();
    if (isInvited(String((req.user as { email?: string }).email ?? ""), list)) return next();
    // Signing in (or out) must still work, to change to an invited account.
    if (req.path.startsWith("/auth/google") || req.path.startsWith("/auth/app") || req.path === "/auth/logout" || req.path === "/auth/config") return next();
    const refuse = () => res.status(req.path === "/auth/me" ? 403 : 401)
      .json({ code: "NOT_INVITED", error: "บัญชีนี้ยังไม่ได้รับเชิญให้ใช้ช่วงทดลอง" });
    req.logout((err) => {
      if (err || !req.session) return refuse();
      req.session.destroy(() => refuse());
    });
  };
}
