CREATE TABLE IF NOT EXISTS exercise_docs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL DEFAULT '',
  user_email TEXT NOT NULL DEFAULT '',
  exercise_code TEXT NOT NULL,
  exercise_title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'needs_revision')),
  teacher_feedback TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT NULL,
  reviewed_at TEXT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, exercise_code)
);

CREATE INDEX IF NOT EXISTS exercise_docs_user_id_idx ON exercise_docs (user_id);
CREATE INDEX IF NOT EXISTS exercise_docs_status_idx ON exercise_docs (status);
CREATE INDEX IF NOT EXISTS exercise_docs_updated_at_idx ON exercise_docs (updated_at DESC);
