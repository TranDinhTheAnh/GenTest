export interface SearchField {
  text: string
  weight: number
}

export interface HighlightSegment {
  text: string
  match: boolean
}

export const RECENT_SEARCHES_KEY = 'codebase:recent-searches'
const MAX_RECENT_SEARCHES = 5

const COMBINING_DIACRITICS_RE = /[\u0300-\u036f]/g

export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(COMBINING_DIACRITICS_RE, '')
    .replace(/đ/g, 'd')
    .trim()
}

export function tokenizeSearchQuery(query: string): string[] {
  const normalized = normalizeSearchText(query)
  if (!normalized) return []
  return normalized.split(/\s+/).filter(Boolean)
}

export function scoreSearchMatch(query: string, fields: SearchField[]): number {
  const tokens = tokenizeSearchQuery(query)
  if (tokens.length === 0) return 1

  const normQuery = normalizeSearchText(query)
  const uniqueTokens = Array.from(new Set(tokens))
  const matchedTokens = new Set<string>()
  let totalScore = 0

  for (const field of fields) {
    if (!field.text || field.weight <= 0) continue
    const normField = normalizeSearchText(field.text)
    if (!normField) continue

    const w = field.weight
    if (normField === normQuery) {
      totalScore += 100 * w
    } else if (normField.startsWith(normQuery)) {
      totalScore += 40 * w
    } else if (normField.includes(normQuery)) {
      totalScore += 20 * w
    }

    for (const token of uniqueTokens) {
      if (normField === token) {
        totalScore += 30 * w
        matchedTokens.add(token)
      } else if (normField.startsWith(token)) {
        totalScore += 15 * w
        matchedTokens.add(token)
      } else if (normField.includes(token)) {
        totalScore += 8 * w
        matchedTokens.add(token)
      }
    }
  }

  if (matchedTokens.size < uniqueTokens.length) return 0
  return totalScore
}

function buildNormalizedIndexMap(text: string): {
  normalized: string
  origStarts: number[]
  origEnds: number[]
} {
  let normalized = ''
  const origStarts: number[] = []
  const origEnds: number[] = []

  for (let i = 0; i < text.length; ) {
    const codePoint = text.codePointAt(i)
    const charLen = codePoint !== undefined && codePoint > 0xffff ? 2 : 1
    const raw = text.slice(i, i + charLen)
    const normChunk = raw
      .toLowerCase()
      .normalize('NFD')
      .replace(COMBINING_DIACRITICS_RE, '')
      .replace(/đ/g, 'd')

    if (normChunk.length === 0) {
      if (origEnds.length > 0) {
        origEnds[origEnds.length - 1] = i + charLen
      }
    } else {
      for (const ch of normChunk) {
        normalized += ch
        origStarts.push(i)
        origEnds.push(i + charLen)
      }
    }

    i += charLen
  }

  return { normalized, origStarts, origEnds }
}

export function splitHighlightSegments(text: string, query: string): HighlightSegment[] {
  if (!text) return [{ text, match: false }]

  const tokens = Array.from(new Set(tokenizeSearchQuery(query))).sort((a, b) => b.length - a.length)
  if (tokens.length === 0) return [{ text, match: false }]

  const { normalized, origStarts, origEnds } = buildNormalizedIndexMap(text)
  if (!normalized) return [{ text, match: false }]

  const ranges: Array<[number, number]> = []
  for (const token of tokens) {
    let fromIndex = 0
    while (fromIndex <= normalized.length - token.length) {
      const idx = normalized.indexOf(token, fromIndex)
      if (idx === -1) break
      const start = origStarts[idx]
      const end = origEnds[idx + token.length - 1]
      if (start !== undefined && end !== undefined && end > start) {
        ranges.push([start, end])
      }
      fromIndex = idx + 1
    }
  }

  if (ranges.length === 0) return [{ text, match: false }]

  ranges.sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : b[1] - a[1]))

  const merged: Array<[number, number]> = []
  for (const [start, end] of ranges) {
    const last = merged[merged.length - 1]
    if (last && start <= last[1]) {
      if (end > last[1]) last[1] = end
    } else {
      merged.push([start, end])
    }
  }

  const segments: HighlightSegment[] = []
  let cursor = 0
  for (const [start, end] of merged) {
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start), match: false })
    }
    segments.push({ text: text.slice(start, end), match: true })
    cursor = end
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), match: false })
  }

  return segments
}

function saveRecentSearches(items: string[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items))
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function getRecentSearches(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, MAX_RECENT_SEARCHES)
  } catch {
    return []
  }
}

export function addRecentSearch(query: string): string[] {
  const trimmed = query.trim()
  const current = getRecentSearches()
  if (!trimmed) return current

  const lower = trimmed.toLowerCase()
  const next = [trimmed, ...current.filter((item) => item.toLowerCase() !== lower)].slice(
    0,
    MAX_RECENT_SEARCHES,
  )
  saveRecentSearches(next)
  return next
}

export function removeRecentSearch(query: string): string[] {
  const lower = query.trim().toLowerCase()
  const next = getRecentSearches().filter((item) => item.toLowerCase() !== lower)
  saveRecentSearches(next)
  return next
}

export function clearRecentSearches(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(RECENT_SEARCHES_KEY)
  } catch {
    // Ignore storage errors
  }
}
