import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Load the client's pure helpers without expanding the server TypeScript project.
type Course = { code: string; name_th: string; name_en: string | null; credits: number | null; recommended?: boolean };
type RecordEntry = { code: string; term: string | null };
type Term = { id: string; academicYear: number; term: "1" | "2" | "S" };
const path = new URL("../../client/src/passedHistory.ts", import.meta.url).href;
const history = await import(path) as {
  findHistoryCourses: (courses: Course[], query: string, picked: ReadonlySet<string>) => Course[];
  addHistoryCourse: (records: RecordEntry[], code: string, term: string | null) => RecordEntry[];
  historySignature: (records: RecordEntry[]) => string;
  historyCredits: (records: RecordEntry[], courses: ReadonlyMap<string, Course>) => { credits: number; unknown: number };
  groupHistory: (records: RecordEntry[]) => { term: string | null; records: RecordEntry[] }[];
  historyTermLabel: (term: string | null, lang: string) => string;
  termsForHistoryEdit: (terms: Term[], currentTerm: string, original: RecordEntry[], codes?: string[]) => Term[];
  summarizeLockedPasses: (
    entries: readonly { code: string; term_id: string }[],
    currentTerm: string,
    courses: ReadonlyMap<string, Course>,
    lang: "th" | "en",
  ) => {
    records: RecordEntry[];
    credits: number;
    unknown: number;
    allCurrent: boolean;
    groupTitle: string;
    groupSubtitle: string;
    footerHint: string;
  } | null;
};

const courses: Course[] = [
  { code: "ACC1101", name_th: "การบัญชีขั้นต้น", name_en: "Principles of Accounting", credits: 3 },
  { code: "LAW1101", name_th: "หลักกฎหมายมหาชน", name_en: "Principles of Public Law", credits: 3 },
  { code: "PHY1103", name_th: "ปฏิบัติการฟิสิกส์ 1", name_en: "Physics Laboratory I", credits: 1, recommended: true },
  { code: "COS3110", name_th: "การฝึกงาน", name_en: "Practical Training", credits: 0, recommended: true },
  { code: "OLD1000", name_th: "วิชาเดิม", name_en: null, credits: null },
];
const byCode = new Map(courses.map(course => [course.code, course]));
const terms: Term[] = [
  { id: "1/61", academicYear: 2561, term: "1" },
  { id: "1/62", academicYear: 2562, term: "1" },
  { id: "1/64", academicYear: 2564, term: "1" },
  { id: "1/65", academicYear: 2565, term: "1" },
  { id: "2/68", academicYear: 2568, term: "2" },
  { id: "S/68", academicYear: 2568, term: "S" },
  { id: "1/69", academicYear: 2569, term: "1" },
  { id: "2/69", academicYear: 2569, term: "2" },
  { id: "S/69", academicYear: 2569, term: "S" },
];

describe("past-course search and draft", () => {
  it("finds an outside-programme code with spaces or full-width characters, and searches both names", () => {
    for (const query of ["law 1101", " law\t1101 ", "ｌａｗ　１１０１", "กฎหมายมหาชน", "PUBLIC law"]) {
      expect(history.findHistoryCourses(courses, query, new Set()).map(course => course.code)).toEqual(["LAW1101"]);
    }
    expect(history.findHistoryCourses(courses, "", new Set()).slice(0, 2).map(course => course.code)).toEqual(["COS3110", "PHY1103"]);
  });

  it("keeps an already-added course searchable and never silently moves it on another add", () => {
    const original: RecordEntry[] = [{ code: "LAW1101", term: "1/65" }];
    const result = history.addHistoryCourse(original, "law 1101", "S/68");
    expect(result).toEqual(original);
    expect(history.findHistoryCourses(courses, "LAW 1101", new Set(["LAW1101"]))[0].code).toBe("LAW1101");
    expect(history.addHistoryCourse(result, "PHY 1103", null)).toEqual([...original, { code: "PHY1103", term: null }]);
  });

  it("counts actual one-credit and zero-credit courses without inventing unknown credits", () => {
    expect(history.historyCredits([
      { code: "LAW1101", term: "1/65" }, { code: "PHY1103", term: "1/65" },
      { code: "COS3110", term: null }, { code: "OLD1000", term: null }, { code: "MISSING", term: null },
    ], byCode)).toEqual({ credits: 4, unknown: 2 });
  });

  it("detects a moved term or removal as unsaved, while reordering and undoing a removal restore the same history", () => {
    const original: RecordEntry[] = [{ code: "LAW1101", term: "1/65" }, { code: "COS3110", term: null }];
    const signature = history.historySignature(original);
    expect(history.historySignature([...original].reverse())).toBe(signature);
    expect(history.historySignature([{ code: "LAW1101", term: "S/68" }, original[1]])).not.toBe(signature);
    const removed = original.filter(record => record.code !== "LAW1101");
    expect(history.historySignature(removed)).not.toBe(signature);
    expect(history.historySignature(history.addHistoryCourse(removed, "LAW1101", "1/65"))).toBe(signature);
  });
});

