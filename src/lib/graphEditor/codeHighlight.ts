import type { CodeLang } from './types'

export type CodeTokenRole =
  | 'keyword'
  | 'type'
  | 'number'
  | 'string'
  | 'comment'
  | 'plain'

export interface CodeToken {
  text: string
  role: CodeTokenRole
}

const CPP_KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue',
  'return', 'const', 'auto', 'using', 'namespace', 'include', 'struct', 'class',
  'public', 'private', 'true', 'false', 'nullptr', 'sizeof', 'template', 'typename',
  'new', 'delete', 'try', 'catch', 'throw', 'static', 'inline', 'constexpr',
])

const CPP_TYPES = new Set([
  'int', 'long', 'double', 'float', 'bool', 'char', 'void', 'string', 'size_t',
  'vector', 'pair', 'map', 'set', 'unordered_map', 'unordered_set', 'queue',
  'stack', 'priority_queue', 'deque', 'array', 'll', 'vi', 'pii',
])

const PY_KEYWORDS = new Set([
  'def', 'class', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and', 'or',
  'return', 'break', 'continue', 'pass', 'import', 'from', 'as', 'with', 'try',
  'except', 'finally', 'raise', 'lambda', 'yield', 'True', 'False', 'None', 'is',
  'global', 'nonlocal', 'assert', 'del',
])

const PY_TYPES = new Set([
  'int', 'float', 'str', 'bool', 'list', 'dict', 'set', 'tuple', 'range', 'len',
  'print', 'input', 'map', 'sum', 'min', 'max', 'sorted', 'enumerate', 'zip',
  'deque', 'heapq', 'bisect',
])

const JS_KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do',
  'switch', 'case', 'break', 'continue', 'new', 'class', 'extends', 'import',
  'export', 'default', 'from', 'async', 'await', 'try', 'catch', 'finally',
  'throw', 'true', 'false', 'null', 'undefined', 'of', 'in', 'typeof', 'instanceof',
])

const JS_TYPES = new Set([
  'Array', 'Object', 'Map', 'Set', 'String', 'Number', 'Boolean', 'Promise',
  'Math', 'console', 'JSON', 'Infinity', 'NaN',
])

export function getCodeTokenColors(theme: 'dark' | 'light'): Record<CodeTokenRole, string> {
  return theme === 'dark'
    ? {
        keyword: '#93c5fd',
        type: '#67e8f9',
        number: '#fbbf24',
        string: '#86efac',
        comment: '#94a3b8',
        plain: '#e2e8f0',
      }
    : {
        keyword: '#1d4ed8',
        type: '#0e7490',
        number: '#b45309',
        string: '#15803d',
        comment: '#64748b',
        plain: '#0f172a',
      }
}

export function getCodeLangBadge(lang: CodeLang): string {
  if (lang === 'cpp') return 'C++'
  if (lang === 'python') return 'PY'
  return 'JS'
}

export function tokenizeCodeLine(line: string, lang: CodeLang): CodeToken[] {
  const keywords = lang === 'cpp' ? CPP_KEYWORDS : lang === 'python' ? PY_KEYWORDS : JS_KEYWORDS
  const types = lang === 'cpp' ? CPP_TYPES : lang === 'python' ? PY_TYPES : JS_TYPES
  const commentRe = lang === 'python' ? /^#.*/ : /^\/\/.*/
  const tokenRe = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|[A-Za-z_]\w*)/g

  const tokens: CodeToken[] = []
  let i = 0
  let inCommentStart = -1

  // Detect line comment outside quotes
  let quote: string | null = null
  for (let p = 0; p < line.length; p++) {
    const ch = line[p]
    if (quote) {
      if (ch === '\\') {
        p++
      } else if (ch === quote) {
        quote = null
      }
      continue
    }
    if (ch === '"' || ch === "'" || (lang === 'js' && ch === '`')) {
      quote = ch
      continue
    }
    if (commentRe.test(line.slice(p))) {
      inCommentStart = p
      break
    }
  }

  const codePart = inCommentStart >= 0 ? line.slice(0, inCommentStart) : line
  const commentPart = inCommentStart >= 0 ? line.slice(inCommentStart) : ''

  tokenRe.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = tokenRe.exec(codePart)) !== null) {
    if (match.index > i) {
      tokens.push({ text: codePart.slice(i, match.index), role: 'plain' })
    }
    const word = match[0]
    if (word.startsWith('"') || word.startsWith("'") || word.startsWith('`')) {
      tokens.push({ text: word, role: 'string' })
    } else if (/^\d/.test(word)) {
      tokens.push({ text: word, role: 'number' })
    } else if (keywords.has(word)) {
      tokens.push({ text: word, role: 'keyword' })
    } else if (types.has(word)) {
      tokens.push({ text: word, role: 'type' })
    } else {
      tokens.push({ text: word, role: 'plain' })
    }
    i = match.index + word.length
  }

  if (i < codePart.length) {
    tokens.push({ text: codePart.slice(i), role: 'plain' })
  }
  if (commentPart) {
    tokens.push({ text: commentPart, role: 'comment' })
  }
  if (tokens.length === 0) {
    tokens.push({ text: ' ', role: 'plain' })
  }
  return tokens
}
