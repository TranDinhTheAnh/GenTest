import '../config/load-env.js'
import { Pool } from 'pg'

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  throw new Error('DATABASE_URL chưa được cấu hình.')
}

export const pool = new Pool({ connectionString })
