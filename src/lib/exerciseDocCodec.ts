export type DocSectionKey = 'idea' | 'timeComplexity' | 'code'

export interface StructuredExerciseDoc {
  idea: string
  timeComplexity: string
  code: string
}

export interface DocInlineComment {
  id: string
  section: DocSectionKey
  quote: string
  start: number
  end: number
  comment: string
  createdAt?: string
  resolved?: boolean
}

export interface ParsedTeacherFeedback {
  general: string
  comments: DocInlineComment[]
}

export const DEFAULT_CPP_TEMPLATE = `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    return 0;
}`

export const TIME_COMPLEXITY_PRESETS = [
  'O(1)',
  'O(log n)',
  'O(n)',
  'O(n log n)',
  'O(n√n)',
  'O(n²)',
  'O(n³)',
  'O(2^n)',
]

export const SECTION_LABELS: Record<DocSectionKey, string> = {
  idea: 'Ý tưởng',
  timeComplexity: 'Độ phức tạp thời gian',
  code: 'Code C++',
}

const FEEDBACK_MARKER = '<!--EXDOC_FEEDBACK_V1-->'
const DOC_ENVELOPE_MARKER = '<!--EXDOC_DOC_V2-->'

function normalizeTextForCheck(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim()
}

function cleanTimeComplexity(value: string): string {
  const cleaned = value.replace(/^\$(.*)\$$/, '$1').trim()
  if (!cleaned || cleaned === 'O(?)' || normalizeTextForCheck(cleaned) === 'chua ghi') {
    return ''
  }
  return cleaned
}

export function emptyStructuredDoc(): StructuredExerciseDoc {
  return {
    idea: '',
    timeComplexity: '',
    code: DEFAULT_CPP_TEMPLATE,
  }
}

