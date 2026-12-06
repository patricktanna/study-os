/**
 * Talking to Apple for Sign in with Apple (docs/APPLE_SIGN_IN.md). EVERY network request to Apple
 * lives in this file, and nothing else: Apple's public keys, exchanging an authorization code for
 * a refresh token, and revoking that token when an account is deleted. aiGateway.test.ts allows
 * this file to use the network for that reason only.
 *
 * What is checked in a token Apple signed (an id_token, or a server-to-server notification):
 * RS256 only, with a key Apple publishes; the issuer; the audience (the client the token was made
 * for); the times. What Apple answers is read only for the fields used here: its body is never
 * logged and never put into an error message (AppleError messages are fixed words).
 */
import { createHash, createPublicKey, sign, timingSafeEqual, verify, type KeyObject } from "node:crypto";
import { appleConfig, type AppleKeyConfig } from "./storeConfig.js";

export const APPLE_ISSUER = "https://appleid.apple.com";
const KEYS_URL = `${APPLE_ISSUER}/auth/keys`;
const TOKEN_URL = `${APPLE_ISSUER}/auth/token`;
const REVOKE_URL = `${APPLE_ISSUER}/auth/revoke`;
const AUTHORIZE_URL = `${APPLE_ISSUER}/auth/authorize`;

const DAY_MS = 24 * 60 * 60 * 1000;
const KEYS_TTL_MS = DAY_MS;
const KEYS_THROTTLE_MS = 60_000;

export type AppleErrorCode = "APPLE_TOKEN_INVALID" | "APPLE_UNREACHABLE" | "APPLE_CODE_REJECTED" | "APPLE_CONFIG";

/** Something went wrong with Apple. The message is fixed words: never a value, never Apple's answer. */
export class AppleError extends Error {
  readonly code: AppleErrorCode;
  constructor(code: AppleErrorCode, message: string) {
    super(message);
    this.name = "AppleError";
    this.code = code;
  }
}

const invalid = (why: string) => new AppleError("APPLE_TOKEN_INVALID", `Apple token not valid: ${why}`);
const unreachable = () => new AppleError("APPLE_UNREACHABLE", "Apple could not be reached");

/** The two kinds of request made to Apple. Tests pass their own (test/helpers/appleFake.ts). */
export interface AppleNet {
  getJson(url: string): Promise<{ status: number; body: unknown }>;
  postForm(url: string, form: Record<string, string>): Promise<{ status: number; body: unknown }>;
}

async function call(url: string, init: RequestInit): Promise<{ status: number; body: unknown }> {
  let res: Response;
  let text: string;
  try {
    res = await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(10_000) });
    text = await res.text();
  } catch {
    throw unreachable();
  }
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  return { status: res.status, body };
}

/** The real network: the global fetch, 10 seconds at most per request. */
export const appleNet: AppleNet = {
  getJson: (url) => call(url, { method: "GET", headers: { accept: "application/json" } }),
  postForm: (url, form) => call(url, { method: "POST", headers: { accept: "application/json" }, body: new URLSearchParams(form) }),
};

export interface AppleKeys { key(kid: string): Promise<KeyObject> }

/**
 * Apple's public keys, by key id, kept for a day. A key id not seen before makes ONE new request
 * for the keys (at most one a minute), so a forged token with a made-up key id is "not valid", not
 * "Apple is down", and cannot make this server hammer Apple. A failed request keeps the old keys.
 */
