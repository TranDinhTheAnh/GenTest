import type {
  ExerciseDifficulty,
  ExerciseRecord,
} from '../models/exercise-repository.js'

export const DEFAULT_EXERCISES_SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1a7ZoEXuTbMXkhPix5Rj_LluFYOdEpsrtkqQdcXZR9e8/export?format=csv&gid=0'

export const DEFAULT_SHEET_CACHE_TTL_MS = 3 * 60 * 1000 // 3 minutes
export const DEFAULT_SHEET_FETCH_TIMEOUT_MS = 12_000 // 12 seconds
export const MAX_SHEET_CSV_BYTES = 5 * 1024 * 1024 // 5 MB

export interface ExerciseSheetData {
  rows: ExerciseRecord[]
  syncedAt: string
}

export interface ExerciseSheetLoader {
  load(options?: { forceRefresh?: boolean }): Promise<ExerciseSheetData>
  clearCache(): void
}

export interface CreateExerciseSheetLoaderOptions {
  url?: string
  ttlMs?: number
  timeoutMs?: number
  maxBytes?: number
  fetchImpl?: typeof fetch
  now?: () => number
}

export class ExerciseSheetFetchError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ExerciseSheetFetchError'
  }
}

/**
 * Clean RFC-4180 CSV parser supporting:
 * - UTF-8 BOM stripping
 * - Quoted fields containing commas, CR/LF newlines, and escaped double quotes ("")
 * - CRLF, LF, and CR line endings
 */
export function parseCsv(input: string): string[][] {
  const text = input.startsWith('\uFEFF') ? input.slice(1) : input
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let i = 0

  while (i < text.length) {
    const ch = text[i]

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        inQuotes = false
        i += 1
        continue
      }
      field += ch
      i += 1
      continue
    }

    if (ch === '"') {
      inQuotes = true
      i += 1
      continue
    }

    if (ch === ',') {
      row.push(field)
      field = ''
      i += 1
      continue
    }

    if (ch === '\r') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      i += text[i + 1] === '\n' ? 2 : 1
      continue
    }

    if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      i += 1
      continue
    }

    field += ch
    i += 1
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0))
}

function normalizeHeader(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizeDifficulty(raw: string): ExerciseDifficulty {
  const normalized = normalizeHeader(raw)
  if (normalized === 'de' || normalized.includes('easy') || normalized.startsWith('de ')) {
    return 'Dễ'
  }
  if (normalized === 'kho' || normalized.includes('hard') || normalized.startsWith('kho ')) {
    return 'Khó'
  }
  return 'Trung bình'
}

interface ColumnMap {
  order: number
  code: number
  topic: number
  title: number
  source: number
  difficulty: number
  problemUrl: number
  pdfSolutionUrl: number
  pdfFileName: number
  mainIdea: number
}

const DEFAULT_COLUMN_MAP: ColumnMap = {
  order: 0,
  code: 1,
  topic: 2,
  title: 3,
  source: 4,
  difficulty: 5,
  // index 6 is PDF_ID
  problemUrl: 7,
  pdfSolutionUrl: 8,
  pdfFileName: 9,
  mainIdea: 10,
}

function resolveColumnMap(headerRow: string[]): ColumnMap {
  const normalized = headerRow.map(normalizeHeader)
  const findCol = (predicate: (h: string) => boolean, fallback: number): number => {
    const idx = normalized.findIndex(predicate)
    return idx >= 0 ? idx : fallback
  }

  return {
    order: findCol((h) => h === 'stt' || h.includes('stt'), DEFAULT_COLUMN_MAP.order),
    code: findCol((h) => h.includes('ma bai') || h === 'code', DEFAULT_COLUMN_MAP.code),
    topic: findCol((h) => h.includes('chu de') || h === 'topic', DEFAULT_COLUMN_MAP.topic),
    title: findCol((h) => h.includes('ten bai') || h === 'title', DEFAULT_COLUMN_MAP.title),
    source: findCol((h) => h.includes('nguon') || h === 'source', DEFAULT_COLUMN_MAP.source),
    difficulty: findCol(
      (h) => h.includes('do kho') || h === 'difficulty',
      DEFAULT_COLUMN_MAP.difficulty,
    ),
    problemUrl: findCol(
      (h) => h.includes('link de') || h.includes('problem'),
      DEFAULT_COLUMN_MAP.problemUrl,
    ),
    pdfSolutionUrl: findCol(
      (h) => h.includes('link pdf') || h.includes('loi giai') || h.includes('solution'),
      DEFAULT_COLUMN_MAP.pdfSolutionUrl,
    ),
    pdfFileName: findCol(
      (h) => h.includes('ten file') || h.includes('file pdf'),
      DEFAULT_COLUMN_MAP.pdfFileName,
    ),
    mainIdea: findCol(
      (h) => h.includes('y tuong') || h.includes('idea'),
      DEFAULT_COLUMN_MAP.mainIdea,
    ),
  }
}

function getCell(row: string[], index: number): string {
  if (index < 0 || index >= row.length) return ''
  return row[index]?.trim() ?? ''
}

function isHeaderRow(row: string[]): boolean {
  const normalized = row.map(normalizeHeader)
  let hits = 0
  for (const h of normalized) {
    if (
      h === 'stt' ||
      h === 'ma bai' ||
      h === 'code' ||
      h === 'chu de' ||
      h === 'topic' ||
      h === 'ten bai' ||
      h === 'title' ||
      h === 'nguon' ||
      h === 'source' ||
      h === 'do kho' ||
      h === 'difficulty' ||
      h === 'pdf_id' ||
      h === 'pdf id' ||
      h.includes('link de') ||
      h.includes('link pdf') ||
      h.includes('y tuong')
    ) {
      hits += 1
      if (hits >= 2) return true
    }
  }
  return false
}

function sanitizeHttpUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? trimmed
      : ''
  } catch {
    return ''
  }
}

