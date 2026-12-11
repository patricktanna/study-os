import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createApiRouter, setSetting } from "../src/api.js";
import { createProfileCatalogRouter } from "../src/profileCatalog.js";
import { createCurriculumRouter } from "../src/curriculum/routes.js";
import { createTrailRouter } from "../src/trailRoutes.js";
import { createMyExamsRouter } from "../src/myExams.js";
import { buildFeed } from "../src/calendarFeed.js";
import { curriculumSupport, curriculumView, usesSeparateSchedule } from "../src/curriculum/service.js";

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
  for (const router of [
    createProfileCatalogRouter(db),
    createCurriculumRouter(db),
    createApiRouter(db),
    createTrailRouter(db),
    createMyExamsRouter(db),
  ]) {
    app.use("/api", router);
  }
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server?.close();
  db?.close();
});

async function req(user: string, path: string, method = "GET", body?: unknown) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { "content-type": "application/json", "x-user": user },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: (await res.json()) as any };
}

describe("Political Science — Government (Special Programme, การปกครอง ภาคพิเศษ)", () => {
  it("registers central-pol-government-special under fac-pol without altering regular political-science", () => {
    const polPrograms = db
      .prepare("SELECT id, name_th, degree, total_credits, campus FROM programs WHERE faculty_id = 'fac-pol' ORDER BY id")
      .all() as { id: string; name_th: string; degree: string; total_credits: number; campus: string }[];

    expect(polPrograms.find((p) => p.id === "political-science")).toMatchObject({
      id: "political-science",
      total_credits: 126,
      campus: "central",
    });
    expect(polPrograms.find((p) => p.id === "central-pol-government-special")).toEqual({
      id: "central-pol-government-special",
      name_th: "การปกครอง (ภาคพิเศษ)",
      degree: "B.Pol.Sc.",
      total_credits: 126,
      campus: "central",
    });
    expect(
      db.prepare("SELECT 1 FROM curriculum_programs WHERE program_id = 'central-pol-government-special'").get(),
    ).toBeUndefined();

    expect(
      curriculumSupport(db, {
        university_id: "ru",
        program_id: "central-pol-government-special",
        entry_year: "2569",
        entry_term: "2",
      }),
    ).toMatchObject({ status: "unsupported_cohort", verificationPending: true });
  });

  it("exposes 126-credit structure and suppresses central MR30 daytime classes & finals while letting students save own exam dates", async () => {
    const user = findOrCreateUser(db, { email: `pol-special-${++seq}@test` });
    const catalog = (await req(user, "/catalog/programs?campus=central&faculty_id=fac-pol")).body as any[];
    const special = catalog.find((p) => p.id === "central-pol-government-special");
    expect(special).toMatchObject({
      faculty_id: "fac-pol",
      degree: "B.Pol.Sc.",
      total_credits: 126,
      campus: "central",
      verification_pending: true,
      tracks: [],
    });

    const saved = await req(user, "/profile", "PUT", {
      university_id: "ru",
      campus: "central",
      faculty_id: "fac-pol",
      program_id: "central-pol-government-special",
      entry_year: "2569",
      entry_term: "2",
    });
    expect(saved.status).toBe(200);
    expect(saved.body.curriculum_support).toMatchObject({ status: "unsupported_cohort", verificationPending: true });
    expect(usesSeparateSchedule(db, user)).toBe(true);

    const view = curriculumView(db, user)! as any;
    expect(view).toMatchObject({
      cohortSupported: false,
      verificationPending: true,
      programme: { id: "central-pol-government-special", totalCredits: 126, campus: "central" },
    });
    expect(view.structure.totalCredits).toBe(126);
    expect(view.structure.separateSchedule).toBe(true);
    expect(view.structure.categories.map((c: any) => [c.id, c.credits])).toEqual([
      ["ge", 30],
      ["specific", 84],
      ["free", 12],
    ]);

    const trail = (await req(user, "/trail")).body;
    expect(trail).toMatchObject({
      available: false,
      reason: "UNSUPPORTED_COHORT",
      curriculum: {
        cohortSupported: false,
        verificationPending: true,
        programme: { id: "central-pol-government-special", totalCredits: 126 },
      },
    });

    const cost = (await req(user, "/cost-estimate")).body;
    expect(cost.projection).toBeNull();
    expect(cost.projection_unavailable_reason).toBe("UNSUPPORTED_COHORT");

    // Pick POL1101 + RAM1101 (both exist in central MR30 term_offerings with central lecture times & final dates).
    const picker = (await req(user, "/term-courses")).body;
    expect(picker.planningState).toBe("UNSUPPORTED_COHORT");
    expect(picker.facultyManaged).toBe(true);
    expect(picker.separateSchedule).toBe(true);
    expect(picker.facultyId).toBe("fac-pol");

    const pol1101 = picker.options.find((o: any) => o.code === "POL1101");
    expect(pol1101).toBeTruthy();
    expect(pol1101.classes).toBe("");
    expect(pol1101.class_status).toBe("unknown");
    expect(pol1101.exam_date).toBeNull();
    expect(pol1101.exam_slot).toBeNull();
    expect(pol1101.exam_status).toBe("faculty_arranged");
    expect(pol1101.offering_status).toBe("listed");

    const putCourses = await req(user, "/term-courses", "PUT", { codes: ["POL1101", "RAM1101"] });
    expect(putCourses.status).toBe(200);
    expect(putCourses.body.warnings.filter((w: any) => w.code === "POL1101" || w.code === "RAM1101")).toEqual([]);

    // Weekly schedule never pulls regular central MR30 daytime lectures.
    const week = (await req(user, "/schedule/week")).body;
    expect(week.separateSchedule).toBe(true);
    expect(week.classes).toEqual([]);
    expect(week.noScheduledLectures).toEqual([]);
    expect(week.unscheduledCourses.map((c: any) => c.course_code)).toEqual(["POL1101", "RAM1101"]);

    // Exams never pull central MR30 finals and allow entering own Special Programme exam date/time.
    const examsBefore = (await req(user, "/exams")).body;
    expect(examsBefore.exams).toEqual([]);
    expect(examsBefore.facultyArranged.map((e: any) => e.course_code)).toEqual(["POL1101", "RAM1101"]);
    expect(examsBefore.mine.map((m: any) => ({ code: m.course_code, final: m.final, facultySet: m.facultySet }))).toEqual([
      { code: "POL1101", final: null, facultySet: true },
      { code: "RAM1101", final: null, facultySet: true },
    ]);

    const saveOwn = await req(user, "/my-exams/POL1101", "PUT", {
      exam_date: "2027-02-14",
      start_time: "18:00",
      end_time: "20:00",
      seat: "SB501",
    });
    expect(saveOwn.status).toBe(200);
    expect(saveOwn.body.exams.find((m: any) => m.course_code === "POL1101")).toMatchObject({
      own: { date: "2027-02-14", start: "18:00", end: "20:00" },
      seat: "SB501",
    });

    // Calendar ICS feed omits central MR30 VEVENTs and includes student-entered own exam.
    const ics = buildFeed(db, user, new Date("2026-12-11T00:00:00Z"));
    expect(ics).not.toContain("UID:class-2-69-POL1101");
    expect(ics).not.toContain("UID:final-2-69-POL1101");
    expect(ics).toContain("UID:own-2-69-POL1101@termtrail");
  });

  it("wires Special Programme hints in TermCourses, Week, and i18n with TH/EN parity", () => {
    const tc = readFileSync(new URL("../../client/src/components/TermCourses.tsx", import.meta.url), "utf8");
    const week = readFileSync(new URL("../../client/src/screens/Week.tsx", import.meta.url), "utf8");
    const i18n = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");

    expect(tc).toContain("tc.facultyManagedPolSpecial");
    expect(week).toContain("week.unscheduledHintSpecial");
    expect(i18n.split('"tc.facultyManagedPolSpecial":').length - 1).toBe(2);
    expect(i18n.split('"week.unscheduledHintSpecial":').length - 1).toBe(2);
  });
});
