import type { Pool } from 'pg'
import type {
  CreateUserInput,
  PublicUser,
  StoredUser,
  UpdateUserProfileInput,
  UserRepository,
  UserRole,
} from '../models/user-repository.js'

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isInvalidUuidError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '22P02'
  )
}

type PgUserRow = {
  id: string
  name: string
  email: string
  password_hash: string
  role: string
  organization: string
  token_version?: number | string
  created_at: Date | string
  updated_at: Date | string
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function mapStoredUser(row: PgUserRow): StoredUser {
  const role: UserRole = row.role === 'teacher' ? 'teacher' : 'student'
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role,
    organization: row.organization ?? '',
    tokenVersion: Number(row.token_version ?? 0),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  }
}

function mapPublicUser(row: PgUserRow): PublicUser {
  const role: UserRole = row.role === 'teacher' ? 'teacher' : 'student'
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role,
    organization: row.organization ?? '',
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  }
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  name varchar(120) NOT NULL CHECK (length(trim(name)) > 0),
  email varchar(255) NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('teacher', 'student')),
  organization varchar(160) NOT NULL DEFAULT '',
  token_version integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS users_role_idx ON users (role);
`

export function createPostgresUserRepository(pool: Pool): UserRepository {
  let schemaPromise: Promise<void> | undefined

  async function ensureSchema(): Promise<void> {
    if (!schemaPromise) {
      schemaPromise = pool
        .query(SCHEMA_SQL)
        .then(() => undefined)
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
      const result = await pool.query<PgUserRow>(
        'SELECT id, name, email, password_hash, role, organization, token_version, created_at, updated_at FROM users WHERE email = $1 LIMIT 1',
        [email.trim().toLowerCase()],
      )
      const row = result.rows[0]
      return row ? mapStoredUser(row) : null
    },

    async findById(id: string): Promise<StoredUser | null> {
      await ensureSchema()
      if (!UUID_REGEX.test(id)) return null
      try {
        const result = await pool.query<PgUserRow>(
          'SELECT id, name, email, password_hash, role, organization, token_version, created_at, updated_at FROM users WHERE id = $1 LIMIT 1',
          [id],
        )
        const row = result.rows[0]
        return row ? mapStoredUser(row) : null
      } catch (error) {
        if (isInvalidUuidError(error)) return null
        throw error
      }
    },

    async listAll(): Promise<PublicUser[]> {
      await ensureSchema()
      const result = await pool.query<PgUserRow>(
        'SELECT id, name, email, password_hash, role, organization, created_at, updated_at FROM users ORDER BY created_at ASC',
      )
      return result.rows.map(mapPublicUser)
    },

    async create(input: CreateUserInput): Promise<PublicUser> {
      await ensureSchema()
      const email = input.email.trim().toLowerCase()
      const organization = (input.organization ?? '').trim()
      const result = await pool.query<PgUserRow>(
        `INSERT INTO users (id, name, email, password_hash, role, organization)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, name, email, password_hash, role, organization, created_at, updated_at`,
        [input.id, input.name.trim(), email, input.passwordHash, input.role, organization],
      )
      return mapPublicUser(result.rows[0])
    },

    async updateProfile(
      id: string,
      input: UpdateUserProfileInput,
    ): Promise<PublicUser | null> {
      await ensureSchema()
      if (!UUID_REGEX.test(id)) return null
      try {
        const result = await pool.query<PgUserRow>(
          `UPDATE users
           SET name = $1, organization = $2, updated_at = now()
           WHERE id = $3
           RETURNING id, name, email, password_hash, role, organization, created_at, updated_at`,
          [input.name.trim(), input.organization.trim(), id],
        )
        const row = result.rows[0]
        return row ? mapPublicUser(row) : null
      } catch (error) {
        if (isInvalidUuidError(error)) return null
        throw error
      }
    },

    async updatePasswordHash(
      id: string,
      passwordHash: string,
    ): Promise<boolean> {
      await ensureSchema()
      if (!UUID_REGEX.test(id)) return false
      try {
        const result = await pool.query(
          'UPDATE users SET password_hash = $1, token_version = token_version + 1, updated_at = now() WHERE id = $2',
          [passwordHash, id],
        )
        return (result.rowCount ?? 0) > 0
      } catch (error) {
        if (isInvalidUuidError(error)) return false
        throw error
      }
    },

    async updateRole(id: string, role: UserRole): Promise<PublicUser | null> {
      await ensureSchema()
      if (!UUID_REGEX.test(id)) return null
      try {
        const result = await pool.query<PgUserRow>(
          `UPDATE users
           SET role = $1, updated_at = now()
           WHERE id = $2
           RETURNING id, name, email, password_hash, role, organization, created_at, updated_at`,
          [role, id],
        )
        const row = result.rows[0]
        return row ? mapPublicUser(row) : null
      } catch (error) {
        if (isInvalidUuidError(error)) return null
        throw error
      }
    },
  }
}
