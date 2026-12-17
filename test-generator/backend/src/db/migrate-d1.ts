import '../config/load-env.js'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createD1ClientFromEnv } from './d1-client.js'

const client = createD1ClientFromEnv()
const migrationPath = fileURLToPath(
  new URL('./migrations/d1/001-create-projects.sql', import.meta.url),
)
const migration = await readFile(migrationPath, 'utf8')
await client.executeBatch(migration)
console.info('Cloudflare D1 migration applied.')
