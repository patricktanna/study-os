import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

const model = vi.hoisted(() => ({ questions: [] as Record<string, unknown>[] }));
vi.mock("node:crypto", async importOriginal => ({ ...await importOriginal<typeof import("node:crypto")>(), randomInt: () => 0 }));
vi.mock("../src/ai.js", async importOriginal => ({
  ...await importOriginal<typeof import("../src/ai.js")>(),
  isAiConfigured: () => true,
  assertAiAllowed: () => {},
  quizModelCall: () => async () => ({ text: JSON.stringify({ questions: model.questions }), usage: { input_tokens: 1, output_tokens: 1 } }),
  aiText: async () => ({ text: JSON.stringify({ questions: model.questions }), usage: { input_tokens: 1, output_tokens: 1 } }),
}));

import { shuffleQuizChoices } from "../src/quizChoices.js";
import { parseQuestions, generateQuestions, AiError } from "../src/ai.js";
import { createQuizRouter, gradeMcq } from "../src/quiz.js";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import { findOrCreateUser } from "../src/auth.js";

const question = { topic: "Capital", question: "What is Thailand’s capital?", type: "mcq" as const,
  choices: ["Bangkok", "Chiang Mai", "Phuket", "Khon Kaen"], model_answer: "Bangkok", explanation: "The supplied note identifies Bangkok as Thailand’s capital." };
const raw = (overrides: Record<string, unknown>) => JSON.stringify({ questions: [{ ...question, ...overrides }] });

