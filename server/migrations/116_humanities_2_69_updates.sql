-- Official RU Registrar announcements for Faculty of Humanities (คณะมนุษยศาสตร์)
-- schedule changes for Term 2/2569 (Announcements 1 & 2, dated 17 Nov & 26 Nov 2569,
-- and October 2569 room-change notice; English dept already applied in migration 101):
--   Closed (งดสอน): BDS3306, CHI3303, GER4203, GRK3302, GRK4401, HIS3501,
--                   PHI1007, PHI2007, PHI2206, PHI3109, PHI3403, SPN3783, SPN4701
--   Newly opened (คณะจัดสอบเอง): ARA3303, ARA4202, BDS2304, BDS4101, BDS4103, BDS4202,
--                   CHI2102, CHI3112, GRK2301, GRK4301, HIN1001, HIS3500,
--                   JPN3202, JPN4306, LIS3232, LIS3233, LIS3235, LIS3240, MMR3201,
--                   OLC2312, OLC3101, PHI2104, PHI3102, PHI3308, PHI4102, PHI4105,
--                   PHI4303, PHI4401, PHI4404, RAM1126, SOC3074, SPN2112, SPN3904
--   Updated day/time/room: ANT2029, ANT3027, ANT4053, CHI3110, CHI3113, FRE4412,
--                   GER3503, GER4302, HIS3300, JPN3131, KOR1001, KOR1002, KOR2001,
--                   KOR2002, LIS3122, LIS3263, MAL2002, MMR2101, OLC2113, PHI3106,
--                   RUS2011, RUS3107, SOC2044, SPN3141, THA1003, THA2102, THA3110
--   Updated instructor: BDS4305, CHI1002, CHI2301, CHI2510, CHI2512, CHI3104, CHI4402,
--                   HIS2202, HIS4005, JPN3201, JPN4303, OLC4435, PHI4103, SPN2012,
--                   SPN3141, SPN3701
--   Updated exam: OLC2112 (changed from 2027-03-18 B to คณะจัดสอบเอง),
--                 ENS4402 (set exam_note = คณะจัดสอบเอง per Announcement 1 p.5)

-- 1. Closed courses in 2/69
DELETE FROM term_offerings
WHERE term_id = '2/69'
  AND course_code IN (
    'BDS3306', 'CHI3303', 'GER4203', 'GRK3302', 'GRK4401', 'HIS3501',
    'PHI1007', 'PHI2007', 'PHI2206', 'PHI3109', 'PHI3403', 'SPN3783', 'SPN4701'
  );
DELETE FROM class_sessions
WHERE term_id = '2/69'
  AND course_code IN (
    'BDS3306', 'CHI3303', 'GER4203', 'GRK3302', 'GRK4401', 'HIS3501',
    'PHI1007', 'PHI2007', 'PHI2206', 'PHI3109', 'PHI3403', 'SPN3783', 'SPN4701'
  );
DELETE FROM exams
WHERE term_id = '2/69'
  AND course_code IN (
    'BDS3306', 'CHI3303', 'GER4203', 'GRK3302', 'GRK4401', 'HIS3501',
    'PHI1007', 'PHI2007', 'PHI2206', 'PHI3109', 'PHI3403', 'SPN3783', 'SPN4701'
  );

