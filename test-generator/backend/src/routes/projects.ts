import type { FastifyInstance, FastifyRequest } from 'fastify'
import type {
  CreateProjectInput,
  UpdateProjectInput,
} from '../../../shared/src/project.js'
import type { AuthService } from '../services/auth-service.js'
import type { ProjectService } from '../services/project-service.js'
import { requireAuth } from './auth.js'

const projectIdParamsSchema = {
  type: 'object',
  required: ['id'],
  additionalProperties: false,
  properties: { id: { type: 'string', format: 'uuid' } },
} as const

const createProjectSchema = {
  type: 'object',
  required: ['name', 'difficulty', 'tags'],
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 120, pattern: '\\S' },
    difficulty: {
      type: 'string',
      enum: ['easy', 'medium', 'hard', 'very-hard'],
    },
    tags: {
      type: 'array',
      maxItems: 10,
      items: { type: 'string', minLength: 1, maxLength: 40, pattern: '\\S' },
    },
  },
} as const

const updateProjectSchema = {
  type: 'object',
  minProperties: 1,
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 120, pattern: '\\S' },
    difficulty: {
      type: 'string',
      enum: ['easy', 'medium', 'hard', 'very-hard'],
    },
    tags: {
      type: 'array',
      maxItems: 10,
      items: { type: 'string', minLength: 1, maxLength: 40, pattern: '\\S' },
    },
  },
} as const

export async function registerProjectRoutes(
  app: FastifyInstance,
  service: ProjectService,
  authService?: AuthService,
) {
  const resolveOwnerId = async (
    request: FastifyRequest,
  ): Promise<string | undefined> => {
    if (!authService) return undefined
    const user = await requireAuth(request, authService)
    return user.id
  }

  app.get('/api/v1/projects', async (request) => {
    const ownerId = await resolveOwnerId(request)
    return { data: await service.list(ownerId) }
  })

  app.post<{ Body: CreateProjectInput }>(
    '/api/v1/projects',
    { schema: { body: createProjectSchema } },
    async (request, reply) => {
      const ownerId = await resolveOwnerId(request)
      const project = await service.create(request.body, ownerId)
      return reply.code(201).send({ data: project })
    },
  )

  app.get<{ Params: { id: string } }>(
    '/api/v1/projects/:id',
    { schema: { params: projectIdParamsSchema } },
    async (request) => {
      const ownerId = await resolveOwnerId(request)
      return { data: await service.get(request.params.id, ownerId) }
    },
  )

  app.patch<{ Params: { id: string }; Body: UpdateProjectInput }>(
    '/api/v1/projects/:id',
    { schema: { params: projectIdParamsSchema, body: updateProjectSchema } },
    async (request) => {
      const ownerId = await resolveOwnerId(request)
      return {
        data: await service.update(request.params.id, request.body, ownerId),
      }
    },
  )

  app.delete<{ Params: { id: string } }>(
    '/api/v1/projects/:id',
    { schema: { params: projectIdParamsSchema } },
    async (request) => {
      const ownerId = await resolveOwnerId(request)
      await service.delete(request.params.id, ownerId)
      return { data: { deleted: true } }
    },
  )
}
