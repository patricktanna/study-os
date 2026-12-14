-- Spot wardrobe & doghouse upgrades: hats, costumes, extra coat colors, 5-level doghouse (up to a mansion),
-- plus a start date used to unlock Nong Term's "where to earn points" hints gradually.
ALTER TABLE spot_companion_state ADD COLUMN owned_items_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE spot_companion_state ADD COLUMN worn_hat TEXT;
ALTER TABLE spot_companion_state ADD COLUMN worn_costume TEXT;
ALTER TABLE spot_companion_state ADD COLUMN doghouse_level INTEGER NOT NULL DEFAULT 1;
ALTER TABLE spot_companion_state ADD COLUMN hint_started_at TEXT;
ALTER TABLE spot_companion_state ADD COLUMN last_color_unlock_at TEXT;

-- The Cozy Name Sweater becomes a regular costume (legacy sweater_* columns stay for old rows).
UPDATE spot_companion_state SET owned_items_json = '["costume_sweater"]' WHERE sweater_owned = 1;
UPDATE spot_companion_state SET worn_costume = 'costume_sweater' WHERE sweater_owned = 1 AND sweater_on = 1;
UPDATE spot_companion_state SET hint_started_at = updated_at WHERE hint_started_at IS NULL;
