-- Migration 066: from Google, Termtrail keeps only each student's email address and Google account
-- ID (owner 2026-12-02). Sign-in asks Google for the email scope only and writes no name and no
-- picture address (server/src/auth.ts). This clears the names and Google profile picture addresses
-- stored before (about 812 names and 811 addresses on the live database, 2026-12-02).
--
-- Cleared, not dropped: deploy/update.sh's roll-back puts back the previous CODE but not the
-- database, and that code reads users.name and users.avatar_url on every request (its
-- deserializeUser) and writes them at every sign-in. With the columns dropped, a roll-back would
-- break every signed-in page; cleared (and kept empty by the triggers below), the old code still
-- runs and shows the email instead. A later migration can drop them once no roll-back can reach a
-- version that reads them. That migration must DROP TRIGGER users_no_name_or_photo_insert and
-- users_no_name_or_photo_update FIRST: both read NEW.name and NEW.avatar_url, so ALTER TABLE users
-- DROP COLUMN fails while they exist (and a failed migration stops the server from starting).
--
-- The bytes: openDb (db.ts) turns secure_delete on BEFORE migrations run, so each value is
-- overwritten with zeros as it is cleared. Older copies left in the file's free space by earlier
-- sign-ins (each rewrote the name, before secure_delete existed) go with the one-time rebuild
-- (VACUUM, dbMaintenance.ts), which runs after the migrations at the same start (index.ts: openDb,
-- then vacuumOnce, then listen). The last statement makes sure of that on a database that was
-- already rebuilt: it is rebuilt once more. server/test/noNameOrPhoto.test.ts checks that no byte
-- of a name or address is left in the file, its write-ahead log or the rebuild's copy.

UPDATE users SET name = NULL, avatar_url = NULL WHERE name IS NOT NULL OR avatar_url IS NOT NULL;

-- Whatever writes to users (an older version put back by a roll-back included), the columns'
-- VALUES do not stay: each trigger empties them right after the write. The BYTES are another
-- matter: the older code opens the database without secure_delete, so the text it wrote stays in
-- the file's free space after the trigger empties it. So each trigger also removes the one-time
-- rebuild's mark: the next start of this version rebuilds the file again (vacuumOnce). Only this
-- code's secure_delete plus that rebuild remove the bytes. This version never writes a name or
-- picture address, so in normal running the triggers never fire.
CREATE TRIGGER IF NOT EXISTS users_no_name_or_photo_insert AFTER INSERT ON users
WHEN NEW.name IS NOT NULL OR NEW.avatar_url IS NOT NULL
BEGIN
  UPDATE users SET name = NULL, avatar_url = NULL WHERE id = NEW.id;
  DELETE FROM settings WHERE key = 'maintenance:vacuum-after-secure-delete-2026-12';
END;

CREATE TRIGGER IF NOT EXISTS users_no_name_or_photo_update AFTER UPDATE OF name, avatar_url ON users
WHEN NEW.name IS NOT NULL OR NEW.avatar_url IS NOT NULL
BEGIN
  UPDATE users SET name = NULL, avatar_url = NULL WHERE id = NEW.id;
  DELETE FROM settings WHERE key = 'maintenance:vacuum-after-secure-delete-2026-12';
END;

-- The one-time rebuild (VACUUM_MARK in dbMaintenance.ts) runs (again) after this clearing.
DELETE FROM settings WHERE key = 'maintenance:vacuum-after-secure-delete-2026-12';
