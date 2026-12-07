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
      const user = newUser("law", "69");
      const r = await req(user, "/profile", "PUT", {
        university_id: "ru", campus: "central", faculty_id: "fac-law",
        program_id: "law", entry_year: year, entry_term: "1",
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
});