export function createAppleKeys(net: AppleNet = appleNet, now: () => number = Date.now): AppleKeys {
  let cache = new Map<string, KeyObject>();
  let fetchedAt: number | null = null;
  let lastAttempt: number | null = null;
  let lastOk = false;
  let inflight: Promise<boolean> | null = null;

  async function load(): Promise<boolean> {
    try {
      const r = await net.getJson(KEYS_URL);
      const keys = r.status === 200 ? (r.body as { keys?: unknown } | null)?.keys : undefined;
      if (!Array.isArray(keys)) throw unreachable();
      const next = new Map<string, KeyObject>();
      for (const jwk of keys as Record<string, unknown>[]) {
        if (!jwk || typeof jwk !== "object") continue;
        const { kty, kid, alg, use, n, e } = jwk;
        // RSA signing keys only: an EC (or any other) key is never imported.
        if (kty !== "RSA" || typeof kid !== "string" || !kid || typeof n !== "string" || typeof e !== "string") continue;
        if (alg !== undefined && alg !== "RS256") continue;
        if (use !== undefined && use !== "sig") continue;
        try { next.set(kid, createPublicKey({ key: { kty, n, e }, format: "jwk" })); } catch { /* not a usable key */ }
      }
      cache = next;
      fetchedAt = now();
      lastOk = true;
      return true;
    } catch {
      lastOk = false;
      return false;
    }
  }

  async function refresh(): Promise<boolean> {
    if (inflight) return inflight;
    lastAttempt = now();
    const p = load();
    inflight = p;
    try { return await p; } finally { if (inflight === p) inflight = null; }
  }

  return {
    async key(kid) {
      const t = now();
      const known = cache.get(kid);
      if (known && fetchedAt !== null && t - fetchedAt < KEYS_TTL_MS) return known;
      const allowed = inflight !== null || lastAttempt === null || t - lastAttempt >= KEYS_THROTTLE_MS;
      if (allowed) {
        const ok = await refresh();
        const k = cache.get(kid);
        if (k) return k; // after a failed request: the key as it was (a stale cache is kept)
        throw ok ? invalid("unknown key") : unreachable();
      }
      if (known) return known;
      throw lastOk && cache.size > 0 ? invalid("unknown key") : unreachable();
    },
  };
}

/** Apple sends some booleans as strings ("true"). */
export function appleTrue(v: unknown): boolean {
  return v === true || v === "true";
}

const RELAY_DOMAINS = new Set(["privaterelay.appleid.com", "private.icloud.com"]);

/** An address Apple's "Hide My Email" made: its domain is exactly one of Apple's relay domains. */
export function isRelayAddress(email: string): boolean {
  const e = String(email ?? "").trim().toLowerCase();
  const at = e.lastIndexOf("@");
  return at > 0 && RELAY_DOMAINS.has(e.slice(at + 1));
}

const B64URL_PART = /^[A-Za-z0-9_-]+$/;

