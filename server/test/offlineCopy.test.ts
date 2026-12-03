/**
 * The offline copy is only ever hers (owner 2026-12-02, decision 4(a)): the service worker's copy of
 * Today and the flashcards due (client/vite.config.ts) is deleted at sign-out, Reset, Delete and when
 * another account signs in on the device, and an answer marked for another account is never shown
 * (client/src/offlineCopy.ts, client/src/api.ts, client/src/signOut.ts, server/src/accountHeader.ts).
 *
 * The client modules are run here with stand-ins for the browser (caches, localStorage, window,
 * fetch): the client has no test runner of its own.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

const root = new URL("../../", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

// Typed by hand: `typeof import(...)` would pull browser-only modules into the server's type check.
type ApiError = { error: string; code?: string };
const offline = (await import(new URL("../../client/src/offlineCopy.ts", import.meta.url).href)) as {
  RUNTIME_CACHE: string;
  SHARE_CACHE: string;
  OWNER_KEY: string;
  ACCOUNT_HEADER: string;
  EXPECT_HEADER: string;
  DATA_HEADER: string;
  setOfflineOwner: (userId: string | null, dataEpoch?: number) => Promise<void>;
  forgetOfflineCopy: () => Promise<void>;
  isAnotherAccounts: (owner: string | null) => boolean;
};
const api = (await import(new URL("../../client/src/api.ts", import.meta.url).href)) as {
  getJSON: <T>(url: string) => Promise<T>;
  SIGNED_OUT: string;
};
const { signOut } = (await import(new URL("../../client/src/signOut.ts", import.meta.url).href)) as { signOut: () => Promise<boolean> };
const { markAccount, ACCOUNT_HEADER: SERVER_HEADER, EXPECT_HEADER: SERVER_EXPECT, DATA_HEADER: SERVER_DATA } = await import("../src/accountHeader.js");

const PRECACHE = "workbox-precache-v2-https://termtrail.test/";

/** What happened, in order: cache deletions, storage changes, events, navigation, requests. */
let log: string[];
let store: Set<string>;
let storage: Map<string, string>;

function browser({ caches = [] as string[], blockedStorage = false, stuckCaches = false } = {}) {
  log = [];
  store = new Set(caches);
  storage = new Map();
  vi.stubGlobal("caches", {
    keys: () => (stuckCaches ? new Promise<string[]>(() => {}) : Promise.resolve([...store])),
    delete: async (name: string) => { log.push(`delete ${name}`); return store.delete(name); },
  });
  const blocked = () => { if (blockedStorage) throw new Error("storage blocked"); };
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => { blocked(); return storage.get(k) ?? null; },
    setItem: (k: string, v: string) => { blocked(); log.push(`set ${k}`); storage.set(k, String(v)); },
    removeItem: (k: string) => { blocked(); log.push(`remove ${k}`); storage.delete(k); },
  });
  vi.stubGlobal("window", {
    dispatchEvent: (e: Event) => { log.push(`event ${e.type}`); return true; },
    addEventListener: () => {},
    location: { replace: (to: string) => log.push(`go ${to}`) },
  });
}

/** A server answer, as the service worker or the network would give it. */
const answer = (status: number, account: string | null, body: unknown = { ok: true }) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...(account ? { [offline.ACCOUNT_HEADER]: account } : {}) } });

