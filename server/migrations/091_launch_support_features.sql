-- Migration 091: Launch support features (7 December 2026)
-- 1. Selectable Psychology programme (Counseling / I&O, Faculty of Education, central campus, 138 cr.)
--    while full curriculum verification awaits official resolution of PSY4299/PSY4298 and I/O electives.
-- 2. Dedicated retake exam tracking (separate cycle, original term, user-confirmed date, result).
-- 3. Dedicated credit transfer records (external vs internal, explicit GPA inclusion per RU rule 8.6)
--    and category-level / block credit exemptions.

INSERT OR IGNORE INTO programs (id, faculty_id, code, name_th, name_en, degree, total_credits, campus)
VALUES (
  'central-education-psychology',
  'fac-edu',
  'EDU-PSY',
  'จิตวิทยา (จิตวิทยาการปรึกษา / จิตวิทยาอุตสาหกรรมและองค์การ)',
  'Psychology (Counseling / Industrial & Organizational)',
  'วท.บ.',
  138,
  'central'
);

CREATE TABLE IF NOT EXISTS retake_exams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_code TEXT NOT NULL REFERENCES courses(code),
  original_term_id TEXT NOT NULL,
  retake_cycle TEXT NOT NULL,
  campus TEXT NOT NULL DEFAULT 'central' CHECK (campus IN ('central', 'regional')),
  exam_date TEXT,
  start_time TEXT,
  end_time TEXT,
  seat TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PASSED', 'FAILED')),
  grade TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, course_code, original_term_id, retake_cycle)
);
CREATE INDEX IF NOT EXISTS idx_retake_exams_user ON retake_exams(user_id, status, exam_date);

CREATE TABLE IF NOT EXISTS credit_transfers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_code TEXT NOT NULL REFERENCES courses(code),
  source_institution TEXT,
  source_course_code TEXT,
  transfer_type TEXT NOT NULL DEFAULT 'external' CHECK (transfer_type IN ('external', 'internal')),
  counts_in_gpa INTEGER NOT NULL DEFAULT 0 CHECK (counts_in_gpa IN (0, 1)),
  grade TEXT,
  approved_term_id TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, course_code)
);
CREATE INDEX IF NOT EXISTS idx_credit_transfers_user ON credit_transfers(user_id, course_code);

CREATE TABLE IF NOT EXISTS credit_exemptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('GE', 'CORE', 'PROFESSIONAL', 'MAJOR_REQ', 'MAJOR_ELEC', 'MINOR', 'FACULTY_ELEC', 'FREE')),
  credits INTEGER NOT NULL CHECK (credits > 0 AND credits <= 150),
  source_institution TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_credit_exemptions_user ON credit_exemptions(user_id, category);