async function readResponseTextWithLimit(
  response: Response,
  maxBytes: number,
): Promise<string> {
  const contentLengthHeader = response.headers.get('content-length')
  if (contentLengthHeader) {
    const parsedLength = Number.parseInt(contentLengthHeader, 10)
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      throw new ExerciseSheetFetchError(
        'Dữ liệu Google Sheet vượt quá dung lượng tối đa cho phép (5 MB).',
      )
    }
  }

  if (!response.body) {
    const text = await response.text()
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new ExerciseSheetFetchError(
        'Dữ liệu Google Sheet vượt quá dung lượng tối đa cho phép (5 MB).',
      )
    }
    return text
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let totalBytes = 0
  let text = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        totalBytes += value.byteLength
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {})
          throw new ExerciseSheetFetchError(
            'Dữ liệu Google Sheet vượt quá dung lượng tối đa cho phép (5 MB).',
          )
        }
        text += decoder.decode(value, { stream: true })
      }
    }
    text += decoder.decode()
    return text
  } finally {
    reader.releaseLock()
  }
}

export function parseExerciseSheetCsv(csvText: string): ExerciseRecord[] {
  const rows = parseCsv(csvText)
  if (rows.length === 0) return []

  const hasHeader = isHeaderRow(rows[0])
  const columns = hasHeader ? resolveColumnMap(rows[0]) : DEFAULT_COLUMN_MAP
  const dataRows = hasHeader ? rows.slice(1) : rows

  const exercises: ExerciseRecord[] = []
  const seenCodes = new Set<string>()

  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i]
    const code = getCell(row, columns.code)
    if (!code) continue

    const normalizedCodeKey = code.toLowerCase()
    if (seenCodes.has(normalizedCodeKey)) continue
    seenCodes.add(normalizedCodeKey)

    const orderRaw = getCell(row, columns.order)
    const parsedOrder = Number.parseInt(orderRaw, 10)
    const order = Number.isFinite(parsedOrder) && parsedOrder > 0 ? parsedOrder : i + 1

    const topic = getCell(row, columns.topic) || 'Chưa phân loại'
    const title = getCell(row, columns.title) || code
    const source = getCell(row, columns.source) || ''
    const difficulty = normalizeDifficulty(getCell(row, columns.difficulty))
    const problemUrl = sanitizeHttpUrl(getCell(row, columns.problemUrl))
    const pdfSolutionUrl = sanitizeHttpUrl(getCell(row, columns.pdfSolutionUrl))
    const pdfFileName = getCell(row, columns.pdfFileName)
    const mainIdea = getCell(row, columns.mainIdea)

    exercises.push({
      code,
      order,
      topic,
      title,
      source,
      difficulty,
      problemUrl,
      pdfSolutionUrl,
      pdfFileName,
      mainIdea,
      origin: 'sheet',
    })
  }

  return exercises
}

export function createExerciseSheetLoader(
  options: CreateExerciseSheetLoaderOptions = {},
): ExerciseSheetLoader {
  const url =
    options.url?.trim() ||
    process.env.EXERCISES_SHEET_CSV_URL?.trim() ||
    DEFAULT_EXERCISES_SHEET_CSV_URL
  const ttlMs = options.ttlMs ?? DEFAULT_SHEET_CACHE_TTL_MS
  const timeoutMs = options.timeoutMs ?? DEFAULT_SHEET_FETCH_TIMEOUT_MS
  const maxBytes = options.maxBytes ?? MAX_SHEET_CSV_BYTES
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const now = options.now ?? (() => Date.now())

  let cache: { data: ExerciseSheetData; expiresAt: number } | null = null
  let inFlight: Promise<ExerciseSheetData> | null = null

  async function fetchFresh(): Promise<ExerciseSheetData> {
    let response: Response
    try {
      response = await fetchImpl(url, {
        headers: {
          Accept: 'text/csv,text/plain;q=0.9,*/*;q=0.8',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      const isTimeout =
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      throw new ExerciseSheetFetchError(
        isTimeout
          ? 'Kết nối tới Google Sheet bị quá thời gian chờ. Vui lòng thử lại sau.'
          : 'Không thể tải danh sách bài tập từ Google Sheet. Vui lòng thử lại sau.',
      )
    }

    if (!response.ok) {
      throw new ExerciseSheetFetchError(
        `Google Sheet trả về mã lỗi HTTP ${response.status}.`,
      )
    }

    const csvText = await readResponseTextWithLimit(response, maxBytes)
    const rows = parseExerciseSheetCsv(csvText)
    const data: ExerciseSheetData = {
      rows,
      syncedAt: new Date(now()).toISOString(),
    }
    cache = {
      data,
      expiresAt: now() + ttlMs,
    }
    return data
  }

  return {
    async load({ forceRefresh = false } = {}) {
      if (!forceRefresh && cache && now() < cache.expiresAt) {
        return cache.data
      }
      if (inFlight && !forceRefresh) {
        return inFlight
      }

      const promise = fetchFresh().finally(() => {
        if (inFlight === promise) {
          inFlight = null
        }
      })
      if (!forceRefresh) {
        inFlight = promise
      }
      return promise
    },

    clearCache() {
      cache = null
      inFlight = null
    },
  }
}