beforeEach(() => browser());
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("every copy the service worker keeps is one the app deletes", () => {
  it("names every runtime cache with RUNTIME_CACHE, and the share cache the same on both sides", () => {
    const config = read("client/vite.config.ts");
    expect(config).toContain('import { RUNTIME_CACHE } from "./src/offlineCopy.ts"');
    expect(config).not.toMatch(/cacheName:\s*["'`]/);
    const names = [...config.matchAll(/cacheName:\s*([^,\s}]+)/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(name).toBe("RUNTIME_CACHE");
    expect(offline.RUNTIME_CACHE).toBe("studyos-api");
    expect(/const SHARE_CACHE = "([^"]+)"/.exec(read("client/public/share-sw.js"))![1]).toBe(offline.SHARE_CACHE);
    expect(read("client/src/shareIntake.ts")).toContain('import { SHARE_CACHE } from "./offlineCopy.ts"');
  });

  it("opens no other cache in the service worker's own code", () => {
    for (const file of readdirSync(join(root, "client/public")).filter((f) => f.endsWith(".js"))) {
      const opened = [...read(`client/public/${file}`).matchAll(/caches\.open\(([^)]*)\)/g)].map((m) => m[1]);
      for (const name of opened) expect(name, file).toBe("SHARE_CACHE");
    }
  });
});

describe("another account's copy goes before her screens load", () => {
  it("deletes the copies when the device's last account was someone else, nobody, or unknown", async () => {
    browser({ caches: [PRECACHE, "studyos-api", "studyos-share", "a-cache-added-later"] });
    await offline.setOfflineOwner("a"); // nobody recorded yet: a device used by an older version
    expect([...store].sort()).toEqual([PRECACHE, "studyos-share"].sort()); // the app's own files, and a share waiting for this sign-in
    expect(storage.get(offline.OWNER_KEY)).toBe("a:0"); // her account, and the generation of her data

    store.add("studyos-api");
    log = [];
    await offline.setOfflineOwner("a"); // the same account again: her copy stays
    expect(store.has("studyos-api")).toBe(true);
    expect(log.filter((l) => l.startsWith("delete"))).toEqual([]);

    await offline.setOfflineOwner("b"); // someone else
    expect(store.has("studyos-api")).toBe(false);
    expect(storage.get(offline.OWNER_KEY)).toBe("b:0");

    store.add("studyos-api");
    await offline.setOfflineOwner(null); // nobody signed in (signed out everywhere, or deleted)
    expect(store.has("studyos-api")).toBe(false);
    expect(storage.has(offline.OWNER_KEY)).toBe(false);
  });

  it("deletes every time when the device cannot say whose the copies are", async () => {
    browser({ caches: ["studyos-api"], blockedStorage: true });
    await offline.setOfflineOwner("a");
    expect(store.has("studyos-api")).toBe(false);
    store.add("studyos-api");
    await offline.setOfflineOwner("a");
    expect(store.has("studyos-api")).toBe(false);
  });

  it("removes the old practice-mock copy that older versions wrote and never read", async () => {
    browser({ caches: [] });
    storage.set("studyos_mock_session", JSON.stringify({ answers: { 1: "her answer" } }));
    storage.set(offline.OWNER_KEY, "a");
    await offline.setOfflineOwner("a");
    expect(storage.has("studyos_mock_session")).toBe(false);
  });
});

describe("sign-out, Reset and Delete delete it all", () => {
  it("deletes every cache but the app's own files, and forgets whose they were", async () => {
    browser({ caches: [PRECACHE, "studyos-api", "studyos-share", "another"] });
    storage.set(offline.OWNER_KEY, "a");
    await offline.forgetOfflineCopy();
    expect([...store]).toEqual([PRECACHE]);
    expect(storage.has(offline.OWNER_KEY)).toBe(false);
  });

  it("is what the one device wipe (Reset and Delete account) uses", () => {
    const device = read("client/src/deviceData.ts");
    const body = device.slice(device.indexOf("export async function forgetThisDevice"));
    expect(body).toContain("forgetOfflineCopy()");
    // Every client file that resets or deletes the account then wipes the device the same way.
    const files = walk(join(root, "client/src")).filter((f) => /\.(ts|tsx)$/.test(f));
    const resetting = files.filter((f) => /\/api\/account\/(reset|delete)/.test(readFileSync(f, "utf8")));
    expect(resetting.length).toBeGreaterThanOrEqual(2);
    for (const f of resetting) expect(readFileSync(f, "utf8"), f).toContain("forgetThisDevice(");
    // ...and caches are deleted in one place only.
    for (const f of files) if (!f.endsWith("offlineCopy.ts")) expect(readFileSync(f, "utf8"), f).not.toMatch(/caches\.delete\(/);
  });
});

describe("a stuck Cache Storage never blocks the app", () => {
  it("gives up after 2 seconds", async () => {
    vi.useFakeTimers();
    browser({ caches: ["studyos-api"], stuckCaches: true });
    let done = false;
    const work = offline.setOfflineOwner("a").then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(1900);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    await work;
    expect(done).toBe(true);
    expect(storage.get(offline.OWNER_KEY)).toBe("a:0"); // and the app carries on (the header check still stands)
  });
});

describe("an answer for another account is never shown", () => {
  it("refuses it, deletes the copies and returns to the sign-in page", async () => {
    browser({ caches: [PRECACHE, "studyos-api"] });
    await offline.setOfflineOwner("a");
    store.add("studyos-api"); // a copy left behind (for example by a tab still open for someone else)
    vi.stubGlobal("fetch", async () => answer(200, "b", { today: "someone else's Today" }));
    log = [];
    await expect(api.getJSON("/api/today")).rejects.toMatchObject({ code: "OTHER_ACCOUNT" } satisfies Partial<ApiError>);
    expect(log).toContain(`event ${api.SIGNED_OUT}`);
    await vi.waitFor(() => expect(store.has("studyos-api")).toBe(false));
    expect(store.has(PRECACHE)).toBe(true);
  });

  it("says with every request which account the page is signed in as", async () => {
    const sent: (string | null)[] = [];
    vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => { sent.push(new Headers(init?.headers).get(offline.EXPECT_HEADER)); return answer(200, "a"); });
    await offline.forgetOfflineCopy();
    await api.getJSON("/api/auth/me"); // nobody yet
    await offline.setOfflineOwner("a");
    await api.getJSON("/api/today");
    const form = new FormData();
    form.set("title", "x");
    const { postForm } = (await import(new URL("../../client/src/api.ts", import.meta.url).href)) as { postForm: (u: string, f: FormData) => Promise<unknown> };
    await postForm("/api/notes", form);
    expect(sent).toEqual([null, "a", "a"]);
  });

  it("shows her own answers, and answers before anyone is signed in", async () => {
    await offline.setOfflineOwner("a");
    vi.stubGlobal("fetch", async () => answer(200, "a", { today: "hers" }));
    await expect(api.getJSON("/api/today")).resolves.toEqual({ today: "hers" });
    vi.stubGlobal("fetch", async () => answer(200, null, { config: true })); // public routes carry no account
    await expect(api.getJSON("/api/auth/config")).resolves.toEqual({ config: true });
    await offline.forgetOfflineCopy(); // nobody signed in on this page yet: "who am I?" is always read
    vi.stubGlobal("fetch", async () => answer(200, "a", { id: "a" }));
    await expect(api.getJSON("/api/auth/me")).resolves.toEqual({ id: "a" });
    expect(offline.isAnotherAccounts("a")).toBe(false);
  });
});

describe("sign-out clears before it leaves", () => {
  it("ends the session, deletes the copies, tells the app, and only then loads the page again", async () => {
    browser({ caches: [PRECACHE, "studyos-api", "studyos-share"] });
    await offline.setOfflineOwner("a");
    store.add("studyos-api");
    log = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => { log.push(`${init?.method ?? "GET"} ${url}`); return answer(200, null); });
    expect(await signOut()).toBe(true);
    const at = (entry: string) => log.indexOf(entry);
    expect(at("POST /api/auth/logout")).toBe(0);
    expect(at("delete studyos-api")).toBeGreaterThan(0);
    expect(at("delete studyos-share")).toBeGreaterThan(0);
    expect(at(`remove ${offline.OWNER_KEY}`)).toBeGreaterThan(0);
    expect(at(`event ${api.SIGNED_OUT}`)).toBeGreaterThan(at("delete studyos-api"));
    expect(at("go /")).toBe(log.length - 1);
    expect([...store]).toEqual([PRECACHE]);
  });

  it("without a connection, says so and changes nothing: she is still signed in on the server", async () => {
    browser({ caches: ["studyos-api"] });
    await offline.setOfflineOwner("a");
    store.add("studyos-api");
    log = [];
    vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch"); });
    expect(await signOut()).toBe(false);
    expect(log).toEqual([]);
    expect(store.has("studyos-api")).toBe(true);
    expect(offline.isAnotherAccounts("b")).toBe(true); // the guard still knows whose page this is
    vi.stubGlobal("fetch", async () => answer(500, null, { error: "x" }));
    expect(await signOut()).toBe(false);
    expect(log).toEqual([]);
  });

  it("is the only way the app signs out", () => {
    const files = walk(join(root, "client/src")).filter((f) => /\.(ts|tsx)$/.test(f));
    const loggingOut = files.filter((f) => readFileSync(f, "utf8").includes("/api/auth/logout")).map((f) => f.slice(root.length));
    expect(loggingOut).toEqual(["client/src/signOut.ts"]);
    expect(read("client/src/components/Account.tsx")).toContain('import { signOut } from "../signOut.ts"');
    expect(read("client/src/components/PrivacyNotice.tsx")).toContain('import { signOut } from "../signOut.ts"');
  });
});

