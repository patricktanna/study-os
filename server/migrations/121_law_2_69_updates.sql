-- Official Faculty of Law (คณะนิติศาสตร์ มหาวิทยาลัยรามคำแหง)
-- schedule changes for Term 2/2569 (ประกาศเปลี่ยนแปลงการบรรยาย ภาค 2 ปีการศึกษา 2569):
--   Updated day/time/room across 26 course/section rows (both new and old course codes):
--     1.  LAW1104 / LAW1004:        TU 0730-0920 LOB 2401 -> TU 1330-1520 LOB 2401
--     2.  LAW2104 / LAW2004 SEC. 1: TH 1130-1320 KLB 301  -> TH 1130-1320 LOB 2201
--     3.  LAW2106 / LAW2006 SEC. 1: M  1130-1320 KLB 501  -> TH 0930-1120 LOB 2302
--     4.  LAW2108 / LAW2008 SEC. 2: M  0730-0920 KLB 201  -> TH 1330-1520 LOB 2404
--     5.  LAW2113 / LAW2013 SEC. 1: TH 1130-1320 VPB 501  -> W  1130-1320 LOB 2201
--     6.  LAW3103 / LAW3003 SEC. 1: M  1530-1720 VKB 401  -> W  0930-1120 LOB 2401
--     7.  LAW3104 / LAW3004 SEC. 1: TU 0730-0920 VKB 401  -> TH 1330-1520 LOB 2406
--     8.  LAW3105 / LAW3005 SEC. 1: M  1330-1520 KLB 201  -> M  1330-1520 LOB 2201
--     9.  LAW3105 / LAW3005 SEC. 2: TU 1530-1720 VPB 301  -> TU 1330-1520 LOB 2301
--     10. LAW3106 / LAW3006 SEC. 1: TU 1330-1520 KLB 401  -> TU 1130-1320 LOB 2301
--     11. LAW3106 / LAW3006 SEC. 2: W  0930-1120 KLB 301  -> W  0930-1120 LOB 2405
--     12. LAW3107 / LAW3007 SEC. 2: W  1130-1320 KLB 401  -> W  1130-1320 LOB 2401
--     13. LAW3108 / LAW3008 SEC. 1: TU 0930-1120 VKB 301  -> TU 0930-1120 LOB 2201
--     14. LAW3117 / LAW3066 SEC. 2: M  0730-0920 KLB 401  -> TH 0930-1120 LOB 2313
--     15. LAW4101 / LAW4001 SEC. 2: TU 0730-0920 KLB 301  -> TH 1530-1720 LOB 2201
--     16. LAW4105 / LAW4005 SEC. 2: TH 1130-1320 KLB 401  -> TU 0930-1120 LOB 2313
--     17. LAW4106 / LAW4006 SEC. 1: TH 1330-1520 VKB 501  -> TH 1130-1320 LOB 2302
--     18. LAW4106 / LAW4006 SEC. 2: TH 0930-1120 VPB 201  -> TH 1130-1320 LOB 2310
--     19. LAW4107 / LAW4007 SEC. 1: TH 1130-1320 VKB 401  -> TH 1130-1320 LOB 2301
--     20. LAW4107 / LAW4007 SEC. 2: TU 0730-0920 KLB 401  -> TH 1330-1520 VKB 301
--     21. LAW4110 / LAW4010 SEC. 2: M  0930-1120 VPB 401  -> M  0930-1120 LOB 2401
--     22. LAW4146 / LAW4046:        M  1130-1320 LOB 2406 -> TU 1130-1320 LOB 2406
--     23. LAW4164 / LAW4064:        TU 1530-1720 LOB 2405 -> M  1330-1520 LOB 2305
--     24. LAW4174 / LAW4074:        W  1330-1520 LOB 2406 -> TH 0930-1120 LOB 2306
--     25. LAW4188:                  TH 1330-1520 LOB 2401 -> TH 0930-1120 LOB 2305
--     26. LAW4196:                  M  1530-1720 LOB 2313 -> TH 0930-1120 LOB 2406

-- 1. Update term_offerings.sessions for Term 2/69 (preserving any unmodified sections)

-- 1. LAW1104 / LAW1004
UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TU 1330-1520","weekday":2,"start":"13:30","end":"15:20","room":"LOB 2401"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW1104', 'LAW1004');

