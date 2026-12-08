import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { openDb, type DB } from "../src/db.js";
import { findOrCreateUser } from "../src/auth.js";
import { createMaterialsRouter } from "../src/materials.js";

let db: DB;
let server: Server;
let base = "";
let alice = "";
let bob = "";
const lectureChanges: Array<{ userId: string; lectureId: number | null }> = [];

beforeAll(async () => {
  db = openDb(":memory:");
  alice = findOrCreateUser(db, { email: "alice-matnote@termtrail.test" });
  bob = findOrCreateUser(db, { email: "bob-matnote@termtrail.test" });

  // Seed a course and one lecture for testing lecture weaving
  db.prepare(
    `INSERT OR IGNORE INTO courses (code, name_th, name_en, credits, category)
     VALUES ('LAW1001', 'หลักกฎหมายมหาชน', 'Principles of Public Law', 3, 'core')`,
  ).run();
  db.prepare(
    `INSERT OR IGNORE INTO course_lectures (course_code, session_no, url, source)
     VALUES ('LAW1001', 1, 'https://ondemand.ru.ac.th/test', 'ru-ondemand')`,
  ).run();

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const uid = req.get("x-test-user");
    if (uid) (req as unknown as { user: { id: string } }).user = { id: uid };
    next();
  });
  app.use(
    "/api",
    createMaterialsRouter(db, (userId, lectureId) => {
      lectureChanges.push({ userId, lectureId });
    }),
  );

  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server?.close();
  db?.close();
});

function insertMaterial(userId: string, filename: string, pages: string[]): number {
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO materials (user_id, course_code, filename, file_type, material_kind, file_path, file_size, total_pages, pages_done, upload_status, created_at)
       VALUES (?, 'LAW1001', ?, 'pdf', 'notes', '/api/uploads/dummy.pdf', 1024, ?, ?, ?, ?)`,
    )
    .run(userId, filename, pages.length || 1, pages.length, pages.length > 0 ? "done" : "pending", now);
  const matId = Number(info.lastInsertRowid);
  const insPage = db.prepare(
    `INSERT INTO material_pages (material_id, page_num, extracted_text, extraction_method, confidence, created_at)
     VALUES (?, ?, ?, 'pdf_text', 1.0, ?)`,
  );
  pages.forEach((text, idx) => insPage.run(matId, idx + 1, text, now));
  return matId;
}

describe("POST /api/materials/:id/to-note", () => {
  it("creates a private study note from extracted pages, enforces ownership, and supports page ranges", async () => {
    const matId = insertMaterial(alice, "ชีทอาจารย์-บทที่1.pdf", [
      "หน้าแรก: นิยามกฎหมายมหาชน",
      "หน้าที่สอง: หลักความชอบด้วยกฎหมายของการกระทำทางปกครอง",
      "หน้าที่สาม: ตัวอย่างคำพิพากษาศาลปกครอง",
    ]);

    // Another student cannot read or convert Alice's uploaded document
    const forbidden = await fetch(`${base}/api/materials/${matId}/to-note`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": bob },
      body: JSON.stringify({}),
    });
    expect(forbidden.status).toBe(404);

    // Inverted page range is rejected cleanly
    const badRange = await fetch(`${base}/api/materials/${matId}/to-note`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": alice },
      body: JSON.stringify({ start_page: 3, end_page: 1 }),
    });
    expect(badRange.status).toBe(400);

    // Convert pages 1..2 into a standalone private note
    const ok = await fetch(`${base}/api/materials/${matId}/to-note`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": alice },
      body: JSON.stringify({ start_page: 1, end_page: 2 }),
    });
    expect(ok.status).toBe(201);
    const body = (await ok.json()) as any;
    expect(body.id).toBeTypeOf("number");
    expect(body.course_code).toBe("LAW1001");
    expect(body.lecture_id).toBeNull();
    expect(body.title).toBe("ชีทอาจารย์-บทที่1 (p.1–2)");

    const saved = db.prepare("SELECT user_id, course_code, lecture_id, title, raw_text FROM notes WHERE id = ?").get(body.id) as any;
    expect(saved.user_id).toBe(alice);
    expect(saved.course_code).toBe("LAW1001");
    expect(saved.raw_text).toContain("นิยามกฎหมายมหาชน");
    expect(saved.raw_text).toContain("หลักความชอบด้วยกฎหมาย");
    expect(saved.raw_text).not.toContain("ตัวอย่างคำพิพากษาศาลปกครอง");
  });

  it("links a handout note to a lecture and triggers combined-notes weaving", async () => {
    const matId = insertMaterial(alice, "handout-week1.pdf", [
      "ประเด็นสำคัญที่อาจารย์เน้นในห้อง: ลำดับศักดิ์ของกฎหมาย",
    ]);
    lectureChanges.length = 0;

    const res = await fetch(`${base}/api/materials/${matId}/to-note`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": alice },
      body: JSON.stringify({ title: "ชีทอาจารย์ สัปดาห์ 1", lecture_no: 1, combine: true }),
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as any;
    expect(body.lecture_no).toBe(1);
    expect(body.lecture_id).toBeTypeOf("number");
    expect(lectureChanges).toEqual([{ userId: alice, lectureId: body.lecture_id }]);
  });

  it("rejects documents that have no extracted text yet", async () => {
    const emptyId = insertMaterial(alice, "pending.pdf", []);
    const res = await fetch(`${base}/api/materials/${emptyId}/to-note`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-test-user": alice },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });
});
