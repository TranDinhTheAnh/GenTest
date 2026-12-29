import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { PublicUser } from '../models/user-repository.js'
import {
  AuthError,
  buildClearSessionCookie,
  buildSessionCookie,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  type AuthService,
} from '../services/auth-service.js'

import type { LearningProfileService } from '../services/learning-profile-service.js'

export async function getRequestUser(
  request: FastifyRequest,
  authService: AuthService,
): Promise<PublicUser | null> {
  const cookies = parseCookieHeader(request.headers.cookie)
  const token = cookies[SESSION_COOKIE_NAME]
  return authService.getUserFromToken(token)
}

export async function requireAuth(
  request: FastifyRequest,
  authService: AuthService,
): Promise<PublicUser> {
  const user = await getRequestUser(request, authService)
  if (!user) {
    throw new AuthError(
      'AUTH_REQUIRED',
      401,
      'Vui lòng đăng nhập để tiếp tục.',
    )
  }
  return user
}

/**
 * Guard tái sử dụng cho các route chỉ dành cho Giáo viên
 * (ví dụ: thêm/xóa Bài tập khi mở rộng module Bài tập sau này).
 */
export async function requireTeacher(
  request: FastifyRequest,
  authService: AuthService,
): Promise<PublicUser> {
  const user = await requireAuth(request, authService)
  if (user.role !== 'teacher') {
    throw new AuthError(
      'TEACHER_REQUIRED',
      403,
      'Chỉ Giáo viên mới có quyền thực hiện thao tác này.',
    )
  }
  return user
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  authService: AuthService,
  learningProfileService?: LearningProfileService,
) {
  app.get('/api/auth/me', async (request) => {
    const cookies = parseCookieHeader(request.headers.cookie)
    const session = await authService.getSessionFromToken(
      cookies[SESSION_COOKIE_NAME],
    )
    return {
      data: {
        user: session?.user ?? null,
        impersonator: session?.impersonator ?? null,
      },
    }
  })

  app.post('/api/auth/register', async (request, reply) => {
    const body = (request.body ?? {}) as {
      name?: unknown
      email?: unknown
      password?: unknown
      organization?: unknown
    }
    const { user, token } = await authService.register(body)
    reply.header('Set-Cookie', buildSessionCookie(token))
    return reply.code(201).send({ data: { user } })
  })

  app.post('/api/auth/login', async (request, reply) => {
    const body = (request.body ?? {}) as {
      email?: unknown
      password?: unknown
    }
    const { user, token } = await authService.login(body)
    reply.header('Set-Cookie', buildSessionCookie(token))
    return reply.send({ data: { user } })
  })

  app.post('/api/auth/logout', async (_request, reply) => {
    reply.header('Set-Cookie', buildClearSessionCookie())
    return reply.send({ data: { ok: true } })
  })

  app.patch('/api/auth/profile', async (request) => {
    const cookies = parseCookieHeader(request.headers.cookie)
    const session = await authService.getSessionFromToken(
      cookies[SESSION_COOKIE_NAME],
    )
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
        'Không thể cập nhật hồ sơ khi đang đóng vai học sinh.',
      )
    }
    const body = (request.body ?? {}) as {
      name?: unknown
      organization?: unknown
    }
    const user = await authService.updateProfile(session.user.id, body)
    return { data: { user } }
  })

  app.post('/api/auth/impersonate', async (request, reply) => {
    const cookies = parseCookieHeader(request.headers.cookie)
    const body = (request.body ?? {}) as { userId?: unknown }
    const { user, impersonator, token } = await authService.startImpersonation(
      cookies[SESSION_COOKIE_NAME],
      body.userId,
    )
    reply.header('Set-Cookie', buildSessionCookie(token))
    return reply.send({ data: { user, impersonator } })
  })

  app.post('/api/auth/impersonate/stop', async (request, reply) => {
    const cookies = parseCookieHeader(request.headers.cookie)
    const { user, token } = await authService.stopImpersonation(
      cookies[SESSION_COOKIE_NAME],
    )
    reply.header('Set-Cookie', buildSessionCookie(token))
    return reply.send({ data: { user, impersonator: null } })
  })

  app.post('/api/auth/change-password', async (request) => {
    const cookies = parseCookieHeader(request.headers.cookie)
    const session = await authService.getSessionFromToken(
      cookies[SESSION_COOKIE_NAME],
    )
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
        'Không thể đổi mật khẩu khi đang đóng vai học sinh.',
      )
    }
    const body = (request.body ?? {}) as {
      currentPassword?: unknown
      newPassword?: unknown
    }
    await authService.changePassword(session.user.id, body)
    return { data: { ok: true } }
  })

  app.get('/api/auth/users', async (request) => {
    await requireTeacher(request, authService)
    const users = await authService.listUsers()
    return { data: { users } }
  })

  app.patch('/api/auth/users/:id/role', async (request) => {
    const actor = await requireTeacher(request, authService)
    const params = request.params as { id: string }
    const body = (request.body ?? {}) as { role?: unknown }
    const user = await authService.updateUserRole(actor.id, params.id, body.role)
    return { data: { user } }
  })

  app.get('/api/auth/learning-profile', async (request) => {
    const currentUser = await requireAuth(request, authService)
    const profile = learningProfileService
      ? await learningProfileService.getProfile(currentUser.id)
      : null
    return { data: { profile } }
  })

  app.get('/api/auth/users/:id/learning-profile', async (request) => {
    await requireTeacher(request, authService)
    const params = request.params as { id: string }
    const profile = learningProfileService
      ? await learningProfileService.getProfile(params.id)
      : null
    return { data: { profile } }
  })

  app.delete('/api/auth/users/:id/learning-profile', async (request) => {
    await requireTeacher(request, authService)
    const params = request.params as { id: string }
    if (learningProfileService) {
      await learningProfileService.resetProfile(params.id)
    }
    return { data: { ok: true } }
  })
}
