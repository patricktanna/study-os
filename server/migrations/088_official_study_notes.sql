-- Document-derived study notes are separate from recorded lectures and student uploads.
CREATE TABLE official_study_notes (
  course_code TEXT PRIMARY KEY,
  source_url TEXT NOT NULL,
  source_title TEXT NOT NULL,
  source_sha256 TEXT NOT NULL,
  edition_note TEXT NOT NULL,
  page_count INTEGER NOT NULL CHECK(page_count > 0),
  sections_json TEXT NOT NULL CHECK(json_valid(sections_json)),
  reviewed_at TEXT NOT NULL
);