function decodeJson(part: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * A JWT signed by Apple: RS256 with one of Apple's keys, from Apple, for one of `audiences`, and in
 * time. For an id_token: not expired (a minute's grace) and not issued more than 5 minutes ahead,
 * with an account ID (`sub`). For a notification: `exp` only if present, issued within 7 days; its
 * account ID is inside `events`, not at the top. Anything else is APPLE_TOKEN_INVALID.
 */
export async function verifyAppleJwt(
  token: string,
  o: { keys: AppleKeys; audiences: string[]; now?: number; notification?: boolean },
): Promise<Record<string, unknown>> {
  const parts = typeof token === "string" && token.length <= 16_384 ? token.split(".") : [];
  if (parts.length !== 3 || !parts.every((p) => B64URL_PART.test(p))) throw invalid("not a token");
  const [h, p, s] = parts as [string, string, string];
  const header = decodeJson(h);
  if (!header || header.alg !== "RS256") throw invalid("algorithm");
  if (typeof header.kid !== "string" || !header.kid || header.kid.length > 200) throw invalid("key id");
  const key = await o.keys.key(header.kid);
  let good = false;
  try { good = verify("RSA-SHA256", Buffer.from(`${h}.${p}`), key, Buffer.from(s, "base64url")); } catch { good = false; }
  if (!good) throw invalid("signature");
  const claims = decodeJson(p);
  if (!claims) throw invalid("claims");
  if (claims.iss !== APPLE_ISSUER) throw invalid("issuer");
  const audiences = o.audiences.filter(Boolean);
  const aud = typeof claims.aud === "string" ? [claims.aud] : Array.isArray(claims.aud) ? claims.aud.filter((a): a is string => typeof a === "string") : [];
  if (!aud.some((a) => audiences.includes(a))) throw invalid("audience");
  const now = o.now ?? Date.now();
  const exp = claims.exp, iat = claims.iat;
  if (o.notification) {
    if (exp !== undefined && (typeof exp !== "number" || exp * 1000 <= now - 60_000)) throw invalid("expired");
    if (typeof iat !== "number" || iat * 1000 < now - 7 * DAY_MS || iat * 1000 > now + 300_000) throw invalid("issued");
  } else {
    if (typeof exp !== "number" || exp * 1000 <= now - 60_000) throw invalid("expired");
    if (typeof iat !== "number" || iat * 1000 > now + 300_000) throw invalid("issued");
    if (typeof claims.sub !== "string" || claims.sub.length < 1 || claims.sub.length > 255) throw invalid("account");
  }
  return claims;
}

export interface AppleIdClaims { sub: string; aud: string; email: string | null; isPrivateEmail: boolean; nonce: string | null; cHash: string | null; exp: number }

/**
 * An id_token from Apple, checked (verifyAppleJwt), and the few claims this app reads. The email is
 * kept only when Apple says it is verified; it is trimmed and lower-cased.
 */
export async function verifyAppleIdToken(token: string, o: { keys: AppleKeys; audiences: string[]; now?: number }): Promise<AppleIdClaims> {
  const c = await verifyAppleJwt(token, { ...o, notification: false });
  const raw = typeof c.email === "string" ? c.email.trim().toLowerCase() : "";
  const email = raw && raw.length <= 320 && /^[^\s@]+@[^\s@]+$/.test(raw) && appleTrue(c.email_verified) ? raw : null;
  const audiences = o.audiences.filter(Boolean);
  const aud = (typeof c.aud === "string" ? [c.aud] : (c.aud as unknown[])).find((a): a is string => typeof a === "string" && audiences.includes(a))!;
  return {
    sub: c.sub as string,
    aud,
    email,
    isPrivateEmail: appleTrue(c.is_private_email) || (email !== null && isRelayAddress(email)),
    nonce: typeof c.nonce === "string" ? c.nonce : null,
    cHash: typeof c.c_hash === "string" ? c.c_hash : null,
    exp: c.exp as number,
  };
}

/** Does the token's c_hash belong to this authorization code? (base64url of the left half of its SHA-256.) */
export function codeHashMatches(code: string, cHash: string): boolean {
  const want = Buffer.from(createHash("sha256").update(String(code)).digest().subarray(0, 16).toString("base64url"));
  const got = Buffer.from(String(cHash));
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Where a browser or sign-in sheet is sent to sign in with Apple: email only, the answer POSTed back. */
export function appleAuthorizeUrl(o: { clientId: string; redirectUri: string; state: string; nonce: string }): string {
  const query: [string, string][] = [
    ["response_type", "code id_token"],
    ["response_mode", "form_post"],
    ["client_id", o.clientId],
    ["redirect_uri", o.redirectUri],
    ["scope", "email"],
    ["state", o.state],
    ["nonce", o.nonce],
  ];
  return `${AUTHORIZE_URL}?${query.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`;
}

const b64json = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");

/**
 * The client secret Apple asks for: an ES256 JWT signed with the Sign in with Apple key, made for
 * ONE request and good for 5 minutes. Never stored, never logged.
 */
export function appleClientSecret(cfg: AppleKeyConfig, clientId: string, now: number = Date.now()): string {
  const iat = Math.floor(now / 1000);
  const data = `${b64json({ alg: "ES256", kid: cfg.keyId })}.${b64json({ iss: cfg.teamId, iat, exp: iat + 300, aud: APPLE_ISSUER, sub: clientId })}`;
  const signature = sign("sha256", Buffer.from(data), { key: cfg.key, dsaEncoding: "ieee-p1363" });
  return `${data}.${signature.toString("base64url")}`;
}

const APPLE_ERRORS = new Set(["invalid_request", "invalid_client", "invalid_grant", "unauthorized_client", "unsupported_grant_type", "invalid_scope"]);
/** The `error` word of Apple's answer when it is one of OAuth's own words; nothing else is read. */
const errorWord = (body: unknown): string | null => {
  const e = body && typeof body === "object" ? (body as { error?: unknown }).error : undefined;
  return typeof e === "string" && APPLE_ERRORS.has(e) ? e : null;
};
const clientRefused = (status: number, body: unknown) => {
  const e = errorWord(body);
  return status === 401 || (status === 400 && (e === "invalid_client" || e === "unauthorized_client"));
};

/** Provider health for the unread-notice job. No student's token or address is
 * sent. A deliberately nonexistent code must be rejected as invalid_grant;
 * disabled/misconfigured clients and ambiguous/unreachable answers fail closed. */
export async function appleSignInAvailable(appUrl:string, net:AppleNet=appleNet):Promise<boolean> {
  const cfg=appleConfig();
  if(!cfg||cfg.signInOff)return false;
  const clients=[cfg.bundleId,cfg.servicesId].filter((id):id is string=>!!id);
  if(!clients.length)return false;
  try{
    for(const clientId of clients){
      const form:Record<string,string>={client_id:clientId,client_secret:appleClientSecret(cfg,clientId),grant_type:'authorization_code',code:'termtrail-site-check-invalid-code'};
      if(clientId===cfg.servicesId)form.redirect_uri=`${appUrl.replace(/\/+$/,'')}/api/auth/apple/callback`;
      const r=await net.postForm(TOKEN_URL,form);
      if(r.status!==400||errorWord(r.body)!=='invalid_grant')return false;
    }
    return true;
  }catch{return false;}
}

/** The account ID in the id_token Apple returns from /auth/token (straight from Apple over TLS: decoded, not verified). */
function subOf(idToken: unknown): string | null {
  if (typeof idToken !== "string") return null;
  const parts = idToken.split(".");
  if (parts.length !== 3 || !B64URL_PART.test(parts[1]!)) return null;
  const sub = decodeJson(parts[1]!)?.sub;
  return typeof sub === "string" && sub.length >= 1 && sub.length <= 255 ? sub : null;
}

/**
 * Exchange an authorization code (single use) for a refresh token, and say which Apple account it
 * belongs to. Apple refusing our client (wrong key, team or id) is APPLE_CONFIG; a code it refuses
 * (used, expired, someone else's) is APPLE_CODE_REJECTED; Apple down is APPLE_UNREACHABLE.
 */
export async function exchangeAppleCode(
  cfg: AppleKeyConfig,
  o: { clientId: string; code: string; redirectUri?: string; net?: AppleNet },
): Promise<{ refreshToken: string | null; sub: string | null }> {
  let secret: string;
  try { secret = appleClientSecret(cfg, o.clientId); } catch { throw new AppleError("APPLE_CONFIG", "the client secret could not be signed"); }
  const form: Record<string, string> = { client_id: o.clientId, client_secret: secret, code: o.code, grant_type: "authorization_code" };
  if (o.redirectUri) form.redirect_uri = o.redirectUri;
  let r: { status: number; body: unknown };
  try {
    r = await (o.net ?? appleNet).postForm(TOKEN_URL, form);
  } catch (err) {
    throw err instanceof AppleError ? err : unreachable();
  }
  if (r.status === 200) {
    const body = (r.body && typeof r.body === "object" ? r.body : {}) as { refresh_token?: unknown; id_token?: unknown };
    const refreshToken = typeof body.refresh_token === "string" && body.refresh_token ? body.refresh_token : null;
    return { refreshToken, sub: subOf(body.id_token) };
  }
  if (clientRefused(r.status, r.body)) throw new AppleError("APPLE_CONFIG", "Apple refused this server's client");
  if (r.status >= 400 && r.status < 500) throw new AppleError("APPLE_CODE_REJECTED", "Apple refused the authorization code");
  throw unreachable();
}

/**
 * Ask Apple to end the link a refresh token stands for. "done" when Apple confirms, or says the
 * token is already dead (invalid_grant); "client_refused" when Apple refuses our client (the key or
 * ids are wrong: the token must be kept and tried again once they are fixed); "retry" otherwise.
 */
export async function revokeAppleToken(
  cfg: AppleKeyConfig,
  o: { clientId: string; token: string; net?: AppleNet },
): Promise<"done" | "retry" | "client_refused"> {
  try {
    const secret = appleClientSecret(cfg, o.clientId);
    const r = await (o.net ?? appleNet).postForm(REVOKE_URL, { client_id: o.clientId, client_secret: secret, token: o.token, token_type_hint: "refresh_token" });
    if (r.status === 200) return "done";
    if (r.status === 400 && errorWord(r.body) === "invalid_grant") return "done";
    if (clientRefused(r.status, r.body)) return "client_refused";
    return "retry";
  } catch {
    return "retry";
  }
}
