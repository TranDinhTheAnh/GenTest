import { randomBytes } from 'node:crypto'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type {
  SolverAIInput,
  SolverClarification,
  SolverExplainerInput,
  SolverInput,
  SolverLanguage,
} from '../../../shared/src/solver.js'
import { AIServiceError, type AIService, type DebuggerResult } from '../services/ai-service.js'
import { requireAuth } from './auth.js'
import type { PublicUser } from '../models/user-repository.js'
import {
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  type AuthService,
} from '../services/auth-service.js'
import type { LearningProfileService } from '../services/learning-profile-service.js'
import { extractSolverAttachment } from '../services/solver-attachment.js'

const chatHtmlTtlMs = 60 * 60 * 1000
const chatHtmlMaxPerSession = 20
const chatHtmlMaxTotal = 500
const chatHtmlSessionCookie = 'gentest_chat_session'
const chatHtmlCsp =
  "sandbox allow-scripts; default-src 'none'; connect-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"
type StoredChatHtml = { html: string; sessionId: string; userId?: string; expiresAt: number }
const storedChatHtml = new Map<string, StoredChatHtml>()

const aiRateLimitWindowMs = 60 * 1000

function getAIRateLimitMax(): number {
  const raw = process.env.AI_RATE_LIMIT_MAX
  if (raw === undefined || raw.trim() === '') return 20
  const parsed = Number(raw)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 20
}

type VercelRequestContext = {
  get?: () => { waitUntil?: (promise: Promise<unknown>) => void } | undefined
}

function scheduleBackgroundTask(promise: Promise<unknown>): boolean {
  const symbol = Symbol.for('@vercel/request-context')
  const ctx = (globalThis as Record<symbol, VercelRequestContext | undefined>)[symbol]
  const waitUntil = ctx?.get?.()?.waitUntil
  if (typeof waitUntil === 'function') {
    waitUntil(promise)
    return true
  }
  return false
}

function pruneStoredChatHtml(now: number) {
  for (const [id, entry] of storedChatHtml) {
    if (entry.expiresAt <= now) storedChatHtml.delete(id)
  }
}

