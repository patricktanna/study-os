-- Current enrollment does not require a verified degree curriculum. Source: the complete
-- official MR30 record already imported by 032/033, NOT old-code equivalence guesses.
-- English titles are kept verbatim where no verified Thai title exists. Existing names,
-- credits, schedules and exams are never replaced. Catalogue-only courses cannot silently
-- enter the open-ended pools of an already verified degree.
ALTER TABLE courses ADD COLUMN catalogue_only INTEGER NOT NULL DEFAULT 0 CHECK (catalogue_only IN (0,1));
INSERT INTO courses(code,name_th,name_en,credits,category,difficulty,notes,catalogue_only)
SELECT o.course_code,o.name_en,o.name_en,o.credits,'FREE',2,
  'Official English title and credits: MR30 2/2569, PDF page ' || o.source_page || '. Thai title not yet verified.',1
FROM term_offerings o
WHERE o.term_id='2/69' AND NOT EXISTS(SELECT 1 FROM courses c WHERE c.code=o.course_code);

-- Materialize only the newly catalogued courses. Every existing exam row and
-- lecture session retains its exact values and ID.
INSERT INTO class_sessions(course_code,term_id,weekday,start_time,end_time,room,instructor,kind)
SELECT o.course_code,o.term_id,json_extract(s.value,'$.weekday'),json_extract(s.value,'$.start'),json_extract(s.value,'$.end'),
  NULLIF(json_extract(s.value,'$.room'),''),o.teachers,NULLIF(json_extract(s.value,'$.kind'),'')
FROM term_offerings o JOIN courses c ON c.code=o.course_code, json_each(o.sessions) s
WHERE o.term_id='2/69' AND c.catalogue_only=1 AND json_extract(s.value,'$.weekday') IS NOT NULL
  AND NOT EXISTS(SELECT 1 FROM class_sessions old WHERE old.course_code=o.course_code AND old.term_id=o.term_id);
INSERT INTO exams(course_code,term_id,datetime_start,datetime_end,slot,location)
SELECT o.course_code,o.term_id,
  o.exam_date || CASE o.exam_slot WHEN 'A' THEN 'T09:30:00+07:00' ELSE 'T14:00:00+07:00' END,
  o.exam_date || CASE o.exam_slot WHEN 'A' THEN 'T12:00:00+07:00' ELSE 'T16:30:00+07:00' END,o.exam_slot,NULL
FROM term_offerings o JOIN courses c ON c.code=o.course_code
WHERE o.term_id='2/69' AND c.catalogue_only=1 AND o.exam_date IS NOT NULL AND o.exam_slot IN ('A','B')
  AND NOT EXISTS(SELECT 1 FROM exams old WHERE old.course_code=o.course_code AND old.term_id=o.term_id);
