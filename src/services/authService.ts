export interface AuthUser {
  id: string
  name: string
  email: string
  role: string
  organization: string
  createdAt: string
}

interface StoredUser extends AuthUser {
  passwordHash: string
}

const USERS_KEY = 'testgen-auth-users'
const SESSION_KEY = 'testgen-auth-session'

function readUsers(): StoredUser[] {
  try {
    const value = localStorage.getItem(USERS_KEY)
    return value ? (JSON.parse(value) as StoredUser[]) : []
  } catch {
    return []
  }
}

function writeUsers(users: StoredUser[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users))
}

async function hashPassword(password: string) {
  const bytes = new TextEncoder().encode(password)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

function toPublicUser(user: StoredUser): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    organization: user.organization ?? '',
    createdAt: user.createdAt,
  }
}

export const authService = {
  getSession(): AuthUser | null {
    try {
      const value = localStorage.getItem(SESSION_KEY)
      return value ? (JSON.parse(value) as AuthUser) : null
    } catch {
      return null
    }
  },

  async register(input: { name: string; email: string; password: string }) {
    const name = input.name.trim()
    const email = input.email.trim().toLowerCase()

    if (name.length < 2) throw new Error('Tên phải có ít nhất 2 ký tự.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Email không hợp lệ.')
    }
    if (input.password.length < 8) {
      throw new Error('Mật khẩu phải có ít nhất 8 ký tự.')
    }

    const users = readUsers()
    if (users.some((user) => user.email === email)) {
      throw new Error('Email này đã được đăng ký.')
    }

    const user: StoredUser = {
      id: crypto.randomUUID(),
      name,
      email,
      role: 'Huấn luyện viên',
      organization: '',
      createdAt: new Date().toISOString(),
      passwordHash: await hashPassword(input.password),
    }
    writeUsers([...users, user])

    const publicUser = toPublicUser(user)
    localStorage.setItem(SESSION_KEY, JSON.stringify(publicUser))
    return publicUser
  },

  async login(input: { email: string; password: string }) {
    const email = input.email.trim().toLowerCase()
    const user = readUsers().find((item) => item.email === email)
    if (!user || (await hashPassword(input.password)) !== user.passwordHash) {
      throw new Error('Email hoặc mật khẩu không đúng.')
    }

    const publicUser = toPublicUser(user)
    localStorage.setItem(SESSION_KEY, JSON.stringify(publicUser))
    return publicUser
  },

  logout() {
    localStorage.removeItem(SESSION_KEY)
  },

  updateProfile(input: {
    name: string
    email: string
    role: string
    organization: string
  }): AuthUser {
    const current = this.getSession()
    if (!current) throw new Error('Bạn cần đăng nhập để cập nhật hồ sơ.')

    const name = input.name.trim()
    const email = input.email.trim().toLowerCase()
    if (name.length < 2) throw new Error('Tên phải có ít nhất 2 ký tự.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Email không hợp lệ.')
    }

    const users = readUsers()
    if (users.some((user) => user.id !== current.id && user.email === email)) {
      throw new Error('Email này đã được sử dụng bởi tài khoản khác.')
    }

    const updated = users.find((user) => user.id === current.id)
    if (!updated) throw new Error('Không tìm thấy tài khoản.')
    updated.name = name
    updated.email = email
    updated.role = input.role
    updated.organization = input.organization.trim()
    writeUsers(users)

    const publicUser = toPublicUser(updated)
    localStorage.setItem(SESSION_KEY, JSON.stringify(publicUser))
    return publicUser
  },
}
