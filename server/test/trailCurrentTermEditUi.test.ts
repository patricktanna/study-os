import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("Trail current-term Edit courses discoverability", () => {
  it("keeps Thai and English i18n parity for current-term over-limit clarification keys", () => {
    const src = read("client/src/i18n.tsx");
    for (const key of [
      "trail.nowOverLimitTitle",
      "trail.nowOverLimitBody",
      "trail.nowOverLimitPassedBtn",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
  });

  it("supports compact header sizing and optional tourTarget on EditCoursesButton (TH & EN)", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { EditCoursesButton } = await import(
      new URL("../../client/src/components/TermCourses.tsx", import.meta.url).href
    );

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const headerBtn = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(EditCoursesButton, { count: 14, onClick: () => {}, compact: true })),
    );
    expect(headerBtn).toContain("แก้ไขวิชา (14)");
    expect(headerBtn).toContain('data-tour="trail-courses-btn"');
    expect(headerBtn).toContain("min-h-11");
    expect(headerBtn).toContain("text-xs");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const bottomBtn = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(EditCoursesButton, { count: 14, onClick: () => {}, tourTarget: false })),
    );
    expect(bottomBtn).toContain("Edit courses (14)");
    expect(bottomBtn).not.toContain('data-tour="trail-courses-btn"');
    expect(bottomBtn).toContain("text-sm");
  });

  it("places a single compact EditCoursesButton in the current-term header above the course list, collapses upcoming terms by default, and removes duplicate add controls on Today/Calendar/Notes", () => {
    const src = read("client/src/screens/Trail.tsx");
    const headerRowIdx = src.indexOf('t("trail.adjustTermLoad")');
    const compactBtnIdx = src.indexOf("<EditCoursesButton count={registeredCount} onClick={() => setEditing(true)} disabled={busy} compact />");
    const listIdx = src.indexOf("visibleNowCourses.map(renderNowCourseRow)");
    const overLimitIdx = src.indexOf("data-current-over-limit-hint");
    const bottomBtnIdx = src.indexOf("<EditCoursesButton count={registeredCount} onClick={() => setEditing(true)} disabled={busy} tourTarget={false} />");

    expect(headerRowIdx).toBeGreaterThan(-1);
    expect(compactBtnIdx).toBeGreaterThan(-1);
    expect(listIdx).toBeGreaterThan(-1);
    expect(overLimitIdx).toBeGreaterThan(-1);
    expect(bottomBtnIdx).toBe(-1); // single EditCoursesButton in current-term card

    expect(compactBtnIdx).toBeLessThan(headerRowIdx);
    expect(headerRowIdx).toBeLessThan(overLimitIdx);
    expect(overLimitIdx).toBeLessThan(listIdx);
    expect(src).toContain("nowCredits > currentMaxCap");
    expect(src).toContain('t("trail.nowOverLimitPassedBtn")');
    expect(src).toContain("useState(false)");
    expect(src).toContain("data-upcoming-terms-toggle");

    // Today & Calendar consolidate onto the single AddButton (no inline quick-add input or dashed day button)
    const todaySrc = read("client/src/screens/Today.tsx");
    expect(todaySrc).not.toContain("today.quickAdd");
    const calSrc = read("client/src/components/Calendar.tsx");
    expect(calSrc).not.toContain('t("cal.addOnDay")');
    expect(calSrc).toContain("<AddButton");

    // Notes keeps a single AddButton (no duplicate phone inline copy)
    const notesSrc = read("client/src/screens/Notes.tsx");
    expect(notesSrc).not.toContain("<AddButton inline");

    // Calendar sync shortcut stays in Home Calendar + Settings (removed redundant pills in Week & Exams headers)
    expect(calSrc).toContain('<CalendarSyncLink variant="bar" />');
    expect(read("client/src/screens/Week.tsx")).not.toContain("CalendarSyncLink");
    expect(read("client/src/screens/Exams.tsx")).not.toContain("CalendarSyncLink");
  });

  it("hides unpicked suggested courses behind a collapsed disclosure toggle once courses are registered (TH & EN)", async () => {
    const i18nSrc = read("client/src/i18n.tsx");
    for (const key of ["trail.showUnpickedSuggestions", "trail.hideUnpickedSuggestions"]) {
      const matches = [...i18nSrc.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }

    const trailSrc = read("client/src/screens/Trail.tsx");
    expect(trailSrc).toContain("const [showUnpickedSuggestions, setShowUnpickedSuggestions] = useState(false);");
    expect(trailSrc).toContain("data-unpicked-suggestions-toggle");
    expect(trailSrc).toContain("hiddenSuggestedCourses.map(renderNowCourseRow)");

    const { partitionCurrentTermCourses } = await import(
      new URL("../../client/src/screens/Trail.tsx", import.meta.url).href
    );
    const sample = [
      { code: "MGT3411", on: false, suggested: true },
      { code: "PSY2001", on: true, suggested: true },
      { code: "PSY2002", on: false, suggested: false },
      { code: "THA1002", on: false, suggested: true },
    ];

    // Before any course is registered: everything stays in the primary list.
    const beforeAny = partitionCurrentTermCourses(
      sample.map((c) => ({ ...c, on: false })),
      false,
      {},
      {},
    );
    expect(beforeAny.visible.map((c: { code: string }) => c.code)).toEqual(["MGT3411", "PSY2001", "PSY2002", "THA1002"]);
    expect(beforeAny.hiddenSuggested).toEqual([]);

    // Once registered courses exist: registered + freshly unticked + optimistic unticks stay visible;
    // pure unpicked suggestions move into hiddenSuggested.
    const withRegistered = partitionCurrentTermCourses(
      sample,
      true,
      { PSY2002: { code: "PSY2002" } },
      {},
    );
    expect(withRegistered.visible.map((c: { code: string }) => c.code)).toEqual(["PSY2001", "PSY2002"]);
    expect(withRegistered.hiddenSuggested.map((c: { code: string }) => c.code)).toEqual(["MGT3411", "THA1002"]);

    // An in-flight untick (ticked[code] === false before dropped is populated) stays visible without flicker.
    const whileUnticking = partitionCurrentTermCourses(
      sample,
      true,
      {},
      { PSY2002: false },
    );
    expect(whileUnticking.visible.map((c: { code: string }) => c.code)).toEqual(["PSY2001", "PSY2002"]);
    expect(whileUnticking.hiddenSuggested.map((c: { code: string }) => c.code)).toEqual(["MGT3411", "THA1002"]);
  });

  it("clarifies selected credits vs graduating or custom cap in the current-term header (TH & EN)", async () => {
    const i18nSrc = read("client/src/i18n.tsx");
    for (const key of ["trail.nowSelectedCredits", "trail.nowSelectedOfCap"]) {
      const matches = [...i18nSrc.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }

    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider, useT } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { formatCurrentTermCreditReadout } = await import(
      new URL("../../client/src/screens/Trail.tsx", import.meta.url).href
    );

    const Probe = ({ opts }: { opts: Parameters<typeof formatCurrentTermCreditReadout>[0] }) => {
      const { t } = useT();
      return createElement("span", null, formatCurrentTermCreditReadout(opts, t));
    };

    const renderWithLang = (lang: "th" | "en", opts: Parameters<typeof formatCurrentTermCreditReadout>[0]) => {
      vi.stubGlobal("localStorage", { getItem: () => lang });
      return renderToStaticMarkup(createElement(LanguageProvider, null, createElement(Probe, { opts })));
    };

    // Graduating term with 18 credits selected out of 30-credit quota
    const gradOpts = {
      ticking: false,
      anyOn: true,
      nowCredits: 18,
      suggestedCredits: 18,
      currentGraduating: true,
      currentTermCap: 30,
      currentMaxCap: 30,
    };
    expect(renderWithLang("th", gradOpts)).toContain("เลือกแล้ว 18 / 30 หน่วยกิต");
    expect(renderWithLang("en", gradOpts)).toContain("18 / 30 credits selected");

    // Normal term with registered courses and no custom cap
    const normalOpts = {
      ticking: false,
      anyOn: true,
      nowCredits: 18,
      suggestedCredits: 15,
      currentGraduating: false,
      currentTermCap: undefined,
      currentMaxCap: 22,
    };
    expect(renderWithLang("th", normalOpts)).toContain("เลือกแล้ว 18 หน่วยกิต");
    expect(renderWithLang("en", normalOpts)).toContain("18 credits selected");

    // Non-graduating term with a custom per-term cap
    const customOpts = {
      ticking: false,
      anyOn: true,
      nowCredits: 12,
      suggestedCredits: 12,
      currentGraduating: false,
      currentTermCap: 15,
      currentMaxCap: 22,
    };
    expect(renderWithLang("th", customOpts)).toContain("เลือกแล้ว 12 / 15 หน่วยกิต");
    expect(renderWithLang("en", customOpts)).toContain("12 / 15 credits selected");

    // Skipped summer (cap 0) with manually selected course avoids "/ 0"
    expect(
      renderWithLang("th", { ...customOpts, nowCredits: 3, currentTermCap: 0, currentMaxCap: 9 }),
    ).toContain("เลือกแล้ว 3 หน่วยกิต");

    // Before any courses are registered, keeps trail suggestion readout
    expect(
      renderWithLang("th", { ...gradOpts, anyOn: false, nowCredits: 0 }),
    ).toContain("เส้นทางแนะนำ 18 หน่วยกิต");

    // While replanning, shows replanning status
    expect(renderWithLang("en", { ...gradOpts, ticking: true })).toContain("Re-planning…");
  });
});
