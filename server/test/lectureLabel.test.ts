import { describe, expect, it } from "vitest";
import { lectureLabel, lectureParts, TERM_BASE } from "../../client/src/lectureLabel.js";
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
});
