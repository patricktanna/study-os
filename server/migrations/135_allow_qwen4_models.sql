-- Allow locally/GPU-hosted Qwen 4 ('qwen4-worker') alongside 'deepseek-v4-pro' and 'openai-codex'
-- in lecture_quiz_banks and course_mock_papers. All existing IDs, rows, indexes, and triggers are kept.
-- Foreign keys are disabled by the migration runner in server/src/db.ts.

DROP TRIGGER IF EXISTS lecture_quiz_shared_changed;
DROP TRIGGER IF EXISTS lecture_quiz_private_changed;

CREATE TABLE lecture_quiz_banks_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shared_transcript_id INTEGER UNIQUE REFERENCES shared_lecture_transcripts(id) ON DELETE CASCADE,
  private_transcript_id INTEGER UNIQUE REFERENCES lecture_transcripts(id) ON DELETE CASCADE,
  source_hash TEXT NOT NULL,
  generator_model TEXT NOT NULL CHECK (generator_model IN ('deepseek-v4-pro', 'qwen4-worker')),
  prompt_version TEXT NOT NULL,
  CHECK ((shared_transcript_id IS NULL) <> (private_transcript_id IS NULL))
);

INSERT INTO lecture_quiz_banks_new (id, shared_transcript_id, private_transcript_id, source_hash, generator_model, prompt_version)
SELECT id, shared_transcript_id, private_transcript_id, source_hash, generator_model, prompt_version FROM lecture_quiz_banks;

DROP TABLE lecture_quiz_banks;
ALTER TABLE lecture_quiz_banks_new RENAME TO lecture_quiz_banks;

CREATE TRIGGER lecture_quiz_shared_changed AFTER UPDATE OF cues, source_url ON shared_lecture_transcripts
WHEN NEW.cues <> OLD.cues OR NEW.source_url IS NOT OLD.source_url BEGIN
  DELETE FROM lecture_quiz_banks WHERE shared_transcript_id = NEW.id;
END;
CREATE TRIGGER lecture_quiz_private_changed AFTER UPDATE OF cues, source_url ON lecture_transcripts
WHEN NEW.cues <> OLD.cues OR NEW.source_url IS NOT OLD.source_url BEGIN
  DELETE FROM lecture_quiz_banks WHERE private_transcript_id = NEW.id;
END;

DROP TRIGGER IF EXISTS course_mock_source_changed;
DROP TRIGGER IF EXISTS course_mock_source_removed;
DROP TRIGGER IF EXISTS course_mock_attempt_length;
DROP TRIGGER IF EXISTS course_mock_attempt_length_kept;

CREATE TABLE course_mock_papers_new (
  id INTEGER PRIMARY KEY,
  course_code TEXT NOT NULL REFERENCES courses(code),
  form_key TEXT NOT NULL,
  version TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  model TEXT NOT NULL CHECK(model IN ('deepseek-v4-pro', 'openai-codex', 'qwen4-worker')),
  duration_min INTEGER NOT NULL CHECK(duration_min BETWEEN 30 AND 240),
  question_count INTEGER NOT NULL CHECK(question_count > 0),
  questions TEXT NOT NULL CHECK(json_valid(questions) AND json_array_length(questions)=question_count),
  receipts TEXT NOT NULL CHECK(json_valid(receipts)),
  valid INTEGER NOT NULL DEFAULT 1 CHECK(valid IN (0,1)),
  active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1) AND active <= valid),
  UNIQUE(course_code, form_key, version)
);

INSERT INTO course_mock_papers_new (id, course_code, form_key, version, content_hash, model, duration_min, question_count, questions, receipts, valid, active)
SELECT id, course_code, form_key, version, content_hash, model, duration_min, question_count, questions, receipts, valid, active FROM course_mock_papers;

DROP TABLE course_mock_papers;
ALTER TABLE course_mock_papers_new RENAME TO course_mock_papers;

CREATE UNIQUE INDEX course_mock_active_paper ON course_mock_papers(course_code, form_key) WHERE active=1;

CREATE TRIGGER course_mock_source_changed AFTER UPDATE OF cues,source_url,course_code,session_no ON shared_lecture_transcripts
WHEN NEW.cues <> OLD.cues OR NEW.source_url IS NOT OLD.source_url
  OR NEW.course_code <> OLD.course_code OR NEW.session_no <> OLD.session_no BEGIN
  UPDATE course_mock_papers SET valid=0,active=0 WHERE id IN
    (SELECT paper_id FROM course_mock_sources WHERE transcript_id=OLD.id);
END;
CREATE TRIGGER course_mock_source_removed BEFORE DELETE ON shared_lecture_transcripts BEGIN
  UPDATE course_mock_papers SET valid=0,active=0 WHERE id IN
    (SELECT paper_id FROM course_mock_sources WHERE transcript_id=OLD.id);
END;
CREATE TRIGGER course_mock_attempt_length BEFORE INSERT ON course_mock_attempts
WHEN NEW.deadline_ms <> NEW.started_ms + 60000 * (SELECT duration_min FROM course_mock_papers WHERE id=NEW.paper_id) BEGIN
  SELECT RAISE(ABORT, 'deadline must match the paper length');
END;
CREATE TRIGGER course_mock_attempt_length_kept BEFORE UPDATE OF started_ms,deadline_ms,paper_id ON course_mock_attempts
WHEN NEW.deadline_ms <> NEW.started_ms + 60000 * (SELECT duration_min FROM course_mock_papers WHERE id=NEW.paper_id) BEGIN
  SELECT RAISE(ABORT, 'deadline must match the paper length');
END;
