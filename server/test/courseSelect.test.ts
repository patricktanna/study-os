import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { setSetting } from "../src/api.js";
import { createNotesRouter } from "../src/notes.js";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

afterEach(() => vi.unstubAllGlobals());

describe("courseSelect filter & label helpers", () => {
  it("matches course codes ignoring spaces, hyphens, and case, and supports Thai/English names", async () => {
    const { filterCourseOptions, normalizeCourseQueryCode, courseSelectLabel } = await import(
      new URL("../../client/src/courseSelect.ts", import.meta.url).href
    );
    const courses = [
      { code: "ACC1101", name_th: "การบัญชีขั้นต้น", name_en: "Principles of Accounting" },
      { code: "LAW1102", name_th: "กฎหมายแพ่ง", name_en: "Civil Law" },
      { code: "RAM1211", name_th: "ศาสตร์แห่งความคิด", name_en: "Science of Thinking" },
      { code: "THA1001", name_th: "ลักษณะและการใช้ภาษาไทย", name_en: "Thai Usage" },
    ];

    expect(normalizeCourseQueryCode(" ram 1211 ")).toBe("RAM1211");
    expect(normalizeCourseQueryCode("ram-1211")).toBe("RAM1211");

    expect(filterCourseOptions(courses, "ram 1211").map((c: { code: string }) => c.code)).toEqual(["RAM1211"]);
    expect(filterCourseOptions(courses, "RAM-1211").map((c: { code: string }) => c.code)).toEqual(["RAM1211"]);
    expect(filterCourseOptions(courses, "ภาษาไทย").map((c: { code: string }) => c.code)).toEqual(["THA1001"]);
    expect(filterCourseOptions(courses, "principles accounting").map((c: { code: string }) => c.code)).toEqual(["ACC1101"]);

    expect(courseSelectLabel(courses[2], "th")).toBe("RAM1211 ศาสตร์แห่งความคิด");
    expect(courseSelectLabel(courses[2], "en")).toBe("RAM1211 Science of Thinking");
    expect(courseSelectLabel({ code: "LAW1102", name_th: "LAW1102", name_en: null }, "th")).toBe("LAW1102");
  });

  it("prioritizes current-term courses when browsing and ranks exact/prefix code matches first", async () => {
    const { filterCourseOptions } = await import(
      new URL("../../client/src/courseSelect.ts", import.meta.url).href
    );
    const courses = [
      { code: "ACC1101", name_th: "บัญชี", name_en: "Accounting" },
      { code: "LAW2101", name_th: "กฎหมายอาญา", name_en: "Criminal Law" },
      { code: "POL1101", name_th: "รัฐศาสตร์", name_en: "Political Science" },
      { code: "RAM1211", name_th: "ศาสตร์แห่งความคิด", name_en: "Thinking" },
      { code: "RAM2211", name_th: "วิถีไทย", name_en: "Thai Way" },
    ];
    const current = new Set(["RAM2211", "LAW2101"]);

    expect(filterCourseOptions(courses, "", current).map((c: { code: string }) => c.code)).toEqual([
      "LAW2101",
      "RAM2211",
      "ACC1101",
      "POL1101",
      "RAM1211",
    ]);

    expect(filterCourseOptions(courses, "11", current).map((c: { code: string }) => c.code)).toEqual([
      "RAM2211",
      "ACC1101",
      "POL1101",
      "RAM1211",
    ]);

    expect(filterCourseOptions(courses, "RAM", current).map((c: { code: string }) => c.code)).toEqual([
      "RAM2211",
      "RAM1211",
    ]);
  });
});

describe("CourseSelect UI, i18n parity, and screen wiring", () => {
  it("renders accessible combobox with >=44px tap targets and clear/toggle buttons (TH & EN)", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { CourseSelect } = await import(new URL("../../client/src/components/CourseSelect.tsx", import.meta.url).href);

    const courses = [
      { code: "POL1101", name_th: "รัฐศาสตร์ทั่วไป", name_en: "General Political Science" },
      { code: "RAM1211", name_th: "ศาสตร์แห่งความคิด", name_en: "Science of Thinking" },
    ];

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const unselected = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(CourseSelect, {
        ariaLabel: "วิชา",
        courses,
        value: "",
        onChange: () => {},
        placeholder: "— เลือกวิชา —",
      }),
    ));
    expect(unselected).toContain('role="combobox"');
    expect(unselected).toContain("min-h-11");
    expect(unselected).toContain("— เลือกวิชา —");
    expect(unselected).toContain("แสดงรายการวิชา");
    expect(unselected).not.toContain("ล้างวิชาที่เลือก");

    const selected = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(CourseSelect, {
        ariaLabel: "วิชา",
        courses,
        value: "RAM1211",
        onChange: () => {},
      }),
    ));
    expect(selected).toContain("RAM1211 ศาสตร์แห่งความคิด");
    expect(selected).toContain("ล้างวิชาที่เลือก");
    expect(selected).toContain("w-11 h-11");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const noClearEn = renderToStaticMarkup(createElement(
      LanguageProvider,
      null,
      createElement(CourseSelect, {
        ariaLabel: "Course",
        courses,
        value: "RAM1211",
        allowClear: false,
        onChange: () => {},
      }),
    ));
    expect(noClearEn).toContain("RAM1211 Science of Thinking");
    expect(noClearEn).not.toContain("Clear selected course");
  });

  it("wires CourseSelect across UploadForm, Notes, Quiz, LectureQuizzes, Reminders, and Progress", () => {
    for (const file of [
      "client/src/screens/Library.tsx",
      "client/src/screens/Notes.tsx",
      "client/src/screens/Quiz.tsx",
      "client/src/components/LectureQuizzes.tsx",
      "client/src/components/Reminders.tsx",
      "client/src/screens/Progress.tsx",
    ]) {
      expect(read(file), file).toContain("<CourseSelect");
    }
  });

  it("keeps Thai and English i18n parity for courseSelect keys", () => {
    const src = read("client/src/i18n.tsx");
    for (const key of [
      "courseSelect.searchPlaceholder",
      "courseSelect.clear",
      "courseSelect.toggle",
      "courseSelect.thisTerm",
      "courseSelect.allCourses",
      "courseSelect.noMatch",
      "courseSelect.showingPartial",
      "courseSelect.showAll",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
  });
});

describe("GET /api/courses currentCodes", () => {
  let db: DB, server: Server, base = "";

  beforeAll(async () => {
    db = openDb(":memory:");
    seedDatabase(db, { reset: false });
    setSetting(db, "current_term_id", "2/69");

    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      (req as unknown as { user: { id: string } }).user = { id: String(req.headers["x-user"] ?? "") };
      next();
    });
    app.use("/api", createNotesRouter(db));

    server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  });

  afterAll(() => {
    server?.close();
    db?.close();
  });

  it("returns current-term plan_items in currentCodes without disturbing alphabetical courses order", async () => {
    const user = findOrCreateUser(db, { email: "course-select-current@test" });
    db.prepare(
      "UPDATE user_profiles SET university_id = 'ru', program_id = 'law', entry_year = '69', onboarded = 1 WHERE user_id = ?",
    ).run(user);
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'LAW1102')").run(user);
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '1/70', 'RAM1101')").run(user);

    const res = await fetch(`${base}/courses`, { headers: { "x-user": user } });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { courses: { code: string }[]; currentCodes: string[] };
    expect(body.currentCodes).toEqual(["LAW1102"]);
    const codes = body.courses.map((c) => c.code);
    expect(codes).toEqual([...codes].sort((a, b) => a.localeCompare(b)));
  });
});
