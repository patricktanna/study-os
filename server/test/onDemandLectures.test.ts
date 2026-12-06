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

  it("publishes a course only when every recording is reviewed", () => {
    session(1); session(2, { reviewed: false }); session(3, { status: "cancelled" });
    const blocked = readyCourse(root, course);
    expect("blocked" in blocked && blocked.blocked.join()).toContain("session-02");
    session(2);
    writeFileSync(join(root, course, "2569/2/session-02/transcript-reviewed.txt"), "[00:00] changed after review\n");
    expect("blocked" in readyCourse(root, course)).toBe(true);
    session(2);
    // Older review records name the hash reviewed_draft_sha256 and the time reviewed_unix.
    const old = join(root, course, "2569/2/session-01/summary-review.json");
    const r = JSON.parse(readFileSync(old, "utf8"));
    writeFileSync(old, JSON.stringify({ status: r.status, transcript_sha256: r.transcript_sha256, reviewed_draft_sha256: r.reviewed_sha256, reviewed_unix: 1796574615 }));
    const ready = readyCourse(root, course);
    expect("lectures" in ready && ready.lectures.map((l) => l.session)).toEqual([1, 2]);
    if (!("lectures" in ready)) return;
    expect(importOnDemandCourse(db, ready.lectures)).toEqual({ course, campus: "central", recordings: 2, numbering: "plain" });
    expect(importOnDemandCourse(db, ready.lectures)).toEqual({ course, campus: "central", recordings: 2, numbering: "plain" });
    expect(db.prepare("SELECT count(*) n FROM course_lectures WHERE course_code=? AND source='ru-ondemand'").get(course)).toEqual({ n: 2 });
  });

  it("serves the summary and transcript to shared-lecture accounts only, and lists the link to the programme", async () => {
    const summary = await (await req(`/lectures/summaries/${course}/1`)).json();
    expect(summary).toMatchObject({ summary_md: "สรุป 1 [00:20]" });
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
    expect("lectures" in ready && ready.lectures.map((l) => [l.session, l.url])).toEqual([[1, regionalUrl]]);
    if (!("lectures" in ready)) return;
    expect(importOnDemandCourse(db, ready.lectures)).toEqual({ course, campus: "regional", recordings: 1, numbering: "plain" });
    const urls = async (user: string) => ((await (await req("/lectures", user)).json()) as { courses: { code: string; lectures: { no: number; url: string }[] }[] })
      .courses.find((c) => c.code === course)?.lectures.map((l) => [l.no, l.url]);
    expect(await urls(other)).toEqual([[1, url(1)], [2, url(2)]]);
    db.prepare("UPDATE programs SET campus='regional' WHERE id='bus-mkt'").run();
    try {
      expect(await urls(other)).toEqual([[1, regionalUrl], [2, url(2)]]);
      expect(await urls(trial)).toEqual([[1, regionalUrl], [2, url(2)]]);
      expect((await (await req(`/lectures/summaries/${course}/1`)).json())).toMatchObject({ summary_md: "สรุป 1 [00:20]" });
    } finally { db.prepare("UPDATE programs SET campus='central' WHERE id='bus-mkt'").run(); }
  });

  it("numbers this term's recordings from 101 when the course already has older recordings, and by section", async () => {
    const older = "ACC1103";
    expect(db.prepare("SELECT count(*) n FROM course_lectures WHERE course_code=? AND source='ru-vod-subtitle'").get(older)).toMatchObject({ n: expect.any(Number) });
    const make = (offering: string, n: number) => {
      const dir = join(root, older, "2569/2/central", offering, `session-0${n}`);
      mkdirSync(dir, { recursive: true });
      const u = `https://ondemand.ru.ac.th/lessons/${offering}-${n}/?course_offering_id=${offering}`;
      for (const f of ["approval.json", "transcript-reviewed.txt", "summary-draft.md", "summary-review.json"])
        writeFileSync(join(dir, f), readFileSync(join(root, course, "2569/2/session-01", f)));
      writeFileSync(join(dir, "source.json"), JSON.stringify({ course: older, session: n, status: "available", campus: "central", source_url: u, offering_id: offering }));
      writeFileSync(join(dir, "summary-manifest.json"), JSON.stringify({ source_url: u, session: n, model: "deepseek-flash" }));
    };
    make("aaa", 1); make("aaa", 2); make("bbb", 1);
    const ready = readyCourse(root, older);
    expect("lectures" in ready && ready.lectures.map((l) => [l.section, l.session])).toEqual([[1, 1], [1, 2], [2, 1]]);
    if (!("lectures" in ready)) return;
    expect(importOnDemandCourse(db, ready.lectures)).toEqual({ course: older, campus: "central", recordings: 3, numbering: "term" });
    const nos = (db.prepare("SELECT session_no FROM course_lectures WHERE course_code=? AND source='ru-ondemand' ORDER BY session_no").all(older) as { session_no: number }[]).map((r) => r.session_no);
    expect(nos).toEqual([101, 102, 201]);
    expect(db.prepare("SELECT shared_transcript_id IS NOT NULL ok FROM course_lectures WHERE course_code=? AND session_no=1 AND source='ru-vod-subtitle'").get(older)).toBeDefined();
    expect((await (await req(`/lectures/summaries/${older}/102`)).json())).toMatchObject({ summary_md: "สรุป 1 [00:20]" });
  });
});
