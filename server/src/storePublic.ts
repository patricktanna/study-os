/**
 * The store launch's public routes, mounted in index.ts directly after setupAuth (before requireAuth):
 * - GET /up: {"ok":true} when the database answers, for uptime checks (D17); says nothing else;
 * - Sign in with Apple (appleSignIn.ts) and the App Review sign-in (reviewLogin.ts);
 * - a hook on POST /account/delete (no route of its own: accountDelete.ts answers it): once the
 *   account is deleted, its Apple link is revoked straight away instead of at the next worker round.
 * At creation it also prints the store start-up warnings (names only) and which features are on,
 * starts the revocation worker when Apple's key is set, and ALWAYS the hourly 7-day prune of
 * waiting revocations (even with no Apple settings at all).
 */
import { Router } from "express";
import type { DB } from "./db.js";
import { env, isProd, signupState } from "./env.js";
import { allowedEmails } from "./allowlist.js";
import { appleConfig, reviewLoginConfig, storeSignInConfig, storeStartupWarnings } from "./storeConfig.js";
import { appleNet, createAppleKeys } from "./appleId.js";
import { appleRoutes, pruneAppleRevocations, revokeSoon, startAppleRevocations, type AppleDeps } from "./appleSignIn.js";
import { loadReviewAccount, reviewRoutes, storedReviewAccountIds } from "./reviewLogin.js";

export interface StoreDeps { apple?: Partial<AppleDeps>; worker?: boolean }

const listOf = (value: string | undefined) => (value ?? "").split(/[\s,;]+/).map((v) => v.trim()).filter(Boolean);

/** Start-up warnings that need the database (names only, never a value or an account). */
export function storeDbWarnings(db: DB, vars: NodeJS.ProcessEnv = process.env): string[] {
  const out: string[] = [];
  const queued = db.prepare("SELECT COUNT(*) FROM apple_revocations").pluck().get() as number;
  const linked = db.prepare("SELECT COUNT(*) FROM users WHERE apple_refresh_token IS NOT NULL").pluck().get() as number;
  if ((queued > 0 || linked > 0) && !appleConfig(vars)) {
    out.push("Sign in with Apple tokens are waiting to be revoked: keep APPLE_TEAM_ID, APPLE_KEY_ID and APPLE_PRIVATE_KEY_FILE set.");
  }
  const review = reviewLoginConfig(vars);
  if (review && db.prepare("SELECT 1 FROM users WHERE lower(email) = lower(?) AND (google_id IS NOT NULL OR apple_sub IS NOT NULL)").get(review.email)) {
    out.push("REVIEW_LOGIN_EMAIL belongs to a real account: App Review sign-in refuses it; choose a new address.");
  }
  // Every stored review account (one app_secrets row each, plus the older single row).
  const reviewIds = storedReviewAccountIds(db);
  const lists = ["SHARED_LECTURE_USERS", "OWN_COURSES_ONLY_USERS"].filter((name) => listOf(vars[name]).some((v) => reviewIds.includes(v)));
  if (lists.length) out.push(`The App Review account is listed in ${lists.join(" and ")}: remove it there.`);
  return out;
}

export function createStorePublicRouter(db: DB, deps: StoreDeps = {}): Router {
  const router = Router();
  const apple: AppleDeps = {
    net: appleNet,
    keys: createAppleKeys(deps.apple?.net ?? appleNet),
    now: Date.now,
    // Evaluate the Bangkok beta transition per sign-in; tests may supply fixed rules.
    rules: { get signupsClosed() { return !signupState(env).signupsOpen; }, get invited() { return allowedEmails(); } },
    secret: env.sessionSecret,
    ...deps.apple,
  };

  // Uptime: answers nothing but whether the database answers (no phase, time or time zone).
  router.get("/up", (_req, res) => {
    try {
      db.prepare("SELECT 1").get();
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  // After Settings → Delete account answers 2xx: revoke the deleted account's Apple link now.
  router.post("/account/delete", (_req, res, next) => {
    res.on("finish", () => {
      if (res.statusCode >= 200 && res.statusCode < 300) void revokeSoon(db, apple.net);
    });
    next();
  });

  appleRoutes(router, db, apple);
  reviewRoutes(router, db);

  loadReviewAccount(db);
  for (const line of [...storeStartupWarnings(isProd), ...storeDbWarnings(db)]) console.warn(`[StudyOS] WARNING: ${line}`);
  const on = storeSignInConfig();
  const word = (v: boolean) => (v ? "on" : "off");
  console.log(`[StudyOS] Sign in with Apple: iPhone app ${word(on.apple.native)}, web ${word(on.apple.web)}; App Review sign-in: ${word(on.review)}; AI reports: ${word(on.aiReports)}`);

  if (deps.worker !== false) {
    if (appleConfig()) startAppleRevocations(db, apple.net);
    setInterval(() => {
      try { pruneAppleRevocations(db); } catch { console.error("[StudyOS] apple revocations: the 7-day clean-up failed (tried again in an hour)"); }
    }, 60 * 60 * 1000).unref();
  }
  return router;
}
