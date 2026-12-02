CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL CHECK (length(trim(name)) > 0),
  tags jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(tags) = 'array'),
  difficulty text NOT NULL
    CHECK (difficulty IN ('easy', 'medium', 'hard', 'very-hard')),
  subtask_count integer NOT NULL DEFAULT 0 CHECK (subtask_count >= 0),
  test_count integer NOT NULL DEFAULT 0 CHECK (test_count >= 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status = 'draft'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS projects_updated_at_idx ON projects (updated_at DESC);
