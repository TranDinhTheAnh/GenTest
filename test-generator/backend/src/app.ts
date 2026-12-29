import type { IncomingMessage, ServerResponse } from 'node:http'
import cors from '@fastify/cors'
import multipart from '@fastify/multipart'
import Fastify, { type FastifyInstance } from 'fastify'
import { D1ClientError } from './db/d1-client.js'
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
  if (value === '*') {
    throw new Error(
      'CORS_ORIGIN không được phép đặt là "*" khi bật credentials.',
    )
  }
  const origins = value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
  if (origins.includes('*')) {
    throw new Error(
      'CORS_ORIGIN không được phép chứa "*" khi bật credentials.',
    )
  }
  if (origins.length === 0) return 'http://localhost:5173'
  return origins.length === 1 ? origins[0] : origins
}

export type RateLimitResult = {
  allowed: boolean
  retryAfterSeconds: number
}

export interface InMemoryRateLimiter {
  check(key: string): RateLimitResult
}

export function createInMemoryRateLimiter(options: {
  windowMs: number
  maxRequests: number
}): InMemoryRateLimiter {
  const hits = new Map<string, number[]>()
  const { windowMs, maxRequests } = options

  return {
    check(key: string): RateLimitResult {
      const now = Date.now()
      const cutoff = now - windowMs
      const timestamps = (hits.get(key) ?? []).filter((ts) => ts > cutoff)

      if (timestamps.length >= maxRequests) {
        const oldest = timestamps[0] ?? now
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((oldest + windowMs - now) / 1000),
        )
        hits.set(key, timestamps)
        return { allowed: false, retryAfterSeconds }
      }

      timestamps.push(now)
      hits.set(key, timestamps)

      // Opportunistic cleanup to keep memory bounded.
      if (hits.size > 5000) {
        for (const [entryKey, entryTs] of hits) {
          const active = entryTs.filter((ts) => ts > cutoff)
          if (active.length === 0) hits.delete(entryKey)
          else hits.set(entryKey, active)
        }
      }

      return { allowed: true, retryAfterSeconds: 0 }
    },
  }
}

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const AUTH_RATE_LIMITED_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/change-password',
])

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
}

function isAllowedOrigin(
  originHeader: string,
  hostHeader: string | undefined,
  forwardedHostHeader: string | string[] | undefined,
  corsOrigin: CorsOriginOption,
): boolean {
  const normalized = originHeader.trim().replace(/\/+$/, '')
  if (!normalized) return false

  let originUrl: URL
  try {
    originUrl = new URL(normalized)
  } catch {
    return false
  }

  const allowedOrigins =
    typeof corsOrigin === 'string'
      ? [corsOrigin]
      : Array.isArray(corsOrigin)
        ? corsOrigin
        : []

  for (const rawAllowed of allowedOrigins) {
    const allowed = rawAllowed.trim().replace(/\/+$/, '')
    if (!allowed) continue
    if (normalized === allowed) return true
    try {
      const allowedUrl = new URL(allowed)
      if (
        isLoopbackHost(originUrl.hostname) &&
        isLoopbackHost(allowedUrl.hostname) &&
        originUrl.port === allowedUrl.port
      ) {
        return true
      }
    } catch {
      // Ignore invalid allowed origin entries.
    }
  }

  const candidateHosts: string[] = []
  if (hostHeader) candidateHosts.push(hostHeader.trim())
  const forwardedRaw = Array.isArray(forwardedHostHeader)
    ? forwardedHostHeader[0]
    : forwardedHostHeader
  if (forwardedRaw) {
    const firstForwarded = forwardedRaw.split(',')[0]?.trim()
    if (firstForwarded) candidateHosts.push(firstForwarded)
  }

  for (const candidate of candidateHosts) {
    if (originUrl.host === candidate) return true
  }

  return false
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
      fieldSize: 160000,
      fileSize: 8 * 1024 * 1024,
    },
  })

  const authRateLimiter = createInMemoryRateLimiter({
    windowMs: 60_000,
    maxRequests: 30,
  })

  app.addHook('onRequest', async (request, reply) => {
    const pathname = request.url.split('?')[0] ?? request.url
    if (!pathname.startsWith('/api/')) return

    if (STATE_CHANGING_METHODS.has(request.method)) {
      const fetchSite = request.headers['sec-fetch-site']
      const isSameOriginFetch = fetchSite === 'same-origin'
      const originHeader = request.headers.origin
      if (!isSameOriginFetch) {
        if (typeof originHeader === 'string' && originHeader.trim()) {
          if (
            !isAllowedOrigin(
              originHeader,
              request.headers.host,
              request.headers['x-forwarded-host'],
              corsOrigin,
            )
          ) {
            return reply.code(403).send({
              error: {
                code: 'CSRF_ORIGIN_MISMATCH',
                message: 'Nguồn yêu cầu không hợp lệ.',
                requestId: request.id,
              },
            })
          }
        } else if (
          typeof fetchSite === 'string' &&
          fetchSite !== 'same-origin' &&
          fetchSite !== 'none'
        ) {
          return reply.code(403).send({
            error: {
              code: 'CSRF_ORIGIN_MISMATCH',
              message: 'Nguồn yêu cầu không hợp lệ.',
              requestId: request.id,
            },
          })
        }
      }
    }

    if (request.method === 'POST' && AUTH_RATE_LIMITED_PATHS.has(pathname)) {
      const key = `${request.ip}:${pathname}`
      const result = authRateLimiter.check(key)
      if (!result.allowed) {
        reply.header('Retry-After', String(result.retryAfterSeconds))
        return reply.code(429).send({
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.',
            requestId: request.id,
          },
        })
      }
    }
  })

  app.addHook('onSend', async (request, reply, payload) => {
    if (request.url.startsWith('/api/')) {
      reply.header('Cache-Control', 'no-store')
    }
    return payload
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

    if (error instanceof D1ClientError) {
      request.log.error(
        { statusCode: error.statusCode, requestId: request.id },
        'Cloudflare D1 request failed',
      )
      const responseStatus =
        error.statusCode === 429 ||
        (error.statusCode !== undefined && error.statusCode >= 500)
          ? 503
          : 502
      return reply.code(responseStatus).send({
        error: {
          code: 'DATABASE_ERROR',
          message: 'Không thể kết nối cơ sở dữ liệu.',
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
  await registerProjectRoutes(
    app,
    createProjectService(projectRepository),
    authService,
  )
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
