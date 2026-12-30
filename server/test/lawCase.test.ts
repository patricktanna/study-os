import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";

const generatedCasePayload = {
  topic: "นิติกรรมอำพรางและการแสดงเจตนาลวง",
  scenario: "นาย ก. เป็นหนี้นาย ข. อยู่ 200,000 บาท เพื่อหลีกเลี่ยงไม่ให้นาย ข. ยึดที่ดินของตน นาย ก. จึงทำสัญญาซื้อขายที่ดินแปลงดังกล่าวให้แก่นาย ค. โดยสมรู้ร่วมคิดกันว่าจะไม่โอนกรรมสิทธิ์กันจริงและไม่มีการชำระราคา ต่อมานาย ค. นำที่ดินไปขายต่อให้นาย ง. ซึ่งไม่ทราบเรื่องมาก่อนและซื้อไว้โดยสุจริตเสียค่าตอบแทน จงวินิจฉัยว่านิติกรรมระหว่างนาย ก. กับนาย ค. และระหว่างนาย ค. กับนาย ง. มีผลทางกฎหมายอย่างไร",
  issues: [
    "สัญญาซื้อขายที่ดินระหว่างนาย ก. กับนาย ค. มีผลสมบูรณ์หรือไม่",
    "นาย ง. บุคคลภายนอกผู้ซื้อโดยสุจริตและเสียค่าตอบแทนได้รับความคุ้มครองหรือไม่",
  ],
  legal_principles: "การแสดงเจตนาลวงโดยสมรู้กับคู่กรณีอีกฝ่ายหนึ่งย่อมตกเป็นโมฆะ แต่จะยกความโมฆะนั้นขึ้นเป็นข้อต่อสู้บุคคลภายนอกผู้ทำการโดยสุจริตและต้องเสียหายจากการแสดงเจตนาลวงนั้นไม่ได้",
  application: "นาย ก. และนาย ค. สมรู้ร่วมคิดกันทำสัญญาซื้อขายโดยไม่มีเจตนาผูกพันกันจริง สัญญาระหว่าง ก. กับ ค. จึงเป็นการแสดงเจตนาลวงและตกเป็นโมฆะ แต่นาย ง. เป็นบุคคลภายนอกที่ซื้อไว้โดยสุจริตและเสียค่าตอบแทน นาย ก. จึงไม่อาจยกความโมฆะขึ้นอ้างต่อสู้นาย ง. ได้",
  conclusion: "สัญญาซื้อขายระหว่างนาย ก. กับนาย ค. ตกเป็นโมฆะ แต่นาย ง. ได้รับความคุ้มครองในฐานะบุคคลภายนอกผู้สุจริต",
  checklist: [
    "จับประเด็นความสมบูรณ์ของสัญญาระหว่าง ก. กับ ค.",
    "อธิบายหลักการแสดงเจตนาลวงที่เป็นโมฆะ",
    "ปรับบทข้อยกเว้นคุ้มครองบุคคลภายนอกผู้สุจริตกับนาย ง.",
  ],
  citations: [1],
};

const gradePayload = {
  criterion_scores: { issues: 2, principles: 2, application: 2, conclusion: 1 },
  criterion_feedback: {
    issues: "จับประเด็นครบทั้ง 2 ประเด็นค่ะ",
    principles: "ยกหลักการแสดงเจตนาลวงได้ถูกต้อง ควรเสริมเงื่อนไขความเสียหายของบุคคลภายนอกด้วยนะคะ",
    application: "ปรับบทข้อเท็จจริงเข้ากับหลักกฎหมายได้ดีค่ะ",
    conclusion: "สรุปธงคำตอบชัดเจนค่ะ",
  },
  strengths: ["แยกประเด็นและปรับบทเป็นลำดับชัดเจน"],
  missing_points: ["ระบุเงื่อนไขเรื่องบุคคลภายนอกต้องเสียหายจากนิติกรรมลวง"],
  overall_feedback: "ทำได้ดีมากค่ะ โครงสร้างการปรับบทชัดเจนและครบถ้วน",
};

