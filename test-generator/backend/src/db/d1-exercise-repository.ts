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

type D1ExerciseDocRow = {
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
  reviewed_at: string | null
  created_at: string
  updated_at: string
}

type D1ExerciseDocMetaRow = Omit<D1ExerciseDocRow, 'content'>

type D1ApprovedDocCountRow = {
  user_id: string
  count: number
}

type D1ExerciseDocStatusRow = {
  exercise_code: string
  status: string
}

type D1UserDoneProgressRow = {
  exercise_code: string
  updated_at: string
}

type D1AllDoneProgressRow = {
  user_id: string
  exercise_code: string
  updated_at: string
}

type D1StudentRow = {
  id: string
  name: string
}

type D1TopicOrderRow = {
  topic: string
  exercise_code: string
  position: number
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

function mapDocMetaRow(row: D1ExerciseDocMetaRow): ExerciseDocMeta {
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
    reviewedAt: row.reviewed_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapDocRow(row: D1ExerciseDocRow): ExerciseDocRecord {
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
    reviewedAt: row.reviewed_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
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
CREATE INDEX IF NOT EXISTS exercise_additions_created_at_idx ON exercise_additions (created_at);
CREATE INDEX IF NOT EXISTS exercise_progress_user_idx ON exercise_progress (user_id);
CREATE INDEX IF NOT EXISTS exercise_solution_unlocks_unlocked_at_idx ON exercise_solution_unlocks (unlocked_at DESC);
CREATE INDEX IF NOT EXISTS exercise_docs_user_id_idx ON exercise_docs (user_id);
CREATE INDEX IF NOT EXISTS exercise_docs_status_idx ON exercise_docs (status);
CREATE INDEX IF NOT EXISTS exercise_docs_updated_at_idx ON exercise_docs (updated_at DESC);
CREATE TABLE IF NOT EXISTS exercise_topic_order (
  topic TEXT NOT NULL,
  exercise_code TEXT NOT NULL,
  position INTEGER NOT NULL,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (topic, exercise_code)
);
CREATE INDEX IF NOT EXISTS exercise_topic_order_topic_pos_idx ON exercise_topic_order (topic, position);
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

    async getDoc(userId: string, exerciseCode: string): Promise<ExerciseDocRecord | null> {
      await ensureSchema()
      const result = await client.query<D1ExerciseDocRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, content, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at
         FROM exercise_docs
         WHERE user_id = ? AND exercise_code = ?
         LIMIT 1`,
        [userId, exerciseCode.trim()],
      )
      const row = result.results[0]
      return row ? mapDocRow(row) : null
    },

    async listUserDocStatuses(userId: string): Promise<Record<string, ExerciseDocStatus>> {
      await ensureSchema()
      const result = await client.query<D1ExerciseDocStatusRow>(
        'SELECT exercise_code, status FROM exercise_docs WHERE user_id = ?',
        [userId],
      )
      const statuses: Record<string, ExerciseDocStatus> = {}
      for (const row of result.results) {
        statuses[row.exercise_code] = normalizeDocStatus(row.status)
      }
      return statuses
    },

    async upsertDoc(input: UpsertExerciseDocInput): Promise<ExerciseDocRecord> {
      await ensureSchema()
      const now = new Date().toISOString()
      const exerciseCode = input.exerciseCode.trim()
      // When a student resubmits a doc, clear stale review metadata (reviewed_by / reviewed_at)
      // while preserving teacher_feedback so past revision comments remain visible in the UI.
      await client.query(
        `INSERT INTO exercise_docs
          (id, user_id, user_name, user_email, exercise_code, exercise_title, content, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', NULL, NULL, ?, ?)
         ON CONFLICT(user_id, exercise_code) DO UPDATE SET
           user_name = excluded.user_name,
           user_email = excluded.user_email,
           exercise_title = excluded.exercise_title,
           content = excluded.content,
           status = excluded.status,
           reviewed_by = NULL,
           reviewed_at = NULL,
           updated_at = excluded.updated_at`,
        [
          input.id,
          input.userId,
          input.userName.trim(),
          input.userEmail.trim().toLowerCase(),
          exerciseCode,
          input.exerciseTitle.trim(),
          input.content,
          input.status,
          now,
          now,
        ],
      )
      const saved = await client.query<D1ExerciseDocRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, content, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at
         FROM exercise_docs
         WHERE user_id = ? AND exercise_code = ?
         LIMIT 1`,
        [input.userId, exerciseCode],
      )
      return mapDocRow(saved.results[0])
    },

    async listAllDocs(filter?: ListExerciseDocsFilter): Promise<ExerciseDocRecord[]> {
      await ensureSchema()
      const conditions: string[] = []
      const params: unknown[] = []
      if (filter?.status) {
        conditions.push('status = ?')
        params.push(filter.status)
      }
      if (filter?.userId) {
        conditions.push('user_id = ?')
        params.push(filter.userId)
      }
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
      let paginationClause = ''
      if (typeof filter?.limit === 'number' && Number.isFinite(filter.limit)) {
        const safeLimit = Math.max(1, Math.min(1000, Math.floor(filter.limit)))
        paginationClause += ' LIMIT ?'
        params.push(safeLimit)
      }
      if (typeof filter?.offset === 'number' && Number.isFinite(filter.offset)) {
        const safeOffset = Math.max(0, Math.floor(filter.offset))
        paginationClause += ' OFFSET ?'
        params.push(safeOffset)
      }
      const result = await client.query<D1ExerciseDocRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, content, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at
         FROM exercise_docs
         ${whereClause}
         ORDER BY updated_at DESC${paginationClause}`,
        params,
      )
      return result.results.map(mapDocRow)
    },

    async listAllDocMetas(filter?: ListExerciseDocsFilter): Promise<ExerciseDocMeta[]> {
      await ensureSchema()
      const conditions: string[] = []
      const params: unknown[] = []
      if (filter?.status) {
        conditions.push('status = ?')
        params.push(filter.status)
      }
      if (filter?.userId) {
        conditions.push('user_id = ?')
        params.push(filter.userId)
      }
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
      let paginationClause = ''
      if (typeof filter?.limit === 'number' && Number.isFinite(filter.limit)) {
        const safeLimit = Math.max(1, Math.min(1000, Math.floor(filter.limit)))
        paginationClause += ' LIMIT ?'
        params.push(safeLimit)
      }
      if (typeof filter?.offset === 'number' && Number.isFinite(filter.offset)) {
        const safeOffset = Math.max(0, Math.floor(filter.offset))
        paginationClause += ' OFFSET ?'
        params.push(safeOffset)
      }
      const result = await client.query<D1ExerciseDocMetaRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at
         FROM exercise_docs
         ${whereClause}
         ORDER BY updated_at DESC${paginationClause}`,
        params,
      )
      return result.results.map(mapDocMetaRow)
    },

    async countApprovedDocsByUser(): Promise<Array<{ userId: string; count: number }>> {
      await ensureSchema()
      const result = await client.query<D1ApprovedDocCountRow>(
        `SELECT user_id, COUNT(*) AS count
         FROM exercise_docs
         WHERE status = 'approved'
         GROUP BY user_id`,
      )
      return result.results.map((row) => ({
        userId: row.user_id,
        count: Number(row.count) || 0,
      }))
    },

    async findDocById(id: string): Promise<ExerciseDocRecord | null> {
      await ensureSchema()
      const result = await client.query<D1ExerciseDocRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, content, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at
         FROM exercise_docs
         WHERE id = ?
         LIMIT 1`,
        [id],
      )
      const row = result.results[0]
      return row ? mapDocRow(row) : null
    },

    async reviewDoc(
      id: string,
      input: ReviewExerciseDocInput,
    ): Promise<ExerciseDocRecord | null> {
      await ensureSchema()
      const now = new Date().toISOString()
      const result = await client.query(
        `UPDATE exercise_docs
         SET status = ?, teacher_feedback = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
         WHERE id = ?`,
        [input.status, input.teacherFeedback, input.reviewedBy.trim(), now, now, id],
      )
      if ((result.meta?.changes ?? 0) === 0) {
        return null
      }
      const updated = await client.query<D1ExerciseDocRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, content, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at
         FROM exercise_docs
         WHERE id = ?
         LIMIT 1`,
        [id],
      )
      const row = updated.results[0]
      return row ? mapDocRow(row) : null
    },

    async listUserDoneProgress(
      userId: string,
    ): Promise<Array<{ exerciseCode: string; updatedAt: string }>> {
      await ensureSchema()
      const result = await client.query<D1UserDoneProgressRow>(
        'SELECT exercise_code, updated_at FROM exercise_progress WHERE user_id = ? AND done = 1',
        [userId],
      )
      return result.results.map((row) => ({
        exerciseCode: row.exercise_code,
        updatedAt: row.updated_at,
      }))
    },

    async listUserDocs(userId: string): Promise<ExerciseDocRecord[]> {
      await ensureSchema()
      const result = await client.query<D1ExerciseDocRow>(
        `SELECT id, user_id, user_name, user_email, exercise_code, exercise_title, content, status, teacher_feedback, reviewed_by, reviewed_at, created_at, updated_at
         FROM exercise_docs
         WHERE user_id = ?
         ORDER BY updated_at DESC`,
        [userId],
      )
      return result.results.map(mapDocRow)
    },

    async listAllDoneProgress(): Promise<
      Array<{ userId: string; exerciseCode: string; updatedAt: string }>
    > {
      await ensureSchema()
      const result = await client.query<D1AllDoneProgressRow>(
        'SELECT user_id, exercise_code, updated_at FROM exercise_progress WHERE done = 1',
      )
      return result.results.map((row) => ({
        userId: row.user_id,
        exerciseCode: row.exercise_code,
        updatedAt: row.updated_at,
      }))
    },

    async listStudents(): Promise<Array<{ id: string; name: string }>> {
      await ensureSchema()
      const result = await client.query<D1StudentRow>(
        "SELECT id, name FROM users WHERE role = 'student' ORDER BY name ASC",
      )
      return result.results.map((row) => ({
        id: row.id,
        name: row.name,
      }))
    },

    async listTopicOrders(): Promise<Record<string, Record<string, number>>> {
      await ensureSchema()
      const result = await client.query<D1TopicOrderRow>(
        `SELECT topic, exercise_code, position
         FROM exercise_topic_order
         ORDER BY topic ASC, position ASC`,
      )
      const orders: Record<string, Record<string, number>> = {}
      for (const row of result.results) {
        if (!orders[row.topic]) {
          orders[row.topic] = {}
        }
        orders[row.topic][row.exercise_code] = Number(row.position)
      }
      return orders
    },

    async setTopicOrder(topic: string, codes: string[], updatedBy: string): Promise<void> {
      await ensureSchema()
      const now = new Date().toISOString()
      const trimmedTopic = topic.trim()
      const trimmedBy = updatedBy.trim()
      await client.query('DELETE FROM exercise_topic_order WHERE topic = ?', [trimmedTopic])
      for (let i = 0; i < codes.length; i += 1) {
        await client.query(
          `INSERT INTO exercise_topic_order (topic, exercise_code, position, updated_by, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
          [trimmedTopic, codes[i].trim(), i + 1, trimmedBy, now],
        )
      }
    },

    async clearTopicOrder(topic: string): Promise<void> {
      await ensureSchema()
      await client.query('DELETE FROM exercise_topic_order WHERE topic = ?', [topic.trim()])
    },
  }
}
