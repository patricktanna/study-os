-- Migration 063: her acknowledgement of the privacy notice (owner 2026-12-02, decision 14).
-- The notice is shown at her first sign-in and again whenever the policy version changes
-- (privacyNotice.ts; client/src/components/PrivacyNotice.tsx). One row per version AND exact text
-- she acknowledged: which version, the fingerprint (sha256) of the texts she was shown (POLICY_HISTORY
-- in client/src/legal/policy.ts), in which language she read it, and when (the FIRST time). Her
-- acknowledgement counts only while the fingerprint is the one in force, so a change of wording asks
-- again. Nothing else: no IP address, no device. Kept on Reset account (the account stays, and this is
-- the record of what she was told); deleted with the account (ON DELETE CASCADE and deleteAccount).
CREATE TABLE IF NOT EXISTS privacy_notice_acks (
  user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version  TEXT NOT NULL CHECK (version GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  text_sha256 TEXT NOT NULL CHECK (length(text_sha256) = 64),
  lang     TEXT NOT NULL CHECK (lang IN ('th', 'en')),
  acked_at TEXT NOT NULL,
  PRIMARY KEY (user_id, version, text_sha256)
);
