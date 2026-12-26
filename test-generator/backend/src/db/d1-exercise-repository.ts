import type {
  CreateExerciseRecordInput,
  ExerciseDifficulty,
  ExerciseRecord,
  ExerciseRepository,
  RecordSolutionUnlockInput,
  SolutionUnlockLogRecord,
} from '../models/exercise-repository.js'
import type { D1Client } from './d1-client.js'

type D1ExerciseAdditionRow = {
  code: string
  topic: string
  title: string
  source: string
  difficulty: string
  problem_url: string
  pdf_solution_url: string
  pdf_file_name: string
  main_idea: string
  created_by: string
  created_at: string
}

type D1CodeRow = {
  code: string
}

type D1ExerciseCodeRow = {
  exercise_code: string
}

type D1SolutionUnlockRow = {
  id: string
  user_id: string
  user_name: string
  user_email: string
  exercise_code: string
  exercise_title: string
  unlocked_at: string
}

function normalizeDifficulty(value: string): ExerciseDifficulty {
  if (value === 'Dễ' || value === 'Khó' || value === 'Trung bình') {
    return value
  }
  return 'Trung bình'
}

function mapAdditionRow(row: D1ExerciseAdditionRow, order: number): ExerciseRecord {
  return {
    code: row.code,
    order,
    topic: row.topic ?? '',
    title: row.title,
    source: row.source ?? '',
    difficulty: normalizeDifficulty(row.difficulty),
    problemUrl: row.problem_url ?? '',
    pdfSolutionUrl: row.pdf_solution_url ?? '',
    pdfFileName: row.pdf_file_name ?? '',
    mainIdea: row.main_idea ?? '',
    origin: 'custom',
    createdBy: row.created_by ?? '',
    createdAt: row.created_at,
  }
}

function mapUnlockRow(row: D1SolutionUnlockRow): SolutionUnlockLogRecord {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name ?? '',
    userEmail: row.user_email ?? '',
    exerciseCode: row.exercise_code,
    exerciseTitle: row.exercise_title ?? '',
    unlockedAt: row.unlocked_at,
  }
}

const SCHEMA_SQL = `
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
`

