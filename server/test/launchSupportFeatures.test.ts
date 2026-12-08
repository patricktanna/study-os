import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createApiRouter, setSetting } from "../src/api.js";
import { createProfileCatalogRouter } from "../src/profileCatalog.js";
import { createCurriculumRouter } from "../src/curriculum/routes.js";
import { createTrailRouter } from "../src/trailRoutes.js";
import { createPlannerRouter, gradesFor } from "../src/planner.js";
import { createRetakeExamsRouter } from "../src/retakeExams.js";
import { createCreditTransfersRouter } from "../src/creditTransfers.js";
import { createCalendarFeedRouter, buildFeed } from "../src/calendarFeed.js";
import { createStudyPlanRouter } from "../src/studyplan.js";
import { examReminders } from "../src/universityReminders.js";
import { curriculumProgress } from "../src/curriculum/service.js";
import { courseResults, passedCreditsByCategory } from "../src/results.js";
import { resetAccount } from "../src/accountReset.js";

let db: DB, server: Server, base = "", seq = 0;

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
  app.use("/api", createProfileCatalogRouter(db));
  app.use("/api", createCurriculumRouter(db));
  app.use("/api", createApiRouter(db));
  app.use("/api", createTrailRouter(db));
  app.use("/api", createPlannerRouter(db));
  app.use("/api", createRetakeExamsRouter(db));
  app.use("/api", createCreditTransfersRouter(db));
  app.use("/api", createCalendarFeedRouter(db));
  app.use("/api", createStudyPlanRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => { server?.close(); db?.close(); });

function newUser(programId = "law", entryYear = "69") {
  const id = findOrCreateUser(db, { email: `launch-support-${++seq}@test` });
  const facultyId = programId.startsWith("bus-") ? "fac-bus" : programId.includes("education") ? "fac-edu" : "fac-law";
  db.prepare("UPDATE user_profiles SET university_id='ru', faculty_id=?, program_id=?, entry_year=?, entry_term='1', onboarded=1 WHERE user_id=?")
    .run(facultyId, programId, entryYear, id);
  setSetting(db, "grade_scale", JSON.stringify([{ grade: "A", points: 4 }, { grade: "B", points: 3 }, { grade: "C", points: 2 }]), id);
  return id;
}

async function req(user: string, path: string, method = "GET", body?: unknown) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { "content-type": "application/json", "x-user": user },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: await res.json() as any };
}

