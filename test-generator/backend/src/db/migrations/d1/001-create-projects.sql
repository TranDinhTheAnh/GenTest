CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0 AND length(name) <= 120),
  tags TEXT NOT NULL DEFAULT '[]'
    CHECK (json_valid(tags) AND json_type(tags) = 'array'),
  difficulty TEXT NOT NULL
    CHECK (difficulty IN ('easy', 'medium', 'hard', 'very-hard')),
  subtask_count INTEGER NOT NULL DEFAULT 0 CHECK (subtask_count >= 0),
  test_count INTEGER NOT NULL DEFAULT 0 CHECK (test_count >= 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status = 'draft'),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS projects_updated_at_idx ON projects (updated_at DESC);
