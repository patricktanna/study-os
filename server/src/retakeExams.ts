/**
 * Dedicated retake-exam tracking (สอบซ่อม).
 *
 * RU schedules retake exams on separate campus-specific cycles after regular/summer terms.
 * Selecting a course in the regular term picker shows the regular final, NOT the retake date.
 * This module stores each retake exam separately with its original term, retake cycle, campus,
 * user-confirmed date/time/seat, and outcome (PENDING / PASSED / FAILED). Recording a PASSED
 * outcome updates the shared results ledger (`results.ts`), which deduplicates earned credits
 * per course code so passing a retake never grants duplicate degree credits.
 */
import { Router } from "express";
import { z } from "zod";
import type { DB } from "./db.js";
import { bangkokToday } from "./api.js";
import { campusOf, courseOverridesForUser } from "./curriculum/service.js";
import { courseResults, setResult } from "./results.js";

export type RetakeStatus = "PENDING" | "PASSED" | "FAILED";
export type RetakeExam = {
  id: number;
  course_code: string;
  name_th: string;
  name_en: string | null;
  credits: number;
  original_term_id: string;
  retake_cycle: string;
  campus: "central" | "regional";
  exam_date: string | null;
  start_time: string | null;
  end_time: string | null;
  seat: string | null;
  status: RetakeStatus;
  grade: string | null;
  note: string | null;
  daysLeft: number | null;
};

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const realDate = z.string().regex(datePattern).refine((d) => {
  const x = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(+x) && x.toISOString().slice(0, 10) === d;
}, "not a real date");
const timePattern = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const termPattern = /^[12S]\/\d{2}$/;

const createSchema = z.object({
  course_code: z.string().trim().toUpperCase().min(1).max(32),
  original_term_id: z.string().trim().regex(termPattern),
  retake_cycle: z.string().trim().min(1).max(40),
  campus: z.enum(["central", "regional"]).optional(),
  exam_date: realDate.nullable().optional(),
  start_time: timePattern.nullable().optional(),
  end_time: timePattern.nullable().optional(),
  seat: z.string().trim().max(80).nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
});

const patchSchema = z.object({
  original_term_id: z.string().trim().regex(termPattern).optional(),
  retake_cycle: z.string().trim().min(1).max(40).optional(),
  campus: z.enum(["central", "regional"]).optional(),
  exam_date: realDate.nullable().optional(),
  start_time: timePattern.nullable().optional(),
  end_time: timePattern.nullable().optional(),
  seat: z.string().trim().max(80).nullable().optional(),
  status: z.enum(["PENDING", "PASSED", "FAILED"]).optional(),
  grade: z.string().trim().max(4).nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
});

const hasTable = (db: DB) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='retake_exams'").get();
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export function listRetakeExams(db: DB, userId: string, today = bangkokToday()): RetakeExam[] {
  if (!hasTable(db)) return [];
  const overrides = courseOverridesForUser(db, userId);
  const rows = db.prepare(
    `SELECT r.id, r.course_code, c.name_th, c.name_en, c.credits,
            r.original_term_id, r.retake_cycle, r.campus, r.exam_date,
            r.start_time, r.end_time, r.seat, r.status, r.grade, r.note
     FROM retake_exams r
     JOIN courses c ON c.code = r.course_code
     WHERE r.user_id = ?
     ORDER BY CASE r.status WHEN 'PENDING' THEN 0 WHEN 'FAILED' THEN 1 ELSE 2 END,
              CASE WHEN r.exam_date IS NULL THEN 1 ELSE 0 END,
              r.exam_date, r.start_time, r.course_code`,
  ).all(userId) as Array<Omit<RetakeExam, "daysLeft">>;
  return rows.map((r) => ({
    ...r,
    credits: overrides.get(r.course_code)?.credits ?? r.credits,
    daysLeft: r.exam_date ? daysBetween(today, r.exam_date) : null,
  }));
}

/** Dated pending retake exams, for clash checks, Today's countdown, reminders and calendar feeds. */
export function pendingDatedRetakes(db: DB, userId: string, today = bangkokToday()): (RetakeExam & { exam_date: string })[] {
  return listRetakeExams(db, userId, today).filter((r): r is RetakeExam & { exam_date: string } => r.status === "PENDING" && !!r.exam_date);
}

