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
    throw new Error(await parseErrorMessage(response))
  }

  const envelope = (await response.json()) as { data: T }
  return envelope.data
}

export const authService = {
  async getSession(): Promise<AuthUser | null> {
    try {
      const response = await fetch(authUrl('/api/auth/me'), {
        method: 'GET',
        credentials: 'include',
      })
      if (!response.ok) return null
      const envelope = (await response.json()) as {
        data?: { user?: AuthUser | null }
      }
      return envelope.data?.user ?? null
    } catch {
      return null
    }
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
    try {
      await fetch(authUrl('/api/auth/logout'), {
        method: 'POST',
        credentials: 'include',
      })
    } catch {
      // Ignore network errors on logout.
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
}
