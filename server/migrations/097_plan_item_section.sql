-- Allow students to choose a specific section (e.g. 'SEC. 1', 'SEC. 2') for multi-section courses.
-- NULL means no section chosen yet (all sections remain visible until selected).
ALTER TABLE plan_items ADD COLUMN section TEXT;
