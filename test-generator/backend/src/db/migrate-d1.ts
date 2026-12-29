import '../config/load-env.js'
import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createD1ClientFromEnv } from './d1-client.js'

const client = createD1ClientFromEnv()
const migrationsDir = new URL('./migrations/d1/', import.meta.url)
const files = (await readdir(fileURLToPath(migrationsDir)))
  .filter((file) => file.endsWith('.sql'))
  .sort((a, b) => a.localeCompare(b))

for (const file of files) {
  const migrationPath = fileURLToPath(new URL(file, migrationsDir))
  const migration = await readFile(migrationPath, 'utf8')
  try {
    await client.executeBatch(migration)
    console.info(`Cloudflare D1 migration applied: ${file}`)
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (/duplicate column name/i.test(message)) {
      console.info(`Cloudflare D1 migration already applied: ${file}`)
      continue
    }
    throw error
  }
}
