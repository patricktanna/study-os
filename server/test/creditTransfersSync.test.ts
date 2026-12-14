import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createTrailRouter } from "../src/trailRoutes.js";
import { createCreditTransfersRouter } from "../src/creditTransfers.js";
import { createPlannerRouter, gradesFor } from "../src/planner.js";
import { courseHistory } from "../src/courseHistory.js";
import { passedCourses, setPassedList } from "../src/results.js";
import { setSetting } from "../src/api.js";
import { curriculumInput } from "../src/curriculum/service.js";
import { resolveRequirements } from "../src/curriculum/requirements.js";
import { createStagePolicy, stageContext } from "../src/curriculum/stagePolicy.js";

let db: DB, server: Server, base = "", serial = 0;

beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  setSetting(db, "current_term_id", "2/69");
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as unknown as { user: { id: string } }).user = { id: String(req.headers["x-student"]) };
    next();
  });
  app.use("/api", createTrailRouter(db));
  app.use("/api", createCreditTransfersRouter(db));
  app.use("/api", createPlannerRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server?.close();
  db?.close();
});

function createStudent(programId: string, entryYear = "2569") {
  const id = findOrCreateUser(db, { email: `transfer-sync-${++serial}@test` });
  db.prepare(
    "UPDATE user_profiles SET university_id='ru', program_id=?, entry_year=?, entry_term='2', onboarded=1 WHERE user_id=?",
  ).run(programId, entryYear, id);
  setSetting(db, "grade_scale", JSON.stringify([{ grade: "A", points: 4 }, { grade: "B", points: 3 }]), id);
  return id;
}

