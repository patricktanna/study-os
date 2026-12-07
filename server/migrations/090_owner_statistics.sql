-- Aggregate operational metrics. Collection is disabled until a revised privacy notice is active.
CREATE TABLE site_stat_buckets (
 hour TEXT NOT NULL, major TEXT NOT NULL, course TEXT NOT NULL, feature TEXT NOT NULL,
 requests INTEGER NOT NULL DEFAULT 0, errors INTEGER NOT NULL DEFAULT 0,
 client_errors INTEGER NOT NULL DEFAULT 0, duration_ms REAL NOT NULL DEFAULT 0, visitor_sketch TEXT NOT NULL DEFAULT '',
 PRIMARY KEY(hour,major,course,feature)
);
CREATE TABLE ai_stat_dimensions (
 usage_id INTEGER PRIMARY KEY REFERENCES ai_usage(id) ON DELETE CASCADE,
 major TEXT NOT NULL, course TEXT NOT NULL, feature TEXT NOT NULL
);
