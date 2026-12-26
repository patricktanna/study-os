/**
 * The study plan fits her week and stays honest (owner 2026-11-15, north-star review):
 * one budget per day for every task (two courses never stack beyond it); long days (her own
 * events of 6 hours or more, such as a work shift) get her "long day" hours; days off get none;
 * ticked tasks survive an update and are not planned again; the plan says when it is out of date;
 * a booked e-Test is the date to prepare for; rescheduling never moves work past the exam.
 * Also her own exam records (myExams.ts): a faculty-arranged exam's date and her seat.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createStudyPlanRouter, dayCapacity, LONG_DAY_HOURS } from "../src/studyplan.js";
import { createMyExamsRouter, myExams } from "../src/myExams.js";
import { importOnDemandSnapshot } from "../src/onDemand.js";
import { addDaysISO, bangkokToday } from "../src/api.js";

let db: DB;
let server: Server;
let base = "";
let as = "";

beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: { id: string } }).user = { id: as }; next(); });
  app.use("/api", createStudyPlanRouter(db));
  app.use("/api", createMyExamsRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server?.close());

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function call(user: string, method: string, path: string, body?: unknown): Promise<{ status: number; body: any }> {
  as = user;
  const r = await fetch(`${base}/api${path}`, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}

const TERM = "2/69";
function student(email: string, program: string, codes: string[]): string {
  const id = findOrCreateUser(db, { email });
  db.prepare("UPDATE user_profiles SET program_id = ?, university_id = 'ru', entry_year = '69', onboarded = 1 WHERE user_id = ?").run(program, id);
  for (const c of codes) db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, ?, ?)").run(id, TERM, c);
  return id;
}
function chapters(user: string, code: string, n: number, pages = 20) {
  for (let i = 0; i < n; i++) db.prepare("INSERT INTO chapters (user_id, course_code, name, sort_order, ai_suggested, created_at, page_count) VALUES (?, ?, ?, ?, 0, datetime('now'), ?)").run(user, code, `Ch ${i + 1}`, i, pages);
}
const settingsOf = async (user: string) => (await call(user, "GET", "/studyplan/settings")).body;
const tasksOf = async (user: string) => (await call(user, "GET", "/studyplan")).body;

describe("one budget per day", () => {
  it("never plans more on a day than she has, with long days and days off honoured", async () => {
    // Two finals a day apart (13 and 14 Mar 2027): their review weeks overlap.
    const u = student("week@example.com", "bus-mkt", ["MKT2101", "RAM1111"]);
    chapters(u, "MKT2101", 6); chapters(u, "RAM1111", 6);
    const today = bangkokToday();
    // A weekly 9-hour shift from tomorrow on: every such day is a long day.
    db.prepare("INSERT INTO reminders (user_id, kind, title, date, time, end_time, repeat) VALUES (?, 'event', 'Shift', ?, '13:00', '22:00', 'weekly')").run(u, addDaysISO(today, 1));
    const dayOff = addDaysISO(today, 3);
    await call(u, "PUT", "/studyplan/settings", { weekday_hours: 2, weekend_hours: 5, workday_hours: 1, blocked_dates: [dayOff, "nonsense"] });
    expect((await settingsOf(u)).blocked_dates).toEqual([dayOff]);
    expect((await call(u, "POST", "/studyplan/generate")).status).toBe(200);
    const plan = await tasksOf(u);
    const byDay: Record<string, number> = {};
    for (const t of plan.tasks) byDay[t.date] = (byDay[t.date] ?? 0) + t.minutes;
    const cap = dayCapacity(db, u, await settingsOf(u), addDaysISO(today, 1), "2027-03-13");
    for (const [d, m] of Object.entries(byDay)) expect(m, d).toBeLessThanOrEqual(cap[d]);
    // The shift days are long days: 1 hour less the 20% buffer.
    const shiftDay = addDaysISO(today, 1);
    expect(cap[shiftDay]).toBe(Math.floor(1 * 60 * 0.8));
    expect(cap[addDaysISO(shiftDay, 7)]).toBe(Math.floor(1 * 60 * 0.8));
    expect(cap[dayOff]).toBe(0);
    expect(byDay[dayOff] ?? 0).toBe(0);
    // Both mocks still happen, each on the days before its own exam.
    expect(plan.tasks.some((t: { task_type: string; course_code: string }) => t.task_type === "mock" && t.course_code === "MKT2101")).toBe(true);
    expect(plan.tasks.every((t: { date: string; course_code: string }) => t.date < (t.course_code === "MKT2101" ? "2027-03-13" : "2027-03-14"))).toBe(true);
    expect(LONG_DAY_HOURS).toBe(6);
  });
});

describe("kept ticks and an honest 'out of date'", () => {
  it("keeps what she ticked, does not plan it again, and says when the plan no longer fits", async () => {
    const u = student("stale@example.com", "bus-mkt", ["MKT2101"]);
    chapters(u, "MKT2101", 3);
    await call(u, "POST", "/studyplan/generate");
    let plan = await tasksOf(u);
    expect(plan.plan.stale).toBe(false);
    const first = plan.tasks.find((t: { task_type: string }) => t.task_type === "read");
    await call(u, "POST", `/studyplan/tasks/${first.id}/toggle`);
    // Her hours change: the plan is out of date.
    await call(u, "PUT", "/studyplan/settings", { weekday_hours: 3 });
    expect((await tasksOf(u)).plan.stale).toBe(true);
    await call(u, "POST", "/studyplan/generate");
    plan = await tasksOf(u);
    expect(plan.plan.stale).toBe(false);
    const same = plan.tasks.filter((t: { task_type: string; chapter_id: number; page_start: number }) => t.task_type === "read" && t.chapter_id === first.chapter_id && t.page_start === first.page_start);
    expect(same).toHaveLength(1);
    expect(same[0].done).toBe(1);
    // A new shift makes it out of date too.
    db.prepare("INSERT INTO reminders (user_id, kind, title, date, time, end_time) VALUES (?, 'event', 'Shift', ?, '08:00', '17:00')").run(u, addDaysISO(bangkokToday(), 2));
    expect((await tasksOf(u)).plan.stale).toBe(true);
  });
});

describe("a booked e-Test is the date to prepare for", () => {
  it("plans for the booking, before the final, and rescheduling never passes it", async () => {
    const u = student("etest@example.com", "bus-mkt", ["RAM1131"]);
    chapters(u, "RAM1131", 4);
    const etest = addDaysISO(bangkokToday(), 20);
    db.prepare("INSERT INTO etesting_bookings (user_id, term_id, course_code, centre, date, period) VALUES (?, ?, 'RAM1131', 'central', ?, 2)").run(u, TERM, etest);
    const courses = (await call(u, "GET", "/studyplan/courses")).body.courses;
    expect(courses[0]).toMatchObject({ course_code: "RAM1131", exam_kind: "etesting", exam_date: etest });
    const mine = myExams(db, u)[0];
    expect(mine.next).toMatchObject({ kind: "etesting", date: etest, start: "12:00", end: "14:30" });
    expect(mine.final?.date).toBe("2027-03-09");
    await call(u, "POST", "/studyplan/generate");
    let plan = await tasksOf(u);
    expect(plan.tasks.length).toBeGreaterThan(0);
    expect(plan.tasks.every((t: { date: string }) => t.date < etest)).toBe(true);
    // Two overdue tasks: a short one moves to a day before the e-Test; one too long for any day stays put.
    const [a, b] = plan.tasks.filter((t: { done: number }) => !t.done);
    const yesterday = addDaysISO(bangkokToday(), -1);
    db.prepare("UPDATE study_tasks SET date = ?, minutes = 15 WHERE id = ?").run(yesterday, a.id);
    db.prepare("UPDATE study_tasks SET date = ?, minutes = 900 WHERE id = ?").run(yesterday, b.id);
    const r = await call(u, "POST", "/studyplan/reschedule");
    expect(r.body).toMatchObject({ rescheduled: 1, noTime: ["RAM1131"] });
    plan = await tasksOf(u);
    const moved = plan.tasks.find((t: { id: number }) => t.id === a.id), stuck = plan.tasks.find((t: { id: number }) => t.id === b.id);
    expect(moved.date >= bangkokToday() && moved.date < etest).toBe(true);
    expect(stuck.date).toBe(yesterday);
  });
});

describe("her own exam records (myExams)", () => {
  it("takes a date only for a faculty-arranged exam, and a seat for any of her courses", async () => {
    const u = student("own@example.com", "bus-acc", ["ACC3250", "ACC1101"]);
    const facultySet = myExams(db, u).find((e) => e.course_code === "ACC3250")!;
    expect(facultySet).toMatchObject({ facultySet: true, final: null, next: null });
    const day = addDaysISO(bangkokToday(), 30);
    let r = await call(u, "PUT", "/my-exams/ACC3250", { exam_date: day, start_time: "09:00", end_time: "12:00" });
    expect(r.status).toBe(200);
    expect(r.body.exams.find((e: { course_code: string }) => e.course_code === "ACC3250").next).toEqual({ date: day, kind: "own", start: "09:00", end: "12:00" });
    // The registrar dates ACC1101: no date of hers, but a seat is fine.
    expect((await call(u, "PUT", "/my-exams/ACC1101", { exam_date: day })).body.code).toBe("HAS_DATE");
    r = await call(u, "PUT", "/my-exams/ACC1101", { seat: "SB 305, seat 41" });
    expect(r.body.exams.find((e: { course_code: string }) => e.course_code === "ACC1101").seat).toBe("SB 305, seat 41");
    expect((await call(u, "PUT", "/my-exams/ACC1101", { seat: "" })).body.exams.find((e: { course_code: string }) => e.course_code === "ACC1101").seat).toBeNull();
    // Not her course; bad times.
    expect((await call(u, "PUT", "/my-exams/MKT2101", { seat: "x" })).status).toBe(404);
    expect((await call(u, "PUT", "/my-exams/ACC3250", { exam_date: day, start_time: "12:00", end_time: "09:00" })).body.code).toBe("BAD_TIME");
    // Clearing the date clears its times.
    r = await call(u, "PUT", "/my-exams/ACC3250", { exam_date: null });
    expect(r.body.exams.find((e: { course_code: string }) => e.course_code === "ACC3250")).toMatchObject({ own: null, next: null });
    // Another student never sees it.
    const other = student("own2@example.com", "bus-acc", ["ACC3250"]);
    await call(u, "PUT", "/my-exams/ACC3250", { exam_date: day });
    expect(myExams(db, other)[0].own).toBeNull();
  });
});

describe("review fixes (Phase 73)", () => {
  it("never plans pages she already read, even after her reading speed changes the chunks", async () => {
    const u = student("speed@example.com", "bus-mkt", ["RAM1111"]);
    chapters(u, "RAM1111", 1, 20);
    await call(u, "PUT", "/studyplan/settings", { reading_speed: 10 });
    await call(u, "POST", "/studyplan/generate");
    let plan = await tasksOf(u);
    const reads = plan.tasks.filter((t: { task_type: string }) => t.task_type === "read");
    expect(reads.map((t: { page_start: number; page_end: number }) => `${t.page_start}-${t.page_end}`)).toEqual(["1-8", "9-16", "17-20"]);
    for (const t of reads.slice(0, 2)) await call(u, "POST", `/studyplan/tasks/${t.id}/toggle`);
    await call(u, "PUT", "/studyplan/settings", { reading_speed: 20 });
    await call(u, "POST", "/studyplan/generate");
    plan = await tasksOf(u);
    const open = plan.tasks.filter((t: { task_type: string; done: number }) => t.task_type === "read" && !t.done);
    expect(open.map((t: { page_start: number; page_end: number }) => `${t.page_start}-${t.page_end}`)).toEqual(["17-20"]);
  });

  it("keeps a mock done ahead of time without planning a second one that day", async () => {
    const u = student("mock@example.com", "bus-mkt", ["RAM1111"]);
    chapters(u, "RAM1111", 1, 10);
    await call(u, "POST", "/studyplan/generate");
    const mock = (await tasksOf(u)).tasks.find((t: { task_type: string }) => t.task_type === "mock");
    await call(u, "POST", `/studyplan/tasks/${mock.id}/toggle`);
    await call(u, "POST", "/studyplan/generate");
    const same = (await tasksOf(u)).tasks.filter((t: { task_type: string; date: string }) => t.task_type === "mock" && t.date === mock.date);
    expect(same).toHaveLength(1);
    expect(same[0].done).toBe(1);
  });

  it("keeps today's unfinished tasks when the plan is updated without duplicating them tomorrow", async () => {
    const u = student("today-keep@example.com", "bus-mkt", ["RAM1111"]);
    chapters(u, "RAM1111", 2, 10);
    await call(u, "POST", "/studyplan/generate");
    const t = (await tasksOf(u)).tasks[0];
    db.prepare("UPDATE study_tasks SET date = ? WHERE id = ?").run(bangkokToday(), t.id);
    await call(u, "POST", "/studyplan/generate");
    const tasks = (await tasksOf(u)).tasks as Array<{ date: string; done: number; task_type: string; chapter_id: number | null; page_start: number | null }>;
    const kept = tasks.filter((x) => x.date === bangkokToday() && !x.done);
    expect(kept.length).toBe(1);
    const sameChunk = tasks.filter((x) => x.task_type === t.task_type && x.chapter_id === t.chapter_id && x.page_start === t.page_start);
    expect(sameChunk).toHaveLength(1);
  });

  it("counts overlapping events once when deciding a long day", async () => {
    const u = student("overlap@example.com", "bus-mkt", []);
    const d = addDaysISO(bangkokToday(), 5);
    db.prepare("INSERT INTO reminders (user_id, kind, title, date, time, end_time) VALUES (?, 'event', 'Work', ?, '09:00', '14:00'), (?, 'event', 'Lunch', ?, '12:00', '13:00')").run(u, d, u, d);
    const s = await settingsOf(u);
    expect(dayCapacity(db, u, s, d, d)[d]).toBe(Math.floor((new Date(`${d}T12:00:00Z`).getUTCDay() % 6 === 0 ? s.weekend_hours : s.weekday_hours) * 60 * 0.8));
    db.prepare("INSERT INTO reminders (user_id, kind, title, date, time, end_time) VALUES (?, 'event', 'More', ?, '14:00', '15:00')").run(u, d);
    expect(dayCapacity(db, u, s, d, d)[d]).toBe(Math.floor(Math.min(s.workday_hours, new Date(`${d}T12:00:00Z`).getUTCDay() % 6 === 0 ? s.weekend_hours : s.weekday_hours) * 60 * 0.8));
  });

  it("does not call a dropped course's tasks overdue, and says so when rescheduling", async () => {
    const u = student("dropped@example.com", "bus-mkt", ["RAM1111", "MKT2101"]);
    chapters(u, "RAM1111", 1, 10);
    await call(u, "POST", "/studyplan/generate");
    const t = (await tasksOf(u)).tasks.find((x: { course_code: string }) => x.course_code === "RAM1111");
    db.prepare("UPDATE study_tasks SET date = ? WHERE id = ?").run(addDaysISO(bangkokToday(), -1), t.id);
    db.prepare("DELETE FROM plan_items WHERE user_id = ? AND course_code = 'RAM1111'").run(u);
    expect((await tasksOf(u)).expired).toContain("RAM1111");
    expect((await call(u, "POST", "/studyplan/reschedule")).body).toMatchObject({ rescheduled: 0, expired: ["RAM1111"] });
  });

  it("refuses an exam date that does not exist, and an end before a saved start", async () => {
    const u = student("baddate@example.com", "bus-acc", ["ACC3250"]);
    expect((await call(u, "PUT", "/my-exams/ACC3250", { exam_date: "2027-13-05" })).status).toBe(400);
    expect((await call(u, "PUT", "/my-exams/ACC3250", { exam_date: "2027-02-30" })).status).toBe(400);
    expect((await call(u, "PUT", "/my-exams/ACC3250", { exam_date: "2027-02-10", start_time: "13:00" })).status).toBe(200);
    expect((await call(u, "PUT", "/my-exams/ACC3250", { end_time: "12:00" })).body.code).toBe("BAD_TIME");
  });

  it("uses custom weekday/weekend start times in studyplan ICS export and stacks tasks sequentially", async () => {
    const u = student("icstime@example.com", "bus-mkt", ["RAM1111"]);
    chapters(u, "RAM1111", 2, 10);
    await call(u, "PUT", "/studyplan/settings", { weekday_start: "20:30", weekend_start: "10:15" });
    expect(await settingsOf(u)).toMatchObject({ weekday_start: "20:30", weekend_start: "10:15" });
    await call(u, "POST", "/studyplan/generate");
    const planId = (db.prepare("SELECT id FROM study_plans WHERE user_id = ? AND status = 'active'").get(u) as { id: number }).id;
    db.prepare("DELETE FROM study_tasks WHERE plan_id = ?").run(planId);
    // 2026-12-08 is Tuesday (weekday), 2026-12-12 is Saturday (weekend)
    db.prepare("INSERT INTO study_tasks (plan_id, course_code, date, task_type, description, minutes, sort_order) VALUES (?, 'RAM1111', '2026-12-08', 'read', 'Task A', 30, 1), (?, 'RAM1111', '2026-12-08', 'quiz', 'Task B', 20, 2), (?, 'RAM1111', '2026-12-12', 'read', 'Task C', 45, 3)").run(planId, planId, planId);
    as = u;
    const icsRes = await fetch(`${base}/api/studyplan/ics`);
    expect(icsRes.status).toBe(200);
    const ics = await icsRes.text();
    expect(ics).toContain("DTSTART;TZID=Asia/Bangkok:20261208T203000");
    expect(ics).toContain("DTEND;TZID=Asia/Bangkok:20261208T210000");
    expect(ics).toContain("DTSTART;TZID=Asia/Bangkok:20261208T210000");
    expect(ics).toContain("DTEND;TZID=Asia/Bangkok:20261208T212000");
    expect(ics).toContain("DTSTART;TZID=Asia/Bangkok:20261212T101500");
    expect(ics).toContain("DTEND;TZID=Asia/Bangkok:20261212T110000");
  });

  it("warns when courses have no chapters yet so only pre-exam review is scheduled", async () => {
    const u = student("nochapters@example.com", "bus-mkt", ["MKT2101"]);
    const firstGen = (await call(u, "POST", "/studyplan/generate")).body;
    expect(firstGen.warnings.some((w: string) => w.includes("MKT2101") && w.includes("7 วันก่อนสอบ"))).toBe(true);
    chapters(u, "MKT2101", 3, 20);
    const secondGen = (await call(u, "POST", "/studyplan/generate")).body;
    expect(secondGen.warnings).toEqual([]);
  });

  it("plans recorded lecture tapes across courses respecting lecture_minutes, max_lectures_per_day, carry-over and ICS export", async () => {
    const u = student("tapes@example.com", "bus-mkt", ["MKT2101", "RAM1111"]);
    await call(u, "PUT", "/studyplan/settings", { weekday_hours: 4, weekend_hours: 5, lecture_minutes: 60, max_lectures_per_day: 2 });
    expect((await settingsOf(u))).toMatchObject({ lecture_minutes: 60, max_lectures_per_day: 2 });
    expect((await call(u, "PUT", "/studyplan/lectures", { course_code: "MKT2101", lecture_count: 3 })).status).toBe(200);
    expect((await call(u, "PUT", "/studyplan/lectures", { course_code: "RAM1111", lecture_count: 3 })).status).toBe(200);
    expect((await call(u, "PUT", "/studyplan/lectures", { course_code: "RAM1111", lecture_count: 999 })).status).toBe(400);

    const courses = (await call(u, "GET", "/studyplan/courses")).body.courses;
    expect(courses.find((c: { course_code: string }) => c.course_code === "MKT2101").lecture_count).toBe(3);

    const gen = (await call(u, "POST", "/studyplan/generate")).body;
    expect(gen.warnings.some((w: string) => w.includes("ยังไม่ได้ระบุ"))).toBe(false);
    let plan = await tasksOf(u);
    const watches = plan.tasks.filter((t: { task_type: string }) => t.task_type === "watch");
    expect(watches).toHaveLength(6);
    expect(watches.every((t: { minutes: number }) => t.minutes === 60)).toBe(true);

    // Every day has at most 2 lecture tasks, and the two courses alternate round-robin.
    const byDate = new Map<string, typeof watches>();
    for (const w of watches) {
      const list = byDate.get(w.date) ?? [];
      list.push(w);
      byDate.set(w.date, list);
    }
    for (const [, list] of byDate) expect(list.length).toBeLessThanOrEqual(2);
    const firstDayCourses = new Set((byDate.get([...byDate.keys()].sort()[0]) ?? []).map((t: { course_code: string }) => t.course_code));
    expect(firstDayCourses).toEqual(new Set(["MKT2101", "RAM1111"]));

    // Marking one lecture done carries it over across regeneration without duplicating lecture_no=1.
    const firstMkt = watches.find((t: { course_code: string; lecture_no: number }) => t.course_code === "MKT2101" && t.lecture_no === 1);
    await call(u, "POST", `/studyplan/tasks/${firstMkt.id}/toggle`);
    await call(u, "PUT", "/studyplan/lectures", { course_code: "MKT2101", lecture_count: 4 });
    expect((await tasksOf(u)).plan.stale).toBe(true);
    await call(u, "POST", "/studyplan/generate");
    plan = await tasksOf(u);
    const mktWatches = plan.tasks.filter((t: { task_type: string; course_code: string }) => t.task_type === "watch" && t.course_code === "MKT2101");
    expect(mktWatches.map((t: { lecture_no: number }) => t.lecture_no).sort((a: number, b: number) => a - b)).toEqual([1, 2, 3, 4]);
    expect(mktWatches.find((t: { lecture_no: number }) => t.lecture_no === 1).done).toBe(1);

    as = u;
    const icsRes = await fetch(`${base}/api/studyplan/ics`);
    expect(icsRes.status).toBe(200);
    expect(await icsRes.text()).toContain(" · watch");
  });

  it("resizes a course chapter count up, down, or to zero while preserving existing edited chapters", async () => {
    const u = student("resizech@example.com", "bus-mkt", ["MKT2101"]);
    chapters(u, "MKT2101", 4, 15);
    let list = (await call(u, "GET", "/studyplan/courses")).body.courses[0].chapters;
    expect(list).toHaveLength(4);
    await call(u, "PUT", `/studyplan/chapters/${list[0].id}`, { page_count: 33 });

    // Shrink 4 -> 2: keeps chapters 1 & 2 (with edited page_count=33) and removes 3 & 4.
    expect((await call(u, "PUT", "/studyplan/courses/MKT2101/chapters", { count: 2 })).status).toBe(200);
    list = (await call(u, "GET", "/studyplan/courses")).body.courses[0].chapters;
    expect(list).toHaveLength(2);
    expect(list[0].page_count).toBe(33);

    // Grow 2 -> 5: keeps 1 & 2, appends 3..5.
    expect((await call(u, "PUT", "/studyplan/courses/MKT2101/chapters", { count: 5, lang: "th" })).status).toBe(200);
    list = (await call(u, "GET", "/studyplan/courses")).body.courses[0].chapters;
    expect(list).toHaveLength(5);
    expect(list[0].page_count).toBe(33);
    expect(list[4].name).toBe("บทที่ 5");

    // Set 0: clears all chapters; >40 rejected.
    expect((await call(u, "PUT", "/studyplan/courses/MKT2101/chapters", { count: 41 })).status).toBe(400);
    expect((await call(u, "PUT", "/studyplan/courses/MKT2101/chapters", { count: 0 })).status).toBe(200);
    expect((await call(u, "GET", "/studyplan/courses")).body.courses[0].chapters).toEqual([]);
  });

  it("honours 0 hours on weekends (or weekdays) and skips scheduling tasks on those days", async () => {
    const u = student("zero-weekend@example.com", "bus-mkt", ["MKT2101", "RAM1111"]);
    chapters(u, "MKT2101", 4, 15);
    await call(u, "PUT", "/studyplan/lectures", { course_code: "MKT2101", lecture_count: 6 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "RAM1111", lecture_count: 6 });
    const put = await call(u, "PUT", "/studyplan/settings", {
      weekday_hours: 6, weekend_hours: 0, lecture_minutes: 100, max_lectures_per_day: 2,
    });
    expect(put.status).toBe(200);
    expect(put.body.weekend_hours).toBe(0);

    await call(u, "POST", "/studyplan/generate");
    const plan = await tasksOf(u);
    expect(plan.tasks.length).toBeGreaterThan(0);
    const weekendTasks = plan.tasks.filter((t: { date: string }) => {
      const day = new Date(`${t.date}T12:00:00Z`).getUTCDay();
      return day === 0 || day === 6;
    });
    expect(weekendTasks).toEqual([]);

    // Also allow 0 weekday hours when studying strictly on weekends.
    const putWkndOnly = await call(u, "PUT", "/studyplan/settings", { weekday_hours: 0, weekend_hours: 6 });
    expect(putWkndOnly.status).toBe(200);
    expect(putWkndOnly.body.weekday_hours).toBe(0);
  });

  it("counts unique squeezed calendar days rather than overlapping slots when many exams cluster together", async () => {
    const u = findOrCreateUser(db, { email: "regional-squeeze@example.com" });
    db.prepare("UPDATE user_profiles SET program_id = 'reg-law', university_id = 'ru', entry_year = '69', onboarded = 1 WHERE user_id = ?").run(u);
    const regionalCodes = [
      "ACC1101", "ACC1102", "ACC1103", "ACC1104", "BIO2202",
      "CDM1101", "CDM2102", "CDM2103", "CDM2104", "LAW1101", "MKT2101",
    ];
    for (const c of regionalCodes) {
      db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, ?, ?)").run(u, TERM, c);
    }
    await call(u, "PUT", "/studyplan/settings", { weekday_hours: 2, weekend_hours: 2 });

    const gen = (await call(u, "POST", "/studyplan/generate")).body;
    expect(gen.feasibility).toBe("tight");
    const squeezeWarning = (gen.warnings as string[]).find((w) => w.includes("เพราะสอบหลายวิชาใกล้กัน"));
    expect(squeezeWarning).toBeDefined();
    // 2/69 regional exams span 2027-03-27..2027-04-04 -> at most 15 unique pre-exam review days.
    const dayMatch = squeezeWarning!.match(/วันทบทวน (\d+) วันมีเวลาไม่พอครบทุกวิชา/);
    expect(dayMatch).not.toBeNull();
    const squeezedDayCount = Number(dayMatch![1]);
    expect(squeezedDayCount).toBeGreaterThan(0);
    expect(squeezedDayCount).toBeLessThanOrEqual(15);

    const slotMatch = squeezeWarning!.match(/\(ข้าม (\d+) ช่วงทบทวนรายวิชา\)/);
    expect(slotMatch).not.toBeNull();
    expect(Number(slotMatch![1])).toBeGreaterThan(squeezedDayCount);
    expect(squeezeWarning).toContain("เพิ่มชั่วโมงอ่าน");
    expect(squeezeWarning).toContain("สอบซ่อม");
  });

  it("omits redundant slot-count suffix when only one course is squeezed per squeezed day", async () => {
    const u = student("two-same-day@example.com", "bus-mkt", ["RAM1111", "RAM1131"]);
    const sameDay = addDaysISO(bangkokToday(), 25);
    db.prepare("INSERT INTO etesting_bookings (user_id, term_id, course_code, centre, date, period) VALUES (?, ?, 'RAM1111', 'central', ?, 2), (?, ?, 'RAM1131', 'central', ?, 2)").run(u, TERM, sameDay, u, TERM, sameDay);
    await call(u, "PUT", "/studyplan/settings", { weekday_hours: 1.5, weekend_hours: 1.5 });

    const gen = (await call(u, "POST", "/studyplan/generate")).body;
    expect(gen.feasibility).toBe("tight");
    const squeezeWarning = (gen.warnings as string[]).find((w) => w.includes("เพราะสอบหลายวิชาใกล้กัน"));
    expect(squeezeWarning).toBeDefined();
    expect(squeezeWarning).toContain("วันทบทวน 7 วันมีเวลาไม่พอครบทุกวิชา");
    expect(squeezeWarning).not.toContain("ช่วงทบทวนรายวิชา");
  });

  it("includes dated pending retake exams in getCourseStatuses countdown for both retake-only and dual-enrolled courses", async () => {
    // LAW1101 is retake-only (not in plan_items); MKT2101 is in plan_items (March final) + earlier retake.
    const u = student("retake-status@example.com", "bus-mkt", ["MKT2101"]);
    const retakeLaw = addDaysISO(bangkokToday(), 25);
    const retakeMkt = addDaysISO(bangkokToday(), 35);
    db.prepare(
      "INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus, exam_date, start_time, end_time, status) VALUES (?, 'LAW1101', '1/69', 'ซ่อม 1/69', 'central', ?, '09:30', '12:00', 'PENDING'), (?, 'MKT2101', '1/69', 'ซ่อม 1/69', 'central', ?, '09:30', '12:00', 'PENDING')",
    ).run(u, retakeLaw, u, retakeMkt);

    await call(u, "POST", "/studyplan/generate");
    const plan = await tasksOf(u);
    expect(plan.expired).toEqual([]);
    expect(plan.statuses).toHaveLength(2);
    expect(plan.statuses[0]).toMatchObject({
      course_code: "LAW1101",
      exam_date: retakeLaw,
      exam_kind: "retake",
      days_left: 25,
    });
    expect(plan.statuses[1]).toMatchObject({
      course_code: "MKT2101",
      exam_date: retakeMkt,
      exam_kind: "retake",
      days_left: 35,
    });
  });

  it("respects selected study_days and preserves legacy weekday/weekend hours backwards-compatibly", async () => {
    const u = student("studydays@example.com", "bus-mkt", ["RAM1111"]);
    // Legacy default without sp_study_days: all 7 days active, not marked as custom split
    const initial = await settingsOf(u);
    expect(initial.study_days).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(initial.has_custom_split).toBe(false);

    // Legacy user who set weekend_hours = 0 derives Mon–Fri study_days automatically
    await call(u, "PUT", "/studyplan/settings", { weekday_hours: 3, weekend_hours: 0 });
    expect((await settingsOf(u)).study_days).toEqual([1, 2, 3, 4, 5]);

    // Explicit custom split preserves has_custom_split = true
    await call(u, "PUT", "/studyplan/settings", { weekday_hours: 1.5, weekend_hours: 4 });
    const split = await settingsOf(u);
    expect(split.has_custom_split).toBe(true);
    expect(split.weekday_hours).toBe(1.5);
    expect(split.weekend_hours).toBe(4);

    // Selecting specific days (Mon=1, Wed=3, Sat=6) zeroes capacity on all other weekdays
    await call(u, "PUT", "/studyplan/settings", { weekday_hours: 2, weekend_hours: 2, study_days: [1, 3, 6] });
    const custom = await settingsOf(u);
    expect(custom.study_days).toEqual([1, 3, 6]);
    expect(custom.has_custom_split).toBe(false);
    // 2026-12-14 is Mon (1), 15 Tue (2), 16 Wed (3), 17 Thu (4), 18 Fri (5), 19 Sat (6), 20 Sun (7)
    const cap = dayCapacity(db, u, custom, "2026-12-14", "2026-12-20");
    expect(cap["2026-12-14"]).toBe(96); // Mon: 2h * 60 * 0.8
    expect(cap["2026-12-15"]).toBe(0);  // Tue: off
    expect(cap["2026-12-16"]).toBe(96); // Wed: on
    expect(cap["2026-12-17"]).toBe(0);  // Thu: off
    expect(cap["2026-12-18"]).toBe(0);  // Fri: off
    expect(cap["2026-12-19"]).toBe(96); // Sat: on
    expect(cap["2026-12-20"]).toBe(0);  // Sun: off
  });

  it("uses retake source term (1/69) instead of 2/69 for ondemand_lectures on retake courses across central and regional campuses", async () => {
    const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
    const now = new Date().toISOString();
    importOnDemandSnapshot(db, {
      version: 1,
      attemptedAt: now,
      capturedAt: now,
      terms: [{ term: "2/69", totalOfferings: 3, pages: 1 }, { term: "1/69", totalOfferings: 3, pages: 1 }],
      entries: [
        { code: "LAW2101", offeringId: uid(1), url: `https://ondemand.ru.ac.th/course-offerings/${uid(1)}/`, term: "2/69", campus: "central", briefing: false, lectureCount: 4, label: "LAW2101", title: "Law 2101" },
        { code: "LAW2101", offeringId: uid(2), url: `https://ondemand.ru.ac.th/course-offerings/${uid(2)}/`, term: "1/69", campus: "central", briefing: false, lectureCount: 15, label: "LAW2101", title: "Law 2101" },
        { code: "LAW2101", offeringId: uid(3), url: `https://ondemand.ru.ac.th/course-offerings/${uid(3)}/`, term: "2/69", campus: "regional", briefing: true, lectureCount: 2, label: "BRIEFING_LAW2101", title: "Law 2101" },
        { code: "LAW2101", offeringId: uid(4), url: `https://ondemand.ru.ac.th/course-offerings/${uid(4)}/`, term: "1/69", campus: "regional", briefing: true, lectureCount: 9, label: "BRIEFING_LAW2101", title: "Law 2101" },
        { code: "LAW1102", offeringId: uid(5), url: `https://ondemand.ru.ac.th/course-offerings/${uid(5)}/`, term: "2/69", campus: "central", briefing: false, lectureCount: 4, label: "LAW1102", title: "Law 1102" },
        { code: "LAW1102", offeringId: uid(6), url: `https://ondemand.ru.ac.th/course-offerings/${uid(6)}/`, term: "1/69", campus: "central", briefing: false, lectureCount: 14, label: "LAW1102", title: "Law 1102" },
      ],
    });

    const retakeDay = addDaysISO(bangkokToday(), 30);
    // Central student: LAW2101 retake (1/69 -> 15), LAW1102 S/69 retake fallback (1/69 -> 14).
    const uCentral = student("retake-od-central@example.com", "law-llb", ["LAW1101"]);
    db.prepare(
      "INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus, exam_date, status) VALUES (?, 'LAW2101', '1/69', 'ซ่อม 1/69', 'central', ?, 'PENDING'), (?, 'LAW1102', 'S/69', 'ซ่อม 1/69', 'central', ?, 'PENDING')",
    ).run(uCentral, retakeDay, uCentral, retakeDay);

    const centralCourses = (await call(uCentral, "GET", "/studyplan/courses")).body.courses as Array<{ course_code: string; exam_kind: string; lecture_count: number; ondemand_lectures: number | null; ondemand_term: string | null }>;
    expect(centralCourses.find((c) => c.course_code === "LAW2101")).toMatchObject({ exam_kind: "retake", lecture_count: 15, ondemand_lectures: 15, ondemand_term: "1/69" });
    expect(centralCourses.find((c) => c.course_code === "LAW1102")).toMatchObject({ exam_kind: "retake", lecture_count: 14, ondemand_lectures: 14, ondemand_term: "1/69" });

    // Regional student: LAW2101 retake uses 1/69 regional (9), while a regular 2/69 LAW2101 course uses 2/69 regional (2).
    const uRegional = student("retake-od-regional@example.com", "reg-law", []);
    db.prepare(
      "INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus, exam_date, status) VALUES (?, 'LAW2101', '1/69', 'ซ่อม 1/69', 'regional', ?, 'PENDING')",
    ).run(uRegional, retakeDay);
    const regionalCourses = (await call(uRegional, "GET", "/studyplan/courses")).body.courses as Array<{ course_code: string; exam_kind: string; lecture_count: number; ondemand_lectures: number | null; ondemand_term: string | null }>;
    expect(regionalCourses.find((c) => c.course_code === "LAW2101")).toMatchObject({ exam_kind: "retake", lecture_count: 9, ondemand_lectures: 9, ondemand_term: "1/69" });

    const uRegular = student("regular-od-central@example.com", "law-llb", ["LAW2101"]);
    const regularCourses = (await call(uRegular, "GET", "/studyplan/courses")).body.courses as Array<{ course_code: string; exam_kind: string; lecture_count: number; ondemand_lectures: number | null; ondemand_term: string | null }>;
    expect(regularCourses.find((c) => c.course_code === "LAW2101")).toMatchObject({ exam_kind: "final", lecture_count: 4, ondemand_lectures: 4, ondemand_term: "2/69" });
  });

  it("replaces stale undone lecture tasks on today when regenerating with updated lecture counts", async () => {
    const u = student("refresh-today-tapes@example.com", "law-llb", []);
    const retakeDay = addDaysISO(bangkokToday(), 35);
    db.prepare(
      "INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus, exam_date, status) VALUES (?, 'LAW2101', '1/69', 'ซ่อม 1/69', 'central', ?, 'PENDING'), (?, 'LAW1102', '1/69', 'ซ่อม 1/69', 'central', ?, 'PENDING')",
    ).run(u, retakeDay, u, retakeDay);
    await call(u, "PUT", "/studyplan/settings", { weekday_hours: 4, weekend_hours: 4, lecture_minutes: 60, max_lectures_per_day: 2 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "LAW2101", lecture_count: 4 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "LAW1102", lecture_count: 4 });
    await call(u, "POST", "/studyplan/generate");

    // Simulate yesterday's plan having left two undone 1/4 tape tasks on today.
    const today = bangkokToday();
    const tomorrow = addDaysISO(today, 1);
    const oldPlan = await tasksOf(u);
    const firstTwo = (oldPlan.tasks as Array<{ id: number; date: string }>).filter((t) => t.date === tomorrow);
    expect(firstTwo).toHaveLength(2);
    for (const t of firstTwo) db.prepare("UPDATE study_tasks SET date = ? WHERE id = ?").run(today, t.id);

    // Now update lecture counts to 1/69 totals (16 and 15) and regenerate.
    await call(u, "PUT", "/studyplan/lectures", { course_code: "LAW2101", lecture_count: 16 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "LAW1102", lecture_count: 15 });
    await call(u, "POST", "/studyplan/generate");

    const refreshed = (await tasksOf(u)).tasks as Array<{ course_code: string; date: string; task_type: string; lecture_no: number | null; description: string; done: number }>;
    const todayTasks = refreshed.filter((t) => t.date === today);
    expect(todayTasks).toHaveLength(2);
    expect(todayTasks.some((t) => t.course_code === "LAW2101" && t.description.includes("1/16"))).toBe(true);
    expect(todayTasks.some((t) => t.course_code === "LAW1102" && t.description.includes("1/15"))).toBe(true);
    expect(refreshed.some((t) => t.description.includes("/4"))).toBe(false);

    const law2101Watches = refreshed.filter((t) => t.course_code === "LAW2101" && t.task_type === "watch");
    const law1102Watches = refreshed.filter((t) => t.course_code === "LAW1102" && t.task_type === "watch");
    expect(law2101Watches.map((t) => t.lecture_no).sort((a, b) => a! - b!)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
    expect(law1102Watches.map((t) => t.lecture_no).sort((a, b) => a! - b!)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));

    // Keeping one completed lecture on today preserves it, respects max_lectures_per_day, and refreshes the remaining undone task.
    const todayLaw2101 = refreshed.find((t) => t.date === today && t.course_code === "LAW2101") as unknown as { id: number };
    await call(u, "POST", `/studyplan/tasks/${todayLaw2101.id}/toggle`);
    await call(u, "PUT", "/studyplan/lectures", { course_code: "LAW2101", lecture_count: 18 });
    await call(u, "POST", "/studyplan/generate");

    const afterTick = (await tasksOf(u)).tasks as Array<{ course_code: string; date: string; task_type: string; lecture_no: number | null; description: string; done: number }>;
    const todayAfterTick = afterTick.filter((t) => t.date === today);
    expect(todayAfterTick).toHaveLength(2);
    expect(todayAfterTick.find((t) => t.course_code === "LAW2101" && t.lecture_no === 1)?.done).toBe(1);
    expect(todayAfterTick.find((t) => t.course_code === "LAW1102" && t.lecture_no === 1 && !t.done)?.description).toContain("1/15");
    expect(afterTick.filter((t) => t.course_code === "LAW2101" && t.task_type === "watch").map((t) => t.lecture_no).sort((a, b) => a! - b!)).toEqual(
      Array.from({ length: 18 }, (_, i) => i + 1),
    );

    // Zeroing lecture_count removes stale today tasks cleanly.
    await call(u, "PUT", "/studyplan/lectures", { course_code: "LAW2101", lecture_count: 0 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "LAW1102", lecture_count: 0 });
    await call(u, "POST", "/studyplan/generate");
    const afterZero = (await tasksOf(u)).tasks as Array<{ date: string; done: number; task_type: string }>;
    expect(afterZero.filter((t) => t.date === today && !t.done)).toHaveLength(0);
  });

  it("separates retake and current-term courses via plan_scope, marks plan stale on change, and tags tasks/statuses", async () => {
    // Student has 2/69 courses (LAW2111, LAW1101) AND 1/69 pending retakes (LAW2101, LAW1102).
    const u = student("scope-sep@example.com", "law-llb", ["LAW2111", "LAW1101"]);
    const retakeDay = addDaysISO(bangkokToday(), 30);
    db.prepare(
      "INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus, exam_date, status) VALUES (?, 'LAW2101', '1/69', 'ซ่อม 1/69', 'central', ?, 'PENDING'), (?, 'LAW1102', '1/69', 'ซ่อม 1/69', 'central', ?, 'PENDING')",
    ).run(u, retakeDay, u, retakeDay);
    await call(u, "PUT", "/studyplan/lectures", { course_code: "LAW2101", lecture_count: 3 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "LAW1102", lecture_count: 3 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "LAW2111", lecture_count: 2 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "LAW1101", lecture_count: 2 });

    expect((await settingsOf(u)).plan_scope).toBe("all");
    await call(u, "POST", "/studyplan/generate");
    let plan = await tasksOf(u);
    expect(plan.has_retake).toBe(true);
    expect(plan.has_regular).toBe(true);
    expect(plan.plan.plan_scope).toBe("all");
    expect(new Set(plan.statuses.map((s: { course_code: string }) => s.course_code))).toEqual(new Set(["LAW2101", "LAW1102", "LAW2111", "LAW1101"]));
    expect(plan.tasks.find((t: { course_code: string }) => t.course_code === "LAW2101").exam_kind).toBe("retake");
    expect(plan.tasks.find((t: { course_code: string }) => t.course_code === "LAW2111").exam_kind).toBe("final");

    // Tick one regular task before switching to retake-only.
    const regTask = plan.tasks.find((t: { course_code: string }) => t.course_code === "LAW2111");
    await call(u, "POST", `/studyplan/tasks/${regTask.id}/toggle`);

    // Switching plan_scope to retake makes existing plan stale, and /studyplan/courses still returns all 4 courses for Settings UI.
    const putRetake = await call(u, "PUT", "/studyplan/settings", { plan_scope: "retake" });
    expect(putRetake.body.plan_scope).toBe("retake");
    expect((await tasksOf(u)).plan.stale).toBe(true);
    expect((await call(u, "GET", "/studyplan/courses")).body.courses).toHaveLength(4);

    await call(u, "POST", "/studyplan/generate");
    plan = await tasksOf(u);
    expect(plan.plan.stale).toBe(false);
    expect(plan.plan.plan_scope).toBe("retake");
    expect(plan.has_retake).toBe(true);
    expect(plan.has_regular).toBe(true);
    expect(plan.statuses.map((s: { course_code: string }) => s.course_code).sort()).toEqual(["LAW1102", "LAW2101"]);
    expect(plan.tasks.every((t: { course_code: string; exam_kind: string }) => ["LAW2101", "LAW1102"].includes(t.course_code) && t.exam_kind === "retake")).toBe(true);

    // Switching to regular-only schedules only 2/69 courses and preserves the earlier completed LAW2111 task.
    await call(u, "PUT", "/studyplan/settings", { plan_scope: "regular" });
    await call(u, "POST", "/studyplan/generate");
    plan = await tasksOf(u);
    expect(plan.plan.plan_scope).toBe("regular");
    expect(plan.statuses.map((s: { course_code: string }) => s.course_code).sort()).toEqual(["LAW1101", "LAW2111"]);
    expect(plan.tasks.every((t: { course_code: string; exam_kind: string }) => ["LAW2111", "LAW1101"].includes(t.course_code) && t.exam_kind !== "retake")).toBe(true);
    expect(plan.tasks.some((t: { id: number; course_code: string; done: number }) => t.course_code === "LAW2111" && t.done === 1)).toBe(true);

    // Invalid plan_scope values are ignored.
    await call(u, "PUT", "/studyplan/settings", { plan_scope: "bogus" });
    expect((await settingsOf(u)).plan_scope).toBe("regular");
  });
});

describe("rescheduling keeps lecture tapes and chapters in sequential order", () => {
  it("keeps overdue lecture tapes 3 & 4 ahead of today's tape 5 (and respects 1-slot today capacity)", async () => {
    const u = student("resched-tapes-seq@example.com", "bus-mkt", ["MKT2101", "RAM1111"]);
    const today = bangkokToday();
    const yesterday = addDaysISO(today, -1);
    const twoDaysAgo = addDaysISO(today, -2);
    const tomorrow = addDaysISO(today, 1);
    const exam = addDaysISO(today, 25);
    db.prepare("INSERT INTO etesting_bookings (user_id, term_id, course_code, centre, date, period) VALUES (?, ?, 'MKT2101', 'central', ?, 2), (?, ?, 'RAM1111', 'central', ?, 2)").run(u, TERM, exam, u, TERM, exam);

    // 2.5h -> 120m usable/day (2 x 60m lectures/day)
    await call(u, "PUT", "/studyplan/settings", { weekday_hours: 2.5, weekend_hours: 2.5, lecture_minutes: 60, max_lectures_per_day: 2 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "MKT2101", lecture_count: 6 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "RAM1111", lecture_count: 1 });
    await call(u, "POST", "/studyplan/generate");

    const planId = (db.prepare("SELECT id FROM study_plans WHERE user_id = ? AND status = 'active'").get(u) as { id: number }).id;
    db.prepare("DELETE FROM study_tasks WHERE plan_id = ? AND lecture_no IS NOT NULL").run(planId);

    const ins = db.prepare(
      "INSERT INTO study_tasks (plan_id, course_code, date, task_type, lecture_no, description, minutes, sort_order, done) VALUES (?, ?, ?, 'read', ?, ?, 60, ?, ?)",
    );
    // MKT2101: tapes 1 & 2 done; tapes 3 & 4 overdue; tape 5 on today alongside RAM1111 tape 1; tape 6 on tomorrow.
    ins.run(planId, "MKT2101", twoDaysAgo, 1, "ฟังเทป MKT2101 ครั้งที่ 1/6", 1, 1);
    ins.run(planId, "MKT2101", twoDaysAgo, 2, "ฟังเทป MKT2101 ครั้งที่ 2/6", 2, 1);
    ins.run(planId, "MKT2101", yesterday, 3, "ฟังเทป MKT2101 ครั้งที่ 3/6", 3, 0);
    ins.run(planId, "MKT2101", yesterday, 4, "ฟังเทป MKT2101 ครั้งที่ 4/6", 4, 0);
    ins.run(planId, "MKT2101", today, 5, "ฟังเทป MKT2101 ครั้งที่ 5/6", 5, 0);
    ins.run(planId, "RAM1111", today, 1, "ฟังเทป RAM1111 ครั้งที่ 1/1", 6, 0);
    ins.run(planId, "MKT2101", tomorrow, 6, "ฟังเทป MKT2101 ครั้งที่ 6/6", 7, 0);

    const res = await call(u, "POST", "/studyplan/reschedule");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ rescheduled: 2, noTime: [], expired: [] });

    const plan = await tasksOf(u);
    const mktUndone = (plan.tasks as Array<{ course_code: string; date: string; lecture_no: number | null; done: number; sort_order: number }>)
      .filter((t) => t.course_code === "MKT2101" && !t.done && t.lecture_no != null);

    // Today already holds RAM1111 tape 1 (60m), so today gets MKT2101 tape 3, tomorrow gets 4 & 5, day+2 gets 6.
    expect(mktUndone.map((t) => ({ date: t.date, lecture_no: t.lecture_no }))).toEqual([
      { date: today, lecture_no: 3 },
      { date: tomorrow, lecture_no: 4 },
      { date: tomorrow, lecture_no: 5 },
      { date: addDaysISO(today, 2), lecture_no: 6 },
    ]);
    // Also monotonic lecture_no across the returned order (date ASC, sort_order ASC).
    expect(mktUndone.map((t) => t.lecture_no)).toEqual([3, 4, 5, 6]);
  });

  it("places overdue tapes 3 & 4 onto today and shifts tape 5 to tomorrow when today has 2 free slots", async () => {
    const u = student("resched-tapes-two-today@example.com", "bus-mkt", ["MKT2101"]);
    const today = bangkokToday();
    const yesterday = addDaysISO(today, -1);
    const tomorrow = addDaysISO(today, 1);
    const exam = addDaysISO(today, 25);
    db.prepare("INSERT INTO etesting_bookings (user_id, term_id, course_code, centre, date, period) VALUES (?, ?, 'MKT2101', 'central', ?, 2)").run(u, TERM, exam);

    await call(u, "PUT", "/studyplan/settings", { weekday_hours: 2.5, weekend_hours: 2.5, lecture_minutes: 60, max_lectures_per_day: 2 });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "MKT2101", lecture_count: 5 });
    await call(u, "POST", "/studyplan/generate");

    const planId = (db.prepare("SELECT id FROM study_plans WHERE user_id = ? AND status = 'active'").get(u) as { id: number }).id;
    db.prepare("DELETE FROM study_tasks WHERE plan_id = ? AND lecture_no IS NOT NULL").run(planId);

    const ins = db.prepare(
      "INSERT INTO study_tasks (plan_id, course_code, date, task_type, lecture_no, description, minutes, sort_order, done) VALUES (?, 'MKT2101', ?, 'read', ?, ?, 60, ?, 0)",
    );
    ins.run(planId, yesterday, 3, "ฟังเทป MKT2101 ครั้งที่ 3/5", 1);
    ins.run(planId, yesterday, 4, "ฟังเทป MKT2101 ครั้งที่ 4/5", 2);
    ins.run(planId, today, 5, "ฟังเทป MKT2101 ครั้งที่ 5/5", 3);

    const res = await call(u, "POST", "/studyplan/reschedule");
    expect(res.body).toEqual({ rescheduled: 2, noTime: [], expired: [] });

    const plan = await tasksOf(u);
    const mkt = (plan.tasks as Array<{ date: string; lecture_no: number | null }>).filter((t) => t.lecture_no != null);
    expect(mkt.map((t) => ({ date: t.date, lecture_no: t.lecture_no }))).toEqual([
      { date: today, lecture_no: 3 },
      { date: today, lecture_no: 4 },
      { date: tomorrow, lecture_no: 5 },
    ]);
  });

  it("respects max_lectures_per_day (including already-done today lectures), blocked_dates, workday_hours, and chapter read-before-quiz order", async () => {
    const u = student("resched-constraints@example.com", "bus-mkt", ["MKT2101"]);
    chapters(u, "MKT2101", 1, 20);
    const today = bangkokToday();
    const yesterday = addDaysISO(today, -1);
    const tomorrow = addDaysISO(today, 1);
    const day2 = addDaysISO(today, 2);
    const day3 = addDaysISO(today, 3);
    const exam = addDaysISO(today, 25);
    db.prepare("INSERT INTO etesting_bookings (user_id, term_id, course_code, centre, date, period) VALUES (?, ?, 'MKT2101', 'central', ?, 2)").run(u, TERM, exam);

    // Block tomorrow; make day2 a long shift day (workday_hours=1 -> 48m usable, fits 45m read/20m quiz but NOT 60m lecture).
    db.prepare("INSERT INTO reminders (user_id, kind, title, date, time, end_time) VALUES (?, 'event', 'Long Shift', ?, '09:00', '17:00')").run(u, day2);
    await call(u, "PUT", "/studyplan/settings", {
      weekday_hours: 3, weekend_hours: 3, workday_hours: 1,
      blocked_dates: [tomorrow], lecture_minutes: 60, max_lectures_per_day: 1,
    });
    await call(u, "PUT", "/studyplan/lectures", { course_code: "MKT2101", lecture_count: 3 });
    await call(u, "POST", "/studyplan/generate");

    const planId = (db.prepare("SELECT id FROM study_plans WHERE user_id = ? AND status = 'active'").get(u) as { id: number }).id;
    const chId = (db.prepare("SELECT id FROM chapters WHERE user_id = ? AND course_code = 'MKT2101' LIMIT 1").get(u) as { id: number }).id;
    db.prepare("DELETE FROM study_tasks WHERE plan_id = ?").run(planId);

    // Today already has lecture 1 DONE (uses 60m & 1 lecture slot -> no more lectures today, 84m left for reading).
    // Overdue: lecture 2 (60m) and chapter 1 reading (100m -> won't fit today's 84m, moves to day3; today's quiz 20m must stay AFTER reading!).
    db.prepare("INSERT INTO study_tasks (plan_id, course_code, date, task_type, lecture_no, description, minutes, sort_order, done) VALUES (?, 'MKT2101', ?, 'read', 1, 'ฟังเทป 1', 60, 1, 1)").run(planId, today);
    db.prepare("INSERT INTO study_tasks (plan_id, course_code, date, task_type, lecture_no, description, minutes, sort_order, done) VALUES (?, 'MKT2101', ?, 'read', 2, 'ฟังเทป 2', 60, 2, 0)").run(planId, yesterday);
    db.prepare("INSERT INTO study_tasks (plan_id, course_code, date, task_type, lecture_no, description, minutes, sort_order, done) VALUES (?, 'MKT2101', ?, 'read', 3, 'ฟังเทป 3', 60, 3, 0)").run(planId, day3);
    db.prepare("INSERT INTO study_tasks (plan_id, course_code, date, task_type, chapter_id, page_start, page_end, description, minutes, sort_order, done) VALUES (?, 'MKT2101', ?, 'read', ?, 1, 20, 'อ่าน Ch 1', 100, 4, 0)").run(planId, yesterday, chId);
    db.prepare("INSERT INTO study_tasks (plan_id, course_code, date, task_type, chapter_id, description, minutes, sort_order, done) VALUES (?, 'MKT2101', ?, 'quiz', ?, 'ทำควิซ Ch 1', 20, 5, 0)").run(planId, today, chId);

    const res = await call(u, "POST", "/studyplan/reschedule");
    expect(res.body).toEqual({ rescheduled: 2, noTime: [], expired: [] });

    const tasks = (await tasksOf(u)).tasks as Array<{ date: string; task_type: string; lecture_no: number | null; chapter_id: number | null; done: number }>;
    // Blocked tomorrow gets 0 tasks; long-shift day2 gets no 60m lecture or 100m reading.
    expect(tasks.filter((t) => t.date === tomorrow)).toHaveLength(0);
    // Today still only has the done lecture 1 (max_lectures_per_day=1 respected), and quiz did NOT stay on today ahead of reading!
    expect(tasks.filter((t) => t.date === today)).toHaveLength(1);
    const lec2 = tasks.find((t) => t.lecture_no === 2)!;
    const lec3 = tasks.find((t) => t.lecture_no === 3)!;
    const chRead = tasks.find((t) => t.chapter_id === chId && t.task_type === "read")!;
    const chQuiz = tasks.find((t) => t.chapter_id === chId && t.task_type === "quiz")!;
    expect(lec2.date).toBe(day3);
    expect(lec3.date > day3).toBe(true);
    expect(chRead.date >= day3).toBe(true);
    expect(chQuiz.date >= chRead.date).toBe(true);
  });

  it("never evicts future tasks or violates 7-day review capacity when pre-exam days are tight", async () => {
    const u = student("resched-notime-preserve@example.com", "bus-mkt", ["MKT2101"]);
    const today = bangkokToday();
    const yesterday = addDaysISO(today, -1);
    const exam = addDaysISO(today, 3); // only today, today+1, today+2 exist before exam (all inside 7-day review window)
    db.prepare("INSERT INTO etesting_bookings (user_id, term_id, course_code, centre, date, period) VALUES (?, ?, 'MKT2101', 'central', ?, 2)").run(u, TERM, exam);

    await call(u, "PUT", "/studyplan/settings", { weekday_hours: 1.5, weekend_hours: 1.5, lecture_minutes: 60, max_lectures_per_day: 2 });
    await call(u, "POST", "/studyplan/generate");

    const planId = (db.prepare("SELECT id FROM study_plans WHERE user_id = ? AND status = 'active'").get(u) as { id: number }).id;
    // Put a 70m review task on today (2m free out of 72m), leave today+1 with 72m free (1 slot),
    // and trim today+2's mock to 12m (60m free for future tape 3). Total: 2 slots for 2 overdue + 1 future task.
    db.prepare("INSERT INTO study_tasks (plan_id, course_code, date, task_type, description, minutes, sort_order, done) VALUES (?, 'MKT2101', ?, 'review', 'ทบทวนการ์ด MKT2101', 70, 1, 0)").run(planId, today);
    db.prepare("DELETE FROM study_tasks WHERE plan_id = ? AND date = ?").run(planId, addDaysISO(today, 1));
    db.prepare("UPDATE study_tasks SET minutes = 12 WHERE plan_id = ? AND date = ? AND task_type = 'mock'").run(planId, addDaysISO(today, 2));
    db.prepare("INSERT INTO study_tasks (plan_id, course_code, date, task_type, lecture_no, description, minutes, sort_order, done) VALUES (?, 'MKT2101', ?, 'read', 1, 'ฟังเทป 1', 60, 90, 0), (?, 'MKT2101', ?, 'read', 2, 'ฟังเทป 2', 60, 91, 0), (?, 'MKT2101', ?, 'read', 3, 'ฟังเทป 3', 60, 92, 0)")
      .run(planId, yesterday, planId, yesterday, planId, addDaysISO(today, 2));

    const res = await call(u, "POST", "/studyplan/reschedule");
    expect(res.body).toEqual({ rescheduled: 1, noTime: ["MKT2101"], expired: [] });

    const tasks = (await tasksOf(u)).tasks as Array<{ date: string; task_type: string; lecture_no: number | null }>;
    // Tape 1 moves to today+1, Tape 2 stays overdue (noTime), Tape 3 stays on today+2 (never evicted), and today's review stays untouched.
    expect(tasks.find((t) => t.lecture_no === 1)?.date).toBe(addDaysISO(today, 1));
    expect(tasks.find((t) => t.lecture_no === 2)?.date).toBe(yesterday);
    expect(tasks.find((t) => t.lecture_no === 3)?.date).toBe(addDaysISO(today, 2));
    expect(tasks.some((t) => t.date === today && t.task_type === "review")).toBe(true);
  });
});
