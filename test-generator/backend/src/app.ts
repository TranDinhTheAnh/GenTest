import type { IncomingMessage, ServerResponse } from 'node:http'
import cors from '@fastify/cors'
import multipart from '@fastify/multipart'
import Fastify, { type FastifyInstance } from 'fastify'
import type { ExerciseRepository } from './models/exercise-repository.js'
import type { LearningProfileRepository } from './models/learning-profile-repository.js'
import type { ProjectRepository } from './models/project-repository.js'
import type { UserRepository } from './models/user-repository.js'
import { registerAIRoutes } from './routes/ai.js'
import { registerAuthRoutes } from './routes/auth.js'
import { registerExerciseRoutes } from './routes/exercises.js'
import { registerProjectRoutes } from './routes/projects.js'
import {
  AIServiceError,
  createDeepSeekAIService,
  type AIService,
} from './services/ai-service.js'
import {
  AuthError,
  createAuthService,
  createInMemoryUserRepository,
} from './services/auth-service.js'
import {
  createExerciseService,
  createInMemoryExerciseRepository,
  ExerciseError,
} from './services/exercise-service.js'
import type { ExerciseSheetLoader } from './services/exercise-sheet.js'
import {
  createInMemoryLearningProfileRepository,
  createLearningProfileService,
} from './services/learning-profile-service.js'
import {
  createProjectService,
  InvalidProjectInputError,
  ProjectNotFoundError,
} from './services/project-service.js'

export type CorsOriginOption = string | string[] | boolean

export function parseCorsOrigin(raw?: string): CorsOriginOption {
  const value = raw?.trim()
  if (!value) return 'http://localhost:5173'
  if (value === '*') return true
  const origins = value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
  if (origins.length === 0) return 'http://localhost:5173'
  return origins.length === 1 ? origins[0] : origins
}

type CreateAppOptions = {
  projectRepository: ProjectRepository
  userRepository?: UserRepository
  exerciseRepository?: ExerciseRepository
  learningProfileRepository?: LearningProfileRepository
  exerciseSheetLoader?: ExerciseSheetLoader
  aiService?: AIService
  corsOrigin?: CorsOriginOption
  logger?: boolean
}

export async function createApp({
  projectRepository,
  userRepository = createInMemoryUserRepository(),
  exerciseRepository = createInMemoryExerciseRepository(),
  learningProfileRepository = createInMemoryLearningProfileRepository(),
  exerciseSheetLoader,
  aiService = createDeepSeekAIService(),
  corsOrigin = 'http://localhost:5173',
  logger = true,
}: CreateAppOptions) {
  const app = Fastify({
    logger: logger && {
      redact: ['req.headers.authorization', 'req.headers.cookie'],
    },
    requestIdHeader: 'x-request-id',
  })

  await app.register(cors, {
    origin: corsOrigin,
    credentials: true,
  })
  await app.register(multipart, {
    limits: {
      files: 1,
      fields: 5,
      parts: 6,
      fieldSize: 48000,
      fileSize: 8 * 1024 * 1024,
    },
  })

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AIServiceError) {
      if (error.statusCode >= 500) {
        request.log.error(
          { errorCode: error.code, requestId: request.id },
          'AI provider request failed',
        )
      }
      return reply.code(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          requestId: request.id,
        },
      })
    }

    if (error instanceof AuthError) {
      return reply.code(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          requestId: request.id,
        },
      })
    }

    if (error instanceof ExerciseError) {
      return reply.code(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          requestId: request.id,
        },
      })
    }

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

  app.get('/', async () => ({
    data: { service: 'gentest-backend', status: 'ok' },
  }))
  app.get('/health', async () => ({ data: { status: 'ok' } }))
  const authService = createAuthService(userRepository)
  const learningProfileService = createLearningProfileService(
    learningProfileRepository,
    async (input) => {
      if (!aiService.synthesizeLearningProfile) {
        return { weaknesses: input.previousProfile?.weaknesses ?? [], improvementPlan: input.previousProfile?.improvementPlan ?? [] }
      }
      return aiService.synthesizeLearningProfile(input)
    },
  )
  await registerAuthRoutes(app, authService, learningProfileService)
  await registerExerciseRoutes(
    app,
    createExerciseService(exerciseRepository, exerciseSheetLoader),
    authService,
  )
  await registerProjectRoutes(app, createProjectService(projectRepository))
  await registerAIRoutes(app, aiService, {
    authService,
    learningProfileService,
  })

  return app
}

let vercelAppPromise: Promise<FastifyInstance> | undefined

function getVercelApp(): Promise<FastifyInstance> {
  if (!vercelAppPromise) {
    vercelAppPromise = (async () => {
      const { createProjectRepositoryFromEnv } = await import(
        './db/create-project-repository.js'
      )
      const db = createProjectRepositoryFromEnv()
      const app = await createApp({
        projectRepository: db.repository,
        userRepository: db.userRepository,
        exerciseRepository: db.exerciseRepository,
        learningProfileRepository: db.learningProfileRepository,
        corsOrigin: parseCorsOrigin(process.env.CORS_ORIGIN),
      })
      await app.ready()
      return app
    })().catch((error) => {
      vercelAppPromise = undefined
      throw error
    })
  }
  return vercelAppPromise
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  const app = await getVercelApp()
  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      res.off('finish', onDone)
      res.off('close', onDone)
      res.off('error', onError)
    }
    const onDone = () => {
      cleanup()
      resolve()
    }
    const onError = (error: Error) => {
      cleanup()
      reject(error)
    }
    res.once('finish', onDone)
    res.once('close', onDone)
    res.once('error', onError)
    app.server.emit('request', req, res)
  })
}
