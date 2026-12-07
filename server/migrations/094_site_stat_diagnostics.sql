-- Aggregate error hotspots, missing-course/content gaps, and zero-result course searches
-- for the owner dashboard. Strictly aggregate: parameterized route templates, machine codes,
-- sanitized course-catalogue search strings, 1024-byte HLL sketches and 90-day retention.
-- No user IDs, hashes, emails, IPs, cookies or personal note/request contents.

CREATE TABLE IF NOT EXISTS site_stat_errors (
  hour TEXT NOT NULL,
  method TEXT NOT NULL,
  route TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  error_code TEXT NOT NULL,
  major TEXT NOT NULL,
  course TEXT NOT NULL,
  feature TEXT NOT NULL,
  occurrences INTEGER NOT NULL DEFAULT 0,
  last_seen_at TEXT NOT NULL,
  visitor_sketch TEXT NOT NULL,
  PRIMARY KEY (hour, method, route, status_code, error_code, major, course, feature)
);

CREATE INDEX IF NOT EXISTS idx_site_stat_errors_hour ON site_stat_errors(hour);

CREATE TABLE IF NOT EXISTS site_stat_gaps (
  hour TEXT NOT NULL,
  gap_kind TEXT NOT NULL,
  route TEXT NOT NULL,
  major TEXT NOT NULL,
  course TEXT NOT NULL,
  feature TEXT NOT NULL,
  occurrences INTEGER NOT NULL DEFAULT 0,
  last_seen_at TEXT NOT NULL,
  visitor_sketch TEXT NOT NULL,
  PRIMARY KEY (hour, gap_kind, route, major, course, feature)
);

CREATE INDEX IF NOT EXISTS idx_site_stat_gaps_hour ON site_stat_gaps(hour);

CREATE TABLE IF NOT EXISTS site_stat_search_misses (
  hour TEXT NOT NULL,
  surface TEXT NOT NULL,
  query_norm TEXT NOT NULL,
  major TEXT NOT NULL,
  occurrences INTEGER NOT NULL DEFAULT 0,
  last_seen_at TEXT NOT NULL,
  visitor_sketch TEXT NOT NULL,
  PRIMARY KEY (hour, surface, query_norm, major)
);

CREATE INDEX IF NOT EXISTS idx_site_stat_search_misses_hour ON site_stat_search_misses(hour);
