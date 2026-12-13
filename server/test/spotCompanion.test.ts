import { describe, expect, it } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import { openDb } from "../src/db.js";
import { findOrCreateUser } from "../src/auth.js";
import { createSpotCompanionRouter, getSpotState } from "../src/spotCompanion.js";

async function withServer(db: ReturnType<typeof openDb>, userId: string, email = "spot-student@example.com") {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    (req as { user?: { id: string; email: string } }).user = { id: userId, email };
    next();
  });
  app.use("/api", createSpotCompanionRouter(db));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, close: () => server.close() };
}

describe("Spot (Robodog) companion economy & API", () => {
  it("awards starter boosts, steady annotation drip, mock exam bonus, and early-bird 2-week bonus", async () => {
    const db = openDb(":memory:");
    const userId = findOrCreateUser(db, { email: "spot-student@example.com" });

    // Seed courses + study plan + exam 20 days out + passed quiz!
    db.prepare("INSERT OR IGNORE INTO plan_terms (term_id, ord, max_credits) VALUES ('2/69', 1, 22)").run();
    db.prepare("INSERT OR IGNORE INTO courses (code, name_th, name_en, credits, category) VALUES ('ACC1101', 'การบัญชี', 'Accounting', 3, 'CORE')").run();
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'ACC1101')").run(userId);
    db.prepare("INSERT INTO study_plans (user_id, generated_at, settings_json) VALUES (?, datetime('now'), '{}')").run(userId);
    const futureDate = new Date(Date.now() + 21 * 86400_000).toISOString().slice(0, 10);
    db.prepare("DELETE FROM exams WHERE course_code = 'ACC1101'").run();
    db.prepare("INSERT INTO exams (course_code, term_id, datetime_start, datetime_end, slot) VALUES ('ACC1101', '2/69', ?, ?, 'A')")
      .run(`${futureDate}T09:30:00+07:00`, `${futureDate}T12:00:00+07:00`);

    // Seed passed lecture quiz (>= 70%)
    const txId = Number(
      db.prepare("INSERT INTO lecture_transcripts (user_id, course_code, session_no, source, cues, cue_count, duration_ms) VALUES (?, 'ACC1101', 1, 'ru-vod-subtitle', '[]', 0, 1000)")
        .run(userId).lastInsertRowid,
    );
    const bankId = Number(
      db.prepare("INSERT INTO lecture_quiz_banks (private_transcript_id, source_hash, generator_model, prompt_version) VALUES (?, 'h1', 'deepseek-v4-pro', 'v2')")
        .run(txId).lastInsertRowid,
    );
    const qId = Number(
      db.prepare("INSERT INTO lecture_quiz_questions (bank_id, slot, stem, options, correct_index, explanation, evidence_ms, evidence_quote, concept) VALUES (?, 1, 'q', '[\"a\",\"b\",\"c\",\"d\"]', 0, 'e', 0, 'q', 'c')")
        .run(bankId).lastInsertRowid,
    );
    const attId = Number(
      db.prepare("INSERT INTO lecture_quiz_attempts (user_id, course_code, session_no, slot, initial, score, submitted_at) VALUES (?, 'ACC1101', 1, 1, 1, 1, datetime('now'))")
        .run(userId).lastInsertRowid,
    );
    db.prepare("INSERT INTO lecture_quiz_items (attempt_id, question_id, position, option_order) VALUES (?, ?, 1, '[0,1,2,3]')")
      .run(attId, qId);

    const state = getSpotState(db, userId);
    // Expected: starter_courses(40) + starter_study_plan(100) + starter_quiz(60) + quiz_pass(35) + early_bird_2w(300) + early_bird_1w(150) = 685
    expect(state.points).toBe(685);
    expect(state.earlyBird.claimedTwoWeeks).toBe(true);
    expect(state.earlyBird.claimedOneWeek).toBe(true);
    expect(state.pouch.mango_sticky_byte).toBe(1);
    expect(state.pouch.chayen_cell).toBe(1);
    expect(state.weeklyBall.courseCode).toBe("ACC1101");
    expect(state.weeklyBall.found).toBe(false);

    // Calling again is completely idempotent (no duplicate point awards!)
    expect(getSpotState(db, userId).points).toBe(685);
    db.close();
  });

  it("enforces screen-specific eating (Quizzes) & napping (Study Plan), coat transformations, weekly Holo-Ball catch, and mess recycling", async () => {
    const db = openDb(":memory:");
    const userId = findOrCreateUser(db, { email: "spot-flow@example.com" });
    db.prepare("INSERT OR IGNORE INTO plan_terms (term_id, ord, max_credits) VALUES ('2/69', 1, 22)").run();
    db.prepare("INSERT OR IGNORE INTO courses (code, name_th, name_en, credits, category) VALUES ('ACC1101', 'การบัญชี', 'Accounting', 3, 'CORE')").run();
    db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'ACC1101')").run(userId);
    db.prepare("INSERT INTO study_plans (user_id, generated_at, settings_json) VALUES (?, datetime('now'), '{}')").run(userId);
    db.prepare("UPDATE spot_companion_state SET points = 400 WHERE user_id = ?").run(userId);

    const { base, close } = await withServer(db, userId);
    try {
      // Seed state & boost points
      await fetch(`${base}/api/spot/state`);
      db.prepare("UPDATE spot_companion_state SET points = 500 WHERE user_id = ?").run(userId);

      // 1. Feeding on Today is rejected playfully with WRONG_SCREEN_FOR_FEED
      const wrongFeed = await fetch(`${base}/api/spot/feed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ treatId: "mango_sticky_byte", screen: "today", buyIfNeeded: true }),
      });
      expect(wrongFeed.status).toBe(409);
      const wrongFeedBody = (await wrongFeed.json()) as { code: string };
      expect(wrongFeedBody.code).toBe("WRONG_SCREEN_FOR_FEED");

      // 2. Feeding Mango Sticky-Byte on Quizzes succeeds and turns Spot GOLD for 30 min!
      const okFeed = await fetch(`${base}/api/spot/feed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ treatId: "mango_sticky_byte", screen: "quiz", buyIfNeeded: true }),
      });
      expect(okFeed.status).toBe(200);
      const feedBody = (await okFeed.json()) as { reaction: string; state: { activeCoat: string; points: number } };
      expect(feedBody.reaction).toBe("gold");
      expect(feedBody.state.activeCoat).toBe("gold");
      expect(feedBody.state.points).toBe(300);

      // 3. Napping on Today fails; napping on Study Plan succeeds
      const wrongNap = await fetch(`${base}/api/spot/nap`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ screen: "today" }),
      });
      expect(wrongNap.status).toBe(409);
      const okNap = await fetch(`${base}/api/spot/nap`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ screen: "studyplan" }),
      });
      expect(okNap.status).toBe(200);

      // 4. Weekly Holo-Ball catch awards +25 pts once
      const catchRes = await fetch(`${base}/api/spot/catch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseCode: "ACC1101" }),
      });
      expect(catchRes.status).toBe(200);
      const catchBody = (await catchRes.json()) as { awarded: number; state: { weeklyBall: { found: boolean } } };
      expect(catchBody.awarded).toBe(25);
      expect(catchBody.state.weeklyBall.found).toBe(true);

      // 5. Recycling a dropped nut/bolt awards +5 pts
      db.prepare("UPDATE spot_companion_state SET mess_json = ? WHERE user_id = ?").run(
        JSON.stringify([{ id: "m-test-1", kind: "nut_bolt", xPct: 45, createdAt: new Date().toISOString() }]),
        userId,
      );
      const cleanRes = await fetch(`${base}/api/spot/clean`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messId: "m-test-1" }),
      });
      expect(cleanRes.status).toBe(200);
      const cleanBody = (await cleanRes.json()) as { awarded: number; state: { messes: unknown[] } };
      expect(cleanBody.awarded).toBe(5);
      expect(cleanBody.state.messes).toHaveLength(0);

      // 6. Toggle Settings off & back on
      const offRes = await fetch(`${base}/api/spot/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: false }),
      });
      expect(((await offRes.json()) as { enabled: boolean }).enabled).toBe(false);
    } finally {
      close();
      db.close();
    }
  });

  it("restricts Spot companion strictly to SPOT_COMPANION_EMAILS when configured", async () => {
    const prev = process.env.SPOT_COMPANION_EMAILS;
    process.env.SPOT_COMPANION_EMAILS = "amsima809@gmail.com";
    const db = openDb(":memory:");
    const otherId = findOrCreateUser(db, { email: "other-student@example.com" });
    const allowedId = findOrCreateUser(db, { email: "amsima809@gmail.com" });
    const otherSrv = await withServer(db, otherId, "other-student@example.com");
    const allowedSrv = await withServer(db, allowedId, "amsima809@gmail.com");
    try {
      const blockedStateRes = await fetch(`${otherSrv.base}/api/spot/state`);
      expect(blockedStateRes.status).toBe(200);
      const blockedState = (await blockedStateRes.json()) as { available: boolean; enabled: boolean };
      expect(blockedState.available).toBe(false);
      expect(blockedState.enabled).toBe(false);

      const buyRes = await fetch(`${otherSrv.base}/api/spot/buy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ treatId: "bolt_kibble" }),
      });
      expect(buyRes.status).toBe(403);

      const okStateRes = await fetch(`${allowedSrv.base}/api/spot/state`);
      expect(okStateRes.status).toBe(200);
      const okState = (await okStateRes.json()) as { available: boolean; enabled: boolean };
      expect(okState.available).toBe(true);
      expect(okState.enabled).toBe(true);
    } finally {
      if (prev === undefined) delete process.env.SPOT_COMPANION_EMAILS;
      else process.env.SPOT_COMPANION_EMAILS = prev;
      otherSrv.close();
      allowedSrv.close();
      db.close();
    }
  });

  it("allows friendly custom pet names, blocks profane/political/religious/too-long names with a frank reason, and unlocks the name sweater", async () => {
    const db = openDb(":memory:");
    const userId = findOrCreateUser(db, { email: "namer@example.com" });
    const { base, close } = await withServer(db, userId, "namer@example.com");
    try {
      // Seed enough points to buy the 150-pt sweater
      await fetch(`${base}/api/spot/state`);
      db.prepare("UPDATE spot_companion_state SET points = 250 WHERE user_id = ?").run(userId);

      // 1. Friendly English & Thai names succeed
      const okEn = await fetch(`${base}/api/spot/name`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Mochi" }),
      });
      expect(okEn.status).toBe(200);
      expect(((await okEn.json()) as { petName: string }).petName).toBe("Mochi");

      const okTh = await fetch(`${base}/api/spot/name`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "น้องถั่ว" }),
      });
      expect(okTh.status).toBe(200);
      expect(((await okTh.json()) as { petName: string }).petName).toBe("น้องถั่ว");

      // 2. Over 12 visible chars rejected with INVALID_NAME
      const tooLong = await fetch(`${base}/api/spot/name`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "SuperLongPuppyName" }),
      });
      expect(tooLong.status).toBe(400);
      expect(((await tooLong.json()) as { code: string }).code).toBe("INVALID_NAME");

      // 3. Profane, political, religious, and l33tspeak names rejected with frank PR explanation
      for (const bad of ["F*ck", "Sh1tDog", "Trump", "ประยุทธ์", "Buddha", "Allah", "เหี้ยมาก", "ม.112"]) {
        const res = await fetch(`${base}/api/spot/name`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: bad }),
        });
        expect(res.status, `expected ${bad} to be rejected`).toBe(400);
        const body = (await res.json()) as { code: string; errorEn: string; errorTh: string };
        expect(body.code).toBe("DISALLOWED_NAME");
        expect(body.errorEn).toContain("bad PR");
        expect(body.errorTh).toContain("ภาพลักษณ์");
      }

      // 4. Buy & toggle Cozy Name Sweater (150 pts)
      const buySw = await fetch(`${base}/api/spot/sweater`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "buy" }),
      });
      expect(buySw.status).toBe(200);
      const swState = ((await buySw.json()) as { state: { points: number; sweaterOwned: boolean; sweaterOn: boolean } }).state;
      expect(swState.points).toBe(100);
      expect(swState.sweaterOwned).toBe(true);
      expect(swState.sweaterOn).toBe(true);

      const offSw = await fetch(`${base}/api/spot/sweater`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle", wear: false }),
      });
      expect(offSw.status).toBe(200);
      expect(((await offSw.json()) as { state: { sweaterOn: boolean } }).state.sweaterOn).toBe(false);

      // 5. Base coat color selector persists via PATCH /api/spot/settings and drives activeCoat
      const colorRes = await fetch(`${base}/api/spot/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseCoat: "peach" }),
      });
      expect(colorRes.status).toBe(200);
      const colorState = (await colorRes.json()) as { baseCoat: string; activeCoat: string };
      expect(colorState.baseCoat).toBe("peach");
      expect(colorState.activeCoat).toBe("peach");
    } finally {
      close();
      db.close();
    }
  });
});
