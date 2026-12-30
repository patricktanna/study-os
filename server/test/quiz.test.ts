import { describe, it, expect, beforeEach } from "vitest";
import { openDb, type DB } from "../src/db.js";
import { seedDatabase } from "../src/seed.js";
import {
  parseQuestions,
  parseGrade,
  generateQuestions,
  gradeAnswer,
  parseQuizFormat,
  quizFormatInstruction,
  questionsSchemaForFormat,
  AiError,
  type ModelCall,
} from "../src/ai.js";
import { gradeMcq, addDaysISO, upsertFlashcardToBox1 } from "../src/quiz.js";

const usage = { input_tokens: 5, output_tokens: 5 };
const QUESTIONS_JSON = JSON.stringify({
  questions: [
    { topic: "บทนำ", question: "จิตวิทยาคืออะไร", type: "short", choices: [], model_answer: "การศึกษาพฤติกรรมและจิตใจ" },
    { topic: "บทนำ", question: "ข้อใดถูก", type: "mcq", choices: ["ก", "ข", "ค", "ง"], model_answer: "ก", explanation: "ตัวอย่างเนื้อหากำหนดให้ ก เป็นคำตอบที่ถูกค่ะ" },
  ],
});

describe("Phase 4 — quiz parsing", () => {
  it("parses a questions payload", () => {
    const q = parseQuestions(QUESTIONS_JSON);
    expect(q.questions).toHaveLength(2);
    expect(q.questions[1].type).toBe("mcq");
    expect(q.questions[1].choices).toHaveLength(4);
  });

  it("rejects a question with no model answer", () => {
    const bad = JSON.stringify({ questions: [{ question: "x", type: "short", model_answer: "" }] });
    expect(() => parseQuestions(bad)).toThrow();
  });

  it("parses a grade and rejects an out-of-range score", () => {
    expect(parseGrade(JSON.stringify({ score: 2, feedback: "ดี" })).score).toBe(2);
    expect(() => parseGrade(JSON.stringify({ score: 5, feedback: "" }))).toThrow();
  });
});

