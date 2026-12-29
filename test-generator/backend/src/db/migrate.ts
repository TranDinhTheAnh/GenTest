import '../config/load-env.js'
import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { Pool } from 'pg'

const connectionString =
  process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL
if (!connectionString) {
  throw new Error(
    'Cần cấu hình DATABASE_URL_UNPOOLED (direct) hoặc DATABASE_URL.',
  )
}

const databaseHost = new URL(connectionString).hostname
if (databaseHost.includes('-pooler')) {
  throw new Error(
    'Migration cần kết nối direct. Hãy đặt DATABASE_URL_UNPOOLED bằng connection string không có hậu tố -pooler.',
  )
}

const pool = new Pool({ connectionString })

try {
  const migrationsDir = new URL('./migrations/', import.meta.url)
  const files = (await readdir(fileURLToPath(migrationsDir)))
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b))

  for (const file of files) {
    const migrationPath = fileURLToPath(new URL(file, migrationsDir))
    const migration = await readFile(migrationPath, 'utf8')
    await pool.query(migration)
    console.info(`Database migration applied: ${file}`)
  }
} finally {
  await pool.end()
}
