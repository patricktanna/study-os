import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

describe("TermCourses exam-date filter", () => {
  it("filters unpicked options by examFrom and excludedDates while keeping picked and pending-retake courses visible", async () => {
    const {
      hasActiveExamDateFilter,
      isExamDateWithinFilter,
      optionMatchesExamDateFilter,
    } = await import(new URL("../../client/src/coursePickerDraft.ts", import.meta.url).href);

    const empty = { examFrom: "", excludedDates: new Set<string>() };
    expect(hasActiveExamDateFilter(empty)).toBe(false);

    const beforeMar16 = { code: "LAW1101", exam_date: "2027-03-10" };
    const onMar16 = { code: "LAW1102", exam_date: "2027-03-16" };
    const onMar18 = { code: "LAW1103", exam_date: "2027-03-18" };
    const undated = { code: "LAW4000", exam_date: null };
    const noSelection = { picked: new Set<string>(), pendingRetakes: new Set<string>() };

    // Inactive filter keeps all options
    for (const opt of [beforeMar16, onMar16, onMar18, undated]) {
      expect(optionMatchesExamDateFilter(opt, empty, noSelection)).toBe(true);
    }

    // Earliest exam date ("สอบตั้งแต่ 2027-03-16")
    const fromMar16 = { examFrom: "2027-03-16", excludedDates: new Set<string>() };
    expect(hasActiveExamDateFilter(fromMar16)).toBe(true);
    expect(optionMatchesExamDateFilter(beforeMar16, fromMar16, noSelection)).toBe(false);
    expect(optionMatchesExamDateFilter(undated, fromMar16, noSelection)).toBe(false);
    expect(optionMatchesExamDateFilter(onMar16, fromMar16, noSelection)).toBe(true);
    expect(optionMatchesExamDateFilter(onMar18, fromMar16, noSelection)).toBe(true);

    // Exclude specific dates only keeps undated and non-excluded dates
    const excludeOnly = { examFrom: "", excludedDates: new Set(["2027-03-16"]) };
    expect(hasActiveExamDateFilter(excludeOnly)).toBe(true);
    expect(optionMatchesExamDateFilter(onMar16, excludeOnly, noSelection)).toBe(false);
    expect(optionMatchesExamDateFilter(beforeMar16, excludeOnly, noSelection)).toBe(true);
    expect(optionMatchesExamDateFilter(undated, excludeOnly, noSelection)).toBe(true);

    // Combined examFrom + excludedDates
    const combined = { examFrom: "2027-03-16", excludedDates: new Set(["2027-03-18"]) };
    expect(optionMatchesExamDateFilter(beforeMar16, combined, noSelection)).toBe(false);
    expect(optionMatchesExamDateFilter(onMar16, combined, noSelection)).toBe(true);
    expect(optionMatchesExamDateFilter(onMar18, combined, noSelection)).toBe(false);

    // Already-picked and pending-retake courses remain visible so students can still untick/manage them,
    // while isExamDateWithinFilter reports whether their date is outside the filter.
    expect(
      optionMatchesExamDateFilter(beforeMar16, combined, {
        picked: new Set(["LAW1101"]),
        pendingRetakes: new Set(),
      }),
    ).toBe(true);
    expect(
      optionMatchesExamDateFilter(onMar18, combined, {
        picked: new Set(),
        pendingRetakes: new Set(["LAW1103"]),
      }),
    ).toBe(true);
    expect(isExamDateWithinFilter(beforeMar16.exam_date, combined)).toBe(false);
    expect(isExamDateWithinFilter(onMar16.exam_date, combined)).toBe(true);
  });

  it("identifies and unticks picked courses outside the active exam-date filter without altering pending retakes", async () => {
    const {
      pickedCoursesOutsideExamDateFilter,
      untickPickedOutsideExamDateFilter,
    } = await import(new URL("../../client/src/coursePickerDraft.ts", import.meta.url).href);

    const options = [
      { code: "RAM1111", exam_date: "2027-03-10" },
      { code: "LAW1102", exam_date: "2027-03-16" },
      { code: "LAW1103", exam_date: "2027-03-18" },
      { code: "LAW4000", exam_date: null },
    ];
    const empty = { examFrom: "", excludedDates: new Set<string>() };
    const picked = new Set(["RAM1111", "LAW1102", "LAW4000"]);

    expect(pickedCoursesOutsideExamDateFilter(options, empty, picked)).toEqual([]);
    expect([...untickPickedOutsideExamDateFilter(picked, options, empty)]).toEqual([
      "RAM1111",
      "LAW1102",
      "LAW4000",
    ]);

    const filter = { examFrom: "2027-03-16", excludedDates: new Set(["2027-03-18"]) };
    const outside = pickedCoursesOutsideExamDateFilter(options, filter, picked) as { code: string }[];
    expect(outside.map((o) => o.code)).toEqual(["RAM1111", "LAW4000"]);

    // LAW1103 is a pending retake (not in picked) and stays unaffected; LAW1102 stays ticked.
    const nextPicked = untickPickedOutsideExamDateFilter(picked, options, filter);
    expect([...nextPicked]).toEqual(["LAW1102"]);
    expect(pickedCoursesOutsideExamDateFilter(options, filter, nextPicked)).toEqual([]);
  });

  it("formats compact chip dates in Thai Buddhist and English calendars", async () => {
    const { formatShortDate } = await import(new URL("../../client/src/format.ts", import.meta.url).href);
    expect(formatShortDate("2027-03-16", "th")).toBe("16 มี.ค.");
    expect(formatShortDate("2027-03-16", "en")).toBe("16 Mar");
  });

  it("maintains TH/EN i18n parity and wires the exam-date filter UI in TermCourses.tsx", () => {
    const i18n = read("client/src/i18n.tsx");
    const keys = [
      "tc.examDateFilter",
      "tc.examDateFromChip",
      "tc.examDateExcludedChip",
      "tc.examDateFromLabel",
      "tc.examDateAny",
      "tc.examDateExcludeLabel",
      "tc.examDateReset",
      "tc.examDateResetShort",
      "tc.examDateInfoAria",
      "tc.examDateInfoBody",
      "tc.examDateOutsideBadge",
      "tc.examDateHiddenHint",
      "tc.examDateOutsidePickedHint",
      "tc.examDateOutsideUntickAll",
      "tc.examDateOutsideUntickedDone",
    ];
    for (const key of keys) {
      const matches = [...i18n.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"([^"]+)"`, "g"))];
      expect(matches, key).toHaveLength(2);
      for (const [, value] of matches) {
        expect(value).not.toContain("Termtrail");
      }
    }

    const src = read("client/src/components/TermCourses.tsx");
    expect(src).toContain("optionMatchesExamDateFilter");
    expect(src).toContain("isExamDateWithinFilter");
    expect(src).toContain("pickedCoursesOutsideExamDateFilter");
    expect(src).toContain("untickPickedOutsideExamDateFilter");
    expect(src).toContain("data-exam-date-filter-toggle");
    expect(src).toContain("data-exam-date-filter-reset");
    expect(src).toContain("data-exam-date-filter-panel");
    expect(src).toContain("data-exam-date-from-select");
    expect(src).toContain("data-exam-date-chip=");
    expect(src).toContain("data-exam-outside-badge");
    expect(src).toContain("data-exam-outside-picked-notice");
    expect(src).toContain("data-exam-outside-untick-all");
    expect(src).toContain("data-exam-outside-unticked-feedback");
    expect(src).toContain("[query, onlyPicked, readinessFilter, showPassed, examFrom, excludedExamDates]");
  });
});
