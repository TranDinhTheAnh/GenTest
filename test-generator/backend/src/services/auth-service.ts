import {
  createHmac,
  randomBytes,
  randomUUID,
  scrypt,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto'
import { promisify } from 'node:util'
import type {
  CreateUserInput,
  PublicUser,
  StoredUser,
  UpdateUserProfileInput,
  UserRepository,
  UserRole,
} from '../models/user-repository.js'

const scryptAsync = promisify(scrypt)

export const SESSION_COOKIE_NAME = 'testgen_session'
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7 // 7 days
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type AuthErrorCode =
  | 'AUTH_REQUIRED'
  | 'TEACHER_REQUIRED'
  | 'INVALID_CREDENTIALS'
  | 'EMAIL_TAKEN'
  | 'VALIDATION_ERROR'
  | 'USER_NOT_FOUND'
  | 'SELF_DEMOTION_FORBIDDEN'
  | 'IMPERSONATION_FORBIDDEN'
  | 'IMPERSONATION_NOT_ACTIVE'

export class AuthError extends Error {
  readonly statusCode: number
  readonly code: AuthErrorCode

  constructor(code: AuthErrorCode, statusCode: number, message: string) {
    super(message)
    this.name = 'AuthError'
    this.code = code
    this.statusCode = statusCode
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, 64).toString('hex')
  return `scrypt:${salt}:${derived}`
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const [, salt, expectedHex] = parts
  if (!salt || !expectedHex) return false
  try {
    const derived = scryptSync(password, salt, 64)
    const expected = Buffer.from(expectedHex, 'hex')
    if (derived.length !== expected.length) return false
    return timingSafeEqual(derived, expected)
  } catch {
    return false
  }
}

export async function hashPasswordAsync(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex')
  const derived = (await scryptAsync(password, salt, 64)) as Buffer
  return `scrypt:${salt}:${derived.toString('hex')}`
}

export async function verifyPasswordAsync(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const parts = storedHash.split(':')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const [, salt, expectedHex] = parts
  if (!salt || !expectedHex) return false
  try {
    const derived = (await scryptAsync(password, salt, 64)) as Buffer
    const expected = Buffer.from(expectedHex, 'hex')
    if (derived.length !== expected.length) return false
    return timingSafeEqual(derived, expected)
  } catch {
    return false
  }
}

// Constant dummy hash used to equalize login timing when the email does not exist.
const DUMMY_PASSWORD_HASH = hashPassword(randomBytes(16).toString('hex'))

function isUniqueConstraintError(error: unknown): boolean {
  if (typeof error === 'object' && error !== null) {
    if ('code' in error && (error as { code?: unknown }).code === '23505') {
      return true
    }
    if (
      error instanceof Error &&
      /UNIQUE constraint failed|duplicate key value/i.test(error.message)
    ) {
      return true
    }
  }
  return false
}

function toPublicUser(user: StoredUser): PublicUser {
  const {
    passwordHash: _passwordHash,
    tokenVersion: _tokenVersion,
    ...publicUser
  } = user
  return publicUser
}

function isDevOrTestEnv(env: NodeJS.ProcessEnv): boolean {
  if (env.NODE_ENV === 'development' || env.NODE_ENV === 'test') return true
  if (env.NODE_ENV === 'production' || Boolean(env.VERCEL)) return false
  // Allow Node's built-in test runner when NODE_ENV is unset.
  return Boolean(env.NODE_TEST_CONTEXT)
}

function shouldUseSecureCookie(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === 'production' || Boolean(env.VERCEL)
}

function resolveAuthSecret(env: NodeJS.ProcessEnv): string {
  const configured = env.AUTH_SECRET?.trim()
  if (configured && configured.length >= 16) return configured
  if (!isDevOrTestEnv(env)) {
    throw new Error(
      'Cần cấu hình AUTH_SECRET (ít nhất 16 ký tự) khi không chạy môi trường development/test.',
    )
  }
  return 'gentest-dev-session-secret-change-in-production'
}

type SessionPayload = {
  sub: string
  role: UserRole
  exp: number
  impersonatorId?: string
  tv?: number
}

export interface AuthSession {
  user: PublicUser
  impersonator: PublicUser | null
}

function signToken(payload: SessionPayload, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url',
  )
  const signature = createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url')
  return `${encoded}.${signature}`
}

