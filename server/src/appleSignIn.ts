/**
 * Sign in with Apple (store launch, docs/APPLE_SIGN_IN.md): the routes, the account it opens, and
 * ending the link with Apple when an account goes.
 *
 * Three ways in, each ending in signIn (auth.ts), the one way into an account:
 * - a browser: GET /auth/apple?web=<challenge> → Apple → POST /auth/apple/callback (Apple's
 *   form_post) → /#apple=<one-time code> → POST /auth/apple/redeem { code, verifier };
 * - a sign-in sheet (the Android app, or an iPhone build without the native plugin): the same with
 *   ?app=<challenge>, returning to the app with the one-time code (appSignIn.ts);
 * - the iPhone app: Apple's own sheet, then POST /auth/apple/native { identityToken,
 *   authorizationCode, nonce }.
 *
 * The state sent to Apple is STATELESS (nothing is stored when a sign-in starts): it carries the
 * kind, the page's challenge and an expiry, signed with a key made from SESSION_SECRET; the nonce
 * is derived from it. Apple's form_post is a cross-site POST (no session cookie), so the callback
 * gives a one-time code bound to the challenge, which only the page that started can redeem.
 *
 * Every sign-in exchanges Apple's authorization code (single use) for a refresh token, kept only so
 * that the link can be revoked: when the account is deleted (migration 068), or when Apple says she
 * stopped using Sign in with Apple for the app (consent-revoked, owner 2026-12-03 (Q20)). A refused
 * sign-in leaves nothing at Apple: its fresh token is queued for revocation at once.
 */
import express, { type Request, type Response, type Router } from "express";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { DB } from "./db.js";
import { signIn, type SignInRules } from "./auth.js";
import { createHandoffs, isChallenge, appReturnUrl } from "./appSignIn.js";
import { deleteAccount } from "./accountDelete.js";
import { SESSION_USER } from "./sessionStore.js";
import { env } from "./env.js";
import { APP_NAME } from "./brand.js";
import { appleConfig, storeSignInLog, type AppleKeyConfig } from "./storeConfig.js";
import {
  AppleError, appleAuthorizeUrl, appleNet, codeHashMatches, exchangeAppleCode, isRelayAddress, revokeAppleToken,
  verifyAppleIdToken, verifyAppleJwt, type AppleIdClaims, type AppleKeys, type AppleNet,
} from "./appleId.js";

export interface AppleDeps { net: AppleNet; keys: AppleKeys; now: () => number; rules: SignInRules; secret: string }

const b64url = (b: Buffer) => b.toString("base64url");
const sha256 = (text: string) => createHash("sha256").update(text).digest();
const sameText = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** How long a started sign-in may take at Apple. */
const STATE_TTL_MS = 10 * 60 * 1000;

/**
 * The state and nonce of a browser or sheet sign-in, made and read without storing anything:
 * state = payload "." HMAC(payload); nonce = HMAC(state). K is made from SESSION_SECRET.
 */
export function appleStateCodec(secret: string, ttlMs: number = STATE_TTL_MS) {
  const k = createHmac("sha256", secret).update("termtrail apple sign-in").digest();
  const mac = (label: string, text: string) => b64url(createHmac("sha256", k).update(label + text).digest());
  return {
    start(kind: "web" | "app", challenge: string, now: number = Date.now()): { state: string; nonce: string } {
      if (!isChallenge(challenge)) throw new Error("not a challenge");
      const payload = b64url(Buffer.from(JSON.stringify({ k: kind, c: challenge, e: now + ttlMs, r: b64url(randomBytes(16)) })));
      const state = `${payload}.${mac("apple-state:", payload)}`;
      return { state, nonce: mac("apple-nonce:", state) };
    },
    read(state: unknown, now: number = Date.now()): { kind: "web" | "app"; challenge: string; nonce: string } | null {
      if (typeof state !== "string" || state.length > 512) return null;
      const parts = state.split(".");
      if (parts.length !== 2) return null;
      const [payload, signature] = parts as [string, string];
      if (!sameText(signature, mac("apple-state:", payload))) return null;
      let p: { k?: unknown; c?: unknown; e?: unknown };
      try { p = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as typeof p; } catch { return null; }
      if (!p || typeof p !== "object") return null;
      if (typeof p.e !== "number" || p.e <= now) return null;
      if (p.k !== "web" && p.k !== "app") return null;
      if (!isChallenge(p.c)) return null;
      return { kind: p.k, challenge: p.c, nonce: mac("apple-nonce:", state) };
    },
  };
}