let nextMockResponse = JSON.stringify(generatedCasePayload);
const outboundBodies: string[] = [];

vi.stubEnv("DEEPSEEK_API_KEY", "test-key");
vi.stubEnv("DEEPSEEK_BASE_URL", "https://deepseek.test.invalid/anthropic");
const realFetch = globalThis.fetch;
vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (new URL(url).hostname === "127.0.0.1") return realFetch(input, init);
  outboundBodies.push(typeof init?.body === "string" ? init.body : "");
  // Return an Anthropic SSE stream since ai.ts uses client.messages.stream(...)
  const sse = [
    `event: message_start\ndata: ${JSON.stringify({ type: "message_start", message: { id: "m1", type: "message", role: "assistant", content: [], model: "deepseek-chat", stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 0 } } })}\n\n`,
    `event: content_block_start\ndata: ${JSON.stringify({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } })}\n\n`,
    `event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: nextMockResponse } })}\n\n`,
    `event: content_block_stop\ndata: ${JSON.stringify({ type: "content_block_stop", index: 0 })}\n\n`,
    `event: message_delta\ndata: ${JSON.stringify({ type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 120 } })}\n\n`,
    `event: message_stop\ndata: ${JSON.stringify({ type: "message_stop" })}\n\n`,
  ].join("");
  return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
});

const { openDb } = await import("../src/db.js");
const { seedDatabase } = await import("../src/seed.js");
const { findOrCreateUser } = await import("../src/auth.js");
const { setAiConsent, AI_CONSENT_VERSION } = await import("../src/aiConsent.js");
const { createLawCaseRouter, assembleStudentLawAnswer, formatLawModelAnswer, lawGradeTotal, lawScoreToAiScore, parseLawCaseMeta } = await import("../src/lawCase.js");
const { createAnalyticsRouter } = await import("../src/analytics.js");
const { markReviewAccount } = await import("../src/storeConfig.js");

const db = openDb(":memory:");
let server: Server;
let base = "";
let studentId = "";
let reviewId = "";

