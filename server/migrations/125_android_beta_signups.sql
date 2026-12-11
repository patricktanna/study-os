-- Android Closed Beta volunteer sign-ups (Google Play 14-day / 12-tester requirement).
-- Stores only the user's opted-in Google Play Gmail, status ('pending' | 'activated'),
-- and timestamps. Deleted automatically on account deletion (ON DELETE CASCADE) and kept
-- on study-data reset (accountReset.ts KEPT_ON_RESET) since beta access belongs to the account.
CREATE TABLE IF NOT EXISTS android_beta_signups (
  user_id      TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  play_email   TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'activated')),
  created_at   TEXT NOT NULL,
  activated_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_android_beta_signups_email
  ON android_beta_signups(lower(play_email));
