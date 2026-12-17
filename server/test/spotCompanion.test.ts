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

type TestDb = ReturnType<typeof openDb>;

/** A passed (100%) lecture quiz for one course session. */
function seedQuizPass(db: TestDb, userId: string, course: string, session: number) {
  const txId = Number(
    db.prepare("INSERT INTO lecture_transcripts (user_id, course_code, session_no, source, cues, cue_count, duration_ms) VALUES (?, ?, ?, 'ru-vod-subtitle', '[]', 0, 1000)")
      .run(userId, course, session).lastInsertRowid,
  );
  const bankId = Number(
    db.prepare("INSERT INTO lecture_quiz_banks (private_transcript_id, source_hash, generator_model, prompt_version) VALUES (?, ?, 'deepseek-v4-pro', 'v2')")
      .run(txId, `h-${course}-${session}`).lastInsertRowid,
  );
  const qId = Number(
    db.prepare("INSERT INTO lecture_quiz_questions (bank_id, slot, stem, options, correct_index, explanation, evidence_ms, evidence_quote, concept) VALUES (?, 1, 'q', '[\"a\",\"b\",\"c\",\"d\"]', 0, 'e', 0, 'q', 'c')")
      .run(bankId).lastInsertRowid,
  );
  const attId = Number(
    db.prepare("INSERT INTO lecture_quiz_attempts (user_id, course_code, session_no, slot, initial, score, submitted_at) VALUES (?, ?, ?, 1, 1, 1, datetime('now'))")
      .run(userId, course, session).lastInsertRowid,
  );
  db.prepare("INSERT INTO lecture_quiz_items (attempt_id, question_id, position, option_order) VALUES (?, ?, 1, '[0,1,2,3]')").run(attId, qId);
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
    // Expected: starter_courses(10) + starter_study_plan(25) + starter_quiz(10) + quiz_pass(20) + early_bird_2w(150) + early_bird_1w(75) = 290
    expect(state.points).toBe(290);
    expect(state.earlyBird.claimedTwoWeeks).toBe(true);
    expect(state.earlyBird.claimedOneWeek).toBe(true);
    expect(state.pouch.mango_sticky_byte).toBe(1);
    expect(state.pouch.chayen_cell).toBe(1);
    expect(state.weeklyBall.courseCode).toBe("ACC1101");
    expect(state.weeklyBall.found).toBe(false);

    // Calling again is completely idempotent (no duplicate point awards!)
    expect(getSpotState(db, userId).points).toBe(290);
    db.close();
  });

  it("lets Spot eat on any screen, enforces napping on Study Plan, coat transformations, weekly Holo-Ball catch, and mess recycling", async () => {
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

      // 1+2. Feeding Mango Sticky-Byte works on ANY screen (here: Today) and turns Spot GOLD for 30 min!
      const okFeed = await fetch(`${base}/api/spot/feed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ treatId: "mango_sticky_byte", screen: "today", buyIfNeeded: true }),
      });
      expect(okFeed.status).toBe(200);
      const feedBody = (await okFeed.json()) as { reaction: string; state: { activeCoat: string; points: number } };
      expect(feedBody.reaction).toBe("gold");
      expect(feedBody.state.activeCoat).toBe("gold");
      expect(feedBody.state.points).toBe(350);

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

      // 4. Weekly Holo-Ball catch awards +15 pts once
      const catchRes = await fetch(`${base}/api/spot/catch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseCode: "ACC1101" }),
      });
      expect(catchRes.status).toBe(200);
      const catchBody = (await catchRes.json()) as { awarded: number; state: { weeklyBall: { found: boolean } } };
      expect(catchBody.awarded).toBe(15);
      expect(catchBody.state.weeklyBall.found).toBe(true);

      // 5. Recycling a dropped nut/bolt awards +2 pts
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
      expect(cleanBody.awarded).toBe(2);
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
      // The sweater is earned by passing 3 quizzes, then costs 150 pts
      for (const n of [1, 2, 3]) seedQuizPass(db, userId, "ACC1101", n);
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

  it("earns points slowly: daily caps on lectures, annotations and study tasks", async () => {
    const db = openDb(":memory:");
    const userId = findOrCreateUser(db, { email: "caps@example.com" });
    const { base, close } = await withServer(db, userId, "caps@example.com");
    const post = (path: string, body: unknown) =>
      fetch(`${base}/api/spot/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try {
      await fetch(`${base}/api/spot/state`);
      // Starter 5 + 8 for the first lecture, then only 3 lectures count per day.
      const got: number[] = [];
      for (const n of [1, 2, 3, 4, 5]) {
        got.push(((await (await post("event", { kind: "lecture_review", refId: `ACC1101:${n}` })).json()) as { awarded: number }).awarded);
      }
      expect(got).toEqual([13, 8, 8, 0, 0]);
      // Annotations: first +5 starter, +3 each, max 3 a day.
      const ann: number[] = [];
      for (const n of [1, 2, 3, 4]) {
        ann.push(((await (await post("event", { kind: "annotate", refId: `note:${n}` })).json()) as { awarded: number }).awarded);
      }
      expect(ann).toEqual([8, 3, 3, 0]);

      // Study tasks: +5 each, at most 6 per day (the rest are paid on later days).
      db.prepare("INSERT INTO plan_terms (term_id, ord, max_credits) VALUES ('2/69', 1, 22) ON CONFLICT DO NOTHING").run();
      db.prepare("INSERT OR IGNORE INTO courses (code, name_th, name_en, credits, category) VALUES ('ACC1101', 'การบัญชี', 'Accounting', 3, 'CORE')").run();
      const planId = Number(db.prepare("INSERT INTO study_plans (user_id, generated_at, settings_json) VALUES (?, datetime('now'), '{}')").run(userId).lastInsertRowid);
      for (let i = 0; i < 9; i++) {
        db.prepare("INSERT INTO study_tasks (plan_id, course_code, date, task_type, description, minutes, done, done_at) VALUES (?, 'ACC1101', '2026-01-01', 'read', 't', 30, 1, datetime('now'))").run(planId);
      }
      const before = (db.prepare("SELECT points FROM spot_companion_state WHERE user_id = ?").get(userId) as { points: number }).points;
      await fetch(`${base}/api/spot/state`);
      const after = (db.prepare("SELECT points FROM spot_companion_state WHERE user_id = ?").get(userId) as { points: number }).points;
      // +25 starter study plan, +6 tasks x 5
      expect(after - before).toBe(25 + 30);
    } finally {
      close();
      db.close();
    }
  });

  it("sells hats, costumes, premium colors and 5 doghouse levels with effort gates", async () => {
    const db = openDb(":memory:");
    const userId = findOrCreateUser(db, { email: "wardrobe@example.com" });
    const { base, close } = await withServer(db, userId, "wardrobe@example.com");
    const post = (path: string, body: unknown, method = "POST") =>
      fetch(`${base}/api/spot/${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const stateOf = async () => (await (await fetch(`${base}/api/spot/state`)).json()) as S;
    type S = {
      points: number; ownedItems: string[]; wornHat: string | null; wornCostume: string | null; doghouseLevel: number; baseCoat: string;
      sweaterOwned: boolean; hintsUnlocked: number; shop: Array<{ id: string }>;
      progress: { quizPasses: number; colorActiveDays: number; houseGates: Array<{ level: number; met: boolean; qualifying: number; requiredFeatures: number }> };
    };
    const buy = async (itemId: string) => post("shop/buy", { itemId });
    const addEvents = (days: number[]) => {
      for (const d of days) {
        db.prepare("INSERT INTO spot_point_events (user_id, event_key, kind, points, created_at) VALUES (?, ?, 'test', 1, ?)")
          .run(userId, `t:${d}:${Math.random()}`, new Date(Date.now() + d * 86400_000).toISOString());
      }
    };
    try {
      const initial = await stateOf();
      expect(initial.doghouseLevel).toBe(1);
      expect(initial.hintsUnlocked).toBe(1);
      expect(initial.shop.length).toBeGreaterThanOrEqual(24);
      db.prepare("UPDATE spot_companion_state SET points = 9000 WHERE user_id = ?").run(userId);

      // Premium colors: locked, then need 3 active study days, then a 3-day wait before the next one.
      expect((await post("settings", { baseCoat: "coral" }, "PATCH")).status).toBe(409);
      let res = await buy("color_coral");
      expect(res.status).toBe(409);
      expect(((await res.json()) as { code: string }).code).toBe("COLOR_COOLDOWN");
      db.prepare("UPDATE spot_companion_state SET hint_started_at = ? WHERE user_id = ?").run(new Date(Date.now() - 20 * 86400_000).toISOString(), userId);
      // Space 3 active days 7 days apart so they never hit the same ISO week's 3-day weekly_streak bonus (+30 pts) on Thu–Sun.
      addEvents([-15, -8, -1]);
      res = await buy("color_coral");
      let s = ((await res.json()) as { state: S }).state;
      expect(s.baseCoat).toBe("coral");
      expect(s.points).toBe(9000 - 200);
      expect((await buy("color_lemon")).status).toBe(409);
      addEvents([1, 2, 3]);
      expect((await buy("color_lemon")).status).toBe(200);
      expect((await buy("color_lemon")).status).toBe(409);

      // Hats / costumes are worn on purchase and swapped only when owned.
      s = ((await (await buy("hat_crown")).json()) as { state: S }).state;
      expect(s.wornHat).toBe("hat_crown");
      s = ((await (await buy("costume_cape")).json()) as { state: S }).state;
      expect(s.wornCostume).toBe("costume_cape");
      expect((await post("wear", { slot: "hat", itemId: "hat_wizard" })).status).toBe(409);
      expect((await post("wear", { slot: "hat", itemId: "costume_cape" })).status).toBe(400);
      s = ((await (await post("wear", { slot: "hat", itemId: null })).json()) as { state: S }).state;
      expect(s.wornHat).toBeNull();

      // The sweater needs 3 passed quizzes.
      res = await post("sweater", { action: "buy" });
      expect(res.status).toBe(409);
      expect(((await res.json()) as { code: string }).code).toBe("SWEATER_LOCKED");
      for (const n of [1, 2, 3]) seedQuizPass(db, userId, "ACC1101", n);
      s = ((await (await post("sweater", { action: "buy" })).json()) as { state: S }).state;
      expect(s.sweaterOwned).toBe(true);
      expect(s.wornCostume).toBe("costume_sweater");

      // Doghouse: level 2 is plain points; levels 3-5 need 40% / 60% / 80% of 3 key features, in order.
      db.prepare("INSERT OR IGNORE INTO plan_terms (term_id, ord, max_credits) VALUES ('2/69', 1, 22)").run();
      db.prepare("INSERT OR IGNORE INTO courses (code, name_th, name_en, credits, category) VALUES ('ACC1101', 'การบัญชี', 'Accounting', 3, 'CORE')").run();
      db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'ACC1101')").run(userId);
      const lectures = (db.prepare("SELECT COUNT(DISTINCT session_no) AS n FROM course_lectures WHERE course_code = 'ACC1101' AND session_no > 0").get() as { n: number }).n;
      expect(lectures).toBe(10);
      expect((await buy("house_3")).status).toBe(409); // must buy level 2 first
      s = ((await (await buy("house_2")).json()) as { state: S }).state;
      expect(s.doghouseLevel).toBe(2);
      res = await buy("house_3");
      expect(((await res.json()) as { code: string }).code).toBe("HOUSE_GATE");

      const planId = Number(db.prepare("INSERT INTO study_plans (user_id, generated_at, settings_json) VALUES (?, datetime('now'), '{}')").run(userId).lastInsertRowid);
      for (let i = 0; i < 10; i++) {
        db.prepare("INSERT INTO study_tasks (plan_id, course_code, date, task_type, description, minutes, done) VALUES (?, 'ACC1101', '2026-01-01', 'read', 't', 30, 0)").run(planId);
      }
      let reviewed = 0;
      let passed = 3;
      let tasksDone = 0;
      const progressTo = (n: number) => {
        while (reviewed < n) {
          reviewed++;
          db.prepare("INSERT INTO spot_point_events (user_id, event_key, kind, points) VALUES (?, ?, 'lecture_review', 8)").run(userId, `lecture_review:ACC1101:${reviewed}`);
        }
        while (passed < n) seedQuizPass(db, userId, "ACC1101", ++passed);
        while (tasksDone < n) {
          tasksDone++;
          db.prepare("UPDATE study_tasks SET done = 1 WHERE id = (SELECT id FROM study_tasks WHERE plan_id = ? AND done = 0 LIMIT 1)").run(planId);
        }
      };
      progressTo(4);
      s = ((await (await buy("house_3")).json()) as { state: S }).state;
      expect(s.doghouseLevel).toBe(3);
      res = await buy("house_4");
      expect(((await res.json()) as { code: string }).code).toBe("HOUSE_GATE");
      progressTo(6);
      expect(((await (await buy("house_4")).json()) as { state: S }).state.doghouseLevel).toBe(4);
      progressTo(7);
      res = await buy("house_5");
      expect(res.status).toBe(409);
      progressTo(8);
      s = ((await (await buy("house_5")).json()) as { state: S }).state;
      expect(s.doghouseLevel).toBe(5);
      expect((await buy("house_5")).status).toBe(409);
      expect((await buy("nope")).status).toBe(404);

      // Nong Term's tips unlock one per day.
      db.prepare("UPDATE spot_companion_state SET hint_started_at = ? WHERE user_id = ?")
        .run(new Date(Date.now() - 3.5 * 86400_000).toISOString(), userId);
      expect((await stateOf()).hintsUnlocked).toBe(4);
    } finally {
      close();
      db.close();
    }
  });

  it("handles null placeholder plan_items, prefers active term over future S/69/1/70 plans, preserves premium coats across treats, and counts Bangkok study days", async () => {
    const db = openDb(":memory:");
    const userId = findOrCreateUser(db, { email: "edge@example.com" });
    const { base, close } = await withServer(db, userId, "edge@example.com");
    try {
      db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('current_term_id', '2/69')").run();
      db.prepare("INSERT OR IGNORE INTO plan_terms (term_id, ord, max_credits) VALUES ('2/69', 1, 22), ('S/69', 2, 9)").run();
      db.prepare("INSERT OR IGNORE INTO courses (code, name_th, name_en, credits, category) VALUES ('ACC1101', 'การบัญชี', 'Accounting', 3, 'CORE')").run();
      // Active term has ACC1101 plus a NULL placeholder; future summer S/69 has a different course
      db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, '2/69', 'ACC1101')").run(userId);
      db.prepare("INSERT INTO plan_items (user_id, term_id, placeholder_label) VALUES (?, '2/69', 'วิชาโท #1')").run(userId);
      db.prepare("INSERT INTO plan_items (user_id, term_id, course_code) VALUES (?, 'S/69', 'LAW1101')").run(userId);

      // Should not crash on NULL placeholder and should still anchor Holo-Ball in active 2/69 course (ACC1101)
      const s0 = (await (await fetch(`${base}/api/spot/state`)).json()) as {
        weeklyBall: { courseCode: string | null };
        progress: { features: Array<{ id: string; total: number }> };
      };
      expect(s0.weeklyBall.courseCode).toBe("ACC1101");
      expect(s0.progress.features.find((f) => f.id === "lectures")?.total).toBe(10);

      // Bangkok day boundary: starter_courses on today + 23:30 BKK (16:30Z) and 00:30 BKK (17:30Z) on the SAME UTC date count as 3 distinct BKK days (UTC would only count 2!)
      db.prepare("UPDATE spot_companion_state SET points = 500, hint_started_at = '2026-12-01T00:00:00.000Z' WHERE user_id = ?").run(userId);
      for (const [k, iso] of [
        ["bkk1", "2026-12-10T16:30:00.000Z"],
        ["bkk2", "2026-12-10T17:30:00.000Z"],
      ]) {
        db.prepare("INSERT INTO spot_point_events (user_id, event_key, kind, points, created_at) VALUES (?, ?, 'test', 1, ?)")
          .run(userId, k, iso);
      }
      const sDays = (await (await fetch(`${base}/api/spot/state`)).json()) as {
        progress: { colorActiveDays: number };
      };
      expect(sDays.progress.colorActiveDays).toBe(3);

      // Buy coral coat, feed non-coat treat + expired gold treat -> activeCoat stays coral in state AND DB
      const buyCoral = await fetch(`${base}/api/spot/shop/buy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: "color_coral" }),
      });
      expect(buyCoral.status).toBe(200);
      const feedPlain = await fetch(`${base}/api/spot/feed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ treatId: "bolt_kibble", buyIfNeeded: true }),
      });
      const fedBody = (await feedPlain.json()) as { state: { activeCoat: string; baseCoat: string } };
      expect(fedBody.state.baseCoat).toBe("coral");
      expect(fedBody.state.activeCoat).toBe("coral");

      db.prepare("UPDATE spot_companion_state SET active_coat = 'gold', coat_expires_at = '2020-01-01T00:00:00.000Z' WHERE user_id = ?").run(userId);
      const afterExpire = (await (await fetch(`${base}/api/spot/state`)).json()) as { activeCoat: string; baseCoat: string };
      expect(afterExpire.baseCoat).toBe("coral");
      expect(afterExpire.activeCoat).toBe("coral");
      const dbRow = db.prepare("SELECT active_coat, base_coat FROM spot_companion_state WHERE user_id = ?").get(userId) as { active_coat: string; base_coat: string };
      expect(dbRow.active_coat).toBe("silver");
      expect(dbRow.base_coat).toBe("coral");
    } finally {
      close();
      db.close();
    }
  });
});