-- 2. Newly opened courses in 2/69 (all faculty-arranged exams: คณะจัดสอบเอง)
INSERT OR REPLACE INTO term_offerings (
  term_id, course_code, credits, name_en, old_code, dept, dept_name, notes, sessions, teachers, exam_date, exam_slot, exam_note, source_page
) VALUES
(
  '2/69', 'BDS2304',
  COALESCE((SELECT credits FROM courses WHERE code = 'BDS2304'), 3),
  'BUDDHIST FESTIVAL AND TRADITION', NULL,
  'BDS', 'BUDDHISM', 'สำหรับนักศึกษารหัส 65...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"TU 1530-1720","weekday":2,"start":"15:30","end":"17:20","room":"HUB1511"}]',
  'NARIS', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'BDS4101',
  COALESCE((SELECT credits FROM courses WHERE code = 'BDS4101'), 3),
  'PALI FOR BUDDHIST STUDIES', NULL,
  'BDS', 'BUDDHISM', 'สำหรับนักศึกษารหัส 65...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"TU 0930-1120","weekday":2,"start":"09:30","end":"11:20","room":"HUB1511"}]',
  'NARIS', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'BDS4103',
  COALESCE((SELECT credits FROM courses WHERE code = 'BDS4103'), 3),
  'THEORY AND PRACTICE OF MEDITATION 2', NULL,
  'BDS', 'BUDDHISM', 'สำหรับนักศึกษารหัส 65...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"TU 0730-0920","weekday":2,"start":"07:30","end":"09:20","room":"HUB1501"}]',
  'ASSOC.PROF.DR.NARURMON', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'BDS4202',
  COALESCE((SELECT credits FROM courses WHERE code = 'BDS4202'), 3),
  'BUDDHIST PHILOSOPHY IN ABHIDHAMMA PITAKA 2', NULL,
  'BDS', 'BUDDHISM', 'สำหรับนักศึกษารหัส 65...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"ไม่มีบรรยาย","weekday":null,"start":null,"end":null,"room":""}]',
  'ASSOC.PROF.WIROJ', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'GRK2301',
  COALESCE((SELECT credits FROM courses WHERE code = 'GRK2301'), 3),
  'GREEK FOLK TRADITION', NULL,
  'GRK', 'GREEK', 'สำหรับนักศึกษารหัส 61...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"F 0930-1120","weekday":5,"start":"09:30","end":"11:20","room":"SWB502"}]',
  'DIMITRIOS CHALKOS', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'GRK4301',
  COALESCE((SELECT credits FROM courses WHERE code = 'GRK4301'), 3),
  'GREEK PHILOSOPHICAL THOUGHTS', NULL,
  'GRK', 'GREEK', 'สำหรับนักศึกษารหัส 61...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"F 1130-1320","weekday":5,"start":"11:30","end":"13:20","room":"SWB502"}]',
  'DIMITRIOS CHALKOS', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'HIS3500',
  COALESCE((SELECT credits FROM courses WHERE code = 'HIS3500'), 3),
  'HISTORY OF MEDIEVAL EUROPE', NULL,
  'HIS', 'HISTORY', NULL,
  '[{"kind":"","text":"TH 1130-1320","weekday":4,"start":"11:30","end":"13:20","room":"HUB2411"}]',
  'DR.THISSANA', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'LIS3232',
  COALESCE((SELECT credits FROM courses WHERE code = 'LIS3232'), 3),
  'THE C PROGRAMMING LANGUAGE FOR INFORMATION SCIENTISTS', NULL,
  'LIS', 'INFORMATION STUDIES', NULL,
  '[{"kind":"LEC.","text":"F 0930-1120","weekday":5,"start":"09:30","end":"11:20","room":"HUB1519"}]',
  'DR.WISUT', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'LIS3233',
  COALESCE((SELECT credits FROM courses WHERE code = 'LIS3233'), 3),
  'THE JAVA PROGRAMMING LANGUAGE FOR INFORMATION SCIENTISTS', NULL,
  'LIS', 'INFORMATION STUDIES', NULL,
  '[{"kind":"LEC.","text":"F 1330-1520","weekday":5,"start":"13:30","end":"15:20","room":"HUB1519"}]',
  'DR.WISUT', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'LIS3235',
  COALESCE((SELECT credits FROM courses WHERE code = 'LIS3235'), 3),
  'INFORMATION NETWORK SYSTEMS', NULL,
  'LIS', 'INFORMATION STUDIES', NULL,
  '[{"kind":"LEC.","text":"TH 1130-1320","weekday":4,"start":"11:30","end":"13:20","room":"HUB1511"}]',
  'DR.WISUT', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'LIS3240',
  COALESCE((SELECT credits FROM courses WHERE code = 'LIS3240'), 3),
  'SOFTWARE PACKAGES FOR INFORMATION SERVICES', NULL,
  'LIS', 'INFORMATION STUDIES', NULL,
  '[{"kind":"LEC.","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"HUB1517"}]',
  'DR.WISUT', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'PHI2104',
  COALESCE((SELECT credits FROM courses WHERE code = 'PHI2104'), 3),
  'BUDDHISM AND SOCIAL PROBLEMS', NULL,
  'PHI', 'PHILOSOPHY', NULL,
  '[{"kind":"","text":"TH 1530-1720","weekday":4,"start":"15:30","end":"17:20","room":"HUB1511"}]',
  'TRINUCH', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'PHI3102',
  COALESCE((SELECT credits FROM courses WHERE code = 'PHI3102'), 3),
  'THAI BUDDHISM', 'PHI3104',
  'PHI', 'PHILOSOPHY', 'สำหรับนักศึกษารหัส 61...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"HUB1511"}]',
  'NARIS', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'PHI3308',
  COALESCE((SELECT credits FROM courses WHERE code = 'PHI3308'), 3),
  'AMERICAN PHILOSOPHY', NULL,
  'PHI', 'PHILOSOPHY', NULL,
  '[{"kind":"","text":"TH 1130-1320","weekday":4,"start":"11:30","end":"13:20","room":"HUB1507"}]',
  'CHITCHANOK', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'PHI4102',
  COALESCE((SELECT credits FROM courses WHERE code = 'PHI4102'), 3),
  'CONTEMPORARY ISSUES OF BUDDHIST ETHICS', NULL,
  'PHI', 'PHILOSOPHY', 'สำหรับนักศึกษารหัส 61...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"TH 1330-1520","weekday":4,"start":"13:30","end":"15:20","room":"HUB1511"}]',
  'NARIS', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'PHI4105',
  COALESCE((SELECT credits FROM courses WHERE code = 'PHI4105'), 3),
  'BUDDHISM AND NATIONAL SECURITY', NULL,
  'PHI', 'PHILOSOPHY', 'สำหรับนักศึกษารหัส 61...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"ไม่มีบรรยาย","weekday":null,"start":null,"end":null,"room":""}]',
  'ASSOC.PROF.WIROJ', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'PHI4303',
  COALESCE((SELECT credits FROM courses WHERE code = 'PHI4303'), 3),
  'POSTMODERNISM AND HERMENEUTICS', 'PHI4306',
  'PHI', 'PHILOSOPHY', 'สำหรับนักศึกษารหัส 61...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"TH 1530-1720","weekday":4,"start":"15:30","end":"17:20","room":"HUB1517"}]',
  'PHATCHON', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'PHI4401',
  COALESCE((SELECT credits FROM courses WHERE code = 'PHI4401'), 3),
  'THE KING ''S PHILOSOPHY FOR SUFFICIENCY ECONOMY', NULL,
  'PHI', 'PHILOSOPHY', 'สำหรับนักศึกษารหัส 61...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"F 1130-1320","weekday":5,"start":"11:30","end":"13:20","room":"HUB1501"}]',
  'THAWEESAK', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'PHI4404',
  COALESCE((SELECT credits FROM courses WHERE code = 'PHI4404'), 3),
  'PHILOSOPHY OF LOVE', NULL,
  'PHI', 'PHILOSOPHY', 'สำหรับนักศึกษารหัส 61...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"TH 1130-1320","weekday":4,"start":"11:30","end":"13:20","room":"HUB1501"}]',
  'BENBANPOJ', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'RAM1126',
  COALESCE((SELECT credits FROM courses WHERE code = 'RAM1126'), 3),
  'SPANISH LANGUAGE AND CULTURE', NULL,
  'RAM', 'KNOWLEDGE AND MORALITY/GENERAL EDUCATION', NULL,
  '[{"kind":"","text":"TU 1110-1340","weekday":2,"start":"11:10","end":"13:40","room":"SK 1604"}]',
  'ASST.PROF.RATHAPORN, ASSOC.PROF.DR.PRAIRIN', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'SOC3074',
  COALESCE((SELECT credits FROM courses WHERE code = 'SOC3074'), 3),
  'SOCIOLOGY OF EDUCATION', NULL,
  'SOC', 'SOCIOLOGY', NULL,
  '[{"kind":"","text":"F 1130-1320","weekday":5,"start":"11:30","end":"13:20","room":"SWB505"}]',
  'SUPAKIT', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'SPN2112',
  COALESCE((SELECT credits FROM courses WHERE code = 'SPN2112'), 3),
  'SPANISH LISTENING COMPREHENSION 2', NULL,
  'SPN', 'SPANISH', NULL,
  '[{"kind":"","text":"F 1130-1320","weekday":5,"start":"11:30","end":"13:20","room":"HUB1305"}]',
  'ASST.PROF.DR.PRAIRIN', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'SPN3904',
  COALESCE((SELECT credits FROM courses WHERE code = 'SPN3904'), 3),
  'SPANISH MORPHOLOGY AND SYNTAX', NULL,
  'SPN', 'SPANISH', 'สำหรับนักศึกษารหัส 61...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"M 1330-1520","weekday":1,"start":"13:30","end":"15:20","room":"HUB1305"}]',
  'ASST.PROF.DR.PRAIRIN', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'ARA3303',
  COALESCE((SELECT credits FROM courses WHERE code = 'ARA3303'), 3),
  'ARABIC LANGUAGE FOR ISLAMIC STUDY', NULL,
  'ARA', 'ARABIC', 'สำหรับนักศึกษารหัส 65...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"M 0730-0920","weekday":1,"start":"07:30","end":"09:20","room":"SBB301"}]',
  'ASST.PROF.DR.SOMCHAI', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'ARA4202',
  COALESCE((SELECT credits FROM courses WHERE code = 'ARA4202'), 3),
  'DISTINGUISHED ARABIC AUTHORS', NULL,
  'ARA', 'ARABIC', 'สำหรับนักศึกษารหัส 65...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"ไม่มีบรรยาย","weekday":null,"start":null,"end":null,"room":""}]',
  'ASST.PROF.DR.SOMCHAI', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'CHI2102',
  COALESCE((SELECT credits FROM courses WHERE code = 'CHI2102'), 3),
  'CHINESE SENTENCE CONSTRUCTION', NULL,
  'CHI', 'CHINESE', NULL,
  '[{"kind":"","text":"TU 1330-1520","weekday":2,"start":"13:30","end":"15:20","room":"SWB507"}]',
  'PAKUL', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'CHI3112',
  COALESCE((SELECT credits FROM courses WHERE code = 'CHI3112'), 3),
  'READING CHINESE MEDIA', 'CHI3107',
  'CHI', 'CHINESE', NULL,
  '[{"kind":"","text":"TH 1330-1520","weekday":4,"start":"13:30","end":"15:20","room":"SWB501"}]',
  'DR.WEI', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'HIN1001',
  COALESCE((SELECT credits FROM courses WHERE code = 'HIN1001'), 3),
  'FUNDAMENTAL HINDI 1', NULL,
  'HIN', 'HINDI', NULL,
  '[{"kind":"","text":"ไม่มีบรรยาย","weekday":null,"start":null,"end":null,"room":""}]',
  'ASST.PROF.DR.PORNCHAI', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'JPN3202',
  COALESCE((SELECT credits FROM courses WHERE code = 'JPN3202'), 3),
  'JAPANESE SHORT STORIES', NULL,
  'JPN', 'JAPANESE', NULL,
  '[{"kind":"","text":"W 1130-1320","weekday":3,"start":"11:30","end":"13:20","room":"BPB302"}]',
  'WAKABAYASHI', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'JPN4306',
  COALESCE((SELECT credits FROM courses WHERE code = 'JPN4306'), 3),
  'TEACHING JAPANESE AS A FOREIGN LANGUAGE', NULL,
  'JPN', 'JAPANESE', NULL,
  '[{"kind":"","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"SBB306"}]',
  'WANNAWAI', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'MMR3201',
  COALESCE((SELECT credits FROM courses WHERE code = 'MMR3201'), 3),
  'MYANMAR LANGUAGE FOR TOUR, TOUR GUIDE AND HOTEL', NULL,
  'MMR', 'MYANMAR', 'สำหรับนักศึกษารหัส 61...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"F 0930-1120","weekday":5,"start":"09:30","end":"11:20","room":"SWB503"}]',
  'ADISORN', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'OLC2312',
  COALESCE((SELECT credits FROM courses WHERE code = 'OLC2312'), 3),
  'PRINCIPLE OF MYANMAR TRANSLATION', NULL,
  'OLC', 'ORIENTAL LANGUAGE AND CULTURES', 'สำหรับนักศึกษารหัส 65...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"M 0730-0920","weekday":1,"start":"07:30","end":"09:20","room":"SWB501"}]',
  'THUZA', NULL, NULL, 'คณะจัดสอบเอง', NULL
),
(
  '2/69', 'OLC3101',
  COALESCE((SELECT credits FROM courses WHERE code = 'OLC3101'), 3),
  'ARABIC DIALECTOLOGY', NULL,
  'OLC', 'ORIENTAL LANGUAGE AND CULTURES', 'สำหรับนักศึกษารหัส 65...เป็นต้นไปลงทะเบียนเรียน',
  '[{"kind":"","text":"ไม่มีบรรยาย","weekday":null,"start":null,"end":null,"room":""}]',
  'ASSOC.PROF.DR.DULYAWIT', NULL, NULL, 'คณะจัดสอบเอง', NULL
);

