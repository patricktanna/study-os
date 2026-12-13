import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import Database from "better-sqlite3";
import express from "express";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";
import { createProfileCatalogRouter } from "../src/profileCatalog.js";
import { buildCurriculumTrail } from "../src/curriculum/engine.js";
import { allocate } from "../src/curriculum/requirements.js";
import {
  curriculumInput,
  curriculumState,
  curriculumSupport,
  curriculumView,
  programmeDefinition,
  validateRegistration,
} from "../src/curriculum/service.js";
import { setPassedList } from "../src/results.js";

let db: DB, server: Server, base = "", serial = 0;

beforeAll(async () => {
  db = openDb(":memory:");
  seedDatabase(db, { reset: false });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { id: String(req.headers["x-student"] ?? "") } as Express.User;
    next();
  });
  app.use("/api", createProfileCatalogRouter(db));
  server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  db?.close();
});

function createStudent(
  entryYear: string,
  selections: Record<string, string> = {
    "ge-foreign-language": "english",
    "major-elective": "regular",
    minor: "eco-minor-economics",
  },
  programId = "mass-communication",
) {
  const id = findOrCreateUser(db, { email: `mcs-2564-${++serial}@test.invalid` });
  db.prepare(
    "UPDATE user_profiles SET university_id='ru', faculty_id='fac-mass', program_id=?, entry_year=?, entry_term='1', curriculum_track='standard', curriculum_selections=?, trail_target='2/80', trail_summers=1, trail_max=22, onboarded=1 WHERE user_id=?",
  ).run(programId, entryYear, JSON.stringify(selections), id);
  return id;
}