export function createCommentId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `cmt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

/**
 * Parse stored `content` (either new structured format or legacy Markdown)
 * into the 3 plain sections: idea, timeComplexity, code.
 */
export function parseExerciseDocContent(raw: string | null | undefined): StructuredExerciseDoc {
  const text = (raw ?? '').replace(/\r\n/g, '\n')
  if (!text.trim()) return emptyStructuredDoc()

  if (text.trimStart().startsWith(DOC_ENVELOPE_MARKER)) {
    const trimmedStart = text.trimStart()
    const jsonPart = trimmedStart.slice(DOC_ENVELOPE_MARKER.length).trim()
    try {
      const parsed = JSON.parse(jsonPart) as {
        idea?: unknown
        timeComplexity?: unknown
        code?: unknown
      }
      if (parsed && typeof parsed === 'object') {
        const idea = typeof parsed.idea === 'string' ? parsed.idea.replace(/\r\n/g, '\n').trim() : ''
        const timeComplexity =
          typeof parsed.timeComplexity === 'string'
            ? cleanTimeComplexity(parsed.timeComplexity)
            : ''
        const code =
          typeof parsed.code === 'string'
            ? parsed.code.replace(/\r\n/g, '\n').replace(/\s+$/, '')
            : ''
        return {
          idea,
          timeComplexity,
          code: code || DEFAULT_CPP_TEMPLATE,
        }
      }
    } catch {
      // Fall through to legacy Markdown parser
    }
  }

  const lines = text.split('\n')
  const sections: Array<{ heading: string; body: string[] }> = []
  let current: { heading: string; body: string[] } | null = null
  let activeFenceLength = 0

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,})/)
    if (fenceMatch) {
      const len = fenceMatch[1].length
      if (activeFenceLength === 0) {
        activeFenceLength = len
      } else if (len >= activeFenceLength && /^\s*`{3,}\s*$/.test(line)) {
        activeFenceLength = 0
      }
    }
    if (activeFenceLength === 0) {
      const headingMatch = line.match(/^#{1,3}\s+(.+?)\s*$/)
      if (headingMatch) {
        if (current) sections.push(current)
        current = { heading: headingMatch[1].trim(), body: [] }
        continue
      }
    }
    if (!current) {
      current = { heading: '', body: [] }
    }
    current.body.push(line)
  }
  if (current) sections.push(current)

  let idea = ''
  let timeComplexity = ''
  let code = ''
  const extraIdea: string[] = []

  const normalizeHeading = normalizeTextForCheck

  for (const section of sections) {
    const key = normalizeHeading(section.heading)
    const bodyText = section.body.join('\n').trim()
    if (!bodyText) continue

    if (!key) {
      extraIdea.push(bodyText)
      continue
    }

    if (key.includes('y tuong') || key.includes('idea') || key.includes('phan tich')) {
      idea = idea ? `${idea}\n\n${bodyText}` : bodyText
      continue
    }

    if (key.includes('do phuc tap') || key.includes('thoi gian') || key.includes('complexity')) {
      const timeLine = bodyText
        .split('\n')
        .map((l) => l.trim())
        .find((l) => {
          const n = normalizeHeading(l)
          return n.includes('thoi gian') || n.includes('time')
        })
      if (timeLine) {
        const cleaned = timeLine
          .replace(/^[-*•]\s*/, '')
          .replace(/^thời gian\s*:\s*/i, '')
          .replace(/^time\s*:\s*/i, '')
        timeComplexity = cleanTimeComplexity(cleaned)
      } else {
        const firstLine = bodyText
          .split('\n')
          .map((l) => l.replace(/^[-*•]\s*/, '').trim())
          .find(Boolean)
        if (firstLine) {
          timeComplexity = cleanTimeComplexity(firstLine)
        }
      }
      continue
    }

    if (key.includes('code') || key.includes('ma nguon') || key.includes('cai dat')) {
      const fenceStart = bodyText.match(/^(`{3,})[^\n]*\n/)
      if (fenceStart) {
        const fence = fenceStart[1]
        const rest = bodyText.slice(fenceStart[0].length)
        const closeRe = new RegExp(`\\n${fence}\\s*$`)
        const closeIdx = rest.search(closeRe)
        code = closeIdx !== -1 ? rest.slice(0, closeIdx) : rest.replace(new RegExp(`${fence}\\s*$`), '')
      } else {
        const fenceMatch = bodyText.match(/```[^\n]*\n([\s\S]*?)```/)
        code = fenceMatch ? fenceMatch[1].replace(/\n$/, '') : bodyText
      }
      continue
    }

    extraIdea.push(`## ${section.heading}\n${bodyText}`)
  }

  if (extraIdea.length > 0) {
    idea = idea ? `${extraIdea.join('\n\n')}\n\n${idea}` : extraIdea.join('\n\n')
  }

  return {
    idea: idea.trim(),
    timeComplexity: timeComplexity.trim(),
    code: code || DEFAULT_CPP_TEMPLATE,
  }
}

/**
 * Serialize structured doc into a lossless versioned envelope so headings
 * in user ideas or backtick runs in code can never corrupt round-trips.
 * Legacy Markdown docs remain supported on read in `parseExerciseDocContent`.
 */
export function serializeExerciseDocContent(doc: StructuredExerciseDoc): string {
  const idea = doc.idea.replace(/\r\n/g, '\n').trim()
  const timeComplexity = doc.timeComplexity.trim()
  const code = doc.code.replace(/\r\n/g, '\n').replace(/\s+$/, '')

  return `${DOC_ENVELOPE_MARKER}\n${JSON.stringify({ idea, timeComplexity, code })}`
}

export function parseTeacherFeedback(raw: string | null | undefined): ParsedTeacherFeedback {
  const text = (raw ?? '').trim()
  if (!text) return { general: '', comments: [] }

  const parseJsonPayload = (jsonStr: string): ParsedTeacherFeedback | null => {
    try {
      const parsed = JSON.parse(jsonStr) as {
        general?: unknown
        comments?: unknown
      }
      if (!parsed || typeof parsed !== 'object') return null
      const general = typeof parsed.general === 'string' ? parsed.general : ''
      const rawComments = Array.isArray(parsed.comments) ? parsed.comments : []
      const comments: DocInlineComment[] = rawComments
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => {
          const section: DocSectionKey =
            item.section === 'timeComplexity' || item.section === 'code' ? item.section : 'idea'
          const quote = typeof item.quote === 'string' ? item.quote : ''
          const start = typeof item.start === 'number' && Number.isFinite(item.start) ? item.start : 0
          const end = typeof item.end === 'number' && Number.isFinite(item.end) ? item.end : start + quote.length
          const comment = typeof item.comment === 'string' ? item.comment : ''
          return {
            id: typeof item.id === 'string' && item.id ? item.id : createCommentId(),
            section,
            quote,
            start: Math.max(0, start),
            end: Math.max(0, end),
            comment,
            createdAt: typeof item.createdAt === 'string' ? item.createdAt : undefined,
            resolved: Boolean(item.resolved),
          }
        })
        .filter((item) => item.comment.trim().length > 0 && item.quote.length > 0)

      return { general, comments }
    } catch {
      return null
    }
  }

  if (text.startsWith(FEEDBACK_MARKER)) {
    const jsonPart = text.slice(FEEDBACK_MARKER.length).trim()
    const parsed = parseJsonPayload(jsonPart)
    if (parsed) return parsed
  }

  return { general: text, comments: [] }
}

export function serializeTeacherFeedback(feedback: ParsedTeacherFeedback): string {
  const general = feedback.general.trim()
  const comments = feedback.comments.filter((c) => c.comment.trim().length > 0 && c.quote.length > 0)
  if (comments.length === 0) {
    return general
  }
  return `${FEEDBACK_MARKER}\n${JSON.stringify({ general, comments })}`
}

export function resolveCommentRange(
  text: string,
  comment: Pick<DocInlineComment, 'start' | 'end' | 'quote'>,
): { start: number; end: number } | null {
  if (!text || !comment.quote) return null
  if (
    comment.start >= 0 &&
    comment.end <= text.length &&
    comment.end > comment.start &&
    text.slice(comment.start, comment.end) === comment.quote
  ) {
    return { start: comment.start, end: comment.end }
  }
  const exactIndex = text.indexOf(comment.quote)
  if (exactIndex !== -1) {
    return { start: exactIndex, end: exactIndex + comment.quote.length }
  }
  const trimmed = comment.quote.trim()
  if (trimmed) {
    const trimmedIndex = text.indexOf(trimmed)
    if (trimmedIndex !== -1) {
      return { start: trimmedIndex, end: trimmedIndex + trimmed.length }
    }
  }
  return null
}

export interface TextSegment {
  text: string
  commentIds: string[]
}

/**
 * Split plain text into segments tagged with overlapping inline comment IDs.
 */
export function splitTextWithComments(
  text: string,
  comments: DocInlineComment[],
): TextSegment[] {
  if (!text) return []
  const ranges = comments
    .filter((c) => !c.resolved)
    .map((c) => {
      const range = resolveCommentRange(text, c)
      return range ? { ...range, id: c.id } : null
    })
    .filter((item): item is { start: number; end: number; id: string } => item !== null)

  if (ranges.length === 0) {
    return [{ text, commentIds: [] }]
  }

  const points = new Set<number>([0, text.length])
  for (const r of ranges) {
    points.add(r.start)
    points.add(r.end)
  }
  const sorted = Array.from(points).sort((a, b) => a - b)
  const segments: TextSegment[] = []

  for (let i = 0; i < sorted.length - 1; i++) {
    const from = sorted[i]
    const to = sorted[i + 1]
    if (to <= from) continue
    const commentIds = ranges
      .filter((r) => r.start <= from && r.end >= to)
      .map((r) => r.id)
    segments.push({ text: text.slice(from, to), commentIds })
  }

  return segments
}

export function offsetToMonacoRange(
  text: string,
  start: number,
  end: number,
): { startLineNumber: number; startColumn: number; endLineNumber: number; endColumn: number } {
  const safeStart = Math.max(0, Math.min(start, text.length))
  const safeEnd = Math.max(safeStart, Math.min(end, text.length))

  const toPos = (offset: number) => {
    let line = 1
    let lastNewline = -1
    for (let i = 0; i < offset; i++) {
      if (text.charCodeAt(i) === 10) {
        line += 1
        lastNewline = i
      }
    }
    return { lineNumber: line, column: offset - lastNewline }
  }

  const s = toPos(safeStart)
  const e = toPos(safeEnd)
  return {
    startLineNumber: s.lineNumber,
    startColumn: s.column,
    endLineNumber: e.lineNumber,
    endColumn: e.column,
  }
}

export function monacoRangeToOffset(
  text: string,
  range: { startLineNumber: number; startColumn: number; endLineNumber: number; endColumn: number },
): { start: number; end: number } {
  const lines = text.split('\n')
  const toOffset = (lineNumber: number, column: number) => {
    let offset = 0
    for (let i = 0; i < Math.min(lineNumber - 1, lines.length); i++) {
      offset += lines[i].length + 1
    }
    return Math.min(text.length, offset + Math.max(0, column - 1))
  }
  const start = toOffset(range.startLineNumber, range.startColumn)
  const end = toOffset(range.endLineNumber, range.endColumn)
  return start <= end ? { start, end } : { start: end, end: start }
}
