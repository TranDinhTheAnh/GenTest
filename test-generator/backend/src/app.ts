import cors from '@fastify/cors'
import Fastify from 'fastify'
import type { ProjectRepository } from './models/project-repository.js'
import { registerProjectRoutes } from './routes/projects.js'
import {
  createProjectService,
  InvalidProjectInputError,
  ProjectNotFoundError,
} from './services/project-service.js'

type CreateAppOptions = {
  projectRepository: ProjectRepository
  corsOrigin?: string
  logger?: boolean
}

export async function createApp({
  projectRepository,
  corsOrigin = 'http://localhost:5173',
  logger = true,
}: CreateAppOptions) {
  const app = Fastify({
    logger: logger && {
      redact: ['req.headers.authorization', 'req.headers.cookie'],
    },
    requestIdHeader: 'x-request-id',
  })

  await app.register(cors, { origin: corsOrigin })

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ProjectNotFoundError) {
      return reply.code(404).send({
        error: {
          code: 'PROJECT_NOT_FOUND',
          message: error.message,
          requestId: request.id,
        },
      })
    }

    if (error instanceof InvalidProjectInputError) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: error.message,
          requestId: request.id,
        },
      })
    }

    const statusCode =
      typeof error === 'object' &&
      error !== null &&
      'statusCode' in error &&
      typeof error.statusCode === 'number'
        ? error.statusCode
        : undefined
    if (statusCode && statusCode >= 400 && statusCode < 500) {
      return reply.code(statusCode).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Dữ liệu yêu cầu không hợp lệ.',
          requestId: request.id,
        },
      })
    }

    request.log.error(
      {
        errorName: error instanceof Error ? error.name : 'UnknownError',
        requestId: request.id,
      },
      'Unhandled API error',
    )
    return reply.code(500).send({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Đã xảy ra lỗi máy chủ.',
        requestId: request.id,
      },
    })
  })

  app.get('/health', async () => ({ data: { status: 'ok' } }))
  await registerProjectRoutes(app, createProjectService(projectRepository))

  return app
}
