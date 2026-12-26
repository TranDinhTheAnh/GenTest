CREATE TABLE IF NOT EXISTS exercise_docs (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  user_name text NOT NULL DEFAULT '',
  user_email text NOT NULL DEFAULT '',
  exercise_code varchar(64) NOT NULL,
  exercise_title text NOT NULL DEFAULT '',
  content text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'needs_revision')),
  teacher_feedback text NOT NULL DEFAULT '',
  reviewed_by text NULL,
  reviewed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, exercise_code)
);

CREATE INDEX IF NOT EXISTS exercise_docs_user_id_idx ON exercise_docs (user_id);
CREATE INDEX IF NOT EXISTS exercise_docs_status_idx ON exercise_docs (status);
CREATE INDEX IF NOT EXISTS exercise_docs_updated_at_idx ON exercise_docs (updated_at DESC);
