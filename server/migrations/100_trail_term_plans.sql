-- Saved per-term future course selections on the student's trail (JSON map: { "S/69": ["LAW2001", ...] }).
-- Kept separate from plan_items (which tracks actual current/past registrations, timetable, exams, and term checks).
ALTER TABLE user_profiles ADD COLUMN trail_term_plans TEXT NOT NULL DEFAULT '{}';
