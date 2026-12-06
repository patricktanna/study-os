-- Existing attempts used the paper's original order. An empty mapping preserves
-- that order and every saved answer/score. New attempts persist their own mapping.
ALTER TABLE course_mock_attempts ADD COLUMN option_orders TEXT NOT NULL DEFAULT '{}'
  CHECK(json_valid(option_orders) AND json_type(option_orders)='object');
