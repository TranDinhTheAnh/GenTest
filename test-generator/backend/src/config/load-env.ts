import dotenv from 'dotenv'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const configDirectory = fileURLToPath(new URL('.', import.meta.url))
const backendRoot = resolve(configDirectory, '../..')
const repositoryRoot = resolve(backendRoot, '../..')

dotenv.config({ path: resolve(backendRoot, '.env') })
dotenv.config({ path: resolve(repositoryRoot, '.env.local') })
