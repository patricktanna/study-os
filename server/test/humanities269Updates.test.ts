import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { facultyArrangedExams, termExams, weekClasses } from "../src/api.js";
import { findOrCreateUser } from "../src/auth.js";

let db: DB;

beforeAll(() => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
});

afterAll(() => {
  db?.close();
});

describe("Faculty of Humanities Term 2/2569 schedule updates (migration 116)", () => {
  const closedCodes = [
    "BDS3306", "CHI3303", "GER4203", "GRK3302", "GRK4401", "HIS3501",
    "PHI1007", "PHI2007", "PHI2206", "PHI3109", "PHI3403", "SPN3783", "SPN4701",
  ];

  const addedCodes = [
    "ARA3303", "ARA4202", "BDS2304", "BDS4101", "BDS4103", "BDS4202",
    "CHI2102", "CHI3112", "GRK2301", "GRK4301", "HIN1001", "HIS3500",
    "JPN3202", "JPN4306", "LIS3232", "LIS3233", "LIS3235", "LIS3240",
    "MMR3201", "OLC2312", "OLC3101", "PHI2104", "PHI3102", "PHI3308",
    "PHI4102", "PHI4105", "PHI4303", "PHI4401", "PHI4404", "RAM1126",
    "SOC3074", "SPN2112", "SPN3904",
  ].sort();

  it("removes closed Humanities courses from Term 2/69 offerings, classes, and exams", () => {
    const marks = closedCodes.map(() => "?").join(",");
    expect(db.prepare(`SELECT course_code FROM term_offerings WHERE term_id = '2/69' AND course_code IN (${marks})`).all(...closedCodes)).toEqual([]);
    expect(db.prepare(`SELECT course_code FROM class_sessions WHERE term_id = '2/69' AND course_code IN (${marks})`).all(...closedCodes)).toEqual([]);
    expect(db.prepare(`SELECT course_code FROM exams WHERE term_id = '2/69' AND course_code IN (${marks})`).all(...closedCodes)).toEqual([]);
  });

  it("adds HIS3500 and all newly opened Humanities 2/69 courses with faculty-arranged exams", () => {
    const marks = addedCodes.map(() => "?").join(",");
    const rows = db
      .prepare(
        `SELECT course_code, sessions, teachers, exam_date, exam_slot, exam_note
         FROM term_offerings
         WHERE term_id = '2/69' AND course_code IN (${marks})
         ORDER BY course_code`,
      )
      .all(...addedCodes) as Array<{
        course_code: string;
        sessions: string;
        teachers: string | null;
        exam_date: string | null;
        exam_slot: string | null;
        exam_note: string | null;
      }>;

    expect(rows.map((r) => r.course_code)).toEqual(addedCodes);
    expect(rows.every((r) => r.exam_date === null && r.exam_slot === null && r.exam_note === "คณะจัดสอบเอง")).toBe(true);

    const his3500 = rows.find((r) => r.course_code === "HIS3500")!;
    expect(his3500.teachers).toBe("DR.THISSANA");
    expect(JSON.parse(his3500.sessions)).toEqual([
      { kind: "", text: "TH 1130-1320", weekday: 4, start: "11:30", end: "13:20", room: "HUB2411" },
    ]);

    const sessions = db
      .prepare("SELECT course_code, weekday, start_time, end_time, room, instructor FROM class_sessions WHERE term_id = '2/69' AND course_code = 'HIS3500'")
      .all();
    expect(sessions).toEqual([
      { course_code: "HIS3500", weekday: 4, start_time: "11:30", end_time: "13:20", room: "HUB2411", instructor: "DR.THISSANA" },
    ]);
  });

  it("updates HIS3300 time, HIS2202/HIS4005 lecturer, and OLC2112 exam arrangement", () => {
    const his3300 = db
      .prepare("SELECT weekday, start_time, end_time, room FROM class_sessions WHERE term_id = '2/69' AND course_code = 'HIS3300'")
      .all();
    expect(his3300).toEqual([
      { weekday: 4, start_time: "15:30", end_time: "17:20", room: "HUB 2409" },
    ]);

    const his2202 = db
      .prepare("SELECT teachers, sessions FROM term_offerings WHERE term_id = '2/69' AND course_code = 'HIS2202'")
      .get() as { teachers: string; sessions: string };
    expect(his2202.teachers).toBe("BADHAMA");
    expect(JSON.parse(his2202.sessions)).toEqual([
      { kind: "", text: "ไม่มีบรรยาย", weekday: null, start: null, end: null, room: "" },
    ]);

    const his4005 = db
      .prepare("SELECT teachers, sessions FROM term_offerings WHERE term_id = '2/69' AND course_code = 'HIS4005'")
      .get() as { teachers: string; sessions: string };
    expect(his4005.teachers).toBe("BADHAMA");
    expect(JSON.parse(his4005.sessions)).toEqual([
      { kind: "", text: "ไม่มีบรรยาย", weekday: null, start: null, end: null, room: "" },
    ]);

    expect(
      db.prepare("SELECT * FROM class_sessions WHERE term_id = '2/69' AND course_code IN ('HIS2202', 'HIS4005')").all(),
    ).toEqual([]);

    const olc2112 = db
      .prepare("SELECT exam_date, exam_slot, exam_note FROM term_offerings WHERE term_id = '2/69' AND course_code = 'OLC2112'")
      .get() as { exam_date: string | null; exam_slot: string | null; exam_note: string | null };
    expect(olc2112).toEqual({ exam_date: null, exam_slot: null, exam_note: "คณะจัดสอบเอง" });
    expect(db.prepare("SELECT * FROM exams WHERE term_id = '2/69' AND course_code = 'OLC2112'").all()).toEqual([]);
  });

  it("surfaces HIS3500 in a History student's timetable and faculty-arranged exam list", () => {
    const user = findOrCreateUser(db, { email: "his3500-student@studyos.test" });
    db.prepare("UPDATE user_profiles SET program_id = 'hum-history', university_id = 'ru', onboarded = 1 WHERE user_id = ?").run(user);
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'HIS3500')").run(user);

    expect(weekClasses(db, "2/69", user)).toMatchObject([
      { course_code: "HIS3500", weekday: 4, start_time: "11:30", end_time: "13:20", room: "HUB2411" },
    ]);
    expect(termExams(db, "2/69", user)).toEqual([]);
    expect(facultyArrangedExams(db, "2/69", user)).toMatchObject([
      { course_code: "HIS3500", note: "คณะจัดสอบเอง" },
    ]);
  });
});
