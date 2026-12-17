import '../config/load-env.js'
import { Pool } from 'pg'

export function createPostgresPool(env: NodeJS.ProcessEnv = process.env): Pool {
  const connectionString = env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL chưa được cấu hình.')
  }

  return new Pool({ connectionString })
}
