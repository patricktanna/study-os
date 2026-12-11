import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { courseHistory, saveCourseHistory } from "../src/courseHistory.js";
import { curriculumCatalogue } from "../src/curriculum/catalogue.js";
import { curriculumState } from "../src/curriculum/service.js";
import { allocate } from "../src/curriculum/requirements.js";
import { createRetakeExamsRouter } from "../src/retakeExams.js";
import { createCreditTransfersRouter } from "../src/creditTransfers.js";

let db: DB;
let server: Server;
let base = "";
let seq = 0;

beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as unknown as { user: { id: string } }).user = { id: String(req.headers["x-user"] ?? "") };
    next();
  });
  app.use("/api", createRetakeExamsRouter(db));
  app.use("/api", createCreditTransfersRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server?.close();
  db?.close();
});

function newStudent(programId = "hum-english", entryYear = "68") {
  const user = findOrCreateUser(db, { email: `ram1205-${++seq}@test.invalid` });
  db.prepare(
    "UPDATE user_profiles SET university_id='ru',faculty_id='fac-hum',program_id=?,entry_year=?,entry_term='1',curriculum_track='standard',onboarded=1 WHERE user_id=?",
  ).run(programId, entryYear, user);
  return user;
}

async function req(user: string, path: string, method = "GET", body?: unknown) {
  const res = await fetch(base + path, {
    method,
    headers: { "x-user": user, ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, body: await res.json() as Record<string, any> };
}

describe("RAM1205 (Logical Thinking / การคิดเชิงตรรกะ)", () => {
  it("is present in courses with catalogue_only=0, aligned with seed reset and catalogue.json, and not fabricated into 2/69 offerings", () => {
    const expected = {
      code: "RAM1205",
      name_th: "การคิดเชิงตรรกะ",
      name_en: "Logical Thinking",
      credits: 3,
      category: "GE",
      choose_group: "GE_THINK",
      catalogue_only: 0,
    };
    const row = db
      .prepare("SELECT code, name_th, name_en, credits, category, choose_group, catalogue_only FROM courses WHERE code = 'RAM1205'")
      .get();
    expect(row).toEqual(expected);

    seedDatabase(db, { reset: true });
    expect(
      db.prepare("SELECT code, name_th, name_en, credits, category, choose_group, catalogue_only FROM courses WHERE code = 'RAM1205'").get(),
    ).toEqual(expected);

    const catalogue = JSON.parse(readFileSync(new URL("../data/curricula/catalogue.json", import.meta.url), "utf8")) as {
      courses: Array<{ code: string; name_th: string; name_en: string; credits: number }>;
    };
    expect(catalogue.courses.find((c) => c.code === "RAM1205")).toEqual({
      code: "RAM1205",
      name_th: "การคิดเชิงตรรกะ",
      name_en: "Logical Thinking",
      credits: 3,
    });

    expect(db.prepare("SELECT 1 FROM term_offerings WHERE term_id='2/69' AND course_code='RAM1205'").get()).toBeUndefined();
    expect(db.prepare("SELECT 1 FROM course_offering_history WHERE term_id='1/69' AND course_code='RAM1205'").get()).toBeTruthy();
  });

  it("supports Passed Courses, ซ่อม 1/69 Retake auto-fill, Credit Transfers, and Trail FREE allocation", async () => {
    const user = newStudent("hum-english", "68");
    const histBefore = courseHistory(db, user);
    expect(histBefore.courses.find((c) => c.code === "RAM1205")).toMatchObject({
      code: "RAM1205",
      name_th: "การคิดเชิงตรรกะ",
      name_en: "Logical Thinking",
      credits: 3,
    });

    const saved = saveCourseHistory(db, user, {
      entries: [{ code: "RAM1205", term_id: "1/69" }],
      revision: histBefore.revision,
    });
    expect(saved.entries).toEqual([{ code: "RAM1205", term_id: "1/69" }]);

    const cat = curriculumCatalogue(db, user)!;
    expect(cat.courses.find((c) => c.code === "RAM1205")).toMatchObject({ code: "RAM1205", category: "FREE" });

    const state = curriculumState(db, user)!;
    const alloc = allocate(state.resolved!, new Set(["RAM1205"]), state.courses);
    expect(alloc.groups.find((g) => g.id === "free")?.codes).toContain("RAM1205");
    expect(alloc.unallocated).toEqual([]);

    const retakeUser = newStudent("hum-english", "68");
    const retakeRes = await req(retakeUser, "/retake-exams", "POST", { course_code: "RAM1205" });
    expect(retakeRes.status).toBe(201);
    expect(retakeRes.body.retake).toMatchObject({
      course_code: "RAM1205",
      name_th: "การคิดเชิงตรรกะ",
      retake_cycle: "ซ่อม 1/69",
      exam_date: "2027-01-24",
      exam_slot: "B",
      start_time: "14:00",
      end_time: "16:30",
    });

    const transferUser = newStudent("hum-english", "68");
    const transferRes = await req(transferUser, "/credit-transfers/courses", "POST", {
      course_code: "RAM1205",
      transfer_type: "internal",
      counts_in_gpa: true,
      grade: "A",
    });
    expect(transferRes.status).toBe(201);
    expect(transferRes.body.transfers[0]).toMatchObject({
      course_code: "RAM1205",
      name_th: "การคิดเชิงตรรกะ",
      credits: 3,
    });
  });
});
