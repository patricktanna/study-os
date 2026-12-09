/**
 * A student's own imported lecture transcripts (lecture_transcripts) are NEVER read by an offline
 * script or sent to AI (owner 2026-12-02, decision 8). Only the owner's shared transcripts are.
 * - Static: no script names that table except the quiz-bank generator's guard (and the curriculum
 *   importer, which only checks that no course it deletes is still in use, and has no AI); the
 *   generator opens databases only through connect(), which installs the guard. The one named
 *   public-curriculum builder can only create a literal in-memory database, with ATTACH disabled.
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
const MEMORY_BUILDER = join("scripts", "curriculum-build", "science-education-cohorts-build.py");
const CORRECTION_BUILDER = join("scripts", "curriculum-build", "launch-recheck-corrections.py");
const MEMORY_BUILDER_HELPER = join("scripts", "curriculum-build", "historical_education_2565.py");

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
    expect(connects.sort()).toEqual([GENERATOR, MEMORY_BUILDER, CORRECTION_BUILDER].sort());
    expect(text(MEMORY_BUILDER).match(/sqlite3\.connect\([^)]*\)/g)).toEqual(["sqlite3.connect(':memory:')"]);
    expect(text(GENERATOR)).toMatch(/def connect\(database, mode\):[\s\S]*?sqlite3\.connect\([\s\S]*?db\.set_authorizer\(_guard\)/);
    for (const f of code) expect(/better-sqlite3|openDb\b|from "node:sqlite"/.test(text(f)), f).toBe(false);
  });

  it("the named curriculum builder has only a literal memory connection, offline imports, and an active ATTACH guard", () => {
    const sources = { builder:text(MEMORY_BUILDER), correction:text(CORRECTION_BUILDER), helper:text(MEMORY_BUILDER_HELPER) };
    for (const source of Object.values(sources)) expect(/deepseek|aiClient|sharedContentAiClient|chat\/completions|urllib|requests|httpx|aiohttp|socket|subprocess|load_extension/i.test(source)).toBe(false);
    // Parse without importing or running either builder. An exact import allowlist also covers
    // its sole local dependency, so this exception cannot acquire network/model/DB clients.
    const result = execFileSync("python3", ["-I", "-c", String.raw`
import ast, json, sqlite3, sys
sources = json.load(sys.stdin)
allowed = {
    'builder': {'pathlib','copy','hashlib','json','os','re','sqlite3','historical_education_2565'},
    'helper': {'pathlib','copy','re','fitz'},
    'correction': {'pathlib','copy','json','sqlite3'},
}
for name, source in sources.items():
    tree = ast.parse(source)
    parents = {child:node for node in ast.walk(tree) for child in ast.iter_child_nodes(node)}
    connects = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            assert all(alias.name in allowed[name] and alias.asname is None for alias in node.names)
        if isinstance(node, ast.ImportFrom):
            assert node.level == 0 and node.module in allowed[name]
            assert (node.module, [(alias.name,alias.asname) for alias in node.names]) in [
                ('pathlib',[('Path',None)]), ('historical_education_2565',[('build','build_older_education')])]
        if isinstance(node, ast.Call):
            assert not (isinstance(node.func,ast.Name) and node.func.id in {'eval','exec','compile','__import__','getattr','setattr','globals','locals','vars'})
            if isinstance(node.func,ast.Attribute) and isinstance(node.func.value,ast.Name):
                if node.func.value.id == 'sqlite3':
                    assert node.func.attr == 'connect'
                    assert len(node.args) == 1 and not node.keywords
                    assert isinstance(node.args[0],ast.Constant) and node.args[0].value == ':memory:'
                    connects.append(node)
                if node.func.value.id == 'db':
                    assert node.func.attr in {'execute','executescript','set_authorizer','close'}
        if isinstance(node,ast.Attribute) and isinstance(node.value,ast.Name) and node.value.id == 'sqlite3':
            assert node.attr in {'connect','SQLITE_DENY','SQLITE_ATTACH','SQLITE_OK'}
            if node.attr == 'connect':
                assert isinstance(parents[node],ast.Call) and parents[node].func is node
        if isinstance(node,ast.Attribute) and isinstance(node.value,ast.Name) and node.value.id == 'os':
            assert node.attr == 'environ'
    assert len(connects) == (1 if name in {'builder','correction'} else 0)
    if name in {'builder','correction'}:
        connection_index = next(i for i,node in enumerate(tree.body) if isinstance(node,ast.Assign) and node.value is connects[0])
        setup = tree.body[connection_index+1]
        assert isinstance(setup,ast.Expr) and ast.unparse(setup.value) == 'db.set_authorizer(_memory_only_guard)'
        guard = next(node for node in tree.body if isinstance(node,ast.FunctionDef) and node.name == '_memory_only_guard')
        namespace = {'sqlite3':sqlite3}
        # Execute only the extracted pure guard, never the builder or its file inputs.
        exec(compile(ast.Module(body=[guard],type_ignores=[]),'<memory-guard>','exec'),namespace)
        memory = sqlite3.connect(':memory:')
        memory.set_authorizer(namespace['_memory_only_guard'])
        memory.execute('CREATE TABLE public_course(code TEXT)')
        try:
            memory.execute("ATTACH DATABASE ':memory:' AS forbidden")
        except sqlite3.DatabaseError as error:
            assert 'not authorized' in str(error)
        else:
            raise AssertionError('The builder authorizer allowed ATTACH')
        memory.close()
print('memory-only builder guard passed')
`], { input:JSON.stringify(sources), encoding:"utf8" });
    expect(result).toContain("memory-only builder guard passed");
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

  it("supports --database via the guarded Python helper, handles _R regional names, and still refuses private banks", async () => {
    const dir = mkdtempSync(join(tmpdir(), "review-db-"));
    try {
      const { openDb } = await import("../src/db.js");
      const dbPath = join(dir, "snap.db");
      const db = openDb(dbPath);
      const url = "https://ondemand.ru.ac.th/lessons/acc1102-regional-4";
      const clId = Number(
        db.prepare("INSERT INTO course_lectures(course_code,session_no,url,source) VALUES('ACC1102',4,?,'ru-ondemand-regional')")
          .run(url).lastInsertRowid
      );
      db.prepare("INSERT INTO shared_lecture_transcripts VALUES(?,?,?,?,?,1,5000,'today')")
        .run(clId, "ACC1102", 4, url, '[{"startMs":0,"endMs":5000,"text":"shared regional words"}]');
      db.prepare("UPDATE course_lectures SET shared_transcript_id=? WHERE id=?").run(clId, clId);
      db.close();

      const banks = join(dir, "banks");
      const reviews = join(dir, "reviews");
      mkdirSync(banks, { recursive: true });
      const bank = (extra: object) => JSON.stringify({ model: "deepseek-v4-pro", source_url: url, source_hash: "h", questions: Array.from({ length: 25 }, () => ({ stem: "STEM", options: ["a", "b", "c", "d"], correct_index: 0 })), ...extra });
      writeFileSync(join(banks, "ACC1102_L04_R.json"), bank({}));
      writeFileSync(join(banks, "ACC1101_L02.json"), bank({ user_id: "u1", private_transcript_id: 7 }));
      writeFileSync(join(banks, "private_7_ACC1101_L01.json"), bank({ user_id: "u1", private_transcript_id: 7 }));

      const r = spawnSync(process.execPath, [
        "--import", "tsx", "scripts/lecture-quiz-review.mjs",
        "--database", dbPath, "--banks", banks, "--output", reviews, "--check-only",
      ], {
        cwd: root, encoding: "utf8", timeout: 60_000,
        env: { ...process.env, NODE_ENV: "test", DEEPSEEK_API_KEY: "test-key", DEEPSEEK_BASE_URL: "http://127.0.0.1:9/anthropic" },
      });
      expect(r.status).toBe(1);
      expect(r.stderr).toMatch(/ACC1101_L02\.json: A student's own transcript is never used/);
      // Regional _R bank matched its DB cues (failed only because no cached review exists yet in --check-only mode, NOT Unmatched bank).
      expect(r.stderr).toMatch(/ACC1102_L04_R\.json: Missing or flagged review/);
      expect(r.stderr).not.toMatch(/Unmatched bank/);
      expect(r.stderr + r.stdout).not.toMatch(/connect|ECONNREFUSED|fetch failed/i);
    } finally {
      rmSync(dir, { recursive: true, force: true });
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
