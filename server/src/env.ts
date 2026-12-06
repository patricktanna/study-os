import { betaHasOpened } from "./signupSchedule.js";
/**
 * Loads and validates environment variables in ONE place.
 * Everything else in the server imports `env` from here.
 */
import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";
import { listenHost } from "./transport.js";

// Resolve default data paths to the repo root, so they don't depend on which
// directory `npm run ...` was launched from (workspace scripts run in server/).
const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

// Load .env from repo root (npm workspace CWD is server/, not root).
config({ path: join(repoRoot, ".env") });

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/** "" at the top of a site, or a sub-path such as "/termtrail" (no trailing slash). */
export function normaliseBasePath(value: string | undefined): string {
  const trimmed = (value ?? "").trim().replace(/^\/+|\/+$/g, "");
  if (trimmed && !/^[A-Za-z0-9._~-]+(\/[A-Za-z0-9._~-]+)*$/.test(trimmed)) throw new Error(`BASE_PATH is not a plain path: ${value}`);
  return trimmed ? `/${trimmed}` : "";
}

// AI: DeepSeek only (owner 2026-12-02, decision 7: no Anthropic fallback). The Anthropic SDK is only
// the client library for DeepSeek's Anthropic-compatible API; nothing goes to Anthropic. Without
// DEEPSEEK_API_KEY there is no AI at all (ai.ts isAiConfigured). See deepSeekBaseUrl for the address.
const DEEPSEEK_DEFAULT_URL = "https://api.deepseek.com/anthropic";
const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

/**
 * Where AI requests go. Unset: DeepSeek's Anthropic-compatible endpoint. In production ONLY
 * DeepSeek itself (https://api.deepseek.com) is accepted; anything else turns AI off (null), and
 * index.ts says so at start-up. A local stand-in (http://localhost, 127.0.0.1 or ::1) is accepted in
 * production only with AI_LOCAL_STANDIN=1 set on purpose, and index.ts then warns at every start:
 * whatever listens on that port can forward students' content anywhere, and the key would travel
 * over plain http. Outside production any address is allowed (tests point it at a stand-in).
 */
export function deepSeekBaseUrl(value: string | undefined, nodeEnv: string, localStandin = false): string | null {
  const raw = (value ?? "").trim() || DEEPSEEK_DEFAULT_URL;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (nodeEnv !== "production") return raw;
  if (url.username || url.password) return null;
  if (url.protocol === "https:" && url.hostname === "api.deepseek.com") return raw;
  if (localStandin && LOOPBACK.has(url.hostname)) return raw;
  return null;
}

/** AI_LOCAL_STANDIN=1: a deliberate local stand-in for DeepSeek, even in production (deepSeekBaseUrl). */
export const aiLocalStandin = process.env.AI_LOCAL_STANDIN === "1";

