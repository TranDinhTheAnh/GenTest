import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import type { Project } from '../../shared/src/project.js'
import type { ProjectRepository } from '../src/models/project-repository.js'
import { createApp } from '../src/app.js'

function createMemoryRepository(): ProjectRepository {
  const projects = new Map<string, Project>()

  return {
    async list() {
      return [...projects.values()]
    },
    async findById(id) {
      return projects.get(id) ?? null
    },
    async create(input) {
      const project: Project = {
        id: randomUUID(),
        ...input,
        subtaskCount: 0,
        testCount: 0,
        updatedAt: new Date().toISOString(),
        status: 'draft',
      }
      projects.set(project.id, project)
      return project
    },
    async update(id, input) {
      const current = projects.get(id)
      if (!current) return null
      const updated = { ...current, ...input, updatedAt: new Date().toISOString() }
      projects.set(id, updated)
      return updated
    },
    async delete(id) {
      return projects.delete(id)
    },
  }
}

test('project routes support create, read, update and delete', async (context) => {
  const app = await createApp({
    projectRepository: createMemoryRepository(),
    logger: false,
  })
  context.after(() => app.close())

  const created = await app.inject({
    method: 'POST',
    url: '/api/v1/projects',
    payload: {
      name: '  Đồ thị  ',
      difficulty: 'hard',
      tags: [' Graph '],
    },
  })
  assert.equal(created.statusCode, 201)
  const project = created.json().data as Project
  assert.equal(project.name, 'Đồ thị')
  assert.deepEqual(project.tags, ['Graph'])

  const listed = await app.inject({ method: 'GET', url: '/api/v1/projects' })
  assert.equal(listed.statusCode, 200)
  assert.equal(listed.json().data[0].id, project.id)

  const updated = await app.inject({
    method: 'PATCH',
    url: `/api/v1/projects/${project.id}`,
    payload: { name: 'Đồ thị nâng cao' },
  })
  assert.equal(updated.statusCode, 200)
  assert.equal(updated.json().data.name, 'Đồ thị nâng cao')

  const removed = await app.inject({
    method: 'DELETE',
    url: `/api/v1/projects/${project.id}`,
  })
  assert.equal(removed.statusCode, 200)
  assert.deepEqual(removed.json().data, { deleted: true })

  const missing = await app.inject({
    method: 'GET',
    url: `/api/v1/projects/${project.id}`,
  })
  assert.equal(missing.statusCode, 404)
  assert.equal(missing.json().error.code, 'PROJECT_NOT_FOUND')
})

test('project routes reject invalid bodies and identifiers', async (context) => {
  const app = await createApp({
    projectRepository: createMemoryRepository(),
    logger: false,
  })
  context.after(() => app.close())

  const invalidBody = await app.inject({
    method: 'POST',
    url: '/api/v1/projects',
    payload: { name: '   ', difficulty: 'expert', tags: [] },
  })
  assert.equal(invalidBody.statusCode, 400)
  assert.equal(invalidBody.json().error.code, 'VALIDATION_ERROR')

  const invalidId = await app.inject({
    method: 'GET',
    url: '/api/v1/projects/not-a-uuid',
    headers: { 'x-request-id': 'invalid-project-id' },
  })
  assert.equal(invalidId.statusCode, 400)
  assert.equal(invalidId.json().error.requestId, 'invalid-project-id')
})
