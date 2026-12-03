/**
 * Sign in with Apple through the real routes (server/src/appleSignIn.ts, mounted by storePublic.ts
 * as index.ts mounts it), with Apple played by helpers/appleFake.ts: the browser and sign-in sheet
 * flow, the iPhone app's flow, which account a sign-in opens, the tokens kept for revocation,
 * Apple's notifications, the revocation queue, and what reaches the logs (nothing that names
 * anyone or could sign in for them).
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { format } from "node:util";
import { generateKeyPairSync, randomBytes, type KeyObject } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// What every console method prints, for the whole file (checked at the end).
const lines: string[] = [];
const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
  vi.spyOn(console, m).mockImplementation((...args: unknown[]) => { lines.push(format(...args)); }));

const uploads = mkdtempSync(join(tmpdir(), "apple-signin-uploads-"));
process.env.UPLOAD_DIR = uploads;
process.env.GOOGLE_CLIENT_ID = "";
process.env.ALLOWED_EMAILS = "";
process.env.SIGNUPS_CLOSED = "";
process.env.DEV_LOGIN_CODE = "";
process.env.BASE_PATH = "";
process.env.APP_URL = "http://localhost:3100";
process.env.IOS_APP_SCHEME = "com.patrick.termtrail";

const { appleFake, withReviewEnv, cHashOf, sha256url, BUNDLE_ID, SERVICES_ID, ISSUER } = await import("./helpers/appleFake.js");
const fake = appleFake();
const restoreAppleEnv = fake.withAppleEnv();

const express = (await import("express")).default;
const session = (await import("express-session")).default;
const passport = (await import("passport")).default;
const { openDb } = await import("../src/db.js");
const { findOrCreateUser, setupAuth, requireAuth } = await import("../src/auth.js");
const { SqliteSessionStore, SESSION_USER } = await import("../src/sessionStore.js");
const { createStorePublicRouter } = await import("../src/storePublic.js");
const { createAccountDeleteRouter, deleteAccount } = await import("../src/accountDelete.js");
const { resetAccount } = await import("../src/accountReset.js");
const { exportAccount } = await import("../src/accountExport.js");
const { appleConfig } = await import("../src/storeConfig.js");
const { hashReviewPassword } = await import("../src/reviewLogin.js");
const {
  appleStateCodec, pruneAppleRevocations, queueAppleRevocation, revokeSoon, runAppleRevocations, startAppleRevocations,
} = await import("../src/appleSignIn.js");

const db = openDb(":memory:");
const rules = { signupsClosed: false, invited: new Set<string>() };
const SECRET = "apple-test-session-secret-4d1c";
let server: Server, base = "";

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(session({ store: new SqliteSessionStore(db), secret: "test", resave: false, saveUninitialized: false }));
  app.use(passport.initialize());
  app.use(passport.session());
  app.use("/api", setupAuth(db, rules));
  app.use("/api", createStorePublicRouter(db, { apple: { net: fake.net, rules, secret: SECRET }, worker: false }));
  app.use("/api", requireAuth);
  app.use("/api", createAccountDeleteRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await revokeSoon(db, fake.net);
  server?.close();
  restoreAppleEnv();
  fake.cleanup();
  rmSync(uploads, { recursive: true, force: true });
  for (const s of spies) s.mockRestore();
});

// Everything that names someone or could sign in for them; none of it may reach a log line.
const secrets = new Set<string>();
const track = (...values: (string | null | undefined)[]) => { for (const v of values) if (v) secrets.add(v); };

const get = (path: string, headers: Record<string, string> = {}) => fetch(base + path, { redirect: "manual", headers });
const postJson = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(base + path, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
const postForm = (path: string, fields: Record<string, string>) =>
  fetch(base + path, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(fields).toString() });
const cookieOf = (r: Response) => (r.headers.get("set-cookie") ?? "").split(";")[0]!;
const me = async (cookie: string) => (await get("/api/auth/me", { cookie })).json() as Promise<{ id: string; email: string } | null>;
const count = (sql: string, ...args: unknown[]) => db.prepare(`SELECT COUNT(*) FROM ${sql}`).pluck().get(...args) as number;
const users = () => count("users");
const userRow = (id: string) => db.prepare("SELECT id, email, google_id, apple_sub, apple_refresh_token, apple_client, apple_token_at FROM users WHERE id = ?").get(id) as
  { id: string; email: string; google_id: string | null; apple_sub: string | null; apple_refresh_token: string | null; apple_client: string | null; apple_token_at: string | null } | undefined;
const sessionsOf = (id: string) => count(`sessions WHERE ${SESSION_USER} = ?`, id);

const newSub = () => {
  const sub = `001${randomBytes(5).toString("hex")}.${randomBytes(12).toString("hex")}.0907`;
  track(sub);
  return sub;
};
const newEmail = (domain = "example.com") => {
  const email = `apple-${randomBytes(5).toString("hex")}@${domain}`;
  track(email);
  return email;
};
const pair = () => {
  const verifier = randomBytes(32).toString("base64url");
  track(verifier);
  return { verifier, challenge: sha256url(verifier) };
};

/** Start a browser (or sign-in sheet) sign-in: the address Apple is sent to, its state and nonce. */
async function start(kind: "web" | "app" = "web") {
  const p = pair();
  const r = await get(`/api/auth/apple?${kind}=${p.challenge}`);
  expect(r.status).toBe(302);
  const location = r.headers.get("location")!;
  const url = new URL(location);
  const state = url.searchParams.get("state")!, nonce = url.searchParams.get("nonce")!;
  track(state, nonce);
  return { ...p, state, nonce, location, setCookie: r.headers.get("set-cookie") };
}

/** What Apple's page POSTs back after she signs in. */
function appleAnswer(o: { state: string; nonce: string; sub: string; email?: string | null; aud?: string }) {
  const code = fake.codeFor(o.sub);
  const id_token = fake.signIdToken({
    sub: o.sub, aud: o.aud ?? SERVICES_ID, nonce: o.nonce, c_hash: cHashOf(code),
    email: o.email ?? undefined, email_verified: o.email ? "true" : undefined,
  });
  track(code, id_token);
  return { state: o.state, code, id_token };
}