describe("the app is told whose each answer is (server)", () => {
  let server: Server | undefined, base = "";
  afterEach(() => { server?.close(); server = undefined; });
  const saved: string[] = [];
  async function start() {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => { const id = req.get("x-test-user"); if (id) (req as { user?: unknown }).user = { id }; next(); });
    app.use("/api", markAccount);
    app.get("/api/today", (_req, res) => { res.json({ ok: true }); });
    app.get("/api/auth/me", (req, res) => { res.json(req.user ?? null); });
    app.post("/api/notes", (req, res) => { saved.push((req.body as { text: string }).text); res.status(201).json({ ok: true }); });
    const listening = app.listen(0, "127.0.0.1");
    server = listening;
    await new Promise((resolve) => listening.once("listening", resolve));
    base = `http://127.0.0.1:${(listening.address() as AddressInfo).port}`;
  }

  it("marks a signed-in answer with her account, and a signed-out one with nothing", async () => {
    vi.unstubAllGlobals(); // the real fetch
    await start();
    expect(SERVER_HEADER).toBe(offline.ACCOUNT_HEADER);
    const mine = await fetch(`${base}/api/today`, { headers: { "x-test-user": "user-a" } });
    expect(mine.headers.get(SERVER_HEADER)).toBe("user-a");
    const nobody = await fetch(`${base}/api/today`);
    expect(nobody.headers.get(SERVER_HEADER)).toBeNull();
  });

  it("refuses a page open for another account before any route runs: nothing is saved into the account signed in now", async () => {
    vi.unstubAllGlobals();
    await start();
    expect(SERVER_EXPECT).toBe(offline.EXPECT_HEADER);
    const post = (user: string, expected: string | null) => fetch(`${base}/api/notes`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": user, ...(expected ? { [SERVER_EXPECT]: expected } : {}) },
      body: JSON.stringify({ text: `from a page for ${expected ?? "nobody"}` }),
    });
    const stale = await post("user-b", "user-a"); // A's tab, while B is signed in on the browser
    expect(stale.status).toBe(409);
    expect(((await stale.json()) as { code: string }).code).toBe("OTHER_ACCOUNT");
    expect(stale.headers.get(SERVER_HEADER)).toBe("user-b"); // and her page refuses the answer too
    expect(saved).toEqual([]);
    const stalerRead = await fetch(`${base}/api/today`, { headers: { "x-test-user": "user-b", [SERVER_EXPECT]: "user-a" } });
    expect(stalerRead.status).toBe(409);
    expect((await post("user-b", "user-b")).status).toBe(201);
    expect((await post("user-b", null)).status).toBe(201); // an older page that does not say: as before
    const me = await fetch(`${base}/api/auth/me`, { headers: { "x-test-user": "user-b", [SERVER_EXPECT]: "user-a" } });
    expect(me.status).toBe(200); // "who am I?" always answers, so the app can find out
    expect(saved).toEqual(["from a page for user-b", "from a page for nobody"]);
  });

  it("is mounted for every /api answer, right after the session is read", () => {
    const index = read("server/src/index.ts");
    const session = index.indexOf("app.use(passport.session());");
    const mark = index.indexOf('app.use("/api", markAccount);');
    expect(session).toBeGreaterThan(0);
    expect(mark).toBeGreaterThan(session);
    expect(index.slice(session + "app.use(passport.session());".length, mark)).not.toMatch(/app\.(use|get|post|put|patch|delete)\(/);
  });

  it("keeps her uploads and every API answer out of the browser's own cache", () => {
    expect(read("server/src/uploads.ts")).toContain('"private, no-store"');
    expect(read("server/src/index.ts")).toMatch(/res\.set\("Cache-Control", "no-store"\)/);
  });
});

