/**
 * Every connection is encrypted and the tunnel is the only way in (privacy policy section 9;
 * server/src/transport.ts), whatever Cloudflare's dashboard says.
 */
import { describe, it, expect, afterAll } from "vitest";
import express from "express";
import { request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, readFileSync } from "node:fs";
import { HSTS, httpsOnly, listenHost } from "../src/transport.js";
import { movedMiddleware, parseOldAddresses } from "../src/moved.js";

const servers: Server[] = [];
afterAll(() => { for (const s of servers) s.close(); });

async function site(production: boolean, appUrl = "https://termtrail.com") {
  const app = express();
  app.set("trust proxy", 1);
  app.use(httpsOnly({ production, appUrl }));
  app.use(movedMiddleware(parseOldAddresses("https://amsima.com/termtrail"), appUrl));
  app.all("/{*rest}", (_req, res) => { res.json({ ok: true }); });
  const server = app.listen(0, "127.0.0.1");
  servers.push(server);
  await new Promise((r) => server.once("listening", r));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
/** fetch() cannot set Host (a forbidden header), so a plain http request: status and headers. */
const get = (url: string, headers: Record<string, string>, method = "GET") =>
  new Promise<{ status: number; headers: { get: (name: string) => string | null } }>((resolve, reject) => {
    const req = request(url, { method, headers }, (res) => {
      res.resume();
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: { get: (n) => (res.headers[n.toLowerCase()] as string | undefined) ?? null } }));
    });
    req.on("error", reject);
    req.end();
  });

describe("in production", () => {
  it("sends a request that reached Cloudflare over plain http to the same address over https", async () => {
    const base = await site(true);
    const res = await get(`${base}/notes?x=1`, { host: "termtrail.com", "x-forwarded-proto": "http" });
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("https://termtrail.com/notes?x=1");
    const post = await get(`${base}/api/notes`, { host: "termtrail.com", "x-forwarded-proto": "http" }, "POST");
    expect(post.status).toBe(308);
    expect(post.headers.get("location")).toBe("https://termtrail.com/api/notes");
  });

  it("never sends anyone to the Host a visitor typed, only to APP_URL; an old address goes to https by moved.ts", async () => {
    const base = await site(true);
    const evil = await get(`${base}/x`, { host: "evil.example", "x-forwarded-proto": "http" });
    expect(evil.status).toBe(200);
    const old = await get(`${base}/termtrail/notes`, { host: "amsima.com", "x-forwarded-proto": "http" });
    expect(old.status).toBe(302);
    expect(old.headers.get("location")).toBe("https://termtrail.com/notes");
  });

  it("marks every answer Strict-Transport-Security, and serves https requests as usual", async () => {
    const base = await site(true);
    const res = await get(`${base}/notes`, { host: "termtrail.com", "x-forwarded-proto": "https" });
    expect(res.status).toBe(200);
    expect(res.headers.get("strict-transport-security")).toBe(HSTS);
    expect(HSTS).toMatch(/^max-age=31536000$/);
  });

  it("leaves a request from this computer itself alone (the health check has no X-Forwarded-Proto)", async () => {
    const base = await site(true);
    const res = await get(`${base}/api/health`, {});
    expect(res.status).toBe(200);
  });

  it("listens on this computer only: 127.0.0.1 when HOST is unset, and any other HOST refuses to start", () => {
    expect(listenHost(undefined, "production")).toBe("127.0.0.1");
    expect(listenHost("", "production")).toBe("127.0.0.1");
    expect(listenHost("127.0.0.1", "production")).toBe("127.0.0.1");
    expect(listenHost("::1", "production")).toBe("::1");
    for (const host of ["0.0.0.0", "::", "192.168.1.20", "termtrail.com"]) {
      expect(() => listenHost(host, "production"), host).toThrow(/refused in production/);
    }
  });
});

describe("outside production", () => {
  it("changes nothing (development and tests use plain http on any address)", async () => {
    const base = await site(false);
    const res = await get(`${base}/notes`, { host: "termtrail.com", "x-forwarded-proto": "http" });
    expect(res.status).toBe(200);
    expect(res.headers.get("strict-transport-security")).toBeNull();
    expect(listenHost(undefined, "development")).toBeUndefined();
    expect(listenHost("0.0.0.0", "test")).toBe("0.0.0.0");
  });
});

describe("the server uses both", () => {
  it("before every route, behind trust proxy, and listens on env.host", () => {
    const index = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
    const env = readFileSync(new URL("../src/env.ts", import.meta.url), "utf8");
    expect(env).toMatch(/host: listenHost\(process\.env\.HOST, process\.env\.NODE_ENV \?\? "development"\)/);
    expect(index).toMatch(/if \(isProd\) app\.set\("trust proxy", 1\);\n[^]*?app\.use\(encryptedOnly\);/);
    expect(index.indexOf("app.use(encryptedOnly)")).toBeLessThan(index.indexOf("app.use(express.json("));
    expect(index).toMatch(/site\.use\(encryptedOnly\);\n\s*if \(oldAddresses\.length > 0\) site\.use\(movedMiddleware/);
    expect(index).toMatch(/if \(env\.host\) site\.listen\(env\.port, env\.host, onListening\);/);
  });
});

describe("the server is in Thailand (privacy policy sections 1, 5 and 9)", () => {
  it("has no deploy configuration for a host abroad: fly.toml (Fly.io, Singapore) is gone, and the docs name the Mac mini", () => {
    expect(existsSync(new URL("../../fly.toml", import.meta.url))).toBe(false);
    const claude = readFileSync(new URL("../../CLAUDE.md", import.meta.url), "utf8");
    expect(claude).not.toMatch(/Deploy: Fly\.io|`fly deploy`/);
    expect(readFileSync(new URL("../../docs/DEPLOY.md", import.meta.url), "utf8")).toMatch(/Mac mini ของเจ้าของ ในประเทศไทย/);
  });
});
