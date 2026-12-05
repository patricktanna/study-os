-- Personal ceilings for individual terms. These are planning preferences, not
-- registrations: changing one never edits earned results or chosen courses.
ALTER TABLE user_profiles ADD COLUMN trail_term_limits TEXT NOT NULL DEFAULT '{}';
