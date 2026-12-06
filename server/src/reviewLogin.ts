/**
 * The App Review sign-in (store launch, D16): ONE fixed account for Apple's and Google's reviewers,
 * turned on by REVIEW_LOGIN_EMAIL and REVIEW_LOGIN_PASSWORD_HASH (an scrypt hash; the password
 * itself is stored nowhere: `npm run review-login-hash --workspace server` makes the hash).
 *
 * - It can never open a real student's account: an address that has a Google or Apple link is
 *   refused, with the same answer as a wrong password.
 * - Wrong tries are counted per visitor only (5 per 15 minutes), before the hash is worked out, so
 *   requests sent together cannot pass the check together; no global lock-out, so a stranger cannot
 *   lock the reviewers out (a counts-only warning when 30 or more wrong tries arrive in an hour).
 * - Every account that has ever been the review account is stored (one app_secrets row each,
 *   `review_account_id:<id>`; the older single `review_account_id` row is still read) and marked at
 *   every start, whatever the settings say, so changing REVIEW_LOGIN_EMAIL never turns the earlier
 *   account back into a student (review fix 2026-12-03): none of them reads the university's lecture
 *   content (savedLectures.ts), and when review login is off at start-up all their sessions are ended.
 * The email, the password and the hash never reach a log.
 */
