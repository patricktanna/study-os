/**
 * Talking to Apple (server/src/appleId.ts): what makes a token Apple signed acceptable, how Apple's
 * keys are fetched and kept, the client secret, and how Apple's answers to the code exchange and to
 * a revocation are read. Apple is the stand-in of helpers/appleFake.ts: throwaway keys, no network.
 */
import { describe, it, expect, afterAll } from "vitest";
import { generateKeyPairSync, verify } from "node:crypto";
import {
  APPLE_ISSUER, AppleError, appleClientSecret, codeHashMatches, createAppleKeys, exchangeAppleCode, isRelayAddress,
  revokeAppleToken, verifyAppleIdToken, verifyAppleJwt, appleSignInAvailable,
} from "../src/appleId.js";
import type { AppleKeyConfig } from "../src/storeConfig.js";
import { appleFake, BUNDLE_ID, ISSUER, KEY_ID, SERVICES_ID, TEAM_ID } from "./helpers/appleFake.js";

const fake = appleFake();
afterAll(() => fake.cleanup());

const cfg: AppleKeyConfig = { teamId: TEAM_ID, keyId: KEY_ID, key: fake.ecPrivateKey };
const sec = (ms: number) => Math.floor(ms / 1000);

describe('Apple-only account access checks',()=>{
  it('accepts only verified client credentials, and never sends a student token',async()=>{
    const restore=fake.withAppleEnv();
    const calls:Record<string,string>[]=[];
    try{
      const net={...fake.net,postForm:async(_url:string,form:Record<string,string>)=>{calls.push(form);return{status:400,body:{error:'invalid_grant'}};}};
      expect(await appleSignInAvailable('https://termtrail.com',net)).toBe(true);
      expect(calls.map(c=>c.client_id)).toEqual([BUNDLE_ID,SERVICES_ID]);
      expect(calls.every(c=>c.code==='termtrail-site-check-invalid-code'&&!('refresh_token'in c))).toBe(true);
      for(const error of ['invalid_client','unauthorized_client','invalid_request'])expect(await appleSignInAvailable('https://termtrail.com',{...net,postForm:async()=>({status:400,body:{error}})})).toBe(false);
      expect(await appleSignInAvailable('https://termtrail.com',{...net,postForm:async()=>{throw new Error('offline');}})).toBe(false);
    }finally{restore();}
    const off=fake.withAppleEnv({APPLE_SIGNIN_OFF:'true'});
    try{expect(await appleSignInAvailable('https://termtrail.com',fake.net)).toBe(false);}finally{off();}
  });
});

/** The error a promise rejects with (or a failure of the test when it resolves). */
async function errorOf(p: Promise<unknown>): Promise<AppleError> {
  try {
    await p;
  } catch (err) {
    expect(err).toBeInstanceOf(AppleError);
    return err as AppleError;
  }
  throw new Error("expected the promise to reject");
}

describe("an id_token from Apple", () => {
  const keys = createAppleKeys(fake.net);
  const check = (token: string, audiences = [SERVICES_ID]) => verifyAppleIdToken(token, { keys, audiences });

  it("is accepted when Apple signed it for this client, in time", async () => {
    const claims = await check(fake.signIdToken({ sub: "001.valid", email: "Ada@Example.com ", email_verified: true, nonce: "n-1", c_hash: "h-1" }));
    expect(claims).toMatchObject({ sub: "001.valid", aud: SERVICES_ID, email: "ada@example.com", isPrivateEmail: false, nonce: "n-1", cHash: "h-1" });
  });

  it("is refused (APPLE_TOKEN_INVALID) for the wrong client, issuer, times, algorithm, signature or shape", async () => {
    const now = sec(Date.now());
    const other = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
    const bad: Record<string, string> = {
      "wrong aud": fake.signIdToken({ sub: "001.a", aud: BUNDLE_ID }),
      "wrong iss": fake.signIdToken({ sub: "001.a", iss: "https://appleid.apple.com.evil.test" }),
      expired: fake.signIdToken({ sub: "001.a", iat: now - 7200, exp: now - 120 }),
      "iat far in the future": fake.signIdToken({ sub: "001.a", iat: now + 3600, exp: now + 7200 }),
      "alg none": fake.signIdToken({ sub: "001.a" }, { alg: "none" }),
      "alg HS256": fake.signIdToken({ sub: "001.a" }, { alg: "HS256" }),
      "bad signature": fake.signIdToken({ sub: "001.a" }, { key: other }),
      "no sub": fake.signIdToken({ sub: undefined }),
      malformed: "not.a.token!",
      "two parts": "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxIn0",
      empty: "",
    };
    for (const [why, token] of Object.entries(bad)) {
      const err = await errorOf(check(token));
      expect(err.code, why).toBe("APPLE_TOKEN_INVALID");
    }
  });

  it("is refused when the audience list is the other client's (a Services ID token on the iPhone route)", async () => {
    const err = await errorOf(check(fake.signIdToken({ sub: "001.a", aud: SERVICES_ID }), [BUNDLE_ID]));
    expect(err.code).toBe("APPLE_TOKEN_INVALID");
  });

  it("reads Apple's string booleans, and keeps an email only when Apple verified it", async () => {
    const yes = await check(fake.signIdToken({ sub: "001.b", email: "x@privaterelay.appleid.com", email_verified: "true", is_private_email: "true" }));
    expect(yes.email).toBe("x@privaterelay.appleid.com");
    expect(yes.isPrivateEmail).toBe(true);
    const no = await check(fake.signIdToken({ sub: "001.b", email: "x@example.com", email_verified: false }));
    expect(no.email).toBeNull();
    const missing = await check(fake.signIdToken({ sub: "001.b", email: "x@example.com" }));
    expect(missing.email).toBeNull();
  });
});

