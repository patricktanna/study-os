-- Migration 127: Restore verified official Thai titles for pre-2565 GE courses
-- (so Thai search in FutureTermPicker finds PHI1000, PHI1003, THA1001, THA1002, etc.)
-- and promote active non-cohort-restricted university-wide MR30 2/2569 open electives
-- (ECO1003, HED1101, RAM1216, RAM1304, RAM1314) to catalogue_only = 0 so they appear
-- in FREE electives across both curriculumState and legacy BBA FutureTermPicker.
-- Cohort-restricted 62-64 courses (PHI1000, PHI1001, PHI1002, PHI1003, MCS1150, THA1001-1003)
-- remain catalogue_only = 1 globally and are scoped to pre-2565 cohorts.

UPDATE courses SET name_th = 'หลักการดำรงชีวิตในสังคม' WHERE code = 'PHI1000' AND COALESCE(name_th, '') = '';
UPDATE courses SET name_th = 'วัฒนธรรมและศาสนา' WHERE code = 'PHI1001' AND COALESCE(name_th, '') = '';
UPDATE courses SET name_th = 'ปรัชญาเบื้องต้น' WHERE code = 'PHI1003' AND COALESCE(name_th, '') = '';
UPDATE courses SET name_th = 'ลักษณะและการใช้ภาษาไทย' WHERE code = 'THA1001' AND COALESCE(name_th, '') = '';
UPDATE courses SET name_th = 'ความรู้ทั่วไปทางวรรณคดีไทย' WHERE code = 'THA1002' AND COALESCE(name_th, '') = '';
UPDATE courses SET name_th = 'การสร้างเสริมสุขภาพเพื่อชีวิต' WHERE code = 'HED1101' AND COALESCE(name_th, '') = '';
UPDATE courses SET name_th = 'ภาพยนตร์เบื้องต้น' WHERE code = 'MCS1460' AND COALESCE(name_th, '') = '';

UPDATE courses SET catalogue_only = 0 WHERE code IN ('ECO1003', 'HED1101', 'RAM1216', 'RAM1304', 'RAM1314');
