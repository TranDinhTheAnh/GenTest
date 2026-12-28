import type { Pool } from 'pg'
import type {
  ImprovementStep,
  LearningProfile,
  LearningWeakness,
} from '../../../shared/src/learning-profile.js'
import type {
  LearningProfileRepository,
  SaveLearningProfileInput,
} from '../models/learning-profile-repository.js'

type PgLearningProfileRow = {
  user_id: string
  weaknesses_json: string
  improvement_plan_json: string
  analysis_count: number | string
  updated_at: Date | string
}

const schemaSql = `
CREATE TABLE IF NOT EXISTS student_learning_profiles (
  user_id text PRIMARY KEY,
  weaknesses_json text NOT NULL DEFAULT '[]',
  improvement_plan_json text NOT NULL DEFAULT '[]',
  analysis_count integer NOT NULL DEFAULT 0 CHECK (analysis_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_learning_profiles_updated_at_idx
  ON student_learning_profiles (updated_at DESC);
`

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function safeParseArray<T>(raw: string): T[] {
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

function mapRow(row: PgLearningProfileRow): LearningProfile {
  return {
    userId: row.user_id,
    weaknesses: safeParseArray<LearningWeakness>(row.weaknesses_json),
    improvementPlan: safeParseArray<ImprovementStep>(row.improvement_plan_json),
    analysisCount: Number(row.analysis_count) || 0,
    updatedAt: toIsoString(row.updated_at),
  }
}

export function createPostgresLearningProfileRepository(
  pool: Pool,
): LearningProfileRepository {
  let schemaPromise: Promise<void> | undefined

  const ensureSchema = () => {
    if (!schemaPromise) {
      schemaPromise = pool
        .query(schemaSql)
        .then(() => undefined)
        .catch((error) => {
          schemaPromise = undefined
          throw error
        })
    }
    return schemaPromise
  }

  return {
    async getByUserId(userId) {
      await ensureSchema()
      const { rows } = await pool.query<PgLearningProfileRow>(
        `SELECT user_id, weaknesses_json, improvement_plan_json, analysis_count, updated_at
         FROM student_learning_profiles
         WHERE user_id = $1`,
        [userId],
      )
      return rows[0] ? mapRow(rows[0]) : null
    },

    async upsert(input: SaveLearningProfileInput) {
      await ensureSchema()
      const { rows } = await pool.query<PgLearningProfileRow>(
        `INSERT INTO student_learning_profiles (
           user_id, weaknesses_json, improvement_plan_json, analysis_count, updated_at
         )
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id) DO UPDATE SET
           weaknesses_json = EXCLUDED.weaknesses_json,
           improvement_plan_json = EXCLUDED.improvement_plan_json,
           analysis_count = EXCLUDED.analysis_count,
           updated_at = EXCLUDED.updated_at
         RETURNING user_id, weaknesses_json, improvement_plan_json, analysis_count, updated_at`,
        [
          input.userId,
          JSON.stringify(input.weaknesses),
          JSON.stringify(input.improvementPlan),
          input.analysisCount,
          input.updatedAt,
        ],
      )
      return mapRow(rows[0])
    },

    async incrementAnalysisCount(userId, updatedAt) {
      await ensureSchema()
      const { rows } = await pool.query<PgLearningProfileRow>(
        `INSERT INTO student_learning_profiles (
           user_id, weaknesses_json, improvement_plan_json, analysis_count, updated_at
         )
         VALUES ($1, '[]', '[]', 1, $2)
         ON CONFLICT (user_id) DO UPDATE SET
           analysis_count = student_learning_profiles.analysis_count + 1,
           updated_at = EXCLUDED.updated_at
         RETURNING user_id, weaknesses_json, improvement_plan_json, analysis_count, updated_at`,
        [userId, updatedAt],
      )
      return mapRow(rows[0])
    },

    async deleteByUserId(userId) {
      await ensureSchema()
      await pool.query(
        'DELETE FROM student_learning_profiles WHERE user_id = $1',
        [userId],
      )
    },
  }
}