/** A whole browser sign-in: start, Apple, the callback, then the page redeems its code. */
async function webSignIn(sub: string, email: string | null) {
  const s = await start("web");
  const r = await postForm("/api/auth/apple/callback", appleAnswer({ ...s, sub, email }));
  const location = r.headers.get("location") ?? "";
  const m = /^\/#apple=(.+)$/.exec(location);
  if (!m) return { status: r.status, location, cookie: "" };
  track(m[1]);
  const red = await postJson("/api/auth/apple/redeem", { code: m[1], verifier: s.verifier });
  return { status: red.status, location, cookie: cookieOf(red) };
}

/** The iPhone app's sign-in: Apple's own sheet gave it a token and a code for the nonce's hash. */
async function nativeSignIn(sub: string, email: string | null, o: { raw?: string; aud?: string; code?: string } = {}) {
  const raw = o.raw ?? randomBytes(32).toString("base64url");
  const hashed = sha256url(raw);
  const code = o.code ?? fake.codeFor(sub);
  const identityToken = fake.signIdToken({
    sub, aud: o.aud ?? BUNDLE_ID, nonce: hashed, c_hash: cHashOf(code),
    email: email ?? undefined, email_verified: email ? "true" : undefined,
  });
  track(raw, hashed, code, identityToken);
  const r = await postJson("/api/auth/apple/native", { identityToken, authorizationCode: code, nonce: raw });
  const body = await r.json() as { ok?: boolean; code?: string };
  return { status: r.status, body, cookie: cookieOf(r), raw };
}

/** Let the revocation rounds started by a request finish (they run after the answer). */
const settle = async () => { await revokeSoon(db, fake.net); await revokeSoon(db, fake.net); };

/** Run `fn` with Apple refusing every revocation (500), so a queued token stays; return what was queued. */
async function queuedDuring(fn: () => Promise<void>): Promise<{ client: string; token: string }[]> {
  await settle();
  db.prepare("DELETE FROM apple_revocations").run();
  fake.state.revokeDefault = { status: 500, body: null };
  try {
    await fn();
    await settle();
    return db.prepare("SELECT client, token FROM apple_revocations ORDER BY id").all() as { client: string; token: string }[];
  } finally {
    fake.state.revokeDefault = { status: 200, body: null };
  }
}

describe("starting a browser sign-in", () => {
  it("redirects to Apple with every parameter, and stores nothing", async () => {
    const sessionsBefore = count("sessions");
    const p = pair();
    const a = await get(`/api/auth/apple?web=${p.challenge}`);
    const b = await get(`/api/auth/apple?web=${p.challenge}`);
    expect(a.status).toBe(302);
    const location = a.headers.get("location")!;
    const callback = encodeURIComponent("http://localhost:3100/api/auth/apple/callback");
    expect(location).toMatch(new RegExp(
      `^https://appleid\\.apple\\.com/auth/authorize\\?response_type=code%20id_token&response_mode=form_post&client_id=${SERVICES_ID.replace(/\./g, "\\.")}`
      + `&redirect_uri=${callback.replace(/[.%]/g, (c) => `\\${c}`)}&scope=email&state=[A-Za-z0-9_.-]+&nonce=[A-Za-z0-9_-]{43}$`,
    ));
    const stateA = new URL(location).searchParams.get("state"), stateB = new URL(b.headers.get("location")!).searchParams.get("state");
    track(stateA, stateB, new URL(location).searchParams.get("nonce"));
    expect(stateA).not.toBe(stateB);
    expect(a.headers.get("set-cookie")).toBeNull();
    expect(count("sessions")).toBe(sessionsBefore);
  });

  it("refuses a bad or missing challenge", async () => {
    const { challenge } = pair();
    for (const query of ["", "?web=short", `?web=${challenge}x`, `?web=${challenge}&app=${challenge}`, "?web="]) {
      const r = await get(`/api/auth/apple${query}`);
      expect(r.status, query).toBe(400);
      expect(((await r.json()) as { code: string }).code).toBe("BAD_REQUEST");
    }
  });

  it("is 503 while Apple's browser sign-in is off", async () => {
    for (const vars of [{ APPLE_SERVICES_ID: undefined }, { APPLE_TEAM_ID: undefined }, { APPLE_PRIVATE_KEY_FILE: undefined }]) {
      const restore = fake.withAppleEnv(vars);
      try {
        const r = await get(`/api/auth/apple?web=${pair().challenge}`);
        expect(r.status).toBe(503);
        expect(((await r.json()) as { code: string }).code).toBe("APPLE_OFF");
      } finally {
        restore();
      }
    }
  });

  it("APPLE_SIGNIN_OFF turns both buttons off, and revocations still run", async () => {
    const restore = fake.withAppleEnv({ APPLE_SIGNIN_OFF: "true" });
    try {
      expect((await get(`/api/auth/apple?web=${pair().challenge}`)).status).toBe(503);
      expect((await nativeSignIn(newSub(), newEmail())).status).toBe(503);
      const config = await (await get("/api/auth/config")).json() as { apple: unknown };
      expect(config.apple).toEqual({ native: false, web: false });
      await settle();
      db.prepare("DELETE FROM apple_revocations").run();
      queueAppleRevocation(db, BUNDLE_ID, "rt.while-apple-sign-in-is-off");
      const done = await runAppleRevocations(db, appleConfig()!, fake.net);
      expect(done.done).toBe(1);
      expect(count("apple_revocations")).toBe(0);
    } finally {
      restore();
    }
    const config = await (await get("/api/auth/config")).json() as { apple: unknown };
    expect(config.apple).toEqual({ native: true, web: true });
  });
});