-- 2. LAW2104 / LAW2004 (SEC. 1 updated; SEC. 2 unchanged)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"TH 1130-1320","weekday":4,"start":"11:30","end":"13:20","room":"LOB 2201"},{"kind":"SEC. 2","text":"W 1130-1320","weekday":3,"start":"11:30","end":"13:20","room":"VPB 501"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW2104', 'LAW2004');

-- 3. LAW2106 / LAW2006 (SEC. 1 updated; SEC. 2 unchanged)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"LOB 2302"},{"kind":"SEC. 2","text":"M 0930-1120","weekday":1,"start":"09:30","end":"11:20","room":"KLB 501"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW2106', 'LAW2006');

-- 4. LAW2108 / LAW2008 (SEC. 1 unchanged; SEC. 2 updated)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"W 1330-1520","weekday":3,"start":"13:30","end":"15:20","room":"VKB 301"},{"kind":"SEC. 2","text":"TH 1330-1520","weekday":4,"start":"13:30","end":"15:20","room":"LOB 2404"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW2108', 'LAW2008');

-- 5. LAW2113 / LAW2013 (SEC. 1 updated; SEC. 2 unchanged)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"W 1130-1320","weekday":3,"start":"11:30","end":"13:20","room":"LOB 2201"},{"kind":"SEC. 2","text":"M 1530-1720","weekday":1,"start":"15:30","end":"17:20","room":"VPB 301"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW2113', 'LAW2013');

-- 6. LAW3103 / LAW3003 (SEC. 1 updated; SEC. 2 unchanged)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"W 0930-1120","weekday":3,"start":"09:30","end":"11:20","room":"LOB 2401"},{"kind":"SEC. 2","text":"M 0930-1120","weekday":1,"start":"09:30","end":"11:20","room":"KLB 201"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW3103', 'LAW3003');

-- 7. LAW3104 / LAW3004 (SEC. 1 updated; SEC. 2 unchanged)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"TH 1330-1520","weekday":4,"start":"13:30","end":"15:20","room":"LOB 2406"},{"kind":"SEC. 2","text":"TH 1130-1320","weekday":4,"start":"11:30","end":"13:20","room":"VPB 301"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW3104', 'LAW3004');

-- 8 & 9. LAW3105 / LAW3005 (SEC. 1 & SEC. 2 updated)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"M 1330-1520","weekday":1,"start":"13:30","end":"15:20","room":"LOB 2201"},{"kind":"SEC. 2","text":"TU 1330-1520","weekday":2,"start":"13:30","end":"15:20","room":"LOB 2301"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW3105', 'LAW3005');

-- 10 & 11. LAW3106 / LAW3006 (SEC. 1 & SEC. 2 updated)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"TU 1130-1320","weekday":2,"start":"11:30","end":"13:20","room":"LOB 2301"},{"kind":"SEC. 2","text":"W 0930-1120","weekday":3,"start":"09:30","end":"11:20","room":"LOB 2405"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW3106', 'LAW3006');

-- 12. LAW3107 / LAW3007 (SEC. 1 unchanged; SEC. 2 updated)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"W 1330-1520","weekday":3,"start":"13:30","end":"15:20","room":"KLB 401"},{"kind":"SEC. 2","text":"W 1130-1320","weekday":3,"start":"11:30","end":"13:20","room":"LOB 2401"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW3107', 'LAW3007');

-- 13. LAW3108 / LAW3008 (SEC. 1 updated; SEC. 2 unchanged)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"TU 0930-1120","weekday":2,"start":"09:30","end":"11:20","room":"LOB 2201"},{"kind":"SEC. 2","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"VKB 401"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW3108', 'LAW3008');

-- 14. LAW3117 / LAW3066 (SEC. 1 unchanged; SEC. 2 updated)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"TU 1330-1520","weekday":2,"start":"13:30","end":"15:20","room":"KLB 201"},{"kind":"SEC. 2","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"LOB 2313"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW3117', 'LAW3066');

-- 15. LAW4101 / LAW4001 (SEC. 1 unchanged; SEC. 2 updated)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"W 1330-1520","weekday":3,"start":"13:30","end":"15:20","room":"VPB 401"},{"kind":"SEC. 2","text":"TH 1530-1720","weekday":4,"start":"15:30","end":"17:20","room":"LOB 2201"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW4101', 'LAW4001');

-- 16. LAW4105 / LAW4005 (SEC. 1 unchanged; SEC. 2 updated)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"M 1330-1520","weekday":1,"start":"13:30","end":"15:20","room":"VKB 301"},{"kind":"SEC. 2","text":"TU 0930-1120","weekday":2,"start":"09:30","end":"11:20","room":"LOB 2313"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW4105', 'LAW4005');

-- 17 & 18. LAW4106 / LAW4006 (SEC. 1 & SEC. 2 updated)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"TH 1130-1320","weekday":4,"start":"11:30","end":"13:20","room":"LOB 2302"},{"kind":"SEC. 2","text":"TH 1130-1320","weekday":4,"start":"11:30","end":"13:20","room":"LOB 2310"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW4106', 'LAW4006');

-- 19 & 20. LAW4107 / LAW4007 (SEC. 1 & SEC. 2 updated)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"TH 1130-1320","weekday":4,"start":"11:30","end":"13:20","room":"LOB 2301"},{"kind":"SEC. 2","text":"TH 1330-1520","weekday":4,"start":"13:30","end":"15:20","room":"VKB 301"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW4107', 'LAW4007');

-- 21. LAW4110 / LAW4010 (SEC. 1 unchanged; SEC. 2 updated)
UPDATE term_offerings
SET sessions = '[{"kind":"SEC. 1","text":"S 0930-1120","weekday":6,"start":"09:30","end":"11:20","room":"VKB 501"},{"kind":"SEC. 2","text":"M 0930-1120","weekday":1,"start":"09:30","end":"11:20","room":"LOB 2401"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW4110', 'LAW4010');

