-- Sign in with Apple (store launch). An account keeps only its email address (already in users)
-- and its Apple account ID; the refresh token Apple issues at sign-in is kept only so that the
-- link can be ended (revoked) when the account is deleted. Never a name (scope: email only).
ALTER TABLE users ADD COLUMN apple_sub TEXT;
ALTER TABLE users ADD COLUMN apple_refresh_token TEXT;
-- The client id the token was issued to (com.patrick.termtrail for the iPhone app, the Services ID
-- for browsers and sign-in sheets). Revoking needs the same client id, whatever the env says later.
ALTER TABLE users ADD COLUMN apple_client TEXT CHECK (apple_client IS NULL OR
  (length(apple_client) BETWEEN 1 AND 255 AND apple_client NOT GLOB '*[^A-Za-z0-9.-]*'));
-- When the stored token was received (ISO time), set and cleared with it. A consent-revoked about an
-- authorization older than this one (our own revocation of a deleted account, or a revoke made
-- before she signed in again) is ignored (review fix 2026-12-03).
ALTER TABLE users ADD COLUMN apple_token_at TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_apple_sub ON users(apple_sub) WHERE apple_sub IS NOT NULL;

-- Tokens waiting to be revoked at Apple after an account was deleted, or after a refused sign-in.
-- Linked to nobody: no user id, no email. Emptied by appleSignIn.ts: a row goes when Apple confirms
-- (200, or invalid_grant: already dead) or when it was queued more than 7 days ago. Never by tries.
-- No AUTOINCREMENT: the trigger below would then write a sqlite_sequence row at the first deletion of
-- ANY account (SQLite's bookkeeping runs even when the trigger's WHEN is false), a row that names
-- nobody but would change the database at every first deletion. A row's id is never shown or kept.
CREATE TABLE IF NOT EXISTS apple_revocations (
  id INTEGER PRIMARY KEY,
  client TEXT NOT NULL CHECK (length(client) BETWEEN 1 AND 255 AND client NOT GLOB '*[^A-Za-z0-9.-]*'),
  token TEXT NOT NULL,
  queued_at TEXT NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  next_try_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_apple_revocations_due ON apple_revocations(next_try_at);

-- Every way an account is deleted (the app, the owner's tool, the 2-year job) queues its token:
-- the deletion itself never waits for Apple.
CREATE TRIGGER IF NOT EXISTS users_apple_revoke AFTER DELETE ON users
WHEN OLD.apple_refresh_token IS NOT NULL AND OLD.apple_client IS NOT NULL
BEGIN
  INSERT INTO apple_revocations (client, token, queued_at, next_try_at)
  VALUES (OLD.apple_client, OLD.apple_refresh_token,
          strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
END;
