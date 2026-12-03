-- Migration 062: her answer to the AI notice (owner 2026-12-02, decision 2).
-- Without a current yes (allowed = 1 for the notice version the app shows now, aiConsent.ts),
-- nothing of hers is sent to DeepSeek: ai.ts checks it at the moment it sends.
-- One row per student: the last answer, the notice version it was given to, when she answered,
-- when she last said yes and when she withdrew. No IP address or device is stored.
-- Reset account deletes the row (she is asked again); deleting the account removes it with users.
-- No backfill: every existing account starts at "not asked yet", so AI is off until she says yes.
CREATE TABLE IF NOT EXISTS ai_consent (
  user_id      TEXT NOT NULL PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  allowed      INTEGER NOT NULL CHECK (allowed IN (0, 1)),
  version      INTEGER NOT NULL CHECK (version > 0),
  decided_at   TEXT NOT NULL,
  granted_at   TEXT,
  withdrawn_at TEXT,
  CHECK (allowed = 0 OR (granted_at IS NOT NULL AND withdrawn_at IS NULL))
);

-- Every answer she gives, never changed afterwards: `ai_consent` holds only the latest, so after
-- yes, no, yes it could not show that she had said yes while her content was sent before the no.
-- This history can (PDPA: the controller must be able to show the consent behind processing that
-- relied on it, the transfer outside Thailand included). One row per answer: yes or no, the notice
-- version, when. No IP address or device. Kept on Reset account (the record of what she agreed to
-- for content already sent); deleted with the account (ON DELETE CASCADE and deleteAccount).
CREATE TABLE IF NOT EXISTS ai_consent_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  allowed    INTEGER NOT NULL CHECK (allowed IN (0, 1)),
  version    INTEGER NOT NULL CHECK (version > 0),
  at         TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ai_consent_events_user ON ai_consent_events(user_id, at);
