import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { curriculumSupport, programmeDefinition } from "../src/curriculum/service.js";

let dir: string;
let db: DB;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "finearts-opto-"));
  db = openDb(join(dir, "studyos.db"));
  seedDatabase(db, { reset: false });
});

afterAll(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("Faculty of Fine and Applied Arts (fac-finearts) & Faculty of Optometry (fac-opto)", () => {
  it("registers both faculties and all 4 programmes with verified credit totals", () => {
    const facs = db
      .prepare("SELECT id, code, name_th FROM faculties WHERE id IN ('fac-finearts', 'fac-opto') ORDER BY id")
      .all() as { id: string; code: string; name_th: string }[];
    expect(facs).toEqual([
      { id: "fac-finearts", code: "FINEARTS", name_th: "คณะศิลปกรรมศาสตร์" },
      { id: "fac-opto", code: "OPTO", name_th: "คณะทัศนมาตรศาสตร์" },
    ]);

    const progs = db
      .prepare("SELECT id, faculty_id, degree, total_credits, campus FROM programs WHERE faculty_id IN ('fac-finearts', 'fac-opto') ORDER BY id")
      .all() as { id: string; faculty_id: string; degree: string; total_credits: number; campus: string }[];
    expect(progs).toEqual([
      { id: "central-finearts-popular-music", faculty_id: "fac-finearts", degree: "B.F.A.", total_credits: 120, campus: "central" },
      { id: "central-finearts-thai-dance", faculty_id: "fac-finearts", degree: "B.F.A.", total_credits: 126, campus: "central" },
      { id: "central-finearts-thai-music", faculty_id: "fac-finearts", degree: "B.F.A.", total_credits: 126, campus: "central" },
      { id: "central-optometry-od", faculty_id: "fac-opto", degree: "O.D.", total_credits: 238, campus: "central" },
    ]);
  });

  it("supports verified cohorts and has valid curriculum definitions", () => {
    expect(programmeDefinition(db, "central-optometry-od", 2569)?.totalCredits).toBe(238);
    expect(programmeDefinition(db, "central-finearts-popular-music", 2569)?.tracks.map((t) => t.id)).toEqual(["performance", "songwriting"]);
    expect(programmeDefinition(db, "central-finearts-thai-music", 2569)?.totalCredits).toBe(126);
    expect(programmeDefinition(db, "central-finearts-thai-dance", 2569)?.tracks.map((t) => t.id)).toEqual(["male", "female"]);

    for (const [programId, years] of [
      ["central-optometry-od", ["2563", "2566", "2569"]],
      ["central-finearts-popular-music", ["2566", "2568", "2569"]],
      ["central-finearts-thai-music", ["2565", "2567", "2569"]],
      ["central-finearts-thai-dance", ["2565", "2567", "2569"]],
    ] as const) {
      for (const year of years) {
        expect(curriculumSupport(db, { university_id: "ru", program_id: programId, entry_year: year, entry_term: "1" })).toMatchObject({
          status: "verified",
        });
      }
    }
  });

  it("keeps all OPT*/FAR*/MSP*/TCM*/TPA* courses catalogue_only=1 globally so they do not leak into other faculties' FREE pools", () => {
    const leaked = db
      .prepare("SELECT code FROM courses WHERE (code LIKE 'OPT%' OR code LIKE 'FAR%' OR code LIKE 'MSP%' OR code LIKE 'TCM%' OR code LIKE 'TPA%') AND catalogue_only = 0")
      .all() as { code: string }[];
    expect(leaked).toEqual([]);
  });
});
