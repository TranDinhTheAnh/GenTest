import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import type { Project } from '../../shared/src/project.js'
import type { ProjectRepository } from '../src/models/project-repository.js'
import { createInMemoryUserRepository } from '../src/services/auth-service.js'
import { createApp } from '../src/app.js'

function createMemoryRepository(): ProjectRepository {
  const projects = new Map<string, { project: Project; ownerId?: string }>()

  return {
    async list(ownerId) {
      return [...projects.values()]
        .filter((entry) => ownerId === undefined || entry.ownerId === ownerId)
        .map((entry) => entry.project)
    },
    async findById(id, ownerId) {
      const entry = projects.get(id)
      if (!entry) return null
      if (ownerId !== undefined && entry.ownerId !== ownerId) return null
      return entry.project
    },
    async create(input, ownerId) {
      const project: Project = {
        id: randomUUID(),
        ...input,
        subtaskCount: 0,
        testCount: 0,
        updatedAt: new Date().toISOString(),
        status: 'draft',
      }
      projects.set(project.id, { project, ownerId })
      return project
    },
    async update(id, input, ownerId) {
      const entry = projects.get(id)
      if (!entry) return null
      if (ownerId !== undefined && entry.ownerId !== ownerId) return null
      const updated = { ...entry.project, ...input, updatedAt: new Date().toISOString() }
      projects.set(id, { project: updated, ownerId: entry.ownerId })
      return updated
    },
    async delete(id, ownerId) {
      const entry = projects.get(id)
      if (!entry) return false
      if (ownerId !== undefined && entry.ownerId !== ownerId) return false
      return projects.delete(id)
    },
  }
}

function extractCookie(setCookie: string | string[] | undefined): string {
  const first = Array.isArray(setCookie) ? setCookie[0] : setCookie
  assert.ok(first, 'expected Set-Cookie header')
  return first.split(';')[0]
}

test('project routes support create, read, update and delete', async (context) => {
  const app = await createApp({
    projectRepository: createMemoryRepository(),
    userRepository: createInMemoryUserRepository(),
    logger: false,
  })
  context.after(() => app.close())

  // Unauthenticated access is rejected
  const unauthList = await app.inject({ method: 'GET', url: '/api/v1/projects' })
  assert.equal(unauthList.statusCode, 401)

  // Register User A and User B
  const regA = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: {
      name: 'User A',
      email: 'usera@testgen.local',
      password: 'Password123!',
    },
  })
  assert.equal(regA.statusCode, 201)
  const cookieA = extractCookie(regA.headers['set-cookie'])

  const regB = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: {
      name: 'User B',
      email: 'userb@testgen.local',
      password: 'Password123!',
    },
  })
  assert.equal(regB.statusCode, 201)
  const cookieB = extractCookie(regB.headers['set-cookie'])

  const created = await app.inject({
    method: 'POST',
    url: '/api/v1/projects',
    headers: { cookie: cookieA },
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

  const listed = await app.inject({
    method: 'GET',
    url: '/api/v1/projects',
    headers: { cookie: cookieA },
  })
  assert.equal(listed.statusCode, 200)
  assert.equal(listed.json().data[0].id, project.id)

  // User B cannot access User A's project
  const userBGet = await app.inject({
    method: 'GET',
    url: `/api/v1/projects/${project.id}`,
    headers: { cookie: cookieB },
  })
  assert.equal(userBGet.statusCode, 404)

  const updated = await app.inject({
    method: 'PATCH',
    url: `/api/v1/projects/${project.id}`,
    headers: { cookie: cookieA },
    payload: { name: 'Đồ thị nâng cao' },
  })
  assert.equal(updated.statusCode, 200)
  assert.equal(updated.json().data.name, 'Đồ thị nâng cao')

  const removed = await app.inject({
    method: 'DELETE',
    url: `/api/v1/projects/${project.id}`,
    headers: { cookie: cookieA },
  })
  assert.equal(removed.statusCode, 200)
  assert.deepEqual(removed.json().data, { deleted: true })

  const missing = await app.inject({
    method: 'GET',
    url: `/api/v1/projects/${project.id}`,
    headers: { cookie: cookieA },
  })
  assert.equal(missing.statusCode, 404)
  assert.equal(missing.json().error.code, 'PROJECT_NOT_FOUND')
})

test('project routes reject invalid bodies and identifiers', async (context) => {
  const app = await createApp({
    projectRepository: createMemoryRepository(),
    userRepository: createInMemoryUserRepository(),
    logger: false,
  })
  context.after(() => app.close())

  const reg = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: {
      name: 'User C',
      email: 'userc@testgen.local',
      password: 'Password123!',
    },
  })
  assert.equal(reg.statusCode, 201)
  const cookie = extractCookie(reg.headers['set-cookie'])

  const invalidBody = await app.inject({
    method: 'POST',
    url: '/api/v1/projects',
    headers: { cookie },
    payload: { name: '   ', difficulty: 'expert', tags: [] },
  })
  assert.equal(invalidBody.statusCode, 400)
  assert.equal(invalidBody.json().error.code, 'VALIDATION_ERROR')

  const invalidId = await app.inject({
    method: 'GET',
    url: '/api/v1/projects/not-a-uuid',
    headers: { cookie, 'x-request-id': 'invalid-project-id' },
  })
  assert.equal(invalidId.statusCode, 400)
  assert.equal(invalidId.json().error.requestId, 'invalid-project-id')
})
