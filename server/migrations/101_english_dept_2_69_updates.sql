-- Official Department of English and Linguistics (ภาควิชาภาษาอังกฤษและภาษาศาสตร์)
-- schedule changes for Term 2/2569:
--   Closed: ENG3811, ENG4911, ENL4603, ENS4201
--   Newly opened: ENS4402 (W 13:30-15:20, HUB1303, KAEOKALLAYA)
--   Updated day/time/room: ENG2601, ENG2901, ENG3602, ENG3605, ENL2003, ENL3108,
--                          ENL4601, ENS3302 (SEC. 2), ENS4203
--   Updated instructor: ENG3904 (MAIPHRAE)

-- 1. Closed courses in 2/69
DELETE FROM term_offerings WHERE term_id = '2/69' AND course_code IN ('ENG3811', 'ENG4911', 'ENL4603', 'ENS4201');
DELETE FROM class_sessions WHERE term_id = '2/69' AND course_code IN ('ENG3811', 'ENG4911', 'ENL4603', 'ENS4201');
DELETE FROM exams WHERE term_id = '2/69' AND course_code IN ('ENG3811', 'ENG4911', 'ENL4603', 'ENS4201');

-- 2. Newly opened course in 2/69 (ENS4402)
INSERT OR REPLACE INTO term_offerings (
  term_id, course_code, credits, name_en, old_code, dept, dept_name, notes, sessions, teachers, exam_date, exam_slot, exam_note, source_page
)
SELECT
  '2/69',
  'ENS4402',
  COALESCE((SELECT credits FROM courses WHERE code = 'ENS4402'), 3),
  COALESCE((SELECT name_en FROM courses WHERE code = 'ENS4402'), 'English for Tourism in Relation to Thai Arts and Culture'),
  NULL,
  'ENS',
  'ภาควิชาภาษาอังกฤษและภาษาศาสตร์',
  '[]',
  '[{"kind":"","text":"W 1330-1520","weekday":3,"start":"13:30","end":"15:20","room":"HUB1303"}]',
  'KAEOKALLAYA',
  NULL,
  NULL,
  NULL,
  NULL;

-- 3. Updated day/time/room and instructors in term_offerings
UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"VKB 301"}]',
    teachers = 'SAKCHAI'
WHERE term_id = '2/69' AND course_code = 'ENG2601';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TU 0930-1120","weekday":2,"start":"09:30","end":"11:20","room":"VKB 501"}]',
    teachers = 'SAKCHAI'
WHERE term_id = '2/69' AND course_code = 'ENG2901';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TH 1330-1520","weekday":4,"start":"13:30","end":"15:20","room":"SBB 501"}]',
    teachers = 'SAKCHAI'
WHERE term_id = '2/69' AND course_code = 'ENG3602';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"M 1330-1520","weekday":1,"start":"13:30","end":"15:20","room":"HUB1303"}]',
    teachers = 'RICK'
WHERE term_id = '2/69' AND course_code = 'ENG3605';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TH 1130-1320","weekday":4,"start":"11:30","end":"13:20","room":"VPB 201"}]',
    teachers = 'PIMTHIP'
WHERE term_id = '2/69' AND course_code = 'ENL2003';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TH 1330-1520","weekday":4,"start":"13:30","end":"15:20","room":"SWB 603"}]',
    teachers = 'RATTAPAT'
WHERE term_id = '2/69' AND course_code = 'ENL3108';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"W 1130-1320","weekday":3,"start":"11:30","end":"13:20","room":"SBB 502"}]',
    teachers = 'SURIYONG'
WHERE term_id = '2/69' AND course_code = 'ENL4601';

UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"HUB1305"},{"kind":"SEC. 2","text":"M 1130-1320","weekday":1,"start":"11:30","end":"13:20","room":"HUB1303"}]',
    teachers = 'DR.CHAMPOON, BOONJIRA'
WHERE term_id = '2/69' AND course_code = 'ENS3302';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TU 1330-1520","weekday":2,"start":"13:30","end":"15:20","room":"SWB 603"}]',
    teachers = 'MAIPHRAE'
WHERE term_id = '2/69' AND course_code = 'ENS4203';

UPDATE term_offerings
SET teachers = 'MAIPHRAE'
WHERE term_id = '2/69' AND course_code = 'ENG3904';

-- 4. Rebuild class_sessions for all updated & newly opened courses in 2/69
DELETE FROM class_sessions
WHERE term_id = '2/69'
  AND course_code IN ('ENS4402', 'ENG2601', 'ENG2901', 'ENG3602', 'ENG3605', 'ENL2003', 'ENL3108', 'ENL4601', 'ENS3302', 'ENS4203', 'ENG3904');

INSERT INTO class_sessions (course_code, term_id, weekday, start_time, end_time, room, instructor, kind)
SELECT o.course_code, o.term_id,
       json_extract(s.value, '$.weekday'),
       json_extract(s.value, '$.start'),
       json_extract(s.value, '$.end'),
       NULLIF(json_extract(s.value, '$.room'), ''),
       o.teachers,
       NULLIF(json_extract(s.value, '$.kind'), '')
FROM term_offerings o, json_each(o.sessions) s
WHERE o.term_id = '2/69'
  AND o.course_code IN ('ENS4402', 'ENG2601', 'ENG2901', 'ENG3602', 'ENG3605', 'ENL2003', 'ENL3108', 'ENL4601', 'ENS3302', 'ENS4203', 'ENG3904')
  AND json_extract(s.value, '$.weekday') IS NOT NULL
ORDER BY o.course_code, s.key;