async function req(id: string, path: string, method = "GET", body?: unknown) {
  const res = await fetch(`${base}/${path}`, {
    method,
    headers: { "content-type": "application/json", "x-student": id },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, body: (await res.json()) as any };
}

describe("credit transfers stay counted in planner, prerequisites and passed history", () => {
  it("counts external transfers in trail & passed history without affecting GPA, and protects them when saving history", async () => {
    const id = createStudent("bus-acc", "2569");
    const before = (await req(id, "trail")).body;
    const beforeCodes: string[] = before.trail.terms.flatMap((t: any) => t.items.map((i: any) => i.code));
    expect(beforeCodes).toContain("MGT2101");

    // Add external transfer for required course MGT2101 with reference grade 'A' (excluded from GPA by default)
    const added = await req(id, "credit-transfers/courses", "POST", {
      course_code: "MGT2101",
      transfer_type: "external",
      grade: "A",
      source_institution: "Another University",
    });
    expect(added.status).toBe(201);

    // Counted in passedCourses, trail planner, and history summary — excluded from GPA
    expect(passedCourses(db, id)).toContain("MGT2101");
    expect(gradesFor(db, id).gpa).toMatchObject({ gpa: null, totalCredits: 0 });
    expect(gradesFor(db, id).ungradedTransferCredits).toBe(3);

    const afterTransfer = (await req(id, "trail")).body;
    const afterCodes: string[] = afterTransfer.trail.terms.flatMap((t: any) => t.items.map((i: any) => i.code));
    expect(afterCodes).not.toContain("MGT2101");
    expect(afterTransfer.trail.credits.done).toBeGreaterThanOrEqual(before.trail.credits.done + 3);

    // Appears in course history as transferredEntries & included in summary count
    const hist = (await req(id, "trail/history")).body;
    expect(hist.transferredEntries).toContainEqual({ code: "MGT2101", term_id: null });
    expect(hist.entries).toEqual([]);
    expect(hist.summary).toMatchObject({ count: 1, transferredCount: 1, undatedCount: 0 });

    // Saving an empty editable history or setPassedList([]) MUST NOT erase transferred courses
    const saved = await req(id, "trail/history", "PUT", { entries: [], revision: courseHistory(db, id).revision });
    expect(saved.status).toBe(200);
    expect(passedCourses(db, id)).toContain("MGT2101");

    setPassedList(db, id, []);
    expect(passedCourses(db, id)).toContain("MGT2101");

    // Even if passed_courses row was somehow deleted directly, credit_transfers still counts in planner
    db.prepare("DELETE FROM passed_courses WHERE user_id = ? AND course_code = 'MGT2101'").run(id);
    expect(passedCourses(db, id)).toContain("MGT2101");
    const afterOrphan = (await req(id, "trail")).body;
    expect(afterOrphan.trail.terms.flatMap((t: any) => t.items.map((i: any) => i.code))).not.toContain("MGT2101");
  });

  it("applies category exemptions in legacy BBA trail planner", async () => {
    const id = createStudent("bus-acc", "2569");
    const before = (await req(id, "trail")).body;
    const addEx = await req(id, "credit-transfers/exemptions", "POST", {
      category: "FREE",
      credits: 6,
      source_institution: "Prior Diploma",
    });
    expect(addEx.status).toBe(201);
    const after = (await req(id, "trail")).body;
    expect(after.trail.credits.left).toBe(before.trail.credits.left - 6);
    expect(after.exemptionSummary).toEqual({
      credits: 6,
      fullTotalCredits: before.trail.credits.total,
      byCategory: { FREE: 6 },
    });
    const freeOutline = after.outline.groups.find((g: any) => g.category === "FREE");
    expect(freeOutline).toMatchObject({ required: 6, earned: 6, exemptCredits: 6, complete: true });
  });

  it("counts orphaned credit_transfers in versioned curricula too", async () => {
    const id = createStudent("law", "2569");
    const added = await req(id, "credit-transfers/courses", "POST", {
      course_code: "LAW1101",
      transfer_type: "external",
    });
    expect(added.status).toBe(201);
    // Simulate previously unsynced passed_courses row
    db.prepare("DELETE FROM passed_courses WHERE user_id = ? AND course_code = 'LAW1101'").run(id);

    const trail = (await req(id, "trail")).body;
    expect(trail.available).toBe(true);
    const plannedCodes: string[] = trail.trail.terms.flatMap((t: any) => t.items.map((i: any) => i.code));
    expect(plannedCodes).not.toContain("LAW1101");
    expect(trail.passedCount).toBeGreaterThanOrEqual(1);
  });

  it("clears remainingEarlier codes for categories fully satisfied by credit_exemptions", () => {
    const id = createStudent("reg-mgt", "2569");
    const input = curriculumInput(db, id)!;
    const courses = new Map(input.courses.map((c) => [c.code, c]));
    const resolved = resolveRequirements(input.programme, input.track, input.selections, input.minors, courses);
    const policy = createStagePolicy(input, resolved, courses);
    const stageWithoutExemption = stageContext(policy, new Set(), resolved, courses, "2/69", new Set(input.regionalCodes));
    expect(stageWithoutExemption.remainingEarlier.get("MGT2201")).toContain("RAM1111");

    const stageWithGeExemption = stageContext(policy, new Set(), resolved, courses, "2/69", new Set(input.regionalCodes), { GE: 30 });
    expect(stageWithGeExemption.remainingEarlier.get("MGT2201")).not.toContain("RAM1111");
    expect(stageWithGeExemption.remainingEarlier.get("MGT2201")).toContain("DBC2101");
  });

  it("supports searching and transferring ACC3353 and space-normalized RAM1000, and exposes curriculum outlines", async () => {
    const id = createStudent("bus-acc", "2564");

    const searchAcc = await req(id, "credit-transfers/search?q=ACC3353");
    expect(searchAcc.status).toBe(200);
    expect(searchAcc.body.courses.some((c: any) => c.code === "ACC3353" && c.credits === 3)).toBe(true);

    const searchRam = await req(id, "credit-transfers/search?q=ram%201000");
    expect(searchRam.status).toBe(200);
    expect(searchRam.body.courses.some((c: any) => c.code === "RAM1000")).toBe(true);

    const addRam = await req(id, "credit-transfers/courses", "POST", {
      course_code: "ram 1000",
      transfer_type: "external",
    });
    expect(addRam.status).toBe(201);
    expect(addRam.body.transfers.some((t: any) => t.course_code === "RAM1000")).toBe(true);

    const addAcc = await req(id, "credit-transfers/courses", "POST", {
      course_code: "ACC3353",
      transfer_type: "external",
    });
    expect(addAcc.status).toBe(201);
    expect(addAcc.body.transfers.some((t: any) => t.course_code === "ACC3353")).toBe(true);

    const legacyTrail = (await req(id, "trail")).body;
    expect(legacyTrail.available).toBe(true);
    expect(legacyTrail.outline.groups.map((g: any) => g.category)).toEqual(["GE", "CORE", "MAJOR_REQ", "MAJOR_ELEC", "FREE"]);
    const majorReq = legacyTrail.outline.groups.find((g: any) => g.category === "MAJOR_REQ");
    expect(majorReq.kind).toBe("required");
    expect(majorReq.allowed).toContain("ACC2201");
    expect(legacyTrail.outline.courseMeta.ACC2201).toMatchObject({ credits: 3 });
    const ge = legacyTrail.outline.groups.find((g: any) => g.category === "GE");
    expect(ge.codes).toContain("RAM1000");
    const majorElec = legacyTrail.outline.groups.find((g: any) => g.category === "MAJOR_ELEC");
    expect(majorElec.codes).toContain("ACC3353");

    const lawId = createStudent("law", "2569");
    const lawTrail = (await req(lawId, "trail")).body;
    expect(lawTrail.curriculum.groups.some((g: any) => g.kind === "required")).toBe(true);
    expect(lawTrail.curriculum.courseMeta.LAW1101).toMatchObject({ credits: 2 });

    // 2/2568 Law student transferring pre-2565 GE course SOC1003 from Pre-degree into FREE electives
    const preDegLawId = createStudent("law", "2568");
    db.prepare("UPDATE user_profiles SET entry_term='2' WHERE user_id=?").run(preDegLawId);
    const searchSoc = await req(preDegLawId, "credit-transfers/search?q=SOC1003");
    expect(searchSoc.status).toBe(200);
    expect(searchSoc.body.courses.some((c: any) => c.code === "SOC1003" && c.name_th === "สังคมวิทยาและมานุษยวิทยาเบื้องต้น" && c.credits === 3)).toBe(true);

    const addSoc = await req(preDegLawId, "credit-transfers/courses", "POST", {
      course_code: "SOC1003",
      transfer_type: "internal",
      counts_in_gpa: true,
      grade: "B",
    });
    expect(addSoc.status).toBe(201);
    expect(addSoc.body.transfers.some((t: any) => t.course_code === "SOC1003" && t.counts_in_gpa === true)).toBe(true);

    const preDegTrail = (await req(preDegLawId, "trail")).body;
    expect(preDegTrail.curriculum.groups.find((g: any) => g.id === "free")).toMatchObject({ earned: 3, codes: ["SOC1003"] });
    expect(preDegTrail.curriculum.unallocatedPassed).toEqual([]);
    expect(preDegTrail.trail.credits).toMatchObject({ total: 140, done: 3, left: 137 });
  });
});
