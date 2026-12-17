import dotenv from 'dotenv'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const configDirectory = fileURLToPath(new URL('.', import.meta.url))
const candidateBackendRoot = resolve(configDirectory, '../..')
const backendRoot = existsSync(resolve(candidateBackendRoot, 'package.json'))
  ? candidateBackendRoot
  : resolve(configDirectory, '../../../..')
const repositoryRoot = resolve(backendRoot, '../..')

dotenv.config({ path: resolve(backendRoot, '.env') })
dotenv.config({ path: resolve(repositoryRoot, '.env.local') })
