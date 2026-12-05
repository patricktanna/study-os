import { Router } from "express";
import { z } from "zod";
import type { DB } from "../db.js";
import { allowedCodes } from "./requirements.js";
import { approvalOptions, curriculumState, curriculumView } from "./service.js";

const choiceSchema = z.object({
  trackId: z.string().min(1).max(160),
  selections: z.record(z.string().min(1).max(400), z.string().min(1).max(200)).refine(v => Object.keys(v).length <= 100),
  approvals: z.array(z.string().min(1).max(200)).max(100),
  preferences: z.array(z.string().regex(/^[A-Z]{3}\d{4}$/)).max(500),
}).strict();
class InvalidChoice extends Error {}

/** Choice changes touch only curriculum settings. Results, notes and registrations stay intact. */
export function createCurriculumRouter(db: DB): Router {
  const router = Router();
  router.get("/curriculum", (req, res) => res.json(curriculumView(db, req.user!.id)));
  router.put("/curriculum", (req, res) => {
    const parsed = choiceSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ code: "BAD_CURRICULUM_CHOICES", error: "รูปแบบตัวเลือกหลักสูตรไม่ถูกต้อง" });
    const userId = req.user!.id;
    const state = curriculumState(db, userId);
    if (!state) return res.status(404).json({ code: "NO_VERSIONED_CURRICULUM", error: "ไม่พบหลักสูตรสำหรับการตั้งค่านี้" });
    if (!state.cohortSupported) return res.status(400).json({ code: "UNSUPPORTED_COHORT", error: "ยังไม่ได้ตรวจสอบข้อกำหนดหลักสูตรสำหรับปีที่คุณเข้าศึกษา ประวัติวิชาที่ผ่านยังบันทึกได้" });
    const { trackId, selections, approvals, preferences } = parsed.data;
    if (!state.programme.tracks.some(t => t.id === trackId)) return res.status(400).json({ code: "BAD_TRACK", error: "แผนการเรียนไม่อยู่ในหลักสูตรที่เลือก" });
    if (new Set(approvals).size !== approvals.length || new Set(preferences).size !== preferences.length) return res.status(400).json({ code: "BAD_CURRICULUM_CHOICES", error: "ตัวเลือกซ้ำกัน" });
    try {
      const view = db.transaction(() => {
        db.prepare("UPDATE user_profiles SET curriculum_track = ?, curriculum_selections = ?, curriculum_approvals = ?, curriculum_preferences = ? WHERE user_id = ?")
          .run(trackId, JSON.stringify(selections), JSON.stringify(approvals), JSON.stringify(preferences), userId);
        const updated = curriculumState(db, userId)!;
        const resolved = updated.resolved!;
        // Resolving the candidate state exposes nested options only under the selected parent.
        for (const [id, value] of Object.entries(selections)) {
          const choice = resolved.choices.find(c => c.id === id);
          if (!choice || choice.selected !== value || !choice.options.some(o => o.id === value)) throw new InvalidChoice("ตัวเลือกไม่ตรงกับหลักสูตร วิชาเอก หรือวิชาโทที่เลือก");
        }
        const permittedApprovals = new Set(approvalOptions(updated).map(a => a.id));
        if (approvals.some(a => !permittedApprovals.has(a))) throw new InvalidChoice("ไม่พบเงื่อนไขการอนุมัติในหลักสูตรนี้");
        const regional = updated.programme.campus === "regional"
          ? new Set((db.prepare("SELECT DISTINCT course_code FROM regional_term_offerings").all() as { course_code: string }[]).map(r => r.course_code)) : undefined;
        const permittedCourses = new Set(resolved.leaves.flatMap(r => allowedCodes(r, updated.courses, regional)));
        if (preferences.some(c => !permittedCourses.has(c))) throw new InvalidChoice("วิชาที่ต้องการไม่อยู่ในตัวเลือกของหลักสูตรนี้");
        return curriculumView(db, userId);
      })();
      return res.json(view);
    } catch (error) {
      if (error instanceof InvalidChoice) return res.status(400).json({ code: "BAD_CURRICULUM_CHOICES", error: error.message });
      throw error;
    }
  });
  return router;
}
