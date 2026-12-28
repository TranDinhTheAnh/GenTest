import { randomBytes } from 'node:crypto'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type {
  SolverAIInput,
  SolverClarification,
  SolverExplainerInput,
  SolverInput,
  SolverLanguage,
  SolverVideoInput,
} from '../../../shared/src/solver.js'
import { AIServiceError, type AIService, type DebuggerResult } from '../services/ai-service.js'
import {
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  type AuthService,
} from '../services/auth-service.js'
import type { LearningProfileService } from '../services/learning-profile-service.js'
import { extractSolverAttachment } from '../services/solver-attachment.js'

const chatHtmlTtlMs = 60 * 60 * 1000
const chatHtmlMaxPerSession = 20
const chatHtmlMaxTotal = 5000
const chatHtmlSessionCookie = 'gentest_chat_session'
const chatHtmlCsp =
  "default-src 'none'; connect-src 'none'; navigate-to 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"
type StoredChatHtml = { html: string; sessionId: string; expiresAt: number }
const storedChatHtml = new Map<string, StoredChatHtml>()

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
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  reply.header(
    'Set-Cookie',
    `${chatHtmlSessionCookie}=${sessionId}; HttpOnly; SameSite=Lax; Path=/api/v1/ai; Max-Age=${Math.floor(chatHtmlTtlMs / 1000)}${secure}`,
  )
}

function createChatSessionId() {
  return randomBytes(32).toString('hex')
}

