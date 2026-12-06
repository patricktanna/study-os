/**
 * The store launch's settings (docs/APPLE_SIGN_IN.md): Sign in with Apple, the App Review sign-in
 * and "Report this AI result". Every one is OFF while its variables are unset, and every one is
 * read from the environment when it is asked for (tests change it; nothing is fixed at import).
 *
 * A leaf module: it imports nothing of the server's own, so auth.ts, allowlist.ts, aiReports.ts and
 * savedLectures.ts can use it without an import cycle.
 *
 * Nothing secret leaves this file: start-up warnings name variables only, never a value, the key
 * file's path or its contents.
 */
import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, isAbsolute, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { Request } from "express";

export interface AppleKeyConfig { teamId: string; keyId: string; key: KeyObject }
export interface AppleConfig extends AppleKeyConfig { bundleId: string | null; servicesId: string | null; signInOff: boolean }

const APPLE_ID_PART = /^[A-Z0-9]{10}$/;
const APPLE_CLIENT_ID = /^[A-Za-z0-9.-]{1,255}$/;
const APPLE_VARIABLES = ["APPLE_TEAM_ID", "APPLE_KEY_ID", "APPLE_PRIVATE_KEY_FILE", "APPLE_BUNDLE_ID", "APPLE_SERVICES_ID"] as const;

/** Optional Bangkok activation date. Invalid dates fail closed; evaluated per request,
 * so staging credentials never enables collection before the agreed policy date. */
export function storeFeaturesActive(env: NodeJS.ProcessEnv = process.env, now = Date.now()): boolean {
  const day = env.STORE_FEATURES_FROM;
  if (!day) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const start = Date.parse(`${day}T00:00:00+07:00`);
  return Number.isFinite(start) && new Date(start + 7 * 3600_000).toISOString().slice(0, 10) === day && now >= start;
}

/** The repository's root, real-pathed (the same root env.ts resolves the data paths from). */
const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const real = (path: string): string => {
  try { return realpathSync(path); } catch { return resolve(path); }
};
const inside = (child: string, parent: string): boolean => child === parent || child.startsWith(parent.endsWith(sep) ? parent : parent + sep);

/** Why a key file is refused, or null when it is usable. Its path and contents are never in the answer. */
type KeyProblem = "missing" | "not-absolute" | "inside" | "unreadable" | "not-p256";
interface KeyResult { key: KeyObject | null; problem: KeyProblem | null }
const keyCache = new Map<string, KeyResult>();

function loadKey(path: string | undefined, env: NodeJS.ProcessEnv): KeyResult {
  if (!path) return { key: null, problem: "missing" };
  // Absolute and without spaces: deploy/set-env.sh refuses spaces, quotes and "#".
  if (!isAbsolute(path) || /\s/.test(path)) return { key: null, problem: "not-absolute" };
  const cached = keyCache.get(path);
  if (cached) return cached;
  const result = readKey(path, env);
  keyCache.set(path, result);
  return result;
}

function readKey(path: string, env: NodeJS.ProcessEnv): KeyResult {
  let where: string;
  try { where = realpathSync(path); } catch { return { key: null, problem: "unreadable" }; }
  // Never inside the repository (a `git add -A` would take it) or the data folders (backups copy them).
  const root = real(REPO_ROOT);
  const data = real(dirname(resolve(REPO_ROOT, env.DB_PATH ?? "data/studyos.db")));
  const uploads = real(resolve(REPO_ROOT, env.UPLOAD_DIR ?? "data/uploads"));
  if (inside(where, root) || inside(where, data) || inside(where, uploads)) return { key: null, problem: "inside" };
  try {
    const key = createPrivateKey(readFileSync(where, "utf8"));
    if (key.asymmetricKeyType !== "ec" || key.asymmetricKeyDetails?.namedCurve !== "prime256v1") return { key: null, problem: "not-p256" };
    return { key, problem: null };
  } catch {
    return { key: null, problem: "unreadable" };
  }
}

/** Forget the cached key (tests that write a new key file, or change the data paths). */
export function resetStoreConfig(): void {
  keyCache.clear();
}

const clientId = (value: string | undefined): string | null => {
  const v = (value ?? "").trim();
  return APPLE_CLIENT_ID.test(v) ? v : null;
};

/**
 * Sign in with Apple's settings, or null unless APPLE_TEAM_ID, APPLE_KEY_ID and a usable key file
 * are all set ("appleKey"). That alone runs the revocation worker; the two client ids turn on the
 * iPhone app's flow (APPLE_BUNDLE_ID) and the browser and sign-in sheet flow (APPLE_SERVICES_ID).
 */
