-- Active non-cohort-restricted MR30 2/2569 course PSY1001 (จิตวิทยาทั่วไป / General Psychology, 3 cr, MR30 p. 148)
-- is open university-wide (also offered in summer S/67 and e-Testing 2/69), whereas central-education-psychology
-- uses PSY1002 as its intro major course.
-- Promoting catalogue_only = 0 allows completed/planned PSY1001 to count as a Free Elective across
-- BBA, Law, PolSci, Humanities, etc., without widening cohort-restricted 62-64 legacy courses like MCS1150.
UPDATE courses SET catalogue_only = 0 WHERE code = 'PSY1001';
