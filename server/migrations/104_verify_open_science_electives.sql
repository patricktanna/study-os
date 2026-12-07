-- Active non-cohort-restricted RU Science service courses offered in 2/2569 (MR30 pp. 7, 32, 158)
-- for non-Science students (already explicitly excluded by Science curricula free-elective filters).
-- Promoting catalogue_only = 0 allows completed/planned courses like BIO1001 to count as Free Electives
-- for Humanities, Law, PolSci, BBA, etc., without widening cohort-restricted 62-64 legacy courses.
UPDATE courses SET catalogue_only = 0 WHERE code IN ('BIO1001', 'CMS1004', 'SCI1001');
UPDATE courses
SET catalogue_only = 0,
    name_th = CASE WHEN name_th = '' THEN 'วิทยาศาสตร์พื้นฐาน' ELSE name_th END
WHERE code = 'SCI1003';
