import { describe, it, expect, afterEach } from "vitest";
import { openDb, type DB } from "../src/db.js";
import { buildCoursePrepMap } from "../src/coursePrep.js";

function seedSharedSummary(db: DB, code: string, sessionNo: number, source: string, today: string) {
  const url = `https://ru.ac.th/${code}/${source}/${sessionNo}`;
  const clInfo = db
    .prepare(`INSERT INTO course_lectures (course_code, session_no, url, source) VALUES (?, ?, ?, ?)`)
    .run(code, sessionNo, url, source);
  const id = Number(clInfo.lastInsertRowid);
  db.prepare(
    `INSERT INTO shared_lecture_transcripts (id, course_code, session_no, source_url, cues, cue_count, duration_ms, collected_at)
     VALUES (?, ?, ?, ?, '[]', 0, 3600000, ?)`,
  ).run(id, code, sessionNo, url, today);
  db.prepare(
    `INSERT INTO shared_lecture_summaries (transcript_id, summary_md, model, prompt_version, created_at)
     VALUES (?, '# Summary', 'test', 'v1', ?)`,
  ).run(id, today);
  db.prepare(`UPDATE course_lectures SET shared_transcript_id = ? WHERE id = ?`).run(id, id);
}

describe("buildCoursePrepMap", () => {
  const prevShared = process.env.SHARED_LECTURE_USERS;
  afterEach(() => {
    if (prevShared === undefined) delete process.env.SHARED_LECTURE_USERS;
    else process.env.SHARED_LECTURE_USERS = prevShared;
  });

  it("reports per-course summaries, notes, quiz readiness, due flashcards, exams, and today's tasks", () => {
    const db = openDb(":memory:");
    process.env.SHARED_LECTURE_USERS = "*";
    const today = "2026-12-08";

    db.prepare(`INSERT INTO users (id, email, created_at) VALUES ('u-prep', 'prep@test.local', ?)`).run(today);
    db.prepare(`INSERT OR REPLACE INTO user_profiles (user_id, university_id, faculty_id, program_id, entry_year, onboarded) VALUES ('u-prep', 'ru', 'fac-law', 'law', '69', 1)`).run();
    db.prepare(`INSERT OR IGNORE INTO plan_terms (term_id, ord, max_credits) VALUES ('2/69', 0, 21)`).run();
    db.prepare(`INSERT OR IGNORE INTO courses (code, name_th, name_en, credits, category) VALUES ('LAW2003', 'กฎหมายอาญา 1', 'Criminal Law I', 3, 'MAJOR_REQ')`).run();
    db.prepare(`INSERT OR IGNORE INTO courses (code, name_th, name_en, credits, category) VALUES ('ECO1101', 'หลักเศรษฐศาสตร์จุลภาค', 'Microeconomics', 3, 'GE')`).run();
    db.prepare(`INSERT OR IGNORE INTO plan_items (user_id, term_id, course_code) VALUES ('u-prep', '2/69', 'LAW2003'), ('u-prep', '2/69', 'ECO1101')`).run();

    // Seed 1 shared lecture summary for LAW2003 (central) and a regional one that central must NOT see.
    seedSharedSummary(db, "LAW2003", 1, "ru-vod-subtitle", today);
    seedSharedSummary(db, "LAW2003", 9, "ru-ondemand-regional", today);

    // Seed 2 notes for LAW2003 and 1 due flashcard for LAW2003.
    const noteInfo = db.prepare(`INSERT INTO notes (user_id, course_code, created_at, title, raw_text) VALUES ('u-prep', 'LAW2003', ?, 'Note 1', 'body')`).run(today);
    db.prepare(`INSERT INTO notes (user_id, course_code, created_at, title, raw_text) VALUES ('u-prep', 'LAW2003', ?, 'Note 2', 'body')`).run(today);
    const qInfo = db.prepare(`INSERT INTO questions (user_id, note_id, course_code, question, model_answer, type) VALUES ('u-prep', ?, 'LAW2003', 'Q?', 'A', 'short')`).run(Number(noteInfo.lastInsertRowid));
    db.prepare(`INSERT INTO flashcards (user_id, question_id, box, next_review_date) VALUES ('u-prep', ?, 1, ?)`).run(Number(qInfo.lastInsertRowid), today);

    const todayTasks = [
      { id: 10, course_code: "LAW2003", name_th: "กฎหมายอาญา 1", name_en: "Criminal Law I", task_type: "read", description: "Read ch 1", minutes: 30, done: 0 },
    ];

    const prep = buildCoursePrepMap(db, "u-prep", "2/69", today, ["LAW2003", "ECO1101"], todayTasks);

    expect(prep.LAW2003).toBeDefined();
    expect(prep.LAW2003.summaries).toBe(1);
    expect(prep.LAW2003.recordings).toBe(1); // regional row excluded for central student
    expect(prep.LAW2003.notes).toBe(2);
    expect(prep.LAW2003.quizReady).toBe(true);
    expect(prep.LAW2003.dueCards).toBe(1);
    expect(prep.LAW2003.todayTasks).toHaveLength(1);

    expect(prep.ECO1101).toBeDefined();
    expect(prep.ECO1101.summaries).toBe(0);
    expect(prep.ECO1101.notes).toBe(0);
    expect(prep.ECO1101.quizReady).toBe(false);
    expect(prep.ECO1101.dueCards).toBe(0);
    expect(prep.ECO1101.todayTasks).toHaveLength(0);
  });

  it("hides shared summaries when SHARED_LECTURE_USERS excludes the user", () => {
    const db = openDb(":memory:");
    process.env.SHARED_LECTURE_USERS = "someone-else";
    const today = "2026-12-08";

    db.prepare(`INSERT INTO users (id, email, created_at) VALUES ('u-other', 'other@test.local', ?)`).run(today);
    db.prepare(`INSERT OR REPLACE INTO user_profiles (user_id, university_id, faculty_id, program_id, entry_year, onboarded) VALUES ('u-other', 'ru', 'fac-law', 'law', '69', 1)`).run();
    db.prepare(`INSERT OR IGNORE INTO courses (code, name_th, credits, category) VALUES ('LAW2003', 'กฎหมายอาญา 1', 3, 'MAJOR_REQ')`).run();

    seedSharedSummary(db, "LAW2003", 1, "ru-vod-subtitle", today);

    const prep = buildCoursePrepMap(db, "u-other", "2/69", today, ["LAW2003"], []);
    expect(prep.LAW2003.summaries).toBe(0);
  });
});