export type AppleRefusal = "NOT_INVITED" | "SIGNUPS_CLOSED" | "APPLE_NO_EMAIL";

/**
 * The account for an Apple sign-in. The Apple account ID first (its stored email, whatever Apple
 * sends now), then the token's verified email. Either way through signIn, so the invite list and
 * closed sign-ups apply exactly as for Google. Links the account to this Apple ID if it has none
 * (the first Apple ID linked stays). Never changes users.email.
 */
export function appleAccount(db: DB, claims: AppleIdClaims, rules: SignInRules): { userId: string } | { refused: AppleRefusal } {
  const linked = db.prepare("SELECT id, email FROM users WHERE apple_sub = ?").get(claims.sub) as { id: string; email: string } | undefined;
  const email = linked ? linked.email : claims.email;
  if (!email) return { refused: "APPLE_NO_EMAIL" };
  const result = signIn(db, { email }, rules);
  if ("refused" in result) return result;
  // A UNIQUE violation here (two accounts racing for one Apple ID) throws: the caller answers 500.
  db.prepare("UPDATE users SET apple_sub = COALESCE(apple_sub, ?) WHERE id = ?").run(claims.sub, result.userId);
  return { userId: result.userId };
}

/**
 * Keep the fresh refresh token on the account when the account is linked to THIS Apple ID; a second
 * Apple ID with the same email signs in but is not linked, and its token is queued for revocation.
 */
export function keepAppleToken(db: DB, userId: string, sub: string, clientId: string, refreshToken: string | null): "kept" | "queued" | "none" {
  if (!refreshToken) return "none";
  const row = db.prepare("SELECT apple_sub FROM users WHERE id = ?").get(userId) as { apple_sub: string | null } | undefined;
  if (row && row.apple_sub === sub) {
    db.prepare("UPDATE users SET apple_refresh_token = ?, apple_client = ?, apple_token_at = ? WHERE id = ?")
      .run(refreshToken, clientId, new Date().toISOString(), userId);
    return "kept";
  }
  queueAppleRevocation(db, clientId, refreshToken);
  return "queued";
}

/** A token to revoke at Apple, linked to nobody (no user id, no email). */
export function queueAppleRevocation(db: DB, clientId: string, token: string, now: number = Date.now()): void {
  const at = new Date(now).toISOString();
  db.prepare("INSERT INTO apple_revocations (client, token, queued_at, next_try_at) VALUES (?, ?, ?, ?)").run(clientId, token, at, at);
}

const signOutEverywhere = (db: DB, userId: string) => db.prepare(`DELETE FROM sessions WHERE ${SESSION_USER} = ?`).run(userId);

/**
 * What Apple's server-to-server notifications do. consent-revoked: the token she holds is queued for
 * revocation, then cleared, and she is signed out (her Apple account ID stays: it is how she finds her
 * account again). account-delete:
 * the link is removed and she is signed out; an account nobody can reach any more (a Hide My Email
 * address and no Google link) is deleted. Anything else, or an Apple ID nobody has: nothing.
 *
 * `time` is the event's event_time in milliseconds, when Apple sent one. A consent-revoked older than
 * the token she holds now (apple_token_at) is about an authorization that has already ended: our own
 * revocation of a deleted account, or a revoke she made before signing in again. It is ignored
 * (review fix 2026-12-03). account-delete has no such rule: a deleted Apple ID cannot sign in again, so
 * that event is never stale.
 */
