import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = new URL('../prompts/explainer-example.html', import.meta.url)
const target = new URL('../dist/backend/prompts/explainer-example.html', import.meta.url)

mkdirSync(dirname(fileURLToPath(target)), { recursive: true })
copyFileSync(fileURLToPath(source), fileURLToPath(target))
