import type { Pool } from 'pg'
import type {
  CreateExerciseRecordInput,
  ExerciseDifficulty,
  ExerciseDocMeta,
  ExerciseDocRecord,
  ExerciseDocStatus,
  ExerciseRecord,
  ExerciseRepository,
  ListExerciseDocsFilter,
  RecordSolutionUnlockInput,
  ReviewExerciseDocInput,
  SolutionUnlockLogRecord,
  UpsertExerciseDocInput,
} from '../models/exercise-repository.js'

type PgExerciseAdditionRow = {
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
  created_at: Date | string
}

type PgCodeRow = {
  code: string
}

type PgExerciseCodeRow = {
  exercise_code: string
}

type PgSolutionUnlockRow = {
  id: string
  user_id: string
  user_name: string
  user_email: string
  exercise_code: string
  exercise_title: string
  unlocked_at: Date | string
}

type PgExerciseDocRow = {
  id: string
  user_id: string
  user_name: string
  user_email: string
  exercise_code: string
  exercise_title: string
  content: string
  status: string
  teacher_feedback: string
  reviewed_by: string | null
  reviewed_at: Date | string | null
  created_at: Date | string
  updated_at: Date | string
}

type PgExerciseDocMetaRow = Omit<PgExerciseDocRow, 'content'>

type PgApprovedDocCountRow = {
  user_id: string
  count: number
}

type PgExerciseDocStatusRow = {
  exercise_code: string
  status: string
}

type PgUserDoneProgressRow = {
  exercise_code: string
  updated_at: Date | string
}

type PgAllDoneProgressRow = {
  user_id: string
  exercise_code: string
  updated_at: Date | string
}

type PgStudentRow = {
  id: string
  name: string
}

type PgTopicOrderRow = {
  topic: string
  exercise_code: string
  position: number
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function normalizeDifficulty(value: string): ExerciseDifficulty {
  if (value === 'Dễ' || value === 'Khó' || value === 'Trung bình') {
    return value
  }
  return 'Trung bình'
}

function mapAdditionRow(row: PgExerciseAdditionRow, order: number): ExerciseRecord {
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
    createdAt: toIso(row.created_at),
  }
}

function mapUnlockRow(row: PgSolutionUnlockRow): SolutionUnlockLogRecord {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name ?? '',
    userEmail: row.user_email ?? '',
    exerciseCode: row.exercise_code,
    exerciseTitle: row.exercise_title ?? '',
    unlockedAt: toIso(row.unlocked_at),
  }
}

function normalizeDocStatus(value: string): ExerciseDocStatus {
  if (
    value === 'draft' ||
    value === 'submitted' ||
    value === 'approved' ||
    value === 'needs_revision'
  ) {
    return value
  }
  return 'draft'
}

function mapDocMetaRow(row: PgExerciseDocMetaRow): ExerciseDocMeta {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name ?? '',
    userEmail: row.user_email ?? '',
    exerciseCode: row.exercise_code,
    exerciseTitle: row.exercise_title ?? '',
    status: normalizeDocStatus(row.status),
    teacherFeedback: row.teacher_feedback ?? '',
    reviewedBy: row.reviewed_by ?? null,
    reviewedAt: row.reviewed_at ? toIso(row.reviewed_at) : null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  }
}

function mapDocRow(row: PgExerciseDocRow): ExerciseDocRecord {
  return {
    id: row.id,
    userId: row.user_id,
    userName: row.user_name ?? '',
    userEmail: row.user_email ?? '',
    exerciseCode: row.exercise_code,
    exerciseTitle: row.exercise_title ?? '',
    content: row.content ?? '',
    status: normalizeDocStatus(row.status),
    teacherFeedback: row.teacher_feedback ?? '',
    reviewedBy: row.reviewed_by ?? null,
    reviewedAt: row.reviewed_at ? toIso(row.reviewed_at) : null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  }
}

