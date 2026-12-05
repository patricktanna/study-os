-- Public RU course-list metadata only. No media, student or authentication data.
CREATE TABLE on_demand_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  last_attempt_at TEXT,
  last_success_at TEXT,
  last_error TEXT,
  terms_json TEXT NOT NULL DEFAULT '[]'
);
INSERT INTO on_demand_state (id) VALUES (1);
CREATE TABLE on_demand_entries (
  code TEXT NOT NULL,
  offering_id TEXT NOT NULL,
  term_id TEXT NOT NULL,
  campus TEXT NOT NULL CHECK (campus IN ('central', 'regional')),
  briefing INTEGER NOT NULL CHECK (briefing IN (0, 1)),
  lecture_count INTEGER NOT NULL CHECK (lecture_count >= 0),
  label TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  PRIMARY KEY (code, offering_id, term_id)
);
CREATE INDEX on_demand_lookup ON on_demand_entries (code, term_id);
