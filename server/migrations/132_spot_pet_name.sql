-- Custom pet name (max 12 chars, filtered) + wearable Cozy Name Sweater unlock
ALTER TABLE spot_companion_state ADD COLUMN pet_name TEXT NOT NULL DEFAULT 'Spot';
ALTER TABLE spot_companion_state ADD COLUMN sweater_owned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE spot_companion_state ADD COLUMN sweater_on INTEGER NOT NULL DEFAULT 0;
