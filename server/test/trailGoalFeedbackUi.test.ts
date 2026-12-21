import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("Trail Goal card saved feedback & off-target explanation", () => {
  it("keeps Thai and English i18n parity for Goal card feedback keys without branding literals", async () => {
    const src = read("client/src/i18n.tsx");
    for (const key of [
      "trail.goalSaved",
      "trail.goalOffTargetHint",
      "trail.goalSeeSummaryAbove",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"([^"]+)"`, "g"))];
      expect(matches, key).toHaveLength(2);
      for (const [, text] of matches) {
        expect(text).not.toContain("Termtrail");
      }
    }

    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider, useT } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { goalStatusText } = await import(new URL("../../client/src/screens/Trail.tsx", import.meta.url).href);

    const Probe = () => {
      const { t } = useT();
      const saved = goalStatusText({ saving: false, goalFailed: false, goalSaved: true, isDefault: false }, t);
      return createElement(
        "div",
        null,
        createElement("p", { "data-tone": saved.tone }, saved.text),
        createElement("p", null, t("trail.goalOffTargetHint", { max: 22 })),
        createElement("button", null, t("trail.goalSeeSummaryAbove")),
      );
    };

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const thHtml = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(Probe)));
    expect(thHtml).toContain('data-tone="success"');
    expect(thHtml).toContain("บันทึกเป้าหมายแล้ว");
    expect(thHtml).toContain("22");
    expect(thHtml).toContain("กาขอจบการศึกษา");
    expect(thHtml).toContain("ดูสรุปแผนด้านบน");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const enHtml = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(Probe)));
    expect(enHtml).toContain('data-tone="success"');
    expect(enHtml).toContain("Goal saved");
    expect(enHtml).toContain("22");
    expect(enHtml).toContain("graduating cap");
    expect(enHtml).toContain("See plan summary above");
  });

  it("prioritizes saving > failed > saved > default in goalStatusText", async () => {
    const { goalStatusText } = await import(new URL("../../client/src/screens/Trail.tsx", import.meta.url).href);
    const t = (key: string) => key;

    expect(goalStatusText({ saving: true, goalFailed: true, goalSaved: true, isDefault: true }, t)).toEqual({
      text: "trail.replanning",
      tone: "muted",
    });
    expect(goalStatusText({ saving: false, goalFailed: true, goalSaved: true, isDefault: true }, t)).toEqual({
      text: "trail.goalFailed",
      tone: "danger",
    });
    expect(goalStatusText({ saving: false, goalFailed: false, goalSaved: true, isDefault: true }, t)).toEqual({
      text: "trail.goalSaved",
      tone: "success",
    });
    expect(goalStatusText({ saving: false, goalFailed: false, goalSaved: false, isDefault: true }, t)).toEqual({
      text: "trail.startingGoal",
      tone: "muted",
    });
    expect(goalStatusText({ saving: false, goalFailed: false, goalSaved: false, isDefault: false }, t)).toEqual({
      text: "",
      tone: "muted",
    });
  });

  it("renders saved feedback, off-target inline note, and summary scroll link in Trail.tsx", () => {
    const trailSrc = read("client/src/screens/Trail.tsx");
    expect(trailSrc).toContain("const [goalSaved, setGoalSaved] = useState(false);");
    expect(trailSrc).toContain("setGoalSaved(true);");
    expect(trailSrc).toContain("data-goal-status");
    expect(trailSrc).toContain("{!saving && !goalFailed && !trail.achievable && !complete && (");
    expect(trailSrc).toContain("data-goal-off-target");
    expect(trailSrc).toContain('t("trail.goalOffTargetHint", { max: data.limits.regular })');
    expect(trailSrc).toContain("data-goal-scroll-summary");
    expect(trailSrc).toContain('document.getElementById("trail-hero")?.scrollIntoView');
    expect(trailSrc).toContain('id="trail-hero" data-tour="trail-hero"');
  });
});
