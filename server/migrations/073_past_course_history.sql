-- A historical pass may have an academic term even when no old timetable is loaded.
-- Existing undated passes and their grades remain untouched.
ALTER TABLE passed_courses ADD COLUMN term_id TEXT
  CHECK (term_id IS NULL OR term_id GLOB '[12S]/[0-9][0-9]');

-- Results are a student's record, not a child of our incomplete timetable archive.
-- Keep every existing attempt and its owner/course constraints; no calendar is invented.
CREATE TABLE enrollments_history (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_code TEXT NOT NULL REFERENCES courses(code),
  term_id     TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'PLANNED' CHECK (status IN
                ('PLANNED','ENROLLED','PASSED','FAILED','WITHDRAWN')),
  grade       TEXT,
  PRIMARY KEY (user_id, course_code, term_id)
);
INSERT INTO enrollments_history (user_id, course_code, term_id, status, grade)
  SELECT user_id, course_code, term_id, status, grade FROM enrollments;
DROP TABLE enrollments;
ALTER TABLE enrollments_history RENAME TO enrollments;
CREATE INDEX idx_enrollments_user ON enrollments(user_id);
