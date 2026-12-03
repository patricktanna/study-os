/**
 * DeepSeek only (owner 2026-12-02, decision 7): no Anthropic fallback. An Anthropic key in the
 * environment turns nothing on; in production AI requests go only to DeepSeek itself (or this
 * machine); and nothing the server runs, deploys or documents still points at Anthropic.
 * The '@anthropic-ai/sdk' package stays: it is only the client library for DeepSeek's
 * Anthropic-compatible API.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { deepSeekBaseUrl } from "../src/env.js";

const root = fileURLToPath(new URL("../../", import.meta.url));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe("no Anthropic fallback", () => {
  it("an Anthropic key alone turns no AI on", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "x");
    vi.stubEnv("ANTHROPIC_MODEL", "x");
    vi.resetModules();
    const { isAiConfigured } = await import("../src/ai.js");
    const { env } = await import("../src/env.js");
    expect(isAiConfigured()).toBe(false);
    expect(env.aiApiKey).toBe("");
    expect(env.aiModel).toBe("deepseek-flash");
  });

  it("with a DeepSeek key, AI goes to DeepSeek's own address", async () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "k");
    vi.stubEnv("DEEPSEEK_BASE_URL", "");
    vi.resetModules();
    const { isAiConfigured } = await import("../src/ai.js");
    const { env } = await import("../src/env.js");
    expect(isAiConfigured()).toBe(true);
    expect(env.aiBaseUrl).toBe("https://api.deepseek.com/anthropic");
  });
});

describe("where AI requests may go", () => {
  it("reads AI_LOCAL_STANDIN only when it is exactly 1, and the server warns at start while it is", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEEPSEEK_API_KEY", "k");
    vi.stubEnv("DEEPSEEK_BASE_URL", "http://127.0.0.1:5462/anthropic");
    for (const [flag, expected] of [["", null], ["true", null], ["1", "http://127.0.0.1:5462/anthropic"]] as const) {
      vi.stubEnv("AI_LOCAL_STANDIN", flag);
      vi.resetModules();
      const { env } = await import("../src/env.js");
      expect(env.aiBaseUrl, flag).toBe(expected);
    }
    expect(readFileSync(join(root, "server/src/index.ts"), "utf8")).toMatch(/aiLocalStandin && [^\n]*\n\s*console\.error\("\[StudyOS\] WARNING: AI_LOCAL_STANDIN=1/);
  });

  it("in production: DeepSeek itself only; a local stand-in only with AI_LOCAL_STANDIN; anything else turns AI off", () => {
    expect(deepSeekBaseUrl(undefined, "production")).toBe("https://api.deepseek.com/anthropic");
    expect(deepSeekBaseUrl("", "production")).toBe("https://api.deepseek.com/anthropic");
    expect(deepSeekBaseUrl("https://api.deepseek.com/anthropic", "production")).toBe("https://api.deepseek.com/anthropic");
    for (const local of ["http://127.0.0.1:5462/anthropic", "http://localhost:5462/anthropic", "http://[::1]:5462/anthropic"]) {
      // A local port can forward anywhere, and the key would go over plain http: never by default.
      expect(deepSeekBaseUrl(local, "production"), local).toBeNull();
      expect(deepSeekBaseUrl(local, "production", true), local).toBe(local);
    }
    expect(deepSeekBaseUrl("https://example.com/anthropic", "production", true)).toBeNull();
    for (const elsewhere of [
      "https://api.anthropic.com/v1",
      "http://api.deepseek.com/anthropic", // not https
      "https://api.deepseek.com.evil.example/anthropic",
      "https://user:pw@api.deepseek.com/anthropic",
      "https://example.com/anthropic",
      "ftp://api.deepseek.com/",
      "not a url",
    ]) {
      expect(deepSeekBaseUrl(elsewhere, "production"), elsewhere).toBeNull();
    }
  });

  it("outside production any address is allowed (tests point it at a stand-in)", () => {
    expect(deepSeekBaseUrl("https://deepseek.test.invalid/anthropic", "test")).toBe("https://deepseek.test.invalid/anthropic");
    expect(deepSeekBaseUrl("https://example.com/x", "development")).toBe("https://example.com/x");
  });
});

describe("nothing still points at Anthropic", () => {
  const SCANNED = ["server/src", "scripts", ".env.example", "Dockerfile", "fly.toml", "deploy", "docs/DEPLOY.md", "docs/DEPLOY_SUBPATH.md", "docs/ARCHITECTURE.md", "NOTES.md"];
  const FORBIDDEN = [/ANTHROPIC_API_KEY/, /ANTHROPIC_MODEL/, /ANTHROPIC_WORKSPACE_ID/, /ANTHROPIC_AUTH_TOKEN/, /^\s*(export\s+)?ANTHROPIC_(LOG|CUSTOM_HEADERS|BASE_URL)\s*=/m, /api\.anthropic\.com/, /console\.anthropic\.com/, /anthropic-workspace-id/i, /claude-(sonnet|opus|haiku)/i, /ocrWithClaude/, /Claude vision/i];
  const files = (rel: string): string[] => {
    const full = join(root, rel);
    if (!existsSync(full)) return [];
    if (!statSync(full).isDirectory()) return [rel];
    return readdirSync(full).flatMap((f) => (f === "node_modules" || f.startsWith(".") ? [] : files(join(rel, f))));
  };

  it("in the server, the scripts, the deploy files and the setup documents", () => {
    const scanned = SCANNED.flatMap(files).filter((f) => /\.(ts|mjs|js|py|sh|md|toml|plist|txt|example)$|Dockerfile$/.test(f));
    expect(scanned.length).toBeGreaterThan(50);
    const hits: string[] = [];
    for (const f of scanned) {
      const text = readFileSync(join(root, f), "utf8");
      for (const re of FORBIDDEN) if (re.test(text)) hits.push(`${f}: ${re}`);
    }
    expect(hits).toEqual([]);
  });
});
