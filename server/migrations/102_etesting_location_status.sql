-- Migration 102: add optional exam venue/room/seat (`location`) and pass/fail outcome (`status`)
-- to e-Testing bookings (extends migration 041).
-- Per RU e-Testing rules: pass -> regular final is not needed; fail -> sit the regular final as normal.
ALTER TABLE etesting_bookings ADD COLUMN location TEXT;
ALTER TABLE etesting_bookings ADD COLUMN status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PASSED', 'FAILED'));
