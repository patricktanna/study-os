import { readFileSync } from "node:fs";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createStudyPlanRouter } from "../src/studyplan.js";
import { addDaysISO, bangkokToday, setSetting } from "../src/api.js";

const read = (rel: string) => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");

let db: DB;
let server: Server;
let base = "";
let as = "";

beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  setSetting(db, "current_term_id", "2/69");
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as unknown as { user: { id: string } }).user = { id: as };
    next();
  });
  app.use("/api", createStudyPlanRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server?.close();
  db?.close();
});

afterEach(() => vi.unstubAllGlobals());

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function call(user: string, method: string, path: string, body?: unknown): Promise<{ status: number; body: any }> {
  as = user;
  const r = await fetch(`${base}/api${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json() };
}

function student(email: string, codes: string[]): string {
  const id = findOrCreateUser(db, { email });
  db.prepare("UPDATE user_profiles SET program_id = 'bus-mkt', university_id = 'ru', entry_year = '69', onboarded = 1 WHERE user_id = ?").run(id);
  for (const c of codes) {
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', ?)").run(id, c);
  }
  return id;
}

function bookEtest(user: string, code: string, date: string) {
  db.prepare("INSERT INTO etesting_bookings (user_id, term_id, course_code, centre, date, period) VALUES (?, '2/69', ?, 'central', ?, 2)").run(user, code, date);
}

type TaskRow = {
  id: number;
  course_code: string;
  date: string;
  task_type: string;
  lecture_no: number | null;
  minutes: number;
  done: number;
};

describe("Study Plan course_pacing (mix / block / sequential)", () => {
  it("persists and validates course_pacing, block_days, and course_order, and marks plan stale on change", async () => {
    const u = student("pacing-settings@example.com", ["RAM1111", "MKT2101"]);
    const d1 = addDaysISO(bangkokToday(), 40);
    const d2 = addDaysISO(bangkokToday(), 45);
    bookEtest(u, "RAM1111", d1);
    bookEtest(u, "MKT2101", d2);
    await call(u, "PUT", "/studyplan/lectures", { course_code: "RAM1111", lecture_count: 3 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "MKT2101", lecture_count: 3 });

    const initial = (await call(u, "GET", "/studyplan/settings")).body;
    expect(initial).toMatchObject({ course_pacing: "mix", block_days: 3, course_order: [] });

    await call(u, "POST", "/studyplan/generate");
    expect((await call(u, "GET", "/studyplan")).body.plan.stale).toBe(false);

    // Invalid values are ignored
    await call(u, "PUT", "/studyplan/settings", { course_pacing: "invalid", block_days: 99 });
    expect((await call(u, "GET", "/studyplan/settings")).body).toMatchObject({ course_pacing: "mix", block_days: 3 });

    // Switching to block mode makes existing plan stale
    const upd = await call(u, "PUT", "/studyplan/settings", {
      course_pacing: "block",
      block_days: 5,
      course_order: [" mkt2101 ", "RAM1111", "MKT2101"],
    });
    expect(upd.body).toMatchObject({
      course_pacing: "block",
      block_days: 5,
      course_order: ["MKT2101", "RAM1111"],
    });
    expect((await call(u, "GET", "/studyplan")).body.plan.stale).toBe(true);

    await call(u, "POST", "/studyplan/generate");
    expect((await call(u, "GET", "/studyplan")).body.plan.stale).toBe(false);

    // Changing block_days while in block mode marks stale
    await call(u, "PUT", "/studyplan/settings", { block_days: 2 });
    expect((await call(u, "GET", "/studyplan")).body.plan.stale).toBe(true);
  });

  it("schedules N study days per course in block mode while skipping days off", async () => {
    const u = student("pacing-block@example.com", ["RAM1111", "MKT2101"]);
    const today = bangkokToday();
    const examA = addDaysISO(today, 30);
    const examB = addDaysISO(today, 35);
    bookEtest(u, "RAM1111", examA);
    bookEtest(u, "MKT2101", examB);

    // 4h/day (192m effective) = 3 lectures (60m each) per day
    // Day off on tomorrow+2 to verify block counts active study days, not calendar days
    const dayOff = addDaysISO(today, 2);
    await call(u, "PUT", "/studyplan/settings", {
      weekday_hours: 4,
      weekend_hours: 4,
      study_days: [1, 2, 3, 4, 5, 6, 7],
      blocked_dates: [dayOff],
      lecture_minutes: 60,
      max_lectures_per_day: 0,
      course_pacing: "block",
      block_days: 3,
    });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "RAM1111", lecture_count: 10 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "MKT2101", lecture_count: 10 });

    await call(u, "POST", "/studyplan/generate");
    const plan = (await call(u, "GET", "/studyplan")).body;
    const watches = (plan.tasks as TaskRow[]).filter((t) => t.task_type === "watch");
    expect(watches).toHaveLength(20);

    // Group active watch dates in chronological order
    const byDate = new Map<string, string[]>();
    for (const w of watches) {
      const list = byDate.get(w.date) ?? [];
      if (!list.includes(w.course_code)) list.push(w.course_code);
      byDate.set(w.date, list);
    }
    expect(byDate.has(dayOff)).toBe(false);

    const activeDays = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    // First 3 active study days: RAM1111 only (3+3+3 = 9 tapes)
    expect(activeDays[0][1]).toEqual(["RAM1111"]);
    expect(activeDays[1][1]).toEqual(["RAM1111"]);
    expect(activeDays[2][1]).toEqual(["RAM1111"]);
    // Next 3 active study days: MKT2101 only (3+3+3 = 9 tapes)
    expect(activeDays[3][1]).toEqual(["MKT2101"]);
    expect(activeDays[4][1]).toEqual(["MKT2101"]);
    expect(activeDays[5][1]).toEqual(["MKT2101"]);
    // Day 7 finishes RAM1111's remaining 1 tape (60m) and then switches to MKT2101's remaining 1 tape
    expect(activeDays[6][1]).toEqual(["RAM1111", "MKT2101"]);
  });

  it("finishes one course completely before starting the next in sequential mode, respecting course_order", async () => {
    const u = student("pacing-seq@example.com", ["RAM1111", "MKT2101"]);
    const today = bangkokToday();
    bookEtest(u, "RAM1111", addDaysISO(today, 30));
    bookEtest(u, "MKT2101", addDaysISO(today, 35));

    await call(u, "PUT", "/studyplan/settings", {
      weekday_hours: 3, // 144m effective -> 2 tapes/day
      weekend_hours: 3,
      lecture_minutes: 60,
      course_pacing: "sequential",
      course_order: ["MKT2101", "RAM1111"],
    });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "MKT2101", lecture_count: 4 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "RAM1111", lecture_count: 4 });

    await call(u, "POST", "/studyplan/generate");
    const watches = ((await call(u, "GET", "/studyplan")).body.tasks as TaskRow[]).filter((t) => t.task_type === "watch");
    expect(watches).toHaveLength(8);
    // All 4 MKT2101 tapes come before any RAM1111 tape
    expect(watches.slice(0, 4).every((t) => t.course_code === "MKT2101")).toBe(true);
    expect(watches.slice(4, 8).every((t) => t.course_code === "RAM1111")).toBe(true);
  });

  it("protects an earlier-exam course's 8-day deadline even when ordered second in sequential mode", async () => {
    const u = student("pacing-edf@example.com", ["RAM1111", "MKT2101"]);
    const today = bangkokToday();
    // RAM1111 exam is in 12 days -> study deadline is today+4 (4 study days: today+1..today+4).
    // MKT2101 exam is in 30 days -> plenty of time later.
    // With 3h/day (144m) = 2 tapes/day, RAM1111's 6 tapes need 3 full days before today+4.
    // Even if student orders MKT2101 first, EDF guard must schedule RAM1111 in time so 0 tasks go unplaced!
    const ramExam = addDaysISO(today, 12);
    const mktExam = addDaysISO(today, 30);
    bookEtest(u, "RAM1111", ramExam);
    bookEtest(u, "MKT2101", mktExam);

    await call(u, "PUT", "/studyplan/settings", {
      weekday_hours: 3,
      weekend_hours: 3,
      lecture_minutes: 60,
      course_pacing: "sequential",
      course_order: ["MKT2101", "RAM1111"],
    });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "RAM1111", lecture_count: 6 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "MKT2101", lecture_count: 6 });

    const gen = (await call(u, "POST", "/studyplan/generate")).body;
    expect(gen.feasibility).toBe("ok");

    const watches = ((await call(u, "GET", "/studyplan")).body.tasks as TaskRow[]).filter((t) => t.task_type === "watch");
    const ramWatches = watches.filter((t) => t.course_code === "RAM1111");
    const mktWatches = watches.filter((t) => t.course_code === "MKT2101");
    expect(ramWatches).toHaveLength(6);
    expect(mktWatches).toHaveLength(6);
    const ramDeadline = addDaysISO(ramExam, -8);
    expect(ramWatches.every((t) => t.date <= ramDeadline)).toBe(true);
    // Day 1 starts on MKT2101 because RAM1111 still has 3 days left (days 2, 3, 4), then EDF switches to RAM1111!
    expect(watches[0].course_code).toBe("MKT2101");
  });

  it("keeps carried done tasks intact when regenerating in sequential mode", async () => {
    const u = student("pacing-carried@example.com", ["RAM1111", "MKT2101"]);
    const today = bangkokToday();
    bookEtest(u, "RAM1111", addDaysISO(today, 30));
    bookEtest(u, "MKT2101", addDaysISO(today, 35));

    await call(u, "PUT", "/studyplan/settings", {
      weekday_hours: 2,
      weekend_hours: 2,
      lecture_minutes: 60,
      course_pacing: "sequential",
    });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "RAM1111", lecture_count: 3 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "MKT2101", lecture_count: 3 });
    await call(u, "POST", "/studyplan/generate");

    const first = ((await call(u, "GET", "/studyplan")).body.tasks as TaskRow[]).find(
      (t) => t.course_code === "RAM1111" && t.lecture_no === 1,
    )!;
    await call(u, "POST", `/studyplan/tasks/${first.id}/toggle`);

    await call(u, "POST", "/studyplan/generate");
    const watches = ((await call(u, "GET", "/studyplan")).body.tasks as TaskRow[]).filter((t) => t.task_type === "watch");
    expect(watches).toHaveLength(6);
    expect(watches.filter((t) => t.course_code === "RAM1111" && t.lecture_no === 1)).toHaveLength(1);
    expect(watches.find((t) => t.course_code === "RAM1111" && t.lecture_no === 1)?.done).toBe(1);
  });
});

describe("CoursePacingPicker UI & i18n parity", () => {
  it("keeps Thai and English i18n parity for all course pacing keys", () => {
    const src = read("client/src/i18n.tsx");
    for (const key of [
      "sp.coursePacingLabel",
      "sp.coursePacingInfoAria",
      "sp.coursePacingInfoBody",
      "sp.pacingMix",
      "sp.pacingBlock",
      "sp.pacingSequential",
      "sp.blockDaysLabel",
      "sp.blockDaysPreset",
      "sp.courseOrderLabel",
      "sp.courseOrderHint",
      "sp.courseOrderReset",
      "sp.moveCourseUp",
      "sp.moveCourseDown",
    ]) {
      const matches = [...src.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
  });

  it("renders CoursePacingPicker in Thai and English for block and sequential modes and sorts courses by priority", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { CoursePacingPicker, sortCoursesByPriority } = await import(
      new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href
    );

    const courses = [
      { course_code: "ACC1101", name_th: "การบัญชี", name_en: "Accounting" },
      { course_code: "ECO1121", name_th: "เศรษฐศาสตร์", name_en: "Economics" },
    ];

    expect(sortCoursesByPriority(courses, ["ECO1121", "ACC1101"]).map((c: { course_code: string }) => c.course_code)).toEqual([
      "ECO1121",
      "ACC1101",
    ]);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlTh = renderToStaticMarkup(
      createElement(
        LanguageProvider,
        null,
        createElement(CoursePacingPicker, {
          pacing: "block",
          blockDays: 3,
          courseOrder: ["ECO1121", "ACC1101"],
          courses,
          onChangePacing: () => {},
          onChangeBlockDays: () => {},
          onChangeOrder: () => {},
        }),
      ),
    );
    expect(htmlTh).toContain("รูปแบบการจัดวิชา");
    expect(htmlTh).toContain("แบ่งบล็อก");
    expect(htmlTh).toContain("เรียนต่อเนื่องวิชาละ (วัน)");
    expect(htmlTh).toContain("ลำดับวิชาที่เริ่มก่อน");
    expect(htmlTh).toContain("ECO1121");
    expect(htmlTh).toContain("ACC1101");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlEn = renderToStaticMarkup(
      createElement(
        LanguageProvider,
        null,
        createElement(CoursePacingPicker, {
          pacing: "sequential",
          blockDays: 3,
          courseOrder: [],
          courses,
          onChangePacing: () => {},
          onChangeBlockDays: () => {},
          onChangeOrder: () => {},
        }),
      ),
    );
    expect(htmlEn).toContain("Course scheduling");
    expect(htmlEn).toContain("One at a time");
    expect(htmlEn).toContain("Course priority order");
    expect(htmlEn).not.toContain("Study days per course");
  });
});