export function createD1ExerciseRepository(client: D1Client): ExerciseRepository {
  let schemaPromise: Promise<void> | undefined

  async function ensureSchema(): Promise<void> {
    if (!schemaPromise) {
      schemaPromise = client
        .executeBatch(SCHEMA_SQL)
        .then(() => undefined)
        .catch((error) => {
          schemaPromise = undefined
          throw error
        })
    }
    await schemaPromise
  }

  return {
    ensureSchema,

    async listAdditions(): Promise<ExerciseRecord[]> {
      await ensureSchema()
      const result = await client.query<D1ExerciseAdditionRow>(
        `SELECT code, topic, title, source, difficulty, problem_url, pdf_solution_url, pdf_file_name, main_idea, created_by, created_at
         FROM exercise_additions
         ORDER BY created_at ASC, code ASC`,
      )
      return result.results.map((row, index) => mapAdditionRow(row, index + 1))
    },

    async addExercise(input: CreateExerciseRecordInput): Promise<ExerciseRecord> {
      await ensureSchema()
      const now = new Date().toISOString()
      const code = input.code.trim()
      const topic = input.topic.trim()
      const title = input.title.trim()
      const source = input.source.trim()
      const difficulty = normalizeDifficulty(input.difficulty)
      const problemUrl = input.problemUrl.trim()
      const pdfSolutionUrl = input.pdfSolutionUrl.trim()
      const pdfFileName = input.pdfFileName.trim()
      const mainIdea = input.mainIdea.trim()
      const createdBy = input.createdBy.trim()

      await client.query(
        `INSERT INTO exercise_additions
          (code, topic, title, source, difficulty, problem_url, pdf_solution_url, pdf_file_name, main_idea, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          code,
          topic,
          title,
          source,
          difficulty,
          problemUrl,
          pdfSolutionUrl,
          pdfFileName,
          mainIdea,
          createdBy,
          now,
        ],
      )

      return {
        code,
        order: 0,
        topic,
        title,
        source,
        difficulty,
        problemUrl,
        pdfSolutionUrl,
        pdfFileName,
        mainIdea,
        origin: 'custom',
        createdBy,
        createdAt: now,
      }
    },

    async removeAddition(code: string): Promise<boolean> {
      await ensureSchema()
      const result = await client.query(
        'DELETE FROM exercise_additions WHERE code = ?',
        [code.trim()],
      )
      return (result.meta?.changes ?? 0) > 0
    },

    async listDeletedCodes(): Promise<string[]> {
      await ensureSchema()
      const result = await client.query<D1CodeRow>(
        'SELECT code FROM exercise_deletions ORDER BY deleted_at ASC',
      )
      return result.results.map((row) => row.code)
    },

    async markDeleted(code: string, deletedBy: string): Promise<void> {
      await ensureSchema()
      const now = new Date().toISOString()
      await client.query(
        `INSERT INTO exercise_deletions (code, deleted_by, deleted_at)
         VALUES (?, ?, ?)
         ON CONFLICT(code) DO UPDATE SET
           deleted_by = excluded.deleted_by,
           deleted_at = excluded.deleted_at`,
        [code.trim(), deletedBy.trim(), now],
      )
    },

    async unmarkDeleted(code: string): Promise<void> {
      await ensureSchema()
      await client.query(
        'DELETE FROM exercise_deletions WHERE code = ?',
        [code.trim()],
      )
    },

    async listDoneCodes(userId: string): Promise<string[]> {
      await ensureSchema()
      const result = await client.query<D1ExerciseCodeRow>(
        'SELECT exercise_code FROM exercise_progress WHERE user_id = ? AND done = 1',
        [userId],
      )
      return result.results.map((row) => row.exercise_code)
    },

    async setDone(userId: string, exerciseCode: string, done: boolean): Promise<void> {
      await ensureSchema()
      const now = new Date().toISOString()
      await client.query(
        `INSERT INTO exercise_progress (user_id, exercise_code, done, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(user_id, exercise_code) DO UPDATE SET
           done = excluded.done,
           updated_at = excluded.updated_at`,
        [userId, exerciseCode.trim(), done ? 1 : 0, now],
      )
    },

    async listUnlockedCodes(userId: string): Promise<string[]> {
      await ensureSchema()
      const result = await client.query<D1ExerciseCodeRow>(
        'SELECT exercise_code FROM exercise_solution_unlocks WHERE user_id = ?',
        [userId],
      )
      return result.results.map((row) => row.exercise_code)
    },

    async recordUnlock(input: RecordSolutionUnlockInput): Promise<SolutionUnlockLogRecord> {
      await ensureSchema()
      const now = new Date().toISOString()
      const exerciseCode = input.exerciseCode.trim()

      await client.query(
        `INSERT OR IGNORE INTO exercise_solution_unlocks
          (id, user_id, user_name, user_email, exercise_code, exercise_title, unlocked_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          input.id,
          input.userId,
          input.userName.trim(),
          input.userEmail.trim().toLowerCase(),
          exerciseCode,
          input.exerciseTitle.trim(),
          now,
        ],
      )

      const existing = await client.query<D1SolutionUnlockRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, unlocked_at
         FROM exercise_solution_unlocks
         WHERE user_id = ? AND exercise_code = ?
         LIMIT 1`,
        [input.userId, exerciseCode],
      )
      return mapUnlockRow(existing.results[0])
    },

    async listUnlockLogs(limit = 500): Promise<SolutionUnlockLogRecord[]> {
      await ensureSchema()
      const safeLimit = Math.max(1, Math.min(2000, Math.floor(limit)))
      const result = await client.query<D1SolutionUnlockRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, unlocked_at
         FROM exercise_solution_unlocks
         ORDER BY unlocked_at DESC
         LIMIT ?`,
        [safeLimit],
      )
      return result.results.map(mapUnlockRow)
    },
  }
}
