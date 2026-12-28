import './config/load-env.js'
import { createApp, parseCorsOrigin } from './app.js'
import { createProjectRepositoryFromEnv } from './db/create-project-repository.js'

const port = Number(process.env.API_PORT ?? 3000)
const host = process.env.API_HOST ?? '127.0.0.1'
const corsOrigin = parseCorsOrigin(process.env.CORS_ORIGIN)

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('API_PORT phải là số nguyên từ 1 đến 65535.')
}

const db = createProjectRepositoryFromEnv()

const app = await createApp({
  projectRepository: db.repository,
  userRepository: db.userRepository,
  exerciseRepository: db.exerciseRepository,
  learningProfileRepository: db.learningProfileRepository,
  corsOrigin,
})

try {
  await app.listen({ port, host })
  app.log.info({ dbProvider: db.provider }, 'Backend database connected')
} catch (error) {
  app.log.error(
    { errorName: error instanceof Error ? error.name : 'Unknown' },
    'Server startup failed',
  )
  await db.close()
  process.exitCode = 1
}
