/**
 * Multi-user auth: Google OAuth (production) + dev login (when no Google config).
 * Ported from studyos-public, adapted for study-os's Express 5 setup.
 */
import { Router } from "express";
import type { Request, Response, NextFunction } from "express";
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import type { DB } from "./db.js";
import { storeSignInConfig } from "./storeConfig.js";
import { statsEnabled } from "./siteStats.js";
import { env, signInMethods, signupState, codeGuard } from "./env.js";
import { createHash, timingSafeEqual } from "node:crypto";
import { createHandoffs, isChallenge, appState, challengeFromState, appReturnUrl } from "./appSignIn.js";
import { allowedEmails, isInvited } from "./allowlist.js";
import { POLICY_SHA256, POLICY_VERSION, noticeLive } from "./privacyNotice.js";
import { noteGoogleSignInError, noteGoogleSignInWorked } from "./signInHealth.js";
import type { GoogleSignIn } from "./siteProbe.js";

/**
 * What Google is asked for at sign-in, on EVERY path (a browser, and the iPhone and Android apps'
 * sign-in sheet, `state=app.*`): the email scope only (owner 2026-12-02: from Google, Termtrail
 * keeps only her email address and Google account ID, never her name or profile picture). It is
 * enough: passport-google-oauth20 reads Google's userinfo answer (lib/profile/openid.js), where
 * `sub` (the account ID, every scope) becomes profile.id and `email` with `email_verified` come
 * with the email scope. Google's answer can also carry `picture` with this scope (not checked
 * against Google); the verify step reads only the id and the email, whatever else comes.
 * server/test/noNameOrPhoto.test.ts fails if anything is added.
 */
export const GOOGLE_SCOPES: readonly string[] = Object.freeze(["email"]);

/**
 * What this server's Google sign-in uses: the strategy below, and the privacy-notice job's check that
 * Google still accepts it (siteProbe.ts, which asks Google about exactly these). The secret goes
 * nowhere else.
 */
export function googleSignInSettings(e: { googleClientId: string; googleClientSecret: string; appUrl: string } = env): GoogleSignIn {
  return { clientId: e.googleClientId, clientSecret: e.googleClientSecret, callbackUrl: `${e.appUrl}/api/auth/google/callback`, scope: GOOGLE_SCOPES };
}

/**
 * What a sign-in brings and what is kept of it: her email address and, from Google, her Google
 * account ID. Never a name or a picture (owner 2026-12-02), whatever Google or a caller sends.
 */
export interface SignInProfile {
  googleId?: string;
  email: string;
}

/** Who is signed in, as every request and /api/auth/me see her. No name and no picture (owner 2026-12-02). */
export interface AuthUser {
  id: string;
  email: string;
  plan: string;
  onboarded: number;
  university_id: string | null;
  /**
   * 1 when she has acknowledged the privacy notice of the version AND text in force, or when this
   * server does not ask for it (noticeState in privacyNotice.ts: production with an interim text, or
   * an app built for another text).
   */
  notice_ok: number;
  /** Raised by Reset account: offline copies made before it are never shown (client/src/offlineCopy.ts). */
  data_epoch: number;
  /** The notice in force on this server (version and text): a page built for another reloads first. */
  notice_version: string;
  notice_sha256: string;
  /** The newest version she acknowledged, or null: the notice then says the policy has changed. */
  notice_seen: string | null;
}

declare global {
  namespace Express {
    interface User extends AuthUser {}
  }
}

/**
 * The account for a sign-in: the existing one with that email (so a student who
 * first used dev login keeps their notes when they later sign in with Google,
 * and the Google identity is attached once), or a new one.
 *
 * Capitals do not make a different address: someone who typed "Name@gmail.com" at
 * the dev login is the same person Google later reports as "name@gmail.com".
 * Matching them exactly would hand that student a new, empty account.
 *
 * Only the email address and the Google account ID are written: users.name and users.avatar_url
 * stay empty (owner 2026-12-02; migration 066 cleared the old values and keeps them empty).
 */
