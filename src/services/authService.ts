import type { LearningProfile } from '../../test-generator/shared/src/learning-profile'

export type { LearningProfile }
export type UserRole = 'teacher' | 'student'

export interface AuthUser {
  id: string
  name: string
  email: string
  role: UserRole
  organization: string
  createdAt: string
  updatedAt: string
}

export function isTeacher(user: AuthUser | null | undefined): boolean {
  return user?.role === 'teacher'
}

export function roleLabel(role: UserRole): string {
  return role === 'teacher' ? 'Giáo viên' : 'Học sinh'
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '')
  .trim()
  .replace(/\/+$/, '')

function authUrl(path: string): string {
  return API_BASE_URL ? `${API_BASE_URL}${path}` : path
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as {
      error?: { message?: string }
    }
    if (body?.error?.message) return body.error.message
  } catch {
    // Fallback below
  }
  if (response.status >= 500) return 'Không thể kết nối máy chủ xác thực.'
  return `Yêu cầu thất bại (HTTP ${response.status}).`
}

type UnauthorizedHandler = () => void
const unauthorizedHandlers = new Set<UnauthorizedHandler>()

const SKIP_UNAUTHORIZED_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/me',
])

function notifyUnauthorized() {
  for (const handler of unauthorizedHandlers) {
    try {
      handler()
    } catch {
      // Ignore handler errors so remaining listeners still run.
    }
  }
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  let response: Response
  try {
    response = await fetch(authUrl(path), {
      ...init,
      credentials: 'include',
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    })
  } catch {
    throw new Error('Không thể kết nối tới máy chủ. Vui lòng thử lại sau.')
  }

  if (!response.ok) {
    if (response.status === 401 && !SKIP_UNAUTHORIZED_PATHS.has(path)) {
      notifyUnauthorized()
    }
    throw new Error(await parseErrorMessage(response))
  }

  const envelope = (await response.json()) as { data: T }
  return envelope.data
}

export interface AuthSession {
  user: AuthUser | null
  impersonator: AuthUser | null
}

export const authService = {
  onUnauthorized(handler: UnauthorizedHandler): () => void {
    unauthorizedHandlers.add(handler)
    return () => {
      unauthorizedHandlers.delete(handler)
    }
  },

  async getSessionDetails(): Promise<AuthSession> {
    try {
      const response = await fetch(authUrl('/api/auth/me'), {
        method: 'GET',
        credentials: 'include',
      })
      if (!response.ok) return { user: null, impersonator: null }
      const envelope = (await response.json()) as {
        data?: {
          user?: AuthUser | null
          impersonator?: AuthUser | null
        }
      }
      return {
        user: envelope.data?.user ?? null,
        impersonator: envelope.data?.impersonator ?? null,
      }
    } catch {
      return { user: null, impersonator: null }
    }
  },

  async getSession(): Promise<AuthUser | null> {
    const session = await this.getSessionDetails()
    return session.user
  },

  async impersonateUser(
    userId: string,
  ): Promise<{ user: AuthUser; impersonator: AuthUser }> {
    return requestJson<{ user: AuthUser; impersonator: AuthUser }>(
      '/api/auth/impersonate',
      {
        method: 'POST',
        body: JSON.stringify({ userId }),
      },
    )
  },

  async stopImpersonation(): Promise<AuthUser> {
    const data = await requestJson<{ user: AuthUser }>(
      '/api/auth/impersonate/stop',
      {
        method: 'POST',
      },
    )
    return data.user
  },

  async login(input: { email: string; password: string }): Promise<AuthUser> {
    const data = await requestJson<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return data.user
  },

  async register(input: {
    name: string
    email: string
    password: string
    organization?: string
  }): Promise<AuthUser> {
    const data = await requestJson<{ user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    return data.user
  },

  async logout(): Promise<void> {
    let response: Response
    try {
      response = await fetch(authUrl('/api/auth/logout'), {
        method: 'POST',
        credentials: 'include',
      })
    } catch {
      throw new Error('Không thể kết nối tới máy chủ để đăng xuất. Vui lòng thử lại.')
    }
    if (!response.ok && response.status !== 401) {
      throw new Error(await parseErrorMessage(response))
    }
  },

  async updateProfile(input: {
    name: string
    organization: string
  }): Promise<AuthUser> {
    const data = await requestJson<{ user: AuthUser }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(input),
    })
    return data.user
  },

  async changePassword(input: {
    currentPassword: string
    newPassword: string
  }): Promise<void> {
    await requestJson<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },

  async listUsers(): Promise<AuthUser[]> {
    const data = await requestJson<{ users: AuthUser[] }>('/api/auth/users', {
      method: 'GET',
    })
    return data.users
  },

  async updateUserRole(userId: string, role: UserRole): Promise<AuthUser> {
    const data = await requestJson<{ user: AuthUser }>(
      `/api/auth/users/${encodeURIComponent(userId)}/role`,
      {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      },
    )
    return data.user
  },

  async getMyLearningProfile(): Promise<LearningProfile | null> {
    const data = await requestJson<{ profile: LearningProfile | null }>(
      '/api/auth/learning-profile',
      { method: 'GET' },
    )
    return data.profile
  },

  async getStudentLearningProfile(
    userId: string,
  ): Promise<LearningProfile | null> {
    const data = await requestJson<{ profile: LearningProfile | null }>(
      `/api/auth/users/${encodeURIComponent(userId)}/learning-profile`,
      { method: 'GET' },
    )
    return data.profile
  },

  async resetStudentLearningProfile(userId: string): Promise<void> {
    await requestJson<{ ok: boolean }>(
      `/api/auth/users/${encodeURIComponent(userId)}/learning-profile`,
      { method: 'DELETE' },
    )
  },
}