describe("note and material MCQ integrity", () => {
  it.each([undefined, "", "   "])("rejects a new MCQ without a model-supplied explanation: %j", explanation => {
    expect(() => parseQuestions(raw({ explanation }))).toThrow(/explanation/);
  });
  it("retries a missing explanation without inventing one or changing short-answer generation", async () => {
    const call = vi.fn().mockResolvedValueOnce({ text: raw({ explanation: undefined }), usage: {} })
      .mockResolvedValueOnce({ text: raw({ explanation: `  ${question.explanation}  ` }), usage: {} });
    expect((await generateQuestions(call)).questions[0].explanation).toBe(question.explanation);
    expect(call).toHaveBeenCalledTimes(2);
    expect(parseQuestions(raw({ type: "short", choices: [], explanation: undefined })).questions[0].explanation).toBeUndefined();
  });
  it("accepts harmless surrounding whitespace and preserves an exact answer after trimming", () => {
    const parsed = parseQuestions(raw({ choices: [" Bangkok ", "Chiang Mai", "Phuket", "Khon Kaen"], model_answer: "\nBangkok\t" })).questions[0];
    expect(parsed.model_answer).toBe("Bangkok");
    expect(parsed.choices[0]).toBe(parsed.model_answer);
  });
  it.each([
    { choices: ["Bangkok", "Phuket", "Khon Kaen"] },
    { choices: ["Bangkok", " Bangkok ", "Phuket", "Khon Kaen"] },
    { choices: ["Bangkok", " ", "Phuket", "Khon Kaen"] },
    { model_answer: "option A" },
  ])("rejects ambiguous or ungradeable MCQs: %j", invalid => {
    expect(() => parseQuestions(raw(invalid))).toThrow();
  });
  it.each([
    ["All of the above", "One", "Two", "Three"],
    ["One", "None of the above", "Two", "Three"],
    ["One", "Two", "Both of the below", "Three"],
    ["ถูกทุกข้อ", "หนึ่ง", "สอง", "สาม"],
    ["ถูกทุกข้อข้างต้น", "หนึ่ง", "สอง", "สาม"],
    ["ทุกข้อที่กล่าวมาข้างต้น", "หนึ่ง", "สอง", "สาม"],
    ["ถูกทุกข้อที่กล่าวมา", "หนึ่ง", "สอง", "สาม"],
    ["ถูกทุกข้อที่กล่าวมาข้างต้น", "หนึ่ง", "สอง", "สาม"],
    ["ทั้งหมดที่กล่าวมาข้างต้น", "หนึ่ง", "สอง", "สาม"],
    ["ไม่มีข้อใดถูกต้อง", "หนึ่ง", "สอง", "สาม"],
    ["Options A+B", "One", "Two", "Three"],
    ["Choice A and choice B only", "One", "Two", "Three"],
    ["ข้อ ก และ ข", "หนึ่ง", "สอง", "สาม"],
    ["ถูกทั้งข้อ ก และข้อ ข", "หนึ่ง", "สอง", "สาม"],
    ["A) Bangkok", "Chiang Mai", "Phuket", "Khon Kaen"],
    ["(1) Bangkok", "Chiang Mai", "Phuket", "Khon Kaen"],
    ["A. Bangkok", "B. Chiang Mai", "C. Phuket", "D. Khon Kaen"],
    ["ก. กรุงเทพฯ", "ข. เชียงใหม่", "ค. ภูเก็ต", "ง. ขอนแก่น"],
    ["1. Bangkok", "2. Chiang Mai", "3. Phuket", "4. Khon Kaen"],
  ])("rejects clear positional/meta options: %j", (...choices) => {
    expect(() => parseQuestions(raw({ choices, model_answer: choices[0] }))).toThrow();
  });
  it.each([
    ["1.5", "2.5", "3.5", "4.5"],
    ["A + B", "A - B", "A × B", "A / B"],
    ["A and B", "A and O", "B and O", "AB and O"],
    ["Vitamin A", "Vitamin B", "Vitamin C", "Vitamin D"],
    ["A. Smith", "Alan Turing", "Marie Curie", "Ada Lovelace"],
    ["ก.ล.ต.", "ธนาคารแห่งประเทศไทย", "กระทรวงการคลัง", "กรมสรรพากร"],
    ["ข้อ 1 ของระเบียบ", "ข้อ 2 ของระเบียบ", "ข้อ 3 ของระเบียบ", "ข้อ 4 ของระเบียบ"],
    ["All of the above-average students", "Some students", "Most students", "One student"],
  ])("keeps ordinary numbers, names, variables and Thai content: %j", (...choices) => {
    expect(parseQuestions(raw({ choices, model_answer: choices[0] })).questions[0].choices).toEqual(choices);
  });
  it("retries a prohibited positional answer into independent options", async () => {
    const choices = ["One", "Two", "Three", "All of the above"];
    const call = vi.fn().mockResolvedValueOnce({ text: raw({ choices, model_answer: choices[3] }), usage: {} })
      .mockResolvedValueOnce({ text: raw({}), usage: {} });
    expect((await generateQuestions(call)).questions[0].choices).toEqual(question.choices);
    expect(call).toHaveBeenCalledTimes(2);
  });
  it("retries an invalid MCQ before any question is stored", async () => {
    const call = vi.fn().mockResolvedValueOnce({ text: raw({ model_answer: "A" }), usage: {} })
      .mockResolvedValueOnce({ text: raw({}), usage: {} });
    expect((await generateQuestions(call)).questions[0].model_answer).toBe("Bangkok");
    expect(call).toHaveBeenCalledTimes(2);
    await expect(generateQuestions(async () => ({ text: raw({ choices: [] }), usage: { input_tokens: 0, output_tokens: 0 } }))).rejects.toBeInstanceOf(AiError);
  });
  it("can place the correct answer in every position without changing answer text or the input", () => {
    const positions = new Set<number>(), permutations = new Set<string>();
    for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 2; c++) {
      const draws = [a, b, c];
      const shuffled = shuffleQuizChoices(question, max => {
        const value = draws.shift()!; expect(value).toBeLessThan(max); return value;
      });
      positions.add(shuffled.choices.indexOf(shuffled.model_answer)); permutations.add(shuffled.choices.join("|"));
      expect(shuffled.model_answer).toBe(question.model_answer);
      for (const choice of shuffled.choices) expect(gradeMcq(shuffled.model_answer, choice).score).toBe(choice === "Bangkok" ? 2 : 0);
    }
    expect([...positions].sort()).toEqual([0, 1, 2, 3]);
    expect(permutations.size).toBe(24);
    expect(question.choices).toEqual(["Bangkok", "Chiang Mai", "Phuket", "Khon Kaen"]);
    const short = { ...question, type: "short" as const, choices: [] };
    expect(shuffleQuizChoices(short, () => { throw new Error("short answers must not shuffle"); })).toEqual(short);
  });
});

