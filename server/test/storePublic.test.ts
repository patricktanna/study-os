/**
 * The store launch's public router and settings (server/src/storePublic.ts, storeConfig.ts): the
 * uptime check, what /api/auth/config says is on, the start-up warnings (names only, never a value
 * or a path), where the Sign in with Apple key may live, how index.ts mounts it all, and that no
 * price is left anywhere in the server.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { format } from "node:util";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const lines: string[] = [];
const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
  vi.spyOn(console, m).mockImplementation((...args: unknown[]) => { lines.push(format(...args)); }));

process.env.GOOGLE_CLIENT_ID = "";
process.env.ALLOWED_EMAILS = "";
process.env.SIGNUPS_CLOSED = "";
process.env.DEV_LOGIN_CODE = "";
for (const name of ["APPLE_TEAM_ID", "APPLE_KEY_ID", "APPLE_PRIVATE_KEY_FILE", "APPLE_BUNDLE_ID", "APPLE_SERVICES_ID", "APPLE_SIGNIN_OFF",
  "REVIEW_LOGIN_EMAIL", "REVIEW_LOGIN_PASSWORD_HASH", "AI_REPORTS"]) delete process.env[name];

const { appleFake, setEnv, withReviewEnv, BUNDLE_ID } = await import("./helpers/appleFake.js");
const express = (await import("express")).default;
const session = (await import("express-session")).default;
const passport = (await import("passport")).default;
const { openDb } = await import("../src/db.js");
const { setupAuth } = await import("../src/auth.js");
const { SqliteSessionStore } = await import("../src/sessionStore.js");
const { createStorePublicRouter, storeDbWarnings } = await import("../src/storePublic.js");
const { appleConfig, storeStartupWarnings } = await import("../src/storeConfig.js");
const { queueAppleRevocation } = await import("../src/appleSignIn.js");
const { hashReviewPassword } = await import("../src/reviewLogin.js");

const fake = appleFake();
const SRC = fileURLToPath(new URL("../src/", import.meta.url));

const listen = async (app: ReturnType<typeof express>) => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  return { server, base: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
};

const db = openDb(":memory:");
let server: Server, base = "";
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(session({ store: new SqliteSessionStore(db), secret: "test", resave: false, saveUninitialized: false }));
  app.use(passport.initialize());
  app.use(passport.session());
  app.use("/api", setupAuth(db));
  app.use("/api", createStorePublicRouter(db, { apple: { net: fake.net }, worker: false }));
  ({ server, base } = await listen(app));
});
afterAll(() => {
  server?.close();
  fake.cleanup();
  for (const s of spies) s.mockRestore();
});

describe("GET /api/up", () => {
  it("answers exactly {\"ok\":true}, and sets no cookie", async () => {
    const r = await fetch(`${base}/api/up`);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe('{"ok":true}');
    expect(r.headers.get("set-cookie")).toBeNull();
    const head = await fetch(`${base}/api/up`, { method: "HEAD" });
    expect(head.status).toBe(200);
  });

  it("answers 503 {\"ok\":false} when the database does not", async () => {
    const closed = openDb(":memory:");
    const app = express();
    app.use("/api", createStorePublicRouter(closed, { worker: false }));
    const s = await listen(app);
    try {
      closed.close();
      const r = await fetch(`${s.base}/api/up`);
      expect(r.status).toBe(503);
      expect(await r.text()).toBe('{"ok":false}');
    } finally {
      s.server.close();
    }
  });
});

describe("GET /api/auth/config", () => {
  const config = async () => (await (await fetch(`${base}/api/auth/config`)).json()) as { apple: unknown; review: unknown; aiReports: unknown; google: unknown };

  it("says everything is off while nothing is set", async () => {
    const c = await config();
    expect(c).toMatchObject({ apple: { native: false, web: false }, review: false, aiReports: false });
    expect(c).toHaveProperty("google");
  });

  it("says what is on", async () => {
    const restore = [
      fake.withAppleEnv({ APPLE_SERVICES_ID: undefined }),
      withReviewEnv("app-review@termtrail.test", hashReviewPassword(`pw-${randomBytes(12).toString("hex")}`)),
      setEnv({ AI_REPORTS: "on" }),
    ];
    try {
      expect(await config()).toMatchObject({ apple: { native: true, web: false }, review: true, aiReports: true });
      const both = fake.withAppleEnv();
      try {
        expect((await config()).apple).toEqual({ native: true, web: true });
      } finally {
        both();
      }
    } finally {
      for (const r of restore.reverse()) r();
    }
    expect(await config()).toMatchObject({ apple: { native: false, web: false }, review: false, aiReports: false });
  });
});

describe("the Sign in with Apple key file", () => {
  it("readable by others: a chmod warning, by name only", () => {
    const restore = fake.withAppleEnv();
    try {
      chmodSync(fake.keyFile, 0o644);
      expect(appleConfig()).not.toBeNull();
      const warnings = storeStartupWarnings(false);
      expect(warnings).toContain("APPLE_PRIVATE_KEY_FILE can be read by other users of this computer: chmod 600 it.");
      // Printed at start, still without the path.
      const before = lines.length;
      createStorePublicRouter(openDb(":memory:"), { worker: false });
      const printed = lines.slice(before).join("\n");
      expect(printed).toContain("[StudyOS] WARNING: APPLE_PRIVATE_KEY_FILE can be read by other users");
      expect(printed).toContain("[StudyOS] Sign in with Apple: iPhone app on, web on; App Review sign-in: off; AI reports: off");
      expect(printed).not.toContain(fake.keyFile);
      expect(printed).not.toContain(fake.dir);
    } finally {
      chmodSync(fake.keyFile, 0o600);
      restore();
    }
    expect(statSync(fake.keyFile).mode & 0o777).toBe(0o600);
  });

  it("inside the repository: refused, with the warning to move it", () => {
    const inRepo = fileURLToPath(new URL(`./.apple-key-${randomBytes(6).toString("hex")}.p8`, import.meta.url));
    const key = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ format: "pem", type: "pkcs8" });
    writeFileSync(inRepo, key, { mode: 0o600 });
    const restore = fake.withAppleEnv({ APPLE_PRIVATE_KEY_FILE: inRepo });
    try {
      expect(appleConfig()).toBeNull();
      const warnings = storeStartupWarnings(false);
      expect(warnings).toContain("Sign in with Apple is OFF: move APPLE_PRIVATE_KEY_FILE outside the repository and the data folders.");
      expect(warnings.join("\n")).not.toContain(inRepo);
    } finally {
      restore();
      rmSync(inRepo, { force: true });
    }
  });

  it("inside the uploads folder: refused too", () => {
    const uploads = mkdtempSync(join(tmpdir(), "store-uploads-"));
    const inUploads = join(uploads, "AuthKey.p8");
    writeFileSync(inUploads, readFileSync(fake.keyFile), { mode: 0o600 });
    const restore = fake.withAppleEnv({ APPLE_PRIVATE_KEY_FILE: inUploads, UPLOAD_DIR: uploads });
    try {
      expect(appleConfig()).toBeNull();
    } finally {
      restore();
      rmSync(uploads, { recursive: true, force: true });
    }
  });

  it("a relative path, a missing variable or an RSA key: off, and the warning says which", () => {
    const rsa = join(fake.dir, "rsa.pem");
    writeFileSync(rsa, generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ format: "pem", type: "pkcs8" }), { mode: 0o600 });
    for (const [vars, words] of [
      [{ APPLE_PRIVATE_KEY_FILE: "keys/AuthKey.p8" }, "APPLE_PRIVATE_KEY_FILE is not an absolute path without spaces"],
      [{ APPLE_KEY_ID: undefined }, "APPLE_KEY_ID is missing"],
      [{ APPLE_TEAM_ID: "team" }, "APPLE_TEAM_ID is not valid"],
      [{ APPLE_PRIVATE_KEY_FILE: rsa }, "APPLE_PRIVATE_KEY_FILE is not an EC P-256 key"],
    ] as const) {
      const restore = fake.withAppleEnv(vars);
      try {
        expect(appleConfig()).toBeNull();
        expect(storeStartupWarnings(false).join("\n")).toContain(words);
      } finally {
        restore();
      }
    }
  });
});

describe("start-up warnings that need the database", () => {
  it("tokens waiting with the key variables unset: named, never shown", () => {
    const db2 = openDb(":memory:");
    queueAppleRevocation(db2, BUNDLE_ID, "rt.waiting-without-a-key");
    const warnings = storeDbWarnings(db2);
    expect(warnings).toEqual(["Sign in with Apple tokens are waiting to be revoked: keep APPLE_TEAM_ID, APPLE_KEY_ID and APPLE_PRIVATE_KEY_FILE set."]);
    expect(warnings.join("\n")).not.toContain("rt.waiting-without-a-key");
    const restore = fake.withAppleEnv();
    try {
      expect(storeDbWarnings(db2)).toEqual([]);
    } finally {
      restore();
    }
  });

  it("every stored review account is checked against the access lists, the older single row too", () => {
    const db2 = openDb(":memory:");
    const put = db2.prepare("INSERT INTO app_secrets (name, value) VALUES (?, ?)");
    put.run("review_account_id", "rev-old");
    put.run("review_account_id:rev-a", "rev-a");
    put.run("review_account_id:rev-b", "rev-b");
    const warning = (lists: string) => [`The App Review account is listed in ${lists}: remove it there.`];
    expect(storeDbWarnings(db2, {})).toEqual([]);
    expect(storeDbWarnings(db2, { SHARED_LECTURE_USERS: "someone, rev-a" })).toEqual(warning("SHARED_LECTURE_USERS"));
    expect(storeDbWarnings(db2, { OWN_COURSES_ONLY_USERS: "rev-b" })).toEqual(warning("OWN_COURSES_ONLY_USERS"));
    expect(storeDbWarnings(db2, { SHARED_LECTURE_USERS: "rev-old", OWN_COURSES_ONLY_USERS: "rev-a" }))
      .toEqual(warning("SHARED_LECTURE_USERS and OWN_COURSES_ONLY_USERS"));
  });
});

describe("index.ts", () => {
  const index = readFileSync(join(SRC, "index.ts"), "utf8");

  it("mounts the store router directly after setupAuth, and has no paid activation", () => {
    const code = index.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("//"));
    const at = code.indexOf('app.use("/api", setupAuth(db));');
    expect(at).toBeGreaterThan(-1);
    expect(code[at + 1]).toBe('app.use("/api", createStorePublicRouter(db));');
    expect(index).not.toContain("/subscription/activate");
  });
});

describe("the server's own text", () => {
  it("has no price anywhere, and AI stays free", () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => statSync(join(SRC, f)).isFile());
    expect(files.length).toBeGreaterThan(20);
    for (const f of files) {
      const text = readFileSync(join(SRC, f), "utf8");
      for (const price of ["฿99", "99 บาท", "/เดือน"]) expect(text.includes(price), `${f}: ${price}`).toBe(false);
    }
    expect(readFileSync(join(SRC, "ai.ts"), "utf8")).toContain("export const AI_IS_FREE = true");
  });
});