function verifyToken(token: string, secret: string): SessionPayload | null {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [encoded, signature] = parts
  if (!encoded || !signature) return null

  try {
    const expected = createHmac('sha256', secret).update(encoded).digest()
    const actual = Buffer.from(signature, 'base64url')
    if (expected.length !== actual.length) return null
    if (!timingSafeEqual(expected, actual)) return null

    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as Partial<SessionPayload>
    if (
      typeof parsed.sub !== 'string' ||
      (parsed.role !== 'teacher' && parsed.role !== 'student') ||
      typeof parsed.exp !== 'number'
    ) {
      return null
    }
    if (parsed.exp <= Math.floor(Date.now() / 1000)) return null
    const impersonatorId =
      typeof parsed.impersonatorId === 'string' && parsed.impersonatorId.trim()
        ? parsed.impersonatorId.trim()
        : undefined
    const tv =
      typeof parsed.tv === 'number' && Number.isInteger(parsed.tv) && parsed.tv >= 0
        ? parsed.tv
        : undefined
    return {
      sub: parsed.sub,
      role: parsed.role,
      exp: parsed.exp,
      ...(impersonatorId ? { impersonatorId } : {}),
      ...(tv !== undefined ? { tv } : {}),
    }
  } catch {
    return null
  }
}

export function parseCookieHeader(
  cookieHeader: string | undefined,
): Record<string, string> {
  const cookies: Record<string, string> = {}
  if (!cookieHeader) return cookies
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=')
    if (eqIndex <= 0) continue
    const key = part.slice(0, eqIndex).trim()
    const rawValue = part.slice(eqIndex + 1).trim()
    try {
      cookies[key] = decodeURIComponent(rawValue)
    } catch {
      cookies[key] = rawValue
    }
  }
  return cookies
}

export function buildSessionCookie(
  token: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ]
  if (shouldUseSecureCookie(env)) {
    parts.push('Secure')
  }
  return parts.join('; ')
}

export function buildClearSessionCookie(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    'Max-Age=0',
  ]
  if (shouldUseSecureCookie(env)) {
    parts.push('Secure')
  }
  return parts.join('; ')
}

export function createInMemoryUserRepository(): UserRepository {
  const byId = new Map<string, StoredUser>()

  return {
    async ensureSchema() {},
    async findByEmail(email: string) {
      const normalized = email.trim().toLowerCase()
      for (const user of byId.values()) {
        if (user.email === normalized) return { ...user }
      }
      return null
    },
    async findById(id: string) {
      const user = byId.get(id)
      return user ? { ...user } : null
    },
    async listAll() {
      return [...byId.values()]
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
        .map(toPublicUser)
    },
    async create(input: CreateUserInput) {
      const now = new Date().toISOString()
      const email = input.email.trim().toLowerCase()
      for (const existing of byId.values()) {
        if (existing.email === email) {
          throw new Error('UNIQUE constraint failed: users.email')
        }
      }
      const user: StoredUser = {
        id: input.id,
        name: input.name.trim(),
        email,
        passwordHash: input.passwordHash,
        role: input.role,
        organization: (input.organization ?? '').trim(),
        tokenVersion: 0,
        createdAt: now,
        updatedAt: now,
      }
      byId.set(user.id, user)
      return toPublicUser(user)
    },
    async updateProfile(id: string, input: UpdateUserProfileInput) {
      const user = byId.get(id)
      if (!user) return null
      user.name = input.name.trim()
      user.organization = input.organization.trim()
      user.updatedAt = new Date().toISOString()
      return toPublicUser(user)
    },
    async updatePasswordHash(id: string, passwordHash: string) {
      const user = byId.get(id)
      if (!user) return false
      user.passwordHash = passwordHash
      user.tokenVersion = (user.tokenVersion ?? 0) + 1
      user.updatedAt = new Date().toISOString()
      return true
    },
    async updateRole(id: string, role: UserRole) {
      const user = byId.get(id)
      if (!user) return null
      user.role = role
      user.updatedAt = new Date().toISOString()
      return toPublicUser(user)
    },
  }
}