function storeChatHtml(html: string, sessionId: string) {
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
  storedChatHtml.set(id, { html, sessionId, expiresAt: now + chatHtmlTtlMs })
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
          html: { type: 'string' },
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

const solverVideoSchema = {
  type: 'object',
  required: ['statement', 'html', 'code', 'examples'],
  additionalProperties: false,
  properties: {
    statement: { type: 'string', minLength: 1, maxLength: 12000 },
    // Trang HTML lời giải (kể cả script/style) là nguồn của storyboard video.
    html: { type: 'string', minLength: 1, maxLength: 200000 },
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

const ttsSchema = {
  type: 'object',
  required: ['text'],
  additionalProperties: false,
  properties: {
    text: { type: 'string', minLength: 1, maxLength: 4000, pattern: '\\S' },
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

async function synthesizeVieNeuTTS(text: string): Promise<{ bytes: Uint8Array; type: string }> {
  const apiKey = process.env.VIENEU_API_KEY?.trim()
  if (!apiKey) {
    throw new AIServiceError(
      'Chưa cấu hình VIENEU_API_KEY trên backend.',
      'TTS_NOT_CONFIGURED',
      503,
    )
  }

  const baseUrl = (process.env.VIENEU_TTS_BASE_URL?.trim() || 'https://api.vieneu.io/api/v1')
    .replace(/\/+$/, '')
  const voice = process.env.VIENEU_TTS_VOICE?.trim() || 'ngoc-lan'

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(`${baseUrl}/audio/speech`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'tts-1',
        voice,
        input: text,
        response_format: 'mp3',
        aiRefine: false,
        applyPronunciation: true,
      }),
    })

    if (response.ok) {
      const contentType = response.headers.get('content-type') || 'audio/mpeg'
      if (!contentType.includes('audio/') && !contentType.includes('application/octet-stream')) {
        const payload = await response.text()
        throw new AIServiceError(
          payload || 'VieNeu không trả về file audio.',
          'TTS_AUDIO_FAILED',
          502,
        )
      }
      return {
        bytes: new Uint8Array(await response.arrayBuffer()),
        type: contentType,
      }
    }

    if (response.status === 429 && attempt < 2) {
      const retryAfter = Number(response.headers.get('Retry-After') || '2')
      await new Promise((resolve) => setTimeout(resolve, Math.max(retryAfter, 1) * 1000))
      continue
    }

    const payload = await response.json().catch(() => null) as
      | { error?: { message?: string } | string; message?: string }
      | null
    const providerMessage =
      typeof payload?.error === 'string'
        ? payload.error
        : payload?.error?.message || payload?.message
    throw new AIServiceError(
      providerMessage || 'VieNeu không thể tạo giọng đọc.',
      'TTS_REQUEST_FAILED',
      response.status === 401 || response.status === 403 ? 502 : response.status,
    )
  }

  throw new AIServiceError(
    'VieNeu đang bị giới hạn yêu cầu.',
    'TTS_RATE_LIMITED',
    429,
  )
}

export async function registerAIRoutes(
  app: FastifyInstance,
  service: AIService,
  options?: {
    authService?: AuthService
    learningProfileService?: LearningProfileService
  },
) {
  const triggerLearningProfileUpdate = (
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

    void authService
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
  }
  app.post(
    '/api/v1/tts/synthesize',
    { schema: { body: ttsSchema } },
    async (request, reply) => {
      const { text } = request.body as { text: string }
      const audio = await synthesizeVieNeuTTS(text)
      reply.header('Cache-Control', 'private, max-age=3600')
      return reply.type(audio.type).send(audio.bytes)
    },
  )

  app.post<{ Body: SolverVideoInput }>(
    '/api/v1/ai/solver/video-scenes',
    { schema: { body: solverVideoSchema } },
    async (request, reply) => {
      const result = await withClientAbort(request, reply, (signal) =>
        service.generateVideoScenes(request.body, signal),
      )
      return result.connected ? { data: result.value } : reply
    },
  )

  app.post<{ Body: SolverExplainerInput }>(
    '/api/v1/ai/solver/explainer',
    { schema: { body: solverExplainerSchema } },
    async (request, reply) => {
      const result = await withClientAbort(request, reply, (signal) =>
        service.generateExplainerHtml(request.body, signal),
      )
      if (!result.connected) return reply
      const sessionId = readChatSessionId(request) ?? createChatSessionId()
      setChatSessionCookie(reply, sessionId)
      const previewId = storeChatHtml(result.value.html, sessionId)
      return { data: { previewId } }
    },
  )

  app.post<{ Body: SolverInput }>(
    '/api/v1/ai/solver/solve',
    { schema: { body: solverSchema } },
    async (request, reply) => {
      const result = await withClientAbort(request, reply, (signal) =>
        service.solveProblem(request.body, signal),
      )
      return result.connected ? { data: result.value } : reply
    },
  )

  app.post(
    '/api/v1/ai/solver/solve-with-attachment',
    async (request, reply) => {
      const result = await withClientAbort(request, reply, async (signal) =>
        service.solveProblem(await parseSolverUpload(app, request), signal),
      )
      return result.connected ? { data: result.value } : reply
    },
  )

  app.post<{ Body: Parameters<AIService['chat']>[0] }>(
    '/api/v1/ai/chat',
    { schema: { body: chatSchema } },
    async (request, reply) => {
      const result = await service.chat(request.body)
      const sessionId = readChatSessionId(request) ?? createChatSessionId()
      setChatSessionCookie(reply, sessionId)
      const previewId = storeChatHtml(result.html, sessionId)
      return { data: { ...result, previewId } }
    },
  )

  app.get<{ Params: { id: string } }>(
    '/api/v1/ai/chat-html/:id',
    async (request, reply) => {
      const now = Date.now()
      pruneStoredChatHtml(now)
      const sessionId = readChatSessionId(request)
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
      if (!sessionId || entry.sessionId !== sessionId) {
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
    { schema: { body: debuggerSchema } },
    async (request, reply) => {
      const result = await withClientAbort(request, reply, (signal) =>
        service.analyzeDebugger(request.body, signal),
      )
      if (!result.connected) return reply
      triggerLearningProfileUpdate(request, request.body.language, result.value)
      return { data: result.value }
    },
  )

  app.post(
    '/api/v1/ai/debugger/analyze-with-attachment',
    async (request, reply) => {
      let language = 'cpp'
      const result = await withClientAbort(request, reply, async (signal) => {
        const parsed = await parseDebuggerUpload(app, request)
        language = parsed.language
        return service.analyzeDebugger(parsed, signal)
      })
      if (!result.connected) return reply
      triggerLearningProfileUpdate(request, language, result.value)
      return { data: result.value }
    },
  )
}
