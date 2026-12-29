import type {
  CreateUserInput,
  PublicUser,
  StoredUser,
  UpdateUserProfileInput,
  UserRepository,
  UserRole,
} from '../models/user-repository.js'
import type { D1Client } from './d1-client.js'

type D1UserRow = {
  id: string
  name: string
  email: string
  password_hash: string
  role: string
  organization: string
  token_version?: number
  created_at: string
  updated_at: string
}

function mapStoredUser(row: D1UserRow): StoredUser {
  const role: UserRole = row.role === 'teacher' ? 'teacher' : 'student'
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role,
    organization: row.organization ?? '',
    tokenVersion: Number(row.token_version ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapPublicUser(row: D1UserRow): PublicUser {
  const role: UserRole = row.role === 'teacher' ? 'teacher' : 'student'
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role,
    organization: row.organization ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('teacher', 'student')),
  organization TEXT NOT NULL DEFAULT '',
  token_version INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS users_role_idx ON users (role);
`

export function createD1UserRepository(client: D1Client): UserRepository {
  let schemaPromise: Promise<void> | undefined

  async function ensureSchema(): Promise<void> {
    if (!schemaPromise) {
      schemaPromise = client
        .executeBatch(SCHEMA_SQL)
        .then(async () => {
          try {
            await client.query(
              'ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0',
            )
          } catch (error) {
            const message = error instanceof Error ? error.message : ''
            if (!/duplicate column name/i.test(message)) {
              throw error
            }
          }
        })
        .catch((error) => {
          schemaPromise = undefined
          throw error
        })
    }
    await schemaPromise
  }

  return {
    ensureSchema,

    async findByEmail(email: string): Promise<StoredUser | null> {
      await ensureSchema()
      const result = await client.query<D1UserRow>(
        'SELECT id, name, email, password_hash, role, organization, token_version, created_at, updated_at FROM users WHERE email = ? LIMIT 1',
        [email.trim().toLowerCase()],
      )
      const row = result.results[0]
      return row ? mapStoredUser(row) : null
    },

    async findById(id: string): Promise<StoredUser | null> {
      await ensureSchema()
      const result = await client.query<D1UserRow>(
        'SELECT id, name, email, password_hash, role, organization, token_version, created_at, updated_at FROM users WHERE id = ? LIMIT 1',
        [id],
      )
      const row = result.results[0]
      return row ? mapStoredUser(row) : null
    },

    async listAll(): Promise<PublicUser[]> {
      await ensureSchema()
      const result = await client.query<D1UserRow>(
        'SELECT id, name, email, password_hash, role, organization, created_at, updated_at FROM users ORDER BY created_at ASC',
      )
      return result.results.map(mapPublicUser)
    },

    async create(input: CreateUserInput): Promise<PublicUser> {
      await ensureSchema()
      const now = new Date().toISOString()
      const email = input.email.trim().toLowerCase()
      const organization = (input.organization ?? '').trim()
      await client.query(
        'INSERT INTO users (id, name, email, password_hash, role, organization, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          input.id,
          input.name.trim(),
          email,
          input.passwordHash,
          input.role,
          organization,
          now,
          now,
        ],
      )
      return {
        id: input.id,
        name: input.name.trim(),
        email,
        role: input.role,
        organization,
        createdAt: now,
        updatedAt: now,
      }
    },

    async updateProfile(
      id: string,
      input: UpdateUserProfileInput,
    ): Promise<PublicUser | null> {
      await ensureSchema()
      const now = new Date().toISOString()
      await client.query(
        'UPDATE users SET name = ?, organization = ?, updated_at = ? WHERE id = ?',
        [input.name.trim(), input.organization.trim(), now, id],
      )
      const found = await this.findById(id)
      if (!found) return null
      const { passwordHash: _passwordHash, ...publicUser } = found
      return publicUser
    },

    async updatePasswordHash(
      id: string,
      passwordHash: string,
    ): Promise<boolean> {
      await ensureSchema()
      const now = new Date().toISOString()
      const result = await client.query(
        'UPDATE users SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE id = ?',
        [passwordHash, now, id],
      )
      return (result.meta?.changes ?? 0) > 0
    },

    async updateRole(id: string, role: UserRole): Promise<PublicUser | null> {
      await ensureSchema()
      const now = new Date().toISOString()
      await client.query(
        'UPDATE users SET role = ?, updated_at = ? WHERE id = ?',
        [role, now, id],
      )
      const found = await this.findById(id)
      if (!found) return null
      const { passwordHash: _passwordHash, ...publicUser } = found
      return publicUser
    },
  }
}