describe("the wiring in the app", () => {
  it("records whose the copies are before her screens load, and deletes them when the session ends", () => {
    const app = read("client/src/App.tsx");
    const refresh = app.slice(app.indexOf("const refreshUser = () =>"), app.indexOf("useEffect(() => {", app.indexOf("const refreshUser = () =>")));
    expect(refresh.indexOf("await setOfflineOwner(")).toBeGreaterThan(0);
    expect(refresh.indexOf("await setOfflineOwner(")).toBeLessThan(refresh.indexOf("setUser(u ?? null)"));
    // Someone else signed in on this page without a reload: the page starts again.
    expect(refresh).toMatch(/pageFor\.current !== u\.id[\s\S]*forgetOfflineCopy\(\)[\s\S]*location\.replace/);
    expect(app).toMatch(/const onSignedOut = \(\) => \{ void forgetOfflineCopy\(\); setUser\(null\); \};/);
  });

  it("no longer keeps a practice mock's answers on the device", () => {
    for (const f of walk(join(root, "client/src")).filter((f) => /\.(ts|tsx)$/.test(f))) {
      if (f.endsWith("offlineCopy.ts") || f.endsWith("deviceData.ts")) continue; // they delete it
      expect(readFileSync(f, "utf8"), f).not.toContain("studyos_mock_session");
    }
  });
});