export interface AuthService {
  ensureReady(): Promise<void>
  seedTeacherFromEnv(): Promise<void>
  issueToken(
    user: PublicUser,
    options?: { impersonatorId?: string; tokenVersion?: number },
  ): string
  register(input: {
    name?: unknown
    email?: unknown
    password?: unknown
    organization?: unknown
  }): Promise<{ user: PublicUser; token: string }>
  login(input: {
    email?: unknown
    password?: unknown
  }): Promise<{ user: PublicUser; token: string }>
  getSessionFromToken(token: string | undefined): Promise<AuthSession | null>
  getUserFromToken(token: string | undefined): Promise<PublicUser | null>
  startImpersonation(
    token: string | undefined,
    targetUserId: unknown,
  ): Promise<{ user: PublicUser; impersonator: PublicUser; token: string }>
  stopImpersonation(
    token: string | undefined,
  ): Promise<{ user: PublicUser; token: string }>
  updateProfile(
    userId: string,
    input: { name?: unknown; organization?: unknown },
  ): Promise<PublicUser>
  changePassword(
    userId: string,
    input: { currentPassword?: unknown; newPassword?: unknown },
  ): Promise<void>
  listUsers(): Promise<PublicUser[]>
  updateUserRole(
    actorId: string,
    targetId: string,
    role: unknown,
  ): Promise<PublicUser>
}

