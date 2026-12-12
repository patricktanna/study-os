-- Spot (Robodog) companion state, study points, weekly streaks, early-bird exam bonuses,
-- 10-treat pouch, coat transformations (Silver -> Gold / Holo-Aurora), and weekly Holo-Ball catch.

CREATE TABLE IF NOT EXISTS spot_companion_state (
  user_id               TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled               INTEGER NOT NULL DEFAULT 1,
  points                INTEGER NOT NULL DEFAULT 0,
  lifetime_points       INTEGER NOT NULL DEFAULT 0,
  energy                INTEGER NOT NULL DEFAULT 82,
  mood                  INTEGER NOT NULL DEFAULT 84,
  active_coat           TEXT NOT NULL DEFAULT 'silver' CHECK (active_coat IN ('silver', 'gold', 'aurora')),
  coat_expires_at       TEXT,
  active_buff           TEXT,
  buff_expires_at       TEXT,
  last_fed_at           TEXT,
  last_napped_at        TEXT,
  last_played_at        TEXT,
  last_cleaned_at       TEXT,
  pouch_json            TEXT NOT NULL DEFAULT '{}',
  mess_json             TEXT NOT NULL DEFAULT '[]',
  discovered_hints_json TEXT NOT NULL DEFAULT '[]',
  weekly_ball_week      TEXT,
  weekly_ball_course    TEXT,
  weekly_ball_found     INTEGER NOT NULL DEFAULT 0,
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS spot_point_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_key  TEXT NOT NULL,
  kind       TEXT NOT NULL,
  points     INTEGER NOT NULL,
  meta_json  TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, event_key)
);

CREATE INDEX IF NOT EXISTS idx_spot_point_events_user_created
  ON spot_point_events(user_id, created_at);
