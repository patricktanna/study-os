import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("Trail credit transfers 1-tap discoverability", () => {
  it("keeps Thai and English i18n parity for trail.creditTransfersPill and trail.progressInfoBody", () => {
    const src = read("client/src/i18n.tsx");
    for (const key of ["trail.creditTransfersPill", "trail.progressInfoBody"]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
  });

  it("renders CreditTransfersCard with #trail-credit-transfers anchor and opens immediately when openSignal > 0 (TH & EN)", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { default: CreditTransfersCard } = await import(
      new URL("../../client/src/components/CreditTransfersCard.tsx", import.meta.url).href
    );

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const collapsedTh = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(CreditTransfersCard, { openSignal: 0 })),
    );
    expect(collapsedTh).toContain('id="trail-credit-transfers"');
    expect(collapsedTh).toContain("จัดการ");
    expect(collapsedTh).not.toContain("1. เทียบโอนรายวิชา");

    const openedTh = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(CreditTransfersCard, { openSignal: 1 })),
    );
    expect(openedTh).toContain('id="trail-credit-transfers"');
    expect(openedTh).toContain("ซ่อน");
    expect(openedTh).toContain("1. เทียบโอนรายวิชา");
    expect(openedTh).toContain("วิชาเลือกเสรี 6 หน่วยกิต (ไม่ระบุวิชา)");
    expect(openedTh).not.toContain("วิชาเลือกอิสระ");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const openedEn = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(CreditTransfersCard, { openSignal: 1 })),
    );
    expect(openedEn).toContain('id="trail-credit-transfers"');
    expect(openedEn).toContain("Hide");
    expect(openedEn).toContain("1. Course-level transfers");
  });

  it("wires 1-tap credit transfers pill, higher placement in setupSection, and post-commit scroll in Trail.tsx", () => {
    const trailSrc = read("client/src/screens/Trail.tsx");
    expect(trailSrc).toContain('t("trail.creditTransfersPill")');
    expect(trailSrc).toContain("onClick={openCreditTransfers}");
    expect(trailSrc).toContain('setPendingScrollTarget("trail-credit-transfers")');
    expect(trailSrc).toContain('setPendingScrollTarget("trail-setup-panel")');
    expect(trailSrc).toContain("<PastCoursesCard");
    expect(trailSrc).toContain('<CreditTransfersCard id="trail-credit-transfers" openSignal={transferOpenSignal}');
    const pastIdx = trailSrc.indexOf("<PastCoursesCard onOpen={() => setPicking(true)}");
    const transferIdx = trailSrc.indexOf('<CreditTransfersCard id="trail-credit-transfers"');
    const goalIdx = trailSrc.indexOf("value={goal.target}");
    expect(pastIdx).toBeGreaterThan(-1);
    expect(transferIdx).toBeGreaterThan(pastIdx);
    expect(goalIdx).toBeGreaterThan(transferIdx);
    expect(trailSrc).toContain("onOpenPassedCourses={() => setPicking(true)}");
    expect(trailSrc).toContain("onOpenCreditTransfers={openCreditTransfers}");
  });

  it("renders a read-only hint and 1-tap passed/transfer shortcuts inside CurriculumOutline (TH & EN)", async () => {
    const src = read("client/src/i18n.tsx");
    for (const key of [
      "trail.outlineReadOnlyHint",
      "trail.outlineReadOnlyHintNoActions",
      "trail.outlineOpenPassed",
      "trail.outlineOpenTransfers",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }

    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { CurriculumOutline } = await import(
      new URL("../../client/src/components/CurriculumControls.tsx", import.meta.url).href
    );
    const groups = [{
      id: "ge-adapt",
      name_th: "กลุ่มวิชาปรับตัว",
      name_en: "Adaptation",
      category: "GE",
      kind: "required" as const,
      required: 3,
      earned: 0,
      complete: false,
      missingCodes: ["RAM1101"],
      codes: [],
      allowed: [],
    }];

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const withActionsTh = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(CurriculumOutline, {
        groups,
        onOpenPassedCourses: () => {},
        onOpenCreditTransfers: () => {},
      }),
    ));
    expect(withActionsTh).toContain("กดติ๊กตรงนี้ไม่ได้");
    expect(withActionsTh).toContain("+ เพิ่มวิชาที่ผ่านแล้ว");
    expect(withActionsTh).toContain("เทียบโอนหน่วยกิต");

    const withoutActionsTh = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(CurriculumOutline, { groups }),
    ));
    expect(withoutActionsTh).toContain("ปริญญา → เส้นทาง → วิชาที่ผ่านแล้ว / เทียบโอนหน่วยกิต");
    expect(withoutActionsTh).not.toContain("+ เพิ่มวิชาที่ผ่านแล้ว");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const withActionsEn = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(CurriculumOutline, {
        groups,
        onOpenPassedCourses: () => {},
        onOpenCreditTransfers: () => {},
      }),
    ));
    expect(withActionsEn).toContain("read-only");
    expect(withActionsEn).toContain("+ Add passed courses");
    expect(withActionsEn).toContain("Credit transfers");
  });

  it("points credit transfers from passed.infoBody to CreditTransfersCard with TH & EN parity", async () => {
    const src = read("client/src/i18n.tsx");
    const matches = [...src.matchAll(/"passed\.infoBody":\s*"([^"]+)"/g)];
    expect(matches).toHaveLength(2);
    for (const [, text] of matches) {
      expect(text).not.toContain("Termtrail");
    }
    expect(matches[0][1]).toContain("เทียบโอนหน่วยกิตและยกเว้นหมวดวิชา");
    expect(matches[0][1]).toContain("วิชาที่ผ่านแล้ว");
    expect(matches[0][1]).toContain("ปริญญา → เกรด → ผลการเรียน");
    expect(matches[1][1]).toContain("Credit transfers & category exemptions");
    expect(matches[1][1]).toContain("Courses already passed");
    expect(matches[1][1]).toContain("Degree → Grades → Results");
  });

  it("renders exemptionSummary pill in TrailHero and group exemptCredits caption in CurriculumProgress (TH & EN)", async () => {
    const src = read("client/src/i18n.tsx");
    for (const key of ["trail.exemptionDeducted", "trail.exemptionIncluded", "trail.categoryExemptNote"]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"([^"]+)"`, "g"))];
      expect(matches, key).toHaveLength(2);
      for (const [, text] of matches) expect(text).not.toContain("Termtrail");
    }

    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { default: TrailHero } = await import(new URL("../../client/src/components/TrailHero.tsx", import.meta.url).href);
    const { CurriculumProgress } = await import(new URL("../../client/src/components/CurriculumControls.tsx", import.meta.url).href);

    const baseHeroProps = {
      credits: { total: 123, done: 90, thisTerm: 0, left: 33 },
      currentTerm: "2/69",
      terms: [],
      achievable: true,
      complete: false,
      finishTerm: "1/71",
      earliestTerm: "1/71",
      target: "1/71",
      pace: 18,
      customizedTermCount: 0,
      summersOn: false,
      otherSummersEarliest: null,
      aimTerm: null,
      pendingRetakeCount: 0,
      unplacedCount: 0,
      busy: false,
      celebration: null,
      onDismissCelebration: () => {},
      onSelectTerm: () => {},
      onEnableSummers: () => {},
      onAimForTerm: () => {},
      onOpenTermLimits: () => {},
      termName: (id: string) => id,
      progressInfoAria: "info",
      progressInfoBody: "body",
      progressSummaryText: "summary",
    };

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const legacyHeroTh = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(TrailHero, { ...baseHeroProps, exemptionSummary: { credits: 6, fullTotalCredits: 129 } }),
    ));
    expect(legacyHeroTh).toContain("data-exemption-summary");
    expect(legacyHeroTh).toContain("หักยกเว้นหมวดวิชาแล้ว 6 นก. (จากหลักสูตร 129 นก.)");

    const currHeroTh = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(TrailHero, {
        ...baseHeroProps,
        credits: { total: 129, done: 96, thisTerm: 0, left: 33 },
        exemptionSummary: { credits: 6, fullTotalCredits: 129 },
      }),
    ));
    expect(currHeroTh).toContain("รวมยกเว้นหมวดวิชาแล้ว 6 นก.");

    const view: any = {
      programme: { id: "law", name_th: "นิติศาสตร์", name_en: "Law", campus: "central", totalCredits: 129, cohort: { entryFrom: 2565 }, sources: [] },
      tracks: [],
      trackId: null,
      cohortSupported: true,
      entryYear: 2569,
      entryTerm: "1",
      selections: {},
      choices: [],
      approvals: [],
      approvalOptions: [],
      preferences: [],
      groups: [{
        id: "free",
        name_th: "วิชาเลือกเสรี",
        name_en: "Free electives",
        category: "FREE",
        kind: "pool",
        required: 6,
        earned: 6,
        exemptCredits: 6,
        complete: true,
        missingCodes: [],
        codes: [],
        allowed: [],
      }],
      courseMeta: {},
      notes: [],
      unallocatedPassed: [],
    };
    const progressTh = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CurriculumProgress, { view })));
    expect(progressTh).toContain("6/6");
    expect(progressTh).toContain("(ยกเว้น 6 นก.)");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const legacyHeroEn = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(TrailHero, { ...baseHeroProps, exemptionSummary: { credits: 6, fullTotalCredits: 129 } }),
    ));
    expect(legacyHeroEn).toContain("Deducted 6 cr. category exemptions (from 129 cr. degree)");
    const progressEn = renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CurriculumProgress, { view })));
    expect(progressEn).toContain("(6 cr. exempt)");
  });

  it("clarifies credit transfer path in onboard.historyHint and PassedPicker subtitle (TH & EN)", () => {
    const i18nSrc = read("client/src/i18n.tsx");
    const hintMatches = [...i18nSrc.matchAll(/"onboard\.historyHint":\s*"([^"]+)"/g)];
    expect(hintMatches).toHaveLength(2);
    for (const [, text] of hintMatches) expect(text).not.toContain("Termtrail");
    expect(hintMatches[0][1]).toContain("เริ่มใช้งาน");
    expect(hintMatches[0][1]).toContain("เทียบโอนหน่วยกิต");
    expect(hintMatches[1][1]).toContain("Get started");
    expect(hintMatches[1][1]).toContain("Credit transfers");

    const pickerSrc = read("client/src/components/PassedPicker.tsx");
    expect(pickerSrc).toContain("เส้นทาง → เทียบโอนหน่วยกิต");
    expect(pickerSrc).toContain("Trail → Credit transfers");
  });

  it("clarifies in CreditTransfersCard InfoTip that preliminary transfers can be logged for planning before RU paperwork (TH & EN)", async () => {
    const src = read("client/src/components/CreditTransfersCard.tsx");
    expect(src).toContain("วางแผนล่วงหน้า");
    expect(src).toContain("แก้ไข/ลบทีหลังได้");
    expect(src).toContain("ยื่นเรื่องเทียบโอนจริงกับทางมหาวิทยาลัย");
    expect(src).toContain("plan ahead before RU paperwork is finalized");
    expect(src).toContain("edit or remove them later");
    expect(src).toContain("official transfer requests still must be submitted with RU");

    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { default: CreditTransfersCard } = await import(
      new URL("../../client/src/components/CreditTransfersCard.tsx", import.meta.url).href
    );

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const thHtml = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(CreditTransfersCard, { openSignal: 0 })),
    );
    expect(thHtml).toContain('aria-label="วิธีใช้การเทียบโอนและย้ายคณะ"');

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const enHtml = renderToStaticMarkup(
      createElement(LanguageProvider, null, createElement(CreditTransfersCard, { openSignal: 0 })),
    );
    expect(enHtml).toContain('aria-label="About credit transfers and faculty changes"');
  });
});
