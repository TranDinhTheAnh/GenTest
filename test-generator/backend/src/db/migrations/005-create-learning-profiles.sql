CREATE TABLE IF NOT EXISTS student_learning_profiles (
  user_id text PRIMARY KEY,
  weaknesses_json text NOT NULL DEFAULT '[]',
  improvement_plan_json text NOT NULL DEFAULT '[]',
  analysis_count integer NOT NULL DEFAULT 0 CHECK (analysis_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS student_learning_profiles_updated_at_idx
  ON student_learning_profiles (updated_at DESC);
