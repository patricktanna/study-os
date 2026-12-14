-- Restore verified official Thai title for pre-2565 university-wide course SOC1003
-- while keeping catalogue_only = 1 globally so 2565+ cohorts never get it suggested unpassed.
UPDATE courses
SET name_th = 'สังคมวิทยาและมานุษยวิทยาเบื้องต้น'
WHERE code = 'SOC1003' AND COALESCE(name_th, '') = '';