describe("Apple's public keys", () => {
  it("are fetched again once for an unknown key id, then not again within 60 s", async () => {
    const f = appleFake();
    let t = Date.parse("2026-12-03T00:00:00Z");
    const keys = createAppleKeys(f.net, () => t);
    const at = (ms: number) => ({ keys, audiences: [SERVICES_ID], now: ms });
    const claimsAt = (ms: number, more: Record<string, unknown> = {}) => ({ sub: "001.k", iat: sec(ms), exp: sec(ms) + 600, ...more });

    await verifyAppleIdToken(f.signIdToken(claimsAt(t)), at(t));
    expect(f.keyFetches()).toBe(1);
    // Apple rotates: a new key id makes one new request, and the token is good.
    f.addSigningKey("fake-kid-2");
    t += 61_000;
    await verifyAppleIdToken(f.signIdToken(claimsAt(t), { kid: "fake-kid-2" }), at(t));
    expect(f.keyFetches()).toBe(2);
    // A made-up key id with Apple reachable: one request, then "not valid" (not "Apple is down").
    t += 61_000;
    expect((await errorOf(verifyAppleIdToken(f.signIdToken(claimsAt(t), { kid: "made-up" }), at(t)))).code).toBe("APPLE_TOKEN_INVALID");
    expect(f.keyFetches()).toBe(3);
    // Again within the minute: no request at all.
    t += 30_000;
    expect((await errorOf(verifyAppleIdToken(f.signIdToken(claimsAt(t), { kid: "made-up-2" }), at(t)))).code).toBe("APPLE_TOKEN_INVALID");
    expect(f.keyFetches()).toBe(3);
    // Known keys still answer without a request.
    await verifyAppleIdToken(f.signIdToken(claimsAt(t)), at(t));
    expect(f.keyFetches()).toBe(3);
    // After the minute, a new request.
    t += 31_000;
    await errorOf(verifyAppleIdToken(f.signIdToken(claimsAt(t), { kid: "made-up-3" }), at(t)));
    expect(f.keyFetches()).toBe(4);
    f.cleanup();
  });

  it("down with nothing cached is APPLE_UNREACHABLE", async () => {
    const f = appleFake();
    f.state.down = true;
    const keys = createAppleKeys(f.net);
    expect((await errorOf(verifyAppleIdToken(f.signIdToken({ sub: "001.d" }), { keys, audiences: [SERVICES_ID] }))).code).toBe("APPLE_UNREACHABLE");
    // A body that is not a key set counts as unreachable too.
    f.state.down = false;
    f.state.keysAnswer = { status: 500, body: { keys: "no" } };
    const later = createAppleKeys(f.net);
    expect((await errorOf(verifyAppleIdToken(f.signIdToken({ sub: "001.d" }), { keys: later, audiences: [SERVICES_ID] }))).code).toBe("APPLE_UNREACHABLE");
    f.cleanup();
  });

  it("keep the cached keys when a later request fails", async () => {
    const f = appleFake();
    let t = Date.parse("2026-12-03T00:00:00Z");
    const keys = createAppleKeys(f.net, () => t);
    const token = (ms: number) => f.signIdToken({ sub: "001.c", iat: sec(ms), exp: sec(ms) + 600 });
    await verifyAppleIdToken(token(t), { keys, audiences: [SERVICES_ID], now: t });
    f.state.down = true;
    t += 25 * 60 * 60 * 1000; // past the day the keys are kept: a request is made, and fails
    const claims = await verifyAppleIdToken(token(t), { keys, audiences: [SERVICES_ID], now: t });
    expect(claims.sub).toBe("001.c");
    expect(f.keyFetches()).toBe(2);
    f.cleanup();
  });

  it("never import an EC key (only RSA signing keys)", async () => {
    const f = appleFake();
    const ec = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    f.extraJwks.push({ ...ec.publicKey.export({ format: "jwk" }), kid: "ec-kid", alg: "RS256", use: "sig" });
    // An RSA key of the same id would be accepted; the EC one is skipped, so the id is unknown.
    const keys = createAppleKeys(f.net);
    const err = await errorOf(keys.key("ec-kid"));
    expect(err.code).toBe("APPLE_TOKEN_INVALID");
    // And a key published for another algorithm or use is skipped as well.
    const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
    f.extraJwks.push({ ...rsa.publicKey.export({ format: "jwk" }), kid: "enc-kid", alg: "RSA-OAEP", use: "enc" });
    const fresh = createAppleKeys(f.net);
    expect((await errorOf(fresh.key("enc-kid"))).code).toBe("APPLE_TOKEN_INVALID");
    await expect(fresh.key("fake-kid-1")).resolves.toBeTruthy();
    f.cleanup();
  });
});

