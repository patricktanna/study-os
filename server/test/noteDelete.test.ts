/**
 * Deleting a note (owner 2026-12-02, decision 4(e); server/src/notes.ts deleteNote): it works
 * even when a quiz was made from it (it used to fail on a foreign key and delete nothing), and
 * takes with it its photos, its drawn-page readings and the quiz questions made from it alone,
 * with her answers, flashcards and their review history. Nothing of another note or another
 * student is touched. A course quiz drawn from several notes belongs to none of them (quiz.ts).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

const uploads = mkdtempSync(join(tmpdir(), "note-delete-"));
process.env.UPLOAD_DIR = uploads;
delete process.env.DEEPSEEK_API_KEY;

const express = (await import("express")).default;
const sharp = (await import("sharp")).default;
const { openDb } = await import("../src/db.js");
const { findOrCreateUser } = await import("../src/auth.js");
const { createNotesRouter } = await import("../src/notes.js");

const db = openDb(":memory:");
let server: Server, base = "", A = "", B = "";
beforeAll(async () => {
  A = findOrCreateUser(db, { email: "a@example.test" });
  B = findOrCreateUser(db, { email: "b@example.test" });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { (req as unknown as { user: { id: string } }).user = { id: req.header("x-user") ?? A }; next(); });
  app.use("/api", createNotesRouter(db));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => { server?.close(); db.close(); rmSync(uploads, { recursive: true, force: true }); });

const jpeg = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#ccc" } }).jpeg().toBuffer();
async function note(user: string, photos = 2) {
  const form = new FormData();
  form.append("raw_text", `note of ${user}`);
  form.append("course_code", "ACC1101");
  for (let i = 0; i < photos; i++) form.append("images", new Blob([new Uint8Array(jpeg)]), `p${i}.jpg`);
  const r = await fetch(`${base}/notes`, { method: "POST", body: form, headers: { "x-user": user } });
  expect(r.status).toBe(201);
  return (await r.json()) as { id: number; image_paths: string[] };
}
/** A quiz made from the note: a question with an answer, a flashcard and its review history. */
function quizFrom(user: string, noteId: number | null) {
  const q = Number(db.prepare("INSERT INTO questions (user_id, note_id, course_code, question) VALUES (?, ?, 'ACC1101', 'q?')").run(user, noteId).lastInsertRowid);
  db.prepare("INSERT INTO attempts (user_id, question_id, created_at) VALUES (?, ?, datetime('now'))").run(user, q);
  const card = Number(db.prepare("INSERT INTO flashcards (user_id, question_id, next_review_date) VALUES (?, ?, '2026-12-01')").run(user, q).lastInsertRowid);
  db.prepare("INSERT INTO review_history (flashcard_id, confidence, old_easiness, new_easiness, old_interval, new_interval, reviewed_at) VALUES (?, 3, 2.5, 2.5, 1, 2, datetime('now'))").run(card);
  return { q, card };
}
const count = (sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { n: number }).n;
const file = (p: string) => join(uploads, basename(p));