describe("the state Apple carries back", () => {
  async function refused(state: string, nonce: string) {
    const before = users(), exchanges = fake.calls.filter((c) => c.url.endsWith("/auth/token")).length;
    track(state, nonce);
    const r = await postForm("/api/auth/apple/callback", appleAnswer({ state, nonce, sub: newSub(), email: newEmail() }));
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe("/?signin=apple_failed");
    expect(users()).toBe(before);
    expect(fake.calls.filter((c) => c.url.endsWith("/auth/token")).length).toBe(exchanges);
  }

  it("is refused when its payload is changed", async () => {
    const s = await start();
    const [payload, mac] = s.state.split(".") as [string, string];
    const p = JSON.parse(Buffer.from(payload, "base64url").toString());
    const changed = Buffer.from(JSON.stringify({ ...p, e: p.e + 60 * 60 * 1000 })).toString("base64url");
    await refused(`${changed}.${mac}`, s.nonce);
  });

  it("is refused when its signature is changed", async () => {
    const s = await start();
    const last = s.state.at(-1) === "A" ? "B" : "A";
    await refused(`${s.state.slice(0, -1)}${last}`, s.nonce);
  });

  it("is refused once expired", async () => {
    const { challenge } = pair();
    const old = appleStateCodec(SECRET).start("web", challenge, Date.now() - 11 * 60 * 1000);
    await refused(old.state, old.nonce);
  });

  it("is refused when signed with another secret", async () => {
    const { challenge } = pair();
    const other = appleStateCodec("another-secret-entirely").start("web", challenge);
    await refused(other.state, other.nonce);
  });
});

describe("the browser flow", () => {
  it("signs in: callback → /#apple=… → redeem with the verifier → /api/auth/me", async () => {
    const email = newEmail();
    const r = await webSignIn(newSub(), email);
    expect(r.location).toMatch(/^\/#apple=/);
    expect(r.status).toBe(200);
    expect((await me(r.cookie))?.email).toBe(email);
  });

  it("refuses a wrong nonce, and makes nothing", async () => {
    const before = users();
    const s = await start();
    const r = await postForm("/api/auth/apple/callback", appleAnswer({ ...s, nonce: "a-nonce-that-is-not-the-state-s", sub: newSub(), email: newEmail() }));
    expect(r.headers.get("location")).toBe("/?signin=apple_failed");
    expect(users()).toBe(before);
  });

  it("refuses an iPhone app token on the callback, and a browser token on the native route", async () => {
    const before = users();
    const s = await start();
    const r = await postForm("/api/auth/apple/callback", appleAnswer({ ...s, sub: newSub(), email: newEmail(), aud: BUNDLE_ID }));
    expect(r.headers.get("location")).toBe("/?signin=apple_failed");
    const n = await nativeSignIn(newSub(), newEmail(), { aud: SERVICES_ID });
    expect(n.status).toBe(401);
    expect(n.body.code).toBe("APPLE_TOKEN_INVALID");
    expect(users()).toBe(before);
  });

  it("refuses the same callback a second time (Apple's code works once)", async () => {
    const s = await start();
    const answer = appleAnswer({ ...s, sub: newSub(), email: newEmail() });
    const first = await postForm("/api/auth/apple/callback", answer);
    expect(first.headers.get("location")).toMatch(/^\/#apple=/);
    track(first.headers.get("location"));
    const before = users();
    const again = await postForm("/api/auth/apple/callback", answer);
    expect(again.headers.get("location")).toBe("/?signin=apple_failed");
    expect(users()).toBe(before);
  });

  it("refuses a redeem with the wrong verifier", async () => {
    const s = await start();
    const r = await postForm("/api/auth/apple/callback", appleAnswer({ ...s, sub: newSub(), email: newEmail() }));
    const code = /^\/#apple=(.+)$/.exec(r.headers.get("location")!)![1]!;
    track(code);
    const red = await postJson("/api/auth/apple/redeem", { code, verifier: pair().verifier });
    expect(red.status).toBe(403);
    expect(((await red.json()) as { code: string }).code).toBe("BAD_HANDOFF");
    expect(red.headers.get("set-cookie")).toBeNull();
  });

  it("sends a cancelled sign-in back to the front page", async () => {
    const s = await start();
    const r = await postForm("/api/auth/apple/callback", { state: s.state, error: "user_cancelled_authorize" });
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe("/");
  });
});

describe("JSON only", () => {
  it("answers 415 to a text or form body on redeem, native and review, and sets no cookie", async () => {
    const password = `review-${randomBytes(12).toString("hex")}`;
    track(password);
    const restore = withReviewEnv("review-json@example.com", hashReviewPassword(password));
    try {
      for (const path of ["/api/auth/apple/redeem", "/api/auth/apple/native", "/api/auth/review"]) {
        const text = await fetch(base + path, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ code: "x", verifier: "y", email: "a@b.c", password }) });
        expect(text.status, path).toBe(415);
        expect(text.headers.get("set-cookie")).toBeNull();
        const form = await postForm(path, { code: "x", verifier: "y", email: "a@b.c", password });
        expect(form.status, path).toBe(415);
        expect(form.headers.get("set-cookie")).toBeNull();
        expect(((await form.json()) as { code: string }).code).toBe("JSON_ONLY");
      }
    } finally {
      restore();
    }
  });
});

