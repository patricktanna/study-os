import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";

let db: DB;

beforeAll(() => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
});

afterAll(() => {
  db?.close();
});

describe("Faculty of Political Science Term 2/2569 schedule updates (migration 103)", () => {
  const closedCodes = ["POL4114", "POL4229", "POL4267", "POL4382"];
  const addedCodes = [
    "POL2128", "POL3174", "POL3317", "POL4131", "POL4182",
    "POL4183", "POL4185", "POL4253", "POL4319", "POL4351",
  ];

  it("removes closed Political Science courses from Term 2/69", () => {
    const offerings = db
      .prepare(`SELECT course_code FROM term_offerings WHERE term_id = '2/69' AND course_code IN (${closedCodes.map(() => "?").join(",")})`)
      .all(...closedCodes);
    expect(offerings).toEqual([]);
  });

  it("adds all 10 newly opened Political Science courses with classes and faculty-arranged exam notes", () => {
    const rows = db
      .prepare(
        `SELECT course_code, sessions, teachers, exam_date, exam_note
         FROM term_offerings
         WHERE term_id = '2/69' AND course_code IN (${addedCodes.map(() => "?").join(",")})
         ORDER BY course_code`,
      )
      .all(...addedCodes) as Array<{
        course_code: string;
        sessions: string;
        teachers: string;
        exam_date: string | null;
        exam_note: string | null;
      }>;

    expect(rows.map((r) => r.course_code)).toEqual(addedCodes);
    const pol2128 = rows.find((r) => r.course_code === "POL2128")!;
    expect(pol2128.teachers).toBe("อ.จันจิรา");
    expect(pol2128.exam_date).toBeNull();
    expect(pol2128.exam_note).toContain("คณะจัดสอบเอง");
    expect(pol2128.exam_note).toContain("23 มี.ค. 2570");
    expect(JSON.parse(pol2128.sessions)).toEqual([
      { kind: "", text: "TH 0930-1120", weekday: 4, start: "09:30", end: "11:20", room: "SB512" },
    ]);

    const sessions = db
      .prepare(`SELECT course_code, weekday, start_time, end_time, room FROM class_sessions WHERE term_id = '2/69' AND course_code = 'POL2128'`)
      .all();
    expect(sessions).toEqual([
      { course_code: "POL2128", weekday: 4, start_time: "09:30", end_time: "11:20", room: "SB512" },
    ]);
  });
});