export function findOrCreateUser(db: DB, profile: SignInProfile): string {
  // The exact address first; otherwise the oldest account that differs only in capitals.
  const existing = db
    .prepare("SELECT id FROM users WHERE lower(email) = lower(?) ORDER BY email = ? DESC, created_at LIMIT 1")
    .get(profile.email, profile.email) as { id: string } | undefined;

  if (existing) {
    db.prepare(
      "UPDATE users SET google_id = COALESCE(google_id, ?), last_login_at = ? WHERE id = ?",
    ).run(profile.googleId ?? null, new Date().toISOString(), existing.id);
    return existing.id;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const referralCode = id.slice(0, 8);
  db.prepare(
    `INSERT INTO users (id, email, google_id, referral_code, created_at, last_login_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, profile.email, profile.googleId ?? null, referralCode, now, now);
  addStartingRows(db, id);
  return id;
}

/**
 * The account for a sign-in, when new accounts may not be made (sign-ups closed): the existing
 * account, matched as findOrCreateUser matches it, or null. Nothing is written for a stranger.
 */
export function accountForSignIn(db: DB, profile: SignInProfile, allowNew: boolean): string | null {
  if (allowNew) return findOrCreateUser(db, profile);
  const known = db.prepare("SELECT 1 FROM users WHERE lower(email) = lower(?) LIMIT 1").get(profile.email);
  return known ? findOrCreateUser(db, profile) : null;
}

/** Why a sign-in was refused: not on the invite list, or sign-ups closed and no account yet. */
export type SignInRefusal = "NOT_INVITED" | "SIGNUPS_CLOSED";

/** What decides who may sign in: the server's settings, read once when the routes are made. */
export interface SignInRules {
  /** SIGNUPS_CLOSED: only accounts that already exist may sign in. */
  signupsClosed: boolean;
  /** ALLOWED_EMAILS (allowlist.ts); empty = everyone. */
  invited: Set<string>;
}

/**
 * THE way into an account, for every sign-in (Google in a browser, Google from the iPhone and
 * Android apps, the dev login). An address not on the invite list is refused FIRST, before
 * anything is read or written: no account is made and an existing one is not touched, not even its
 * last sign-in time (owner 2026-12-02, decision 3). Then sign-ups closed as before.
 * server/test/signInPaths.test.ts checks that no other code makes an account.
 */
export function signIn(
  db: DB,
  profile: SignInProfile,
  rules: SignInRules,
): { userId: string } | { refused: SignInRefusal } {
  if (!isInvited(profile.email, rules.invited)) return { refused: "NOT_INVITED" };
  const userId = accountForSignIn(db, profile, !rules.signupsClosed);
  return userId ? { userId } : { refused: "SIGNUPS_CLOSED" };
}

/** The rows a brand-new account starts with: a profile not yet onboarded, default notifications. */
export function addStartingRows(db: DB, userId: string): void {
  db.prepare("INSERT INTO user_profiles (user_id) VALUES (?)").run(userId);
  db.prepare("INSERT INTO notification_settings (user_id) VALUES (?)").run(userId);
}

/**
 * Who is signed in, as every request sees her (passport's deserializeUser) and /api/auth/me answers:
 * the account, her onboarding, and whether she has acknowledged the current privacy notice.
 */
export function loadAuthUser(db: DB, id: string): AuthUser | undefined {
  return db
    .prepare(
      `SELECT u.id, u.email, u.plan,
              COALESCE(up.onboarded, 0) AS onboarded, up.university_id,
              CASE WHEN @live THEN EXISTS (SELECT 1 FROM privacy_notice_acks a
                WHERE a.user_id = u.id AND a.version = @version AND a.text_sha256 = @sha) ELSE 1 END AS notice_ok,
              u.data_epoch, @version AS notice_version, @sha AS notice_sha256,
              (SELECT MAX(a.version) FROM privacy_notice_acks a WHERE a.user_id = u.id) AS notice_seen
       FROM users u LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE u.id = @id`,
    )
    .get({ id, version: POLICY_VERSION, sha: POLICY_SHA256, live: noticeLive() ? 1 : 0 }) as AuthUser | undefined;
}

/** Compare two strings without giving away, by timing, how much of a guess was right. */
function sameText(a: string, b: string): boolean {
  const x = createHash("sha256").update(a).digest(), y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
}

export function setupAuth(
  db: DB,
  // Resolve the scheduled beta transition on each sign-in; tests may supply fixed rules.
  rules: SignInRules = { get signupsClosed() { return !signupState(env).signupsOpen; }, get invited() { return allowedEmails(); } },
): Router {
  const google = googleSignInSettings();
  if (google.clientId) {
    passport.use(
      new GoogleStrategy(
        {
          clientID: google.clientId,
          clientSecret: google.clientSecret,
          callbackURL: google.callbackUrl,
          // Also the default for any authenticate() call that names no scope.
          scope: [...GOOGLE_SCOPES],
        },
        (_accessToken, _refreshToken, profile, done) => {
          const email = profile.emails?.[0]?.value ?? "";
          // Accounts are matched by email, so a sign-in with no email, or with one
          // Google has not verified, must not be let in: every email-less sign-in
          // would land in the same account, and an unverified address could claim
          // someone else's.
          const verified = (profile as { _json?: { email_verified?: boolean } })._json?.email_verified;
          if (!email || verified === false) return done(null, false);
          // The account ID and the email only: never profile.displayName, profile.name or
          // profile.photos, even if Google sends them (owner 2026-12-02).
          const result = signIn(db, { googleId: profile.id, email }, rules);
          // Not invited, or sign-ups closed and no account for this address: refused, nothing
          // made, and the page says why.
          if ("refused" in result) return done(null, false, { message: result.refused });
          done(null, { id: result.userId } as any);
        },
      ),
    );
  }

  passport.serializeUser((user: any, done) => done(null, user.id));
  passport.deserializeUser((id: string, done) => {
    done(null, loadAuthUser(db, id) ?? null);
  });

  const router = Router();

  const methods = signInMethods(env);

  // Public: which sign-in buttons the login page should show.
  router.get("/auth/config", (_req: Request, res: Response) => {
    // The Google client's ID is public (it is in every sign-in address); the page needs it to ask
    // Google for busy times (client/src/busyTimes.ts).
    res.json({ ...methods, ...signupState(env), ...storeSignInConfig(), statsSignals: statsEnabled(), googleClientId: env.googleClientId || null });
  });

  // Dev login: any email, no password. Off in production unless allowed on purpose (see signInMethods).
  if (methods.devLogin) {
    const guard = codeGuard();
    router.post("/auth/dev-login", (req: Request, res: Response) => {
      // A name sent with it (older pages had a "name" box) is ignored: no name is kept.
      const { email, code } = req.body as { email?: string; code?: string };
      if (methods.needsCode) {
        const who = req.ip ?? "unknown";
        if (guard.blocked(who)) {
          res.status(429).json({ error: "ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่", code: "TOO_MANY" });
          return;
        }
        if (!sameText(typeof code === "string" ? code : "", env.devLoginCode)) {
          guard.wrong(who);
          res.status(403).json({ error: "รหัสเข้าใช้ไม่ถูกต้อง", code: "BAD_CODE" });
          return;
        }
        guard.right(who);
      }
      if (!email) {
        res.status(400).json({ error: "email required" });
        return;
      }
      const result = signIn(db, { email }, rules);
      if ("refused" in result) {
        res.status(403).json(result.refused === "NOT_INVITED"
          ? { error: "บัญชีนี้ยังไม่ได้รับเชิญให้ใช้ช่วงทดลอง", code: "NOT_INVITED" }
          : { error: "ยังไม่เปิดรับสมัครบัญชีใหม่", code: "SIGNUPS_CLOSED" });
        return;
      }
      const userId = result.userId;
      (req.session as any).passport = { user: userId };
      req.session.save(() => {
        const user = db
          .prepare("SELECT id, email, plan FROM users WHERE id = ?")
          .get(userId);
        res.json(user);
      });
    });
  }

  if (methods.google) {
    // Sign-ins started by the iOS app, waiting to be collected by its web view (appSignIn.ts).
    const handoffs = createHandoffs();

    // `?app=<challenge>`: the iOS app started this, in the system's sign-in sheet.
    router.get("/auth/google", (req: Request, res: Response, next: NextFunction) => {
      const app = req.query.app;
      if (app !== undefined && !isChallenge(app)) {
        res.status(400).json({ error: "คำขอเข้าสู่ระบบจากแอปไม่ถูกต้อง", code: "BAD_APP_SIGNIN" });
        return;
      }
      signInLog(req, app ? "app: sheet opened, to Google" : "web: to Google");
      passport.authenticate("google", {
        scope: [...GOOGLE_SCOPES],
        ...(app ? { state: appState(app) } : {}),
      })(req, res, next);
    });
    // Back from Google. Anything that goes wrong (the student pressed Cancel, the
    // code expired or was reused, Google is unreachable) returns to the login
    // page with a plain message, never a bare server error.
    router.get("/auth/google/callback", (req: Request, res: Response, next: NextFunction) => {
      const challenge = challengeFromState(req.query.state);
      passport.authenticate("google", (err: unknown, user: Express.User | false, info?: { message?: string }) => {
        // Google refusing this site's own settings (a wrong secret) holds the privacy-notice job (signInHealth.ts).
        if (err) noteGoogleSignInError(db, err);
        else if (user) noteGoogleSignInWorked(db);
        const refusal = !err && !user && (info?.message === "SIGNUPS_CLOSED" || info?.message === "NOT_INVITED") ? info.message : undefined;
        // No account id in the log (decision 4(j)): which step, and how it ended.
        signInLog(req, `${challenge ? "app" : "web"}: back from Google, ${err ? "error" : user ? "signed in" : refusal === "SIGNUPS_CLOSED" ? "refused (sign-ups closed, no account)" : refusal === "NOT_INVITED" ? "refused (not invited, nothing made)" : "refused"}`);
        if (challenge) {
          // This browser is the sign-in sheet, not the app: it gets no session. It
          // goes back to the app with a one-time code for the app's web view.
          if (err || !user) return res.redirect(appReturnUrl(env.iosAppScheme, { error: refusal === "SIGNUPS_CLOSED" ? "signups_closed" : refusal === "NOT_INVITED" ? "not_invited" : "failed" }));
          return res.redirect(appReturnUrl(env.iosAppScheme, { code: handoffs.issue(user.id, challenge) }));
        }
        if (err || !user) return res.redirect(`${env.basePath}/?signin=${refusal === "SIGNUPS_CLOSED" ? "closed" : refusal === "NOT_INVITED" ? "not_invited" : "failed"}`);
        req.logIn(user, (loginErr) => res.redirect(loginErr ? `${env.basePath}/?signin=failed` : `${env.basePath}/`));
      })(req, res, next);
    });
    // The app's web view collects its session: the code from the sign-in sheet,
    // and the verifier only this web view has.
    router.post("/auth/app/redeem", (req: Request, res: Response) => {
      const { code, verifier } = (req.body ?? {}) as { code?: unknown; verifier?: unknown };
      const redeemed = handoffs.redeem(code, verifier);
      // A code issued up to two minutes before the account was deleted must not make a session.
      const userId = redeemed && db.prepare("SELECT 1 FROM users WHERE id = ?").get(redeemed) ? redeemed : null;
      signInLog(req, `app: code ${userId ? "redeemed" : redeemed ? "REFUSED (the account no longer exists)" : "REFUSED (expired, reused or wrong verifier)"}`);
      if (!userId) {
        res.status(403).json({ error: "การเข้าสู่ระบบจากแอปหมดอายุหรือถูกใช้ไปแล้ว ลองใหม่อีกครั้ง", code: "BAD_HANDOFF" });
        return;
      }
      req.logIn({ id: userId } as Express.User, (loginErr) => {
        if (loginErr) {
          res.status(500).json({ error: "เข้าสู่ระบบไม่สำเร็จ", code: "SIGNIN_FAILED" });
          return;
        }
        res.json({ ok: true });
      });
    });
  } else {
    // Not configured: say so, instead of an unexplained server error.
    router.get(["/auth/google", "/auth/google/callback"], (_req: Request, res: Response) => {
      res.status(503).json({ error: "ยังไม่ได้ตั้งค่าการเข้าสู่ระบบด้วย Google", code: "GOOGLE_NOT_CONFIGURED" });
    });
  }

  // Not logged (owner 2026-12-02, decision 4(j)): asking who is signed in leaves no line in the logs.
  router.get("/auth/me", (req: Request, res: Response) => {
    if (!req.user) {
      res.json(null);
      return;
    }
    const owners = new Set(
      (process.env.STATS_OWNER_EMAILS ?? "")
        .split(",")
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean),
    );
    if (owners.has(req.user.email.toLowerCase())) {
      res.json({ ...req.user, can_view_stats: true });
      return;
    }
    res.json(req.user);
  });

  router.post("/auth/logout", (req: Request, res: Response) => {
    req.logout(() => res.json({ ok: true }));
  });

  return router;
}

/**
 * One line per sign-in step, to find where a sign-in fails (owner 2026-11-16: a student stuck in
 * a loop in the iPhone app). No names, emails or account ids (owner 2026-12-02): the step, the
 * time and the kind of device only. Server logs are deleted after 90 days (logRetention.ts).
 */
function signInLog(req: Request, step: string): void {
  const ua = req.get("user-agent") ?? "";
  const device = /iPhone|iPad/.test(ua) ? (/Version\/|CriOS|FxiOS/.test(ua) ? "iOS browser" : "iOS app web view") : /Android/.test(ua) ? "Android" : "desktop";
  console.log(`[StudyOS] sign-in ${new Date().toISOString()} ${device}: ${step}`);
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: "กรุณาเข้าสู่ระบบ", code: "UNAUTHENTICATED" });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: "กรุณาเข้าสู่ระบบ", code: "UNAUTHENTICATED" });
    return;
  }
  const admins = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim());
  if (!admins.includes(req.user.email)) {
    res.status(403).json({ error: "admin only" });
    return;
  }
  next();
}