describe("launch support open items (7 Dec 2026)", () => {
  it("provides cohort-versioned Psychology (Counseling & I/O) plans across 2562–2569 with cohort PRs, elective rules, and department notes", async () => {
    const user = newUser("bus-mkt", "69");
    const eduPrograms = (await req(user, "/catalog/programs?campus=central&faculty_id=fac-edu")).body as any[];
    expect(eduPrograms.some((p) => p.id === "central-education-psychology")).toBe(true);

    // Verify all 8 cohorts (2562–2569): 139 credits for 2562–2565, 138 credits for 2566–2569
    for (const [year, expectedCredits] of [
      ["2562", 139], ["2563", 139], ["2564", 139], ["2565", 139],
      ["2566", 138], ["2567", 138], ["2568", 138], ["2569", 138],
    ] as const) {
      const saved = await req(user, "/profile", "PUT", {
        university_id: "ru", campus: "central", faculty_id: "fac-edu",
        program_id: "central-education-psychology", entry_year: year, entry_term: "1",
        curriculum_track: "counselling",
      });
      expect(saved.status, year).toBe(200);
      expect(saved.body.curriculum_support, year).toMatchObject({ status: "verified", entryYear: Number(year) });

      const curr = await req(user, "/curriculum");
      expect(curr.status, year).toBe(200);
      expect(curr.body.programme.totalCredits, year).toBe(expectedCredits);
      expect(curr.body.tracks.map((t: any) => t.id), year).toEqual(["counselling", "industrial"]);
    }

    // Counseling track (2569): excludes Psychology minor, notes MR30 PSY4298 check, builds full 138-credit trail
    const setCouns = await req(user, "/curriculum", "PUT", { trackId: "counselling", selections: { minor: "hum-minor-history" }, approvals: [], preferences: [] });
    expect(setCouns.status).toBe(200);
    const currCouns = await req(user, "/curriculum");
    expect(currCouns.body.choices.find((c: any) => c.id === "minor")?.options.some((o: any) => o.id === "education-psychology")).toBe(false);
    expect(currCouns.body.notes.some((n: any) => n.th.includes("PSY4298"))).toBe(true);
    const trailCouns = await req(user, "/trail");
    expect(trailCouns.status).toBe(200);
    expect(trailCouns.body.available).toBe(true);
    expect(trailCouns.body.trail.credits.total).toBe(138);
    expect(trailCouns.body.trail.unplaced).toEqual([]);

    // I/O track (2569): supports both practicum (PSY4499) and research (PSY4497), prefers undisputed 7 electives
    const setIO = await req(user, "/curriculum", "PUT", { trackId: "industrial", selections: { minor: "hum-minor-history", capstone: "practicum" }, approvals: [], preferences: [] });
    expect(setIO.status).toBe(200);
    const currIO = await req(user, "/curriculum");
    expect(currIO.body.notes.some((n: any) => n.th.includes("7 วิชา"))).toBe(true);
    const trailIO = await req(user, "/trail");
    expect(trailIO.status).toBe(200);
    expect(trailIO.body.available).toBe(true);
    expect(trailIO.body.trail.unplaced).toEqual([]);
    const ioPlannedCodes = trailIO.body.trail.terms.flatMap((t: any) => t.items.map((i: any) => i.code));
    expect(ioPlannedCodes).toContain("PSY4499");
    expect(ioPlannedCodes).not.toContain("PSY4402");
    expect(ioPlannedCodes).not.toContain("PSY4498");
    expect(ioPlannedCodes).not.toContain("HRM3208");

    // 2565 Counseling cohort: uses 139 credits (PSY3203 + STA2003/ENG1001 + 8 electives incl. PSY2502–2504)
    await req(user, "/profile", "PUT", {
      university_id: "ru", campus: "central", faculty_id: "fac-edu",
      program_id: "central-education-psychology", entry_year: "2565", entry_term: "1",
      curriculum_track: "counselling",
    });
    const set65 = await req(user, "/curriculum", "PUT", { trackId: "counselling", selections: { minor: "hum-minor-history" }, approvals: [], preferences: [] });
    expect(set65.status).toBe(200);
    const trail65 = await req(user, "/trail");
    expect(trail65.body.available).toBe(true);
    expect(trail65.body.trail.credits.total).toBe(139);
    const codes65 = trail65.body.trail.terms.flatMap((t: any) => t.items.map((i: any) => i.code));
    expect(codes65).toContain("PSY3203");
    expect(codes65).toContain("STA2003");
    expect(codes65).toContain("ENG1001");
  }, 30_000);

  it("lets older students (IDs 62–64) onboard with their real entry year and record 2562–2564 history without applying 2569 rules", async () => {
    for (const year of ["2562", "2563", "2564"]) {
      const user = newUser("political-science", "69");
      const r = await req(user, "/profile", "PUT", {
        university_id: "ru", campus: "central", faculty_id: "fac-pol",
        program_id: "political-science", entry_year: year, entry_term: "1",
      });
      expect(r.status).toBe(200);
      expect(r.body.curriculum_support).toMatchObject({ status: "unsupported_cohort", entryYear: Number(year) });
      const hist = await req(user, "/trail/history");
      expect(hist.status).toBe(200);
      const shortY = year.slice(2);
      const saveHist = await req(user, "/trail/history", "PUT", {
        entries: [{ code: "RAM1111", term_id: `1/${shortY}` }],
        revision: hist.body.revision,
      });
      expect(saveHist.status).toBe(200);
      expect(saveHist.body.entries).toEqual([{ code: "RAM1111", term_id: `1/${shortY}` }]);
    }
  });

  it("tracks retake exams separately from regular finals, checks clashes, feeds calendar & reminders, and passes without duplicate credits", async () => {
    const user = newUser("bus-mkt", "68");
    // Record an initial failed attempt in 1/69
    db.prepare("INSERT INTO enrollments (user_id, course_code, term_id, status, grade) VALUES (?, 'ACC1103', '1/69', 'FAILED', NULL)").run(user);
    // Register a current-term course with a known exam date to check clash detection
    const offeredExam = db.prepare("SELECT course_code, datetime_start, datetime_end FROM exams WHERE term_id='2/69' LIMIT 1").get() as { course_code: string; datetime_start: string; datetime_end: string };
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', ?)").run(user, offeredExam.course_code);
    const examDate = offeredExam.datetime_start.slice(0, 10);
    const startHm = offeredExam.datetime_start.slice(11, 16);
    const endHm = offeredExam.datetime_end.slice(11, 16);

    const created = await req(user, "/retake-exams", "POST", {
      course_code: "ACC1103", original_term_id: "1/69", retake_cycle: "ซ่อม 1/69",
      exam_date: examDate, start_time: startHm, end_time: endHm, seat: "VPB 201",
    });
    expect(created.status).toBe(201);
    const retakeId = created.body.retake.id as number;

    // Duplicate cycle rejected
    const dup = await req(user, "/retake-exams", "POST", {
      course_code: "ACC1103", original_term_id: "1/69", retake_cycle: "ซ่อม 1/69",
    });
    expect(dup.status).toBe(409);

    // Exams endpoint includes retake + detects clash with regular final on same date/time
    const exams = await req(user, "/exams");
    expect(exams.body.retakes).toHaveLength(1);
    expect(exams.body.clashes.some((c: any) => c.date === examDate && c.courses.includes("ACC1103"))).toBe(true);

    // Calendar feed and university reminders include the dated pending retake
    const feed = buildFeed(db, user);
    expect(feed).toContain("สอบซ่อม ACC1103");
    const reminders = examReminders(db, user, "2026-12-07");
    expect(reminders.some((r) => r.key.startsWith(`retake:${retakeId}:`))).toBe(true);

    // Mark retake PASSED with grade B: updates shared results ledger with no duplicate credits
    const passed = await req(user, `/retake-exams/${retakeId}`, "PATCH", { status: "PASSED", grade: "B" });
    expect(passed.status).toBe(200);
    expect(passed.body.retake.status).toBe("PASSED");
    const accPasses = courseResults(db, user).filter((r) => r.course_code === "ACC1103" && r.status === "PASSED");
    expect(accPasses).toHaveLength(1);
    expect(accPasses[0].grade).toBe("B");

    // Passing again on another retake record never duplicates credits
    const second = await req(user, "/retake-exams", "POST", {
      course_code: "ACC1103", original_term_id: "1/69", retake_cycle: "ซ่อมพิเศษ 1/69",
    });
    await req(user, `/retake-exams/${second.body.retake.id}`, "PATCH", { status: "PASSED", grade: "A" });
    expect(courseResults(db, user).filter((r) => r.course_code === "ACC1103" && r.status === "PASSED")).toHaveLength(1);

    // Delete works cleanly
    const del = await req(user, `/retake-exams/${retakeId}`, "DELETE");
    expect(del.status).toBe(200);
    expect(del.body.retakes).toHaveLength(1);
  });

  it("handles external vs internal credit transfers (GPA rules) and category-level block exemptions in degree progress", async () => {
    const user = newUser("law", "69");
    const beforeProgress = curriculumProgress(db, user)!;

    // 1. External transfer: excluded from GPA by default even if reference grade supplied
    const ext = await req(user, "/credit-transfers/courses", "POST", {
      course_code: "RAM1111", transfer_type: "external", grade: "A",
      source_institution: "มหาวิทยาลัยอื่น", source_course_code: "ENG101",
    });
    expect(ext.status).toBe(201);
    expect(ext.body.transfers[0]).toMatchObject({ course_code: "RAM1111", counts_in_gpa: false, grade: "A" });
    expect(gradesFor(db, user).gpa.gpa).toBeNull();
    expect(courseResults(db, user).some((r) => r.course_code === "RAM1111" && r.status === "PASSED")).toBe(true);

    // 2. Internal transfer with counts_in_gpa = true: enters GPA
    const intl = await req(user, "/credit-transfers/courses", "POST", {
      course_code: "LAW1101", transfer_type: "internal", counts_in_gpa: true, grade: "A",
      source_institution: "รหัสเดิม ม.รามฯ",
    });
    expect(intl.status).toBe(201);
    expect(gradesFor(db, user).gpa.gpa).toBe(4);

    // 3. Category-level block exemption (e.g. 6 credits of FREE electives): reduces remaining credits without inventing course codes
    const beforeFree = curriculumProgress(db, user)!;
    const ex = await req(user, "/credit-transfers/exemptions", "POST", {
      category: "FREE", credits: 6, source_institution: "ปริญญาตรีใบที่ 2", note: "ยกเว้นวิชาเลือกเสรี 6 หน่วยกิต",
    });
    expect(ex.status).toBe(201);
    expect(ex.body.summary).toMatchObject({ transferCount: 2, exemptionCount: 1, exemptionCredits: 6 });

    const afterFree = curriculumProgress(db, user)!;
    expect(afterFree.credits).toBe(beforeFree.credits + 6);
    expect(afterFree.remaining).toBe(beforeFree.remaining - 6);
    expect(passedCreditsByCategory(db, user).FREE).toBeGreaterThanOrEqual(6);
    // And total credits earned vs initial includes both transferred courses + exemption
    expect(afterFree.credits).toBeGreaterThan(beforeProgress.credits);

    // Reset account wipes all retakes, transfers, and exemptions cleanly
    resetAccount(db, user);
    expect((await req(user, "/credit-transfers")).body.summary.totalCredits).toBe(0);
    expect((await req(user, "/retake-exams")).body.retakes).toEqual([]);
  });

  it("auto-fills official ซ่อม 1/69 Central & Regional retake dates, hides class times, plans retake review, and auto-counts retake costs", async () => {
    // 1. Official RU retake_offerings counts from migration 093
    const centralCount = (db.prepare("SELECT COUNT(*) AS n FROM retake_offerings WHERE retake_cycle='ซ่อม 1/69' AND campus='central'").get() as { n: number }).n;
    const regionalCount = (db.prepare("SELECT COUNT(*) AS n FROM retake_offerings WHERE retake_cycle='ซ่อม 1/69' AND campus='regional'").get() as { n: number }).n;
    expect(centralCount).toBe(2587);
    expect(regionalCount).toBeGreaterThanOrEqual(240);

    // 2. Central student toggles ACC1101 as retake-only (no manual date supplied)
    const centralUser = newUser("bus-mkt", "68");
    const lookupCentral = await req(centralUser, "/retake-offerings?code=ACC1101");
    expect(lookupCentral.status).toBe(200);
    expect(lookupCentral.body.offering).toMatchObject({
      campus: "central", course_code: "ACC1101", exam_date: "2027-01-25", exam_slot: "A", start_time: "09:30", end_time: "12:00",
    });

    const added = await req(centralUser, "/retake-exams", "POST", { course_code: "ACC1101" });
    expect(added.status).toBe(201);
    expect(added.body.retake).toMatchObject({
      course_code: "ACC1101", retake_cycle: "ซ่อม 1/69", campus: "central",
      exam_date: "2027-01-25", exam_slot: "A", start_time: "09:30", end_time: "12:00",
    });

    // Faculty-arranged course (ACC2133) keeps exam_date null and records official note
    const facArr = await req(centralUser, "/retake-exams", "POST", { course_code: "ACC2133" });
    expect(facArr.status).toBe(201);
    expect(facArr.body.retake.exam_date).toBeNull();
    expect(facArr.body.retake.note).toContain("คณะจัดสอบเอง");

    // 3. Timetable hides class times for retake-only courses (not in plan_items)
    const week = await req(centralUser, "/schedule/week");
    expect(week.status).toBe(200);
    expect(week.body.classes).toEqual([]);

    // 4. Study plan generates review tasks ahead of the Jan 25 retake date even with no regular plan_items
    const gen = await req(centralUser, "/studyplan/generate", "POST", {});
    expect(gen.status).toBe(200);
    const plan = await req(centralUser, "/studyplan");
    expect(plan.status).toBe(200);
    expect(plan.body.tasks.some((t: any) => t.course_code === "ACC1101")).toBe(true);

    // 5. Costs auto-counts pending retakes (2 courses × 3 cr = 6 cr -> Central: 200 + 6*25 = 350)
    const costCentral = await req(centralUser, "/cost-estimate");
    expect(costCentral.status).toBe(200);
    expect(costCentral.body.pending_retakes).toBe(2);
    expect(costCentral.body.semester).toMatchObject({ retake_courses: 2, retake_credits: 6, retake_fee: 350 });

    // 6. Regional student gets Regional ซ่อม 1/69 date (2027-02-06 slot B 13:00–15:30) and Regional retake fee (3*25 + 60 = 135)
    const regUser = findOrCreateUser(db, { email: `launch-support-regional-${++seq}@test` });
    db.prepare("UPDATE user_profiles SET university_id='ru', faculty_id='fac-bus', program_id='reg-mgt', entry_year='68', entry_term='1', onboarded=1 WHERE user_id=?").run(regUser);
    const addedReg = await req(regUser, "/retake-exams", "POST", { course_code: "ACC1101" });
    expect(addedReg.status).toBe(201);
    expect(addedReg.body.retake).toMatchObject({
      course_code: "ACC1101", campus: "regional", exam_date: "2027-02-06", exam_slot: "B", start_time: "13:00", end_time: "15:30",
    });
    const costReg = await req(regUser, "/cost-estimate");
    expect(costReg.body.pending_retakes).toBe(1);
    expect(costReg.body.semester).toMatchObject({ retake_courses: 1, retake_credits: 3, retake_fee: 135 });
  });

  it("lets legacy BBA students find and select offered Central RU courses outside program_courses (e.g. ACC1101 & ANT3057)", async () => {
    const bbaUser = newUser("bus-mkt", "69");
    const picker = await req(bbaUser, "/term-courses");
    expect(picker.status).toBe(200);
    const acc = (picker.body.options as any[]).find((o) => o.code === "ACC1101");
    const ant = (picker.body.options as any[]).find((o) => o.code === "ANT3057");
    expect(acc).toMatchObject({ code: "ACC1101", category: "OTHER", exam_date: "2027-03-15", exam_slot: "A" });
    expect(ant).toMatchObject({ code: "ANT3057", category: "OTHER", exam_date: "2027-03-20", exam_slot: "A" });
    // Major courses still keep their original categories
    const mkt = (picker.body.options as any[]).find((o) => o.code === "MKT2101");
    expect(mkt?.category).not.toBe("OTHER");
    // Student can save ACC1101 & ANT3057 as actual current-term courses
    const saved = await req(bbaUser, "/term-courses", "PUT", { codes: ["ACC1101", "ANT3057"] });
    expect(saved.status).toBe(200);
    expect(saved.body.chosen).toEqual(["ACC1101", "ANT3057"]);
  });

  it("switches a regular current-term course to retake-only atomically and lists unscheduled chosen courses in /schedule/week", async () => {
    const user = newUser("bus-mkt", "68");
    // Choose ACC1101 (has lectures) + a course with empty sessions (not tagged ไม่มีบรรยาย)
    db.prepare("INSERT OR IGNORE INTO courses(code, name_th, name_en, credits, category) VALUES('TST9901', 'วิชาทดสอบไม่มีตารางสอน', 'Unscheduled Fixture', 3, 'FREE')").run();
    db.prepare("INSERT OR REPLACE INTO term_offerings(term_id, course_code, credits, name_en, sessions) VALUES('2/69', 'TST9901', 3, 'Unscheduled Fixture', '[]')").run();
    await req(user, "/term-courses", "PUT", { codes: ["ACC1101", "TST9901"] });

    const beforeWeek = await req(user, "/schedule/week");
    expect(beforeWeek.status).toBe(200);
    expect(beforeWeek.body.classes.some((c: any) => c.course_code === "ACC1101")).toBe(true);
    expect(beforeWeek.body.unscheduledCourses.map((c: any) => c.course_code)).toEqual(["TST9901"]);

    // Switch ACC1101 from regular term course to retake-only
    const switched = await req(user, "/retake-exams", "POST", {
      course_code: "ACC1101",
      original_term_id: "1/69",
      retake_cycle: "ซ่อม 1/69",
      switch_from_regular: true,
    });
    expect(switched.status).toBe(201);
    expect(switched.body.retake.exam_date).toBe("2027-01-25");

    // Regular term courses no longer include ACC1101; weekly classes no longer show ACC1101
    const afterPicker = await req(user, "/term-courses");
    expect(afterPicker.body.chosen).toEqual(["TST9901"]);
    const afterWeek = await req(user, "/schedule/week");
    expect(afterWeek.body.classes.some((c: any) => c.course_code === "ACC1101")).toBe(false);
    const afterExams = await req(user, "/exams");
    expect(afterExams.body.exams.some((e: any) => e.course_code === "ACC1101")).toBe(false);
    expect(afterExams.body.retakes.some((r: any) => r.course_code === "ACC1101")).toBe(true);
  });
});