describe("generated quiz routes keep the answer on the server until submission", () => {
  let db: DB, server: Server, base: string, user: string, noteId: number;
  beforeAll(async () => {
    db = openDb(":memory:"); seedDatabase(db, { reset: false });
    user = findOrCreateUser(db, { email: "quiz-shuffle@example.test" });
    noteId = Number(db.prepare("INSERT INTO notes(user_id,course_code,title,raw_text,created_at) VALUES (?,'ACC1101','Synthetic note','Bangkok is the capital of Thailand.',datetime('now'))").run(user).lastInsertRowid);
    const material = Number(db.prepare("INSERT INTO materials(user_id,course_code,filename,file_type,file_path,upload_status,created_at) VALUES (?,'ACC1101','synthetic.txt','text','/synthetic-no-file','done',datetime('now'))").run(user).lastInsertRowid);
    db.prepare("INSERT INTO material_pages(material_id,page_num,extracted_text,extraction_method,created_at) VALUES (?,1,'Bangkok is the capital of Thailand.','manual',datetime('now'))").run(material);
    const app = express(); app.use(express.json());
    app.use((req, _res, next) => { req.user = { id: user } as Express.User; next(); });
    app.use("/api", createQuizRouter(db));
    server = app.listen(0, "127.0.0.1"); await new Promise(resolve => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  });
  afterAll(() => { server?.close(); db?.close(); });
  const post = async (path: string, body: unknown) => {
    const response = await fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() as any };
  };
  it.each(["note", "course", "material"].flatMap(source => [undefined, "", "   "].map(explanation => ({ source, explanation }))))(
    "does not save any $source MCQs when an explanation remains missing: $explanation", async ({ source, explanation }) => {
      model.questions = [{ ...question }, { ...question, question: "Another synthetic question?", explanation }];
      const before = db.prepare("SELECT count(*) AS n FROM questions").get();
      const response = source === "material"
        ? await post("/quiz/generate-from-material", { course_code: "ACC1101", type: "mcq" })
        : await post("/quiz/generate", source === "note" ? { source, note_id: noteId } : { source, course_code: "ACC1101" });
      expect(response.status).toBe(502);
      expect(db.prepare("SELECT count(*) AS n FROM questions").get()).toEqual(before);
      expect(response.body).not.toHaveProperty("questions");
    },
  );
  it("keeps historical MCQs usable without manufacturing missing explanations", async () => {
    const id = Number(db.prepare("INSERT INTO questions(user_id,note_id,course_code,question,model_answer,type,choices_json,explanation_th) VALUES (?,?,'ACC1101',?,?, 'mcq',?,NULL)")
      .run(user, noteId, question.question, question.model_answer, JSON.stringify(question.choices)).lastInsertRowid);
    const response = await post("/quiz/answer", { question_id: id, my_answer: "Phuket" });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ score: 0, modelAnswer: "Bangkok", explanation: null });
    expect(db.prepare("SELECT explanation_th FROM questions WHERE id=?").get(id)).toEqual({ explanation_th: null });
  });
  it.each(["note", "course", "material"])("shuffles and persists %s questions with correct hidden grading", async source => {
    model.questions = [{ ...question, choices: [" Bangkok ", ...question.choices.slice(1)], model_answer: " Bangkok ", explanation: "Explanation revealed after submission.", source_page: 1 }];
    const generated = source === "material"
      ? await post("/quiz/generate-from-material", { course_code: "ACC1101", type: "mcq" })
      : await post("/quiz/generate", source === "note" ? { source, note_id: noteId } : { source, course_code: "ACC1101" });
    expect(generated.status).toBe(201);
    const shown = generated.body.questions[0];
    // A fixed test random source moves the model’s first answer to fourth position.
    expect(shown.choices).toEqual(["Chiang Mai", "Phuket", "Khon Kaen", "Bangkok"]);
    for (const key of ["model_answer", "modelAnswer", "correct_index", "correctIndex", "explanation", "explanation_th"]) expect(shown).not.toHaveProperty(key);
    const stored = db.prepare("SELECT model_answer,choices_json FROM questions WHERE id=?").get(shown.id) as { model_answer: string; choices_json: string };
    expect(JSON.parse(stored.choices_json)).toEqual(shown.choices); expect(stored.model_answer).toBe("Bangkok");
    const correct = await post("/quiz/answer", { question_id: shown.id, my_answer: shown.choices[3] });
    expect(correct.body).toMatchObject({ score: 2, modelAnswer: "Bangkok", flashcardCreated: false });
    expect(correct.body.explanation).toBe("Explanation revealed after submission.");
    expect(correct.body.feedback).toContain("ค่ะ");
    const wrong = await post("/quiz/answer", { question_id: shown.id, my_answer: shown.choices[0] });
    expect(wrong.body).toMatchObject({ score: 0, modelAnswer: "Bangkok", flashcardCreated: true });
    expect(wrong.body.explanation).toBe("Explanation revealed after submission.");
    expect(wrong.body.feedback).toContain("ค่ะ");
  });
  it.each(["/quiz/generate", "/quiz/generate-from-material"])("does not persist positional MCQs from %s after retries", async path => {
    model.questions = [{ ...question, choices: ["One", "Two", "Three", "All of the above"], model_answer: "All of the above" }];
    const before = db.prepare("SELECT count(*) AS n FROM questions").get();
    const response = await post(path, { source: "note", note_id: noteId, course_code: "ACC1101" });
    expect(response.status).toBe(502);
    expect(db.prepare("SELECT count(*) AS n FROM questions").get()).toEqual(before);
  });
  it.each(["/quiz/generate", "/quiz/generate-from-material"])("does not save malformed MCQs from %s", async path => {
    model.questions = [{ ...question, choices: ["Bangkok", "Bangkok", "Phuket", "Khon Kaen"] }];
    const before = db.prepare("SELECT count(*) AS n FROM questions").get();
    const response = await post(path, { source: "note", note_id: noteId, course_code: "ACC1101" });
    expect(response.status).toBe(502);
    expect(db.prepare("SELECT count(*) AS n FROM questions").get()).toEqual(before);
    expect(response.body).not.toHaveProperty("questions");
  });
  it.each([
    { path: "/quiz/generate", body: () => ({ source: "note", note_id: noteId, type: "mcq" }) },
    { path: "/quiz/generate", body: () => ({ source: "course", course_code: "ACC1101", type: "mcq" }) },
    { path: "/quiz/generate-from-material", body: () => ({ course_code: "ACC1101", type: "mcq" }) },
  ])("enforces mcq-only format on $path", async ({ path, body }) => {
    model.questions = [{ topic: "Geo", question: "What is the capital?", type: "short", choices: [], model_answer: "Bangkok", source_page: 1 }];
    const rejected = await post(path, body());
    expect(rejected.status).toBe(502);

    model.questions = [{ ...question, explanation: "Because Bangkok is the capital.", source_page: 1 }];
    const accepted = await post(path, body());
    expect(accepted.status).toBe(201);
    expect(accepted.body.questions).toHaveLength(1);
    expect(accepted.body.questions[0].type).toBe("mcq");
  });
});
