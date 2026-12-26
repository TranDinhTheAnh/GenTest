CREATE TABLE IF NOT EXISTS exercise_additions (
  code varchar(64) PRIMARY KEY,
  topic text NOT NULL DEFAULT '',
  title text NOT NULL,
  source text NOT NULL DEFAULT '',
  difficulty text NOT NULL DEFAULT 'Trung bình' CHECK (difficulty IN ('Dễ', 'Trung bình', 'Khó')),
  problem_url text NOT NULL DEFAULT '',
  pdf_solution_url text NOT NULL DEFAULT '',
  pdf_file_name text NOT NULL DEFAULT '',
  main_idea text NOT NULL DEFAULT '',
  created_by text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS exercise_deletions (
  code varchar(64) PRIMARY KEY,
  deleted_by text NOT NULL DEFAULT '',
  deleted_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS exercise_progress (
  user_id text NOT NULL,
  exercise_code varchar(64) NOT NULL,
  done boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, exercise_code)
);

CREATE TABLE IF NOT EXISTS exercise_solution_unlocks (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  user_name text NOT NULL DEFAULT '',
  user_email text NOT NULL DEFAULT '',
  exercise_code varchar(64) NOT NULL,
  exercise_title text NOT NULL DEFAULT '',
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, exercise_code)
);

CREATE INDEX IF NOT EXISTS exercise_additions_created_at_idx ON exercise_additions (created_at);
CREATE INDEX IF NOT EXISTS exercise_progress_user_idx ON exercise_progress (user_id);
CREATE INDEX IF NOT EXISTS exercise_solution_unlocks_unlocked_at_idx ON exercise_solution_unlocks (unlocked_at DESC);
