/**
 * Withdrawing AI consent stops a request that is waiting to be tried again (owner 2026-12-02,
 * decision 2). The client library never resends by itself (`maxRetries: 0` in ai.ts): its retries
 * would send her whole message again with nobody asking whether she still says yes. aiText retries
 * on its own and checks her consent before EVERY attempt.
 * Also: the library's ANTHROPIC_LOG and ANTHROPIC_CUSTOM_HEADERS do nothing (her note never reaches
 * a log, no header is added), and the AI cost record written by the gateway is not linked to her.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";

vi.stubEnv("DEEPSEEK_API_KEY", "test-key");
vi.stubEnv("DEEPSEEK_BASE_URL", "https://deepseek.test.invalid/anthropic");

type Seen = { url: string; headers: Headers; body: string };
const seen: Seen[] = [];
let answer: (n: number) => Response | Promise<Response> = () => new Response("{}", { status: 400 });
vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
  seen.push({ url: String(input instanceof Request ? input.url : input), headers: new Headers(init?.headers), body: String(init?.body ?? "") });
  return answer(seen.length);
});
afterAll(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const { openDb } = await import("../src/db.js");
const { findOrCreateUser } = await import("../src/auth.js");
const ai = await import("../src/ai.js");
const { AI_CONSENT_VERSION, setAiConsent, hasAiConsent } = await import("../src/aiConsent.js");

const busy = (headers: Record<string, string>) =>
  new Response(JSON.stringify({ type: "error", error: { type: "rate_limit_error", message: "busy" } }), { status: 429, headers: { "content-type": "application/json", ...headers } });

/** A complete streamed answer, as DeepSeek's Anthropic-compatible API sends it. */
const streamed = (text: string) => {
  const events = [
    ["message_start", { type: "message_start", message: { id: "m1", type: "message", role: "assistant", model: "deepseek-flash", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 7, output_tokens: 0 } } }],
    ["content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }],
    ["content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }],
    ["content_block_stop", { type: "content_block_stop", index: 0 }],
    ["message_delta", { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 3 } }],
    ["message_stop", { type: "message_stop" }],
  ];
  return new Response(events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join(""), { status: 200, headers: { "content-type": "text/event-stream" } });
};

describe("a retry never goes after she says no", () => {
  const db = openDb(":memory:");
  let u = "";
  beforeEach(() => {
    seen.length = 0;
    u = findOrCreateUser(db, { email: `retry-${Math.random()}@example.test` });
    setAiConsent(db, u, true, AI_CONSENT_VERSION);
  });

  it("DeepSeek is busy and asks to wait; she withdraws meanwhile: exactly ONE request, then AiConsentRequired", async () => {
    answer = () => {
      setAiConsent(db, u, false, AI_CONSENT_VERSION); // she says no while the first attempt is being answered
      return busy({ "retry-after": "1" });
    };
    await expect(ai.aiText({ db, userId: u }, "test", "MY PRIVATE NOTE", 10)).rejects.toBeInstanceOf(ai.AiConsentRequired);
    expect(hasAiConsent(db, u)).toBe(false);
    expect(seen).toHaveLength(1);
  });

  it("with her yes still in force, a busy answer is tried again (and the answer is used)", async () => {
    answer = (n) => (n === 1 ? busy({ "retry-after-ms": "5" }) : streamed("สวัสดี"));
    const res = await ai.aiText({ db, userId: u }, "test", "hello", 10);
    expect(res.text).toBe("สวัสดี");
    expect(seen).toHaveLength(2);
  });

  it("gives up after AI_RETRIES extra attempts, and never retries a refusal such as 400", async () => {
    answer = () => busy({ "retry-after-ms": "1" });
    await expect(ai.aiText({ db, userId: u }, "test", "hello", 10)).rejects.toThrow();
    expect(seen).toHaveLength(1 + ai.AI_RETRIES);
    seen.length = 0;
    answer = () => new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "no" } }), { status: 400, headers: { "content-type": "application/json" } });
    await expect(ai.aiText({ db, userId: u }, "test", "hello", 10)).rejects.toThrow();
    expect(seen).toHaveLength(1);
  });

  it("the library itself is built never to retry", () => {
    expect(/new Anthropic\(\{[\s\S]*?maxRetries: 0,[\s\S]*?\}\)/.test(readSource())).toBe(true);
  });
});

describe("the client library's ANTHROPIC_* settings do nothing", () => {
  const db = openDb(":memory:");
  afterEach(() => { vi.unstubAllEnvs(); vi.stubEnv("DEEPSEEK_API_KEY", "test-key"); vi.stubEnv("DEEPSEEK_BASE_URL", "https://deepseek.test.invalid/anthropic"); vi.restoreAllMocks(); });

  it("ANTHROPIC_LOG=debug logs nothing (her note never reaches a log); ANTHROPIC_CUSTOM_HEADERS adds no header", async () => {
    vi.stubEnv("ANTHROPIC_LOG", "debug");
    vi.stubEnv("ANTHROPIC_CUSTOM_HEADERS", "X-Leak: yes\nX-Other: 1");
    const logged: unknown[] = [];
    for (const m of ["log", "info", "debug", "warn", "error"] as const) vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { logged.push(a); });
    const u = findOrCreateUser(db, { email: "log@example.test" });
    setAiConsent(db, u, true, AI_CONSENT_VERSION);
    seen.length = 0;
    answer = () => streamed("ok");
    await ai.aiText({ db, userId: u }, "test", "SECRET-NOTE-TEXT", 10);
    expect(seen).toHaveLength(1);
    expect(seen[0].body).toContain("SECRET-NOTE-TEXT");
    expect(JSON.stringify(logged)).not.toContain("SECRET-NOTE-TEXT");
    expect(seen[0].headers.get("x-leak")).toBeNull();
    expect(seen[0].headers.get("x-other")).toBeNull();
    expect(seen[0].headers.get("x-api-key")).toBe("test-key");
    expect(seen[0].headers.get("authorization")).toBeNull();
  });
});

describe("the AI cost record is not linked to her", () => {
  it("a request through the gateway writes an ai_usage row with no user_id", async () => {
    const db = openDb(":memory:");
    const u = findOrCreateUser(db, { email: "cost@example.test" });
    setAiConsent(db, u, true, AI_CONSENT_VERSION);
    answer = () => streamed("ok");
    await ai.aiText({ db, userId: u }, "note_learning", "hello", 10);
    expect(db.prepare("SELECT COUNT(*) AS n FROM ai_usage").get()).toEqual({ n: 1 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM ai_usage WHERE user_id IS NOT NULL").get()).toEqual({ n: 0 });
  });

  it("no server file writes a user_id into ai_usage, and migration 064 unlinked the rows written before", async () => {
    const dir = new URL("../src/", import.meta.url);
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".ts"))) {
      const text = readFileSync(new URL(f, dir), "utf8");
      for (const m of text.matchAll(/INSERT\s+(?:OR\s+\w+\s+)?INTO\s+ai_usage\s*\(([^)]*)\)/gi)) expect(m[1], f).not.toMatch(/user_id/);
      expect(/UPDATE\s+ai_usage\s+SET\s+user_id\s*=(?!\s*NULL)/i.test(text), f).toBe(false);
    }
    const db = openDb(":memory:");
    expect(db.prepare("SELECT 1 FROM _migrations WHERE name = '064_privacy_review.sql'").get()).toBeTruthy();
  });
});

function readSource(): string {
  return readFileSync(new URL("../src/ai.ts", import.meta.url), "utf8");
}
