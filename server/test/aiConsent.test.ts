/**
 * AI consent (owner 2026-12-02, decision 2): nothing of a student's goes to DeepSeek without her
 * current yes, and it is the SERVER that refuses.
 *
 * 1. The consent store and its API (aiConsent.ts): version and time kept, a withdrawal recorded, a
 *    yes to older text not counted.
 * 2. THE TRIPWIRE: the REAL routers with their REAL AI paths (no injected models), and the global
 *    fetch replaced by a recorder. Every route that can send a student's content to AI is driven for
 *    a student without consent: the explicit ones answer 403 AI_CONSENT_REQUIRED, the automatic ones
 *    succeed, and NOT ONE request leaves. As a positive control every case is run again for a student
 *    who said yes, and each must reach the DeepSeek address, so the zero above cannot be vacuous.
 *    Then: after a withdrawal, and after a yes to an older notice, nothing leaves again. No request
 *    ever carries her imported transcript (decision 8) or a photo's hidden details (4(c)).
 * 3. COVERAGE: every server file that imports the AI gateway is one this test drives. A new AI
 *    route must be added to CASES below (CLAUDE.md rule).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { crc32 } from "node:zlib";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

const uploadDir = mkdtempSync(join(tmpdir(), "ai-consent-"));
vi.stubEnv("DEEPSEEK_API_KEY", "test-key");
vi.stubEnv("DEEPSEEK_BASE_URL", "https://deepseek.test.invalid/anthropic");
vi.stubEnv("UPLOAD_DIR", uploadDir);
vi.stubEnv("SHARED_LECTURE_USERS", "*");

// Every request that is not to this test's own server is recorded and refused (400: the SDK does
// not retry it). Nothing can reach a real address.
const realFetch = globalThis.fetch;
const outbound: { url: string; body: string }[] = [];
const bodyText = (body: unknown) =>
  typeof body === "string" ? body : body instanceof Uint8Array ? Buffer.from(body).toString("utf8") : String(body ?? "");
vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (new URL(url).hostname === "127.0.0.1") return realFetch(input, init);
  outbound.push({ url, body: bodyText(init?.body) });
  return new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "recorded by the test" } }), {
    status: 400,
    headers: { "content-type": "application/json" },
  });
});

const express = (await import("express")).default;
const sharp = (await import("sharp")).default;
const { openDb } = await import("../src/db.js");
const { seedDatabase } = await import("../src/seed.js");
const { findOrCreateUser } = await import("../src/auth.js");
const { aiConsent, aiConsentHistory, hasAiConsent, setAiConsent, createAiConsentRouter, AI_CONSENT_VERSION } = await import("../src/aiConsent.js");
const { KEPT_ON_RESET } = await import("../src/accountReset.js");
const { createAutomaticLectureNotes, createLectureNotesRouter } = await import("../src/createdLectureNotes.js");
const { createSketchRouter } = await import("../src/sketchRoutes.js");
const { createNotesRouter } = await import("../src/notes.js");
const { createQuizRouter } = await import("../src/quiz.js");
const { createLawCaseRouter } = await import("../src/lawCase.js");
const { createMaterialsRouter } = await import("../src/materials.js");
const { createAnnotationReader, createLectureAnnotationsRouter } = await import("../src/lectureAnnotations.js");
const { createLecturesRouter } = await import("../src/lectures.js");

const db = openDb(":memory:");
let server: Server;
let base = "";
const PRIVATE_MARKER = "PRIVATE-TRANSCRIPT-MARKER";
const EXIF_MARKER = "EXIF-MARKER";

beforeAll(async () => {
  seedDatabase(db, { reset: false });
  // A lecture with a shared summary, as the owner prepares them.
  const lecture = (db.prepare("SELECT id FROM course_lectures WHERE course_code='ACC1101' AND session_no=1").get() as { id: number }).id;
  db.prepare("INSERT INTO shared_lecture_transcripts VALUES (?,'ACC1101',1,'fixture','[]',1,1000,'today')").run(lecture);
  db.prepare("UPDATE course_lectures SET shared_transcript_id=? WHERE id=?").run(lecture, lecture);
  db.prepare("INSERT INTO shared_lecture_summaries VALUES (?,'First line'||char(10)||'Second line','fixture','v3','today')").run(lecture);
  const app = express();
  app.use(express.json({ limit: "20mb" }));
  app.use((req, _res, next) => { req.user = { id: req.header("x-user")! } as Express.User; next(); });
  const auto = createAutomaticLectureNotes(db);
  const sketches = createSketchRouter(db, undefined, undefined, auto.changed);
  const reader = createAnnotationReader(db);
  app.use("/api", createAiConsentRouter(db));
  app.use("/api", createNotesRouter(db, auto.changed, sketches.startLecturePages));
  app.use("/api", createLectureNotesRouter(db, undefined, auto));
  app.use("/api", sketches);
  app.use("/api", createQuizRouter(db));
  app.use("/api", createLawCaseRouter(db));
  app.use("/api", createMaterialsRouter(db));
  app.use("/api", createLecturesRouter(db, reader, auto.changed, sketches.lectureReading));
  app.use("/api", createLectureAnnotationsRouter(db, undefined, reader, auto.changed));
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => {
  server?.close();
  db.close();
  rmSync(uploadDir, { recursive: true, force: true });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const call = (user: string, method: string, path: string, body?: unknown) =>
  fetch(base + path, {
    method,
    headers: { "x-user": user, ...(body !== undefined && !(body instanceof FormData) && { "content-type": "application/json" }) },
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  });

describe("her answer to the AI notice", () => {
  it("starts at 'ask', and stores a yes and a no with the version and the time", async () => {
    const u = findOrCreateUser(db, { email: "store@example.test" });
    expect(await (await call(u, "GET", "/ai/consent")).json()).toMatchObject({ state: "ask", changed: false, version: AI_CONSENT_VERSION, granted_at: null, available: true });
    // A yes to text she was not shown (another version) is refused and stores nothing.
    const stale = await call(u, "PUT", "/ai/consent", { allow: true, version: AI_CONSENT_VERSION + 1 });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ code: "AI_CONSENT_VERSION", version: AI_CONSENT_VERSION });
    expect(db.prepare("SELECT 1 FROM ai_consent WHERE user_id = ?").get(u)).toBeUndefined();
    for (const bad of [{}, { allow: "yes", version: 1 }, { allow: true, version: 0 }, { allow: true }, { allow: true, version: AI_CONSENT_VERSION, age: "18" }]) {
      expect((await call(u, "PUT", "/ai/consent", bad)).status).toBe(400);
    }
    // A yes without her age answer (20 or older, or under 20 with a parent's or guardian's agreement) is refused.
    const noAge = await call(u, "PUT", "/ai/consent", { allow: true, version: AI_CONSENT_VERSION });
    expect(noAge.status).toBe(400);
    expect(await noAge.json()).toMatchObject({ code: "AI_AGE_REQUIRED" });
    expect(db.prepare("SELECT 1 FROM ai_consent WHERE user_id = ?").get(u)).toBeUndefined();
    const yes = (await (await call(u, "PUT", "/ai/consent", { allow: true, version: AI_CONSENT_VERSION, age: "under_20_guardian_agrees" })).json()) as { state: string; granted_at: string; withdrawn_at: string | null };
    expect(db.prepare("SELECT age FROM ai_consent WHERE user_id = ?").pluck().get(u)).toBe("under_20_guardian_agrees");
    expect(db.prepare("SELECT age FROM ai_consent_events WHERE user_id = ? ORDER BY id DESC LIMIT 1").pluck().get(u)).toBe("under_20_guardian_agrees");
    expect(yes).toMatchObject({ state: "on", withdrawn_at: null });
    expect(Date.now() - Date.parse(yes.granted_at)).toBeLessThan(60_000);
    // A no after a yes: off, the withdrawal time kept, and when she said yes kept too.
    const no = (await (await call(u, "PUT", "/ai/consent", { allow: false, version: AI_CONSENT_VERSION })).json()) as { state: string; granted_at: string; withdrawn_at: string };
    expect(no).toMatchObject({ state: "off", granted_at: yes.granted_at });
    expect(no.withdrawn_at).toBeTruthy();
    // A no is never refused, even from an old page.
    expect((await call(u, "PUT", "/ai/consent", { allow: false, version: AI_CONSENT_VERSION + 5 })).status).toBe(200);
    // Yes again clears the withdrawal.
    expect(await (await call(u, "PUT", "/ai/consent", { allow: true, version: AI_CONSENT_VERSION, age: "20_or_older" })).json()).toMatchObject({ state: "on", withdrawn_at: null });
    expect(db.prepare("SELECT allowed, version FROM ai_consent WHERE user_id = ?").get(u)).toEqual({ allowed: 1, version: AI_CONSENT_VERSION });
  });

  it("does not count a yes to an older notice, and one student's answer is hers alone", () => {
    const a = findOrCreateUser(db, { email: "old-yes@example.test" });
    const b = findOrCreateUser(db, { email: "other@example.test" });
    setAiConsent(db, a, true, AI_CONSENT_VERSION);
    expect(hasAiConsent(db, a)).toBe(true);
    expect(aiConsent(db, b).state).toBe("ask");
    expect(hasAiConsent(db, b)).toBe(false);
    db.prepare("UPDATE ai_consent SET version = ? WHERE user_id = ?").run(AI_CONSENT_VERSION + 1, a);
    expect(aiConsent(db, a)).toMatchObject({ state: "ask", changed: true });
    expect(hasAiConsent(db, a)).toBe(false);
  });

  it("is deleted with the account", () => {
    const u = findOrCreateUser(db, { email: "gone@example.test" });
    setAiConsent(db, u, true, AI_CONSENT_VERSION);
    db.prepare("DELETE FROM users WHERE id = ?").run(u);
    expect(db.prepare("SELECT 1 FROM ai_consent WHERE user_id = ?").get(u)).toBeUndefined();
    expect(db.prepare("SELECT 1 FROM ai_consent_events WHERE user_id = ?").get(u)).toBeUndefined();
  });

  it("keeps every answer: after yes, no, yes the record still shows she said yes from T1 to T2", () => {
    const u = findOrCreateUser(db, { email: "history@example.test" });
    const t1 = new Date("2026-12-08T01:00:00Z"), t2 = new Date("2026-12-09T01:00:00Z"), t3 = new Date("2026-12-10T01:00:00Z");
    setAiConsent(db, u, true, AI_CONSENT_VERSION, t1, "under_20_guardian_agrees");
    setAiConsent(db, u, false, AI_CONSENT_VERSION, t2, "20_or_older"); // a no carries no age answer
    setAiConsent(db, u, true, AI_CONSENT_VERSION, t3, "20_or_older");
    // The current answer alone no longer shows T1–T2...
    expect(aiConsent(db, u)).toMatchObject({ state: "on", granted_at: t3.toISOString(), withdrawn_at: null });
    // ...the history does, with her age answer at each yes, and it is never rewritten.
    expect(aiConsentHistory(db, u)).toEqual([
      { allowed: 1, version: AI_CONSENT_VERSION, at: t1.toISOString(), age: "under_20_guardian_agrees" },
      { allowed: 0, version: AI_CONSENT_VERSION, at: t2.toISOString(), age: null },
      { allowed: 1, version: AI_CONSENT_VERSION, at: t3.toISOString(), age: "20_or_older" },
    ]);
    const columns = (db.prepare("PRAGMA table_info(ai_consent_events)").all() as { name: string }[]).map((c) => c.name).sort();
    expect(columns).toEqual(["age", "allowed", "at", "id", "user_id", "version"]); // no IP address, no device, no date of birth
    // The age answer is one of two choices, never a date or a number of years.
    expect(() => db.prepare("INSERT INTO ai_consent_events (user_id, allowed, version, at, age) VALUES (?, 1, 2, 'x', '2007-05-01')").run(u)).toThrow(/CHECK/);
    // Kept by Reset account (it is the record behind content already sent), listed with its reason.
    expect(Object.keys(KEPT_ON_RESET)).toContain("ai_consent_events");
  });
});

// ---------- the tripwire ----------

/** A photo with hidden details (its description is the marker), stored as it was uploaded. */
let exifPhoto: Buffer;
/** Ink as a PNG carrying a text chunk with the marker. */
let inkPng = "";
let blankPdf: Buffer;