export async function handleAppleEvent(db: DB, event: { type: string; sub: string; time?: number }): Promise<"signed-out" | "unlinked" | "deleted" | "ignored"> {
  if (event.type !== "consent-revoked" && event.type !== "account-delete") return "ignored";
  const row = db.prepare("SELECT id, email, google_id, apple_refresh_token, apple_client, apple_token_at FROM users WHERE apple_sub = ?").get(event.sub) as
    { id: string; email: string; google_id: string | null; apple_refresh_token: string | null; apple_client: string | null; apple_token_at: string | null } | undefined;
  if (!row) return "ignored";
  if (event.type === "consent-revoked") {
    if (event.time !== undefined && row.apple_token_at !== null && event.time < Date.parse(row.apple_token_at)) return "ignored";
    // The token she holds is queued for revocation before it is cleared, never just dropped: if this
    // notice was about an earlier authorization after all, her newer link at Apple is ended rather
    // than left with no token to end it. If the link has already ended, Apple's 200 or invalid_grant
    // deletes the row at once; any other answer is retried until the 7-day prune (owner 2026-12-03
    // (Q20)). One transaction: a token is never cleared without being queued.
    db.transaction(() => {
      if (row.apple_refresh_token !== null && row.apple_client !== null) queueAppleRevocation(db, row.apple_client, row.apple_refresh_token);
      db.prepare("UPDATE users SET apple_refresh_token = NULL, apple_client = NULL, apple_token_at = NULL WHERE id = ?").run(row.id);
      signOutEverywhere(db, row.id);
    })();
    return "signed-out";
  }
  if (row.google_id === null && isRelayAddress(row.email)) {
    // Only the token goes before the deletion, so the deletion trigger queues nothing for a link Apple
    // already ended. apple_sub stays until the row goes: if the deletion fails, Apple's retry finds her.
    db.prepare("UPDATE users SET apple_refresh_token = NULL, apple_client = NULL, apple_token_at = NULL WHERE id = ?").run(row.id);
    signOutEverywhere(db, row.id);
    await deleteAccount(db, row.id);
    return "deleted";
  }
  db.prepare("UPDATE users SET apple_sub = NULL, apple_refresh_token = NULL, apple_client = NULL, apple_token_at = NULL WHERE id = ?").run(row.id);
  signOutEverywhere(db, row.id);
  return "unlinked";
}

/**
 * The event_time of a notification in milliseconds, or undefined. Apple documents it loosely: a
 * number or a numeric string, below 1e11 read as seconds (review fix 2026-12-03).
 */
export function appleEventTime(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return undefined;
  return n < 1e11 ? n * 1000 : n;
}

/** Tokens wait at most this long to be revoked; then they are dropped (migration 068). */
export const APPLE_REVOCATION_DAYS = 7;