-- ENS4402 from Announcement 1 p.2 also uses faculty-arranged exam per p.5
UPDATE term_offerings
SET exam_note = 'คณะจัดสอบเอง'
WHERE term_id = '2/69' AND course_code = 'ENS4402' AND exam_date IS NULL AND exam_note IS NULL;

-- 3. Updated day/time/room in term_offerings
UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TU 0930-1120","weekday":2,"start":"09:30","end":"11:20","room":"SBB 311"}]'
WHERE term_id = '2/69' AND course_code = 'ANT2029';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TU 1330-1520","weekday":2,"start":"13:30","end":"15:20","room":"SBB 311"}]'
WHERE term_id = '2/69' AND course_code = 'ANT3027';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TU 0930-1120","weekday":2,"start":"09:30","end":"11:20","room":"SWB 603"}]'
WHERE term_id = '2/69' AND course_code = 'ANT4053';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"M 0930-1120","weekday":1,"start":"09:30","end":"11:20","room":"SWB 603"}]'
WHERE term_id = '2/69' AND course_code = 'CHI3110';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"M 1330-1520","weekday":1,"start":"13:30","end":"15:20","room":"SWB 701"}]'
WHERE term_id = '2/69' AND course_code = 'CHI3113';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"W 1330-1520","weekday":3,"start":"13:30","end":"15:20","room":"SBB 311"}]'
WHERE term_id = '2/69' AND course_code = 'FRE4412';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TH 1330-1520","weekday":4,"start":"13:30","end":"15:20","room":"SBB 201"}]'
WHERE term_id = '2/69' AND course_code = 'GER3503';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TH 1330-1520","weekday":4,"start":"13:30","end":"15:20","room":"SWB 703"}]'
WHERE term_id = '2/69' AND course_code = 'GER4302';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TH 1530-1720","weekday":4,"start":"15:30","end":"17:20","room":"HUB 2409"}]'
WHERE term_id = '2/69' AND course_code = 'HIS3300';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"W 1130-1320","weekday":3,"start":"11:30","end":"13:20","room":"SBB 311"}]'
WHERE term_id = '2/69' AND course_code = 'JPN3131';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"F 1530-1720","weekday":5,"start":"15:30","end":"17:20","room":"SWB 501"}]'
WHERE term_id = '2/69' AND course_code = 'KOR1001';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"F 1330-1520","weekday":5,"start":"13:30","end":"15:20","room":"SBB 301"}]'
WHERE term_id = '2/69' AND course_code = 'KOR1002';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"F 1130-1320","weekday":5,"start":"11:30","end":"13:20","room":"SBB 301"}]'
WHERE term_id = '2/69' AND course_code = 'KOR2001';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"F 0930-1120","weekday":5,"start":"09:30","end":"11:20","room":"SBB 301"}]'
WHERE term_id = '2/69' AND course_code = 'KOR2002';

