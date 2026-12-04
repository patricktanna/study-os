-- Checked degree rules live separately from legacy BBA course memberships.
-- Existing profiles and completed courses are preserved.
ALTER TABLE programs ADD COLUMN campus TEXT NOT NULL DEFAULT 'central' CHECK (campus IN ('central','regional'));
ALTER TABLE user_profiles ADD COLUMN curriculum_track TEXT;
ALTER TABLE user_profiles ADD COLUMN curriculum_selections TEXT NOT NULL DEFAULT '{}';
ALTER TABLE user_profiles ADD COLUMN curriculum_approvals TEXT NOT NULL DEFAULT '[]';
ALTER TABLE user_profiles ADD COLUMN curriculum_preferences TEXT NOT NULL DEFAULT '[]';
CREATE TABLE curriculum_programs (
 program_id TEXT PRIMARY KEY REFERENCES programs(id),
 definition_json TEXT NOT NULL CHECK (json_valid(definition_json))
);
CREATE TABLE curriculum_minors (
 id TEXT PRIMARY KEY,
 definition_json TEXT NOT NULL CHECK (json_valid(definition_json))
);
CREATE TABLE curriculum_global_rules (
 id TEXT PRIMARY KEY,
 definition_json TEXT NOT NULL CHECK (json_valid(definition_json))
);
CREATE TABLE regional_term_offerings (
 term_id TEXT NOT NULL,
 course_code TEXT NOT NULL,
 credits INTEGER,
 name_en TEXT,
 notes TEXT,
 sessions TEXT NOT NULL DEFAULT '[]',
 teachers TEXT,
 exam_date TEXT,
 exam_slot TEXT,
 exam_note TEXT,
 exam_start TEXT,
 exam_end TEXT,
 source_page INTEGER,
 PRIMARY KEY (term_id, course_code)
);
CREATE TABLE regional_terms (
 term_id TEXT PRIMARY KEY,
 start_date TEXT,
 lecture_status TEXT NOT NULL,
 source_url TEXT NOT NULL
);
