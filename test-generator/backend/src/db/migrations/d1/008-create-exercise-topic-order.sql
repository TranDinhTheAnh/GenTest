CREATE TABLE IF NOT EXISTS exercise_topic_order (
  topic TEXT NOT NULL,
  exercise_code TEXT NOT NULL,
  position INTEGER NOT NULL,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (topic, exercise_code)
);

CREATE INDEX IF NOT EXISTS exercise_topic_order_topic_pos_idx ON exercise_topic_order (topic, position);
