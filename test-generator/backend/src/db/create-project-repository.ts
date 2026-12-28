import type { ExerciseRepository } from '../models/exercise-repository.js'
import type { LearningProfileRepository } from '../models/learning-profile-repository.js'
import type { ProjectRepository } from '../models/project-repository.js'
import type { UserRepository } from '../models/user-repository.js'
import { createD1ClientFromEnv } from './d1-client.js'
import { createD1ExerciseRepository } from './d1-exercise-repository.js'
import { createD1LearningProfileRepository } from './d1-learning-profile-repository.js'
import { createD1ProjectRepository } from './d1-project-repository.js'
import { createD1UserRepository } from './d1-user-repository.js'
import { createPostgresExerciseRepository } from './exercise-repository.js'
import { createPostgresLearningProfileRepository } from './learning-profile-repository.js'
import { createPostgresPool } from './pool.js'
import { createPostgresProjectRepository } from './project-repository.js'
import { createPostgresUserRepository } from './user-repository.js'

export type DatabaseProvider = 'd1' | 'postgres'

export type ProjectRepositoryHandle = {
  provider: DatabaseProvider
  repository: ProjectRepository
  userRepository: UserRepository
  exerciseRepository: ExerciseRepository
  learningProfileRepository: LearningProfileRepository
  close(): Promise<void>
}

export function resolveDatabaseProvider(
  env: NodeJS.ProcessEnv = process.env,
): DatabaseProvider {
  const configured = env.DB_PROVIDER?.trim().toLowerCase()
  if (configured === 'd1' || configured === 'postgres') {
    return configured
  }
  if (configured) {
    throw new Error(
      `DB_PROVIDER="${env.DB_PROVIDER}" không hợp lệ. Chỉ hỗ trợ "d1" hoặc "postgres".`,
    )
  }

  if (env.CLOUDFLARE_D1_DATABASE_ID?.trim()) {
    return 'd1'
  }
  if (env.DATABASE_URL?.trim()) {
    return 'postgres'
  }

  throw new Error(
    'Chưa cấu hình database. Hãy đặt DB_PROVIDER=d1 cùng CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID, CLOUDFLARE_API_TOKEN (hoặc DATABASE_URL cho PostgreSQL).',
  )
}

export function createProjectRepositoryFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): ProjectRepositoryHandle {
  const provider = resolveDatabaseProvider(env)

  if (provider === 'd1') {
    const client = createD1ClientFromEnv(env)
    return {
      provider,
      repository: createD1ProjectRepository(client),
      userRepository: createD1UserRepository(client),
      exerciseRepository: createD1ExerciseRepository(client),
      learningProfileRepository: createD1LearningProfileRepository(client),
      async close() {
        // Stateless HTTP client — nothing to close.
      },
    }
  }

  const pool = createPostgresPool(env)
  return {
    provider,
    repository: createPostgresProjectRepository(pool),
    userRepository: createPostgresUserRepository(pool),
    exerciseRepository: createPostgresExerciseRepository(pool),
    learningProfileRepository: createPostgresLearningProfileRepository(pool),
    async close() {
      await pool.end()
    },
  }
}