UPDATE term_offerings
SET sessions = '[{"kind":"LEC.","text":"F 1530-1720","weekday":5,"start":"15:30","end":"17:20","room":"HUB 1517"}]'
WHERE term_id = '2/69' AND course_code = 'LIS3122';

UPDATE term_offerings
SET sessions = '[{"kind":"LEC.","text":"TU 0930-1120","weekday":2,"start":"09:30","end":"11:20","room":"HUB 1519"}]'
WHERE term_id = '2/69' AND course_code = 'LIS3263';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"W 0930-1120","weekday":3,"start":"09:30","end":"11:20","room":"SBB 308"}]'
WHERE term_id = '2/69' AND course_code = 'MAL2002';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"M 0930-1120","weekday":1,"start":"09:30","end":"11:20","room":"HUB 1303"}]'
WHERE term_id = '2/69' AND course_code = 'MMR2101';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TH 1530-1720","weekday":4,"start":"15:30","end":"17:20","room":"SWB 502"}]'
WHERE term_id = '2/69' AND course_code = 'OLC2113';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"M 1130-1320","weekday":1,"start":"11:30","end":"13:20","room":"HUB 1507"}]'
WHERE term_id = '2/69' AND course_code = 'PHI3106';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"M 0930-1120","weekday":1,"start":"09:30","end":"11:20","room":"SBB 311"}]'
WHERE term_id = '2/69' AND course_code = 'RUS2011';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"SBB 311"}]'
WHERE term_id = '2/69' AND course_code = 'RUS3107';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TH 0730-0920","weekday":4,"start":"07:30","end":"09:20","room":"HUB 1507"}]'
WHERE term_id = '2/69' AND course_code = 'SOC2044';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"W 1130-1320","weekday":3,"start":"11:30","end":"13:20","room":"SWB 507"}]'
WHERE term_id = '2/69' AND course_code = 'SPN3141';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"M 1130-1320","weekday":1,"start":"11:30","end":"13:20","room":"SWB 603"}]'
WHERE term_id = '2/69' AND course_code = 'THA1003';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"M 1130-1320","weekday":1,"start":"11:30","end":"13:20","room":"SWB 502"}]'
WHERE term_id = '2/69' AND course_code = 'THA2102';

UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"SWB 603"}]'
WHERE term_id = '2/69' AND course_code = 'THA3110';

-- 4. Updated instructors in term_offerings
UPDATE term_offerings SET teachers = 'VAJRADHARA' WHERE term_id = '2/69' AND course_code = 'BDS4305';
UPDATE term_offerings SET teachers = 'ASST.PROF.DR.SIRIKAMOL' WHERE term_id = '2/69' AND course_code = 'CHI1002';
UPDATE term_offerings SET teachers = 'YAN YAN ZHENG' WHERE term_id = '2/69' AND course_code = 'CHI2301';
UPDATE term_offerings SET teachers = 'ASSOC.PROF.SAOVAPAK' WHERE term_id = '2/69' AND course_code = 'CHI2510';
UPDATE term_offerings SET teachers = 'YAN YAN ZHENG' WHERE term_id = '2/69' AND course_code = 'CHI2512';
UPDATE term_offerings SET teachers = 'DR.WEI' WHERE term_id = '2/69' AND course_code = 'CHI3104';
UPDATE term_offerings SET teachers = 'DR.WEI' WHERE term_id = '2/69' AND course_code = 'CHI4402';
UPDATE term_offerings SET teachers = 'BADHAMA' WHERE term_id = '2/69' AND course_code = 'HIS2202';
UPDATE term_offerings SET teachers = 'BADHAMA' WHERE term_id = '2/69' AND course_code = 'HIS4005';
UPDATE term_offerings SET teachers = 'WANNAWAI' WHERE term_id = '2/69' AND course_code = 'JPN3201';
UPDATE term_offerings SET teachers = 'WANNAWAI' WHERE term_id = '2/69' AND course_code = 'JPN4303';
UPDATE term_offerings SET teachers = 'ASST.PROF.DR.PATTHIDA, ASSOC.PROF.DR.SIRISIRA, STAFF' WHERE term_id = '2/69' AND course_code = 'OLC4435';
UPDATE term_offerings SET teachers = 'VAJRADHARA' WHERE term_id = '2/69' AND course_code = 'PHI4103';
UPDATE term_offerings SET teachers = 'ASST.PROF.DR.PRAIRIN, MARIA' WHERE term_id = '2/69' AND course_code = 'SPN2012';
UPDATE term_offerings SET teachers = 'DR.CRISTINA G.' WHERE term_id = '2/69' AND course_code = 'SPN3141';
UPDATE term_offerings SET teachers = 'ASST.PROF.RATHAPORN' WHERE term_id = '2/69' AND course_code = 'SPN3701';

