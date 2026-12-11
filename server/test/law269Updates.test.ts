import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { weekClasses } from "../src/api.js";
import { findOrCreateUser } from "../src/auth.js";

let db: DB;

beforeAll(() => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
});

afterAll(() => {
  db?.close();
});

describe("Faculty of Law Term 2/2569 lecture updates (migration 121)", () => {
  const expectedByPair: Array<{
    codes: string[];
    sessions: Array<{ weekday: number; start_time: string; end_time: string; room: string; kind: string | null }>;
  }> = [
    {
      codes: ["LAW1104", "LAW1004"],
      sessions: [{ weekday: 2, start_time: "13:30", end_time: "15:20", room: "LOB 2401", kind: null }],
    },
    {
      codes: ["LAW2104", "LAW2004"],
      sessions: [
        { weekday: 4, start_time: "11:30", end_time: "13:20", room: "LOB 2201", kind: "SEC. 1" },
        { weekday: 3, start_time: "11:30", end_time: "13:20", room: "VPB 501", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW2106", "LAW2006"],
      sessions: [
        { weekday: 4, start_time: "09:30", end_time: "11:20", room: "LOB 2302", kind: "SEC. 1" },
        { weekday: 1, start_time: "09:30", end_time: "11:20", room: "KLB 501", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW2108", "LAW2008"],
      sessions: [
        { weekday: 3, start_time: "13:30", end_time: "15:20", room: "VKB 301", kind: "SEC. 1" },
        { weekday: 4, start_time: "13:30", end_time: "15:20", room: "LOB 2404", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW2113", "LAW2013"],
      sessions: [
        { weekday: 3, start_time: "11:30", end_time: "13:20", room: "LOB 2201", kind: "SEC. 1" },
        { weekday: 1, start_time: "15:30", end_time: "17:20", room: "VPB 301", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW3103", "LAW3003"],
      sessions: [
        { weekday: 3, start_time: "09:30", end_time: "11:20", room: "LOB 2401", kind: "SEC. 1" },
        { weekday: 1, start_time: "09:30", end_time: "11:20", room: "KLB 201", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW3104", "LAW3004"],
      sessions: [
        { weekday: 4, start_time: "13:30", end_time: "15:20", room: "LOB 2406", kind: "SEC. 1" },
        { weekday: 4, start_time: "11:30", end_time: "13:20", room: "VPB 301", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW3105", "LAW3005"],
      sessions: [
        { weekday: 1, start_time: "13:30", end_time: "15:20", room: "LOB 2201", kind: "SEC. 1" },
        { weekday: 2, start_time: "13:30", end_time: "15:20", room: "LOB 2301", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW3106", "LAW3006"],
      sessions: [
        { weekday: 2, start_time: "11:30", end_time: "13:20", room: "LOB 2301", kind: "SEC. 1" },
        { weekday: 3, start_time: "09:30", end_time: "11:20", room: "LOB 2405", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW3107", "LAW3007"],
      sessions: [
        { weekday: 3, start_time: "13:30", end_time: "15:20", room: "KLB 401", kind: "SEC. 1" },
        { weekday: 3, start_time: "11:30", end_time: "13:20", room: "LOB 2401", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW3108", "LAW3008"],
      sessions: [
        { weekday: 2, start_time: "09:30", end_time: "11:20", room: "LOB 2201", kind: "SEC. 1" },
        { weekday: 4, start_time: "09:30", end_time: "11:20", room: "VKB 401", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW3117", "LAW3066"],
      sessions: [
        { weekday: 2, start_time: "13:30", end_time: "15:20", room: "KLB 201", kind: "SEC. 1" },
        { weekday: 4, start_time: "09:30", end_time: "11:20", room: "LOB 2313", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW4101", "LAW4001"],
      sessions: [
        { weekday: 3, start_time: "13:30", end_time: "15:20", room: "VPB 401", kind: "SEC. 1" },
        { weekday: 4, start_time: "15:30", end_time: "17:20", room: "LOB 2201", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW4105", "LAW4005"],
      sessions: [
        { weekday: 1, start_time: "13:30", end_time: "15:20", room: "VKB 301", kind: "SEC. 1" },
        { weekday: 2, start_time: "09:30", end_time: "11:20", room: "LOB 2313", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW4106", "LAW4006"],
      sessions: [
        { weekday: 4, start_time: "11:30", end_time: "13:20", room: "LOB 2302", kind: "SEC. 1" },
        { weekday: 4, start_time: "11:30", end_time: "13:20", room: "LOB 2310", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW4107", "LAW4007"],
      sessions: [
        { weekday: 4, start_time: "11:30", end_time: "13:20", room: "LOB 2301", kind: "SEC. 1" },
        { weekday: 4, start_time: "13:30", end_time: "15:20", room: "VKB 301", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW4110", "LAW4010"],
      sessions: [
        { weekday: 6, start_time: "09:30", end_time: "11:20", room: "VKB 501", kind: "SEC. 1" },
        { weekday: 1, start_time: "09:30", end_time: "11:20", room: "LOB 2401", kind: "SEC. 2" },
      ],
    },
    {
      codes: ["LAW4146", "LAW4046"],
      sessions: [{ weekday: 2, start_time: "11:30", end_time: "13:20", room: "LOB 2406", kind: null }],
    },
    {
      codes: ["LAW4164", "LAW4064"],
      sessions: [{ weekday: 1, start_time: "13:30", end_time: "15:20", room: "LOB 2305", kind: null }],
    },
    {
      codes: ["LAW4174", "LAW4074"],
      sessions: [{ weekday: 4, start_time: "09:30", end_time: "11:20", room: "LOB 2306", kind: null }],
    },
    {
      codes: ["LAW4188"],
      sessions: [{ weekday: 4, start_time: "09:30", end_time: "11:20", room: "LOB 2305", kind: null }],
    },
    {
      codes: ["LAW4196"],
      sessions: [{ weekday: 4, start_time: "09:30", end_time: "11:20", room: "LOB 2406", kind: null }],
    },
  ];

  it("updates all 42 new and old Law course codes in term_offerings and class_sessions while preserving unmodified sections", () => {
    const getOffering = db.prepare(
      "SELECT sessions FROM term_offerings WHERE term_id = '2/69' AND course_code = ?",
    );
    const getSessions = db.prepare(
      "SELECT weekday, start_time, end_time, room, kind FROM class_sessions WHERE term_id = '2/69' AND course_code = ? ORDER BY id",
    );

    for (const entry of expectedByPair) {
      for (const code of entry.codes) {
        const offering = getOffering.get(code) as { sessions: string } | undefined;
        expect(offering, `${code} should exist in term_offerings`).toBeDefined();
        const parsed = JSON.parse(offering!.sessions) as Array<{
          kind: string;
          weekday: number;
          start: string;
          end: string;
          room: string;
        }>;
        expect(
          parsed.map((s) => ({
            weekday: s.weekday,
            start_time: s.start,
            end_time: s.end,
            room: s.room,
            kind: s.kind || null,
          })),
          `${code} term_offerings.sessions mismatch`,
        ).toEqual(entry.sessions);

        expect(getSessions.all(code), `${code} class_sessions mismatch`).toEqual(entry.sessions);
      }
    }
  });

  it("surfaces updated Law lecture times and rooms in a Law student's weekly timetable", () => {
    const user = findOrCreateUser(db, { email: "law269-student@studyos.test" });
    db.prepare("UPDATE user_profiles SET program_id = 'law', university_id = 'ru', onboarded = 1 WHERE user_id = ?").run(user);
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code, section) VALUES (?, '2/69', 'LAW2106', 'SEC. 1')").run(user);
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code, section) VALUES (?, '2/69', 'LAW1104', NULL)").run(user);
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code, section) VALUES (?, '2/69', 'LAW4188', NULL)").run(user);

    expect(weekClasses(db, "2/69", user)).toMatchObject([
      { course_code: "LAW1104", weekday: 2, start_time: "13:30", end_time: "15:20", room: "LOB 2401" },
      { course_code: "LAW2106", weekday: 4, start_time: "09:30", end_time: "11:20", room: "LOB 2302", section: "SEC. 1" },
      { course_code: "LAW4188", weekday: 4, start_time: "09:30", end_time: "11:20", room: "LOB 2305" },
    ]);
  });
});