describe("a notification Apple signed", () => {
  const keys = createAppleKeys(fake.net);
  it("needs no top-level account ID, and must be recent", async () => {
    const now = Date.now();
    const events = JSON.stringify({ type: "consent-revoked", sub: "001.n", event_time: now });
    const good = fake.signJwt({ iss: ISSUER, aud: BUNDLE_ID, iat: sec(now), jti: "j1", events });
    await expect(verifyAppleJwt(good, { keys, audiences: [BUNDLE_ID], notification: true })).resolves.toMatchObject({ events });
    const old = fake.signJwt({ iss: ISSUER, aud: BUNDLE_ID, iat: sec(now - 8 * 24 * 60 * 60 * 1000), jti: "j2", events });
    expect((await errorOf(verifyAppleJwt(old, { keys, audiences: [BUNDLE_ID], notification: true }))).code).toBe("APPLE_TOKEN_INVALID");
  });
});

describe("Apple's relay addresses", () => {
  it("are exactly the two relay domains", () => {
    expect(isRelayAddress("abc123@privaterelay.appleid.com")).toBe(true);
    expect(isRelayAddress("ABC@PrivateRelay.AppleID.com")).toBe(true);
    expect(isRelayAddress("abc@private.icloud.com")).toBe(true);
    expect(isRelayAddress("x@privaterelay.appleid.com.evil.test")).toBe(false);
    expect(isRelayAddress("x@sub.privaterelay.appleid.com")).toBe(false);
    expect(isRelayAddress("x@icloud.com")).toBe(false);
    expect(isRelayAddress("privaterelay.appleid.com")).toBe(false);
  });
});

describe("the c_hash of an authorization code", () => {
  it("matches the left half of the code's SHA-256, and nothing else", () => {
    expect(codeHashMatches("abc", "ungWv48Bz-pBQUDeXa4iIw")).toBe(true);
    expect(codeHashMatches("abd", "ungWv48Bz-pBQUDeXa4iIw")).toBe(false);
    expect(codeHashMatches("abc", "ungWv48Bz-pBQUDeXa4iI")).toBe(false);
    expect(codeHashMatches("abc", "")).toBe(false);
  });
});