const SCHEMA_SQL = `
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
CREATE INDEX IF NOT EXISTS exercise_additions_created_at_idx ON exercise_additions (created_at);
CREATE INDEX IF NOT EXISTS exercise_progress_user_idx ON exercise_progress (user_id);
CREATE INDEX IF NOT EXISTS exercise_solution_unlocks_unlocked_at_idx ON exercise_solution_unlocks (unlocked_at DESC);
CREATE INDEX IF NOT EXISTS exercise_docs_user_id_idx ON exercise_docs (user_id);
CREATE INDEX IF NOT EXISTS exercise_docs_status_idx ON exercise_docs (status);
CREATE INDEX IF NOT EXISTS exercise_docs_updated_at_idx ON exercise_docs (updated_at DESC);
CREATE TABLE IF NOT EXISTS exercise_topic_order (
  topic text NOT NULL,
  exercise_code varchar(64) NOT NULL,
  position integer NOT NULL,
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (topic, exercise_code)
);
CREATE INDEX IF NOT EXISTS exercise_topic_order_topic_pos_idx ON exercise_topic_order (topic, position);
`

export function createPostgresExerciseRepository(pool: Pool): ExerciseRepository {
  let schemaPromise: Promise<void> | undefined

  async function ensureSchema(): Promise<void> {
    if (!schemaPromise) {
      schemaPromise = pool
        .query(SCHEMA_SQL)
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
      const result = await pool.query<PgExerciseAdditionRow>(
        `SELECT code, topic, title, source, difficulty, problem_url, pdf_solution_url, pdf_file_name, main_idea, created_by, created_at
         FROM exercise_additions
         ORDER BY created_at ASC, code ASC`,
      )
      return result.rows.map((row, index) => mapAdditionRow(row, index + 1))
    },

    async addExercise(input: CreateExerciseRecordInput): Promise<ExerciseRecord> {
      await ensureSchema()
      const result = await pool.query<PgExerciseAdditionRow>(
        `INSERT INTO exercise_additions
          (code, topic, title, source, difficulty, problem_url, pdf_solution_url, pdf_file_name, main_idea, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING code, topic, title, source, difficulty, problem_url, pdf_solution_url, pdf_file_name, main_idea, created_by, created_at`,
        [
          input.code.trim(),
          input.topic.trim(),
          input.title.trim(),
          input.source.trim(),
          normalizeDifficulty(input.difficulty),
          input.problemUrl.trim(),
          input.pdfSolutionUrl.trim(),
          input.pdfFileName.trim(),
          input.mainIdea.trim(),
          input.createdBy.trim(),
        ],
      )
      return mapAdditionRow(result.rows[0], 0)
    },

    async removeAddition(code: string): Promise<boolean> {
      await ensureSchema()
      const result = await pool.query(
        'DELETE FROM exercise_additions WHERE code = $1',
        [code.trim()],
      )
      return (result.rowCount ?? 0) > 0
    },

    async listDeletedCodes(): Promise<string[]> {
      await ensureSchema()
      const result = await pool.query<PgCodeRow>(
        'SELECT code FROM exercise_deletions ORDER BY deleted_at ASC',
      )
      return result.rows.map((row) => row.code)
    },

    async markDeleted(code: string, deletedBy: string): Promise<void> {
      await ensureSchema()
      await pool.query(
        `INSERT INTO exercise_deletions (code, deleted_by, deleted_at)
         VALUES ($1, $2, now())
         ON CONFLICT (code) DO UPDATE SET
           deleted_by = EXCLUDED.deleted_by,
           deleted_at = now()`,
        [code.trim(), deletedBy.trim()],
      )
    },

    async unmarkDeleted(code: string): Promise<void> {
      await ensureSchema()
      await pool.query(
        'DELETE FROM exercise_deletions WHERE code = $1',
        [code.trim()],
      )
    },

    async listDoneCodes(userId: string): Promise<string[]> {
      await ensureSchema()
      const result = await pool.query<PgExerciseCodeRow>(
        'SELECT exercise_code FROM exercise_progress WHERE user_id = $1 AND done = true',
        [userId],
      )
      return result.rows.map((row) => row.exercise_code)
    },

    async setDone(userId: string, exerciseCode: string, done: boolean): Promise<void> {
      await ensureSchema()
      await pool.query(
        `INSERT INTO exercise_progress (user_id, exercise_code, done, updated_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (user_id, exercise_code) DO UPDATE SET
           done = EXCLUDED.done,
           updated_at = now()`,
        [userId, exerciseCode.trim(), done],
      )
    },

    async listUnlockedCodes(userId: string): Promise<string[]> {
      await ensureSchema()
      const result = await pool.query<PgExerciseCodeRow>(
        'SELECT exercise_code FROM exercise_solution_unlocks WHERE user_id = $1',
        [userId],
      )
      return result.rows.map((row) => row.exercise_code)
    },

    async recordUnlock(input: RecordSolutionUnlockInput): Promise<SolutionUnlockLogRecord> {
      await ensureSchema()
      const exerciseCode = input.exerciseCode.trim()
      await pool.query(
        `INSERT INTO exercise_solution_unlocks
          (id, user_id, user_name, user_email, exercise_code, exercise_title)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (user_id, exercise_code) DO NOTHING`,
        [
          input.id,
          input.userId,
          input.userName.trim(),
          input.userEmail.trim().toLowerCase(),
          exerciseCode,
          input.exerciseTitle.trim(),
        ],
      )

      const existing = await pool.query<PgSolutionUnlockRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, unlocked_at
         FROM exercise_solution_unlocks
         WHERE user_id = $1 AND exercise_code = $2
         LIMIT 1`,
        [input.userId, exerciseCode],
      )
      return mapUnlockRow(existing.rows[0])
    },

    async listUnlockLogs(limit = 500): Promise<SolutionUnlockLogRecord[]> {
      await ensureSchema()
      const safeLimit = Math.max(1, Math.min(2000, Math.floor(limit)))
      const result = await pool.query<PgSolutionUnlockRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, unlocked_at
         FROM exercise_solution_unlocks
         ORDER BY unlocked_at DESC
         LIMIT $1`,
        [safeLimit],
      )
      return result.rows.map(mapUnlockRow)
    },

    async getDoc(userId: string, exerciseCode: string): Promise<ExerciseDocRecord | null> {
      await ensureSchema()
      const result = await pool.query<PgExerciseDocRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, content, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at
         FROM exercise_docs
         WHERE user_id = $1 AND exercise_code = $2
         LIMIT 1`,
        [userId, exerciseCode.trim()],
      )
      const row = result.rows[0]
      return row ? mapDocRow(row) : null
    },

    async listUserDocStatuses(userId: string): Promise<Record<string, ExerciseDocStatus>> {
      await ensureSchema()
      const result = await pool.query<PgExerciseDocStatusRow>(
        'SELECT exercise_code, status FROM exercise_docs WHERE user_id = $1',
        [userId],
      )
      const statuses: Record<string, ExerciseDocStatus> = {}
      for (const row of result.rows) {
        statuses[row.exercise_code] = normalizeDocStatus(row.status)
      }
      return statuses
    },

    async upsertDoc(input: UpsertExerciseDocInput): Promise<ExerciseDocRecord> {
      await ensureSchema()
      const exerciseCode = input.exerciseCode.trim()
      // When a student resubmits a doc, clear stale review metadata (reviewed_by / reviewed_at)
      // while preserving teacher_feedback so past revision comments remain visible in the UI.
      const result = await pool.query<PgExerciseDocRow>(
        `INSERT INTO exercise_docs
          (id, user_id, user_name, user_email, exercise_code, exercise_title, content, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (user_id, exercise_code) DO UPDATE SET
           user_name = EXCLUDED.user_name,
           user_email = EXCLUDED.user_email,
           exercise_title = EXCLUDED.exercise_title,
           content = EXCLUDED.content,
           status = EXCLUDED.status,
           reviewed_by = NULL,
           reviewed_at = NULL,
           updated_at = now()
         RETURNING id, user_id, user_name, user_email, exercise_code, exercise_title, content, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at`,
        [
          input.id,
          input.userId,
          input.userName.trim(),
          input.userEmail.trim().toLowerCase(),
          exerciseCode,
          input.exerciseTitle.trim(),
          input.content,
          input.status,
        ],
      )
      return mapDocRow(result.rows[0])
    },

    async listAllDocs(filter?: ListExerciseDocsFilter): Promise<ExerciseDocRecord[]> {
      await ensureSchema()
      const conditions: string[] = []
      const params: unknown[] = []
      if (filter?.status) {
        params.push(filter.status)
        conditions.push(`status = $${params.length}`)
      }
      if (filter?.userId) {
        params.push(filter.userId)
        conditions.push(`user_id = $${params.length}`)
      }
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
      let paginationClause = ''
      if (typeof filter?.limit === 'number' && Number.isFinite(filter.limit)) {
        const safeLimit = Math.max(1, Math.min(1000, Math.floor(filter.limit)))
        params.push(safeLimit)
        paginationClause += ` LIMIT $${params.length}`
      }
      if (typeof filter?.offset === 'number' && Number.isFinite(filter.offset)) {
        const safeOffset = Math.max(0, Math.floor(filter.offset))
        params.push(safeOffset)
        paginationClause += ` OFFSET $${params.length}`
      }
      const result = await pool.query<PgExerciseDocRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, content, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at
         FROM exercise_docs
         ${whereClause}
         ORDER BY updated_at DESC${paginationClause}`,
        params,
      )
      return result.rows.map(mapDocRow)
    },

    async listAllDocMetas(filter?: ListExerciseDocsFilter): Promise<ExerciseDocMeta[]> {
      await ensureSchema()
      const conditions: string[] = []
      const params: unknown[] = []
      if (filter?.status) {
        params.push(filter.status)
        conditions.push(`status = $${params.length}`)
      }
      if (filter?.userId) {
        params.push(filter.userId)
        conditions.push(`user_id = $${params.length}`)
      }
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
      let paginationClause = ''
      if (typeof filter?.limit === 'number' && Number.isFinite(filter.limit)) {
        const safeLimit = Math.max(1, Math.min(1000, Math.floor(filter.limit)))
        params.push(safeLimit)
        paginationClause += ` LIMIT $${params.length}`
      }
      if (typeof filter?.offset === 'number' && Number.isFinite(filter.offset)) {
        const safeOffset = Math.max(0, Math.floor(filter.offset))
        params.push(safeOffset)
        paginationClause += ` OFFSET $${params.length}`
      }
      const result = await pool.query<PgExerciseDocMetaRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at
         FROM exercise_docs
         ${whereClause}
         ORDER BY updated_at DESC${paginationClause}`,
        params,
      )
      return result.rows.map(mapDocMetaRow)
    },

    async countApprovedDocsByUser(): Promise<Array<{ userId: string; count: number }>> {
      await ensureSchema()
      const result = await pool.query<PgApprovedDocCountRow>(
        `SELECT user_id, COUNT(*)::int AS count
         FROM exercise_docs
         WHERE status = 'approved'
         GROUP BY user_id`,
      )
      return result.rows.map((row) => ({
        userId: row.user_id,
        count: Number(row.count) || 0,
      }))
    },

    async findDocById(id: string): Promise<ExerciseDocRecord | null> {
      await ensureSchema()
      const result = await pool.query<PgExerciseDocRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, content, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at
         FROM exercise_docs
         WHERE id = $1
         LIMIT 1`,
        [id],
      )
      const row = result.rows[0]
      return row ? mapDocRow(row) : null
    },

    async reviewDoc(
      id: string,
      input: ReviewExerciseDocInput,
    ): Promise<ExerciseDocRecord | null> {
      await ensureSchema()
      const result = await pool.query<PgExerciseDocRow>(
        `UPDATE exercise_docs
         SET status = $1, teacher_feedback = $2, reviewed_by = $3, reviewed_at = now(), updated_at = now()
         WHERE id = $4
         RETURNING id, user_id, user_name, user_email, exercise_code, exercise_title, content, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at`,
        [input.status, input.teacherFeedback, input.reviewedBy.trim(), id],
      )
      const row = result.rows[0]
      return row ? mapDocRow(row) : null
    },

    async listUserDoneProgress(
      userId: string,
    ): Promise<Array<{ exerciseCode: string; updatedAt: string }>> {
      await ensureSchema()
      const result = await pool.query<PgUserDoneProgressRow>(
        'SELECT exercise_code, updated_at FROM exercise_progress WHERE user_id = $1 AND done = TRUE',
        [userId],
      )
      return result.rows.map((row) => ({
        exerciseCode: row.exercise_code,
        updatedAt: toIso(row.updated_at),
      }))
    },

    async listUserDocs(userId: string): Promise<ExerciseDocRecord[]> {
      await ensureSchema()
      const result = await pool.query<PgExerciseDocRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, content, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at
         FROM exercise_docs
         WHERE user_id = $1
         ORDER BY updated_at DESC`,
        [userId],
      )
      return result.rows.map(mapDocRow)
    },

    async listAllDoneProgress(): Promise<
      Array<{ userId: string; exerciseCode: string; updatedAt: string }>
    > {
      await ensureSchema()
      const result = await pool.query<PgAllDoneProgressRow>(
        'SELECT user_id, exercise_code, updated_at FROM exercise_progress WHERE done = TRUE',
      )
      return result.rows.map((row) => ({
        userId: row.user_id,
        exerciseCode: row.exercise_code,
        updatedAt: toIso(row.updated_at),
      }))
    },

    async listStudents(): Promise<Array<{ id: string; name: string }>> {
      await ensureSchema()
      const result = await pool.query<PgStudentRow>(
        "SELECT id, name FROM users WHERE role = 'student' ORDER BY name ASC",
      )
      return result.rows.map((row) => ({
        id: row.id,
        name: row.name,
      }))
    },

    async listTopicOrders(): Promise<Record<string, Record<string, number>>> {
      await ensureSchema()
      const result = await pool.query<PgTopicOrderRow>(
        `SELECT topic, exercise_code, position
         FROM exercise_topic_order
         ORDER BY topic ASC, position ASC`,
      )
      const orders: Record<string, Record<string, number>> = {}
      for (const row of result.rows) {
        if (!orders[row.topic]) {
          orders[row.topic] = {}
        }
        orders[row.topic][row.exercise_code] = Number(row.position)
      }
      return orders
    },

    async setTopicOrder(topic: string, codes: string[], updatedBy: string): Promise<void> {
      await ensureSchema()
      const trimmedTopic = topic.trim()
      const trimmedBy = updatedBy.trim()
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await client.query('DELETE FROM exercise_topic_order WHERE topic = $1', [trimmedTopic])
        for (let i = 0; i < codes.length; i += 1) {
          await client.query(
            `INSERT INTO exercise_topic_order (topic, exercise_code, position, updated_by, updated_at)
             VALUES ($1, $2, $3, $4, now())`,
            [trimmedTopic, codes[i].trim(), i + 1, trimmedBy],
          )
        }
        await client.query('COMMIT')
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },

    async clearTopicOrder(topic: string): Promise<void> {
      await ensureSchema()
      await pool.query('DELETE FROM exercise_topic_order WHERE topic = $1', [topic.trim()])
    },
  }
}