describe("a sign-in sheet (the Android app, or an iPhone build without the plugin)", () => {
  it("returns to the app with a one-time code, which the app's web view redeems", async () => {
    const s = await start("app");
    const r = await postForm("/api/auth/apple/callback", appleAnswer({ ...s, sub: newSub(), email: newEmail() }));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("text/html; charset=utf-8");
    const html = await r.text();
    expect(html).toContain("com.patrick.termtrail://signin?code=");
    expect(html).not.toMatch(/<script/i);
    const code = /signin\?code=([^"&]+)/.exec(html)![1]!;
    track(code);
    const red = await postJson("/api/auth/apple/redeem", { code: decodeURIComponent(code), verifier: s.verifier });
    expect(red.status).toBe(200);
  });

  it("says cancelled when she closes Apple's page", async () => {
    const s = await start("app");
    const r = await postForm("/api/auth/apple/callback", { state: s.state, error: "user_cancelled_authorize" });
    expect(r.status).toBe(200);
    expect(await r.text()).toContain("com.patrick.termtrail://signin?error=cancelled");
  });
});

describe("the iPhone app's flow", () => {
  it("signs in and makes a session", async () => {
    const email = newEmail();
    const n = await nativeSignIn(newSub(), email);
    expect(n.status).toBe(200);
    expect((await me(n.cookie))?.email).toBe(email);
  });

  it("refuses the same nonce a second time", async () => {
    const sub = newSub(), email = newEmail();
    const first = await nativeSignIn(sub, email);
    expect(first.status).toBe(200);
    const again = await nativeSignIn(sub, email, { raw: first.raw });
    expect(again.status).toBe(401);
    expect(again.body.code).toBe("APPLE_TOKEN_INVALID");
  });

  it("refuses a code that belongs to another Apple ID, makes nothing and revokes its token", async () => {
    const before = users();
    let status = 0, code = "";
    const queued = await queuedDuring(async () => {
      const n = await nativeSignIn(newSub(), newEmail(), { code: fake.codeFor(newSub()) });
      status = n.status;
      code = n.body.code ?? "";
    });
    expect(status).toBe(401);
    expect(code).toBe("APPLE_TOKEN_INVALID");
    expect(users()).toBe(before);
    expect(queued).toEqual([{ client: BUNDLE_ID, token: fake.issued.refreshTokens.at(-1) }]);
  });

  it("answers 503 APPLE_OFF when Apple refuses our client, and logs the configuration step", async () => {
    fake.state.tokenAnswers.push({ status: 400, body: { error: "invalid_client" } });
    const n = await nativeSignIn(newSub(), newEmail());
    expect(n.status).toBe(503);
    expect(n.body.code).toBe("APPLE_OFF");
    expect(lines.some((l) => l.includes("apple: Apple refused our client (check APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY_FILE)"))).toBe(true);
  });

  it("answers 502 when Apple cannot be reached, or fails", async () => {
    fake.state.tokenAnswers.push({ status: 500, body: { error: "server_error" } });
    expect((await nativeSignIn(newSub(), newEmail())).status).toBe(502);
    fake.state.down = true;
    try {
      const n = await nativeSignIn(newSub(), newEmail());
      expect(n.status).toBe(502);
      expect(n.body.code).toBe("APPLE_UNREACHABLE");
    } finally {
      fake.state.down = false;
    }
  });
});

describe("which account a sign-in opens", () => {
  const email = newEmail("gmail.com");
  const sub = newSub();
  let googleId = "";

  it("links a Google account with the same email (same account, Google kept)", async () => {
    googleId = findOrCreateUser(db, { email, googleId: "google-7731-linked" });
    const n = await nativeSignIn(sub, email);
    expect(n.status).toBe(200);
    expect((await me(n.cookie))?.id).toBe(googleId);
    expect(userRow(googleId)).toMatchObject({ apple_sub: sub, google_id: "google-7731-linked" });
  });

  it("finds it again by the Apple ID, with a token that has no email", async () => {
    const n = await nativeSignIn(sub, null);
    expect(n.status).toBe(200);
    expect((await me(n.cookie))?.id).toBe(googleId);
  });

  it("refuses an unknown Apple ID without an email: no account, one revocation", async () => {
    const before = users();
    let status = 0, code = "";
    const queued = await queuedDuring(async () => {
      const n = await nativeSignIn(newSub(), null);
      status = n.status;
      code = n.body.code ?? "";
    });
    expect([status, code]).toEqual([403, "APPLE_NO_EMAIL"]);
    expect(users()).toBe(before);
    expect(queued.length).toBe(1);
  });

  it("makes a separate account for a Hide My Email address", async () => {
    const before = users();
    const relay = newEmail("privaterelay.appleid.com");
    const n = await nativeSignIn(newSub(), relay);
    expect(n.status).toBe(200);
    const who = await me(n.cookie);
    expect(who?.email).toBe(relay);
    expect(who?.id).not.toBe(googleId);
    expect(users()).toBe(before + 1);
  });

  it("refuses an address not on the invite list: no account, one revocation", async () => {
    rules.invited.add("invited-only@example.com");
    try {
      const before = users();
      let status = 0, code = "";
      const queued = await queuedDuring(async () => {
        const n = await nativeSignIn(newSub(), newEmail("privaterelay.appleid.com"));
        status = n.status;
        code = n.body.code ?? "";
      });
      expect([status, code]).toEqual([403, "NOT_INVITED"]);
      expect(users()).toBe(before);
      expect(queued.length).toBe(1);
    } finally {
      rules.invited.clear();
    }
  });

  it("with sign-ups closed, refuses a new address and lets a linked one in", async () => {
    rules.signupsClosed = true;
    try {
      const before = users();
      const fresh = await nativeSignIn(newSub(), newEmail());
      expect([fresh.status, fresh.body.code]).toEqual([403, "SIGNUPS_CLOSED"]);
      expect(users()).toBe(before);
      const linked = await nativeSignIn(sub, null);
      expect(linked.status).toBe(200);
      expect((await me(linked.cookie))?.id).toBe(googleId);
    } finally {
      rules.signupsClosed = false;
    }
  });

  it("signs a SECOND Apple ID with the same email into the account, without relinking it", async () => {
    let status = 0, cookie = "";
    const queued = await queuedDuring(async () => {
      const n = await nativeSignIn(newSub(), email);
      status = n.status;
      cookie = n.cookie;
    });
    expect(status).toBe(200);
    expect((await me(cookie))?.id).toBe(googleId);
    expect(userRow(googleId)?.apple_sub).toBe(sub);
    expect(queued.length).toBe(1);
  });
});

describe("the tokens kept for revocation", () => {
  it("are stored with their client, and never shown in /api/auth/me or the copy of her data", async () => {
    const n = await nativeSignIn(newSub(), newEmail());
    const nativeToken = fake.issued.refreshTokens.at(-1)!;
    const who = (await me(n.cookie))!;
    expect(userRow(who.id)).toMatchObject({ apple_refresh_token: nativeToken, apple_client: BUNDLE_ID });

    const w = await webSignIn(newSub(), newEmail());
    const webToken = fake.issued.refreshTokens.at(-1)!;
    const webUser = (await me(w.cookie))!;
    expect(userRow(webUser.id)).toMatchObject({ apple_refresh_token: webToken, apple_client: SERVICES_ID });

    for (const [cookie, token] of [[n.cookie, nativeToken], [w.cookie, webToken]] as const) {
      const text = await (await get("/api/auth/me", { cookie })).text();
      expect(text).not.toContain(token);
      expect(text).not.toMatch(/apple_refresh_token|apple_client/);
    }
    for (const [id, token] of [[who.id, nativeToken], [webUser.id, webToken]] as const) {
      const copy = JSON.stringify(exportAccount(db, id));
      expect(copy).not.toContain(token);
      expect(copy).not.toMatch(/apple_refresh_token|apple_client/);
    }
  });
});

describe("Apple's server-to-server notifications", () => {
  const notify = (events: Record<string, unknown> | string, o: { aud?: string; kid?: string; key?: KeyObject } = {}) => {
    const payload = fake.signJwt({
      iss: ISSUER, aud: o.aud ?? BUNDLE_ID, iat: Math.floor(Date.now() / 1000), jti: randomBytes(8).toString("hex"),
      events: typeof events === "string" ? events : JSON.stringify(events),
    }, { kid: o.kid, key: o.key });
    track(payload);
    return postJson("/api/auth/apple/notifications", { payload });
  };
  const relaySub = newSub();
  let relayId = "";

  it("consent-revoked: signs her out and forgets the token, and keeps her Apple ID", async () => {
    const n = await nativeSignIn(relaySub, newEmail("privaterelay.appleid.com"));
    relayId = (await me(n.cookie))!.id;
    expect(sessionsOf(relayId)).toBe(1);
    const r = await notify({ type: "consent-revoked", sub: relaySub, event_time: Date.now() });
    expect(r.status).toBe(200);
    expect(sessionsOf(relayId)).toBe(0);
    expect(userRow(relayId)).toMatchObject({ apple_sub: relaySub, apple_refresh_token: null, apple_client: null });
    expect(await me(n.cookie)).toBeNull();
  });

  /** The result word the route logged for the last notification ("signed-out", "ignored", …). */
  const lastResult = () => /, ([a-z-]+)$/.exec(lines.filter((l) => l.includes("apple notification")).at(-1) ?? "")?.[1];
  const tokenAt = (id: string) => Date.parse(userRow(id)!.apple_token_at!);

  it("account-delete: deletes an account only Apple could reach, and queues nothing for its live token", async () => {
    const sub = newSub();
    const n = await nativeSignIn(sub, newEmail("privaterelay.appleid.com"));
    const id = (await me(n.cookie))!.id;
    const token = fake.issued.refreshTokens.at(-1)!;
    expect(userRow(id)).toMatchObject({ apple_refresh_token: token, apple_client: BUNDLE_ID });
    // Apple refuses every revocation meanwhile, so a token the deletion queued would still be there.
    const queued = await queuedDuring(async () => {
      const r = await notify(JSON.stringify({ type: "account-delete", sub, event_time: Date.now() }), { aud: SERVICES_ID });
      expect(r.status).toBe(200);
    });
    expect(lastResult()).toBe("deleted");
    expect(userRow(id)).toBeUndefined();
    expect(queued.map((q) => q.token)).not.toContain(token);
    expect(count("apple_revocations WHERE token = ?", token)).toBe(0);
  });

  it("account-delete: the same account Apple already ended has nothing left to queue", async () => {
    await settle();
    const queued = count("apple_revocations");
    const r = await notify(JSON.stringify({ type: "account-delete", sub: relaySub, event_time: Date.now() }), { aud: SERVICES_ID });
    expect(r.status).toBe(200);
    expect(userRow(relayId)).toBeUndefined();
    expect(count("apple_revocations")).toBe(queued);
  });

  it("account-delete: a deletion that fails is done by Apple's retry", async () => {
    const sub = newSub();
    const n = await nativeSignIn(sub, newEmail("privaterelay.appleid.com"));
    const id = (await me(n.cookie))!.id;
    db.exec("CREATE TRIGGER test_users_no_delete BEFORE DELETE ON users BEGIN SELECT RAISE(ABORT, 'test'); END");
    try {
      const failed = await notify({ type: "account-delete", sub, event_time: Date.now() });
      expect(failed.status).toBe(500);
    } finally {
      db.exec("DROP TRIGGER test_users_no_delete");
    }
    // Still there, still findable by its Apple ID, and holding nothing to revoke.
    expect(userRow(id)).toMatchObject({ apple_sub: sub, apple_refresh_token: null, apple_client: null, apple_token_at: null });
    expect(sessionsOf(id)).toBe(0);
    const retry = await notify({ type: "account-delete", sub, event_time: Date.now() });
    expect(retry.status).toBe(200);
    expect(lastResult()).toBe("deleted");
    expect(userRow(id)).toBeUndefined();
  });

  it("consent-revoked older than her current token (delete, then sign in again): nothing changes", async () => {
    const sub = newSub(), email = newEmail("privaterelay.appleid.com");
    const first = await nativeSignIn(sub, email);
    expect((await postJson("/api/account/delete", { confirm: true }, { cookie: first.cookie })).status).toBe(200);
    await settle();
    const again = await nativeSignIn(sub, email);
    const id = (await me(again.cookie))!.id;
    const kept = userRow(id)!;
    expect(kept).toMatchObject({ apple_sub: sub, apple_refresh_token: fake.issued.refreshTokens.at(-1), apple_client: BUNDLE_ID });
    // Our revocation of the deleted account's token, in milliseconds and in seconds (a string, too).
    for (const event_time of [tokenAt(id) - 1, Math.floor(tokenAt(id) / 1000) - 1, String(Math.floor(tokenAt(id) / 1000) - 1)]) {
      expect((await notify({ type: "consent-revoked", sub, event_time })).status).toBe(200);
      expect(lastResult()).toBe("ignored");
      expect(userRow(id)).toEqual(kept);
      expect(sessionsOf(id)).toBe(1);
    }
    expect((await me(again.cookie))?.id).toBe(id);
  });

  it("consent-revoked at or after her token signs her out, with event_time in milliseconds, seconds or missing", async () => {
    for (const when of ["ms", "seconds", "string", "missing"] as const) {
      const sub = newSub();
      const n = await nativeSignIn(sub, newEmail("privaterelay.appleid.com"));
      const id = (await me(n.cookie))!.id;
      const t = tokenAt(id);
      const event_time = when === "ms" ? t : when === "seconds" ? Math.ceil(t / 1000) + 1 : when === "string" ? String(t + 1000) : undefined;
      expect((await notify({ type: "consent-revoked", sub, event_time })).status).toBe(200);
      expect(lastResult()).toBe("signed-out");
      expect(userRow(id)).toMatchObject({ apple_sub: sub, apple_refresh_token: null, apple_client: null, apple_token_at: null });
      expect(sessionsOf(id)).toBe(0);
    }
  });

  describe("consent-revoked queues the token it clears (owner 2026-12-03 (Q20))", () => {
    const waiting = () => db.prepare("SELECT client, token, tries FROM apple_revocations ORDER BY id").all() as { client: string; token: string; tries: number }[];
    const empty = async () => { await settle(); db.prepare("DELETE FROM apple_revocations").run(); };

    it("queues exactly one row with her token and its client, then clears the fields and signs her out", async () => {
      for (const way of ["native", "web"] as const) {
        await empty();
        const sub = newSub();
        const s = way === "native" ? await nativeSignIn(sub, newEmail("privaterelay.appleid.com")) : await webSignIn(sub, newEmail("privaterelay.appleid.com"));
        const token = fake.issued.refreshTokens.at(-1)!;
        const client = way === "native" ? BUNDLE_ID : SERVICES_ID;
        const id = (await me(s.cookie))!.id;
        expect(userRow(id)).toMatchObject({ apple_refresh_token: token, apple_client: client });
        expect(sessionsOf(id)).toBe(1);
        expect((await notify({ type: "consent-revoked", sub, event_time: Date.now() })).status).toBe(200);
        expect(lastResult()).toBe("signed-out");
        expect(waiting(), way).toEqual([{ client, token, tries: 0 }]);
        expect(userRow(id)).toMatchObject({ apple_sub: sub, apple_refresh_token: null, apple_client: null, apple_token_at: null });
        expect(sessionsOf(id)).toBe(0);
        expect(await me(s.cookie)).toBeNull();
      }
    });

    it("a stale one queues nothing and changes nothing", async () => {
      await empty();
      const sub = newSub();
      const n = await nativeSignIn(sub, newEmail("privaterelay.appleid.com"));
      const id = (await me(n.cookie))!.id;
      const kept = userRow(id)!;
      expect((await notify({ type: "consent-revoked", sub, event_time: tokenAt(id) - 1 })).status).toBe(200);
      expect(lastResult()).toBe("ignored");
      expect(waiting()).toEqual([]);
      expect(userRow(id)).toEqual(kept);
      expect(sessionsOf(id)).toBe(1);
    });

    it("an account holding no token queues nothing, and the same notice twice queues one row", async () => {
      await empty();
      const sub = newSub();
      const id = findOrCreateUser(db, { email: newEmail() });
      db.prepare("UPDATE users SET apple_sub = ? WHERE id = ?").run(sub, id);
      expect((await notify({ type: "consent-revoked", sub, event_time: Date.now() })).status).toBe(200);
      expect(lastResult()).toBe("signed-out");
      expect(waiting()).toEqual([]);

      const again = newSub();
      await nativeSignIn(again, newEmail("privaterelay.appleid.com"));
      const token = fake.issued.refreshTokens.at(-1)!;
      const event = { type: "consent-revoked", sub: again, event_time: Date.now() };
      expect((await notify(event)).status).toBe(200);
      expect((await notify(event)).status).toBe(200);
      expect(waiting()).toEqual([{ client: BUNDLE_ID, token, tries: 0 }]);
    });

    it("never clears a token it could not queue: the notice fails (500), and Apple's retry queues and clears it", async () => {
      await empty();
      const sub = newSub();
      const n = await nativeSignIn(sub, newEmail("privaterelay.appleid.com"));
      const id = (await me(n.cookie))!.id;
      const token = fake.issued.refreshTokens.at(-1)!;
      const kept = userRow(id)!;
      db.exec("CREATE TEMP TRIGGER test_no_queue BEFORE INSERT ON apple_revocations BEGIN SELECT RAISE(ABORT, 'test'); END");
      try {
        expect((await notify({ type: "consent-revoked", sub, event_time: Date.now() })).status).toBe(500);
      } finally {
        db.exec("DROP TRIGGER temp.test_no_queue");
      }
      expect(userRow(id)).toEqual(kept);
      expect(sessionsOf(id)).toBe(1);
      expect(waiting()).toEqual([]);
      expect((await notify({ type: "consent-revoked", sub, event_time: Date.now() })).status).toBe(200);
      expect(waiting()).toEqual([{ client: BUNDLE_ID, token, tries: 0 }]);
      expect(userRow(id)?.apple_refresh_token).toBeNull();
      expect(sessionsOf(id)).toBe(0);
    });

    it("queue, clear and sign-out are one transaction: if clearing fails after the queueing, the queued row goes too", async () => {
      await empty();
      const sub = newSub();
      const n = await nativeSignIn(sub, newEmail("privaterelay.appleid.com"));
      const id = (await me(n.cookie))!.id;
      const kept = userRow(id)!;
      db.exec("CREATE TEMP TRIGGER test_no_clear BEFORE UPDATE OF apple_refresh_token ON users BEGIN SELECT RAISE(ABORT, 'test'); END");
      try {
        expect((await notify({ type: "consent-revoked", sub, event_time: Date.now() })).status).toBe(500);
      } finally {
        db.exec("DROP TRIGGER temp.test_no_clear");
      }
      expect(waiting()).toEqual([]);
      expect(userRow(id)).toEqual(kept);
      expect(sessionsOf(id)).toBe(1);
    });

    it("the worker deletes the row at once when Apple says the token is already dead (no retry); the 7-day prune covers it", async () => {
      const cfg = appleConfig()!;
      for (const answer of [{ status: 400, body: { error: "invalid_grant" } }, { status: 200, body: null }]) {
        await empty();
        const sub = newSub();
        await nativeSignIn(sub, newEmail("privaterelay.appleid.com"));
        const token = fake.issued.refreshTokens.at(-1)!;
        expect((await notify({ type: "consent-revoked", sub, event_time: Date.now() })).status).toBe(200);
        expect(waiting()).toEqual([{ client: BUNDLE_ID, token, tries: 0 }]);
        const before = fake.revokeCalls().length;
        fake.state.revokeAnswers.push(answer);
        expect(await runAppleRevocations(db, cfg, fake.net), String(answer.status)).toMatchObject({ done: 1, waiting: 0, dropped: 0 });
        const calls = fake.revokeCalls().slice(before);
        expect(calls.length).toBe(1);
        expect(calls[0]!.form).toMatchObject({ client_id: BUNDLE_ID, token });
        expect(waiting()).toEqual([]);
      }
      // A row Apple keeps failing is dropped 7 days after it was queued, like any other.
      await empty();
      const sub = newSub();
      await nativeSignIn(sub, newEmail("privaterelay.appleid.com"));
      expect((await notify({ type: "consent-revoked", sub, event_time: Date.now() })).status).toBe(200);
      const queuedAt = Date.parse(db.prepare("SELECT queued_at FROM apple_revocations").pluck().get() as string);
      const week = 7 * 24 * 60 * 60 * 1000;
      expect(pruneAppleRevocations(db, queuedAt + week)).toBe(0);
      expect(pruneAppleRevocations(db, queuedAt + week + 1)).toBe(1);
      expect(waiting()).toEqual([]);
    });
  });

  it("account-delete on an account with Google: only unlinks it", async () => {
    const email = newEmail("gmail.com"), sub = newSub();
    const id = findOrCreateUser(db, { email, googleId: "google-unlink-4410" });
    expect((await nativeSignIn(sub, email)).status).toBe(200);
    const r = await notify({ type: "account-delete", sub, event_time: Date.now() });
    expect(r.status).toBe(200);
    expect(userRow(id)).toMatchObject({ google_id: "google-unlink-4410", apple_sub: null, apple_refresh_token: null, apple_client: null });
    expect(sessionsOf(id)).toBe(0);
  });

  it("email-disabled changes nothing; an unknown Apple ID is 200", async () => {
    const sub = newSub();
    const n = await nativeSignIn(sub, newEmail("privaterelay.appleid.com"));
    const id = (await me(n.cookie))!.id;
    const before = userRow(id), sessions = sessionsOf(id);
    expect((await notify({ type: "email-disabled", sub, event_time: Date.now() })).status).toBe(200);
    expect(userRow(id)).toEqual(before);
    expect(sessionsOf(id)).toBe(sessions);
    expect((await notify({ type: "account-delete", sub: newSub(), event_time: Date.now() })).status).toBe(200);
  });

  it("refuses a bad signature and an unknown key id (400)", async () => {
    const other = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
    const bad = await notify({ type: "account-delete", sub: newSub() }, { key: other });
    expect(bad.status).toBe(400);
    const unknown = await notify({ type: "account-delete", sub: newSub() }, { kid: "a-key-apple-never-published" });
    expect(unknown.status).toBe(400);
  });
});

describe("revoking at Apple", () => {
  const cfg = () => appleConfig()!;
  const t0 = Date.parse("2026-12-03T00:00:00.000Z");
  const row = () => db.prepare("SELECT tries, next_try_at FROM apple_revocations").get() as { tries: number; next_try_at: string } | undefined;
  const fresh = async () => { await settle(); db.prepare("DELETE FROM apple_revocations").run(); };

  it("a deleted account with a token queues one row: the client and token, nobody's id or email", async () => {
    await fresh();
    const email = newEmail();
    const id = findOrCreateUser(db, { email });
    db.prepare("UPDATE users SET apple_sub = ?, apple_refresh_token = ?, apple_client = ? WHERE id = ?").run(newSub(), "rt.from-a-deleted-account", BUNDLE_ID, id);
    await deleteAccount(db, id);
    const rows = db.prepare("SELECT * FROM apple_revocations").all() as Record<string, unknown>[];
    expect(rows.length).toBe(1);
    expect(Object.keys(rows[0]!).sort()).toEqual(["client", "id", "next_try_at", "queued_at", "token", "tries"]);
    expect(rows[0]).toMatchObject({ client: BUNDLE_ID, token: "rt.from-a-deleted-account", tries: 0 });
    expect(JSON.stringify(rows)).not.toContain(id);
    expect(JSON.stringify(rows)).not.toContain(email);
  });

  it("Delete account in the app revokes the link within 2 seconds", async () => {
    await fresh();
    const n = await nativeSignIn(newSub(), newEmail());
    const token = fake.issued.refreshTokens.at(-1)!;
    const revokesBefore = fake.revokeCalls().length;
    const r = await postJson("/api/account/delete", { confirm: true }, { cookie: n.cookie });
    expect(r.status).toBe(200);
    const until = Date.now() + 2000;
    while (count("apple_revocations") > 0 && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 20));
    expect(count("apple_revocations")).toBe(0);
    const calls = fake.revokeCalls().slice(revokesBefore);
    expect(calls.length).toBe(1);
    expect(calls[0]!.form).toMatchObject({ client_id: BUNDLE_ID, token });
  });

  it("revokes a due row and deletes it", async () => {
    await fresh();
    queueAppleRevocation(db, BUNDLE_ID, "rt.due-now", t0);
    expect(await runAppleRevocations(db, cfg(), fake.net, t0)).toMatchObject({ done: 1, waiting: 0 });
    expect(count("apple_revocations")).toBe(0);
  });

  it("waits 1, 5, 30, then 60 minutes after each failure", async () => {
    await fresh();
    queueAppleRevocation(db, BUNDLE_ID, "rt.apple-is-failing", t0);
    let t = t0;
    for (const [tries, minutes] of [[1, 1], [2, 5], [3, 30], [4, 60], [5, 60]] as const) {
      fake.state.revokeAnswers.push({ status: 500, body: null });
      const before = fake.revokeCalls().length;
      await runAppleRevocations(db, cfg(), fake.net, t);
      expect(fake.revokeCalls().length).toBe(before + 1);
      expect(row()).toEqual({ tries, next_try_at: new Date(t + minutes * 60_000).toISOString() });
      // Not due a moment before.
      await runAppleRevocations(db, cfg(), fake.net, t + minutes * 60_000 - 1);
      expect(fake.revokeCalls().length).toBe(before + 1);
      t += minutes * 60_000;
    }
  });

  it("keeps the row when Apple refuses our client, deletes it on invalid_grant", async () => {
    await fresh();
    queueAppleRevocation(db, BUNDLE_ID, "rt.client-refused", t0);
    fake.state.revokeAnswers.push({ status: 400, body: { error: "invalid_client" } });
    expect((await runAppleRevocations(db, cfg(), fake.net, t0)).clientRefused).toBe(true);
    expect(row()?.tries).toBe(1);
    fake.state.revokeAnswers.push({ status: 400, body: { error: "invalid_grant" } });
    await runAppleRevocations(db, cfg(), fake.net, t0 + 60_000);
    expect(count("apple_revocations")).toBe(0);
  });

  it("keeps the row through 11 network failures in a row", async () => {
    await fresh();
    queueAppleRevocation(db, BUNDLE_ID, "rt.network-down", t0);
    fake.state.down = true;
    try {
      for (let i = 0; i < 11; i++) await runAppleRevocations(db, cfg(), fake.net, Date.parse(row()!.next_try_at));
    } finally {
      fake.state.down = false;
    }
    expect(row()?.tries).toBe(11);
  });

  it("drops a row queued more than 7 days ago, and only those", async () => {
    await fresh();
    const now = t0 + 30 * 24 * 60 * 60 * 1000;
    const week = 7 * 24 * 60 * 60 * 1000;
    queueAppleRevocation(db, BUNDLE_ID, "rt.too-old", now - week - 1000);
    queueAppleRevocation(db, BUNDLE_ID, "rt.not-yet", now - week + 60_000);
    expect(pruneAppleRevocations(db, now)).toBe(1);
    expect(db.prepare("SELECT token FROM apple_revocations").pluck().all()).toEqual(["rt.not-yet"]);
  });

  it("the worker revokes with only the team id, key id and key (no client ids)", async () => {
    await fresh();
    const restore = fake.withAppleEnv({ APPLE_BUNDLE_ID: undefined, APPLE_SERVICES_ID: undefined });
    try {
      expect(appleConfig()).not.toBeNull();
      queueAppleRevocation(db, SERVICES_ID, "rt.worker-only-key");
      vi.useFakeTimers({ toFake: ["setTimeout", "setInterval", "clearTimeout", "clearInterval"] });
      let stop = () => {};
      try {
        stop = startAppleRevocations(db, fake.net);
        expect(count("apple_revocations")).toBe(1);
        vi.advanceTimersByTime(10_000);
      } finally {
        stop();
        vi.useRealTimers();
      }
      await settle();
      expect(count("apple_revocations")).toBe(0);
      expect(fake.revokeCalls().at(-1)!.form).toMatchObject({ client_id: SERVICES_ID, token: "rt.worker-only-key" });
    } finally {
      restore();
    }
  });

  it("Reset account keeps the Apple link", async () => {
    await fresh();
    const n = await nativeSignIn(newSub(), newEmail());
    const id = (await me(n.cookie))!.id;
    const before = userRow(id);
    resetAccount(db, id);
    expect(userRow(id)).toEqual(before);
    expect(count("apple_revocations")).toBe(0);
  });
});

describe("an account linked by two sign-ins at once (the UNIQUE race)", () => {
  it("answers 500, and revokes the fresh token", async () => {
    const sub = newSub();
    db.exec(`CREATE TEMP TRIGGER race_apple_sub BEFORE UPDATE OF apple_sub ON users WHEN NEW.apple_sub = '${sub}'
      BEGIN SELECT RAISE(ABORT, 'UNIQUE constraint failed: users.apple_sub'); END`);
    try {
      let status = 0, code = "";
      const queued = await queuedDuring(async () => {
        const n = await nativeSignIn(sub, newEmail());
        status = n.status;
        code = n.body.code ?? "";
      });
      expect([status, code]).toEqual([500, "SIGNIN_FAILED"]);
      expect(queued).toEqual([{ client: BUNDLE_ID, token: fake.issued.refreshTokens.at(-1) }]);
    } finally {
      db.exec("DROP TRIGGER temp.race_apple_sub");
    }
  });
});

describe("the code", () => {
  it("makes accounts only through signIn, never reads a name, and has no network of its own", () => {
    const src = readFileSync(new URL("../src/appleSignIn.ts", import.meta.url), "utf8");
    expect(src).toContain("signIn(db,");
    for (const banned of ["INSERT INTO users", "findOrCreateUser(", "accountForSignIn(", "fullName", "displayName"]) expect(src).not.toContain(banned);
    expect(src).not.toMatch(/\bfetch\b/);
  });
});

describe("the logs", () => {
  it("never name anyone or hold anything that could sign in for them", async () => {
    await settle();
    track(...fake.issued.refreshTokens, ...fake.issued.clientSecrets);
    expect(lines.some((l) => l.includes("apple native: signed in"))).toBe(true);
    expect(lines.some((l) => l.includes("apple web: back, signed in"))).toBe(true);
    expect(secrets.size).toBeGreaterThan(50);
    for (const line of lines) {
      for (const secret of secrets) {
        if (line.includes(secret)) throw new Error(`a log line holds a tracked value (${secret.length} characters): ${line.slice(0, 80)}`);
      }
    }
  });
});
