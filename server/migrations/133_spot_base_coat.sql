-- User-selectable base coat color for Spot (silver, sky, mint, peach, rose, midnight)
ALTER TABLE spot_companion_state ADD COLUMN base_coat TEXT NOT NULL DEFAULT 'silver';