-- 22. LAW4146 / LAW4046
UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TU 1130-1320","weekday":2,"start":"11:30","end":"13:20","room":"LOB 2406"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW4146', 'LAW4046');

-- 23. LAW4164 / LAW4064
UPDATE term_offerings
SET sessions = '[{"kind":"","text":"M 1330-1520","weekday":1,"start":"13:30","end":"15:20","room":"LOB 2305"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW4164', 'LAW4064');

-- 24. LAW4174 / LAW4074
UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"LOB 2306"}]'
WHERE term_id = '2/69' AND course_code IN ('LAW4174', 'LAW4074');

-- 25. LAW4188
UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"LOB 2305"}]'
WHERE term_id = '2/69' AND course_code = 'LAW4188';

-- 26. LAW4196
UPDATE term_offerings
SET sessions = '[{"kind":"","text":"TH 0930-1120","weekday":4,"start":"09:30","end":"11:20","room":"LOB 2406"}]'
WHERE term_id = '2/69' AND course_code = 'LAW4196';

-- 2. Rebuild class_sessions for all 42 updated Law courses in Term 2/69
DELETE FROM class_sessions
WHERE term_id = '2/69'
  AND course_code IN (
    'LAW1104', 'LAW1004',
    'LAW2104', 'LAW2004',
    'LAW2106', 'LAW2006',
    'LAW2108', 'LAW2008',
    'LAW2113', 'LAW2013',
    'LAW3103', 'LAW3003',
    'LAW3104', 'LAW3004',
    'LAW3105', 'LAW3005',
    'LAW3106', 'LAW3006',
    'LAW3107', 'LAW3007',
    'LAW3108', 'LAW3008',
    'LAW3117', 'LAW3066',
    'LAW4101', 'LAW4001',
    'LAW4105', 'LAW4005',
    'LAW4106', 'LAW4006',
    'LAW4107', 'LAW4007',
    'LAW4110', 'LAW4010',
    'LAW4146', 'LAW4046',
    'LAW4164', 'LAW4064',
    'LAW4174', 'LAW4074',
    'LAW4188',
    'LAW4196'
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
    'LAW1104', 'LAW1004',
    'LAW2104', 'LAW2004',
    'LAW2106', 'LAW2006',
    'LAW2108', 'LAW2008',
    'LAW2113', 'LAW2013',
    'LAW3103', 'LAW3003',
    'LAW3104', 'LAW3004',
    'LAW3105', 'LAW3005',
    'LAW3106', 'LAW3006',
    'LAW3107', 'LAW3007',
    'LAW3108', 'LAW3008',
    'LAW3117', 'LAW3066',
    'LAW4101', 'LAW4001',
    'LAW4105', 'LAW4005',
    'LAW4106', 'LAW4006',
    'LAW4107', 'LAW4007',
    'LAW4110', 'LAW4010',
    'LAW4146', 'LAW4046',
    'LAW4164', 'LAW4064',
    'LAW4174', 'LAW4074',
    'LAW4188',
    'LAW4196'
  )
  AND o.course_code IN (SELECT code FROM courses)
  AND json_extract(s.value, '$.weekday') IS NOT NULL
ORDER BY o.course_code, s.key;
