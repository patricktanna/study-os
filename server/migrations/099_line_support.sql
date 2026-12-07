-- Owner-only LINE Official Account support triage inbox (30-day rolling retention).
-- Keyed by LINE source_id (userId / groupId / roomId), separate from Termtrail student accounts.
CREATE TABLE IF NOT EXISTS line_support_contacts (
  source_id           TEXT PRIMARY KEY,
  source_type         TEXT NOT NULL CHECK (source_type IN ('user', 'group', 'room')),
  display_name        TEXT,
  status              TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'replied', 'resolved')),
  last_reply_token    TEXT,
  last_reply_token_at TEXT,
  last_message_at     TEXT NOT NULL,
  profile_fetched_at  TEXT,
  unread_count        INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS line_support_messages (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id       TEXT NOT NULL REFERENCES line_support_contacts(source_id) ON DELETE CASCADE,
  line_user_id    TEXT,
  sender_name     TEXT,
  direction       TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  line_message_id TEXT UNIQUE,
  message_type    TEXT NOT NULL,
  text            TEXT,
  raw_meta        TEXT,
  created_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_line_support_msg_source_time
  ON line_support_messages (source_id, created_at);
CREATE INDEX IF NOT EXISTS idx_line_support_msg_time
  ON line_support_messages (created_at);
CREATE INDEX IF NOT EXISTS idx_line_support_contacts_status_time
  ON line_support_contacts (status, last_message_at DESC);
