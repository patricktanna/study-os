/**
 * A student's own imported lecture transcripts (lecture_transcripts) are NEVER read by an offline
 * script or sent to AI (owner 2026-12-02, decision 8). Only the owner's shared transcripts are.
 * - Static: no script names that table except the quiz-bank generator's guard (and the curriculum
 *   importer, which only checks that no course it deletes is still in use, and has no AI); the
 *   generator opens databases only through connect(), which installs the guard.
 * - Runtime: the generator's own tests (scripts/test_lecture_quiz_bank.py) prove the guard refuses
 *   any read of the table, sources and bank files from it are refused before any model call, and an
 *   import still works under foreign keys.
 */
import { describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const scripts = (dir = "scripts"): string[] =>
  readdirSync(join(root, dir)).flatMap((f) => {
    const rel = join(dir, f);
    return statSync(join(root, rel)).isDirectory() ? scripts(rel) : [rel];
  });
const text = (rel: string) => readFileSync(join(root, rel), "utf8");
const TEST_FILE = join("scripts", "test_lecture_quiz_bank.py");
const GENERATOR = join("scripts", "lecture-quiz-bank.py");
const CURRICULUM = join("scripts", "import-ru-curriculum.mjs");

describe("no script can read a student's transcript", () => {
  const code = scripts().filter((f) => f !== TEST_FILE && /\.(py|mjs|js|cjs|ts|sh|swift)$/.test(f));

  it("only the generator's guard and the curriculum importer's in-use check name the table", () => {
    const lines = code.flatMap((f) => text(f).split("\n").map((line) => ({ f, line })))
      .filter(({ line }) => /(?<![\w])lecture_transcripts\b/.test(line));
    expect(lines.map(({ f }) => f).sort()).toEqual([CURRICULUM, GENERATOR].sort());
    expect(lines.find(({ f }) => f === GENERATOR)!.line).toMatch(/^PRIVATE_TABLES = frozenset\(\{"lecture_transcripts"\}\)$/);
    expect(lines.find(({ f }) => f === CURRICULUM)!.line).toMatch(/^const REFERRING = \[/);
    expect(/deepseek|aiClient|sharedContentAiClient|chat\/completions|codex/i.test(text(CURRICULUM))).toBe(false);
  });

  it("the generator opens a database only through its guarded connect()", () => {
    const python = code.filter((f) => f.endsWith(".py"));
    const connects = python.flatMap((f) => (text(f).match(/sqlite3\.connect\(/g) ?? []).map(() => f));
    expect(connects).toEqual([GENERATOR]);
    expect(text(GENERATOR)).toMatch(/def connect\(database, mode\):[\s\S]*?sqlite3\.connect\([\s\S]*?db\.set_authorizer\(_guard\)/);
    for (const f of code) expect(/better-sqlite3|openDb\b|from "node:sqlite"/.test(text(f)), f).toBe(false);
  });

  it("the review script uses the client meant for shared content only", () => {
    const review = text(join("scripts", "lecture-quiz-review.mjs"));
    expect(review).toMatch(/sharedContentAiClient\(\)/);
    expect(/\baiClient\b/.test(review)).toBe(false);
  });
});

describe("the review script never sends a bank made from a student's transcript", () => {
  // Runs the real script (node --import tsx) on a throwaway notes folder. DeepSeek's address is a
  // closed local port: a request that got out would fail with a connection error, not the refusal.
  function fixture() {
    const notes = mkdtempSync(join(tmpdir(), "review-"));
    const url = "https://example.test/lecture-1";
    mkdirSync(join(notes, "transcripts", "raw"), { recursive: true });
    writeFileSync(join(notes, "transcripts", "raw", "subject-acc.json"), JSON.stringify({ sessions: [{ url, cues: [{ startMs: 0, text: "shared words" }] }] }));
    const banks = join(notes, "lecture-quiz", "banks");
    mkdirSync(banks, { recursive: true });
    const bank = (extra: object) => JSON.stringify({ model: "deepseek-v4-pro", source_url: url, source_hash: "h", questions: Array.from({ length: 25 }, () => ({ stem: "PRIVATE-STEM", options: ["a", "b", "c", "d"], correct_index: 0 })), ...extra });
    writeFileSync(join(banks, "private_7_ACC1101_L01.json"), bank({ user_id: "u1", private_transcript_id: 7 }));
    writeFileSync(join(banks, "ACC1101_L02.json"), bank({ user_id: "u1", private_transcript_id: 7 })); // renamed by hand: refused by content
    return notes;
  }
  const run = (notes: string, ...args: string[]) => spawnSync(process.execPath, ["--import", "tsx", "scripts/lecture-quiz-review.mjs", "--notes-folder", notes, ...args], {
    cwd: root, encoding: "utf8", timeout: 60_000,
    env: { ...process.env, NODE_ENV: "test", DEEPSEEK_API_KEY: "test-key", DEEPSEEK_BASE_URL: "http://127.0.0.1:9/anthropic" },
  });

  it("refuses them by name and by content, before any request; writes no review", () => {
    const notes = fixture();
    try {
      const r = run(notes);
      expect(r.status).toBe(1);
      expect(r.stderr).toMatch(/1 bank file\(s\) made from a student's own transcript/);
      expect(r.stderr).toMatch(/ACC1101_L02\.json: A student's own transcript is never used/);
      expect(r.stderr).not.toMatch(/private_7_ACC1101_L01\.json:/); // never even selected
      expect(r.stderr + r.stdout).not.toMatch(/connect|ECONNREFUSED|fetch failed/i);
      expect(readdirSync(join(notes, "lecture-quiz", "reviews"))).toEqual([]);
      // Asking for the private one by name finds nothing to review.
      const only = run(notes, "--only", "private_7_ACC1101_L01");
      expect(only.status).not.toBe(0);
      expect(only.stderr).toMatch(/No matching lecture bank/);
    } finally {
      rmSync(notes, { recursive: true, force: true });
    }
  }, 60_000);
});

const python = spawnSync("python3", ["-c", "import sqlite3"], { encoding: "utf8" });
const hasPython = python.status === 0;
if (!hasPython) console.warn("[privateTranscripts.test] python3 not found: the generator's runtime guard was NOT run (static checks still were).");

describe("the generator's guard at runtime", () => {
  it.skipIf(!hasPython)("passes its own tests (python3 -I scripts/test_lecture_quiz_bank.py)", () => {
    const out = execFileSync("python3", ["-I", "scripts/test_lecture_quiz_bank.py"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    expect(out).toBeDefined();
  }, 60_000);
});

describe("quiz banks already made from a student's own transcript (before the guard)", () => {
  it("make the server warn at every start in production until the owner has dealt with them", async () => {
    const { openDb } = await import("../src/db.js");
    const { findOrCreateUser } = await import("../src/auth.js");
    const { privateTranscriptBankWarning } = await import("../src/lectureQuizzes.js");
    const db = openDb(":memory:");
    expect(privateTranscriptBankWarning(db)).toBeNull();
    const u = findOrCreateUser(db, { email: "t@example.test" });
    const t = Number(db.prepare("INSERT INTO lecture_transcripts (user_id, course_code, session_no, source, cues, cue_count, duration_ms) VALUES (?, 'ACC1101', 1, 'ru-vod-subtitle', '[]', 0, 1000)").run(u).lastInsertRowid);
    db.prepare("INSERT INTO lecture_quiz_banks (private_transcript_id, source_hash, generator_model, prompt_version) VALUES (?, 'h', 'deepseek-v4-pro', 'v')").run(t);
    expect(privateTranscriptBankWarning(db)).toMatch(/^1 lecture quiz bank\(s\) .* never sent to AI/);
    expect(privateTranscriptBankWarning(db)).not.toContain(u); // counts only
    expect(text(join("server", "src", "index.ts"))).toMatch(/const privateBanks = privateTranscriptBankWarning\(db\);\n\s*if \(privateBanks\) console\.warn/);
  });
});
