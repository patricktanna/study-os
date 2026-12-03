-- Migration 067: accounts whose owner never continues past the privacy notice (owner 2026-12-03:
-- "we can delete if they don't return after 90 days and send them an email notice to them on day
-- 60"). server/src/noticeFollowUp.ts does the work; this table holds only what it needs. (Day 0,
-- when this server first asked for the notice in production, is one row of `settings`:
-- 'notice:follow-up-from'.)
--
-- notice_follow_ups: one row per account emailed (or being emailed, or tried) about the notice: the
--   state of that one email, when it was last tried or sent, and the moment after which the account
--   may be deleted (the day after the date the email gave). No email address, no message id, no
--   text. The row goes when she acknowledges the notice (privacyNotice.ts ackNotice), and with the
--   account (ON DELETE CASCADE and deleteAccount). Kept on Reset account (accountReset.ts KEPT_ON_RESET).
--   status: 'sending' while the request is out; 'sent' (Cloudflare says it was delivered): the ONLY
--   state that leads to a deletion, never for a Hide My Email address (mail.ts isRelayAddress);
--   'unconfirmed' (queued: it may still bounce), 'unknown' (it may or
--   may not have gone, including a 'sending' left by a crash for a day) and 'undeliverable' (bounced,
--   suppressed, an address we never send to: not plain, or Hide My Email, mail.ts sendsTo): kept,
--   never emailed again; 'waiting' (nothing was
--   sent: tried again a day later); 'kept' (delivered, but a restore may have lost her "I've read
--   this", so the owner's resume keeps it: never deleted by this rule, never emailed again).
CREATE TABLE IF NOT EXISTS notice_follow_ups (
  user_id      TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  status       TEXT NOT NULL CHECK (status IN ('sending', 'waiting', 'sent', 'unconfirmed', 'unknown', 'undeliverable', 'kept')),
  started_at   TEXT NOT NULL,
  sent_at      TEXT,
  delete_after TEXT,
  CHECK ((status = 'sent') = (sent_at IS NOT NULL AND delete_after IS NOT NULL))
);