describe("Central Mass Communication (สื่อสารมวลชน, 2562–2564 / MCS*)", () => {
  it("preserves existing 2565–2569 definitions, other programmes, and student records during migration 134", () => {
    const previous = new Database(":memory:");
    const directory = new URL("../migrations/", import.meta.url);
    try {
      previous.pragma("foreign_keys=OFF");
      for (const file of readdirSync(directory).filter((f) => f.endsWith(".sql") && f < "134_").sort()) {
        previous.exec(readFileSync(new URL(file, directory), "utf8"));
      }
      previous.pragma("foreign_keys=ON");
      seedDatabase(previous, { reset: false });
      const user = findOrCreateUser(previous, { email: "mcs-migration-preserve@test.invalid" });
      previous
        .prepare("UPDATE user_profiles SET university_id='ru', faculty_id='fac-mass', program_id='mass-communication', entry_year='66', entry_term='1', curriculum_track='standard', onboarded=1 WHERE user_id=?")
        .run(user);
      previous.prepare("INSERT INTO passed_courses(user_id, course_code, grade, term_id) VALUES (?, 'CDM1101', 'A', '1/66')").run(user);
      previous.prepare("INSERT INTO plan_items(user_id, course_code, term_id) VALUES (?, 'CDM2103', '2/69')").run(user);

      const othersBefore = previous.prepare("SELECT * FROM curriculum_programs WHERE program_id <> 'mass-communication' ORDER BY program_id").all();
      const modernBefore = programmeDefinition(previous, "mass-communication", 2566)!;
      const profileBefore = previous.prepare("SELECT * FROM user_profiles WHERE user_id = ?").get(user);

      previous.exec(readFileSync(new URL("134_mass_comm_cohorts_2562_2564.sql", directory), "utf8"));

      expect(previous.prepare("SELECT * FROM curriculum_programs WHERE program_id <> 'mass-communication' ORDER BY program_id").all()).toEqual(othersBefore);
      expect(programmeDefinition(previous, "mass-communication", 2566)).toEqual(modernBefore);
      expect(previous.prepare("SELECT * FROM user_profiles WHERE user_id = ?").get(user)).toEqual(profileBefore);
      expect(previous.pragma("foreign_key_check")).toEqual([]);
    } finally {
      previous.close();
    }
  });

  it.each([2562, 2563, 2564])("resolves %i to 144-credit สื่อสารมวลชน (MCS*) without altering 2565–2569 CDM*", (year) => {
    expect(curriculumSupport(db, { program_id: "mass-communication", entry_year: String(year) })).toMatchObject({
      status: "verified",
      entryFrom: 2562,
      entryTo: 2564,
    });
    expect(curriculumSupport(db, { program_id: "mass-communication", entry_year: "2561" }).status).toBe("unsupported_cohort");

    const def = programmeDefinition(db, "mass-communication", year)!;
    expect(def.name_th).toBe("สื่อสารมวลชน");
    expect(def.name_en).toBe("Mass Communication");
    expect(def.totalCredits).toBe(144);
    expect(def.tracks[0].requirements.map((r) => [r.category, r.credits])).toEqual([
      ["GE", 45],
      ["MAJOR_REQ", 36],
      ["MAJOR_ELEC", 30],
      ["MINOR", 21],
      ["FREE", 12],
    ]);

    const id = createStudent(String(year));
    const view = curriculumView(db, id)!;
    expect(view.cohortSupported).toBe(true);
    expect(view.programme).toMatchObject({ name_th: "สื่อสารมวลชน", name_en: "Mass Communication", totalCredits: 144 });
    const req = view.groups.find((g) => g.id === "major-required")!;
    expect(req.required).toBe(36);
    expect(req.allowed).toHaveLength(12);
    expect(req.allowed).toContain("MCS1150");
    expect(req.allowed).toContain("MCS4170");
    expect(view.groups.filter((g) => g.category === "GE").reduce((n, g) => n + g.required, 0)).toBe(45);
    expect(view.groups.filter((g) => g.category === "MAJOR_ELEC").reduce((n, g) => n + g.required, 0)).toBe(30);
    expect(view.groups.filter((g) => g.category === "MINOR").reduce((n, g) => n + g.required, 0)).toBe(21);
    expect(view.groups.find((g) => g.category === "FREE")?.required).toBe(12);
    expect((view.courseMeta as Record<string, { name_th: string }>).MCS1150?.name_th).toBe("การสื่อสารมวลชนเบื้องต้น");

    // 2565+ CDM FREE pool must remain free of pre-2565/MCS*-only codes
    const modernId = createStudent("2566", { minor: "eco-minor-economics", capstone: "regular" });
    const modernFree = curriculumView(db, modernId)!.groups.find((g) => g.category === "FREE")!.allowed;
    for (const legacyCode of ["MCS1150", "MCS1251", "GLY1003", "LIS1001", "PHI1003", "THA1001", "RAM1000"]) {
      expect(modernFree).not.toContain(legacyCode);
    }
  });

  it("plans a complete 144-credit 2564 degree across regular, internship, and project-seminar pathways", () => {
    for (const pathway of ["regular", "internship", "project-seminar"] as const) {
      const id = createStudent("2564", {
        "ge-foreign-language": "english",
        "major-elective": pathway,
        minor: "bus-minor-management",
      });
      const state = curriculumState(db, id)!;
      const input = curriculumInput(db, id)!;
      const trail = buildCurriculumTrail(input);
      expect(trail.unplaced).toEqual([]);
      expect(trail.finishTerm).not.toBeNull();
      expect(trail.credits).toEqual({ total: 144, done: 0, thisTerm: 0, left: 144 });
      expect(trail.terms.reduce((n, t) => n + t.credits, 0)).toBe(144);
      expect(trail.terms.every((t) => t.credits <= t.max)).toBe(true);
      const planned = trail.terms.flatMap((t) => t.items.flatMap((i) => (i.code ? [i.code] : [])));
      expect(planned).toContain("ENG1001");
      expect(planned).toContain("ENG1002");
      expect(planned).toContain("MCS1150");
      if (pathway === "internship") expect(planned).toContain("MCS4901");
      if (pathway === "project-seminar") {
        expect(planned).toContain("MCS4902");
        expect(planned).toContain("MCS4903");
      }
      expect(allocate(state.resolved!, new Set(planned), state.courses).complete).toBe(true);
    }
  });

  it("enforces at least 15 credits of 3000+ major electives and MCS4903 co-requisite/100-credit rules", () => {
    const id = createStudent("2564");
    // 6 x 2000-level (18 cr) + 4 x 3000-level (12 cr) = 30 cr, but only 12 cr at 3000+ (short 3 cr)
    setPassedList(db, id, [
      "MCS1251", "MCS1260", "MCS1351", "MCS1352", "MCS1451", "MCS1460",
      "MCS3152", "MCS3180", "MCS3181", "MCS3182",
    ]);
    const shortView = curriculumView(db, id)!;
    const upperShort = shortView.groups.find((g) => g.id === "major-elective-upper")!;
    const otherShort = shortView.groups.find((g) => g.id === "major-elective-other")!;
    expect(upperShort.earned).toBe(12);
    expect(upperShort.complete).toBe(false);
    expect(otherShort.earned).toBe(15);
    expect(otherShort.complete).toBe(true);
    expect(shortView.groups.find((g) => g.category === "FREE")!.earned).toBe(3);

    // 5 x 2000-level (15 cr) + 5 x 3000-level (15 cr) = 30 cr complete
    setPassedList(db, id, [
      "MCS1251", "MCS1260", "MCS1351", "MCS1352", "MCS1451",
      "MCS3152", "MCS3180", "MCS3181", "MCS3182", "MCS3183",
    ]);
    const okView = curriculumView(db, id)!;
    expect(okView.groups.find((g) => g.id === "major-elective-upper")!.complete).toBe(true);
    expect(okView.groups.find((g) => g.id === "major-elective-other")!.complete).toBe(true);
    expect(okView.groups.find((g) => g.category === "FREE")!.earned).toBe(0);

    // MCS4903 registration check requires 100 credits, faculty contact, and MCS4901 or MCS4902 in same term
    const projId = createStudent("2564", {
      "ge-foreign-language": "english",
      "major-elective": "project-seminar",
      minor: "eco-minor-economics",
    });
    const issues = validateRegistration(db, projId, ["MCS4903"]);
    expect(issues[0]?.reasons).toEqual(
      expect.arrayContaining([
        "ต้องผ่านอย่างน้อย 100 หน่วยกิต",
        "ติดต่อคณะก่อนลงทะเบียนฝึกงาน/โครงงาน/สัมมนา",
      ]),
    );
    const pairedIssues = validateRegistration(db, projId, ["MCS4902", "MCS4903"]);
    expect(pairedIssues.find((i) => i.code === "MCS4903")?.reasons).not.toContain("MCS4901");
  });

  it("applies verified MCS* <-> CDM* equivalencies bidirectionally without double-counting", () => {
    const id64 = createStudent("2564");
    setPassedList(db, id64, ["CDM1101", "CDM2104", "CDM3106"]);
    const view64 = curriculumView(db, id64)!;
    const req64 = view64.groups.find((g) => g.id === "major-required")!;
    expect(req64.satisfiedBy).toMatchObject({
      MCS1150: "CDM1101",
      MCS3190: "CDM2104",
      MCS4170: "CDM3106",
    });
    expect(view64.groups.find((g) => g.category === "FREE")!.earned).toBe(0);

    const dupIssues = validateRegistration(db, id64, ["MCS1150"]);
    expect(dupIssues.find((i) => i.code === "MCS1150")?.reasons).toContain("บันทึกว่าผ่านวิชาเทียบเท่า (CDM1101) แล้ว");

    const id66 = createStudent("2566", { minor: "eco-minor-economics", capstone: "regular" });
    setPassedList(db, id66, ["MCS1150", "MCS3190", "MCS4170"]);
    const view66 = curriculumView(db, id66)!;
    const core66 = view66.groups.find((g) => g.id === "core")!;
    expect(core66.satisfiedBy).toMatchObject({
      CDM1101: "MCS1150",
      CDM2104: "MCS3190",
      CDM3106: "MCS4170",
    });
    expect(view66.groups.find((g) => g.category === "FREE")!.earned).toBe(0);
  });

  it("exposes สื่อสารมวลชน (2562–2564, 144 cr) in catalog, profile, and UI helpers (TH & EN)", async () => {
    const id64 = createStudent("2564");
    const programs = (await (await fetch(`${base}/catalog/programs?campus=central&faculty_id=fac-mass`, {
      headers: { "x-student": id64 },
    })).json()) as any[];
    expect(programs).toHaveLength(1);
    expect(programs[0].cohort_variants).toContainEqual(
      expect.objectContaining({
        name_th: "สื่อสารมวลชน",
        name_en: "Mass Communication",
        entry_from: 2562,
        entry_to: 2564,
        total_credits: 144,
      }),
    );

    const profile64 = (await (await fetch(`${base}/profile`, {
      headers: { "x-student": id64 },
    })).json()) as any;
    expect(profile64).toMatchObject({
      program_name: "สื่อสารมวลชน",
      program_name_en: "Mass Communication",
      curriculum_support: { status: "verified", entryFrom: 2562, entryTo: 2564 },
    });

    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { MultiTrackFacultyHint, programmeOptionLabel } = await import(
      new URL("../../client/src/components/CurriculumControls.tsx", import.meta.url).href
    );

    expect(programmeOptionLabel(programs[0], "th", "", "1", true)).toContain("สื่อสารมวลชน");
    expect(programmeOptionLabel(programs[0], "th", "2564", "1", true)).toBe("สื่อสารมวลชน (B.A., 144 หน่วยกิต)");
    expect(programmeOptionLabel(programs[0], "th", "2566", "1", true)).toBe("นิเทศศาสตร์และสื่อดิจิทัล (B.A., 126 หน่วยกิต)");
    expect(programmeOptionLabel(programs[0], "en", "2564", "1", true)).toBe("Mass Communication (B.A., 144 credits)");

    try {
      vi.stubGlobal("localStorage", { getItem: () => "th" });
      const htmlTh = renderToStaticMarkup(
        createElement(LanguageProvider, null, createElement(MultiTrackFacultyHint, { programs })),
      );
      expect(htmlTh).toContain("สื่อสารมวลชน");
      expect(htmlTh).toContain("2562–2564");

      vi.stubGlobal("localStorage", { getItem: () => "en" });
      const htmlEn = renderToStaticMarkup(
        createElement(LanguageProvider, null, createElement(MultiTrackFacultyHint, { programs })),
      );
      expect(htmlEn).toContain("Mass Communication");
      expect(htmlEn).toContain("2562–2564");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