function readChatSessionId(request: FastifyRequest) {
  const cookie = request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${chatHtmlSessionCookie}=`))
    ?.slice(chatHtmlSessionCookie.length + 1)
  return cookie && /^[a-f0-9]{64}$/.test(cookie) ? cookie : null
}

function setChatSessionCookie(reply: FastifyReply, sessionId: string) {
  const isSecure =
    process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)
  const secure = isSecure ? '; Secure' : ''
  reply.header(
    'Set-Cookie',
    `${chatHtmlSessionCookie}=${sessionId}; HttpOnly; SameSite=Lax; Path=/api/v1/ai; Max-Age=${Math.floor(chatHtmlTtlMs / 1000)}${secure}`,
  )
}

function createChatSessionId() {
  return randomBytes(32).toString('hex')
}

function storeChatHtml(html: string, sessionId: string, userId?: string) {
  if (html.length > 60000) {
    throw new AIServiceError(
      'AI trả về HTML vượt quá giới hạn 60.000 ký tự.',
      'AI_INVALID_RESPONSE',
      502,
    )
  }
  const now = Date.now()
  pruneStoredChatHtml(now)
  const sessionEntries = [...storedChatHtml.entries()].filter(
    ([, entry]) => entry.sessionId === sessionId,
  )
  while (sessionEntries.length >= chatHtmlMaxPerSession) {
    const [oldestId] = sessionEntries.shift()!
    storedChatHtml.delete(oldestId)
  }
  while (storedChatHtml.size >= chatHtmlMaxTotal) {
    const oldestId = storedChatHtml.keys().next().value
    if (!oldestId) break
    storedChatHtml.delete(oldestId)
  }
  const id = randomBytes(16).toString('hex')
  storedChatHtml.set(id, {
    html,
    sessionId,
    ...(userId ? { userId } : {}),
    expiresAt: now + chatHtmlTtlMs,
  })
  return id
}

const chatSchema = {
  type: 'object',
  required: ['variant', 'context', 'messages'],
  additionalProperties: false,
  properties: {
    variant: { type: 'string', enum: ['solver', 'debugger'] },
    context: { type: 'string', maxLength: 30000 },
    messages: {
      type: 'array',
      minItems: 1,
      maxItems: 20,
      items: {
        type: 'object',
        required: ['role', 'content'],
        additionalProperties: false,
        properties: {
          role: { type: 'string', enum: ['user', 'assistant'] },
          content: { type: 'string', minLength: 1, maxLength: 4000 },
          html: { type: 'string', maxLength: 60000 },
        },
      },
    },
  },
} as const

const solverSchema = {
  type: 'object',
  required: ['statement', 'language', 'timeLimit', 'memoryLimit'],
  additionalProperties: false,
  properties: {
    statement: { type: 'string', minLength: 1, maxLength: 12000 },
    language: { type: 'string', enum: ['cpp17', 'python', 'pascal'] },
    timeLimit: { type: 'integer', minimum: 1, maximum: 60 },
    memoryLimit: { type: 'integer', minimum: 16, maximum: 4096 },
    clarifications: {
      type: 'array',
      maxItems: 8,
      items: {
        type: 'object',
        required: ['question', 'answer'],
        additionalProperties: false,
        properties: {
          question: { type: 'string', minLength: 1, maxLength: 1000, pattern: '\\S' },
          answer: { type: 'string', minLength: 1, maxLength: 2000, pattern: '\\S' },
        },
      },
    },
  },
} as const

const solverExplainerSchema = {
  type: 'object',
  required: ['problemStatement', 'idea', 'code', 'examples', 'constraints'],
  additionalProperties: false,
  properties: {
    problemStatement: { type: 'string', minLength: 1, maxLength: 12000 },
    idea: { type: 'string', minLength: 1, maxLength: 20000 },
    code: { type: 'string', maxLength: 30000 },
    examples: {
      type: 'array',
      maxItems: 10,
      items: {
        type: 'object',
        required: ['input', 'expected'],
        additionalProperties: false,
        properties: {
          input: { type: 'string', maxLength: 4000 },
          expected: { type: 'string', maxLength: 4000 },
        },
      },
    },
    constraints: {
      type: 'array',
      maxItems: 30,
      items: {
        type: 'object',
        required: ['label', 'value'],
        additionalProperties: false,
        properties: {
          label: { type: 'string', maxLength: 120 },
          value: { type: 'string', maxLength: 500 },
        },
      },
    },
  },
} as const

const debuggerSchema = {
  type: 'object',
  required: ['code', 'language', 'statement', 'failedTests'],
  additionalProperties: false,
  properties: {
    code: { type: 'string', minLength: 1, maxLength: 30000 },
    language: { type: 'string', enum: ['cpp', 'python', 'pascal'] },
    statement: { type: 'string', maxLength: 12000 },
    failedTests: {
      type: 'array',
      maxItems: 10,
      items: {
        type: 'object',
        required: ['input', 'expected', 'actual'],
        additionalProperties: false,
        properties: {
          input: { type: 'string', maxLength: 4000 },
          expected: { type: 'string', maxLength: 4000 },
          actual: { type: 'string', maxLength: 4000 },
        },
      },
    },
  },
} as const

function invalidUpload(message: string): AIServiceError {
  return new AIServiceError(message, 'AI_INVALID_ATTACHMENT', 400)
}

function isDebuggerLanguage(value: string): value is 'cpp' | 'python' | 'pascal' {
  return value === 'cpp' || value === 'python' || value === 'pascal'
}

function parseDebuggerFailedTests(
  value: unknown,
): { input: string; expected: string; actual: string }[] {
  if (!Array.isArray(value) || value.length > 10) {
    throw invalidUpload('Danh sách test thất bại không đúng định dạng.')
  }
  return value.map((item) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw invalidUpload('Test thất bại không đúng định dạng.')
    }
    const record = item as Record<string, unknown>
    const input = record.input
    const expected = record.expected
    const actual = record.actual
    if (
      typeof input !== 'string' ||
      input.length > 4000 ||
      typeof expected !== 'string' ||
      expected.length > 4000 ||
      typeof actual !== 'string' ||
      actual.length > 4000
    ) {
      throw invalidUpload('Dữ liệu test thất bại không hợp lệ hoặc vượt quá giới hạn.')
    }
    return { input, expected, actual }
  })
}

async function parseDebuggerUpload(
  app: FastifyInstance,
  request: FastifyRequest,
): Promise<Parameters<AIService['analyzeDebugger']>[0]> {
  if (!request.isMultipart()) {
    throw invalidUpload('Yêu cầu phải có tệp đính kèm dạng multipart.')
  }

  const fields = new Map<string, string>()
  let attachment: Parameters<AIService['analyzeDebugger']>[0]['attachment']
  for await (const part of request.parts()) {
    if (part.type === 'file') {
      if (part.fieldname !== 'attachment' || attachment) {
        throw invalidUpload('Chỉ nhận một tệp đính kèm.')
      }
      let buffer: Buffer
      try {
        buffer = await part.toBuffer()
      } catch (error) {
        if (error instanceof app.multipartErrors.RequestFileTooLargeError) {
          throw new AIServiceError(
            'Tệp đính kèm vượt quá giới hạn 8 MB.',
            'AI_ATTACHMENT_TOO_LARGE',
            413,
          )
        }
        throw error
      }
      attachment = await extractSolverAttachment(part.filename, buffer)
      continue
    }

    if (!['code', 'language', 'statement', 'failedTests'].includes(part.fieldname)) {
      throw invalidUpload('Yêu cầu chứa trường dữ liệu không được hỗ trợ.')
    }
    if (fields.has(part.fieldname)) {
      throw invalidUpload('Yêu cầu chứa trường dữ liệu bị lặp.')
    }
    fields.set(part.fieldname, String(part.value))
  }

  const code = fields.get('code') ?? ''
  const language = fields.get('language') ?? ''
  const statement = fields.get('statement') ?? ''
  const rawFailedTests = fields.get('failedTests') ?? '[]'
  if (!code.trim() || code.length > 30000) {
    throw invalidUpload('Mã nguồn phải có từ 1 đến 30.000 ký tự.')
  }
  if (!isDebuggerLanguage(language)) {
    throw invalidUpload('Ngôn ngữ code không hợp lệ.')
  }
  if (statement.length > 12000) {
    throw invalidUpload('Đề bài quá dài. Tối đa 12.000 ký tự.')
  }
  let parsedTests: unknown
  try {
    parsedTests = JSON.parse(rawFailedTests)
  } catch {
    throw invalidUpload('Danh sách test thất bại không đúng định dạng JSON.')
  }
  const failedTests = parseDebuggerFailedTests(parsedTests)
  if (!attachment) {
    throw invalidUpload('Tệp đính kèm không có nội dung đọc được.')
  }

  return {
    code,
    language,
    statement,
    failedTests,
    attachment,
  }
}

function isSolverLanguage(value: string): value is SolverLanguage {
  return value === 'cpp17' || value === 'python' || value === 'pascal'
}

function parseClarifications(value: unknown): SolverClarification[] {
  if (!Array.isArray(value) || value.length > 8) {
    throw invalidUpload('Câu trả lời làm rõ không đúng định dạng.')
  }

  return value.map((item) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw invalidUpload('Câu trả lời làm rõ không đúng định dạng.')
    }
    const record = item as Record<string, unknown>
    const question = record.question
    const answer = record.answer
    if (
      Object.keys(record).some((key) => key !== 'question' && key !== 'answer') ||
      typeof question !== 'string' ||
      question.trim().length === 0 ||
      question.length > 1000 ||
      typeof answer !== 'string' ||
      answer.trim().length === 0 ||
      answer.length > 2000
    ) {
      throw invalidUpload('Câu trả lời làm rõ không đúng định dạng.')
    }
    return { question: question.trim(), answer: answer.trim() }
  })
}

async function withClientAbort<T>(
  request: FastifyRequest,
  reply: FastifyReply,
  action: (signal: AbortSignal) => Promise<T>,
): Promise<{ connected: true; value: T } | { connected: false }> {
  const controller = new AbortController()
  const onClose = () => {
    if (!reply.raw.writableEnded && !controller.signal.aborted) {
      controller.abort(new DOMException('Client disconnected.', 'AbortError'))
    }
  }
  if (reply.raw.destroyed) onClose()
  else reply.raw.once('close', onClose)

  try {
    return { connected: true, value: await action(controller.signal) }
  } catch (error) {
    if (!controller.signal.aborted) throw error
    request.log.info({ requestId: request.id }, 'Solver request cancelled after client disconnect')
    return { connected: false }
  } finally {
    reply.raw.off('close', onClose)
  }
}

async function parseSolverUpload(
  app: FastifyInstance,
  request: FastifyRequest,
): Promise<SolverAIInput> {
  if (!request.isMultipart()) {
    throw invalidUpload('Yêu cầu phải có tệp đính kèm dạng multipart.')
  }

  const fields = new Map<string, string>()
  let attachment: SolverAIInput['attachment']
  for await (const part of request.parts()) {
    if (part.type === 'file') {
      if (part.fieldname !== 'attachment' || attachment) {
        throw invalidUpload('Chỉ nhận một tệp đính kèm.')
      }
      let buffer: Buffer
      try {
        buffer = await part.toBuffer()
      } catch (error) {
        if (error instanceof app.multipartErrors.RequestFileTooLargeError) {
          throw new AIServiceError(
            'Tệp đính kèm vượt quá giới hạn 8 MB.',
            'AI_ATTACHMENT_TOO_LARGE',
            413,
          )
        }
        throw error
      }
      attachment = await extractSolverAttachment(part.filename, buffer)
      continue
    }

    if (
      ![
        'statement',
        'language',
        'timeLimit',
        'memoryLimit',
        'clarifications',
      ].includes(part.fieldname)
    ) {
      throw invalidUpload('Yêu cầu chứa trường dữ liệu không được hỗ trợ.')
    }
    if (fields.has(part.fieldname)) {
      throw invalidUpload('Yêu cầu chứa trường dữ liệu bị lặp.')
    }
    fields.set(part.fieldname, String(part.value))
  }

  const statement = fields.get('statement') ?? ''
  const language = fields.get('language') ?? ''
  const timeLimit = Number(fields.get('timeLimit'))
  const memoryLimit = Number(fields.get('memoryLimit'))
  let clarifications: SolverClarification[] | undefined
  const rawClarifications = fields.get('clarifications')
  if (rawClarifications !== undefined) {
    let parsedClarifications: unknown
    try {
      parsedClarifications = JSON.parse(rawClarifications)
    } catch {
      throw invalidUpload('Câu trả lời làm rõ không đúng định dạng.')
    }
    clarifications = parseClarifications(parsedClarifications)
  }
  if (statement.length > 12000) {
    throw invalidUpload('Đề bài quá dài. Tối đa 12.000 ký tự.')
  }
  if (!attachment) {
    throw invalidUpload('Tệp đính kèm không có nội dung đọc được.')
  }
  if (!isSolverLanguage(language)) {
    throw invalidUpload('Ngôn ngữ code không hợp lệ.')
  }
  if (!Number.isInteger(timeLimit) || timeLimit < 1 || timeLimit > 60) {
    throw invalidUpload('Thời gian phải từ 1 đến 60 giây.')
  }
  if (!Number.isInteger(memoryLimit) || memoryLimit < 16 || memoryLimit > 4096) {
    throw invalidUpload('Bộ nhớ phải từ 16 đến 4096 MB.')
  }

  return {
    statement,
    language,
    timeLimit,
    memoryLimit,
    attachment,
    ...(clarifications ? { clarifications } : {}),
  }
}

export async function registerAIRoutes(
  app: FastifyInstance,
  service: AIService,
  options?: {
    authService?: AuthService
    learningProfileService?: LearningProfileService
  },
) {
  const authenticatedUsers = new WeakMap<FastifyRequest, PublicUser>()
  const rateLimitBuckets = new Map<string, number[]>()

  const checkRateLimit = (key: string) => {
    const now = Date.now()
    const cutoff = now - aiRateLimitWindowMs
    const maxRequests = getAIRateLimitMax()
    const existing = rateLimitBuckets.get(key)
    const recent = existing ? existing.filter((ts) => ts > cutoff) : []
    if (recent.length >= maxRequests) {
      rateLimitBuckets.set(key, recent)
      throw new AIServiceError(
        'Bạn đã gửi quá nhiều yêu cầu AI. Vui lòng thử lại sau ít phút.',
        'AI_RATE_LIMITED',
        429,
      )
    }
    recent.push(now)
    rateLimitBuckets.set(key, recent)
    if (rateLimitBuckets.size > 1000) {
      for (const [bucketKey, timestamps] of rateLimitBuckets) {
        const filtered = timestamps.filter((ts) => ts > cutoff)
        if (filtered.length === 0) rateLimitBuckets.delete(bucketKey)
        else rateLimitBuckets.set(bucketKey, filtered)
      }
    }
  }

  const requireAIAuth = async (request: FastifyRequest) => {
    if (!options?.authService) return
    const user = await requireAuth(request, options.authService)
    authenticatedUsers.set(request, user)
  }

  const requireAIAuthAndRateLimit = async (request: FastifyRequest) => {
    await requireAIAuth(request)
    const user = authenticatedUsers.get(request)
    const key = user ? `user:${user.id}` : `ip:${request.ip}`
    checkRateLimit(key)
  }

  const triggerLearningProfileUpdate = async (
    request: FastifyRequest,
    language: string,
    result: DebuggerResult,
  ) => {
    const authService = options?.authService
    const learningProfileService = options?.learningProfileService
    if (!authService || !learningProfileService) return

    const cookies = parseCookieHeader(request.headers.cookie)
    const token = cookies[SESSION_COOKIE_NAME]
    if (!token) return

    const updatePromise = authService
      .getSessionFromToken(token)
      .then((session) => {
        if (!session) return
        if (session.user.role !== 'student') return
        if (session.impersonator) return
        return learningProfileService.recordDebuggerAnalysis(session.user.id, {
          language,
          kind: result.kind,
          conclusion: result.conclusion,
          issues:
            result.kind === 'findings'
              ? result.issues.map((issue) => ({
                  kind: issue.kind,
                  confidence: issue.confidence,
                  explanation: issue.explanation,
                }))
              : [],
        })
      })
      .catch((error) => {
        request.log.warn(
          { errorName: error instanceof Error ? error.name : 'UnknownError' },
          'Background learning profile update failed',
        )
      })

    if (!scheduleBackgroundTask(updatePromise)) {
      await updatePromise
    }
  }

  app.post<{ Body: SolverExplainerInput }>(
    '/api/v1/ai/solver/explainer',
    {
      preHandler: requireAIAuthAndRateLimit,
      schema: { body: solverExplainerSchema },
    },
    async (request, reply) => {
      const result = await withClientAbort(request, reply, (signal) =>
        service.generateExplainerHtml(request.body, signal),
      )
      if (!result.connected) return reply
      const sessionId = readChatSessionId(request) ?? createChatSessionId()
      setChatSessionCookie(reply, sessionId)
      const userId = authenticatedUsers.get(request)?.id
      const previewId = storeChatHtml(result.value.html, sessionId, userId)
      return { data: { previewId } }
    },
  )

  app.post<{ Body: SolverInput }>(
    '/api/v1/ai/solver/solve',
    {
      preHandler: requireAIAuthAndRateLimit,
      schema: { body: solverSchema },
    },
    async (request, reply) => {
      const result = await withClientAbort(request, reply, (signal) =>
        service.solveProblem(request.body, signal),
      )
      return result.connected ? { data: result.value } : reply
    },
  )

  app.post(
    '/api/v1/ai/solver/solve-with-attachment',
    { preHandler: requireAIAuthAndRateLimit },
    async (request, reply) => {
      const result = await withClientAbort(request, reply, async (signal) =>
        service.solveProblem(await parseSolverUpload(app, request), signal),
      )
      return result.connected ? { data: result.value } : reply
    },
  )

  app.post<{ Body: Parameters<AIService['chat']>[0] }>(
    '/api/v1/ai/chat',
    {
      preHandler: requireAIAuthAndRateLimit,
      schema: { body: chatSchema },
    },
    async (request, reply) => {
      const result = await withClientAbort(request, reply, (signal) =>
        service.chat(request.body, signal),
      )
      if (!result.connected) return reply
      const sessionId = readChatSessionId(request) ?? createChatSessionId()
      setChatSessionCookie(reply, sessionId)
      const userId = authenticatedUsers.get(request)?.id
      const previewId = storeChatHtml(result.value.html, sessionId, userId)
      return { data: { ...result.value, previewId } }
    },
  )

  app.get<{ Params: { id: string } }>(
    '/api/v1/ai/chat-html/:id',
    { preHandler: requireAIAuth },
    async (request, reply) => {
      const now = Date.now()
      pruneStoredChatHtml(now)
      const sessionId = readChatSessionId(request)
      const userId = authenticatedUsers.get(request)?.id
      const entry = storedChatHtml.get(request.params.id)
      if (!entry || entry.expiresAt <= now) {
        storedChatHtml.delete(request.params.id)
        return reply.code(404).send({
          error: {
            code: 'CHAT_HTML_NOT_FOUND',
            message: 'Bản xem trước HTML không tồn tại hoặc đã hết hạn.',
          },
        })
      }
      if (
        !sessionId ||
        entry.sessionId !== sessionId ||
        (entry.userId && entry.userId !== userId)
      ) {
        return reply.code(404).send({
          error: {
            code: 'CHAT_HTML_NOT_FOUND',
            message: 'Bản xem trước HTML không tồn tại hoặc đã hết hạn.',
          },
        })
      }
      return reply
        .header('Content-Security-Policy', chatHtmlCsp)
        .header('X-Content-Type-Options', 'nosniff')
        .header('Referrer-Policy', 'no-referrer')
        .header('Cache-Control', 'no-store')
        .type('text/html; charset=utf-8')
        .send(entry.html)
    },
  )

  app.post<{ Body: Parameters<AIService['analyzeDebugger']>[0] }>(
    '/api/v1/ai/debugger/analyze',
    {
      preHandler: requireAIAuthAndRateLimit,
      schema: { body: debuggerSchema },
    },
    async (request, reply) => {
      const result = await withClientAbort(request, reply, (signal) =>
        service.analyzeDebugger(request.body, signal),
      )
      if (!result.connected) return reply
      await triggerLearningProfileUpdate(request, request.body.language, result.value)
      return { data: result.value }
    },
  )

  app.post(
    '/api/v1/ai/debugger/analyze-with-attachment',
    { preHandler: requireAIAuthAndRateLimit },
    async (request, reply) => {
      let language = 'cpp'
      const result = await withClientAbort(request, reply, async (signal) => {
        const parsed = await parseDebuggerUpload(app, request)
        language = parsed.language
        return service.analyzeDebugger(parsed, signal)
      })
      if (!result.connected) return reply
      await triggerLearningProfileUpdate(request, language, result.value)
      return { data: result.value }
    },
  )
}