beforeAll(async () => {
  exifPhoto = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#f4f4f4" } })
    .withExif({ IFD0: { ImageDescription: EXIF_MARKER, Make: "TermtrailTestCam" } })
    .jpeg()
    .toBuffer();
  expect(exifPhoto.includes(EXIF_MARKER)).toBe(true); // the fixture really carries it
  const png = await sharp({ create: { width: 40, height: 20, channels: 3, background: "#ffffff" } }).png().toBuffer();
  const text = Buffer.concat([Buffer.from("tEXt", "latin1"), Buffer.from(`Comment\0${EXIF_MARKER}`, "latin1")]);
  const chunk = Buffer.alloc(text.length + 8);
  chunk.writeUInt32BE(text.length - 4, 0);
  text.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(text), text.length + 4);
  const withText = Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]);
  expect((await sharp(withText).metadata()).width).toBe(40); // still a valid PNG
  inkPng = withText.toString("base64");
  blankPdf = onePagePdf();
});

/** The smallest valid one-page PDF with no text, so its page counts as scanned. */
function onePagePdf(): Buffer {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

type Consent = "ask" | "on" | "off" | "old";
let seq = 0;
function student(consent: Consent): string {
  const id = findOrCreateUser(db, { email: `tripwire-${++seq}@example.test` });
  if (consent === "on" || consent === "off" || consent === "old") setAiConsent(db, id, true, AI_CONSENT_VERSION);
  if (consent === "off") setAiConsent(db, id, false, AI_CONSENT_VERSION);
  if (consent === "old") db.prepare("UPDATE ai_consent SET version = ? WHERE user_id = ?").run(AI_CONSENT_VERSION + 1, id);
  return id;
}
const LECTURE = () => (db.prepare("SELECT id FROM course_lectures WHERE course_code='ACC1101' AND session_no=1").get() as { id: number }).id;
function file(content: Buffer, ext: string): string {
  const name = `trip_${randomUUID()}.${ext}`;
  writeFileSync(join(uploadDir, name), content);
  return `/api/uploads/${name}`;
}
function note(user: string, o: { text?: string; images?: string[]; lecture?: boolean; course?: string } = {}): number {
  return Number(db.prepare("INSERT INTO notes (user_id, course_code, lecture_id, created_at, title, raw_text, image_paths) VALUES (?, ?, ?, datetime('now'), 't', ?, ?)")
    .run(user, o.course ?? "ACC1101", o.lecture ? LECTURE() : null, o.text ?? null, JSON.stringify(o.images ?? [])).lastInsertRowid);
}
function material(user: string, o: { type: "image" | "pdf"; path: string; text?: string; status?: string }): number {
  const id = Number(db.prepare("INSERT INTO materials (user_id, course_code, filename, file_type, file_path, material_kind, upload_status, created_at) VALUES (?, 'ACC1101', 'doc', ?, ?, 'past_exam', ?, datetime('now'))")
    .run(user, o.type, o.path, o.status ?? "pending").lastInsertRowid);
  if (o.text) db.prepare("INSERT INTO material_pages (material_id, page_num, extracted_text, extraction_method, confidence, created_at) VALUES (?, 1, ?, 'pdf_text', 1, datetime('now'))").run(id, o.text);
  return id;
}
function question(user: string, type: "short" | "mcq"): number {
  return Number(db.prepare("INSERT INTO questions (user_id, course_code, question, model_answer, type, choices_json) VALUES (?, 'ACC1101', 'Q?', 'A', ?, ?)")
    .run(user, type, type === "mcq" ? '["A","B","C","D"]' : null).lastInsertRowid);
}
function mark(user: string, status: "pending" | "ready" | "failed"): number {
  return Number(db.prepare("INSERT INTO lecture_annotations (user_id, lecture_id, client_key, quote, prefix, suffix, mark, png, colors, ocr_status) VALUES (?, ?, ?, 'First line', '', '', 'underline', ?, '[\"#006688\"]', ?)")
    .run(user, LECTURE(), randomUUID(), Buffer.from(inkPng, "base64"), status).lastInsertRowid);
}
const ink = { png: () => inkPng, colors: ["#006688"] };
const annotations = "/lectures/ACC1101/1/annotations";

/**
 * Every way a student's content can reach AI. `explicit`: she asked for AI, so without consent the
 * answer is 403 AI_CONSENT_REQUIRED. `automatic`: AI work that runs by itself; without consent the
 * request succeeds and AI is skipped. `none`: never AI (a control that must never send).
 */
type Case = { name: string; kind: "explicit" | "automatic" | "none"; run: (u: string) => Promise<Response> };
const CASES: Case[] = [
  // notes.ts
  { name: "summarise a note", kind: "explicit", run: (u) => call(u, "POST", `/notes/${note(u, { text: "my note", images: [file(exifPhoto, "jpg")] })}/summarize`, {}) },
  { name: "summarise a course", kind: "explicit", run: (u) => { note(u, { text: "course note" }); return call(u, "POST", "/notes/summarize-course", { course_code: "ACC1101" }); } },
  {
    name: "a new note (text and photo) is summarised on save", kind: "automatic", run: (u) => {
      const form = new FormData();
      form.append("course_code", "ACC1101");
      form.append("raw_text", "typed note");
      form.append("images", new Blob([new Uint8Array(exifPhoto)], { type: "image/jpeg" }), "p.jpg");
      return call(u, "POST", "/notes", form);
    },
  },
  {
    name: "photos saved from the lecture tray are read", kind: "automatic", run: (u) => {
      const form = new FormData();
      form.append("course_code", "ACC1101"); form.append("lecture_no", "1"); form.append("lecture_tray", "1");
      form.append("images", new Blob([new Uint8Array(exifPhoto)], { type: "image/jpeg" }), "p.jpg");
      return call(u, "POST", "/notes", form);
    },
  },
  // quiz.ts
  { name: "a quiz from a note", kind: "explicit", run: (u) => call(u, "POST", "/quiz/generate", { source: "note", note_id: note(u, { text: "quiz me" }) }) },
  { name: "a quiz from a course", kind: "explicit", run: (u) => { note(u, { text: "quiz me" }); return call(u, "POST", "/quiz/generate", { source: "course", course_code: "ACC1101" }); } },
  { name: "a quiz from her documents", kind: "explicit", run: (u) => { material(u, { type: "pdf", path: file(blankPdf, "pdf"), text: "document text", status: "done" }); return call(u, "POST", "/quiz/generate-from-material", { course_code: "ACC1101" }); } },
  { name: "marking a written answer", kind: "explicit", run: (u) => call(u, "POST", "/quiz/answer", { question_id: question(u, "short"), my_answer: "my answer" }) },
  { name: "marking a multiple-choice answer (no AI)", kind: "none", run: (u) => call(u, "POST", "/quiz/answer", { question_id: question(u, "mcq"), my_answer: "A" }) },
  // lawCase.ts
  {
    name: "a law case-application scenario", kind: "explicit", run: (u) => {
      db.prepare("INSERT INTO lecture_transcripts (user_id, course_code, session_no, source, cues, cue_count, duration_ms) VALUES (?, 'LAW2116', 1, 'ru-vod-subtitle', ?, 1, 9000)")
        .run(u, JSON.stringify([{ startMs: 0, endMs: 9000, text: `${PRIVATE_MARKER} private law transcript` }]));
      note(u, { course: "LAW2116", text: "นิติกรรมและสัญญาซื้อขาย" });
      return call(u, "POST", "/quiz/law-case/generate", { course_code: "LAW2116" });
    },
  },
  { name: "marking a law case-application answer", kind: "explicit", run: (u) => call(u, "POST", "/quiz/law-case/grade", { question_id: question(u, "short"), answer: "1. ประเด็น..." }) },
  { name: "revealing a law case model answer (no AI)", kind: "none", run: (u) => call(u, "POST", "/quiz/law-case/reveal", { question_id: question(u, "short"), answer: "คำตอบที่เขียนเอง" }) },
  // materials.ts and pdf.ts
  { name: "chapters suggested from a document", kind: "explicit", run: (u) => call(u, "POST", "/chapters/suggest", { material_id: material(u, { type: "pdf", path: file(blankPdf, "pdf"), text: "contents", status: "done" }) }) },
  { name: "a past exam read into questions", kind: "explicit", run: (u) => call(u, "POST", `/materials/${material(u, { type: "pdf", path: file(blankPdf, "pdf"), text: "1. question", status: "done" })}/parse-exam`, {}) },
  { name: "a picture document read", kind: "explicit", run: (u) => call(u, "POST", `/materials/${material(u, { type: "image", path: file(exifPhoto, "jpg") })}/process`, {}) },
  {
    name: "a scanned PDF page read", kind: "automatic", run: async (u) => {
      const id = material(u, { type: "pdf", path: file(blankPdf, "pdf") });
      const r = await call(u, "POST", `/materials/${id}/process`, {});
      await vi.waitFor(() => expect(db.prepare("SELECT upload_status FROM materials WHERE id=?").get(id)).not.toEqual({ upload_status: "processing" }), { timeout: 8000 });
      return r;
    },
  },
  // sketchRoutes.ts and sketchModel.ts
  { name: "reading a drawn page or photo", kind: "explicit", run: (u) => call(u, "POST", `/notes/${note(u, { images: [file(exifPhoto, "jpg")] })}/sketch/0`, {}) },
  {
    name: "a correction to a page reading", kind: "explicit", run: (u) => {
      const id = note(u, { images: [file(exifPhoto, "jpg")] });
      const document = { reading: { items: [], lines: [], groups: [], notes: { title: "t", blocks: [] }, please_check: [] }, width: 300, height: 200, pictures: [], checks: [{ question: "q?", your_reading: "x" }] };
      db.prepare("INSERT INTO sketch_pages (note_id, image_index, document_json, revision) VALUES (?, 0, ?, 1)").run(id, JSON.stringify(document));
      return call(u, "POST", `/notes/${id}/sketch/0/answers`, { revision: 1, answers: [{ yes: false, correction: "it says y" }] });
    },
  },
  {
    name: "opening a lecture photo's page", kind: "automatic", run: (u) => {
      const id = note(u, { lecture: true, images: [file(exifPhoto, "jpg")] });
      db.prepare("INSERT INTO sketch_pages (note_id, image_index, auto_read) VALUES (?, 0, 1)").run(id);
      return call(u, "GET", `/notes/${id}/sketch/0`);
    },
  },
  {
    name: "opening her lecture notes", kind: "automatic", run: (u) => {
      const id = note(u, { lecture: true, images: [file(exifPhoto, "jpg")] });
      db.prepare("INSERT INTO sketch_pages (note_id, image_index, auto_read) VALUES (?, 0, 1)").run(id);
      mark(u, "pending");
      return call(u, "GET", "/lectures/ACC1101/1/personal-notes");
    },
  },
  // lectureAnnotations.ts
  { name: "ink on the summary", kind: "automatic", run: (u) => call(u, "POST", annotations, { key: randomUUID(), anchor: { quote: "First line", prefix: "", suffix: "", mark: "underline" }, png: ink.png(), colors: ink.colors }) },
  { name: "ink changed", kind: "automatic", run: (u) => call(u, "PUT", `${annotations}/${mark(u, "ready")}/ink`, { png: ink.png(), colors: ink.colors, revision: 1 }) },
  {
    name: "ink on her own imported transcript", kind: "automatic", run: (u) => {
      db.prepare("INSERT INTO lecture_transcripts (user_id, course_code, session_no, source, cues, cue_count, duration_ms) VALUES (?, 'ACC1101', 2, 'ru-vod-subtitle', ?, 1, 9000)")
        .run(u, JSON.stringify([{ startMs: 0, endMs: 9000, text: `${PRIVATE_MARKER} and the private words here` }]));
      return call(u, "POST", "/lectures/ACC1101/2/annotations?source=transcript", { key: randomUUID(), anchor: { quote: "the private words", prefix: "", suffix: "", mark: "underline" }, png: ink.png(), colors: ink.colors });
    },
  },
  { name: "listing her ink", kind: "automatic", run: (u) => { mark(u, "pending"); return call(u, "GET", annotations); } },
  { name: "reading ink again", kind: "explicit", run: (u) => call(u, "POST", `${annotations}/${mark(u, "failed")}/retry`, { revision: 1 }) },
  { name: "reading ink (older apps)", kind: "explicit", run: (u) => call(u, "POST", `${annotations}/${mark(u, "failed")}/read`, {}) },
  // createdLectureNotes.ts
  { name: "her notes placed beside the summary", kind: "automatic", run: (u) => { note(u, { lecture: true, text: "beside the summary" }); return call(u, "GET", "/lectures/ACC1101/1/combined-notes"); } },
  { name: "placing her notes again", kind: "explicit", run: (u) => { note(u, { lecture: true, text: "beside the summary" }); return call(u, "POST", "/lectures/ACC1101/1/combined-notes/retry", {}); } },
  { name: "combined notes (older apps)", kind: "explicit", run: (u) => { note(u, { lecture: true, text: "beside the summary" }); return call(u, "POST", "/lectures/ACC1101/1/created-notes", { mode: "combined" }); } },
  { name: "separate notes (no AI)", kind: "none", run: (u) => { note(u, { lecture: true, text: "beside the summary" }); return call(u, "POST", "/lectures/ACC1101/1/created-notes", { mode: "separate" }); } },
  { name: "editing the lecture summary", kind: "automatic", run: (u) => { note(u, { lecture: true, text: "beside the summary" }); return call(u, "PUT", "/lectures/summaries/ACC1101/1", { summary_md: "My own first line\nSecond line" }); } },
];

/** Wait until nothing has been sent for a while (every background job has finished). */
async function settle() {
  for (let quiet = 0; quiet < 3;) {
    const n = outbound.length;
    await new Promise((resolve) => setTimeout(resolve, 80));
    quiet = outbound.length === n ? quiet + 1 : 0;
  }
}

/**
 * Run every case for a fresh student in the given state; returns how many requests each sent.
 * With her yes each case is run alone (the previous one's background work has finished), so a
 * case's count is its own; without it any request at all fails the test, so no waiting is needed.
 */
async function runAll(consent: Consent) {
  const sent: Record<string, number> = {};
  for (const c of CASES) {
    if (consent === "on") await settle();
    const before = outbound.length;
    const u = student(consent);
    const r = await c.run(u);
    const body = await r.text();
    if (consent !== "on") {
      if (c.kind === "explicit") {
        expect(r.status, c.name).toBe(403);
        expect(JSON.parse(body), c.name).toMatchObject({ code: "AI_CONSENT_REQUIRED" });
      } else {
        expect(r.ok, `${c.name}: ${r.status} ${body}`).toBe(true);
      }
    }
    if (consent === "on" && c.kind !== "none") await vi.waitFor(() => expect(outbound.length, c.name).toBeGreaterThan(before), { timeout: 8000 });
    if (consent === "on") await settle();
    sent[c.name] = outbound.length - before;
  }
  await settle(); // background work started by the last cases
  return sent;
}

describe("THE TRIPWIRE: without her yes, nothing of hers leaves the server", () => {
  it("drives every AI path for a student who has not been asked: explicit ones ask, automatic ones skip, none sends", async () => {
    const sent = await runAll("ask");
    expect(outbound).toEqual([]);
    expect(Object.values(sent).every((n) => n === 0)).toBe(true);
    expect(db.prepare("SELECT COUNT(*) AS n FROM ai_usage").get()).toEqual({ n: 0 });
    // What stayed as it was: ink unread (not failed), pages unread, notes unsummarised, combined "off".
    const tripwire = "SELECT id FROM users WHERE email LIKE 'tripwire-%'";
    expect(db.prepare(`SELECT DISTINCT ocr_status FROM lecture_annotations WHERE user_id IN (${tripwire}) AND ocr_status != 'failed' AND ocr_status != 'ready'`).all()).toEqual([{ ocr_status: "pending" }]);
    expect(db.prepare(`SELECT COUNT(*) AS n FROM lecture_annotations WHERE user_id IN (${tripwire}) AND ocr_status = 'ready' AND runs != '[]'`).get()).toEqual({ n: 0 });
    expect(db.prepare(`SELECT COUNT(*) AS n FROM sketch_pages p JOIN notes n ON n.id = p.note_id WHERE n.user_id IN (${tripwire}) AND p.auto_read = 1 AND p.document_json IS NOT NULL`).get()).toEqual({ n: 0 });
    expect(db.prepare(`SELECT COUNT(*) AS n FROM notes WHERE user_id IN (${tripwire}) AND ai_summary_md IS NOT NULL`).get()).toEqual({ n: 0 });
    const u = student("ask");
    note(u, { lecture: true, text: "beside" });
    expect(await (await call(u, "GET", "/lectures/ACC1101/1/combined-notes")).json()).toEqual({ status: "off", created: null });
  }, 120_000);

  it("POSITIVE CONTROL: after her yes, every one of those paths really reaches DeepSeek, and only DeepSeek", async () => {
    const sent = await runAll("on");
    for (const c of CASES) {
      if (c.kind === "none") expect(sent[c.name], c.name).toBe(0);
      else expect(sent[c.name], c.name).toBeGreaterThan(0);
    }
    expect(outbound.length).toBeGreaterThan(0);
    for (const o of outbound) expect(o.url.startsWith("https://deepseek.test.invalid/"), o.url).toBe(true);
  }, 120_000);

  it("after she says no, and after a yes to an older notice, nothing leaves again", async () => {
    const before = outbound.length;
    await runAll("off");
    await runAll("old");
    expect(outbound.length).toBe(before);
  }, 240_000);

  it("never sends her imported transcript or a photo's hidden details", () => {
    expect(outbound.length).toBeGreaterThan(0);
    const images: Buffer[] = [];
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) return v.forEach(walk);
      if (!v || typeof v !== "object") return;
      const o = v as Record<string, unknown>;
      const source = o.source as { type?: string; data?: string } | undefined;
      if (o.type === "image" && source?.type === "base64" && source.data) images.push(Buffer.from(source.data, "base64"));
      const url = (o.image_url as { url?: string } | undefined)?.url;
      if (o.type === "image_url" && url?.startsWith("data:")) images.push(Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
      Object.values(o).forEach(walk);
    };
    for (const o of outbound) {
      expect(o.body.includes(PRIVATE_MARKER)).toBe(false);
      walk(JSON.parse(o.body));
    }
    expect(images.length).toBeGreaterThan(3); // photos, a picture document, drawn pages and ink went out
    for (const img of images) {
      expect(img.includes(EXIF_MARKER)).toBe(false);
      expect(img.includes("TermtrailTestCam")).toBe(false);
    }
  });
});

describe("coverage", () => {
  it("every server file that uses the AI gateway is driven by this test (add new AI routes to CASES)", () => {
    const src = new URL("../src/", import.meta.url);
    const users = readdirSync(src).filter((f) => f.endsWith(".ts") && f !== "ai.ts")
      .filter((f) => /from "\.\/ai\.js"|import\("\.\/ai\.js"\)/.test(readFileSync(new URL(f, src), "utf8")))
      .sort();
    expect(users).toEqual([
      "createdLectureNotes.ts", // combined notes: GET, retry, created-notes, summary edits
      "index.ts", // AI_IS_FREE only
      "lawCase.ts", // generate, grade, reveal (no AI)
      "lectureAnnotations.ts", // ink: POST, PUT, GET, retry, read, personal notes
      "materials.ts", // process (picture, scanned PDF), chapters/suggest, parse-exam
      "notes.ts", // summarize, summarize-course, POST /notes
      "pdf.ts", // ocrPage, through materials
      "quiz.ts", // generate, generate-from-material, answer
      "sketchModel.ts", // through sketchRoutes
      "sketchRoutes.ts", // POST page, answers, lecture photos (GET page, personal notes, tray)
    ]);
  });
});
