import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openDb } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { createLecturesRouter, importBundle } from "../src/lectures.js";
import type { LectureSearchHit } from "../src/lectureSearch.js";

const db = openDb(":memory:");
const oldShared = process.env.SHARED_LECTURE_USERS;
const oldOwn = process.env.OWN_COURSES_ONLY_USERS;
const sharedUser = "search-shared-u";
const outsideUser = "search-outside-u";
const regionalUser = "search-regional-u";
let server: Server;
let base = "";

function request(path: string, user = sharedUser, method = "GET", body?: object) {
  return fetch(base + path, {
    method,
    headers: { "x-test-user": user, "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
}

function seedSharedLecture(
  codes: string[],
  sessionNo: number,
  summaryMd: string,
  cues: Array<{ startMs: number; endMs: number; text: string }>,
) {
  const rows = codes.map((code) =>
    db
      .prepare(
        "SELECT id, url FROM course_lectures WHERE course_code = ? AND session_no = ? AND source = 'ru-vod-subtitle' LIMIT 1",
      )
      .get(code, sessionNo) as { id: number; url: string },
  );
  const primary = rows[0];
  const duration = Math.max(...cues.map((c) => c.endMs));
  db.prepare(
    `INSERT INTO shared_lecture_transcripts (id, course_code, session_no, source_url, cues, cue_count, duration_ms, collected_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, '2026-01-01T12:00:00Z')`,
  ).run(primary.id, codes[0], sessionNo, primary.url, JSON.stringify(cues), cues.length, duration);
  db.prepare(
    `INSERT INTO shared_lecture_summaries (transcript_id, summary_md, model, prompt_version, created_at)
     VALUES (?, ?, 'model', 'v3', '2026-01-01T12:00:00Z')`,
  ).run(primary.id, summaryMd);
  for (const row of rows) {
    db.prepare("UPDATE course_lectures SET shared_transcript_id = ? WHERE id = ?").run(primary.id, row.id);
  }
}

beforeAll(async () => {
  seedDatabase(db, { reset: false });
  process.env.SHARED_LECTURE_USERS = [sharedUser, regionalUser].join(",");

  for (const [id, program] of [
    [sharedUser, "bus-mkt"],
    [outsideUser, "bus-mkt"],
    [regionalUser, "reg-mgt"],
  ] as const) {
    db.prepare("INSERT INTO users (id, email, created_at, last_login_at) VALUES (?, ?, datetime('now'), datetime('now'))").run(
      id,
      `${id}@example.test`,
    );
    db.prepare(
      "INSERT INTO user_profiles (user_id, university_id, program_id, onboarded) VALUES (?, 'ru', ?, 1)",
    ).run(id, program);
  }

  db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'ACC1103')").run(sharedUser);

  // Add a regional lecture row for MGT3204 so campus filtering can be tested cleanly.
  db.prepare(
    "INSERT OR IGNORE INTO course_lectures (course_code, session_no, url, source) VALUES ('MGT3204', 1, 'https://ondemand.ru.ac.th/reg-mgt3204-1', 'ru-ondemand-regional')",
  ).run();

  seedSharedLecture(
    ["ACC1101", "ACC1103"],
    1,
    "# สรุปครั้งที่ 1\n## งบดุลและสมการบัญชี [01:05]\n- สินทรัพย์เท่ากับหนี้สินบวกส่วนของเจ้าของ [02:30]",
    [
      { startMs: 10000, endMs: 15000, text: "วันนี้เริ่มเรื่องงบแสดงฐานะการเงิน" },
      { startMs: 754000, endMs: 760000, text: "หลักการบันทึกเดบิตและเครดิต 100% ถูกต้อง" },
      { startMs: 900000, endMs: 905000, text: "สรุปเรื่อง" },
      { startMs: 906000, endMs: 912000, text: "งบกำไรขาดทุนเบ็ดเสร็จ" },
    ],
  );
  seedSharedLecture(
    ["ACC1101", "ACC1103"],
    2,
    "# สรุปครั้งที่ 2\n## การบันทึกบัญชี 100% ครบวงจร",
    [
      { startMs: 65000, endMs: 70000, text: "ทบทวนเดบิตเครดิตเพิ่มเติม" },
      { startMs: 600000, endMs: 610000, text: "ตัวอย่างการลงบัญชีเดบิตเงินสด" },
    ],
  );
  seedSharedLecture(
    ["LAW1101", "LAW1001"],
    1,
    "# สรุปบทเรียน\n## นิติกรรมและสัญญา\n- นิติกรรมฝ่ายเดียวและการแสดงเจตนา [10:00]",
    [{ startMs: 600000, endMs: 605000, text: "เรื่องนิติกรรมฝ่ายเดียวมีผลเมื่อใด" }],
  );
  seedSharedLecture(
    ["MGT3204"],
    1,
    "# สรุปการจัดการ\n## กลยุทธ์องค์กร\n- การวางแผนเชิงกลยุทธ์ส่วนกลาง",
    [{ startMs: 120000, endMs: 125000, text: "กลยุทธ์องค์กรระดับบริหาร" }],
  );

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { id: String(req.headers["x-test-user"]) } as Express.User;
    next();
  });
  app.use(createLecturesRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((done) => server.once("listening", done));
  base = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
});

afterAll(() => {
  if (oldShared === undefined) delete process.env.SHARED_LECTURE_USERS;
  else process.env.SHARED_LECTURE_USERS = oldShared;
  if (oldOwn === undefined) delete process.env.OWN_COURSES_ONLY_USERS;
  else process.env.OWN_COURSES_ONLY_USERS = oldOwn;
  server?.close();
  db.close();
});

describe("cross-lecture topic & keyword search", () => {
  it("finds summary heading/body matches and transcript cue timestamps across courses, prioritizing own courses", async () => {
    const res = await request("/lectures/search?q=" + encodeURIComponent("สมการบัญชี"));
    expect(res.status).toBe(200);
    const { hits } = (await res.json()) as { hits: LectureSearchHit[] };
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      course_code: "ACC1103",
      mine: true,
      session_no: 1,
      source: "summary",
      line: 1,
    });

    const lawRes = await request("/lectures/search?q=" + encodeURIComponent("นิติกรรม"));
    const { hits: lawHits } = (await lawRes.json()) as { hits: LectureSearchHit[] };
    expect(lawHits.map((h) => [h.course_code, h.source, h.time_label])).toEqual([
      ["LAW1101", "summary", undefined],
      ["LAW1101", "transcript", "10:00"],
    ]);
    expect(lawHits[0].line).toBe(1);
    expect(lawHits[1].startMs).toBe(600000);
    expect(lawHits[1].cue_index).toBe(0);
  });

  it("matches adjacent transcript cues and ignores raw JSON keys like startMs", async () => {
    const adjacent = await request("/lectures/search?q=" + encodeURIComponent("สรุปเรื่อง งบกำไรขาดทุน"));
    const { hits } = (await adjacent.json()) as { hits: LectureSearchHit[] };
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      course_code: "ACC1103",
      source: "transcript",
      time_label: "15:00",
      cue_index: 2,
    });

    const jsonKey = await request("/lectures/search?q=startMs");
    const { hits: keyHits } = (await jsonKey.json()) as { hits: LectureSearchHit[] };
    expect(keyHits).toEqual([]);
  });

  it("escapes SQLite LIKE wildcards and ignores queries shorter than 2 chars", async () => {
    const pct = await request("/lectures/search?q=" + encodeURIComponent("100%"));
    const { hits } = (await pct.json()) as { hits: LectureSearchHit[] };
    expect(hits.some((h) => h.course_code === "ACC1103" && h.source === "transcript" && h.time_label === "12:34")).toBe(true);
    expect(hits.some((h) => h.course_code === "ACC1103" && h.source === "summary" && h.session_no === 2)).toBe(true);

    const short = await request("/lectures/search?q=ก");
    expect(((await short.json()) as { hits: LectureSearchHit[] }).hits).toEqual([]);
  });

  it("searches student summary overrides and private imported transcripts without leaking across accounts", async () => {
    const putRes = await request("/lectures/summaries/ACC1103/1", sharedUser, "PUT", {
      summary_md: "# สรุปส่วนตัว\n## หัวข้อลับเฉพาะตัว\n- คีย์เวิร์ดเฉพาะของฉัน",
    });
    expect(putRes.ok).toBe(true);

    const editedHit = await request("/lectures/search?q=" + encodeURIComponent("หัวข้อลับเฉพาะตัว"));
    expect(((await editedHit.json()) as { hits: LectureSearchHit[] }).hits).toHaveLength(1);

    const leakedToOther = await request("/lectures/search?q=" + encodeURIComponent("หัวข้อลับเฉพาะตัว"), regionalUser);
    expect(((await leakedToOther.json()) as { hits: LectureSearchHit[] }).hits).toEqual([]);

    // Restore original summary so subsequent tests stay clean
    await request("/lectures/summaries/ACC1103/1", sharedUser, "DELETE");

    // Outside user cannot read shared summaries/transcripts, only their own imported bundle
    expect(((await (await request("/lectures/search?q=" + encodeURIComponent("นิติกรรม"), outsideUser)).json()) as { hits: LectureSearchHit[] }).hits).toEqual([]);
    importBundle(db, outsideUser, {
      format: "studyos-lecture-transcripts",
      version: 1,
      source: "ru-vod-subtitle",
      course_codes: ["ACC1103"],
      sessions: [{ no: 1, cues: [{ startMs: 42000, endMs: 48000, text: "โน้ตส่วนตัวที่นำเข้าเอง" }] }],
    });
    const privateRes = await request("/lectures/search?q=" + encodeURIComponent("นำเข้าเอง"), outsideUser);
    const { hits: privateHits } = (await privateRes.json()) as { hits: LectureSearchHit[] };
    expect(privateHits).toHaveLength(1);
    expect(privateHits[0]).toMatchObject({
      course_code: "ACC1103",
      source: "transcript",
      time_label: "0:42",
      has_summary: false,
    });
    expect(((await (await request("/lectures/search?q=" + encodeURIComponent("นำเข้าเอง"), sharedUser)).json()) as { hits: LectureSearchHit[] }).hits).toEqual([]);
  });

  it("respects OWN_COURSES_ONLY_USERS, campus visibility, and single-course filter", async () => {
    // Regional user should not see central MGT3204 when regional MGT3204 row exists
    const regMgt = await request("/lectures/search?q=" + encodeURIComponent("กลยุทธ์องค์กร"), regionalUser);
    expect(((await regMgt.json()) as { hits: LectureSearchHit[] }).hits).toEqual([]);

    const cenMgt = await request("/lectures/search?q=" + encodeURIComponent("กลยุทธ์องค์กร"), sharedUser);
    expect(((await cenMgt.json()) as { hits: LectureSearchHit[] }).hits.length).toBeGreaterThan(0);

    // Single-course filter finds multiple sessions/hits for ACC1103 and rejects invalid course codes
    const accOnly = await request("/lectures/search?q=" + encodeURIComponent("เดบิต") + "&course=ACC1103");
    const { hits: accHits } = (await accOnly.json()) as { hits: LectureSearchHit[] };
    expect(accHits.length).toBeGreaterThanOrEqual(2);
    expect(accHits.every((h) => h.course_code === "ACC1103")).toBe(true);
    expect(accHits.map((h) => h.time_label)).toEqual(["12:34", "1:05"]);

    expect((await request("/lectures/search?q=test&course=INVALID")).status).toBe(400);

    // OWN_COURSES_ONLY_USERS restricts to active courses only
    process.env.OWN_COURSES_ONLY_USERS = sharedUser;
    try {
      const ownLaw = await request("/lectures/search?q=" + encodeURIComponent("นิติกรรม"), sharedUser);
      expect(((await ownLaw.json()) as { hits: LectureSearchHit[] }).hits).toEqual([]);
      const ownAcc = await request("/lectures/search?q=" + encodeURIComponent("เดบิต"), sharedUser);
      expect(((await ownAcc.json()) as { hits: LectureSearchHit[] }).hits.length).toBeGreaterThan(0);
    } finally {
      delete process.env.OWN_COURSES_ONLY_USERS;
    }
  });

  it("opens SavedLecture directly at summaryLine or transcript timestamp and builds word highlight regex", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { LanguageProvider } = await import(new URL("../../client/src/i18n.tsx", import.meta.url).href);
    const { SavedLecture, buildWordHighlightRegex } = await import(
      new URL("../../client/src/components/SavedLecture.tsx", import.meta.url).href
    );

    const re = buildWordHighlightRegex("  นิติกรรม   สัญญา ");
    expect(re).not.toBeNull();
    expect("หลักนิติกรรมและสัญญา".split(re!)).toEqual(["หลัก", "นิติกรรม", "และ", "สัญญา", ""]);

    vi.stubGlobal("localStorage", { getItem: () => "th" });
    const html = renderToStaticMarkup(
      createElement(
        LanguageProvider,
        null,
        createElement(SavedLecture, {
          which: {
            code: "LAW1101",
            lecture: { no: 1, url: "https://ondemand.ru.ac.th/law1101", has_summary: true, transcript: { cues: 10, minutes: 30 } },
            tab: "transcript",
            atMs: 600000,
            cueIndex: 0,
            searchQuery: "นิติกรรม",
          },
          onDeleted: () => {},
        }),
      ),
    );
    expect(html).toContain("LAW1101");
    expect(html).toContain("ครั้งที่ 1");
    vi.unstubAllGlobals();
  });
});