describe("the client secret", () => {
  it("is an ES256 JWT for 5 minutes, signed with the Sign in with Apple key", () => {
    const now = Date.parse("2026-12-03T10:00:00Z");
    const secret = appleClientSecret(cfg, SERVICES_ID, now);
    const [h, p, s] = secret.split(".") as [string, string, string];
    const header = JSON.parse(Buffer.from(h, "base64url").toString());
    const claims = JSON.parse(Buffer.from(p, "base64url").toString());
    expect(header).toEqual({ alg: "ES256", kid: KEY_ID });
    expect(claims).toEqual({ iss: TEAM_ID, iat: sec(now), exp: sec(now) + 300, aud: APPLE_ISSUER, sub: SERVICES_ID });
    expect(claims.exp - claims.iat).toBe(300);
    expect(verify("sha256", Buffer.from(`${h}.${p}`), { key: fake.ecPublicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url"))).toBe(true);
  });
});

describe("exchanging an authorization code", () => {
  it("sends exactly the form fields Apple asks for, and returns the refresh token and account ID", async () => {
    const code = fake.codeFor("001.exchange");
    const before = fake.calls.length;
    const got = await exchangeAppleCode(cfg, { clientId: SERVICES_ID, code, redirectUri: "https://termtrail.com/api/auth/apple/callback", net: fake.net });
    expect(got.sub).toBe("001.exchange");
    expect(got.refreshToken).toBe(fake.issued.refreshTokens.at(-1));
    const call = fake.calls.slice(before).find((c) => c.url === `${ISSUER}/auth/token`)!;
    expect(Object.keys(call.form!).sort()).toEqual(["client_id", "client_secret", "code", "grant_type", "redirect_uri"]);
    expect(call.form).toMatchObject({ client_id: SERVICES_ID, code, grant_type: "authorization_code", redirect_uri: "https://termtrail.com/api/auth/apple/callback" });
    // The iPhone app's code has no redirect address.
    const native = fake.codeFor("001.exchange");
    await exchangeAppleCode(cfg, { clientId: BUNDLE_ID, code: native, net: fake.net });
    expect(Object.keys(fake.calls.at(-1)!.form!).sort()).toEqual(["client_id", "client_secret", "code", "grant_type"]);
  });

  it("maps Apple's refusals and failures", async () => {
    const run = () => exchangeAppleCode(cfg, { clientId: SERVICES_ID, code: "c.used", net: fake.net });
    fake.state.tokenAnswers.push({ status: 400, body: { error: "invalid_grant" } });
    expect((await errorOf(run())).code).toBe("APPLE_CODE_REJECTED");
    fake.state.tokenAnswers.push({ status: 400, body: { error: "invalid_client" } });
    expect((await errorOf(run())).code).toBe("APPLE_CONFIG");
    fake.state.tokenAnswers.push({ status: 401, body: null });
    expect((await errorOf(run())).code).toBe("APPLE_CONFIG");
    fake.state.tokenAnswers.push({ status: 500, body: null });
    expect((await errorOf(run())).code).toBe("APPLE_UNREACHABLE");
    fake.state.down = true;
    try {
      expect((await errorOf(run())).code).toBe("APPLE_UNREACHABLE");
    } finally {
      fake.state.down = false;
    }
  });
});

describe("revoking a refresh token", () => {
  const run = () => revokeAppleToken(cfg, { clientId: BUNDLE_ID, token: "rt.revoke-me", net: fake.net });
  it("is done on 200 and on invalid_grant, refused for our client, and tried again otherwise", async () => {
    fake.state.revokeAnswers.push({ status: 200, body: null });
    expect(await run()).toBe("done");
    fake.state.revokeAnswers.push({ status: 400, body: { error: "invalid_grant" } });
    expect(await run()).toBe("done");
    fake.state.revokeAnswers.push({ status: 400, body: { error: "invalid_client" } });
    expect(await run()).toBe("client_refused");
    fake.state.revokeAnswers.push({ status: 400, body: { error: "invalid_request" } });
    expect(await run()).toBe("retry");
    fake.state.revokeAnswers.push({ status: 500, body: null });
    expect(await run()).toBe("retry");
    fake.state.down = true;
    try {
      expect(await run()).toBe("retry");
    } finally {
      fake.state.down = false;
    }
    const sent = fake.revokeCalls().at(-1)!.form!;
    expect(Object.keys(sent).sort()).toEqual(["client_id", "client_secret", "token", "token_type_hint"]);
    expect(sent).toMatchObject({ client_id: BUNDLE_ID, token: "rt.revoke-me", token_type_hint: "refresh_token" });
  });
});

describe("an AppleError's message", () => {
  it("never carries an input value or Apple's answer", async () => {
    const marker = "MARKER-7f3a9c";
    const messages: string[] = [];
    const collect = async (p: Promise<unknown>) => messages.push((await errorOf(p)).message);
    const keys = createAppleKeys(fake.net);
    // Tokens carrying the marker in every claim and header field that can be read.
    await collect(verifyAppleIdToken(fake.signIdToken({ sub: marker, aud: marker, iss: marker }), { keys, audiences: [SERVICES_ID] }));
    await collect(verifyAppleIdToken(fake.signIdToken({ sub: marker }, { kid: marker }), { keys, audiences: [SERVICES_ID] }));
    await collect(verifyAppleIdToken(`${marker}.${marker}.${marker}`, { keys, audiences: [SERVICES_ID] }));
    // Apple's answers with the marker in their body.
    for (const status of [400, 401, 403, 500]) {
      fake.state.tokenAnswers.push({ status, body: { error: marker, error_description: marker } });
      await collect(exchangeAppleCode(cfg, { clientId: SERVICES_ID, code: marker, net: fake.net }));
    }
    fake.state.tokenAnswers.push({ status: 400, body: { error: "invalid_client", error_description: marker } });
    await collect(exchangeAppleCode(cfg, { clientId: SERVICES_ID, code: marker, net: fake.net }));
    expect(messages.length).toBe(8);
    for (const m of messages) expect(m).not.toContain(marker);
  });
});