-- 5. Updated exam arrangement (OLC2112 changed to faculty-arranged)
UPDATE term_offerings
SET exam_date = NULL,
    exam_slot = NULL,
    exam_note = 'คณะจัดสอบเอง'
WHERE term_id = '2/69' AND course_code = 'OLC2112';

DELETE FROM exams
WHERE term_id = '2/69' AND course_code = 'OLC2112';

-- 6. Rebuild class_sessions for all added and updated courses in 2/69
DELETE FROM class_sessions
WHERE term_id = '2/69'
  AND course_code IN (
    'BDS2304', 'BDS4101', 'BDS4103', 'BDS4202', 'GRK2301', 'GRK4301', 'HIS3500',
    'LIS3232', 'LIS3233', 'LIS3235', 'LIS3240', 'PHI2104', 'PHI3102', 'PHI3308',
    'PHI4102', 'PHI4105', 'PHI4303', 'PHI4401', 'PHI4404', 'RAM1126', 'SOC3074',
    'SPN2112', 'SPN3904', 'ARA3303', 'ARA4202', 'CHI2102', 'CHI3112', 'HIN1001',
    'JPN3202', 'JPN4306', 'MMR3201', 'OLC2312', 'OLC3101',
    'ANT2029', 'ANT3027', 'ANT4053', 'CHI3110', 'CHI3113', 'FRE4412', 'GER3503',
    'GER4302', 'HIS3300', 'JPN3131', 'KOR1001', 'KOR1002', 'KOR2001', 'KOR2002',
    'LIS3122', 'LIS3263', 'MAL2002', 'MMR2101', 'OLC2113', 'PHI3106', 'RUS2011',
    'RUS3107', 'SOC2044', 'SPN3141', 'THA1003', 'THA2102', 'THA3110',
    'BDS4305', 'CHI1002', 'CHI2301', 'CHI2510', 'CHI2512', 'CHI3104', 'CHI4402',
    'HIS2202', 'HIS4005', 'JPN3201', 'JPN4303', 'OLC4435', 'PHI4103', 'SPN2012',
    'SPN3701'
  );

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
  AND o.course_code IN (
    'BDS2304', 'BDS4101', 'BDS4103', 'BDS4202', 'GRK2301', 'GRK4301', 'HIS3500',
    'LIS3232', 'LIS3233', 'LIS3235', 'LIS3240', 'PHI2104', 'PHI3102', 'PHI3308',
    'PHI4102', 'PHI4105', 'PHI4303', 'PHI4401', 'PHI4404', 'RAM1126', 'SOC3074',
    'SPN2112', 'SPN3904', 'ARA3303', 'ARA4202', 'CHI2102', 'CHI3112', 'HIN1001',
    'JPN3202', 'JPN4306', 'MMR3201', 'OLC2312', 'OLC3101',
    'ANT2029', 'ANT3027', 'ANT4053', 'CHI3110', 'CHI3113', 'FRE4412', 'GER3503',
    'GER4302', 'HIS3300', 'JPN3131', 'KOR1001', 'KOR1002', 'KOR2001', 'KOR2002',
    'LIS3122', 'LIS3263', 'MAL2002', 'MMR2101', 'OLC2113', 'PHI3106', 'RUS2011',
    'RUS3107', 'SOC2044', 'SPN3141', 'THA1003', 'THA2102', 'THA3110',
    'BDS4305', 'CHI1002', 'CHI2301', 'CHI2510', 'CHI2512', 'CHI3104', 'CHI4402',
    'HIS2202', 'HIS4005', 'JPN3201', 'JPN4303', 'OLC4435', 'PHI4103', 'SPN2012',
    'SPN3701'
  )
  AND o.course_code IN (SELECT code FROM courses)
  AND json_extract(s.value, '$.weekday') IS NOT NULL
ORDER BY o.course_code, s.key;
