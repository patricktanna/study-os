-- "Report this AI result" (store launch). What she reported, for the owner to look at: the AI text
-- she saw, why, and her optional comment. Hers: Reset and Delete account remove it, her copy of
-- her data includes it. Deleted when the owner closes it, and after 180 days (aiReports.ts).
CREATE TABLE IF NOT EXISTS ai_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN (
    'note_summary', 'note_reading', 'quiz_question', 'quiz_marking', 'course_summary',
    'chapter_suggestion', 'document_reading', 'lecture_summary', 'lecture_notes', 'ink_reading',
    'lecture_quiz', 'mock_question'
  )),
  reason TEXT NOT NULL CHECK (reason IN ('wrong', 'harmful', 'other')),
  excerpt TEXT NOT NULL CHECK (length(excerpt) BETWEEN 1 AND 2000),
  comment TEXT CHECK (comment IS NULL OR length(comment) <= 1000),
  ref TEXT CHECK (ref IS NULL OR length(ref) <= 100),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_reports_user ON ai_reports(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_reports_created ON ai_reports(created_at);
