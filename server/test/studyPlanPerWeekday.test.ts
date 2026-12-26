import { readFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { addDaysISO, bangkokToday } from "../src/api.js";
import { findOrCreateUser } from "../src/auth.js";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { createStudyPlanRouter, dayCapacity, tasksToICS } from "../src/studyplan.js";

let db: DB;
let server: Server;
let base = "";
let as = "";

beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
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

afterAll(() => server?.close());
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
  for (const c of codes) db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', ?)").run(id, c);
  return id;
}

describe("StudyPlan per-weekday hours and start times (Mon–Sun)", () => {
  it("persists day_hours, plans within each weekday budget, honours 0h/study_days/long days, marks stale, and clears cleanly", async () => {
    const u = student("perday-hours@example.com", ["MKT2101"]);
    for (let i = 0; i < 6; i++) {
      db.prepare("INSERT INTO chapters (user_id, course_code, name, sort_order, ai_suggested, created_at, page_count) VALUES (?, 'MKT2101', ?, ?, 0, datetime('now'), 20)").run(u, `Ch ${i + 1}`, i);
    }

    // Backwards compatibility: untouched user has no day_hours / day_starts.
    const initial = (await call(u, "GET", "/studyplan/settings")).body;
    expect(initial.day_hours).toBeUndefined();
    expect(initial.day_starts).toBeUndefined();

    const dayHours = { "1": 1, "2": 3, "3": 0, "4": 2, "5": 0.5, "6": 5, "7": 4 };
    const put = await call(u, "PUT", "/studyplan/settings", {
      weekday_hours: 2,
      weekend_hours: 5,
      workday_hours: 1,
      study_days: [1, 2, 4, 5, 6, 7],
      day_hours: { ...dayHours, "0": 9, "8": 9, "1": 1 }, // ignores out-of-range keys
    });
    expect(put.status).toBe(200);
    expect(put.body.day_hours).toEqual(dayHours);

    // Verify dayCapacity across a full Mon–Sun week (2026-12-14 Mon .. 2026-12-20 Sun).
    // Also add a 7h shift on Tuesday (2026-12-15) to verify workday_hours caps Tuesday's 3h down to 1h.
    db.prepare("INSERT INTO reminders (user_id, kind, title, date, time, end_time) VALUES (?, 'event', 'Shift', '2026-12-15', '09:00', '16:00')").run(u);
    const cap = dayCapacity(db, u, put.body, "2026-12-14", "2026-12-20");
    expect(cap["2026-12-14"]).toBe(Math.floor(1 * 60 * 0.8));   // Mon: 1h
    expect(cap["2026-12-15"]).toBe(Math.floor(1 * 60 * 0.8));   // Tue: 3h capped by 1h workday_hours
    expect(cap["2026-12-16"]).toBe(0);                          // Wed: 0h / off
    expect(cap["2026-12-17"]).toBe(Math.floor(2 * 60 * 0.8));   // Thu: 2h
    expect(cap["2026-12-18"]).toBe(Math.floor(0.5 * 60 * 0.8)); // Fri: 0.5h
    expect(cap["2026-12-19"]).toBe(Math.floor(5 * 60 * 0.8));   // Sat: 5h
    expect(cap["2026-12-20"]).toBe(Math.floor(4 * 60 * 0.8));   // Sun: 4h

    // Generate plan and check every scheduled day stays within its weekday budget and skips 0h days.
    expect((await call(u, "POST", "/studyplan/generate")).status).toBe(200);
    const plan = (await call(u, "GET", "/studyplan")).body;
    expect(plan.plan.stale).toBe(false);
    expect(plan.tasks.length).toBeGreaterThan(0);

    const byDate: Record<string, number> = {};
    for (const t of plan.tasks as Array<{ date: string; minutes: number }>) {
      byDate[t.date] = (byDate[t.date] ?? 0) + t.minutes;
    }
    const today = bangkokToday();
    const fullCap = dayCapacity(db, u, put.body, addDaysISO(today, 1), "2027-03-31");
    for (const [d, mins] of Object.entries(byDate)) {
      expect(mins, d).toBeLessThanOrEqual(fullCap[d]);
      const dow = new Date(`${d}T12:00:00Z`).getUTCDay();
      expect(dow, `Wed ${d} should have no tasks`).not.toBe(3);
    }

    // Changing day_hours marks the active plan stale.
    await call(u, "PUT", "/studyplan/settings", { day_hours: { ...dayHours, "1": 2.5 } });
    expect((await call(u, "GET", "/studyplan")).body.plan.stale).toBe(true);

    // Clearing day_hours via null reverts to weekday_hours / weekend_hours.
    const cleared = await call(u, "PUT", "/studyplan/settings", { day_hours: null });
    expect(cleared.body.day_hours).toBeUndefined();
    const revertedCap = dayCapacity(db, u, cleared.body, "2026-12-14", "2026-12-20");
    expect(revertedCap["2026-12-14"]).toBe(Math.floor(2 * 60 * 0.8)); // Mon -> weekday_hours 2h
    expect(revertedCap["2026-12-19"]).toBe(Math.floor(5 * 60 * 0.8)); // Sat -> weekend_hours 5h
  });

  it("applies per-weekday day_starts in tasksToICS and GET /api/studyplan/ics with fallback to weekday/weekend_start", async () => {
    // Direct tasksToICS test with partial day_starts
    const icsDirect = tasksToICS(
      [
        { date: "2026-12-14", description: "Mon Task 1", minutes: 30, course_code: "RAM1111", task_type: "read" },
        { date: "2026-12-14", description: "Mon Task 2", minutes: 20, course_code: "RAM1111", task_type: "quiz" },
        { date: "2026-12-15", description: "Tue Fallback", minutes: 45, course_code: "RAM1111", task_type: "read" },
        { date: "2026-12-19", description: "Sat Fallback", minutes: 60, course_code: "RAM1111", task_type: "read" },
        { date: "2026-12-20", description: "Sun Custom", minutes: 30, course_code: "RAM1111", task_type: "read" },
      ],
      {
        weekday_start: "19:00",
        weekend_start: "09:00",
        day_starts: { "1": "20:15", "7": "11:30" },
      },
    );
    expect(icsDirect).toContain("DTSTART;TZID=Asia/Bangkok:20261214T201500");
    expect(icsDirect).toContain("DTEND;TZID=Asia/Bangkok:20261214T204500");
    expect(icsDirect).toContain("DTSTART;TZID=Asia/Bangkok:20261214T204500");
    expect(icsDirect).toContain("DTEND;TZID=Asia/Bangkok:20261214T210500");
    expect(icsDirect).toContain("DTSTART;TZID=Asia/Bangkok:20261215T190000"); // Tue uses weekday_start
    expect(icsDirect).toContain("DTSTART;TZID=Asia/Bangkok:20261219T090000"); // Sat uses weekend_start
    expect(icsDirect).toContain("DTSTART;TZID=Asia/Bangkok:20261220T113000"); // Sun uses custom 11:30

    // HTTP round-trip test via PUT /studyplan/settings + GET /studyplan/ics
    const u = student("perday-ics@example.com", ["RAM1111"]);
    db.prepare("INSERT INTO chapters (user_id, course_code, name, sort_order, ai_suggested, created_at, page_count) VALUES (?, 'RAM1111', 'Ch 1', 0, 0, datetime('now'), 10)").run(u);
    await call(u, "PUT", "/studyplan/settings", {
      weekday_start: "18:30",
      weekend_start: "10:00",
      day_starts: { "1": "21:00", "3": "07:30", "9": "08:00", "2": "bad" },
    });
    const settingsAfter = (await call(u, "GET", "/studyplan/settings")).body;
    expect(settingsAfter.day_starts).toEqual({ "1": "21:00", "3": "07:30" });

    await call(u, "POST", "/studyplan/generate");
    const planId = (db.prepare("SELECT id FROM study_plans WHERE user_id = ? AND status = 'active'").get(u) as { id: number }).id;
    db.prepare("DELETE FROM study_tasks WHERE plan_id = ?").run(planId);
    db.prepare(
      "INSERT INTO study_tasks (plan_id, course_code, date, task_type, description, minutes, sort_order) VALUES (?, 'RAM1111', '2026-12-14', 'read', 'Mon', 30, 1), (?, 'RAM1111', '2026-12-16', 'read', 'Wed', 45, 2)",
    ).run(planId, planId);

    as = u;
    const icsRes = await fetch(`${base}/api/studyplan/ics`);
    expect(icsRes.status).toBe(200);
    const ics = await icsRes.text();
    expect(ics).toContain("DTSTART;TZID=Asia/Bangkok:20261214T210000");
    expect(ics).toContain("DTSTART;TZID=Asia/Bangkok:20261216T073000");

    const cleared = await call(u, "PUT", "/studyplan/settings", { day_starts: null });
    expect(cleared.body.day_starts).toBeUndefined();
  });

  it("estimateStudyPace computes pace from per-weekday dayHours", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { estimateStudyPace } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);
    const courses = [
      { course_code: "RAM1131", exam_date: "2027-03-09", chapters: [], lecture_count: 15 },
      { course_code: "ACC1103", exam_date: "2027-03-14", chapters: [], lecture_count: 15 },
    ];
    const baseOpts = {
      todayISO: "2026-12-13",
      studyDays: [1, 2, 3, 4, 5, 6, 7],
      weekdayHours: 2,
      weekendHours: 2,
      splitWeekend: false,
      readingSpeed: 10,
      lectureMinutes: 60,
    };

    const lowWeekday = estimateStudyPace(courses, {
      ...baseOpts,
      dayHours: { "1": 0.5, "2": 0.5, "3": 0.5, "4": 0.5, "5": 0.5, "6": 1, "7": 1 },
    });
    const highMonFri = estimateStudyPace(courses, {
      ...baseOpts,
      dayHours: { "1": 4, "2": 3, "3": 0, "4": 3, "5": 2, "6": 5, "7": 4 },
    });
    const zeroAll = estimateStudyPace(courses, {
      ...baseOpts,
      dayHours: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0, "6": 0, "7": 0 },
    });

    expect(highMonFri.status).toBe("on_track");
    expect(highMonFri.usagePct).toBeLessThan(lowWeekday.usagePct);
    expect(highMonFri.finishDaysBeforeLastExam).toBeGreaterThanOrEqual(lowWeekday.finishDaysBeforeLastExam);
    expect(zeroAll.status).toBe("over");
  });

  it("renders StartTimesPicker in Thai and English and maintains TH+EN i18n parity", async () => {
    vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {} });
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { StartTimesPicker } = await import(new URL("../../client/src/screens/StudyPlan.tsx", import.meta.url).href);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const htmlTh = renderToStaticMarkup(
      createElement(
        LanguageProvider,
        null,
        createElement(StartTimesPicker, {
          weekdayStart: "19:00",
          weekendStart: "09:00",
          dayStarts: { "1": "20:00", "2": "18:30" },
          onChangeDefault: () => {},
          onChangeDayStarts: () => {},
        }),
      ),
    );
    expect(htmlTh).toContain("กำหนดเวลาเริ่มอ่านรายวัน (จ.–อา.)");
    expect(htmlTh).toContain("data-per-day-starts-grid");
    expect(htmlTh).toContain("จันทร์");
    expect(htmlTh).toContain("อาทิตย์");
    expect(htmlTh).toContain("20:00");

    vi.stubGlobal("localStorage", { getItem: () => "en" });
    const htmlEn = renderToStaticMarkup(
      createElement(
        LanguageProvider,
        null,
        createElement(StartTimesPicker, {
          weekdayStart: "19:00",
          weekendStart: "09:00",
          dayStarts: null,
          onChangeDefault: () => {},
          onChangeDayStarts: () => {},
        }),
      ),
    );
    expect(htmlEn).toContain("Custom start time per day (Mon–Sun)");
    expect(htmlEn).toContain("Start time (Mon–Fri)");
    expect(htmlEn).toContain("Start time (Sat–Sun)");

    const i18nSrc = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    expect(i18nSrc).not.toContain("Termtrail");
    for (const key of [
      "sp.hoursModeLabel",
      "sp.hoursModeUniform",
      "sp.hoursModeSplit",
      "sp.hoursModePerDay",
      "sp.perDayHoursTitle",
      "sp.hrsUnit",
      "sp.dayFull1",
      "sp.dayFull2",
      "sp.dayFull3",
      "sp.dayFull4",
      "sp.dayFull5",
      "sp.dayFull6",
      "sp.dayFull7",
      "sp.perDayStartToggle",
      "sp.icsTimePerDaySummary",
    ]) {
      const matches = [...i18nSrc.matchAll(new RegExp(`"${key.replace(".", "\\.")}":\\s*"`, "g"))];
      expect(matches, key).toHaveLength(2);
    }
  });
});
