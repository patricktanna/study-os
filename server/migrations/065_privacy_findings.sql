-- Migration 065: fixes from the review of the privacy policy against the code (2026-12-03).

-- (1) custom_events goes. Migration 028 copied every event into `reminders` and kept this table
-- "unused, as a backup". Nothing has read or written it since (its routes went in Phase 35), but
-- deleting an event in the app never deleted the old copy here, so for the accounts made before
-- 028 the policy's "delete events one by one" and "what you delete is overwritten" were not true.
-- A row here whose copy in `reminders` is gone is one she deleted: it must not come back either,
-- so nothing is copied again. secure_delete (db.ts) zeroes the table's pages as it goes.
DROP TABLE IF EXISTS custom_events;

-- (2) Her age, with her answer to the AI notice (PDPA s.20: a minor is under 20). Before "Use AI"
-- can be pressed she says either that she is 20 or older, or that she is under 20 and a parent or
-- guardian has read the notice and agrees (client/src/components/AiConsent.tsx). A yes without it
-- is refused (aiConsent.ts). It is an answer, not a date of birth. NULL: a "no", or a yes given
-- before this (version 1, which no longer counts: AI_CONSENT_VERSION is 2, so she is asked again).
ALTER TABLE ai_consent ADD COLUMN age TEXT CHECK (age IS NULL OR age IN ('20_or_older', 'under_20_guardian_agrees'));
ALTER TABLE ai_consent_events ADD COLUMN age TEXT CHECK (age IS NULL OR age IN ('20_or_older', 'under_20_guardian_agrees'));