describe("deleting a note", () => {
  it("works when a quiz was made from it, and takes the quiz, answers, flashcards, readings and photos with it", async () => {
    const n = await note(A);
    db.prepare("INSERT INTO sketch_pages (note_id, image_index) VALUES (?, 0)").run(n.id);
    const fromIt = quizFrom(A, n.id);
    const other = await note(A, 1);
    const fromOther = quizFrom(A, other.id);
    const courseWide = quizFrom(A, null); // a course quiz from several notes
    const theirs = await note(B, 1);
    const fromTheirs = quizFrom(B, theirs.id);

    const r = await fetch(`${base}/notes/${n.id}`, { method: "DELETE" });
    expect(r.status).toBe(200);
    expect(count("SELECT COUNT(*) n FROM notes WHERE id = ?", n.id)).toBe(0);
    expect(count("SELECT COUNT(*) n FROM sketch_pages WHERE note_id = ?", n.id)).toBe(0);
    expect(count("SELECT COUNT(*) n FROM questions WHERE id = ?", fromIt.q)).toBe(0);
    expect(count("SELECT COUNT(*) n FROM attempts WHERE question_id = ?", fromIt.q)).toBe(0);
    expect(count("SELECT COUNT(*) n FROM flashcards WHERE id = ?", fromIt.card)).toBe(0);
    expect(count("SELECT COUNT(*) n FROM review_history WHERE flashcard_id = ?", fromIt.card)).toBe(0);
    for (const p of n.image_paths) expect(existsSync(file(p))).toBe(false);

    for (const kept of [fromOther, courseWide, fromTheirs]) {
      expect(count("SELECT COUNT(*) n FROM questions WHERE id = ?", kept.q)).toBe(1);
      expect(count("SELECT COUNT(*) n FROM attempts WHERE question_id = ?", kept.q)).toBe(1);
      expect(count("SELECT COUNT(*) n FROM review_history WHERE flashcard_id = ?", kept.card)).toBe(1);
    }
    for (const p of [...other.image_paths, ...theirs.image_paths]) expect(existsSync(file(p))).toBe(true);
  });

  it("another student's delete is 404 and changes nothing", async () => {
    const n = await note(A, 1);
    const fromIt = quizFrom(A, n.id);
    expect((await fetch(`${base}/notes/${n.id}`, { method: "DELETE", headers: { "x-user": B } })).status).toBe(404);
    expect(count("SELECT COUNT(*) n FROM notes WHERE id = ?", n.id)).toBe(1);
    expect(count("SELECT COUNT(*) n FROM questions WHERE id = ?", fromIt.q)).toBe(1);
    expect(existsSync(file(n.image_paths[0]))).toBe(true);
  });

  it("a photo another note still uses stays on disk", async () => {
    const n = await note(A, 1);
    const shared = n.image_paths[0];
    const keeper = Number(db.prepare("INSERT INTO notes (user_id, created_at, image_paths) VALUES (?, datetime('now'), ?)").run(A, JSON.stringify([shared])).lastInsertRowid);
    expect((await fetch(`${base}/notes/${n.id}`, { method: "DELETE" })).status).toBe(200);
    expect(existsSync(file(shared))).toBe(true);
    expect(count("SELECT COUNT(*) n FROM notes WHERE id = ?", keeper)).toBe(1);
  });

  it("a course quiz belongs to its note only when the course has just that one note", () => {
    const quiz = readFileSync(new URL("../src/quiz.ts", import.meta.url), "utf8");
    expect(quiz).toMatch(/noteId: rows\.length === 1 \? rows\[0\]\.id : null/);
  });

  it("a course quiz made BEFORE that change (stored with its first note's id) survives deleting that note (migration 064)", async () => {
    const { deleteNote } = await import("../src/notes.js");
    const d = openDb(":memory:");
    const u = findOrCreateUser(d, { email: "old-quiz@example.test" });
    const addNote = (course: string) => Number(d.prepare("INSERT INTO notes (user_id, course_code, raw_text, created_at) VALUES (?, ?, 'x', datetime('now'))").run(u, course).lastInsertRowid);
    const first = addNote("ACC1101"), second = addNote("ACC1101"), alone = addNote("ACC1102");
    const ask = (note: number, text: string) => Number(d.prepare("INSERT INTO questions (user_id, note_id, course_code, question) VALUES (?, ?, 'ACC1101', ?)").run(u, note, text).lastInsertRowid);
    const courseQuiz = ask(first, "from the whole course"); // the old courseSourceText gave rows[0].id
    const oneNote = ask(alone, "from the only note of its course");
    d.prepare("INSERT INTO attempts (question_id, my_answer, created_at, user_id) VALUES (?, 'mine', datetime('now'), ?)").run(courseQuiz, u);
    // What migration 064 does to rows written before it (it ran on this new database already, with no rows).
    const sql = readFileSync(new URL("../migrations/064_privacy_review.sql", import.meta.url), "utf8");
    d.exec(/UPDATE questions SET note_id = NULL[\s\S]*?\);/.exec(sql)![0]);
    expect(d.prepare("SELECT note_id FROM questions WHERE id = ?").pluck().get(courseQuiz)).toBeNull();
    expect(d.prepare("SELECT note_id FROM questions WHERE id = ?").pluck().get(oneNote)).toBe(alone);
    deleteNote(d, u, first);
    expect(d.prepare("SELECT COUNT(*) FROM questions WHERE id = ?").pluck().get(courseQuiz)).toBe(1);
    expect(d.prepare("SELECT COUNT(*) FROM attempts WHERE question_id = ?").pluck().get(courseQuiz)).toBe(1);
    deleteNote(d, u, alone); // a quiz of one note still goes with it
    expect(d.prepare("SELECT COUNT(*) FROM questions WHERE id = ?").pluck().get(oneNote)).toBe(0);
    void second;
    d.close();
  });
});