describe("Phase 4 — generate/grade retry", () => {
  it("generates questions on first valid response", async () => {
    const call: ModelCall = async () => ({ text: QUESTIONS_JSON, usage });
    const out = await generateQuestions(call);
    expect(out.questions).toHaveLength(2);
  });

  it("enforces requested quiz format (mcq / short) in generateQuestions", async () => {
    const mixedCall: ModelCall = async () => ({ text: QUESTIONS_JSON, usage });
    await expect(generateQuestions(mixedCall, "mcq")).rejects.toBeInstanceOf(AiError);
    await expect(generateQuestions(mixedCall, "short")).rejects.toBeInstanceOf(AiError);

    const mcqOnlyCall: ModelCall = async () => ({
      text: JSON.stringify({ questions: [JSON.parse(QUESTIONS_JSON).questions[1]] }),
      usage,
    });
    const out = await generateQuestions(mcqOnlyCall, "mcq");
    expect(out.questions).toHaveLength(1);
    expect(out.questions[0].type).toBe("mcq");

    expect(parseQuizFormat("mcq")).toBe("mcq");
    expect(parseQuizFormat("short")).toBe("short");
    expect(parseQuizFormat("unknown")).toBe("mixed");
    expect(quizFormatInstruction("mcq")).toContain('type "mcq"');
    expect(() => questionsSchemaForFormat("mcq").parse(JSON.parse(QUESTIONS_JSON))).toThrow();
  });

  it("throws AiError when grading never returns valid JSON", async () => {
    const call: ModelCall = async () => ({ text: "nope", usage });
    await expect(gradeAnswer(call)).rejects.toBeInstanceOf(AiError);
  });

  it("retries when leaked CJK characters appear in Thai quiz output and accepts clean Thai on retry", async () => {
    const dirty = JSON.stringify({
      questions: [
        { topic: "กฎหมาย", question: "ข้อใดถูก", type: "mcq", choices: ["ก", "ข", "ค", "ง"], model_answer: "ก", explanation: "ไม่มีการส่งมอบเป็น步骤แยกต่างหากค่ะ" },
      ],
    });
    const clean = JSON.stringify({
      questions: [
        { topic: "กฎหมาย", question: "ข้อใดถูก", type: "mcq", choices: ["ก", "ข", "ค", "ง"], model_answer: "ก", explanation: "ไม่มีการส่งมอบเป็นขั้นตอนแยกต่างหากค่ะ" },
      ],
    });
    const hints: Array<string | undefined> = [];
    let attempt = 0;
    const call: ModelCall = async (extra) => {
      hints.push(extra);
      return { text: attempt++ === 0 ? dirty : clean, usage };
    };
    const out = await generateQuestions(call, "mcq", true);
    expect(out.questions[0].explanation).toBe("ไม่มีการส่งมอบเป็นขั้นตอนแยกต่างหากค่ะ");
    expect(hints[1]).toContain("ห้ามมีตัวอักษรจีนหรือญี่ปุ่น");

    const alwaysDirty: ModelCall = async () => ({ text: dirty, usage });
    await expect(generateQuestions(alwaysDirty, "mcq", true)).rejects.toBeInstanceOf(AiError);
    await expect(generateQuestions(alwaysDirty, "mcq", false)).resolves.toHaveProperty("questions");
  });

  it("retries when leaked Malay/Indonesian, Vietnamese, Cyrillic, Bengali, or meta-notes appear in Thai quiz output", async () => {
    const clean = JSON.stringify({
      questions: [
        { topic: "กฎหมาย", question: "ข้อใดถูก", type: "mcq", choices: ["ก", "ข", "ค", "ง"], model_answer: "ก", explanation: "ไม่มีการส่งมอบเป็นขั้นตอนแยกต่างหากค่ะ" },
      ],
    });
    for (const leakedSnippet of [
      "เพื่อรักษาประโยชน์ของตน mengenai กองทรัพย์สิน",
      "สัญญา tersebut ตกเป็นโมฆะ",
      "เมื่อขนาดตัวอย่าง lớn (n >= 30)",
      "คำว่า อนุচ্ছেท ในภาษาไทย",
      "นิติกรรมเป็นโมฆะ невозможность ตั้งแต่ต้น",
      "ตรวจทานก่อนแจกนักศึกษาอีกครั้ง",
    ]) {
      const dirty = JSON.stringify({
        questions: [
          { topic: "กฎหมาย", question: leakedSnippet, type: "mcq", choices: ["ก", "ข", "ค", "ง"], model_answer: "ก", explanation: "คำอธิบายค่ะ" },
        ],
      });
      const hints: Array<string | undefined> = [];
      let attempt = 0;
      const call: ModelCall = async (extra) => {
        hints.push(extra);
        return { text: attempt++ === 0 ? dirty : clean, usage };
      };
      const out = await generateQuestions(call, "mcq", true, true);
      expect(out.questions[0].question).toBe("ข้อใดถูก");
      expect(hints[1]).toContain("ภาษาต่างประเทศ");

      const alwaysDirty: ModelCall = async () => ({ text: dirty, usage });
      await expect(generateQuestions(alwaysDirty, "mcq", true, true)).rejects.toBeInstanceOf(AiError);
    }
  });

  it("allows legitimate Western loanwords, Greek math symbols, and foreign-language courses", async () => {
    const { hasLeakedForeignText, isForeignLanguageCourse } = await import("../src/ai.js");
    expect(hasLeakedForeignText("Niccolò Machiavelli และ Léon Duguit ในแนวคิด Coup d'état")).toBe(false);
    expect(hasLeakedForeignText("ค่า t(α/2, df = n−1) และ GDP ของไทย (Yang อยู่ข้างต้น)")).toBe(false);
    expect(hasLeakedForeignText("Signal words: because, therefore, thus")).toBe(false);
    expect(hasLeakedForeignText("เพื่อรักษาประโยชน์ของตน mengenai กองทรัพย์สิน")).toBe(true);
    expect(hasLeakedForeignText("ฝ่ายપassive ในสัญญา")).toBe(true);
    expect(hasLeakedForeignText("เลยThereforeนิติกรรม")).toBe(true);
    expect(isForeignLanguageCourse("RAM1116")).toBe(true);
    expect(isForeignLanguageCourse("KOR1101")).toBe(true);
    expect(isForeignLanguageCourse("LAW2102")).toBe(false);
  });

  it("cleans leaked foreign tokens via migration 142 without breaking JSON fields", async () => {
    const { readFileSync } = await import("node:fs");
    const sql = readFileSync(new URL("../migrations/142_clean_shared_foreign_tokens.sql", import.meta.url), "utf8");
    const mdb = openDb(":memory:");
    try {
      const uid = "u-mig-142";
      mdb.prepare("INSERT INTO users (id, email, created_at) VALUES (?, 'mig142@example.test', datetime('now'))").run(uid);
      mdb.prepare(
        "INSERT INTO questions (user_id, course_code, topic, question, model_answer, type, source, source_ref) VALUES (?, 'LAW2102', 'หนี้', ?, ?, 'short', 'ai_generated', ?)",
      ).run(
        uid,
        "นายสมชายจะใช้มาตรการทางกฎหมายใดเพื่อรักษาประโยชน์ของตน mengenaiกองทรัพย์สินของนายสมศักดิ์",
        "ประพฤติฝ่ายપassive และสัญญาปลดหนี้ occurringภายหลัง\n(หมายเหตุ: ผู้เขียนเฉลยควรตรวจถ้อยคำในช่อง scenario อีกครั้งก่อนแจกนักศึกษา เพื่อให้แน่ใจว่าไม่มีคำว่า mengenai หรือ occurring หลงเหลืออยู่ในข้อความภาษาไทยจริง)",
        JSON.stringify({
          kind: "law_case",
          session_nos: [12],
          issues: ["ประเด็น"],
          legal_principles: "หลัก",
          application: "ประพฤติฝ่ายપassive และสัญญาปลดหนี้ occurringภายหลัง\n(หมายเหตุ: ผู้เขียนเฉลยควรตรวจถ้อยคำในช่อง scenario อีกครั้งก่อนแจกนักศึกษา เพื่อให้แน่ใจว่าไม่มีคำว่า mengenai หรือ occurring หลงเหลืออยู่ในข้อความภาษาไทยจริง)",
          conclusion: "สรุป",
          checklist: ["ครบถ้วน แล้ว therefore ปรับบททีละข้อ"],
        }),
      );
      mdb.exec(sql);
      const row = mdb.prepare("SELECT question, model_answer, source_ref FROM questions WHERE user_id = ?").get(uid) as {
        question: string;
        model_answer: string;
        source_ref: string;
      };
      expect(row.question).toContain("เกี่ยวกับกองทรัพย์สิน");
      expect(row.question).not.toContain("mengenai");
      expect(row.model_answer).not.toContain("પ");
      expect(row.model_answer).not.toContain("occurring");
      expect(row.model_answer).not.toContain("ก่อนแจกนักศึกษา");
      const meta = JSON.parse(row.source_ref) as { application: string; checklist: string[] };
      expect(meta.application).toContain("ฝ่ายนิ่งเฉย (passive)");
      expect(meta.checklist[0]).toContain("แล้วจึงปรับบททีละข้อ");
    } finally {
      mdb.close();
    }
  });
});