describe("a Reset of her data, on this device or another of hers (decision 4(a))", () => {
  const generation = (status: number, account: string, epoch: number, body: unknown = { ok: true }) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", [offline.ACCOUNT_HEADER]: account, [offline.DATA_HEADER]: String(epoch) } });

  it("deletes the device's copies when her data's generation changed since they were made", async () => {
    browser({ caches: [PRECACHE, "studyos-api"] });
    await offline.setOfflineOwner("a", 0);
    store.add("studyos-api");
    await offline.setOfflineOwner("a", 0);
    expect(store.has("studyos-api")).toBe(true); // nothing changed: her copy stays
    await offline.setOfflineOwner("a", 1); // she pressed Reset on her other phone
    expect(store.has("studyos-api")).toBe(false);
    expect(storage.get(offline.OWNER_KEY)).toBe("a:1");
  });

  it("never shows a copy from before a Reset: it is deleted and the request fails as offline (she stays signed in)", async () => {
    browser({ caches: [PRECACHE, "studyos-api"] });
    await offline.setOfflineOwner("a", 2);
    store.add("studyos-api");
    log = [];
    vi.stubGlobal("fetch", async () => generation(200, "a", 1, { today: "her Today from before the Reset" }));
    await expect(api.getJSON("/api/today")).rejects.toMatchObject({ code: "OFFLINE" } satisfies Partial<ApiError>);
    await vi.waitFor(() => expect(store.has("studyos-api")).toBe(false));
    expect(log).not.toContain(`event ${api.SIGNED_OUT}`);
    vi.stubGlobal("fetch", async () => generation(200, "a", 2, { today: "now" }));
    await expect(api.getJSON("/api/today")).resolves.toEqual({ today: "now" });
  });

  it("starts the page again when her data was reset on another device since it loaded", async () => {
    browser({ caches: [PRECACHE, "studyos-api"] });
    await offline.setOfflineOwner("a", 0);
    store.add("studyos-api");
    log = [];
    vi.stubGlobal("fetch", async () => generation(200, "a", 1));
    await expect(api.getJSON("/api/today")).rejects.toBeTruthy();
    expect(log).toContain("go /");
    expect(store.has("studyos-api")).toBe(false);
  });

  it("the server sends the generation with every signed-in answer, and Reset raises it", async () => {
    const { openDb } = await import("../src/db.js");
    const { findOrCreateUser, loadAuthUser } = await import("../src/auth.js");
    const { resetAccount } = await import("../src/accountReset.js");
    const db = openDb(":memory:");
    const id = findOrCreateUser(db, { email: "epoch@example.test" });
    expect(loadAuthUser(db, id)?.data_epoch).toBe(0);
    resetAccount(db, id);
    expect(loadAuthUser(db, id)?.data_epoch).toBe(1);
    expect(SERVER_DATA).toBe(offline.DATA_HEADER);
    const headers: Record<string, string> = {};
    const res = { set: (k: string, v: string) => { headers[k] = v; } };
    markAccount({ user: { id, data_epoch: 1 }, get: () => undefined, path: "/today" } as never, res as never, () => undefined);
    expect(headers).toEqual({ [SERVER_HEADER]: id, [SERVER_DATA]: "1" });
  });
});

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
