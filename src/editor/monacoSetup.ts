import { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor/editor/editor.api.js'
import 'monaco-editor/editor/contrib/hover/browser/hoverContribution.js'
import 'monaco-editor/editor/contrib/find/browser/findController.js'
import 'monaco-editor/editor/contrib/wordOperations/browser/wordOperations.js'
import 'monaco-editor/editor/contrib/bracketMatching/browser/bracketMatching.js'
import 'monaco-editor/editor/contrib/comment/browser/comment.js'
import 'monaco-editor/editor/contrib/clipboard/browser/clipboard.js'
import 'monaco-editor/editor/contrib/contextmenu/browser/contextmenu.js'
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

const grammarRegistrations = new Map<string, Promise<void>>()

async function loadMonacoGrammar(language: string) {
  const existing = grammarRegistrations.get(language)
  if (existing) return existing

  const loadGrammar =
    language === 'cpp'
      ? () =>
          // @ts-expect-error monaco-editor 0.58 omits .d.ts for internal language definitions
          import('monaco-editor/languages/definitions/cpp/cpp.js').then((mod: { language?: monaco.languages.IMonarchLanguage }) => {
            if (mod.language) {
              monaco.languages.setMonarchTokensProvider('cpp', mod.language)
            }
          })
      : language === 'python'
        ? () =>
            // @ts-expect-error monaco-editor 0.58 omits .d.ts for internal language definitions
            import('monaco-editor/languages/definitions/python/python.js').then((mod: { language?: monaco.languages.IMonarchLanguage }) => {
              if (mod.language) {
                monaco.languages.setMonarchTokensProvider('python', mod.language)
              }
            })
        : undefined

  if (!loadGrammar) return

  const promise = loadGrammar().catch((error: unknown) => {
    grammarRegistrations.delete(language)
    throw error
  })
  grammarRegistrations.set(language, promise)
  return promise
}

export async function tokenizeSolverCode(code: string, language: string) {
  await loadMonacoLanguage(language)
  await loadMonacoGrammar(language)
  let tokens = monaco.editor.tokenize(code, language)
  if (code.trim() && !tokens.some((line) => line.some((token) => token.type))) {
    // Dự phòng ngắn nếu Monaco đang hoàn tất đăng ký tokenizer nền.
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 40))
      tokens = monaco.editor.tokenize(code, language)
      if (tokens.some((line) => line.some((token) => token.type))) break
    }
  }
  return tokens
}