describe("Phase 4 — MCQ grading (deterministic)", () => {
  it("gives 2 for an exact match", () => {
    expect(gradeMcq("ก", "ก").score).toBe(2);
  });
  it("gives 0 and reveals the answer for a mismatch", () => {
    const g = gradeMcq("ก", "ข");
    expect(g.score).toBe(0);
    expect(g.feedback).toContain("ก");
  });
});

describe("Phase 4 — date + flashcard helpers", () => {
  it("adds days across month boundaries", () => {
    expect(addDaysISO("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDaysISO("2026-09-28", 1)).toBe("2026-09-29");
  });

  let db: DB;
  beforeEach(() => {
    db = openDb(":memory:");
    seedDatabase(db);
    db.prepare(
      "INSERT INTO questions (id, question, model_answer, type) VALUES (1, 'q', 'a', 'short')",
    ).run();
  });

  it("creates a box-1 flashcard, then resets an existing one", () => {
    upsertFlashcardToBox1(db, 1, "2026-09-28", "legacy-user-0001");
    let cards = db.prepare("SELECT * FROM flashcards WHERE question_id = 1").all() as Array<{
      box: number;
      next_review_date: string;
    }>;
    expect(cards).toHaveLength(1);
    expect(cards[0].box).toBe(1);
    expect(cards[0].next_review_date).toBe("2026-09-29");

    // Move it up, then a wrong answer should reset it to box 1 (no duplicate).
    db.prepare("UPDATE flashcards SET box = 3 WHERE question_id = 1").run();
    upsertFlashcardToBox1(db, 1, "2026-10-01", "legacy-user-0001");
    cards = db.prepare("SELECT * FROM flashcards WHERE question_id = 1").all() as Array<{
      box: number;
      next_review_date: string;
    }>;
    expect(cards).toHaveLength(1);
    expect(cards[0].box).toBe(1);
    expect(cards[0].next_review_date).toBe("2026-10-02");
  });
});
