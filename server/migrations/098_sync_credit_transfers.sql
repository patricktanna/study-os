-- Backfill passed_courses for any approved credit_transfers rows that drifted out of sync
-- (e.g. when a student edited Passed Courses before transferred courses were protected).
INSERT OR IGNORE INTO passed_courses (user_id, course_code, term_id, grade)
SELECT t.user_id, t.course_code, t.approved_term_id,
       CASE WHEN t.counts_in_gpa = 1 THEN t.grade ELSE NULL END
FROM credit_transfers t
WHERE NOT EXISTS (
  SELECT 1 FROM enrollments e
  WHERE e.user_id = t.user_id AND e.course_code = t.course_code AND e.status = 'PASSED'
);