beforeAll(async () => {
  vi.stubEnv("SHARED_LECTURE_USERS", "*");
  seedDatabase(db, { reset: false });
  db.prepare("INSERT OR IGNORE INTO courses (code, name_th, name_en, credits, category, difficulty) VALUES ('LAW1103', 'แพ่ง 3: นิติกรรมสัญญา', 'Juristic Acts and Contracts', 3, 'MAJOR_REQ', 2)").run();
  db.prepare("INSERT OR IGNORE INTO course_lectures (id, course_code, session_no, url, source) VALUES (99001, 'LAW1103', 1, 'https://ondemand.ru.ac.th/law1103-1', 'ru-ondemand')").run();
  db.prepare("INSERT INTO shared_lecture_transcripts (id, course_code, session_no, source_url, cues, cue_count, duration_ms, collected_at) VALUES (99001, 'LAW1103', 1, 'https://ondemand.ru.ac.th/law1103-1', ?, 1, 60000, '2026-12-01')").run(
    JSON.stringify([{ startMs: 0, endMs: 60000, text: "การแสดงเจตนาลวงและการทำนิติกรรมอำพราง" }]),
  );
  db.prepare("UPDATE course_lectures SET shared_transcript_id = 99001 WHERE id = 99001").run();
  db.prepare("INSERT INTO shared_lecture_summaries (transcript_id, summary_md, model, prompt_version, created_at) VALUES (99001, ?, 'deepseek-chat', 'v3', '2026-12-01')").run(
    "# นิติกรรมอำพราง\nการแสดงเจตนาลวงโดยสมรู้กับคู่กรณีอีกฝ่ายเป็นโมฆะ แต่ยกขึ้นต่อสู้บุคคลภายนอกผู้สุจริตและเสียค่าตอบแทนไม่ได้",
  );

  studentId = findOrCreateUser(db, { email: "law-student@example.test" });
  setAiConsent(db, studentId, true, AI_CONSENT_VERSION);
  const lawProgram = (db.prepare("SELECT id FROM programs WHERE faculty_id LIKE '%law%' OR id LIKE '%law%' LIMIT 1").get() as { id: string } | undefined)?.id ?? "bus-mkt";
  db.prepare("INSERT OR IGNORE INTO program_courses (program_id, course_code, category) VALUES (?, 'LAW1103', 'CORE')").run(lawProgram);
  db.prepare("UPDATE user_profiles SET program_id = ? WHERE user_id = ?").run(lawProgram, studentId);

  reviewId = "review-appstore";
  db.prepare("INSERT OR IGNORE INTO users (id, email, created_at) VALUES (?, 'reviewer@apple.test', datetime('now'))").run(reviewId);
  markReviewAccount(reviewId);

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = { id: req.header("x-user")! } as Express.User; next(); });
  app.use("/api", createLawCaseRouter(db));
  app.use("/api", createAnalyticsRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(() => {
  server?.close();
  db.close();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const call = (user: string, method: string, path: string, body?: unknown) =>
  fetch(base + path, {
    method,
    headers: { "x-user": user, ...(body !== undefined && { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe("Law case-application helpers", () => {
  it("assembles structured 4-step answers and computes scores cleanly", () => {
    const text = assembleStudentLawAnswer({
      question_id: 1,
      sections: { issues: "ประเด็น 1", principles: "มาตรา 155", application: "ปรับบท...", conclusion: "โมฆะ" },
    });
    expect(text).toContain("1. ประเด็นที่ต้องวินิจฉัย:\nประเด็น 1");
    expect(text).toContain("4. สรุป / ธงคำตอบ:\nโมฆะ");

    const modelText = formatLawModelAnswer(generatedCasePayload);
    expect(modelText).toContain("1. ประเด็นที่ต้องวินิจฉัย");
    expect(modelText).toContain("4. ธงคำตอบ / สรุป");

    expect(lawGradeTotal(gradePayload)).toBe(7);
    expect(lawScoreToAiScore(8)).toBe(2);
    expect(lawScoreToAiScore(7)).toBe(1);
    expect(lawScoreToAiScore(3)).toBe(0);
    expect(parseLawCaseMeta(JSON.stringify({ kind: "law_case", session_nos: [1], issues: ["x"], legal_principles: "p", application: "a", conclusion: "c", checklist: ["k"] }))?.kind).toBe("law_case");
    expect(parseLawCaseMeta("not-json")).toBeNull();
  });
});

describe("Law case-application HTTP routes", () => {
  it("lists LAW* courses with shared lecture summaries, hides them from App Review accounts, and excludes unattempted cases from history", async () => {
    const res = await call(studentId, "GET", "/quiz/law-case/catalog");
    expect(res.status).toBe(200);
    const body = await res.json() as { courses: Array<{ code: string; lectures: Array<{ no: number }> }>; history: unknown[] };
    expect(body.courses.some((c) => c.code === "LAW1103" && c.lectures.some((l) => l.no === 1))).toBe(true);
    expect(body.history).toEqual([]);

    const revRes = await call(reviewId, "GET", "/quiz/law-case/catalog");
    expect(revRes.status).toBe(200);
    const revBody = await revRes.json() as { courses: unknown[] };
    expect(revBody.courses).toEqual([]);
  });

  it("rejects non-LAW courses and never leaks model answers on generate", async () => {
    const bad = await call(studentId, "POST", "/quiz/law-case/generate", { course_code: "ACC1101" });
    expect(bad.status).toBe(400);

    // Private student transcript with marker must NEVER be sent to AI.
    db.prepare("INSERT INTO lecture_transcripts (user_id, course_code, session_no, source, cues, cue_count, duration_ms) VALUES (?, 'LAW1103', 2, 'ru-vod-subtitle', ?, 1, 5000)")
      .run(studentId, JSON.stringify([{ startMs: 0, endMs: 5000, text: "SECRET-PRIVATE-IMPORT-TEXT" }]));

    nextMockResponse = JSON.stringify(generatedCasePayload);
    outboundBodies.length = 0;
    const genRes = await call(studentId, "POST", "/quiz/law-case/generate", { course_code: "LAW1103", session_no: 1, difficulty: 2 });
    expect(genRes.status).toBe(201);
    const genBody = await genRes.json() as { case: Record<string, unknown> };
    expect(genBody.case.course_code).toBe("LAW1103");
    expect(genBody.case.scenario).toContain("นาย ก.");
    // No-peeking invariant: model answer and rubric must NOT be returned at generation time.
    expect(genBody.case).not.toHaveProperty("issues");
    expect(genBody.case).not.toHaveProperty("legal_principles");
    expect(genBody.case).not.toHaveProperty("application");
    expect(genBody.case).not.toHaveProperty("conclusion");
    expect(genBody.case).not.toHaveProperty("model_answer");

    expect(outboundBodies.some((b) => b.includes("SECRET-PRIVATE-IMPORT-TEXT"))).toBe(false);

    // Still unattempted -> must NOT appear in catalog history yet.
    const catMid = await (await call(studentId, "GET", "/quiz/law-case/catalog")).json() as { history: unknown[] };
    expect(catMid.history).toEqual([]);

    // Grade the student's 4-step answer.
    nextMockResponse = JSON.stringify(gradePayload);
    const gradeRes = await call(studentId, "POST", "/quiz/law-case/grade", {
      question_id: genBody.case.id,
      sections: {
        issues: "สัญญาระหว่าง ก. กับ ค. สมบูรณ์หรือไม่ และ ง. ได้รับความคุ้มครองหรือไม่",
        principles: "การแสดงเจตนาลวงเป็นโมฆะ แต่ห้ามยกต่อสู้บุคคลภายนอกผู้สุจริต",
        application: "ก. กับ ค. ทำลวง จึงโมฆะ แต่นาย ง. สุจริตและเสียค่าตอบแทน",
        conclusion: "ก.-ค. โมฆะ แต่ ง. ได้รับความคุ้มครอง",
      },
    });
    expect(gradeRes.status).toBe(200);
    const gradeBody = await gradeRes.json() as { score_10: number; ai_score: number; flashcardCreated: boolean; model_answer: string; grade: typeof gradePayload };
    expect(gradeBody.score_10).toBe(7);
    expect(gradeBody.ai_score).toBe(1);
    expect(gradeBody.flashcardCreated).toBe(true);
    expect(gradeBody.model_answer).toContain("4. ธงคำตอบ");

    // Attempted -> now appears in catalog history.
    const catAfter = await (await call(studentId, "GET", "/quiz/law-case/catalog")).json() as { history: Array<{ id: number; score_10: number }> };
    expect(catAfter.history).toHaveLength(1);
    expect(catAfter.history[0].score_10).toBe(7);
  });

  it("supports self-check reveal only after a non-empty answer, without calling AI or breaking analytics", async () => {
    nextMockResponse = JSON.stringify(generatedCasePayload);
    const genRes = await call(studentId, "POST", "/quiz/law-case/generate", { course_code: "LAW1103", session_no: 1 });
    expect(genRes.status).toBe(201);
    const { case: c } = await genRes.json() as { case: { id: number } };

    // Blank reveal is refused (no peeking before attempting).
    const blankRes = await call(studentId, "POST", "/quiz/law-case/reveal", { question_id: c.id, answer: "   " });
    expect(blankRes.status).toBe(400);

    const beforeOutbound = outboundBodies.length;
    const revRes = await call(studentId, "POST", "/quiz/law-case/reveal", { question_id: c.id, answer: "ลองเขียนวิเคราะห์เอง..." });
    expect(revRes.status).toBe(200);
    expect(outboundBodies.length).toBe(beforeOutbound); // Zero AI calls!
    const revBody = await revRes.json() as { score_10: number | null; model_answer: string; flashcardCreated: boolean };
    expect(revBody.score_10).toBeNull();
    expect(revBody.flashcardCreated).toBe(false);
    expect(revBody.model_answer).toContain("ธงคำตอบ");

    // Analytics still succeeds cleanly without null/NaN mastery from self-check attempts.
    const anRes = await call(studentId, "GET", "/analytics");
    expect(anRes.status).toBe(200);
    const anBody = await anRes.json() as { courses: Array<{ quizAverage: number | null; weakTopics: Array<{ mastery: number }> }> };
    for (const c of anBody.courses) {
      if (c.quizAverage !== null) expect(Number.isFinite(c.quizAverage)).toBe(true);
      for (const wt of c.weakTopics) expect(Number.isFinite(wt.mastery)).toBe(true);
    }
  });
});

describe("Law case-application i18n and device cleanup", () => {
  it("has Thai and English parity for all new keys without literal brand names", () => {
    const i18n = readFileSync(new URL("../../client/src/i18n.tsx", import.meta.url), "utf8");
    const keys = [
      "quiz.lawCase", "lawCase.title", "lawCase.infoAria", "lawCase.infoBody", "lawCase.empty",
      "lawCase.pendingNotice", "lawCase.difficulty", "lawCase.diff.1", "lawCase.diff.2", "lawCase.diff.3",
      "lawCase.generate", "lawCase.generating", "lawCase.back", "lawCase.leaveTitle", "lawCase.leaveMsg",
      "lawCase.leaveConfirm", "lawCase.stay", "lawCase.modeGuided", "lawCase.modeFreeform",
      "lawCase.step.issues", "lawCase.step.principles", "lawCase.step.application", "lawCase.step.conclusion",
      "lawCase.ph.issues", "lawCase.ph.principles", "lawCase.ph.application", "lawCase.ph.conclusion", "lawCase.ph.freeform",
      "lawCase.submit", "lawCase.revealSelf", "lawCase.aiOffNotice", "lawCase.rubricTitle", "lawCase.scoreOf10",
      "lawCase.selfChecked", "lawCase.strengths", "lawCase.missingPoints", "lawCase.modelTitle",
      "lawCase.checklistTitle", "lawCase.yourAnswer", "lawCase.citations", "lawCase.sessionRef",
      "lawCase.openLecture", "lawCase.nextCase", "lawCase.historyTitle", "lawCase.reviewPast",
    ];
    for (const k of keys) {
      const escaped = k.replace(/\./g, "\\.");
      expect([...i18n.matchAll(new RegExp(`"${escaped}":\\s*"`, "g"))], k).toHaveLength(2);
    }
    const deviceData = readFileSync(new URL("../../client/src/deviceData.ts", import.meta.url), "utf8");
    expect(deviceData).toContain("studyos.lawCase:${userId}");
  });

  it("coerces common LLM rubric/schema variations (decimal scores, extra bullets, string citations) instead of 502", async () => {
    const { GeneratedLawCaseSchema, LawCaseGradeSchema } = await import("../src/lawCase.js");
    const grade = LawCaseGradeSchema.parse({
      criterion_scores: { issues: 1.5, principles: "2.5", application: 4, conclusion: -1 },
      criterion_feedback: { issues: "ดีค่ะ", principles: "", application: "  ", conclusion: "ชัดเจนค่ะ" },
      strengths: ["", "จับประเด็นได้", "ยกมาตราครบ", "เขียนอ่านง่าย", "ลำดับดี", "เกิน 4 ข้อ"],
      missing_points: ["ขาดข้อยกเว้น", "ขาดผลทางกฎหมาย", "a", "b", "c", "d"],
      overall_feedback: "ทำได้ดีค่ะ",
    });
    expect(grade.criterion_scores).toEqual({ issues: 2, principles: 3, application: 3, conclusion: 0 });
    expect(grade.criterion_feedback.principles).toBe("-");
    expect(grade.criterion_feedback.application).toBe("-");
    expect(grade.strengths).toHaveLength(4);
    expect(grade.missing_points).toHaveLength(5);

    const gen = GeneratedLawCaseSchema.parse({
      topic: "ก".repeat(250),
      scenario: "นาย ก. ทำสัญญาซื้อขายที่ดินกับนาง ข. โดยไม่ได้จดทะเบียนต่อพนักงานเจ้าหน้าที่ จงวินิจฉัยว่าสัญญามีผลอย่างไร",
      issues: ["1", "2", "3", "4", "5", "6"],
      legal_principles: "ป.พ.พ. มาตรา 456 การซื้อขายอสังหาริมทรัพย์ต้องทำเป็นหนังสือและจดทะเบียน",
      application: "สัญญาซื้อขายที่ดินระหว่างนาย ก. และนาง ข. ไม่ได้จดทะเบียนจึงตกเป็นโมฆะ",
      conclusion: "สัญญาซื้อขายเป็นโมฆะ",
      checklist: ["ประเด็น", "มาตรา 456", "ปรับบท", "สรุป", "ผล", "เพิ่ม", "เกิน"],
      citations: ["ครั้งที่ 1", 0, "2", "invalid"],
    });
    expect(gen.topic).toHaveLength(200);
    expect(gen.issues).toHaveLength(5);
    expect(gen.checklist).toHaveLength(6);
    expect(gen.citations).toEqual([1, 2]);
  });

  it("retries law-case generation and grading when leaked Malay/foreign tokens appear and succeeds on clean retry", async () => {
    const dirtyCase = {
      ...generatedCasePayload,
      scenario: "นายสมชายจะใช้มาตรการทางกฎหมายใดเพื่อรักษาประโยชน์ของตน mengenai กองทรัพย์สินของนายสมศักดิ์",
    };
    const dirtyGrade = {
      ...gradePayload,
      overall_feedback: "ยังขาดธงคำตอบ تمامส่วนค่ะ",
    };

    const origFetch = globalThis.fetch;
    let aiCallIndex = 0;
    const responses = [JSON.stringify(dirtyCase), JSON.stringify(generatedCasePayload), JSON.stringify(dirtyGrade), JSON.stringify(gradePayload)];
    vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (new URL(url).hostname === "127.0.0.1") return origFetch(input, init);
      const bodyText = responses[aiCallIndex++] ?? JSON.stringify(gradePayload);
      const sse = [
        `event: message_start\ndata: ${JSON.stringify({ type: "message_start", message: { id: "m2", type: "message", role: "assistant", content: [], model: "deepseek-chat", stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 0 } } })}\n\n`,
        `event: content_block_start\ndata: ${JSON.stringify({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } })}\n\n`,
        `event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: bodyText } })}\n\n`,
        `event: content_block_stop\ndata: ${JSON.stringify({ type: "content_block_stop", index: 0 })}\n\n`,
        `event: message_delta\ndata: ${JSON.stringify({ type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 120 } })}\n\n`,
        `event: message_stop\ndata: ${JSON.stringify({ type: "message_stop" })}\n\n`,
      ].join("");
      return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
    });

    try {
      const genRes = await call(studentId, "POST", "/quiz/law-case/generate", { course_code: "LAW1103", session_no: 1 });
      expect(genRes.status).toBe(201);
      const genBody = await genRes.json() as { case: { id: number; scenario: string } };
      expect(genBody.case.scenario).not.toContain("mengenai");

      const gradeRes = await call(studentId, "POST", "/quiz/law-case/grade", {
        question_id: genBody.case.id,
        sections: { issues: "ก", principles: "ข", application: "ค", conclusion: "ง" },
      });
      expect(gradeRes.status).toBe(200);
      const gradeBody = await gradeRes.json() as { grade: { overall_feedback: string } };
      expect(gradeBody.grade.overall_feedback).not.toContain("تمام");
      expect(aiCallIndex).toBe(4);
    } finally {
      vi.stubGlobal("fetch", origFetch);
    }
  });
});
