import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("StudyPlan multi-day & date-range days off", () => {
  it("keeps Thai and English i18n parity for all multi-day and date-range keys", () => {
    const src = read("client/src/i18n.tsx");
    for (const key of [
      "sp.multiDayToggle",
      "sp.multiDayHide",
      "sp.rangeTitle",
      "sp.rangeStart",
      "sp.rangeEnd",
      "sp.addRange",
      "sp.addRangeOne",
      "sp.addRangeCount",
      "sp.rangeInvalidOrder",
      "sp.rangeTooLong",
      "sp.multiPickTitle",
      "sp.multiPickSelectedOne",
      "sp.multiPickSelected",
      "sp.multiPickSave",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
  });

  it("expands inclusive date ranges, merges/deduplicates blocked dates, and builds Monday-first month grids", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const {
      expandDateRange,
      mergeBlockedDates,
      shiftMonthISO,
      monthGridDays,
    } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    expect(expandDateRange("2026-12-28", "2026-12-28")).toEqual({
      dates: ["2026-12-28"],
      tooLong: false,
      invalidOrder: false,
    });

    expect(expandDateRange("2026-12-30", "2027-01-02")).toEqual({
      dates: ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"],
      tooLong: false,
      invalidOrder: false,
    });

    expect(expandDateRange("2026-12-30", "2026-12-28")).toEqual({
      dates: [],
      tooLong: false,
      invalidOrder: true,
    });

    expect(expandDateRange("2026-01-01", "2026-06-01")).toEqual({
      dates: [],
      tooLong: true,
      invalidOrder: false,
    });

    expect(expandDateRange("2026-02-30", "2026-03-02")).toEqual({
      dates: [],
      tooLong: false,
      invalidOrder: false,
    });

    expect(
      mergeBlockedDates(
        ["2026-12-31", "2026-12-20"],
        ["2026-12-20", "2026-12-21", "bad-date"],
      ),
    ).toEqual(["2026-12-20", "2026-12-21", "2026-12-31"]);

    expect(shiftMonthISO("2026-12", 1)).toBe("2027-01");
    expect(shiftMonthISO("2027-01", -1)).toBe("2026-12");

    // 2026-12-01 is a Tuesday -> 1 leading null (Monday), 31 days, 3 trailing nulls -> 35 cells.
    const dec2026 = monthGridDays("2026-12");
    expect(dec2026).toHaveLength(35);
    expect(dec2026[0]).toBeNull();
    expect(dec2026[1]).toBe("2026-12-01");
    expect(dec2026[31]).toBe("2026-12-31");
    expect(dec2026[34]).toBeNull();
  });

  it("renders DaysOffPicker with multi-day toggle and existing chips in Thai and English, wired into StudyPlanSetup", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { DaysOffPicker } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlTh = renderToStaticMarkup(
      createElement(
        LanguageProvider,
        null,
        createElement(DaysOffPicker, {
          blockedDates: ["2026-12-25", "2026-12-26"],
          onSave: () => {},
        }),
      ),
    );
    expect(htmlTh).toContain("วันหยุดอ่าน (ไม่จัดงานในวันนี้)");
    expect(htmlTh).toContain("เลือกหลายวัน / ช่วงวัน");
    expect(htmlTh).toContain("data-multi-day-off-toggle");
    expect(htmlTh).toContain("25 ธ.ค. 2569");
    expect(htmlTh).toContain("26 ธ.ค. 2569");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlEn = renderToStaticMarkup(
      createElement(
        LanguageProvider,
        null,
        createElement(DaysOffPicker, {
          blockedDates: ["2026-12-25"],
          onSave: () => {},
        }),
      ),
    );
    expect(htmlEn).toContain("Days off (nothing planned)");
    expect(htmlEn).toContain("Select multiple days / range");
    expect(htmlEn).toContain("25 Dec 2026");

    const studyPlanSrc = read("client/src/screens/StudyPlan.tsx");
    expect(studyPlanSrc).toContain("<DaysOffPicker blockedDates={blockedDates} saving={saving} onSave={saveDaysOff} />");
  });
});
