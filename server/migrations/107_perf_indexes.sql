-- Composite and lookup indexes for high-traffic queries on studyos.db.
CREATE INDEX IF NOT EXISTS idx_course_lectures_transcript
  ON course_lectures (shared_transcript_id);

CREATE INDEX IF NOT EXISTS idx_plan_items_user_term
  ON plan_items (user_id, term_id);

CREATE INDEX IF NOT EXISTS idx_chapters_user_course
  ON chapters (user_id, course_code);

CREATE INDEX IF NOT EXISTS idx_class_sessions_term_course
  ON class_sessions (term_id, course_code);

CREATE INDEX IF NOT EXISTS idx_exams_term_course
  ON exams (term_id, course_code);
