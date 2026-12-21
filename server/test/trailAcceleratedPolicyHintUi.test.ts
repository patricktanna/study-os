import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("Trail accelerated planningPolicy manual-edit hint", () => {
  it("keeps Thai and English i18n parity for trail.planningPolicyAcceleratedHint without branding literals", async () => {
    const src = read("client/src/i18n.tsx");
    const matches = [...src.matchAll(/"trail\.planningPolicyAcceleratedHint":\s*"([^"]+)"/g)];
    expect(matches).toHaveLength(2);
    for (const [, text] of matches) {
      expect(text).not.toContain("Termtrail");
    }

    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider, useT } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const Probe = () => createElement("p", null, useT().t("trail.planningPolicyAcceleratedHint"));

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const thHtml = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(Probe)));
    expect(thHtml).toContain("ดูแผนเทอมถัดไป → แก้ไขวิชาภาคนี้");
    expect(thHtml).toContain("วิชาบังคับก่อน");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const enHtml = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(Probe)));
    expect(enHtml).toContain("Show upcoming terms → Edit courses");
    expect(enHtml).toContain("university prerequisites");
  });

  it("renders the accelerated manual-edit hint in Trail.tsx only when planningPolicy is present and !trail.achievable && !complete", () => {
    const trailSrc = read("client/src/screens/Trail.tsx");
    const policyIdx = trailSrc.indexOf("trail.planningPolicy &&");
    const noteIdx = trailSrc.indexOf("<p data-planning-policy", policyIdx);
    const guardIdx = trailSrc.indexOf("!trail.achievable && !complete", noteIdx);
    const accelIdx = trailSrc.indexOf("data-planning-policy-accelerated", guardIdx);
    const keyIdx = trailSrc.indexOf('t("trail.planningPolicyAcceleratedHint")', accelIdx);

    expect(policyIdx).toBeGreaterThan(-1);
    expect(noteIdx).toBeGreaterThan(policyIdx);
    expect(guardIdx).toBeGreaterThan(noteIdx);
    expect(accelIdx).toBeGreaterThan(guardIdx);
    expect(keyIdx).toBeGreaterThan(accelIdx);
  });
});
