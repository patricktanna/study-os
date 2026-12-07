/**
 * Tripwires for the storage promises (owner 2026-12-02, decisions 4(b)-(d)), read from the source:
 * the clean-ups are wired in, and a new piece of code that writes files, stores a picture or
 * reaches into the upload folder fails here until someone has looked at it and added it on purpose.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";

const src = new URL("../src/", import.meta.url);
const read = (f: string) => readFileSync(new URL(f, src), "utf8");
const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const files = () => readdirSync(src).filter((f) => f.endsWith(".ts")).sort();

describe("the storage clean-ups are wired in", () => {
  it("secure_delete in openDb, the one-time VACUUM before the server answers, the sweep every hour", () => {
    expect(code("db.ts")).toMatch(/db\.pragma\("secure_delete = ON"\)/);
    const index = code("index.ts");
    const vacuum = index.indexOf("vacuumOnce(db, env.dbPath)");
    expect(vacuum).toBeGreaterThan(index.indexOf("const db = openDb(env.dbPath)"));
    expect(vacuum).toBeLessThan(index.indexOf("app.use(express.json"));
    expect(index).toMatch(/if \(isProd\) scheduleRetention\(db, \{ dbPath: env\.dbPath, uploadDir: env\.uploadDir/);
    const retention = code("retention.ts");
    expect(retention).toMatch(/runUploadSweep\(db, uploadDir, now\)/);
    expect(retention).toMatch(/cleanStoredImagesOnce\(db, uploadDir\)/);
  });

  it("the pre-VACUUM copy goes into backups/, where every file is deleted at 14 days", () => {
    const m = code("dbMaintenance.ts");
    expect(m).toMatch(/join\(dir, "backups"\)/);
    expect(m).toMatch(/before-vacuum-\$\{stamp\}\.db/);
    expect(m).not.toMatch(/studyos-/); // not a "daily" name: the 14-day age rule applies (backup.ts)
  });
});

describe("only these files write files, and every picture goes through storedImages.ts", () => {
  /** Files that write to disk, and what they write. */
  const WRITERS: Record<string, string> = {
    "backup.ts": "the daily copy of the database into backups/ (VACUUM INTO a temporary name, then renamed; live rows only)",
    "materials.ts": "uploaded documents (pictures through documentPicture) and rendered page images (stripImageMetadata)",
    "notes.ts": "note photos (notePhoto) and drawn pages (stripImageMetadata)",
    "storedImages.ts": "the one-time clean of pictures stored before",
    "logRetention.ts": "server logs into dated files (no student content beyond what logs hold), and when they were last moved",
    "deletionJournal.ts": "the deletions journal beside the database: SHA-256 of account ids and times, nothing else",
    "exportAccountCli.ts": "the owner's copy of ONE student's data, asked for by email, into a new folder only he can read (never the upload folder: it only copies FROM it)",
  };
  it("a new file writer must be added here on purpose", () => {
    const writers = files().filter((f) => /\bwriteFile(Sync)?\(|\brename(Sync)?\(|\.toFile\(|createWriteStream\(|copyFile(Sync)?\(|appendFile(Sync)?\(/.test(code(f)));
    expect(writers).toEqual(Object.keys(WRITERS).sort());
  });

  it("the routes that store pictures use the cleaners, and the ink of lecture marks is cleaned on every write", () => {
    expect(code("notes.ts")).toMatch(/notePhoto\(file\.buffer\)/);
    expect(code("notes.ts")).toMatch(/stripImageMetadata\(files\[handwritingIndex\]\.buffer\)/);
    expect(code("notes.ts")).not.toMatch(/sharp\([^)]*\)[^;]*\.jpeg\(\{ quality: 91 \}\)/); // the old in-place pipeline
    expect(code("materials.ts")).toMatch(/documentPicture\(buf\)/);
    expect(code("materials.ts")).toMatch(/stripImageMetadata\(await renderPdfPage/);
    const ink = code("lectureAnnotations.ts");
    expect(ink.match(/Buffer\.from\([^)]*png/g)).toEqual(['Buffer.from(png']); // only inside cleanInk
    expect(ink).toMatch(/assertClean\(stripPngMetadata\(Buffer\.from\(png, "base64"\)\)\)/);
  });

  it("only these files reach into the upload folder", () => {
    const users = files().filter((f) => /\buploadDir\b/.test(code(f)));
    // noticeFollowUp.ts, like retention.ts, only hands the folder to deleteAccount;
    // systemHealth.ts only sums byte sizes via statSync (read-only storage telemetry).
    expect(users).toEqual([
      "accountDelete.ts", "accountReset.ts", "deleteAccountCli.ts", "env.ts", "exportAccountCli.ts", "index.ts", "materials.ts",
      "notes.ts", "noticeFollowUp.ts", "retention.ts", "sketchRoutes.ts", "systemHealth.ts", "uploadFiles.ts",
    ]);
  });

  it("files leave the upload folder only through uploadFiles.ts (or a failed save's own cleanup)", () => {
    const unlinkers = files().filter((f) => /\bunlink(Sync)?\(/.test(code(f)));
    expect(unlinkers).toEqual(["backup.ts", "logRetention.ts", "materials.ts", "notes.ts", "storedImages.ts", "uploadFiles.ts"]);
    expect(code("notes.ts").match(/\bunlink\(/g)).toHaveLength(1); // the half-saved note's photos
  });
});
