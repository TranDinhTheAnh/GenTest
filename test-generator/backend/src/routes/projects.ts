import type { FastifyInstance } from 'fastify'
import type {
  CreateProjectInput,
  UpdateProjectInput,
} from '../../../shared/src/project.js'
import type { ProjectService } from '../services/project-service.js'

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
) {
  app.get('/api/v1/projects', async () => ({
    data: await service.list(),
  }))

  app.post<{ Body: CreateProjectInput }>(
    '/api/v1/projects',
    { schema: { body: createProjectSchema } },
    async (request, reply) => {
      const project = await service.create(request.body)
      return reply.code(201).send({ data: project })
    },
  )

  app.get<{ Params: { id: string } }>(
    '/api/v1/projects/:id',
    { schema: { params: projectIdParamsSchema } },
    async (request) => ({ data: await service.get(request.params.id) }),
  )

  app.patch<{ Params: { id: string }; Body: UpdateProjectInput }>(
    '/api/v1/projects/:id',
    { schema: { params: projectIdParamsSchema, body: updateProjectSchema } },
    async (request) => ({
      data: await service.update(request.params.id, request.body),
    }),
  )

  app.delete<{ Params: { id: string } }>(
    '/api/v1/projects/:id',
    { schema: { params: projectIdParamsSchema } },
    async (request) => {
      await service.delete(request.params.id)
      return { data: { deleted: true } }
    },
  )
}
