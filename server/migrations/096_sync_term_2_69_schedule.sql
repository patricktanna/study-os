-- Sync any 2/69 courses added to `courses` after the initial 2/69 term migration
-- into `class_sessions` and `exams` so registered courses (e.g. LAW1101, LAW1102,
-- POL1101, POL2106, CDM1101, CDM2103) appear on the student's calendar and timetable.

INSERT INTO class_sessions (course_code, term_id, weekday, start_time, end_time, room, instructor, kind)
SELECT o.course_code, o.term_id, json_extract(s.value, '$.weekday'), json_extract(s.value, '$.start'), json_extract(s.value, '$.end'),
       NULLIF(json_extract(s.value, '$.room'), ''), o.teachers, NULLIF(json_extract(s.value, '$.kind'), '')
FROM (
  SELECT course_code, term_id, sessions, teachers
  FROM term_offerings
  WHERE term_id = '2/69'
    AND course_code IN (SELECT code FROM courses)
    AND course_code NOT IN (SELECT course_code FROM class_sessions WHERE term_id = '2/69')
) o, json_each(o.sessions) s
WHERE json_extract(s.value, '$.weekday') IS NOT NULL
ORDER BY o.course_code, s.key;

INSERT INTO exams (course_code, term_id, datetime_start, datetime_end, slot, location)
SELECT course_code, term_id,
       exam_date || CASE exam_slot WHEN 'A' THEN 'T09:30:00+07:00' ELSE 'T14:00:00+07:00' END,
       exam_date || CASE exam_slot WHEN 'A' THEN 'T12:00:00+07:00' ELSE 'T16:30:00+07:00' END,
       exam_slot, NULL
FROM term_offerings
WHERE term_id = '2/69'
  AND exam_date IS NOT NULL
  AND course_code IN (SELECT code FROM courses)
  AND course_code NOT IN (SELECT course_code FROM exams WHERE term_id = '2/69')
ORDER BY course_code;
