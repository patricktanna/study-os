import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { openDb } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { importOnDemandCourse, paragraphsToCues, readyCourse } from "../src/importOnDemandLectures.js";
import { createLecturesRouter } from "../src/lectures.js";

const db = openDb(":memory:");
const root = mkdtempSync(join(tmpdir(), "ondemand-"));
const oldList = process.env.SHARED_LECTURE_USERS;
const trial = "od-trial", other = "od-other";
const course = "RAM1102";
let server: Server, base = "";
const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");
const url = (n: number) => `https://ondemand.ru.ac.th/lessons/0000000${n}-0000-0000-0000-000000000000/?course_offering_id=x`;

function session(n: number, opts: { status?: string; reviewed?: boolean; transcript?: string } = {}) {
  const dir = join(root, course, "2569/2", `session-0${n}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "source.json"), JSON.stringify({ course, session: n, status: opts.status ?? "available", campus: "central", source_url: url(n) }));
  if (opts.status === "cancelled") return dir;
  const t = join(dir, "transcript-reviewed.txt");
  writeFileSync(t, opts.transcript ?? "[00:00] สวัสดีครับ\n\n[00:20] การตลาดคือ\n\n[1:00:00] จบ\n");
  writeFileSync(join(dir, "summary-draft.md"), `สรุป ${n} [00:20]`);
  writeFileSync(join(dir, "approval.json"), JSON.stringify({ transcript_sha256: sha(t), unresolved_items: 0, boundaries_reviewed: true, technical_terms_reviewed: true }));
  writeFileSync(join(dir, "summary-manifest.json"), JSON.stringify({ source_url: url(n), session: n, model: "deepseek-flash" }));
  writeFileSync(join(dir, "summary-review.json"), JSON.stringify({
    status: opts.reviewed === false ? "draft" : "summary_reviewed_ready_to_publish_not_published",
    transcript_sha256: sha(t), reviewed_sha256: sha(join(dir, "summary-draft.md")), reviewed_at: "2026-12-07T00:05:00+07:00" }));
  return dir;
}
const req = (path: string, user = trial) => fetch(base + path, { headers: { "x-test-user": user } });

beforeAll(async () => {
  seedDatabase(db, { reset: false });
  process.env.SHARED_LECTURE_USERS = trial;
  for (const id of [trial, other]) {
    db.prepare("INSERT INTO users (id,email,created_at,last_login_at) VALUES (?, ?, datetime('now'),datetime('now'))").run(id, id + "@example.test");
    db.prepare("INSERT INTO user_profiles (user_id, university_id, program_id, onboarded) VALUES (?, 'ru', 'bus-mkt', 1)").run(id);
  }
  const app = express();
  app.use((r, _res, next) => { r.user = { id: String(r.headers["x-test-user"]) } as Express.User; next(); });
  app.use(createLecturesRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((done) => server.once("listening", done));
  base = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
});
afterAll(() => {
  server?.close(); rmSync(root, { recursive: true, force: true });
  if (oldList === undefined) delete process.env.SHARED_LECTURE_USERS; else process.env.SHARED_LECTURE_USERS = oldList;
});

describe("on-demand lecture import", () => {
  it("turns timestamped paragraphs into cues, hours included", () => {
    expect(paragraphsToCues("[00:00] a\n\n[00:20] b\n\n[1:00:00] c")).toEqual([
      { startMs: 0, endMs: 20000, text: "a" }, { startMs: 20000, endMs: 3600000, text: "b" }, { startMs: 3600000, endMs: 3620000, text: "c" }]);
    expect(() => paragraphsToCues("[00:20] a\n[00:00] b")).toThrow();
    expect(() => paragraphsToCues("no stamp")).toThrow();
  });

  it("publishes ready recordings individually while withholding pending/invalid ones, and supports later idempotent additions preserving student edits", () => {
    session(1); session(2, { reviewed: false }); session(3, { status: "cancelled" });
    // Partial mode (default): session 1 is ready; session 2 is withheld; session 3 is cancelled.
    const partial = readyCourse(root, course);
    expect(partial.lectures.map((l) => l.session)).toEqual([1]);
    expect(partial.blocked.join()).toContain("session-02");
    expect(partial.totalAvailable).toBe(2);

    // Whole-course mode still blocks when any recording is unreviewed.
    const wholeBlocked = readyCourse(root, course, "central", { partial: false });
    expect(wholeBlocked.lectures).toEqual([]);
    expect(wholeBlocked.blocked.join()).toContain("session-02");

    // Import partial release (session 1 only) and record a student edit on session 1.
    expect(importOnDemandCourse(db, partial.lectures)).toEqual({ course, campus: "central", recordings: 1, numbering: "plain" });
    const l1 = db.prepare("SELECT id FROM course_lectures WHERE course_code=? AND session_no=1 AND source='ru-ondemand'").get(course) as { id: number };
    db.prepare("INSERT INTO student_lecture_summaries (user_id, lecture_id, summary_md) VALUES (?, ?, ?)").run(trial, l1.id, "โน้ตส่วนตัวของฉัน");

    // Tampered transcript after review is still withheld even in partial mode.
    session(2);
    writeFileSync(join(root, course, "2569/2/session-02/transcript-reviewed.txt"), "[00:00] changed after review\n");
    const tampered = readyCourse(root, course);
    expect(tampered.lectures.map((l) => l.session)).toEqual([1]);
    expect(tampered.blocked.join()).toContain("session-02");

    // Decode repair pending marker also withholds the session.
    session(2);
    writeFileSync(join(root, course, "2569/2/session-02/needs-decode-repair.json"), "{}");
    const repairPending = readyCourse(root, course);
    expect(repairPending.lectures.map((l) => l.session)).toEqual([1]);
    expect(repairPending.blocked.join()).toContain("decode repair pending");
    rmSync(join(root, course, "2569/2/session-02/needs-decode-repair.json"));

    // Older review records name the hash reviewed_draft_sha256 and the time reviewed_unix.
    const old = join(root, course, "2569/2/session-01/summary-review.json");
    const r = JSON.parse(readFileSync(old, "utf8"));
    writeFileSync(old, JSON.stringify({ status: r.status, transcript_sha256: r.transcript_sha256, reviewed_draft_sha256: r.reviewed_sha256, reviewed_unix: 1796574615 }));
    const ready = readyCourse(root, course);
    expect(ready.blocked).toEqual([]);
    expect(ready.lectures.map((l) => l.session)).toEqual([1, 2]);
    // Later re-import adds session 2 idempotently and preserves student edits on session 1.
    expect(importOnDemandCourse(db, ready.lectures)).toEqual({ course, campus: "central", recordings: 2, numbering: "plain" });
    expect(importOnDemandCourse(db, ready.lectures)).toEqual({ course, campus: "central", recordings: 2, numbering: "plain" });
    expect(db.prepare("SELECT count(*) n FROM course_lectures WHERE course_code=? AND source='ru-ondemand'").get(course)).toEqual({ n: 2 });
    expect(db.prepare("SELECT summary_md FROM student_lecture_summaries WHERE user_id=? AND lecture_id=?").get(trial, l1.id)).toEqual({ summary_md: "โน้ตส่วนตัวของฉัน" });
  });

  it("serves the summary and transcript to shared-lecture accounts only, and lists the link to the programme", async () => {
    const summary = await (await req(`/lectures/summaries/${course}/1`)).json();
    expect(summary).toMatchObject({ summary_md: "โน้ตส่วนตัวของฉัน", edited: true });
    expect((await (await req(`/lectures/summaries/${course}/2`)).json())).toMatchObject({ summary_md: "สรุป 2 [00:20]", edited: false });
    const transcript = await (await req(`/lectures/transcripts/${course}/2`)).json();
    expect(JSON.stringify(transcript)).toContain("การตลาดคือ");
    expect((await req(`/lectures/summaries/${course}/1`, other)).status).toBe(404);
    const list = await (await req("/lectures", other)).json() as { courses: { code: string; lectures: { url: string }[] }[] };
    expect(list.courses.find((c) => c.code === course)?.lectures.map((l) => l.url)).toEqual([url(1), url(2)]);
  });

  it("shows a regional student the regional recording and keeps it from everyone else", async () => {
    const dir = join(root, course, "2569/2/regional/off/session-01");
    mkdirSync(dir, { recursive: true });
    const regionalUrl = "https://ondemand.ru.ac.th/lessons/regional-1/?course_offering_id=r";
    for (const f of ["approval.json", "transcript-reviewed.txt", "summary-draft.md", "summary-review.json"])
      writeFileSync(join(dir, f), readFileSync(join(root, course, "2569/2/session-01", f)));
    writeFileSync(join(dir, "summary-draft.md"), readFileSync(join(root, course, "2569/2/session-01/summary-draft.md")));
    writeFileSync(join(dir, "source.json"), JSON.stringify({ course, session: 1, status: "available", campus: "regional", source_url: regionalUrl }));
    writeFileSync(join(dir, "summary-manifest.json"), JSON.stringify({ source_url: regionalUrl, session: 1, model: "deepseek-flash" }));
    const ready = readyCourse(root, course, "regional");
    expect(ready.blocked).toEqual([]);
    expect(ready.lectures.map((l) => [l.session, l.url])).toEqual([[1, regionalUrl]]);
    expect(importOnDemandCourse(db, ready.lectures)).toEqual({ course, campus: "regional", recordings: 1, numbering: "plain" });
    const urls = async (user: string) => ((await (await req("/lectures", user)).json()) as { courses: { code: string; lectures: { no: number; url: string }[] }[] })
      .courses.find((c) => c.code === course)?.lectures.map((l) => [l.no, l.url]);
    expect(await urls(other)).toEqual([[1, url(1)], [2, url(2)]]);
    db.prepare("UPDATE programs SET campus='regional' WHERE id='bus-mkt'").run();
    try {
      // Once a course has any regional recording, its central on-demand ones are hidden from her.
      expect(await urls(other)).toEqual([[1, regionalUrl]]);
      expect(await urls(trial)).toEqual([[1, regionalUrl]]);
      expect((await (await req(`/lectures/summaries/${course}/1`)).json())).toMatchObject({ summary_md: "สรุป 1 [00:20]" });
      expect((await req(`/lectures/summaries/${course}/2`)).status).toBe(404);
    } finally { db.prepare("UPDATE programs SET campus='central' WHERE id='bus-mkt'").run(); }
  });

  it("never shows a regional student central section-numbered lectures beside differently numbered regional ones", async () => {
    // The LAW case: central has two sections (101–103, 201–203), regional one offering numbered 1–7.
    const code = "MKT2101";
    const ins = db.prepare("INSERT INTO course_lectures (course_code, session_no, url, source) VALUES (?, ?, ?, ?)");
    const centralNos = [101, 102, 103, 201, 202, 203];
    const regionalNos = [1, 2, 3, 4, 5, 6, 7];
    for (const n of centralNos) ins.run(code, n, `https://ondemand.ru.ac.th/lessons/c-${n}/`, "ru-ondemand");
    const nos = async (user: string, c: string) => ((await (await req("/lectures", user)).json()) as { courses: { code: string; lectures: { no: number }[] }[] })
      .courses.find((x) => x.code === c)?.lectures.map((l) => l.no);
    // A course with no regional recordings: a regional student still sees the central ones.
    db.prepare("UPDATE programs SET campus='regional' WHERE id='bus-mkt'").run();
    try { expect(await nos(other, code)).toEqual(centralNos); }
    finally { db.prepare("UPDATE programs SET campus='central' WHERE id='bus-mkt'").run(); }
    for (const n of regionalNos) ins.run(code, n, `https://ondemand.ru.ac.th/lessons/r-${n}/`, "ru-ondemand-regional");
    try {
      // Central students are unchanged: only central lectures.
      expect(await nos(other, code)).toEqual(centralNos);
      db.prepare("UPDATE programs SET campus='regional' WHERE id='bus-mkt'").run();
      // The regional student sees only the regional set, never both.
      expect(await nos(other, code)).toEqual(regionalNos);
    } finally {
      db.prepare("UPDATE programs SET campus='central' WHERE id='bus-mkt'").run();
      db.prepare("DELETE FROM course_lectures WHERE course_code = ? AND source IN ('ru-ondemand', 'ru-ondemand-regional')").run(code);
    }
  });

  it("hides central ru-vod-subtitle lectures and summaries for regional students once a course has regional recordings", async () => {
    // The LAW1002 case: central has both ru-vod-subtitle (2–16) and ru-ondemand (102–203), while regional has 1–3.
    const code = "MKT2101";
    const insLec = db.prepare("INSERT INTO course_lectures (course_code, session_no, url, source) VALUES (?, ?, ?, ?)");
    const insTx = db.prepare("INSERT INTO shared_lecture_transcripts (id, course_code, session_no, source_url, cues, cue_count, duration_ms, collected_at) VALUES (?, ?, ?, ?, '[]', 0, 1000, '2026-12-08')");
    const insSum = db.prepare("INSERT INTO shared_lecture_summaries (transcript_id, summary_md, model, prompt_version, created_at) VALUES (?, ?, 'test', 'v1', '2026-12-08')");
    const link = db.prepare("UPDATE course_lectures SET shared_transcript_id = ? WHERE id = ?");
    const vodId = Number(insLec.run(code, 2, "https://vod.ru.ac.th/mkt2101-2", "ru-vod-subtitle").lastInsertRowid);
    insTx.run(vodId, code, 2, "https://vod.ru.ac.th/mkt2101-2");
    insSum.run(vodId, "CENTRAL VOD SUMMARY 2");
    link.run(vodId, vodId);
    insLec.run(code, 102, "https://ondemand.ru.ac.th/lessons/mkt2101-c-102/", "ru-ondemand");
    insLec.run(code, 1, "https://ondemand.ru.ac.th/lessons/mkt2101-r-1/", "ru-ondemand-regional");
    const regId = Number(insLec.run(code, 2, "https://ondemand.ru.ac.th/lessons/mkt2101-r-2/", "ru-ondemand-regional").lastInsertRowid);
    insTx.run(regId, code, 2, "https://ondemand.ru.ac.th/lessons/mkt2101-r-2/");
    insSum.run(regId, "REGIONAL SUMMARY 2");
    link.run(regId, regId);
    insLec.run(code, 3, "https://ondemand.ru.ac.th/lessons/mkt2101-r-3/", "ru-ondemand-regional");
    const nos = async (user: string, c: string) => ((await (await req("/lectures", user)).json()) as { courses: { code: string; lectures: { no: number }[] }[] })
      .courses.find((x) => x.code === c)?.lectures.map((l) => l.no);
    try {
      // Central student still gets central VOD + central on-demand and central VOD summary.
      expect(await nos(other, code)).toEqual([2, 102]);
      expect(await nos(trial, code)).toEqual([2, 102]);
      expect(await (await req(`/lectures/summaries/${code}/2`)).json()).toMatchObject({ summary_md: "CENTRAL VOD SUMMARY 2" });
      // Regional student sees only regional sessions (1, 2, 3) and regional summary on session 2.
      db.prepare("UPDATE programs SET campus='regional' WHERE id='bus-mkt'").run();
      expect(await nos(other, code)).toEqual([1, 2, 3]);
      expect(await nos(trial, code)).toEqual([1, 2, 3]);
      expect(await (await req(`/lectures/summaries/${code}/2`)).json()).toMatchObject({ summary_md: "REGIONAL SUMMARY 2" });
    } finally {
      db.prepare("UPDATE programs SET campus='central' WHERE id='bus-mkt'").run();
      db.prepare("DELETE FROM course_lectures WHERE course_code = ? AND source IN ('ru-vod-subtitle', 'ru-ondemand', 'ru-ondemand-regional')").run(code);
    }
  });

  it("keeps section numbering stable (101/201) across partial-course releases of multi-section courses", async () => {
    const older = "ACC1103";
    expect(db.prepare("SELECT count(*) n FROM course_lectures WHERE course_code=? AND source='ru-vod-subtitle'").get(older)).toMatchObject({ n: expect.any(Number) });
    const make = (offering: string, n: number, readyNow = true) => {
      const dir = join(root, older, "2569/2/central", offering, `session-0${n}`);
      mkdirSync(dir, { recursive: true });
      const u = `https://ondemand.ru.ac.th/lessons/${offering}-${n}/?course_offering_id=${offering}`;
      writeFileSync(join(dir, "source.json"), JSON.stringify({ course: older, session: n, status: "available", campus: "central", source_url: u, offering_id: offering }));
      if (!readyNow) return;
      for (const f of ["approval.json", "transcript-reviewed.txt", "summary-draft.md", "summary-review.json"])
        writeFileSync(join(dir, f), readFileSync(join(root, course, "2569/2/session-01", f)));
      writeFileSync(join(dir, "summary-manifest.json"), JSON.stringify({ source_url: u, session: n, model: "deepseek-flash" }));
    };
    // Section 1 ("aaa") is still pending; section 2 ("bbb") is ready first.
    make("aaa", 1, false); make("aaa", 2, false); make("bbb", 1, true);
    const first = readyCourse(root, older);
    expect(first.multiSection).toBe(true);
    expect(first.lectures.map((l) => [l.section, l.session])).toEqual([[2, 1]]);
    expect(first.blocked.length).toBe(2);
    expect(importOnDemandCourse(db, first.lectures)).toEqual({ course: older, campus: "central", recordings: 1, numbering: "term" });
    expect((db.prepare("SELECT session_no FROM course_lectures WHERE course_code=? AND source='ru-ondemand' ORDER BY session_no").all(older) as { session_no: number }[]).map((r) => r.session_no)).toEqual([201]);

    // Later section 1 finishes; 201 stays 201 and section 1 lands at 101, 102.
    make("aaa", 1, true); make("aaa", 2, true);
    const second = readyCourse(root, older);
    expect(second.blocked).toEqual([]);
    expect(second.lectures.map((l) => [l.section, l.session])).toEqual([[1, 1], [1, 2], [2, 1]]);
    expect(importOnDemandCourse(db, second.lectures)).toEqual({ course: older, campus: "central", recordings: 3, numbering: "term" });
    const nos = (db.prepare("SELECT session_no FROM course_lectures WHERE course_code=? AND source='ru-ondemand' ORDER BY session_no").all(older) as { session_no: number }[]).map((r) => r.session_no);
    expect(nos).toEqual([101, 102, 201]);
    expect(db.prepare("SELECT shared_transcript_id IS NOT NULL ok FROM course_lectures WHERE course_code=? AND session_no=1 AND source='ru-vod-subtitle'").get(older)).toBeDefined();
    expect((await (await req(`/lectures/summaries/${older}/102`)).json())).toMatchObject({ summary_md: "สรุป 1 [00:20]" });
  });

  it("links RU course aliases (e.g. LAW3067 -> LAW3167, LAW4001 <-> LAW4101) to one shared transcript without duplicating listings", async () => {
    const makeAliasSession = (folderCourse: string, aliases: string[], u: string) => {
      const dir = join(root, folderCourse, "2569/2/central/off1/session-01");
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "source.json"), JSON.stringify({ course: folderCourse, aliases, session: 1, status: "available", campus: "central", source_url: u, offering_id: "off1" }));
      for (const f of ["approval.json", "transcript-reviewed.txt", "summary-draft.md", "summary-review.json"])
        writeFileSync(join(dir, f), readFileSync(join(root, course, "2569/2/session-01", f)));
      writeFileSync(join(dir, "summary-manifest.json"), JSON.stringify({ source_url: u, session: 1, model: "deepseek-flash" }));
    };

    // Case 1: folder code LAW3067 is absent from catalogue, alias LAW3167 is in catalogue.
    makeAliasSession("LAW3067", ["LAW3067", "LAW3167"], "https://ondemand.ru.ac.th/lessons/law3067-1/?course_offering_id=off1");
    const r3067 = readyCourse(root, "LAW3067");
    expect(r3067.lectures[0]?.aliases).toEqual(["LAW3067", "LAW3167"]);
    expect(importOnDemandCourse(db, r3067.lectures)).toEqual({ course: "LAW3167", campus: "central", recordings: 1, numbering: "plain" });
    expect((await (await req("/lectures/summaries/LAW3167/1")).json())).toMatchObject({ summary_md: "สรุป 1 [00:20]" });

    // Case 2: both LAW4001 (legacy) and LAW4101 (current) exist in catalogue -> one shared transcript, both codes linked.
    makeAliasSession("LAW4001", ["LAW4001", "LAW4101"], "https://ondemand.ru.ac.th/lessons/law4001-1/?course_offering_id=off1");
    const r4001 = readyCourse(root, "LAW4001");
    expect(importOnDemandCourse(db, r4001.lectures)).toEqual({ course: "LAW4001", campus: "central", recordings: 1, numbering: "plain" });
    const rows = db.prepare("SELECT id, course_code, shared_transcript_id FROM course_lectures WHERE course_code IN ('LAW4001','LAW4101') AND source='ru-ondemand' ORDER BY course_code").all() as { id: number; course_code: string; shared_transcript_id: number }[];
    expect(rows.map((r) => r.course_code)).toEqual(["LAW4001", "LAW4101"]);
    expect(rows[0].shared_transcript_id).toBe(rows[1].shared_transcript_id);
    // Re-importing is idempotent and keeps the same shared_transcript_id.
    importOnDemandCourse(db, r4001.lectures);
    const rowsAfter = db.prepare("SELECT course_code, shared_transcript_id FROM course_lectures WHERE course_code IN ('LAW4001','LAW4101') AND source='ru-ondemand' ORDER BY course_code").all() as { course_code: string; shared_transcript_id: number }[];
    expect(rowsAfter.map((r) => r.shared_transcript_id)).toEqual([rows[0].shared_transcript_id, rows[0].shared_transcript_id]);
    // Listing deduplicates to a single entry (preferring LAW4101 for non-LAW users since LAW4101 is the current programme code).
    const list = await (await req("/lectures", trial)).json() as { courses: { code: string }[] };
    const listed4001 = list.courses.filter((c) => c.code === "LAW4001" || c.code === "LAW4101").map((c) => c.code);
    expect(listed4001).toEqual(["LAW4101"]);
  });

  it("re-homes existing current-term sessions to 101+ and stores previous-term (1/69) sessions at 1..N without losing student edits", () => {
    const multi = "MGT3412";
    const makeTermSession = (term: "1" | "2", offering: string, n: number) => {
      const dir = join(root, multi, `2569/${term}/central/${offering}/session-0${n}`);
      const u = `https://ondemand.ru.ac.th/lessons/${multi.toLowerCase()}-t${term}-s${n}/?course_offering_id=${offering}`;
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "source.json"), JSON.stringify({
        course: multi, session: n, status: "downloaded", campus: "central", year: 2569, term, source_url: u, offering_id: offering,
      }));
      const t = join(dir, "transcript-reviewed.txt");
      writeFileSync(t, `[00:00] เทอม ${term} ครั้งที่ ${n}\n\n[00:20] เนื้อหา ${term}-${n}\n`);
      writeFileSync(join(dir, "summary-draft.md"), `สรุป ${term}/${n} [00:20]`);
      writeFileSync(join(dir, "approval.json"), JSON.stringify({ transcript_sha256: sha(t), unresolved_items: 0, boundaries_reviewed: true, technical_terms_reviewed: true }));
      writeFileSync(join(dir, "summary-manifest.json"), JSON.stringify({ source_url: u, session: n, model: "qwen4-worker" }));
      writeFileSync(join(dir, "summary-review.json"), JSON.stringify({
        status: "summary_reviewed_ready_to_publish_not_published",
        transcript_sha256: sha(t), reviewed_sha256: sha(join(dir, "summary-draft.md")), reviewed_at: "2026-12-21T12:00:00+07:00",
      }));
    };

    // Initially only 2/69 sessions 1..2 exist (plain numbered 1, 2).
    makeTermSession("2", "off-2-69", 1);
    makeTermSession("2", "off-2-69", 2);
    const first = readyCourse(root, multi);
    expect(importOnDemandCourse(db, first.lectures)).toEqual({ course: multi, campus: "central", recordings: 2, numbering: "plain" });
    const origT2S1 = db.prepare("SELECT id, shared_transcript_id FROM course_lectures WHERE course_code=? AND session_no=1 AND source='ru-ondemand'").get(multi) as { id: number; shared_transcript_id: number };
    db.prepare("INSERT INTO student_lecture_summaries (user_id, lecture_id, summary_md) VALUES (?, ?, ?)").run(trial, origT2S1.id, "โน้ตของฉันเทอม 2/69");

    // Now add 1/69 sessions 1..3 alongside 2/69 sessions 1..2.
    makeTermSession("1", "off-1-69", 1);
    makeTermSession("1", "off-1-69", 2);
    makeTermSession("1", "off-1-69", 3);
    const both = readyCourse(root, multi);
    expect(importOnDemandCourse(db, both.lectures)).toEqual({ course: multi, campus: "central", recordings: 5, numbering: "term" });

    const rows = db.prepare("SELECT id, session_no, url, shared_transcript_id FROM course_lectures WHERE course_code=? AND source='ru-ondemand' ORDER BY session_no").all(multi) as Array<{ id: number; session_no: number; url: string; shared_transcript_id: number }>;
    expect(rows.map((r) => r.session_no)).toEqual([1, 2, 3, 101, 102]);
    // 2/69 session 1 moved cleanly to 101 keeping the exact same id & student edit!
    const moved = rows.find((r) => r.session_no === 101)!;
    expect(moved.id).toBe(origT2S1.id);
    expect(moved.shared_transcript_id).toBe(origT2S1.shared_transcript_id);
    expect(moved.url).toContain("t2-s1");
    const edit = db.prepare("SELECT summary_md FROM student_lecture_summaries WHERE user_id=? AND lecture_id=?").get(trial, moved.id) as { summary_md: string } | undefined;
    expect(edit?.summary_md).toBe("โน้ตของฉันเทอม 2/69");
    // 1/69 session 1 occupies 1 with its own transcript.
    expect(rows.find((r) => r.session_no === 1)!.url).toContain("t1-s1");
    // Re-importing is idempotent.
    expect(importOnDemandCourse(db, both.lectures)).toEqual({ course: multi, campus: "central", recordings: 5, numbering: "term" });
  });
});
