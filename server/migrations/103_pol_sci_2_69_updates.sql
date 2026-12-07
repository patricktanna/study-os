-- Official Faculty of Political Science (คณะรัฐศาสตร์ งานบริการการศึกษา)
-- schedule changes for Term 2/2569:
--   Closed: POL4114, POL4229, POL4267, POL4382
--   Newly opened (lectures start 23 Nov 2569; faculty-arranged exam Tue 23 Mar 2570):
--     POL2128 (TH 09:30-11:20, SB512, อ.จันจิรา)
--     POL3174 (TH 09:30-11:20, SB510, ผศ.ปิยะภพ)
--     POL3317 (M  09:30-11:20, VPB302, อ.ดร.พัฒนพงษ์)
--     POL4131 (TU 13:30-15:20, SB513, อ.กนกมาศ)
--     POL4182 (M  09:30-11:20, SB509, รศ.ดร.ศุภชัย / อ.ดร.หัสนัย, ไม่เปิดสอบซ่อม)
--     POL4183 (W  09:30-11:20, SB510, อ.ดร.หัสนัย)
--     POL4185 (TH 13:30-15:20, SB510, อ.จันจิรา)
--     POL4253 (TH 13:30-15:20, SB509, อ.กนกมาศ, สำหรับ นศ.รหัส 65... เป็นต้นไป, ไม่เปิดสอบซ่อม)
--     POL4319 (M  13:30-15:20, SB509, อ.อินทุอร / อ.ดร.พัฒนพงษ์)
--     POL4351 (W  11:30-13:20, SB507, อ.อินทุอร)

-- 1. Closed courses in 2/69
DELETE FROM term_offerings WHERE term_id = '2/69' AND course_code IN ('POL4114', 'POL4229', 'POL4267', 'POL4382');
DELETE FROM class_sessions WHERE term_id = '2/69' AND course_code IN ('POL4114', 'POL4229', 'POL4267', 'POL4382');
DELETE FROM exams WHERE term_id = '2/69' AND course_code IN ('POL4114', 'POL4229', 'POL4267', 'POL4382');

-- 2. Newly opened courses in 2/69
INSERT OR REPLACE INTO term_offerings (
  term_id, course_code, credits, name_en, old_code, dept, dept_name, notes, sessions, teachers, exam_date, exam_slot, exam_note, source_page
)
SELECT
  '2/69',
  'POL2128',
  COALESCE((SELECT credits FROM courses WHERE code = 'POL2128'), 3),
  COALESCE((SELECT name_en FROM courses WHERE code = 'POL2128'), 'Election'),
  NULL,
  'POL',
  'คณะรัฐศาสตร์',
  NULL,
  '[{"kind":"","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"SB512"}]',
  'อ.จันจิรา',
  NULL,
  NULL,
  'คณะจัดสอบเอง (23 มี.ค. 2570)',
  NULL;

INSERT OR REPLACE INTO term_offerings (
  term_id, course_code, credits, name_en, old_code, dept, dept_name, notes, sessions, teachers, exam_date, exam_slot, exam_note, source_page
)
SELECT
  '2/69',
  'POL3174',
  COALESCE((SELECT credits FROM courses WHERE code = 'POL3174'), 3),
  COALESCE((SELECT name_en FROM courses WHERE code = 'POL3174'), 'Politics in Laos'),
  NULL,
  'POL',
  'คณะรัฐศาสตร์',
  NULL,
  '[{"kind":"","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"SB510"}]',
  'ผศ.ปิยะภพ',
  NULL,
  NULL,
  'คณะจัดสอบเอง (23 มี.ค. 2570)',
  NULL;

INSERT OR REPLACE INTO term_offerings (
  term_id, course_code, credits, name_en, old_code, dept, dept_name, notes, sessions, teachers, exam_date, exam_slot, exam_note, source_page
)
SELECT
  '2/69',
  'POL3317',
  COALESCE((SELECT credits FROM courses WHERE code = 'POL3317'), 3),
  COALESCE((SELECT name_en FROM courses WHERE code = 'POL3317'), 'Administration of Justice'),
  NULL,
  'POL',
  'คณะรัฐศาสตร์',
  NULL,
  '[{"kind":"","text":"M 0930-1120","weekday":1,"start":"09:30","end":"11:20","room":"VPB302"}]',
  'อ.ดร.พัฒนพงษ์',
  NULL,
  NULL,
  'คณะจัดสอบเอง (23 มี.ค. 2570)',
  NULL;

INSERT OR REPLACE INTO term_offerings (
  term_id, course_code, credits, name_en, old_code, dept, dept_name, notes, sessions, teachers, exam_date, exam_slot, exam_note, source_page
)
SELECT
  '2/69',
  'POL4131',
  COALESCE((SELECT credits FROM courses WHERE code = 'POL4131'), 3),
  COALESCE((SELECT name_en FROM courses WHERE code = 'POL4131'), 'Theories of Modernization'),
  NULL,
  'POL',
  'คณะรัฐศาสตร์',
  NULL,
  '[{"kind":"","text":"TU 1330-1520","weekday":2,"start":"13:30","end":"15:20","room":"SB513"}]',
  'อ.กนกมาศ',
  NULL,
  NULL,
  'คณะจัดสอบเอง (23 มี.ค. 2570)',
  NULL;

