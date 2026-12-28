import type {
  ImprovementStep,
  LearningProfile,
  LearningWeakness,
} from '../../../shared/src/learning-profile.js'
import type {
  LearningProfileRepository,
  SaveLearningProfileInput,
} from '../models/learning-profile-repository.js'
import type { D1Client } from './d1-client.js'

type D1LearningProfileRow = {
  user_id: string
  weaknesses_json: string
  improvement_plan_json: string
  analysis_count: number | string
  updated_at: string
}

const schemaSql = `
CREATE TABLE IF NOT EXISTS student_learning_profiles (
  user_id TEXT PRIMARY KEY,
  weaknesses_json TEXT NOT NULL DEFAULT '[]',
  improvement_plan_json TEXT NOT NULL DEFAULT '[]',
  analysis_count INTEGER NOT NULL DEFAULT 0 CHECK (analysis_count >= 0),
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS student_learning_profiles_updated_at_idx
  ON student_learning_profiles (updated_at DESC);
`

function safeParseArray<T>(raw: string): T[] {
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

function mapRow(row: D1LearningProfileRow): LearningProfile {
  return {
    userId: row.user_id,
    weaknesses: safeParseArray<LearningWeakness>(row.weaknesses_json),
    improvementPlan: safeParseArray<ImprovementStep>(row.improvement_plan_json),
    analysisCount: Number(row.analysis_count) || 0,
    updatedAt: row.updated_at,
  }
}

export function createD1LearningProfileRepository(
  client: D1Client,
): LearningProfileRepository {
  let schemaPromise: Promise<void> | undefined

  const ensureSchema = () => {
    if (!schemaPromise) {
      schemaPromise = client
        .executeBatch(schemaSql)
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
      const result = await client.query<D1LearningProfileRow>(
        `SELECT user_id, weaknesses_json, improvement_plan_json, analysis_count, updated_at
         FROM student_learning_profiles
         WHERE user_id = ?`,
        [userId],
      )
      return result.results[0] ? mapRow(result.results[0]) : null
    },

    async upsert(input: SaveLearningProfileInput) {
      await ensureSchema()
      await client.query(
        `INSERT INTO student_learning_profiles (
           user_id, weaknesses_json, improvement_plan_json, analysis_count, updated_at
         )
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (user_id) DO UPDATE SET
           weaknesses_json = excluded.weaknesses_json,
           improvement_plan_json = excluded.improvement_plan_json,
           analysis_count = excluded.analysis_count,
           updated_at = excluded.updated_at`,
        [
          input.userId,
          JSON.stringify(input.weaknesses),
          JSON.stringify(input.improvementPlan),
          input.analysisCount,
          input.updatedAt,
        ],
      )
      return {
        userId: input.userId,
        weaknesses: input.weaknesses,
        improvementPlan: input.improvementPlan,
        analysisCount: input.analysisCount,
        updatedAt: input.updatedAt,
      }
    },

    async incrementAnalysisCount(userId, updatedAt) {
      await ensureSchema()
      await client.query(
        `INSERT INTO student_learning_profiles (
           user_id, weaknesses_json, improvement_plan_json, analysis_count, updated_at
         )
         VALUES (?, '[]', '[]', 1, ?)
         ON CONFLICT (user_id) DO UPDATE SET
           analysis_count = student_learning_profiles.analysis_count + 1,
           updated_at = excluded.updated_at`,
        [userId, updatedAt],
      )
      const saved = await this.getByUserId(userId)
      return (
        saved ?? {
          userId,
          weaknesses: [],
          improvementPlan: [],
          analysisCount: 1,
          updatedAt,
        }
      )
    },

    async deleteByUserId(userId) {
      await ensureSchema()
      await client.query(
        'DELETE FROM student_learning_profiles WHERE user_id = ?',
        [userId],
      )
    },
  }
}
