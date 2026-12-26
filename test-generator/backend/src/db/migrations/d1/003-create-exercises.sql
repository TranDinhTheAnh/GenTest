CREATE TABLE IF NOT EXISTS exercise_additions (
  code TEXT PRIMARY KEY,
  topic TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'Trung bình' CHECK (difficulty IN ('Dễ', 'Trung bình', 'Khó')),
  problem_url TEXT NOT NULL DEFAULT '',
  pdf_solution_url TEXT NOT NULL DEFAULT '',
  pdf_file_name TEXT NOT NULL DEFAULT '',
  main_idea TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exercise_deletions (
  code TEXT PRIMARY KEY,
  deleted_by TEXT NOT NULL DEFAULT '',
  deleted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exercise_progress (
  user_id TEXT NOT NULL,
  exercise_code TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, exercise_code)
);

CREATE TABLE IF NOT EXISTS exercise_solution_unlocks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL DEFAULT '',
  user_email TEXT NOT NULL DEFAULT '',
  exercise_code TEXT NOT NULL,
  exercise_title TEXT NOT NULL DEFAULT '',
  unlocked_at TEXT NOT NULL,
  UNIQUE (user_id, exercise_code)
);

CREATE INDEX IF NOT EXISTS exercise_additions_created_at_idx ON exercise_additions (created_at);
CREATE INDEX IF NOT EXISTS exercise_progress_user_idx ON exercise_progress (user_id);
CREATE INDEX IF NOT EXISTS exercise_solution_unlocks_unlocked_at_idx ON exercise_solution_unlocks (unlocked_at DESC);
