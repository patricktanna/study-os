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
    expect(matches[1][1]).toContain("Credit transfers & category exemptions");
    expect(matches[1][1]).toContain("Courses already passed");
  });
});