export function appleConfig(env: NodeJS.ProcessEnv = process.env): AppleConfig | null {
  const teamId = (env.APPLE_TEAM_ID ?? "").trim();
  const keyId = (env.APPLE_KEY_ID ?? "").trim();
  if (!APPLE_ID_PART.test(teamId) || !APPLE_ID_PART.test(keyId)) return null;
  const { key } = loadKey(env.APPLE_PRIVATE_KEY_FILE?.trim(), env);
  if (!key) return null;
  return {
    teamId,
    keyId,
    key,
    bundleId: clientId(env.APPLE_BUNDLE_ID),
    servicesId: clientId(env.APPLE_SERVICES_ID),
    signInOff: env.APPLE_SIGNIN_OFF === "true" || !storeFeaturesActive(env),
  };
}

/** AI_REPORTS=on (exactly): "Report this AI result" is on (aiReports.ts). */
export function aiReportsOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.AI_REPORTS === "on" && storeFeaturesActive(env);
}

/** What /api/auth/config tells the sign-in page (auth.ts): which store sign-ins and features are on. */
export function storeSignInConfig(env: NodeJS.ProcessEnv = process.env): { apple: { native: boolean; web: boolean }; review: boolean; aiReports: boolean } {
  const apple = appleConfig(env);
  return {
    apple: {
      native: !!apple && !!apple.bundleId && !apple.signInOff,
      web: !!apple && !!apple.servicesId && !apple.signInOff,
    },
    review: reviewLoginConfig(env) !== null,
    aiReports: aiReportsOn(env),
  };
}

export interface ScryptHash { N: number; r: number; p: number; salt: Buffer; hash: Buffer }

const SCRYPT_N = new Set([16384, 32768, 65536]);
const B64URL = /^[A-Za-z0-9_-]+$/;

/** `scrypt.<N>.<r>.<p>.<salt>.<hash>` (base64url), as reviewLogin.ts makes it; anything else is null. */
export function parseScryptHash(text: string): ScryptHash | null {
  const parts = String(text ?? "").trim().split(".");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const [, n, r, p, salt, hash] = parts as [string, string, string, string, string, string];
  if (![n, r, p].every((v) => /^\d{1,6}$/.test(v))) return null;
  const N = Number(n), R = Number(r), P = Number(p);
  if (!SCRYPT_N.has(N) || R !== 8 || P !== 1) return null;
  if (!B64URL.test(salt) || !B64URL.test(hash)) return null;
  const saltBytes = Buffer.from(salt, "base64url"), hashBytes = Buffer.from(hash, "base64url");
  if (saltBytes.length < 16 || hashBytes.length < 32 || hashBytes.length > 64) return null;
  return { N, r: R, p: P, salt: saltBytes, hash: hashBytes };
}

export interface ReviewLogin { email: string; hash: ScryptHash }

const reviewEmailOf = (env: NodeJS.ProcessEnv): string | null => {
  const email = (env.REVIEW_LOGIN_EMAIL ?? "").trim();
  return email.length <= 320 && /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
};

/** The App Review sign-in (reviewLogin.ts): on only with an address AND a valid hash. */
export function reviewLoginConfig(env: NodeJS.ProcessEnv = process.env): ReviewLogin | null {
  if (!storeFeaturesActive(env)) return null;
  const email = reviewEmailOf(env);
  const hash = parseScryptHash(env.REVIEW_LOGIN_PASSWORD_HASH ?? "");
  return email && hash ? { email, hash } : null;
}

/** Is this the App Review address, while the review sign-in is on? Spaces and capitals do not matter. */
export function isReviewEmail(email: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const cfg = reviewLoginConfig(env);
  return !!cfg && cfg.email.toLowerCase() === String(email ?? "").trim().toLowerCase();
}

/** The App Review account(s), in memory. reviewLogin.ts stores the id and marks it at every start. */
const reviewAccounts = new Set<string>();
export function markReviewAccount(userId: string): void {
  reviewAccounts.add(userId);
}
export function isReviewAccountId(userId: string): boolean {
  return reviewAccounts.has(userId);
}

const listOf = (value: string | undefined) => (value ?? "").split(/[\s,;]+/).map((v) => v.trim()).filter(Boolean);

