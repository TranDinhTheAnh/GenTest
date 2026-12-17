import { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor/editor/editor.api.js'
import editorWorker from 'monaco-editor/editor/editor.worker.js?worker'
import {
  testGeneratorMonacoLightTheme,
  testGeneratorMonacoTheme,
} from './monacoTheme'

declare global {
  interface Window {
    MonacoEnvironment: {
      getWorker(workerId: string, label: string): Worker
    }
  }
}

window.MonacoEnvironment = {
  getWorker() {
    return new editorWorker()
  },
}

loader.config({ monaco })
monaco.editor.defineTheme('test-generator', testGeneratorMonacoTheme)
monaco.editor.defineTheme('test-generator-light', testGeneratorMonacoLightTheme)

monaco.languages.register({ id: 'pascal' })
monaco.languages.setMonarchTokensProvider('pascal', {
  ignoreCase: true,
  keywords: [
    'and', 'array', 'begin', 'case', 'const', 'div', 'do', 'downto', 'else',
    'end', 'for', 'function', 'if', 'in', 'mod', 'not', 'of', 'or', 'procedure',
    'program', 'record', 'repeat', 'then', 'to', 'type', 'until', 'uses', 'var',
    'while',
  ],
  tokenizer: {
    root: [
      [/\/\/.*$/, 'comment'],
      [/\{/, 'comment', '@braceComment'],
      [/\(\*/, 'comment', '@parenComment'],
      [/'([^']|'')*'/, 'string'],
      [/\b\d+(\.\d+)?\b/, 'number'],
      [/[a-z_]\w*/, {
        cases: {
          '@keywords': 'keyword',
          '@default': 'identifier',
        },
      }],
      [/[;,.()[\]]/, 'delimiter'],
      [/[+\-*/=<>:]/, 'operator'],
    ],
    braceComment: [[/[^}]+/, 'comment'], [/\}/, 'comment', '@pop']],
    parenComment: [[/[^*]+/, 'comment'], [/\*\)/, 'comment', '@pop'], [/\*/, 'comment']],
  },
})

const languageRegistrations = new Map<string, Promise<void>>()

export function loadMonacoLanguage(language: string) {
  const loadLanguage =
    language === 'cpp'
      ? () => import('monaco-editor/languages/definitions/cpp/register.js')
      : language === 'python'
        ? () => import('monaco-editor/languages/definitions/python/register.js')
        : undefined

  if (!loadLanguage) return Promise.resolve()

  const existingRegistration = languageRegistrations.get(language)
  if (existingRegistration) return existingRegistration

  const registration = loadLanguage()
    .then(() => undefined)
    .catch((error: unknown) => {
      languageRegistrations.delete(language)
      throw error
    })
  languageRegistrations.set(language, registration)
  return registration
}

export async function tokenizeSolverCode(code: string, language: string) {
  await loadMonacoLanguage(language)
  let tokens = monaco.editor.tokenize(code, language)
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (tokens.some((line) => line.some((token) => token.type))) return tokens
    await new Promise<void>((resolve) => window.setTimeout(resolve, 24))
    tokens = monaco.editor.tokenize(code, language)
  }
  if (code.trim()) {
    throw new Error(`Chưa sẵn sàng bộ tô màu cho ngôn ngữ ${language}.`)
  }
  return tokens
}
