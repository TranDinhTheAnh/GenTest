import type { Pool } from 'pg'
import type {
  CreateProjectInput,
  Project,
  UpdateProjectInput,
} from '../../../shared/src/project.js'
import type { ProjectRepository } from '../models/project-repository.js'

type ProjectRow = {
  id: string
  name: string
  tags: string[]
  difficulty: Project['difficulty']
  subtask_count: number
  test_count: number
  updated_at: Date
  status: 'draft'
}

function toProject(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    tags: row.tags,
    difficulty: row.difficulty,
    subtaskCount: row.subtask_count,
    testCount: row.test_count,
    updatedAt: row.updated_at.toISOString(),
    status: row.status,
  }
}

export function createPostgresProjectRepository(pool: Pool): ProjectRepository {
  return {
    async list() {
      const result = await pool.query<ProjectRow>(
        `SELECT id, name, tags, difficulty, subtask_count, test_count, updated_at, status
         FROM projects
         ORDER BY updated_at DESC, id`,
      )
      return result.rows.map(toProject)
    },

    async findById(id) {
      const result = await pool.query<ProjectRow>(
        `SELECT id, name, tags, difficulty, subtask_count, test_count, updated_at, status
         FROM projects
         WHERE id = $1`,
        [id],
      )
      return result.rows[0] ? toProject(result.rows[0]) : null
    },

    async create(input: CreateProjectInput) {
      const result = await pool.query<ProjectRow>(
        `INSERT INTO projects (name, tags, difficulty)
         VALUES ($1, $2::jsonb, $3)
         RETURNING id, name, tags, difficulty, subtask_count, test_count, updated_at, status`,
        [input.name, JSON.stringify(input.tags), input.difficulty],
      )
      return toProject(result.rows[0])
    },

    async update(id: string, input: UpdateProjectInput) {
      const fields: string[] = []
      const values: unknown[] = [id]

      if (input.name !== undefined) {
        values.push(input.name)
        fields.push(`name = $${values.length}`)
      }
      if (input.tags !== undefined) {
        values.push(JSON.stringify(input.tags))
        fields.push(`tags = $${values.length}::jsonb`)
      }
      if (input.difficulty !== undefined) {
        values.push(input.difficulty)
        fields.push(`difficulty = $${values.length}`)
      }
      if (fields.length === 0) return this.findById(id)

      fields.push('updated_at = now()')
      const result = await pool.query<ProjectRow>(
        `UPDATE projects
         SET ${fields.join(', ')}
         WHERE id = $1
         RETURNING id, name, tags, difficulty, subtask_count, test_count, updated_at, status`,
        values,
      )
      return result.rows[0] ? toProject(result.rows[0]) : null
    },

    async delete(id) {
      const result = await pool.query('DELETE FROM projects WHERE id = $1', [id])
      return result.rowCount === 1
    },
  }
}