/** Start-up warnings about the store settings, by variable name only (storePublic.ts prints them). */
export function storeStartupWarnings(production: boolean, env: NodeJS.ProcessEnv = process.env): string[] {
  const out: string[] = [];
  if (!storeFeaturesActive(env)) out.push("Store features await STORE_FEATURES_FROM (Bangkok date): Apple sign-in, App Review sign-in and AI reports stay off.");
  const someApple = APPLE_VARIABLES.some((name) => (env[name] ?? "").trim() !== "");
  const apple = appleConfig(env);
  if (someApple && !apple) {
    const wrong: string[] = [];
    if (!APPLE_ID_PART.test((env.APPLE_TEAM_ID ?? "").trim())) wrong.push(env.APPLE_TEAM_ID ? "APPLE_TEAM_ID is not valid" : "APPLE_TEAM_ID is missing");
    if (!APPLE_ID_PART.test((env.APPLE_KEY_ID ?? "").trim())) wrong.push(env.APPLE_KEY_ID ? "APPLE_KEY_ID is not valid" : "APPLE_KEY_ID is missing");
    const { problem } = loadKey(env.APPLE_PRIVATE_KEY_FILE?.trim(), env);
    if (problem === "missing") wrong.push("APPLE_PRIVATE_KEY_FILE is missing");
    else if (problem === "not-absolute") wrong.push("APPLE_PRIVATE_KEY_FILE is not an absolute path without spaces");
    else if (problem === "inside") wrong.push("move APPLE_PRIVATE_KEY_FILE outside the repository and the data folders");
    else if (problem === "unreadable") wrong.push("APPLE_PRIVATE_KEY_FILE cannot be read as a private key");
    else if (problem === "not-p256") wrong.push("APPLE_PRIVATE_KEY_FILE is not an EC P-256 key (the .p8 file Apple gives)");
    out.push(`Sign in with Apple is OFF: ${wrong.join("; ")}.`);
  }
  for (const name of ["APPLE_BUNDLE_ID", "APPLE_SERVICES_ID"] as const) {
    if ((env[name] ?? "").trim() && !clientId(env[name])) out.push(`${name} is not a valid identifier: that Sign in with Apple flow is OFF.`);
  }
  if (apple) {
    const path = env.APPLE_PRIVATE_KEY_FILE!.trim();
    try {
      if (statSync(path).mode & 0o077) out.push("APPLE_PRIVATE_KEY_FILE can be read by other users of this computer: chmod 600 it.");
    } catch { /* it was read a moment ago; a vanished file is the next start's warning */ }
    // The client secret (appleId.ts appleClientSecret) is signed exactly like this for every request.
    try {
      sign("sha256", Buffer.from("termtrail start-up check"), { key: apple.key, dsaEncoding: "ieee-p1363" });
    } catch {
      out.push("Sign in with Apple: a test client secret could not be signed: check APPLE_KEY_ID and APPLE_PRIVATE_KEY_FILE.");
    }
    if (!apple.bundleId && !apple.servicesId) out.push("Sign in with Apple: neither APPLE_BUNDLE_ID nor APPLE_SERVICES_ID is set: only revocations run.");
  }
  if (env.APPLE_SIGNIN_OFF === "true") out.push("APPLE_SIGNIN_OFF is set: Sign in with Apple buttons are off (revocations keep running).");
  const review = reviewLoginConfig(env);
  if ((env.REVIEW_LOGIN_PASSWORD_HASH ?? "").trim() && !parseScryptHash(env.REVIEW_LOGIN_PASSWORD_HASH ?? "")) {
    out.push("REVIEW_LOGIN_PASSWORD_HASH is not a valid hash: App Review sign-in is OFF (make one with npm run review-login-hash --workspace server).");
  } else if ((!reviewEmailOf(env) || !parseScryptHash(env.REVIEW_LOGIN_PASSWORD_HASH ?? "")) && ((env.REVIEW_LOGIN_PASSWORD_HASH ?? "").trim() || (env.REVIEW_LOGIN_EMAIL ?? "").trim())) {
    out.push("App Review sign-in is OFF: it needs both REVIEW_LOGIN_EMAIL (an address) and REVIEW_LOGIN_PASSWORD_HASH.");
  }
  const reviewEmail = reviewEmailOf(env);
  if (reviewEmail && listOf(env.ADMIN_EMAILS).some((e) => e.toLowerCase() === reviewEmail.toLowerCase())) {
    out.push("REVIEW_LOGIN_EMAIL is listed in ADMIN_EMAILS: remove it from ADMIN_EMAILS.");
  }
  if (production && review) out.push("App Review sign-in is ON (REVIEW_LOGIN_EMAIL, REVIEW_LOGIN_PASSWORD_HASH): remove both once the review is done.");
  if (production && listOf(env.SHARED_LECTURE_USERS).includes("*")) {
    out.push("SHARED_LECTURE_USERS is *: every account, testers included, reads the shared lectures.");
  }
  return out;
}

/**
 * One line per step of a store sign-in, in the same form as auth.ts's sign-in log: the time, the
 * kind of device and fixed words. Never an email, account id, Apple account ID, token, code, nonce,
 * state, password or hash.
 */
export function storeSignInLog(req: Request, step: string): void {
  const ua = req.get("user-agent") ?? "";
  const device = /iPhone|iPad/.test(ua) ? (/Version\/|CriOS|FxiOS/.test(ua) ? "iOS browser" : "iOS app web view") : /Android/.test(ua) ? "Android" : "desktop";
  console.log(`[StudyOS] sign-in ${new Date().toISOString()} ${device}: ${step}`);
}