INSERT OR REPLACE INTO term_offerings (
  term_id, course_code, credits, name_en, old_code, dept, dept_name, notes, sessions, teachers, exam_date, exam_slot, exam_note, source_page
)
SELECT
  '2/69',
  'POL4182',
  COALESCE((SELECT credits FROM courses WHERE code = 'POL4182'), 3),
  COALESCE((SELECT name_en FROM courses WHERE code = 'POL4182'), 'Transition to Democracy'),
  NULL,
  'POL',
  'คณะรัฐศาสตร์',
  'ไม่เปิดสอบซ่อม',
  '[{"kind":"","text":"M 0930-1120","weekday":1,"start":"09:30","end":"11:20","room":"SB509"}]',
  'รศ.ดร.ศุภชัย / อ.ดร.หัสนัย',
  NULL,
  NULL,
  'คณะจัดสอบเอง (23 มี.ค. 2570 · ไม่เปิดสอบซ่อม)',
  NULL;

INSERT OR REPLACE INTO term_offerings (
  term_id, course_code, credits, name_en, old_code, dept, dept_name, notes, sessions, teachers, exam_date, exam_slot, exam_note, source_page
)
SELECT
  '2/69',
  'POL4183',
  COALESCE((SELECT credits FROM courses WHERE code = 'POL4183'), 3),
  COALESCE((SELECT name_en FROM courses WHERE code = 'POL4183'), 'Public Opinion and Democracy'),
  NULL,
  'POL',
  'คณะรัฐศาสตร์',
  NULL,
  '[{"kind":"","text":"W 0930-1120","weekday":3,"start":"09:30","end":"11:20","room":"SB510"}]',
  'อ.ดร.หัสนัย',
  NULL,
  NULL,
  'คณะจัดสอบเอง (23 มี.ค. 2570)',
  NULL;

INSERT OR REPLACE INTO term_offerings (
  term_id, course_code, credits, name_en, old_code, dept, dept_name, notes, sessions, teachers, exam_date, exam_slot, exam_note, source_page
)
SELECT
  '2/69',
  'POL4185',
  COALESCE((SELECT credits FROM courses WHERE code = 'POL4185'), 3),
  COALESCE((SELECT name_en FROM courses WHERE code = 'POL4185'), 'Research in Local Politics'),
  NULL,
  'POL',
  'คณะรัฐศาสตร์',
  NULL,
  '[{"kind":"","text":"TH 1330-1520","weekday":4,"start":"13:30","end":"15:20","room":"SB510"}]',
  'อ.จันจิรา',
  NULL,
  NULL,
  'คณะจัดสอบเอง (23 มี.ค. 2570)',
  NULL;

INSERT OR REPLACE INTO term_offerings (
  term_id, course_code, credits, name_en, old_code, dept, dept_name, notes, sessions, teachers, exam_date, exam_slot, exam_note, source_page
)
SELECT
  '2/69',
  'POL4253',
  COALESCE((SELECT credits FROM courses WHERE code = 'POL4253'), 3),
  COALESCE((SELECT name_en FROM courses WHERE code = 'POL4253'), 'Responsibility to Protect and Normative Change in International Relations'),
  NULL,
  'POL',
  'คณะรัฐศาสตร์',
  'สำหรับ นศ.รหัส 65... เป็นต้นไปลงทะเบียนเรียน · ไม่เปิดสอบซ่อม',
  '[{"kind":"","text":"TH 1330-1520","weekday":4,"start":"13:30","end":"15:20","room":"SB509"}]',
  'อ.กนกมาศ',
  NULL,
  NULL,
  'คณะจัดสอบเอง (23 มี.ค. 2570 · ไม่เปิดสอบซ่อม)',
  NULL;

INSERT OR REPLACE INTO term_offerings (
  term_id, course_code, credits, name_en, old_code, dept, dept_name, notes, sessions, teachers, exam_date, exam_slot, exam_note, source_page
)
SELECT
  '2/69',
  'POL4319',
  COALESCE((SELECT credits FROM courses WHERE code = 'POL4319'), 3),
  COALESCE((SELECT name_en FROM courses WHERE code = 'POL4319'), 'Seminar in Public Organization Management'),
  NULL,
  'POL',
  'คณะรัฐศาสตร์',
  NULL,
  '[{"kind":"","text":"M 1330-1520","weekday":1,"start":"13:30","end":"15:20","room":"SB509"}]',
  'อ.อินทุอร / อ.ดร.พัฒนพงษ์',
  NULL,
  NULL,
  'คณะจัดสอบเอง (23 มี.ค. 2570)',
  NULL;

INSERT OR REPLACE INTO term_offerings (
  term_id, course_code, credits, name_en, old_code, dept, dept_name, notes, sessions, teachers, exam_date, exam_slot, exam_note, source_page
)
SELECT
  '2/69',
  'POL4351',
  COALESCE((SELECT credits FROM courses WHERE code = 'POL4351'), 3),
  COALESCE((SELECT name_en FROM courses WHERE code = 'POL4351'), 'Politics, Public Administration and Development'),
  NULL,
  'POL',
  'คณะรัฐศาสตร์',
  NULL,
  '[{"kind":"","text":"W 1130-1320","weekday":3,"start":"11:30","end":"13:20","room":"SB507"}]',
  'อ.อินทุอร',
  NULL,
  NULL,
  'คณะจัดสอบเอง (23 มี.ค. 2570)',
  NULL;

-- 3. Rebuild class_sessions for all newly opened Political Science courses in 2/69
DELETE FROM class_sessions
WHERE term_id = '2/69'
  AND course_code IN ('POL2128', 'POL3174', 'POL3317', 'POL4131', 'POL4182', 'POL4183', 'POL4185', 'POL4253', 'POL4319', 'POL4351');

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
  AND o.course_code IN ('POL2128', 'POL3174', 'POL3317', 'POL4131', 'POL4182', 'POL4183', 'POL4185', 'POL4253', 'POL4319', 'POL4351')
  AND json_extract(s.value, '$.weekday') IS NOT NULL
ORDER BY o.course_code, s.key;