describe("past academic terms", () => {
  it("groups undated courses visibly and keeps summer in its academic year", () => {
    const groups = history.groupHistory([
      { code: "LAW1101", term: "2/68" }, { code: "PHY1103", term: "S/68" },
      { code: "COS3110", term: null }, { code: "ACC1101", term: "1/69" },
    ]);
    expect(groups.map(group => group.term)).toEqual([null, "1/69", "S/68", "2/68"]);
    expect(history.historyTermLabel("S/68", "en")).toBe("Summer · 2568");
    expect(history.historyTermLabel("1/65", "th")).toBe("ภาค 1 · 2565");
    expect(history.historyTermLabel(null, "en")).toBe("Term not recorded");
  });

  it("offers only past terms for new courses, including pre-entry history within the eight-year window", () => {
    expect(history.termsForHistoryEdit(terms, "2/69", []).map(term => term.id)).toEqual(["1/62", "1/64", "1/65", "2/68", "S/68", "1/69"]);
  });

  it("retains an older term only for its own saved courses, never as a shortcut for another course", () => {
    const original: RecordEntry[] = [{ code: "LAW1101", term: "1/61" }, { code: "PHY1103", term: null }];
    expect(history.termsForHistoryEdit(terms, "2/69", original, ["LAW1101"]).map(term => term.id)).toContain("1/61");
    expect(history.termsForHistoryEdit(terms, "2/69", original, ["PHY1103"]).map(term => term.id)).not.toContain("1/61");
    expect(history.termsForHistoryEdit(terms, "2/69", original, ["LAW1101", "PHY1103"]).map(term => term.id)).not.toContain("1/61");
  });

  it("surfaces RAM/GE courses when searching by prefix and guides students in PassedPicker", () => {
    const withRam: Course[] = [
      ...courses,
      { code: "RAM1101", name_th: "ภาษาไทยเพื่อการสื่อสาร", name_en: "Thai for Communication", credits: 3, recommended: false },
      { code: "RAM1111", name_th: "ภาษาอังกฤษในชีวิตประจำวัน", name_en: "English in Everyday Life", credits: 3, recommended: true },
    ];
    expect(history.findHistoryCourses(withRam, "ram", new Set()).map(course => course.code)).toEqual(["RAM1101", "RAM1111"]);

    const pickerSrc = readFileSync(new URL("../../client/src/components/PassedPicker.tsx", import.meta.url), "utf8");
    expect(pickerSrc).toContain("RAM 1101, LAW 1101");
    expect(pickerSrc).toContain("พิมพ์รหัสนำหน้า เช่น RAM");
    expect(pickerSrc).toContain("type a prefix like RAM");
  });

  it("summarizes locked current/later-term passes for PassedPicker review list and footer hint (TH & EN)", () => {
    const extraCourses = new Map(byCode);
    extraCourses.set("RAM1131", { code: "RAM1131", name_th: "ทักษะการเข้าใจดิจิทัล", name_en: "Digital Literacy", credits: 3 });

    expect(history.summarizeLockedPasses([], "2/69", extraCourses, "th")).toBeNull();

    const currentOnlyTh = history.summarizeLockedPasses([{ code: "RAM1131", term_id: "2/69" }], "2/69", extraCourses, "th");
    expect(currentOnlyTh).not.toBeNull();
    expect(currentOnlyTh!.allCurrent).toBe(true);
    expect(currentOnlyTh!.credits).toBe(3);
    expect(currentOnlyTh!.groupTitle).toBe("ผ่านในเทอมนี้ (2/69)");
    expect(currentOnlyTh!.groupSubtitle).toContain("1 วิชา · 3 หน่วยกิต");
    expect(currentOnlyTh!.groupSubtitle).toContain("ปริญญา → เกรด → ผลการเรียน");
    expect(currentOnlyTh!.footerHint).toContain("และอีก 1 วิชา (3 หน่วยกิต) ที่ทำเครื่องหมายผ่านในเทอมนี้ (2/69)");
    expect(currentOnlyTh!.footerHint).toContain("ปริญญา → เกรด → ผลการเรียน");

    const currentOnlyEn = history.summarizeLockedPasses([{ code: "RAM1131", term_id: "2/69" }], "2/69", extraCourses, "en");
    expect(currentOnlyEn!.groupTitle).toBe("Passed this term (2/69)");
    expect(currentOnlyEn!.footerHint).toContain("Plus 1 course (3 credits) marked passed in this term (2/69)");
    expect(currentOnlyEn!.footerHint).toContain("Degree → Grades → Results");

    const mixed = history.summarizeLockedPasses(
      [{ code: "ACC1101", term_id: "2/69" }, { code: "LAW1101", term_id: "1/70" }],
      "2/69",
      extraCourses,
      "th",
    );
    expect(mixed!.allCurrent).toBe(false);
    expect(mixed!.records.map(r => r.code)).toEqual(["LAW1101", "ACC1101"]);
    expect(mixed!.credits).toBe(6);
    expect(mixed!.groupTitle).toBe("ผ่านในเทอมนี้หรือเทอมถัดไป");
    expect(mixed!.footerHint).toContain("และอีก 2 วิชา (6 หน่วยกิต)");

    const pickerSrc = readFileSync(new URL("../../client/src/components/PassedPicker.tsx", import.meta.url), "utf8");
    expect(pickerSrc).toContain("summarizeLockedPasses(");
    expect(pickerSrc).toContain("data-locked-passes");
    expect(pickerSrc).toContain("data-passed-locked-hint");
  });
});
