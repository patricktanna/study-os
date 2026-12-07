-- Aggregate client/app crash signals (React boundary, uncaught errors, unhandled rejections).
-- Strictly aggregate: crash kind, normalized screen path, error class, sanitized code location,
-- coarse platform (web/ios/android), programme, 1024-byte HLL sketch and 90-day retention.
-- No user IDs, hashes, emails, IPs, cookies, device IDs or student content.

CREATE TABLE IF NOT EXISTS site_stat_crashes (
  hour TEXT NOT NULL,
  kind TEXT NOT NULL,
  screen TEXT NOT NULL,
  error_name TEXT NOT NULL,
  location TEXT NOT NULL,
  platform TEXT NOT NULL,
  major TEXT NOT NULL,
  occurrences INTEGER NOT NULL DEFAULT 0,
  last_seen_at TEXT NOT NULL,
  visitor_sketch TEXT NOT NULL,
  PRIMARY KEY (hour, kind, screen, error_name, location, platform, major)
);

CREATE INDEX IF NOT EXISTS idx_site_stat_crashes_hour ON site_stat_crashes(hour);
