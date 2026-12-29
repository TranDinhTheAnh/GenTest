import '../config/load-env.js'
import { Pool } from 'pg'

export function createPostgresPool(env: NodeJS.ProcessEnv = process.env): Pool {
  const connectionString = env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL chưa được cấu hình.')
  }

  const parsedMax = Number(env.PG_POOL_MAX ?? 10)
  const max = Number.isFinite(parsedMax) && parsedMax > 0 ? Math.floor(parsedMax) : 10

  const pool = new Pool({
    connectionString,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  })

  pool.on('error', (error) => {
    console.error(
      `Unexpected Postgres pool error: ${error instanceof Error ? error.name : 'UnknownError'}`,
    )
  })

  return pool
}
