-- Migration 124: Add official RU General Education course RAM1205 (Logical Thinking / การคิดเชิงตรรกะ, 3 credits).
-- Verified against official RU registrar documents:
--   - 1/68 MR30 (20250304_168.pdf): RAM1205 (3) LOGICAL THINKING, สำหรับนักศึกษารหัส 66...เป็นต้นไปลงทะเบียนเรียน
--   - 1/69 MR30 (20260302_mr30_169.pdf) & Exam List (20260302_exam_169.pdf): RAM1205 (3) LOGICAL THINKING, สำหรับนักศึกษารหัส 66...เป็นต้นไปลงทะเบียนเรียน
--   - ซ่อม 1/69 (20260302_mr30_re169.pdf / 093_retake_offerings_1_69.sql): central 2027-01-24 slot B (14:00-16:30)
--   - 2/69 MR30 (20260904_mr30_269.pdf) and 2/69 additional-course announcements 1-3: NOT offered in 2/69.
-- Kept catalogue_only = 0 so 66+ students can record past passes (1/68, 1/69), track ซ่อม 1/69 retakes,
-- record credit transfers, take notes/flashcards, and count it in open central FREE electives.

INSERT INTO courses (code, name_th, name_en, credits, category, choose_group, notes, catalogue_only)
VALUES (
  'RAM1205',
  'การคิดเชิงตรรกะ',
  'Logical Thinking',
  3,
  'GE',
  'GE_THINK',
  'Official RU General Education 2565+ course (1/68 & 1/69 MR30; ซ่อม 1/69; for 66+ entrants). Not offered in 2/69 MR30.',
  0
)
ON CONFLICT(code) DO UPDATE SET
  name_th = excluded.name_th,
  name_en = excluded.name_en,
  credits = excluded.credits,
  category = excluded.category,
  choose_group = excluded.choose_group,
  notes = excluded.notes,
  catalogue_only = 0;
