import { randomUUID } from 'node:crypto'
import type {
  CreateProjectInput,
  Project,
  UpdateProjectInput,
} from '../../../shared/src/project.js'
import type { ProjectRepository } from '../models/project-repository.js'
import type { D1Client } from './d1-client.js'

type D1ProjectRow = {
  id: string
  name: string
  tags: string | string[]
  difficulty: Project['difficulty']
  subtask_count: number
  test_count: number
  updated_at: string
  status: 'draft'
}

function parseTags(rawTags: string | string[]): string[] {
  if (Array.isArray(rawTags)) return rawTags
  try {
    const parsed: unknown = JSON.parse(rawTags)
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')) {
      return parsed
    }
  } catch {
    // Fallback to empty array if stored JSON is unexpectedly malformed.
  }
  return []
}

function normalizeTimestamp(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toISOString()
}

function toProject(row: D1ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    tags: parseTags(row.tags),
    difficulty: row.difficulty,
    subtaskCount: Number(row.subtask_count),
    testCount: Number(row.test_count),
    updatedAt: normalizeTimestamp(row.updated_at),
    status: row.status,
  }
}

export function createD1ProjectRepository(client: D1Client): ProjectRepository {
  return {
    async list() {
      const result = await client.query<D1ProjectRow>(
        `SELECT id, name, tags, difficulty, subtask_count, test_count, updated_at, status
         FROM projects
         ORDER BY updated_at DESC, id`,
      )
      return result.results.map(toProject)
    },

    async findById(id) {
      const result = await client.query<D1ProjectRow>(
        `SELECT id, name, tags, difficulty, subtask_count, test_count, updated_at, status
         FROM projects
         WHERE id = ?`,
        [id],
      )
      return result.results[0] ? toProject(result.results[0]) : null
    },

    async create(input: CreateProjectInput) {
      const id = randomUUID()
      const now = new Date().toISOString()
      const result = await client.query<D1ProjectRow>(
        `INSERT INTO projects (id, name, tags, difficulty, updated_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         RETURNING id, name, tags, difficulty, subtask_count, test_count, updated_at, status`,
        [id, input.name, JSON.stringify(input.tags), input.difficulty, now, now],
      )
      return toProject(result.results[0])
    },

    async update(id: string, input: UpdateProjectInput) {
      const fields: string[] = []
      const values: unknown[] = []

      if (input.name !== undefined) {
        fields.push('name = ?')
        values.push(input.name)
      }
      if (input.tags !== undefined) {
        fields.push('tags = ?')
        values.push(JSON.stringify(input.tags))
      }
      if (input.difficulty !== undefined) {
        fields.push('difficulty = ?')
        values.push(input.difficulty)
      }
      if (fields.length === 0) return this.findById(id)

      fields.push('updated_at = ?')
      values.push(new Date().toISOString())
      values.push(id)

      const result = await client.query<D1ProjectRow>(
        `UPDATE projects
         SET ${fields.join(', ')}
         WHERE id = ?
         RETURNING id, name, tags, difficulty, subtask_count, test_count, updated_at, status`,
        values,
      )
      return result.results[0] ? toProject(result.results[0]) : null
    },

    async delete(id) {
      const result = await client.query<{ id: string }>(
        'DELETE FROM projects WHERE id = ? RETURNING id',
        [id],
      )
      return result.results.length === 1 || (result.meta?.changes ?? 0) > 0
    },
  }
}
