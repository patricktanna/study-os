-- Optional recorded-lecture sequence number (1..N) for Study Plan tape-watching tasks.
ALTER TABLE study_tasks ADD COLUMN lecture_no INTEGER;
