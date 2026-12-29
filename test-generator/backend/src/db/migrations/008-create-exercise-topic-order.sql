CREATE TABLE IF NOT EXISTS exercise_topic_order (
  topic text NOT NULL,
  exercise_code varchar(64) NOT NULL,
  position integer NOT NULL,
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (topic, exercise_code)
);

CREATE INDEX IF NOT EXISTS exercise_topic_order_topic_pos_idx ON exercise_topic_order (topic, position);
