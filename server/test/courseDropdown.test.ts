import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { setSetting } from "../src/api.js";
import { createNotesRouter } from "../src/notes.js";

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
  app.use("/api", createNotesRouter(db));

  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server?.close();
  db?.close();
});

function createStudent(
  programId: string | null,
  opts: { entryYear?: string | null; track?: string | null; universityId?: string | null } = {},
) {
  const user = findOrCreateUser(db, { email: `dropdown-${++seq}@test` });
  db.prepare(
    `UPDATE user_profiles
     SET university_id = ?, program_id = ?, entry_year = ?, curriculum_track = ?, onboarded = 1
     WHERE user_id = ?`,
  ).run(opts.universityId ?? "ru", programId, opts.entryYear ?? "69", opts.track ?? null, user);
  return user;
}

async function getCourses(user: string) {
  const res = await fetch(`${base}/courses`, { headers: { "x-user": user } });
  expect(res.status).toBe(200);
  const body = (await res.json()) as {
    courses: { code: string; name_th: string; name_en: string | null; category: string }[];
  };
  return body.courses;
}

describe("GET /api/courses dropdown across programme types", () => {
  it("returns non-empty courses for structure-only Special Programmes with zero program_courses", async () => {
    const polSpecial = createStudent("central-pol-government-special");
    const initial = await getCourses(polSpecial);
    expect(initial.length).toBeGreaterThan(100);
    expect(initial.some((c) => c.code === "POL1101")).toBe(true);
    expect(initial.some((c) => c.code === "RAM1101")).toBe(true);

    // Selecting one course in plan_items must not collapse the dropdown to only that one course.
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'POL1101')").run(polSpecial);
    const withPlan = await getCourses(polSpecial);
    expect(withPlan.length).toBeGreaterThan(100);
    expect(withPlan.some((c) => c.code === "RAM1101")).toBe(true);

    const ttm = createStudent("central-science-thai-traditional-medicine");
    const ttmCourses = await getCourses(ttm);
    expect(ttmCourses.length).toBeGreaterThan(100);
    expect(ttmCourses.some((c) => c.code === "RAM1101")).toBe(true);
  });

  it.each([
    ["central-nursing-bns", "standard", "NUS1101"],
    ["central-iis-ba-english", "standard", "ILE2103"],
    ["central-iis-bba-badge", "standard", "IBA1001"],
    ["central-iis-ba-magic", "standard", "MGC1001"],
    ["central-engineering-civil", "standard", "CVE2103"],
    ["central-education-psychology", "industrial", "PSY2401"],
  ])("populates %s (%s) from curriculumCatalogue even when program_courses is empty or omits FREE electives", async (programId, track, expectedCode) => {
    const user = createStudent(programId, { track });
    const courses = await getCourses(user);
    expect(courses.length).toBeGreaterThan(100);
    expect(courses.some((c) => c.code === expectedCode)).toBe(true);
    expect(courses.some((c) => c.category === "FREE")).toBe(true);
    expect(new Set(courses.map((c) => c.code)).size).toBe(courses.length);
  });

  it("never returns empty for multi-track or unsupported-cohort curriculum_programs users with zero program_courses", async () => {
    const psychNoTrack = createStudent("central-education-psychology", { track: null });
    expect((await getCourses(psychNoTrack)).length).toBeGreaterThan(100);

    const nursingOlder = createStudent("central-nursing-bns", { entryYear: "64", track: "standard" });
    const olderCourses = await getCourses(nursingOlder);
    expect(olderCourses.length).toBeGreaterThan(100);
    expect(olderCourses.some((c) => c.code === "RAM1101")).toBe(true);
  });

  it("merges the student's chosen plan_items and retake_exams courses (including catalogue_only courses)", async () => {
    const user = createStudent("law", { track: "standard" });
    // Pick a catalogue_only course from Nursing and add one to plan_items and one to retake_exams.
    const hidden = db
      .prepare("SELECT code FROM courses WHERE code LIKE 'NUS%' AND catalogue_only = 1 ORDER BY code LIMIT 2")
      .all() as { code: string }[];
    expect(hidden).toHaveLength(2);

    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', ?)").run(user, hidden[0].code);
    db.prepare(
      "INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus) VALUES (?, ?, '1/69', '1/69', 'central')",
    ).run(user, hidden[1].code);

    const courses = await getCourses(user);
    const codes = courses.map((c) => c.code);
    expect(codes).toContain(hidden[0].code);
    expect(codes).toContain(hidden[1].code);
    expect(codes).toContain("LAW1102");
    expect(codes).toEqual([...codes].sort((a, b) => a.localeCompare(b)));
  });

  it("respects regional campus offerings and still falls back if the active term has no offerings", async () => {
    const regionalUnsupported = createStudent("reg-law", { entryYear: "60" });
    expect((await getCourses(regionalUnsupported)).length).toBeGreaterThan(0);

    const structureOnly = createStudent("central-science-thai-traditional-medicine");
    setSetting(db, "current_term_id", "2/99");
    try {
      const courses = await getCourses(structureOnly);
      expect(courses.length).toBeGreaterThan(100);
    } finally {
      setSetting(db, "current_term_id", "2/69");
    }
  });
});
