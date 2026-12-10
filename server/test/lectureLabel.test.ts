import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lectureLabel, lectureLabelContext, lectureParts, partitionLectures, TERM_BASE } from "../../client/src/lectureLabel.js";
import { TERM_BASE as SERVER_BASE } from "../src/importOnDemandLectures.js";

const t = (key: string, vars?: Record<string, string | number>) => `${key}:${JSON.stringify(vars)}`;

describe("lecture labels", () => {
  it("keeps plain numbers and labels this term's range by section", () => {
    expect(TERM_BASE).toBe(SERVER_BASE);
    expect(lectureParts(3)).toBeNull();
    expect(lectureLabel(t, 3)).toBe('lib.lectureNo:{"n":3}');
    expect(lectureLabel(t, 102)).toBe('lib.lectureNoTerm:{"n":2}');
    expect(lectureLabel(t, 201)).toBe('lib.lectureNoTermSection:{"n":1,"s":2}');
  });

  it("distinguishes previous term and explicitly labels section 1 when multiple sections exist", () => {
    const singleSectionCtx = lectureLabelContext([1, 2, 101, 102]);
    expect(singleSectionCtx).toEqual({ multiSection: false, hasCurrentTerm: true });
    expect(lectureLabel(t, 1, singleSectionCtx)).toBe('lib.lectureNoPrevious:{"n":1}');
    expect(lectureLabel(t, 101, singleSectionCtx)).toBe('lib.lectureNoTerm:{"n":1}');

    const multiSectionCtx = lectureLabelContext([1, 101, 102, 201]);
    expect(multiSectionCtx).toEqual({ multiSection: true, hasCurrentTerm: true });
    expect(lectureLabel(t, 1, multiSectionCtx)).toBe('lib.lectureNoPrevious:{"n":1}');
    expect(lectureLabel(t, 101, multiSectionCtx)).toBe('lib.lectureNoTermSection:{"n":1,"s":1}');
    expect(lectureLabel(t, 201, multiSectionCtx)).toBe('lib.lectureNoTermSection:{"n":1,"s":2}');
  });

  it("partitions current-term lectures ahead of previous-term lectures", () => {
    const rows = [{ no: 1 }, { no: 2 }, { no: 101 }, { no: 102 }, { no: 201 }];
    const { currentTerm, previousTerm } = partitionLectures(rows);
    expect(currentTerm.map((r) => r.no)).toEqual([101, 102, 201]);
    expect(previousTerm.map((r) => r.no)).toEqual([1, 2]);
  });

  it("defines Thai and English i18n keys and wires them in Library.tsx", () => {
    const i18n = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    for (const key of [
      "lib.lectureNoPrevious",
      "lib.currentTermLectures",
      "lib.previousTermLectures",
      "lib.termLecturesInfoAria",
      "lib.termLecturesInfoBody",
    ]) {
      const matches = [...i18n.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
    const lib = readFileSync(new URL("../../client/src/screens/Library.tsx", import.meta.url), "utf8");
    expect(lib).toContain("lectureLabelContext");
    expect(lib).toContain("partitionLectures");
    expect(lib).toContain('t("lib.currentTermLectures")');
    expect(lib).toContain('t("lib.previousTermLectures")');
    expect(lib).toContain('t("lib.termLecturesInfoBody")');
  });
});
