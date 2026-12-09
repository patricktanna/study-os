-- Official Department of History (ภาควิชาประวัติศาสตร์ คณะมนุษยศาสตร์)
-- Term 2/2569 HUB 2411 timetable (ฉบับเปิด-ปิด เปลี่ยนแปลง):
-- Marks HIS2202 and HIS4005 as *ไม่มีบรรยาย* (no in-person lecture; exams remain
-- on the central ม.ร.30 dates 2027-03-09 A and 2027-03-20 B under BADHAMA).

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"ไม่มีบรรยาย","weekday":null,"start":null,"end":null,"room":""}]'
WHERE term_id = '2/69'
  AND course_code IN ('HIS2202', 'HIS4005');

DELETE FROM class_sessions
WHERE term_id = '2/69'
  AND course_code IN ('HIS2202', 'HIS4005');
