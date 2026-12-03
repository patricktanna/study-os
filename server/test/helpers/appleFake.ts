/**
 * A stand-in for Apple's sign-in servers, for the Sign in with Apple tests: throwaway keys made
 * here (never a real one), Apple's public keys (/auth/keys), its token exchange (/auth/token) and
 * revocation (/auth/revoke), with a log of every request, answers settable per call, and a switch
 * that makes the network fail. Also sets and restores the environment the store settings read.
 */
import { createHash, createHmac, createSign, generateKeyPairSync, randomBytes, type KeyObject } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AppleNet } from "../../src/appleId.js";
import { resetStoreConfig } from "../../src/storeConfig.js";

export const ISSUER = "https://appleid.apple.com";
export const TEAM_ID = "TEAMID1234";
export const KEY_ID = "KEYID12345";
export const BUNDLE_ID = "com.patrick.termtrail";
export const SERVICES_ID = "com.patrick.termtrail.signin";

export interface FakeAnswer { status: number; body: unknown }

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
export const b64url = (b: Buffer) => b.toString("base64url");
export const sha256url = (text: string) => b64url(createHash("sha256").update(text).digest());
/** c_hash for an authorization code: base64url of the left 16 bytes of its SHA-256. */
export const cHashOf = (code: string) => b64url(createHash("sha256").update(code).digest().subarray(0, 16));

/** Set (or, with undefined, remove) environment variables; returns a function that puts them back. */
export function setEnv(vars: Record<string, string | undefined>): () => void {
  const before = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  const apply = (v: Record<string, string | undefined>) => {
    for (const [k, value] of Object.entries(v)) {
      if (value === undefined) delete process.env[k];
      else process.env[k] = value;
    }
    resetStoreConfig();
  };
  apply(vars);
  return () => apply(before);
}

export function appleFake() {
  const dir = mkdtempSync(join(tmpdir(), "apple-fake-"));
  // The Sign in with Apple key (.p8): a P-256 key, mode 600, outside the repository.
  const ec = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const keyFile = join(dir, `AuthKey_${KEY_ID}.p8`);
  writeFileSync(keyFile, ec.privateKey.export({ format: "pem", type: "pkcs8" }), { mode: 0o600 });

  // Apple's signing keys (RSA), published at /auth/keys.
  const signing: { kid: string; privateKey: KeyObject; jwk: Record<string, unknown> }[] = [];
  const addSigningKey = (kid: string) => {
    const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
    signing.push({ kid, privateKey: pair.privateKey, jwk: { ...pair.publicKey.export({ format: "jwk" }), kid, alg: "RS256", use: "sig" } });
    return pair.privateKey;
  };
  addSigningKey("fake-kid-1");
  /** Extra JWKs published beside the signing keys (an EC key, for instance). */
  const extraJwks: Record<string, unknown>[] = [];

  const calls: { url: string; form?: Record<string, string> }[] = [];
  const state = {
    down: false,
    keysAnswer: null as FakeAnswer | null,
    tokenAnswers: [] as FakeAnswer[],
    revokeAnswers: [] as FakeAnswer[],
    revokeDefault: { status: 200, body: null } as FakeAnswer,
  };
  const codes = new Map<string, { sub: string; used: boolean }>();
  /** Every refresh token and client secret this fake has seen or handed out (for the log checks). */
  const issued = { refreshTokens: [] as string[], clientSecrets: [] as string[] };

  /** A JWT signed like Apple's (RS256), or with what a test asks for. */
  function signJwt(claims: Record<string, unknown>, o: { kid?: string; alg?: string; key?: KeyObject } = {}): string {
    const kid = o.kid ?? signing[0]!.kid;
    const head = b64({ alg: o.alg ?? "RS256", kid });
    const body = b64(claims);
    const data = `${head}.${body}`;
    if ((o.alg ?? "RS256") === "HS256") return `${data}.${b64url(createHmac("sha256", "guess").update(data).digest())}`;
    if (o.alg === "none") return `${data}.`;
    const key = o.key ?? (signing.find((s) => s.kid === kid) ?? signing[0]!).privateKey;
    return `${data}.${b64url(createSign("RSA-SHA256").update(data).sign(key))}`;
  }

  /** An id_token as Apple makes it; any claim can be replaced or removed (undefined). */
  function signIdToken(claims: Record<string, unknown>, o: { kid?: string; alg?: string; key?: KeyObject } = {}): string {
    const now = Math.floor(Date.now() / 1000);
    const all = { iss: ISSUER, aud: SERVICES_ID, iat: now, exp: now + 600, ...claims };
    return signJwt(Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined)), o);
  }

  /** A fresh, single-use authorization code for this Apple account. */
  function codeFor(sub: string): string {
    const code = `c${randomBytes(16).toString("hex")}.0.ab.${randomBytes(6).toString("hex")}`;
    codes.set(code, { sub, used: false });
    return code;
  }

  const net: AppleNet = {
    async getJson(url) {
      calls.push({ url });
      if (state.down) throw new Error("network down");
      if (url !== `${ISSUER}/auth/keys`) return { status: 404, body: null };
      return state.keysAnswer ?? { status: 200, body: { keys: [...signing.map((s) => s.jwk), ...extraJwks] } };
    },
    async postForm(url, form) {
      calls.push({ url, form: { ...form } });
      if (form.client_secret) issued.clientSecrets.push(form.client_secret);
      if (state.down) throw new Error("network down");
      if (url === `${ISSUER}/auth/token`) {
        const set = state.tokenAnswers.shift();
        if (set) return set;
        const c = codes.get(form.code ?? "");
        if (!c || c.used) return { status: 400, body: { error: "invalid_grant" } };
        c.used = true;
        const refreshToken = `rt.${randomBytes(18).toString("hex")}`;
        issued.refreshTokens.push(refreshToken);
        return { status: 200, body: { access_token: `at.${randomBytes(8).toString("hex")}`, expires_in: 3600, refresh_token: refreshToken, id_token: signIdToken({ sub: c.sub, aud: form.client_id }) } };
      }
      if (url === `${ISSUER}/auth/revoke`) return state.revokeAnswers.shift() ?? state.revokeDefault;
      return { status: 404, body: null };
    },
  };

  const revokeCalls = () => calls.filter((c) => c.url === `${ISSUER}/auth/revoke`);
  const keyFetches = () => calls.filter((c) => c.url === `${ISSUER}/auth/keys`).length;

  /** The environment for Sign in with Apple, both flows on (any variable can be changed or removed). */
  const withAppleEnv = (vars: Record<string, string | undefined> = {}) => setEnv({
    APPLE_TEAM_ID: TEAM_ID, APPLE_KEY_ID: KEY_ID, APPLE_PRIVATE_KEY_FILE: keyFile,
    APPLE_BUNDLE_ID: BUNDLE_ID, APPLE_SERVICES_ID: SERVICES_ID, APPLE_SIGNIN_OFF: undefined, ...vars,
  });

  return {
    net, calls, state, codes, issued, keyFile, dir,
    ecPublicKey: ec.publicKey, ecPrivateKey: ec.privateKey,
    signing, extraJwks, addSigningKey, signJwt, signIdToken, codeFor, revokeCalls, keyFetches, withAppleEnv,
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

/** The environment for the App Review sign-in. */
export const withReviewEnv = (email: string | undefined, hash: string | undefined) =>
  setEnv({ REVIEW_LOGIN_EMAIL: email, REVIEW_LOGIN_PASSWORD_HASH: hash });
