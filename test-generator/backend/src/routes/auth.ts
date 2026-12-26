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
) {
  app.get('/api/auth/me', async (request) => {
    const user = await getRequestUser(request, authService)
    return { data: { user } }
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
    const currentUser = await requireAuth(request, authService)
    const body = (request.body ?? {}) as {
      name?: unknown
      organization?: unknown
    }
    const user = await authService.updateProfile(currentUser.id, body)
    return { data: { user } }
  })

  app.post('/api/auth/change-password', async (request) => {
    const currentUser = await requireAuth(request, authService)
    const body = (request.body ?? {}) as {
      currentPassword?: unknown
      newPassword?: unknown
    }
    await authService.changePassword(currentUser.id, body)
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
}
