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

describe("Faculty of Law — Special Programme (นิติศาสตร์ ภาคพิเศษ)", () => {
  it("registers central-law-special and reg-law-special under fac-law without altering regular law or reg-law", () => {
    const lawPrograms = db
      .prepare("SELECT id, name_th, degree, total_credits, campus FROM programs WHERE faculty_id = 'fac-law' ORDER BY id")
      .all() as { id: string; name_th: string; degree: string; total_credits: number; campus: string }[];

    expect(lawPrograms.find((p) => p.id === "law")).toMatchObject({
      id: "law",
      total_credits: 140,
      campus: "central",
    });
    expect(lawPrograms.find((p) => p.id === "reg-law")).toMatchObject({
      id: "reg-law",
      total_credits: 140,
      campus: "regional",
    });
    expect(lawPrograms.find((p) => p.id === "central-law-special")).toEqual({
      id: "central-law-special",
      name_th: "นิติศาสตร์ (ภาคพิเศษ)",
      degree: "LL.B.",
      total_credits: 140,
      campus: "central",
    });
    expect(lawPrograms.find((p) => p.id === "reg-law-special")).toEqual({
      id: "reg-law-special",
      name_th: "นิติศาสตร์ (ภาคพิเศษ)",
      degree: "LL.B.",
      total_credits: 140,
      campus: "regional",
    });

    for (const id of ["central-law-special", "reg-law-special"]) {
      expect(db.prepare("SELECT 1 FROM curriculum_programs WHERE program_id = ?").get(id)).toBeUndefined();
      expect(
        curriculumSupport(db, {
          university_id: "ru",
          program_id: id,
          entry_year: "2569",
          entry_term: "2",
        }),
      ).toMatchObject({ status: "unsupported_cohort", verificationPending: true });
    }
  });

  it.each([
    ["central", "central-law-special"],
    ["regional", "reg-law-special"],
  ] as const)(
    "%s (%s): exposes 140-credit structure, suppresses MR30 classes & finals, and lets students save own Block Course exam dates",
    async (campus, programId) => {
      const user = findOrCreateUser(db, { email: `law-special-${campus}-${++seq}@test` });
      const catalog = (await req(user, `/catalog/programs?campus=${campus}&faculty_id=fac-law`)).body as any[];
      const special = catalog.find((p) => p.id === programId);
      expect(special).toMatchObject({
        faculty_id: "fac-law",
        degree: "LL.B.",
        total_credits: 140,
        campus,
        verification_pending: true,
        tracks: [],
      });

      const saved = await req(user, "/profile", "PUT", {
        university_id: "ru",
        campus,
        faculty_id: "fac-law",
        program_id: programId,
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
        programme: { id: programId, totalCredits: 140, campus },
      });
      expect(view.structure.totalCredits).toBe(140);
      expect(view.structure.separateSchedule).toBe(true);
      expect(view.structure.categories.map((c: any) => [c.id, c.credits])).toEqual([
        ["ge", 30],
        ["specific", 104],
        ["free", 6],
      ]);

      const trail = (await req(user, "/trail")).body;
      expect(trail).toMatchObject({
        available: false,
        reason: "UNSUPPORTED_COHORT",
        curriculum: {
          cohortSupported: false,
          verificationPending: true,
          programme: { id: programId, totalCredits: 140 },
        },
      });

      const cost = (await req(user, "/cost-estimate")).body;
      expect(cost.projection).toBeNull();
      expect(cost.projection_unavailable_reason).toBe("UNSUPPORTED_COHORT");

      const picker = (await req(user, "/term-courses")).body;
      expect(picker.planningState).toBe("UNSUPPORTED_COHORT");
      expect(picker.facultyManaged).toBe(true);
      expect(picker.separateSchedule).toBe(true);
      expect(picker.facultyId).toBe("fac-law");

      const law1101 = picker.options.find((o: any) => o.code === "LAW1101");
      expect(law1101).toBeTruthy();
      expect(law1101.classes).toBe("");
      expect(law1101.class_status).toBe("unknown");
      expect(law1101.exam_date).toBeNull();
      expect(law1101.exam_slot).toBeNull();
      expect(law1101.exam_status).toBe("faculty_arranged");
      expect(law1101.offering_status).toBe("listed");

      const putCourses = await req(user, "/term-courses", "PUT", { codes: ["LAW1101", "RAM1101"] });
      expect(putCourses.status).toBe(200);
      expect(putCourses.body.warnings.filter((w: any) => w.code === "LAW1101" || w.code === "RAM1101")).toEqual([]);

      const week = (await req(user, "/schedule/week")).body;
      expect(week.separateSchedule).toBe(true);
      expect(week.classes).toEqual([]);
      expect(week.noScheduledLectures).toEqual([]);
      expect(week.unscheduledCourses.map((c: any) => c.course_code)).toEqual(["LAW1101", "RAM1101"]);

      const examsBefore = (await req(user, "/exams")).body;
      expect(examsBefore.exams).toEqual([]);
      expect(examsBefore.facultyArranged.map((e: any) => e.course_code)).toEqual(["LAW1101", "RAM1101"]);
      expect(examsBefore.mine.map((m: any) => ({ code: m.course_code, final: m.final, facultySet: m.facultySet }))).toEqual([
        { code: "LAW1101", final: null, facultySet: true },
        { code: "RAM1101", final: null, facultySet: true },
      ]);

      const saveOwn = await req(user, "/my-exams/LAW1101", "PUT", {
        exam_date: "2027-02-21",
        start_time: "09:00",
        end_time: "12:00",
        seat: "Room 302",
      });
      expect(saveOwn.status).toBe(200);
      expect(saveOwn.body.exams.find((m: any) => m.course_code === "LAW1101")).toMatchObject({
        own: { date: "2027-02-21", start: "09:00", end: "12:00" },
        seat: "Room 302",
      });

      const ics = buildFeed(db, user, new Date("2026-12-18T00:00:00Z"));
      expect(ics).not.toContain("UID:class-2-69-LAW1101");
      expect(ics).not.toContain("UID:final-2-69-LAW1101");
      expect(ics).toContain("UID:own-2-69-LAW1101@termtrail");
    },
  );

  it("wires Law Special Programme hints in TermCourses, Week, and i18n with TH/EN parity", () => {
    const tc = readFileSync(new URL("../../client/src/components/TermCourses.tsx", import.meta.url), "utf8");
    const week = readFileSync(new URL("../../client/src/screens/Week.tsx", import.meta.url), "utf8");
    const i18n = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");

    expect(tc).toContain("tc.facultyManagedLawSpecial");
    expect(week).toContain("week.unscheduledHintSpecial");
    expect(i18n.split('"tc.facultyManagedLawSpecial":').length - 1).toBe(2);
    expect(i18n.split('"week.unscheduledHintSpecial":').length - 1).toBe(2);
  });
});
