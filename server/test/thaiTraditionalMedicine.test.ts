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
import { curriculumSupport, curriculumView } from "../src/curriculum/service.js";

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

describe("Bachelor of Thai Traditional Medicine (พท.บ., Special Programme)", () => {
  it("adds the programme under Faculty of Science without altering the 12 existing B.Sc. programmes or inventing TTM courses", () => {
    const user = findOrCreateUser(db, { email: `ttm-${++seq}@test` });
    const sciPrograms = db
      .prepare("SELECT id, degree, total_credits, campus FROM programs WHERE faculty_id = 'fac-sci' ORDER BY id")
      .all() as { id: string; degree: string; total_credits: number; campus: string }[];

    expect(sciPrograms).toHaveLength(13);
    const bscPrograms = sciPrograms.filter((p) => p.id !== "central-science-thai-traditional-medicine");
    expect(bscPrograms).toHaveLength(12);
    expect(bscPrograms.every((p) => p.degree === "B.Sc.")).toBe(true);

    expect(sciPrograms.find((p) => p.id === "central-science-thai-traditional-medicine")).toEqual({
      id: "central-science-thai-traditional-medicine",
      degree: "พท.บ.",
      total_credits: 136,
      campus: "central",
    });

    // No guessed TTM courses or auto-pulled exam schedules
    expect(db.prepare("SELECT COUNT(*) AS n FROM courses WHERE code LIKE 'TTM%'").get()).toEqual({ n: 0 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM term_offerings WHERE course_code LIKE 'TTM%'").get()).toEqual({ n: 0 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM exams WHERE course_code LIKE 'TTM%'").get()).toEqual({ n: 0 });
    expect(db.prepare("SELECT 1 FROM curriculum_programs WHERE program_id = 'central-science-thai-traditional-medicine'").get()).toBeUndefined();

    // Support status stays pending/unsupported_cohort across all entry years
    for (const year of ["2562", "2565", "2569"]) {
      expect(
        curriculumSupport(db, {
          university_id: "ru",
          program_id: "central-science-thai-traditional-medicine",
          entry_year: year,
          entry_term: "1",
        }),
      ).toMatchObject({ status: "unsupported_cohort", verificationPending: true });
    }
    expect(user).toBeTruthy();
  });

  it("exposes the 136-credit structure and pending-plan status across catalog, onboarding, trail, term-courses, and cost-estimate", async () => {
    const user = findOrCreateUser(db, { email: `ttm-${++seq}@test` });
    const catalog = (await req(user, "/catalog/programs?campus=central&faculty_id=fac-sci")).body as any[];
    const ttm = catalog.find((p) => p.id === "central-science-thai-traditional-medicine");
    expect(ttm).toMatchObject({
      faculty_id: "fac-sci",
      degree: "พท.บ.",
      total_credits: 136,
      campus: "central",
      verification_pending: true,
      tracks: [],
    });

    const saved = await req(user, "/profile", "PUT", {
      university_id: "ru",
      campus: "central",
      faculty_id: "fac-sci",
      program_id: "central-science-thai-traditional-medicine",
      entry_year: "2569",
      entry_term: "1",
    });
    expect(saved.status).toBe(200);
    expect(saved.body.curriculum_support).toMatchObject({ status: "unsupported_cohort", verificationPending: true });

    const view = curriculumView(db, user)! as any;
    expect(view).toMatchObject({
      cohortSupported: false,
      verificationPending: true,
      programme: { id: "central-science-thai-traditional-medicine", totalCredits: 136, campus: "central" },
    });
    expect(view.structure.totalCredits).toBe(136);
    const catSum = view.structure.categories.reduce((sum: number, c: any) => sum + c.credits, 0);
    expect(catSum).toBe(136);
    expect(view.structure.categories.map((c: any) => [c.id, c.credits])).toEqual([
      ["ge", 30],
      ["specific", 100],
      ["free", 6],
    ]);
    expect(view.structure.categories[0].subgroups.map((s: any) => s.credits)).toEqual([9, 6, 9, 6]);
    expect(view.structure.categories[1].subgroups.map((s: any) => s.credits)).toEqual([43, 57]);
    expect(view.structure.graduationConditions[0].th).toContain("2.00");
    expect(view.structure.graduationConditions[0].th).toContain("60%");

    const trail = (await req(user, "/trail")).body;
    expect(trail).toMatchObject({
      available: false,
      reason: "UNSUPPORTED_COHORT",
      curriculum: {
        cohortSupported: false,
        verificationPending: true,
        programme: { id: "central-science-thai-traditional-medicine", totalCredits: 136 },
      },
    });

    const picker = (await req(user, "/term-courses")).body;
    expect(picker.planningState).toBe("UNSUPPORTED_COHORT");
    expect(picker.groups).toEqual([{ id: "CURRENT_OFFERINGS", category: "OFFERED", name_th: "วิชาที่เปิดสอนเทอมนี้", name_en: "Courses offered this term" }]);
    expect((await req(user, "/term-courses", "PUT", { codes: ["RAM1101"] })).status).toBe(200);

    const cost = (await req(user, "/cost-estimate")).body;
    expect(cost.projection).toBeNull();
    expect(cost.projection_unavailable_reason).toBe("UNSUPPORTED_COHORT");
    expect(cost.semester.total).toBeGreaterThan(0);
  });

  it("renders verification-pending status and credit structure in client CurriculumControls without cohort 0–0 wording", async () => {
    const { programmeYearSupported } = await import(new URL("../../client/src/components/CurriculumControls.tsx", import.meta.url).href);
    expect(programmeYearSupported({ id: "central-science-thai-traditional-medicine", verification_pending: true, entry_from: null, entry_to: null } as any, "2569", "1")).toBe(false);
    expect(programmeYearSupported({ id: "bus-acc", entry_from: null, entry_to: null } as any, "2569", "1")).toBe(true);

    const controlsSrc = readFileSync(new URL("../../client/src/components/CurriculumControls.tsx", import.meta.url), "utf8");
    expect(controlsSrc).toContain("current.verificationPending");
    expect(controlsSrc).toContain("current.structure");
    expect(controlsSrc).toContain("โครงสร้างหน่วยกิตหลักสูตร");
  });
});
