/**
 * The app's side of the privacy review fixes (2026-12-02), read from the sources: the client has no
 * test runner of its own, and these are wiring a refactor could quietly drop.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
const i18n = read("client/src/i18n.tsx");
const both = (key: string) => i18n.split(`"${key}":`).length - 1;

describe("the privacy notice in the app", () => {
  const notice = read("client/src/components/PrivacyNotice.tsx");
  it("sends the fingerprint of the text it showed, and carries on when the server does not ask", () => {
    expect(notice).toMatch(/postJSON\("\/api\/privacy\/notice", \{ version: POLICY_VERSION, sha256: POLICY_SHA256, lang \}\)/);
    expect(notice).toMatch(/NOTICE_NOT_PUBLISHED"\) \{ onDone\(\); return; \}/);
  });
  it("a notice text that cannot be loaded (gone after a deploy) loads the page again, never the same file", () => {
    expect(notice).toMatch(/<ErrorBox onRetry=\{\(\) => window\.location\.reload\(\)\}>\{t\("legal\.loadFailed"\)\}/);
  });
  it("offers turning AI off right there, before continuing", () => {
    expect(notice).toContain("<NoticeAiSwitch />");
    expect(notice).toMatch(/putJSON\("\/api\/ai\/consent", \{ allow: false, version: AI_NOTICE_VERSION \}\)/);
    for (const k of ["notice.aiOn", "notice.aiTurnOff", "notice.aiIsOff", "notice.aiFailed"]) expect(both(k), k).toBe(2);
  });
  it("a page built for another policy reloads before showing it (403 body and /auth/me), once per server policy", () => {
    const api = read("client/src/api.ts");
    expect(api).toMatch(/reloadIfOtherPolicy\(body\?\.version, body\?\.sha256\)/);
    expect(api).toMatch(/sessionStorage\.setItem\(RELOADED_FOR, server\)/);
    const app = read("client/src/App.tsx");
    expect(app).toMatch(/noticeDue\(u\) && reloadIfOtherPolicy\(u\.notice_version, u\.notice_sha256\)/);
    expect(app).toMatch(/const noticeDue = \(u: User\) => u\.notice_ok === 0;/); // an older server (no notice_ok) never shows it
  });
  it("a missing file of the build is 'not found', never the app's page", () => {
    const server = read("server/src/index.ts");
    expect(server).toContain('import { clientFallback } from "./clientFallback.js";');
    expect(server).toContain('app.use(clientFallback(join(env.clientDist, "index.html")));');
    const fallback = read("server/src/clientFallback.ts");
    expect(fallback).toMatch(/!association && !req\.path\.startsWith\("\/api"\) && !req\.path\.startsWith\("\/assets\/"\)/);
    expect(fallback).toContain('req.path.startsWith("/.well-known/")');
    expect(fallback).toContain('res.status(404).json({ error: "not found" });');
    // clientFallback.test.ts exercises these responses through HTTP, including association
    // files and sub-path hosting. Keep this wiring assertion so production uses that handler.
  });
  it("links in the legal texts have a 44 px touch area", () => {
    expect(read("client/src/components/LegalDoc.tsx")).toMatch(/const linkClass = "[^"]*\btap-area\b[^"]*";/);
  });
});

describe("AI consent in the app", () => {
  const consent = read("client/src/components/AiConsent.tsx");
  it("her answer is read again when it could not be read, on focus and when back online", () => {
    expect(consent).toMatch(/timer = setTimeout\(\(\) => void attempt\(\), Math\.min\(60_000/);
    expect(consent).toMatch(/window\.addEventListener\("focus", again\)/);
    expect(consent).toMatch(/window\.addEventListener\("online", again\)/);
  });
  it("never asks on a server without AI, and marking while answering does not ask again after a no", () => {
    expect(consent).toMatch(/if \(now && !now\.available\) throw e;/);
    expect(consent).toMatch(/if \(opts\?\.passive && \(now\?\.state \?\? state\) === "off"\) return null;/);
    expect(read("client/src/screens/Quiz.tsx")).toMatch(/\}\), \{ passive: true \}\);/);
  });
  it("the practice mock reads her answer first, asks only when not answered yet, and counts a refusal as unmarked", () => {
    const mock = read("client/src/screens/Mock.tsx");
    expect(mock).toMatch(/const now = hasWritten \? await ai\.refresh\(\) : null;/);
    expect(mock).toMatch(/state === "ask" && available\) markWritten = await ai\.ask\(\);/);
    expect(mock).toMatch(/code === "AI_CONSENT_REQUIRED" && written\(qid\)\) refused = true;/);
    expect(mock).toMatch(/shortUnmarked: hasWritten && \(!markWritten \|\| refused\)/);
  });
  it("Settings reads it again on opening, and offers turning AI off even while it cannot be read", () => {
    const settings = read("client/src/screens/Settings.tsx");
    expect(settings).toMatch(/useEffect\(\(\) => \{ void refresh\(\); \}, \[refresh\]\);/);
    expect(settings).toMatch(/ai\.state === "loading" && \([\s\S]*?turnOff\(\)[\s\S]*?notice\.aiTurnOff/);
  });
});

describe("errors made outside React are in her language", () => {
  it("OTHER_ACCOUNT and OFFLINE come from i18n keys, in Thai and English", () => {
    const api = read("client/src/api.ts");
    expect(api).toContain('errorText("auth.otherAccount")');
    expect(api).toContain('errorText("status.offline")');
    expect(api).not.toMatch(/บัญชีที่เข้าสู่ระบบเปลี่ยนไป|ออฟไลน์อยู่/);
    expect(both("auth.otherAccount")).toBe(2);
    expect(i18n).toMatch(/setErrorText\(\(key\) => t\(key\)\)/);
  });
});