export function createRetakeExamsRouter(db: DB): Router {
  const router = Router();

  router.get("/retake-exams", (req, res) => {
    const userId = req.user!.id;
    const today = bangkokToday();
    res.json({ today, campus: campusOf(db, userId), retakes: listRetakeExams(db, userId, today) });
  });

  router.post("/retake-exams", (req, res) => {
    const userId = req.user!.id;
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ code: "BAD_INPUT", error: "ข้อมูลการสอบซ่อมไม่ถูกต้อง" });
    const v = parsed.data;
    if (!db.prepare("SELECT 1 FROM courses WHERE code = ?").get(v.course_code)) {
      return res.status(400).json({ code: "UNKNOWN_COURSE", error: "ไม่พบรหัสวิชานี้ในระบบ" });
    }
    const start = v.exam_date ? (v.start_time ?? null) : null;
    const end = v.exam_date ? (v.end_time ?? null) : null;
    if (start && end && end <= start) return res.status(400).json({ code: "BAD_TIME", error: "เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่มสอบ" });
    const campus = v.campus ?? campusOf(db, userId);
    try {
      const info = db.prepare(
        `INSERT INTO retake_exams (user_id, course_code, original_term_id, retake_cycle, campus, exam_date, start_time, end_time, seat, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(userId, v.course_code, v.original_term_id, v.retake_cycle, campus, v.exam_date ?? null, start, end, v.seat || null, v.note || null);
      const retakes = listRetakeExams(db, userId);
      const retake = retakes.find((r) => r.id === Number(info.lastInsertRowid)) ?? null;
      return res.status(201).json({ retake, retakes });
    } catch (err: unknown) {
      if (String(err).includes("UNIQUE")) {
        return res.status(409).json({ code: "DUPLICATE_RETAKE", error: "บันทึกการสอบซ่อมวิชานี้ในรอบเดียวกันไว้แล้ว" });
      }
      throw err;
    }
  });

  router.patch("/retake-exams/:id", (req, res) => {
    const userId = req.user!.id;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ code: "BAD_ID", error: "ไม่พบรายการสอบซ่อม" });
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ code: "BAD_INPUT", error: "ข้อมูลการสอบซ่อมไม่ถูกต้อง" });
    const existing = db.prepare("SELECT * FROM retake_exams WHERE id = ? AND user_id = ?").get(id, userId) as {
      id: number; course_code: string; original_term_id: string; retake_cycle: string; campus: "central" | "regional";
      exam_date: string | null; start_time: string | null; end_time: string | null; seat: string | null;
      status: RetakeStatus; grade: string | null; note: string | null;
    } | undefined;
    if (!existing) return res.status(404).json({ code: "NOT_FOUND", error: "ไม่พบรายการสอบซ่อม" });

    const v = parsed.data;
    const nextDate = v.exam_date !== undefined ? v.exam_date : existing.exam_date;
    const nextStart = nextDate ? (v.start_time !== undefined ? v.start_time : existing.start_time) : null;
    const nextEnd = nextDate ? (v.end_time !== undefined ? v.end_time : existing.end_time) : null;
    if (nextStart && nextEnd && nextEnd <= nextStart) {
      return res.status(400).json({ code: "BAD_TIME", error: "เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่มสอบ" });
    }
    const nextStatus = v.status ?? existing.status;
    const nextGrade = nextStatus === "PASSED" ? (v.grade !== undefined ? (v.grade || null) : existing.grade) : null;
    const nextOriginalTerm = v.original_term_id ?? existing.original_term_id;
    const nextCycle = v.retake_cycle ?? existing.retake_cycle;
    const nextCampus = v.campus ?? existing.campus;
    const nextSeat = v.seat !== undefined ? (v.seat || null) : existing.seat;
    const nextNote = v.note !== undefined ? (v.note || null) : existing.note;

    try {
      db.transaction(() => {
        db.prepare(
          `UPDATE retake_exams
           SET original_term_id = ?, retake_cycle = ?, campus = ?, exam_date = ?, start_time = ?, end_time = ?,
               seat = ?, status = ?, grade = ?, note = ?, updated_at = datetime('now')
           WHERE id = ? AND user_id = ?`,
        ).run(nextOriginalTerm, nextCycle, nextCampus, nextDate, nextStart, nextEnd, nextSeat, nextStatus, nextGrade, nextNote, id, userId);

        if (nextStatus === "PASSED") {
          // Record the pass in the shared results ledger (results.ts deduplicates earned credits
          // across attempts so passing a retake never double-counts degree credits).
          setResult(db, userId, existing.course_code, "PASSED", nextGrade, nextOriginalTerm);
        } else if (nextStatus === "FAILED") {
          const alreadyPassed = courseResults(db, userId).some((r) => r.course_code === existing.course_code && r.status === "PASSED");
          if (!alreadyPassed) {
            setResult(db, userId, existing.course_code, "FAILED", null, nextOriginalTerm);
          }
        }
      })();
    } catch (err: unknown) {
      if (String(err).includes("UNIQUE")) {
        return res.status(409).json({ code: "DUPLICATE_RETAKE", error: "บันทึกการสอบซ่อมวิชานี้ในรอบเดียวกันไว้แล้ว" });
      }
      throw err;
    }

    const retakes = listRetakeExams(db, userId);
    res.json({ retake: retakes.find((r) => r.id === id) ?? null, retakes });
  });

  router.delete("/retake-exams/:id", (req, res) => {
    const userId = req.user!.id;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ code: "BAD_ID", error: "ไม่พบรายการสอบซ่อม" });
    db.prepare("DELETE FROM retake_exams WHERE id = ? AND user_id = ?").run(id, userId);
    res.json({ retakes: listRetakeExams(db, userId) });
  });

  return router;
}
