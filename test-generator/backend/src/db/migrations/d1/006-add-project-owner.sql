ALTER TABLE projects
  ADD COLUMN user_id TEXT;

CREATE INDEX IF NOT EXISTS projects_user_id_updated_at_idx
  ON projects (user_id, updated_at DESC);
