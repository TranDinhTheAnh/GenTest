import './config/load-env.js'
import { createApp } from './app.js'
import { createPostgresProjectRepository } from './db/project-repository.js'
import { pool } from './db/pool.js'

const port = Number(process.env.API_PORT ?? 3000)
const host = process.env.API_HOST ?? '127.0.0.1'
const corsOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:5173'

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('API_PORT phải là số nguyên từ 1 đến 65535.')
}

const app = await createApp({
  projectRepository: createPostgresProjectRepository(pool),
  corsOrigin,
})

try {
  await app.listen({ port, host })
} catch (error) {
  app.log.error(
    { errorName: error instanceof Error ? error.name : 'Unknown' },
    'Server startup failed',
  )
  await pool.end()
  process.exitCode = 1
}