/** Drop revocations queued more than 7 days ago. Returns how many. */
export function pruneAppleRevocations(db: DB, now: number = Date.now()): number {
  const oldest = new Date(now - APPLE_REVOCATION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  return db.prepare("DELETE FROM apple_revocations WHERE queued_at < ?").run(oldest).changes;
}

const MINUTE = 60_000;
/** The wait before the next try: 1, 5 and 30 minutes, then every hour. */
const retryDelay = (tries: number) => (tries <= 1 ? 1 : tries === 2 ? 5 : tries === 3 ? 30 : 60) * MINUTE;

/**
 * One round of revocations: drop the old ones, then try up to 20 that are due. A row goes only when
 * Apple confirms (or says the token is already dead); anything else is tried again later. Needs only
 * the team id, key id and key: each row carries its own client id.
 */
export async function runAppleRevocations(
  db: DB,
  cfg: AppleKeyConfig,
  net: AppleNet = appleNet,
  now: number = Date.now(),
): Promise<{ done: number; waiting: number; dropped: number; clientRefused: boolean }> {
  const dropped = pruneAppleRevocations(db, now);
  const due = db.prepare("SELECT id, client, token, tries FROM apple_revocations WHERE next_try_at <= ? ORDER BY id LIMIT 20")
    .all(new Date(now).toISOString()) as { id: number; client: string; token: string; tries: number }[];
  let done = 0, clientRefused = false;
  for (const row of due) {
    let result: "done" | "retry" | "client_refused";
    try { result = await revokeAppleToken(cfg, { clientId: row.client, token: row.token, net }); } catch { result = "retry"; }
    if (result === "done") {
      db.prepare("DELETE FROM apple_revocations WHERE id = ?").run(row.id);
      done++;
      continue;
    }
    if (result === "client_refused") clientRefused = true;
    const tries = row.tries + 1;
    db.prepare("UPDATE apple_revocations SET tries = ?, next_try_at = ? WHERE id = ?").run(tries, new Date(now + retryDelay(tries)).toISOString(), row.id);
  }
  const waiting = db.prepare("SELECT COUNT(*) FROM apple_revocations").pluck().get() as number;
  return { done, waiting, dropped, clientRefused };
}

const HOUR = 60 * MINUTE;
let lastWaitingLog = 0;
let lastConfigLog = 0;

/** Counts only (2.9 of the spec): never a token, a client id or Apple's answer. */
function reportRevocations(r: { done: number; waiting: number; dropped: number; clientRefused: boolean }): void {
  const now = Date.now();
  if (r.done > 0 || r.dropped > 0 || (r.waiting > 0 && now - lastWaitingLog >= HOUR)) {
    if (r.done === 0 && r.dropped === 0) lastWaitingLog = now;
    console.log(`[StudyOS] apple revocations: ${r.done} done, ${r.waiting} waiting, ${r.dropped} dropped`);
  }
  if (r.clientRefused && now - lastConfigLog >= HOUR) {
    lastConfigLog = now;
    console.warn("[StudyOS] apple revocations: configuration rejected by Apple (check APPLE_KEY_ID/APPLE_PRIVATE_KEY_FILE)");
  }
}

// One run at a time across the worker and revokeSoon; a request made while one runs is done right after it.
let running: Promise<void> | null = null;
const waitingRuns = new Map<DB, AppleNet>();

async function drainRuns(): Promise<void> {
  while (waitingRuns.size > 0) {
    const [db, net] = waitingRuns.entries().next().value as [DB, AppleNet];
    waitingRuns.delete(db);
    const cfg = appleConfig();
    if (!cfg) continue;
    try {
      reportRevocations(await runAppleRevocations(db, cfg, net));
    } catch {
      console.error("[StudyOS] apple revocations: a round failed (it is tried again in a minute)");
    }
  }
}

function kick(): Promise<void> {
  if (!running) {
    running = drainRuns().catch(() => {}).finally(() => {
      running = null;
      if (waitingRuns.size > 0) void kick(); // asked for between the last round and here
    });
  }
  return running;
}

/** Revoke what is due now, without waiting for the worker. Never throws; does nothing without appleKey. */
export function revokeSoon(db: DB, net: AppleNet = appleNet): Promise<void> {
  if (!appleConfig()) return Promise.resolve();
  waitingRuns.set(db, net);
  return kick();
}

/** The revocation worker: a first round after 10 s, then every minute. Never keeps the process alive. */
export function startAppleRevocations(db: DB, net: AppleNet = appleNet): () => void {
  const first = setTimeout(() => void revokeSoon(db, net), 10_000);
  const every = setInterval(() => void revokeSoon(db, net), 60_000);
  first.unref();
  every.unref();
  return () => { clearTimeout(first); clearInterval(every); };
}

const ERR = {
  BAD_REQUEST: "คำขอไม่ถูกต้อง",
  APPLE_OFF: "ยังไม่เปิดให้เข้าสู่ระบบด้วย Apple",
  JSON_ONLY: "คำขอต้องเป็น JSON",
  BAD_HANDOFF: "การเข้าสู่ระบบจากแอปหมดอายุหรือถูกใช้ไปแล้ว ลองใหม่อีกครั้ง",
  SIGNIN_FAILED: "เข้าสู่ระบบไม่สำเร็จ",
  APPLE_TOKEN_INVALID: "เข้าสู่ระบบด้วย Apple ไม่สำเร็จ ลองใหม่อีกครั้ง",
  APPLE_UNREACHABLE: "ติดต่อ Apple ไม่ได้ ลองใหม่อีกครั้ง",
  NOT_INVITED: "อีเมลนี้ยังไม่อยู่ในรายชื่อผู้ได้รับเชิญ",
  SIGNUPS_CLOSED: "ยังไม่เปิดรับสมัครบัญชีใหม่",
  APPLE_NO_EMAIL: "Apple ไม่ได้ส่งอีเมลมา ลองเข้าสู่ระบบด้วย Apple อีกครั้ง",
} as const;
type ErrCode = keyof typeof ERR;
const fail = (res: Response, status: number, code: ErrCode) => res.status(status).json({ error: ERR[code], code });

type Outcome = { ok: true; userId: string } | { ok: false; code: "APPLE_TOKEN_INVALID" | "APPLE_UNREACHABLE" | "APPLE_OFF" | "SIGNIN_FAILED" | AppleRefusal };

const REFUSAL_WORDS: Record<AppleRefusal, string> = {
  NOT_INVITED: "refused (not invited, nothing made)",
  SIGNUPS_CLOSED: "refused (sign-ups closed, no account)",
  APPLE_NO_EMAIL: "refused (no email from Apple, nothing made)",
};

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The page that sends a sign-in sheet back to the app: a meta refresh and a link (no script). */
function appReturnPage(res: Response, result: { code: string } | { error: string }): void {
  const url = escapeHtml(appReturnUrl(env.iosAppScheme, result));
  res.status(200).type("text/html; charset=utf-8").send(
    `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="0;url=${url}"><title>${escapeHtml(APP_NAME)}</title></head><body><p><a href="${url}">กลับไปที่แอป · Return to the app</a></p></body></html>`,
  );
}

const NONCE = /^[A-Za-z0-9_-]{43}$/;
const MAX_USED_NONCES = 5000;

/** The Apple routes (spec 2.3), on the store router (storePublic.ts). */
export function appleRoutes(router: Router, db: DB, deps: AppleDeps): void {
  const handoffs = createHandoffs();
  const codec = appleStateCodec(deps.secret);
  // Native nonces already used, by their hash, until the token they came with expires.
  const usedNonces = new Map<string, number>();
  const callbackUrl = () => `${env.appUrl}/api/auth/apple/callback`;
  const webBack = (res: Response, query: string) => res.redirect(303, `${env.basePath}/${query}`);

  /** Token → code → same Apple ID → account → link and token (D14). Nothing is made until the end. */
  async function signInWithApple(
    req: Request,
    path: string,
    o: { idToken: string; code: string; clientId: string; redirectUri?: string; nonceOk: (claims: AppleIdClaims) => boolean; nonceUsed?: (claims: AppleIdClaims) => void },
  ): Promise<Outcome> {
    const cfg = appleConfig();
    if (!cfg) return { ok: false, code: "APPLE_OFF" };
    let claims: AppleIdClaims;
    try {
      claims = await verifyAppleIdToken(o.idToken, { keys: deps.keys, audiences: [o.clientId], now: deps.now() });
    } catch (err) {
      const down = err instanceof AppleError && err.code === "APPLE_UNREACHABLE";
      storeSignInLog(req, `${path}: ${down ? "Apple could not be reached (keys)" : "refused (token not valid)"}`);
      return { ok: false, code: down ? "APPLE_UNREACHABLE" : "APPLE_TOKEN_INVALID" };
    }
    if (!o.nonceOk(claims)) {
      storeSignInLog(req, `${path}: refused (nonce does not match or was used)`);
      return { ok: false, code: "APPLE_TOKEN_INVALID" };
    }
    o.nonceUsed?.(claims);
    let exchanged: { refreshToken: string | null; sub: string | null };
    try {
      exchanged = await exchangeAppleCode(cfg, { clientId: o.clientId, code: o.code, redirectUri: o.redirectUri, net: deps.net });
    } catch (err) {
      const code = err instanceof AppleError ? err.code : "APPLE_UNREACHABLE";
      if (code === "APPLE_CONFIG") {
        storeSignInLog(req, "apple: Apple refused our client (check APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY_FILE)");
        return { ok: false, code: "APPLE_OFF" };
      }
      if (code === "APPLE_CODE_REJECTED") {
        storeSignInLog(req, `${path}: refused (Apple refused the code)`);
        return { ok: false, code: "APPLE_TOKEN_INVALID" };
      }
      storeSignInLog(req, `${path}: Apple could not be reached (code)`);
      return { ok: false, code: "APPLE_UNREACHABLE" };
    }
    const revokeFresh = () => {
      if (!exchanged.refreshToken) return;
      try { queueAppleRevocation(db, o.clientId, exchanged.refreshToken); } catch { /* the token dies with Apple's own expiry */ }
      void revokeSoon(db, deps.net);
    };
    if (!exchanged.sub || exchanged.sub !== claims.sub || (claims.cHash !== null && !codeHashMatches(o.code, claims.cHash))) {
      storeSignInLog(req, `${path}: refused (the code is not this Apple ID's, nothing made)`);
      revokeFresh();
      return { ok: false, code: "APPLE_TOKEN_INVALID" };
    }
    try {
      const account = appleAccount(db, claims, deps.rules);
      if ("refused" in account) {
        storeSignInLog(req, `${path}: ${REFUSAL_WORDS[account.refused]}`);
        revokeFresh();
        return { ok: false, code: account.refused };
      }
      if (keepAppleToken(db, account.userId, claims.sub, o.clientId, exchanged.refreshToken) === "queued") void revokeSoon(db, deps.net);
      return { ok: true, userId: account.userId };
    } catch {
      storeSignInLog(req, `${path}: failed (the account could not be linked)`);
      revokeFresh();
      return { ok: false, code: "SIGNIN_FAILED" };
    }
  }

  // Start a browser or sign-in sheet sign-in: nothing is stored, the state carries it all.
  router.get("/auth/apple", (req: Request, res: Response) => {
    const cfg = appleConfig();
    if (!cfg || !cfg.servicesId || cfg.signInOff) return fail(res, 503, "APPLE_OFF");
    const { web, app } = req.query;
    const kind = web !== undefined && app === undefined ? "web" : app !== undefined && web === undefined ? "app" : null;
    const challenge = kind === "web" ? web : app;
    if (!kind || !isChallenge(challenge)) return fail(res, 400, "BAD_REQUEST");
    const { state, nonce } = codec.start(kind, challenge, deps.now());
    storeSignInLog(req, kind === "app" ? "apple app: sheet opened, to Apple" : "apple web: to Apple");
    res.redirect(302, appleAuthorizeUrl({ clientId: cfg.servicesId, redirectUri: callbackUrl(), state, nonce }));
  });

  // Back from Apple (a form POSTed by Apple's page). Only this route reads a form body.
  const form = express.urlencoded({ extended: false, limit: "16kb", parameterLimit: 10 });
  router.post(
    "/auth/apple/callback",
    (req, res, next) => form(req, res, (err?: unknown) => (err ? webBack(res, "?signin=apple_failed") : next())),
    async (req: Request, res: Response) => {
      const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
      const p = codec.read(body.state, deps.now());
      const cfg = appleConfig();
      if (!p || !cfg || !cfg.servicesId || cfg.signInOff) {
        storeSignInLog(req, `apple: back from Apple, refused (${p ? "Apple sign-in is off" : "state not valid or expired"})`);
        return webBack(res, "?signin=apple_failed");
      }
      const path = p.kind === "app" ? "apple app" : "apple web";
      const back = (outcome: Outcome | "cancelled") => {
        if (outcome !== "cancelled" && outcome.ok) {
          const code = handoffs.issue(outcome.userId, p.challenge);
          storeSignInLog(req, `${path}: back, signed in`);
          return p.kind === "web" ? webBack(res, `#apple=${code}`) : appReturnPage(res, { code });
        }
        const why = outcome === "cancelled" ? "cancelled" : outcome.code;
        if (p.kind === "app") {
          return appReturnPage(res, {
            error: why === "cancelled" ? "cancelled" : why === "APPLE_NO_EMAIL" ? "apple_no_email" : why === "SIGNUPS_CLOSED" ? "signups_closed" : why === "NOT_INVITED" ? "not_invited" : "failed",
          });
        }
        if (why === "cancelled") return webBack(res, "");
        return webBack(res, `?signin=${why === "APPLE_NO_EMAIL" ? "apple_no_email" : why === "SIGNUPS_CLOSED" ? "closed&via=apple" : why === "NOT_INVITED" ? "not_invited&via=apple" : "apple_failed"}`);
      };
      if (body.error !== undefined) {
        const cancelled = body.error === "user_cancelled_authorize";
        storeSignInLog(req, `${path}: back from Apple, ${cancelled ? "cancelled" : "Apple reported an error"}`);
        return back(cancelled ? "cancelled" : { ok: false, code: "APPLE_TOKEN_INVALID" });
      }
      const { id_token: idToken, code } = body;
      if (typeof idToken !== "string" || !idToken || idToken.length > 4096 || typeof code !== "string" || !code || code.length > 1024) {
        storeSignInLog(req, `${path}: back from Apple, refused (no token or code)`);
        return back({ ok: false, code: "APPLE_TOKEN_INVALID" });
      }
      back(await signInWithApple(req, path, {
        idToken, code, clientId: cfg.servicesId, redirectUri: callbackUrl(),
        nonceOk: (claims) => claims.nonce !== null && sameText(claims.nonce, p.nonce),
      }));
    },
  );

  // The page that started a browser or sheet sign-in collects its session: the code and its verifier.
  router.post("/auth/apple/redeem", (req: Request, res: Response) => {
    if (!req.is("application/json")) return fail(res, 415, "JSON_ONLY");
    const { code, verifier } = (req.body ?? {}) as { code?: unknown; verifier?: unknown };
    const redeemed = handoffs.redeem(code, verifier);
    // A code issued up to two minutes before the account was deleted must not make a session.
    const userId = redeemed && db.prepare("SELECT 1 FROM users WHERE id = ?").get(redeemed) ? redeemed : null;
    storeSignInLog(req, `apple: code ${userId ? "redeemed" : redeemed ? "REFUSED (the account no longer exists)" : "REFUSED (expired, reused or wrong verifier)"}`);
    if (!userId) return fail(res, 403, "BAD_HANDOFF");
    req.logIn({ id: userId } as Express.User, (err) => (err ? fail(res, 500, "SIGNIN_FAILED") : res.json({ ok: true })));
  });

  // The iPhone app: Apple's own sheet gave it a token and a code for the nonce's hash.
  router.post("/auth/apple/native", async (req: Request, res: Response) => {
    if (!req.is("application/json")) return fail(res, 415, "JSON_ONLY");
    const cfg = appleConfig();
    if (!cfg || !cfg.bundleId || cfg.signInOff) return fail(res, 503, "APPLE_OFF");
    const { identityToken, authorizationCode, nonce } = (req.body ?? {}) as Record<string, unknown>;
    if (typeof identityToken !== "string" || !identityToken || identityToken.length > 4096
      || typeof authorizationCode !== "string" || !authorizationCode || authorizationCode.length > 1024
      || typeof nonce !== "string" || !NONCE.test(nonce)) return fail(res, 400, "BAD_REQUEST");
    const hashed = b64url(sha256(nonce));
    const t = deps.now();
    for (const [h, until] of usedNonces) if (until <= t) usedNonces.delete(h);
    const outcome = await signInWithApple(req, "apple native", {
      idToken: identityToken, code: authorizationCode, clientId: cfg.bundleId,
      nonceOk: (claims) => claims.nonce !== null && sameText(claims.nonce, hashed) && !usedNonces.has(hashed),
      nonceUsed: (claims) => {
        while (usedNonces.size >= MAX_USED_NONCES) usedNonces.delete(usedNonces.keys().next().value!);
        usedNonces.set(hashed, claims.exp * 1000);
      },
    });
    if (!outcome.ok) {
      const status = { APPLE_TOKEN_INVALID: 401, APPLE_UNREACHABLE: 502, APPLE_OFF: 503, SIGNIN_FAILED: 500, NOT_INVITED: 403, SIGNUPS_CLOSED: 403, APPLE_NO_EMAIL: 403 }[outcome.code];
      return fail(res, status, outcome.code);
    }
    req.logIn({ id: outcome.userId } as Express.User, (err) => {
      storeSignInLog(req, `apple native: ${err ? "failed (no session)" : "signed in"}`);
      return err ? fail(res, 500, "SIGNIN_FAILED") : res.json({ ok: true });
    });
  });

  // Apple's server-to-server notifications (a JWT Apple signed): consent revoked, account deleted…
  router.post("/auth/apple/notifications", async (req: Request, res: Response) => {
    const cfg = appleConfig();
    const audiences = [cfg?.bundleId, cfg?.servicesId].filter((a): a is string => !!a);
    if (!cfg || audiences.length === 0) return fail(res, 503, "APPLE_OFF");
    const payload = (req.body && typeof req.body === "object" ? req.body : {}).payload as unknown;
    if (typeof payload !== "string" || !payload) return fail(res, 400, "BAD_REQUEST");
    let claims: Record<string, unknown>;
    try {
      claims = await verifyAppleJwt(payload, { keys: deps.keys, audiences, now: deps.now(), notification: true });
    } catch (err) {
      const down = err instanceof AppleError && err.code === "APPLE_UNREACHABLE";
      console.warn(`[StudyOS] apple notification: ${down ? "Apple's keys could not be read" : "refused (not signed by Apple)"}`);
      return down ? fail(res, 502, "APPLE_UNREACHABLE") : fail(res, 400, "BAD_REQUEST");
    }
    let events: unknown = claims.events;
    if (typeof events === "string") {
      try { events = JSON.parse(events); } catch { return fail(res, 400, "BAD_REQUEST"); }
    }
    const { type, sub, event_time: eventTime } = (events && typeof events === "object" ? events : {}) as { type?: unknown; sub?: unknown; event_time?: unknown };
    if (typeof type !== "string" || typeof sub !== "string" || !sub || sub.length > 255) return fail(res, 400, "BAD_REQUEST");
    let done: Awaited<ReturnType<typeof handleAppleEvent>>;
    try {
      done = await handleAppleEvent(db, { type, sub, time: appleEventTime(eventTime) });
    } catch {
      console.error("[StudyOS] apple notification: could not be applied");
      return fail(res, 500, "SIGNIN_FAILED");
    }
    const kind = ["consent-revoked", "account-delete", "email-disabled", "email-enabled"].includes(type) ? type : "other";
    console.log(`[StudyOS] apple notification ${new Date().toISOString()}: ${kind}, ${done}`);
    res.json({ ok: true });
  });
}
