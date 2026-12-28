CREATE TABLE IF NOT EXISTS student_learning_profiles (
  user_id TEXT PRIMARY KEY,
  weaknesses_json TEXT NOT NULL DEFAULT '[]',
  improvement_plan_json TEXT NOT NULL DEFAULT '[]',
  analysis_count INTEGER NOT NULL DEFAULT 0 CHECK (analysis_count >= 0),
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS student_learning_profiles_updated_at_idx
  ON student_learning_profiles (updated_at DESC);