export function createAuthService(
  userRepository: UserRepository,
  env: NodeJS.ProcessEnv = process.env,
): AuthService {
  const secret = resolveAuthSecret(env)
  let readyPromise: Promise<void> | undefined

  async function seedTeacherFromEnv(): Promise<void> {
    await userRepository.ensureSchema()
    const allowDefaultSeed = isDevOrTestEnv(env)
    const configuredEmail =
      env.SEED_TEACHER_EMAIL?.trim() || env.TEACHER_EMAIL?.trim() || ''
    const configuredPassword =
      env.SEED_TEACHER_PASSWORD?.trim() || env.TEACHER_PASSWORD?.trim() || ''
    const email = (
      configuredEmail || (allowDefaultSeed ? 'teacher@testgen.local' : '')
    ).toLowerCase()
    const password =
      configuredPassword || (allowDefaultSeed ? 'Teacher@123456' : '')
    const name = env.TEACHER_NAME?.trim() || 'Giáo viên'

    if (!email || !password) return
    if (!EMAIL_REGEX.test(email)) return

    const existing = await userRepository.findByEmail(email)
    if (existing) {
      if (existing.role !== 'teacher') {
        await userRepository.updateRole(existing.id, 'teacher')
      }
      return
    }

    await userRepository.create({
      id: randomUUID(),
      name,
      email,
      passwordHash: await hashPasswordAsync(password),
      role: 'teacher',
      organization: '',
    })
  }

  async function ensureReady(): Promise<void> {
    if (!readyPromise) {
      readyPromise = seedTeacherFromEnv().catch((error) => {
        readyPromise = undefined
        throw error
      })
    }
    await readyPromise
  }

  function issueToken(
    user: PublicUser,
    options?: { impersonatorId?: string; tokenVersion?: number },
  ): string {
    return signToken(
      {
        sub: user.id,
        role: user.role,
        exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
        tv: options?.tokenVersion ?? 0,
        ...(options?.impersonatorId
          ? { impersonatorId: options.impersonatorId }
          : {}),
      },
      secret,
    )
  }

  return {
    ensureReady,
    seedTeacherFromEnv,
    issueToken,

    async register(input) {
      await ensureReady()
      const name = typeof input.name === 'string' ? input.name.trim() : ''
      const email =
        typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
      const password = typeof input.password === 'string' ? input.password : ''
      const organization =
        typeof input.organization === 'string' ? input.organization.trim() : ''

      if (name.length < 2 || name.length > 120) {
        throw new AuthError(
          'VALIDATION_ERROR',
          400,
          'Họ và tên phải có từ 2 đến 120 ký tự.',
        )
      }
      if (!EMAIL_REGEX.test(email) || email.length > 255) {
        throw new AuthError(
          'VALIDATION_ERROR',
          400,
          'Địa chỉ email không hợp lệ.',
        )
      }
      if (password.length < 8 || password.length > 128) {
        throw new AuthError(
          'VALIDATION_ERROR',
          400,
          'Mật khẩu phải có từ 8 đến 128 ký tự.',
        )
      }
      if (organization.length > 160) {
        throw new AuthError(
          'VALIDATION_ERROR',
          400,
          'Tên tổ chức tối đa 160 ký tự.',
        )
      }

      const existing = await userRepository.findByEmail(email)
      if (existing) {
        throw new AuthError(
          'EMAIL_TAKEN',
          409,
          'Email này đã được đăng ký.',
        )
      }

      // Public registration ALWAYS creates a student account.
      let user: PublicUser
      try {
        user = await userRepository.create({
          id: randomUUID(),
          name,
          email,
          passwordHash: await hashPasswordAsync(password),
          role: 'student',
          organization,
        })
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new AuthError(
            'EMAIL_TAKEN',
            409,
            'Email này đã được đăng ký.',
          )
        }
        throw error
      }

      return { user, token: issueToken(user, { tokenVersion: 0 }) }
    },

    async login(input) {
      await ensureReady()
      const email =
        typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
      const password = typeof input.password === 'string' ? input.password : ''

      if (!email || !password) {
        throw new AuthError(
          'INVALID_CREDENTIALS',
          401,
          'Email hoặc mật khẩu không đúng.',
        )
      }

      const user = await userRepository.findByEmail(email)
      if (!user) {
        await verifyPasswordAsync(password, DUMMY_PASSWORD_HASH)
        throw new AuthError(
          'INVALID_CREDENTIALS',
          401,
          'Email hoặc mật khẩu không đúng.',
        )
      }
      if (!(await verifyPasswordAsync(password, user.passwordHash))) {
        throw new AuthError(
          'INVALID_CREDENTIALS',
          401,
          'Email hoặc mật khẩu không đúng.',
        )
      }

      const publicUser = toPublicUser(user)
      return {
        user: publicUser,
        token: issueToken(publicUser, { tokenVersion: user.tokenVersion ?? 0 }),
      }
    },

    async getSessionFromToken(token) {
      if (!token) return null
      const payload = verifyToken(token, secret)
      if (!payload) return null
      await ensureReady()
      const user = await userRepository.findById(payload.sub)
      if (!user) return null
      if (payload.tv !== undefined && payload.tv !== (user.tokenVersion ?? 0)) {
        return null
      }
      if (payload.impersonatorId) {
        if (user.role !== 'student') {
          return null
        }
        const impersonator = await userRepository.findById(payload.impersonatorId)
        if (!impersonator || impersonator.role !== 'teacher') {
          return null
        }
        return {
          user: toPublicUser(user),
          impersonator: toPublicUser(impersonator),
        }
      }
      return { user: toPublicUser(user), impersonator: null }
    },

    async getUserFromToken(token) {
      const session = await this.getSessionFromToken(token)
      return session ? session.user : null
    },

    async startImpersonation(token, targetUserId) {
      const session = await this.getSessionFromToken(token)
      if (!session) {
        throw new AuthError(
          'AUTH_REQUIRED',
          401,
          'Vui lòng đăng nhập để tiếp tục.',
        )
      }
      if (session.impersonator) {
        throw new AuthError(
          'IMPERSONATION_FORBIDDEN',
          403,
          'Vui lòng quay lại tài khoản Giáo viên trước khi chuyển sang học sinh khác.',
        )
      }
      if (session.user.role !== 'teacher') {
        throw new AuthError(
          'TEACHER_REQUIRED',
          403,
          'Chỉ Giáo viên mới có quyền đăng nhập nhanh vào tài khoản học sinh.',
        )
      }
      const userId =
        typeof targetUserId === 'string' ? targetUserId.trim() : ''
      if (!userId) {
        throw new AuthError(
          'VALIDATION_ERROR',
          400,
          'Thiếu mã học sinh cần đăng nhập.',
        )
      }
      const target = await userRepository.findById(userId)
      if (!target) {
        throw new AuthError(
          'USER_NOT_FOUND',
          404,
          'Không tìm thấy tài khoản học sinh.',
        )
      }
      if (target.role !== 'student') {
        throw new AuthError(
          'VALIDATION_ERROR',
          400,
          'Chỉ có thể đăng nhập nhanh vào tài khoản học sinh.',
        )
      }
      const publicTarget = toPublicUser(target)
      return {
        user: publicTarget,
        impersonator: session.user,
        token: issueToken(publicTarget, {
          impersonatorId: session.user.id,
          tokenVersion: target.tokenVersion ?? 0,
        }),
      }
    },

    async stopImpersonation(token) {
      if (!token) {
        throw new AuthError(
          'AUTH_REQUIRED',
          401,
          'Vui lòng đăng nhập để tiếp tục.',
        )
      }
      const payload = verifyToken(token, secret)
      if (!payload) {
        throw new AuthError(
          'AUTH_REQUIRED',
          401,
          'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
        )
      }
      if (!payload.impersonatorId) {
        throw new AuthError(
          'IMPERSONATION_NOT_ACTIVE',
          400,
          'Phiên hiện tại không ở chế độ đóng vai học sinh.',
        )
      }
      await ensureReady()
      const teacher = await userRepository.findById(payload.impersonatorId)
      if (!teacher || teacher.role !== 'teacher') {
        throw new AuthError(
          'TEACHER_REQUIRED',
          403,
          'Không thể khôi phục tài khoản Giáo viên.',
        )
      }
      const publicTeacher = toPublicUser(teacher)
      return {
        user: publicTeacher,
        token: issueToken(publicTeacher, {
          tokenVersion: teacher.tokenVersion ?? 0,
        }),
      }
    },

    async updateProfile(userId, input) {
      await ensureReady()
      const name = typeof input.name === 'string' ? input.name.trim() : ''
      const organization =
        typeof input.organization === 'string' ? input.organization.trim() : ''

      if (name.length < 2 || name.length > 120) {
        throw new AuthError(
          'VALIDATION_ERROR',
          400,
          'Họ và tên phải có từ 2 đến 120 ký tự.',
        )
      }
      if (organization.length > 160) {
        throw new AuthError(
          'VALIDATION_ERROR',
          400,
          'Tên tổ chức tối đa 160 ký tự.',
        )
      }

      const updated = await userRepository.updateProfile(userId, {
        name,
        organization,
      })
      if (!updated) {
        throw new AuthError(
          'USER_NOT_FOUND',
          404,
          'Không tìm thấy tài khoản.',
        )
      }
      return updated
    },

    async changePassword(userId, input) {
      await ensureReady()
      const currentPassword =
        typeof input.currentPassword === 'string' ? input.currentPassword : ''
      const newPassword =
        typeof input.newPassword === 'string' ? input.newPassword : ''

      if (newPassword.length < 8 || newPassword.length > 128) {
        throw new AuthError(
          'VALIDATION_ERROR',
          400,
          'Mật khẩu mới phải có từ 8 đến 128 ký tự.',
        )
      }

      const user = await userRepository.findById(userId)
      if (!user) {
        throw new AuthError(
          'USER_NOT_FOUND',
          404,
          'Không tìm thấy tài khoản.',
        )
      }
      if (!(await verifyPasswordAsync(currentPassword, user.passwordHash))) {
        throw new AuthError(
          'INVALID_CREDENTIALS',
          401,
          'Mật khẩu hiện tại không đúng.',
        )
      }

      await userRepository.updatePasswordHash(
        userId,
        await hashPasswordAsync(newPassword),
      )
    },

    async listUsers() {
      await ensureReady()
      return userRepository.listAll()
    },

    async updateUserRole(actorId, targetId, role) {
      await ensureReady()
      if (role !== 'teacher' && role !== 'student') {
        throw new AuthError(
          'VALIDATION_ERROR',
          400,
          'Vai trò không hợp lệ. Chỉ chấp nhận "teacher" hoặc "student".',
        )
      }
      if (actorId === targetId && role !== 'teacher') {
        throw new AuthError(
          'SELF_DEMOTION_FORBIDDEN',
          400,
          'Bạn không thể tự hạ quyền Giáo viên của chính mình.',
        )
      }

      const updated = await userRepository.updateRole(targetId, role)
      if (!updated) {
        throw new AuthError(
          'USER_NOT_FOUND',
          404,
          'Không tìm thấy tài khoản.',
        )
      }
      return updated
    },
  }
}