import { Router, type Request, type Response } from "express";
import { createHash, randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";
import type { DB } from "./db.js";
import { signIn } from "./auth.js";
import { codeGuard } from "./env.js";
import { SESSION_USER } from "./sessionStore.js";
import { markReviewAccount, reviewLoginConfig, storeSignInLog, type ReviewLogin } from "./storeConfig.js";
import { seedReviewSamples } from "./reviewSamples.js";

const maxmem = (N: number, r: number) => 128 * N * r * 2 + 1_048_576;

/** The hash for REVIEW_LOGIN_PASSWORD_HASH: scrypt N=16384 r=8 p=1, a 16-byte salt, a 64-byte key. */
export function hashReviewPassword(password: string, salt: Buffer = randomBytes(16)): string {
  const N = 16384, r = 8, p = 1;
  const key = scryptSync(password, salt, 64, { N, r, p, maxmem: maxmem(N, r) });
  return ["scrypt", N, r, p, salt.toString("base64url"), key.toString("base64url")].join(".");
}

const emailDigest = (email: string) => createHash("sha256").update(String(email).trim().toLowerCase()).digest();

/** Right address AND right password. Both are always worked out (no early answer on a wrong address). */
export async function checkReviewLogin(cfg: ReviewLogin, email: string, password: string): Promise<boolean> {
  const { N, r, p, salt, hash } = cfg.hash;
  const derived = await new Promise<Buffer>((resolve, reject) => {
    scrypt(String(password), salt, hash.length, { N, r, p, maxmem: maxmem(N, r) }, (err, key) => (err ? reject(err) : resolve(key)));
  });
  const passwordOk = timingSafeEqual(derived, hash);
  const emailOk = timingSafeEqual(emailDigest(email), emailDigest(cfg.email));
  return emailOk && passwordOk;
}

const REVIEW_ID = "review_account_id";
const reviewRow = (userId: string) => `${REVIEW_ID}:${userId}`;

/** Every stored review account id: one row each, plus the older single row if it is still there. */
export function storedReviewAccountIds(db: DB): string[] {
  const values = db.prepare("SELECT value FROM app_secrets WHERE name = ? OR name GLOB ?").pluck().all(REVIEW_ID, `${REVIEW_ID}:*`) as string[];
  return [...new Set(values)];
}

/**
 * At start-up: mark every stored review account (a row is forgotten once its account no longer
 * exists), and end all their sessions when review login is off. Then also mark the account that has
 * REVIEW_LOGIN_EMAIL and no Google or Apple link, while review login is on.
 */
export function loadReviewAccount(db: DB): void {
  const cfg = reviewLoginConfig();
  let signedOut = 0;
  for (const id of storedReviewAccountIds(db)) {
    if (!db.prepare("SELECT 1 FROM users WHERE id = ?").get(id)) {
      db.prepare("DELETE FROM app_secrets WHERE (name = ? OR name GLOB ?) AND value = ?").run(REVIEW_ID, `${REVIEW_ID}:*`, id);
      continue;
    }
    markReviewAccount(id);
    if (!cfg) signedOut += db.prepare(`DELETE FROM sessions WHERE ${SESSION_USER} = ?`).run(id).changes;
  }
  if (signedOut > 0) console.log("[StudyOS] review login off: review account signed out");
  if (cfg) {
    const ids = db.prepare("SELECT id FROM users WHERE lower(email) = lower(?) AND google_id IS NULL AND apple_sub IS NULL").pluck().all(cfg.email) as string[];
    for (const id of ids) markReviewAccount(id);
  }
}

const HOUR = 60 * 60 * 1000;
const wrongTries: number[] = [];
let lastWarning = 0;

/** Counts only: the number of wrong tries in the last hour, at most once an hour, from 30. */
function noteWrongTry(now = Date.now()): void {
  wrongTries.push(now);
  while (wrongTries.length && wrongTries[0]! <= now - HOUR) wrongTries.shift();
  if (wrongTries.length > 10_000) wrongTries.splice(0, wrongTries.length - 10_000);
  if (wrongTries.length >= 30 && now - lastWarning >= HOUR) {
    lastWarning = now;
    console.warn(`[StudyOS] review: ${wrongTries.length} wrong tries in the last hour`);
  }
}

const ERR = {
  NOT_FOUND: "ไม่พบ",
  JSON_ONLY: "คำขอต้องเป็น JSON",
  BAD_REQUEST: "คำขอไม่ถูกต้อง",
  TOO_MANY: "ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่",
  BAD_LOGIN: "อีเมลหรือรหัสผ่านไม่ถูกต้อง",
  SIGNIN_FAILED: "เข้าสู่ระบบไม่สำเร็จ",
} as const;
const fail = (res: Response, status: number, code: keyof typeof ERR) => res.status(status).json({ error: ERR[code], code });

/** POST /auth/review { email, password } (JSON only): 404 while review login is off. */
export function reviewRoutes(router: Router, db: DB): void {
  const perVisitor = codeGuard(5, 15 * 60_000);
  router.post("/auth/review", async (req: Request, res: Response) => {
    const cfg = reviewLoginConfig();
    if (!cfg) return fail(res, 404, "NOT_FOUND");
    if (!req.is("application/json")) return fail(res, 415, "JSON_ONLY");
    const { email, password } = (req.body ?? {}) as { email?: unknown; password?: unknown };
    if (typeof email !== "string" || !email || email.length > 320 || typeof password !== "string" || !password || password.length > 1024) {
      return fail(res, 400, "BAD_REQUEST");
    }
    // The visitor's address goes only to the in-memory guard: never logged, never stored.
    const who = req.ip ?? "unknown";
    if (perVisitor.blocked(who)) return fail(res, 429, "TOO_MANY");
    perVisitor.wrong(who);
    let right = false;
    try { right = await checkReviewLogin(cfg, email, password); } catch { right = false; }
    if (!right) {
      noteWrongTry();
      storeSignInLog(req, "review: wrong");
      return fail(res, 403, "BAD_LOGIN");
    }
    perVisitor.right(who);
    const real = db.prepare("SELECT 1 FROM users WHERE lower(email) = lower(?) AND (google_id IS NOT NULL OR apple_sub IS NOT NULL)").get(cfg.email);
    if (real) {
      storeSignInLog(req, "review: refused (address belongs to a real account)");
      return fail(res, 403, "BAD_LOGIN");
    }
    // Permissive on purpose: the reviewers' account works with sign-ups closed and an invite list.
    const result = signIn(db, { email: cfg.email }, { signupsClosed: false, invited: new Set() });
    if ("refused" in result) return fail(res, 500, "SIGNIN_FAILED");
    markReviewAccount(result.userId);
    db.prepare("INSERT INTO app_secrets (name, value) VALUES (?, ?) ON CONFLICT(name) DO NOTHING").run(reviewRow(result.userId), result.userId);
    if (process.env.REVIEW_SAMPLE_DATA === "on") seedReviewSamples(db, result.userId);
    req.logIn({ id: result.userId } as Express.User, (err) => {
      storeSignInLog(req, err ? "review: failed (no session)" : "review: signed in");
      return err ? fail(res, 500, "SIGNIN_FAILED") : res.json({ ok: true });
    });
  });
}