export const env = {
  port: Number(process.env.PORT ?? 3100),
  /**
   * Address to listen on. In production this computer only (127.0.0.1 when unset; any other HOST is
   * refused at start: the tunnel is the only way in, privacy policy section 9). Elsewhere: HOST, or
   * every address when unset. See listenHost in transport.ts.
   */
  host: listenHost(process.env.HOST, process.env.NODE_ENV ?? "development"),
  /** Serve the whole app under this path (the client must be built with the same BASE_PATH). */
  basePath: normaliseBasePath(process.env.BASE_PATH),
  nodeEnv: process.env.NODE_ENV ?? "development",
  tz: process.env.TZ ?? "Asia/Bangkok",
  sessionSecret: required("SESSION_SECRET", "dev-secret"),
  dbPath: resolve(repoRoot, process.env.DB_PATH ?? "data/studyos.db"),
  uploadDir: resolve(repoRoot, process.env.UPLOAD_DIR ?? "data/uploads"),
  /**
   * The folder launchd writes the server's logs to (the Mac that hosts the site: ~/termtrail/logs).
   * With it, logs are moved into dated files every hour and deleted after 90 days
   * (logRetention.ts). "" when unset: nothing is trimmed, and production warns at start-up.
   */
  logDir: process.env.LOG_DIR ? resolve(process.env.LOG_DIR) : "",
  clientDist: process.env.CLIENT_DIST ?? `${repoRoot}client/dist`,
  /** The owner's DeepSeek key. "" = no AI. */
  aiApiKey: (process.env.DEEPSEEK_API_KEY ?? "").trim(),
  /** DeepSeek's Anthropic-compatible endpoint (deepSeekBaseUrl); null = refused, AI off. */
  aiBaseUrl: deepSeekBaseUrl(process.env.DEEPSEEK_BASE_URL, process.env.NODE_ENV ?? "development", aiLocalStandin),
  /** DeepSeek V4 Flash ("deepseek-flash" is the API's id for it). */
  aiModel: process.env.DEEPSEEK_MODEL || "deepseek-flash",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  appUrl: process.env.APP_URL ?? "http://localhost:3100",
  /** Old addresses of this site, comma-separated; requests to them are sent on to APP_URL (moved.ts). */
  movedFrom: process.env.MOVED_FROM ?? "",
  /**
   * The URL scheme that returns a Google sign-in to the iOS app (its bundle identifier, which
   * the app listens for). See appSignIn.ts. server/test/brand.test.ts keeps it equal to the app's.
   */
  iosAppScheme: process.env.IOS_APP_SCHEME ?? "com.patrick.termtrail",
  /** Production only: set ALLOW_DEV_LOGIN=true to keep the password-less dev login. See signInMethods. */
  allowDevLogin: process.env.ALLOW_DEV_LOGIN === "true",
  /**
   * SIGNUPS_CLOSED=true: only accounts that already exist can sign in; a sign-in by anyone else
   * creates nothing and is told when sign-ups open (owner 2026-12-02, before the beta). BETA_OPENS
   * (YYYY-MM-DD) is that date, shown on the sign-in page. See signupState().
   */
  signupsClosed: process.env.SIGNUPS_CLOSED === "true",
  betaOpens: process.env.BETA_OPENS ?? "",
  /** With the dev login on: the access code a visitor must give to use it (a private trial site). */
  devLoginCode: process.env.DEV_LOGIN_CODE ?? "",
  /**
   * A Google Maps key for the Maps Embed API: with it, walking directions open on a Google map
   * inside the app; without it they open in Google Maps. The key is sent to signed-in browsers
   * (an embed key always is: it is part of the map's address), so restrict it at Google to the
   * Maps Embed API and to this site's address.
   */
  googleMapsEmbedKey: process.env.GOOGLE_MAPS_EMBED_KEY ?? "",
  /**
   * The one email the server sends: to an account whose owner has not read the privacy notice by day
   * 60 (noticeFollowUp.ts), through Cloudflare Email Service (mail.ts). CLOUDFLARE_ACCOUNT_ID is the
   * owner's Cloudflare account ID; CLOUDFLARE_EMAIL_TOKEN an API token with "Email Sending: Edit" only
   * (a secret: set with deploy/set-env.sh, never printed). Either unset: no email is sent, and so no
   * account is deleted for an unread notice. MAIL_FROM: the sender, on termtrail.com.
   */
  mailAccountId: (process.env.CLOUDFLARE_ACCOUNT_ID ?? "").trim(),
  mailToken: (process.env.CLOUDFLARE_EMAIL_TOKEN ?? "").trim(),
  mailFrom: (process.env.MAIL_FROM || "hello@termtrail.com").trim(),
  /** NOTICE_FOLLOW_UP=off: no email and no deletion for an unread privacy notice (noticeFollowUp.ts). */
  noticeFollowUpOff: process.env.NOTICE_FOLLOW_UP === "off",
} as const;

export const isProd = env.nodeEnv === "production";

/**
 * Which ways of signing in this server offers.
 *
 * The "dev login" signs anyone in as ANY email address with no password. That
 * is what a developer wants on their own machine and exactly what must not be
 * on the internet, so in production it is off unless ALLOW_DEV_LOGIN=true is
 * set on purpose (for a private trial before Google sign-in is configured).
 * It is never offered once Google sign-in is configured.
 */
export function signInMethods(config: { nodeEnv: string; googleClientId: string; allowDevLogin: boolean; devLoginCode?: string }): { google: boolean; devLogin: boolean; needsCode: boolean } {
  const google = config.googleClientId !== "";
  const devLogin = !google && (config.nodeEnv !== "production" || config.allowDevLogin);
  // DEV_LOGIN_CODE turns the open dev login into "anyone who was given the code".
  return { google, devLogin, needsCode: devLogin && !!config.devLoginCode };
}

/**
 * Whether new accounts may be made, and the date sign-ups open, for the sign-in page. A date
 * that is not a real YYYY-MM-DD is left out rather than shown wrong.
 */
export function signupState(config: { signupsClosed: boolean; betaOpens: string }): { signupsOpen: boolean; betaOpens: string | null } {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(config.betaOpens) && !Number.isNaN(Date.parse(config.betaOpens)) ? config.betaOpens : null;
  const open = !config.signupsClosed || betaHasOpened(date ?? undefined);
  return { signupsOpen: open, betaOpens: open ? null : date };
}

/**
 * Wrong access codes are counted per visitor, so the code cannot be guessed by
 * trying thousands: after `limit` wrong tries, that visitor waits out the window.
 */
export function codeGuard(limit = 8, windowMs = 15 * 60 * 1000) {
  const tries = new Map<string, { count: number; since: number }>();
  const current = (who: string, now: number) => {
    const t = tries.get(who);
    if (t && now - t.since > windowMs) tries.delete(who);
    return tries.get(who);
  };
  return {
    blocked: (who: string, now = Date.now()) => (current(who, now)?.count ?? 0) >= limit,
    wrong: (who: string, now = Date.now()) => {
      const t = current(who, now) ?? { count: 0, since: now };
      t.count += 1;
      tries.set(who, t);
      if (tries.size > 5000) for (const [k, v] of tries) if (now - v.since > windowMs) tries.delete(k);
    },
    right: (who: string) => void tries.delete(who),
  };
}
