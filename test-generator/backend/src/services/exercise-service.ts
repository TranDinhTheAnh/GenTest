import { randomUUID } from 'node:crypto'
import type {
  CreateExerciseRecordInput,
  ExerciseDifficulty,
  ExerciseDocMeta,
  ExerciseDocRecord,
  ExerciseDocStatus,
  ExerciseOrigin,
  ExerciseRecord,
  ExerciseRepository,
  ListExerciseDocsFilter,
  ReviewExerciseDocInput,
  SolutionUnlockLogRecord,
  UpsertExerciseDocInput,
} from '../models/exercise-repository.js'
import type { PublicUser } from '../models/user-repository.js'
import {
  createExerciseSheetLoader,
  ExerciseSheetFetchError,
  type ExerciseSheetLoader,
} from './exercise-sheet.js'

export type ExerciseErrorCode =
  | 'VALIDATION_ERROR'
  | 'EXERCISE_NOT_FOUND'
  | 'EXERCISE_EXISTS'
  | 'DOC_NOT_FOUND'
  | 'SHEET_FETCH_FAILED'

export class ExerciseError extends Error {
  readonly statusCode: number
  readonly code: ExerciseErrorCode

  constructor(code: ExerciseErrorCode, statusCode: number, message: string) {
    super(message)
    this.name = 'ExerciseError'
    this.code = code
    this.statusCode = statusCode
  }
}

export interface ExerciseItem {
  code: string
  order: number
  topicOrder?: number
  topic: string
  title: string
  source: string
  difficulty: ExerciseDifficulty
  problemUrl: string
  pdfSolutionUrl?: string
  pdfFileName?: string
  mainIdea?: string
  origin: ExerciseOrigin
  done: boolean
  solutionUnlocked: boolean
  canViewSolution: boolean
  docStatus?: ExerciseDocStatus
}

export interface ExerciseListResponse {
  exercises: ExerciseItem[]
  total: number
  doneCount: number
  topics: string[]
  sources: string[]
  syncedAt: string
  isTeacher: boolean
}

export interface UnlockSolutionResponse {
  code: string
  pdfSolutionUrl?: string
  pdfFileName?: string
  mainIdea?: string
  unlockedAt: string
}

export interface CreateExerciseInput {
  code?: unknown
  topic?: unknown
  title?: unknown
  source?: unknown
  difficulty?: unknown
  problemUrl?: unknown
  pdfSolutionUrl?: unknown
  pdfFileName?: unknown
  mainIdea?: unknown
}

export interface DailyActivityPoint {
  date: string
  label: string
  doneCount: number
  docCount: number
  total: number
}

export interface StreakSummary {
  current: number
  longest: number
  activeToday: boolean
}

export interface RevisionDocAlert {
  id: string
  exerciseCode: string
  exerciseTitle: string
  teacherFeedback: string
  updatedAt: string
}

export interface DocBreakdownSummary {
  draft: number
  submitted: number
  approved: number
  needsRevision: number
  needsRevisionItems: RevisionDocAlert[]
}

export interface LeaderboardEntry {
  rank: number
  name: string
  doneCount: number
  approvedDocs: number
  score: number
  level: string
  isCurrentUser: boolean
}

export interface TeacherStudentProgress {
  userId: string
  name: string
  doneCount: number
  approvedDocs: number
  submittedDocs: number
  needsRevisionDocs: number
  score: number
}

export interface TeacherPendingDocItem {
  id: string
  userName: string
  exerciseCode: string
  exerciseTitle: string
  updatedAt: string
}

export interface TeacherClassOverview {
  totalStudents: number
  avgDoneCount: number
  pendingReviewCount: number
  activeLast7Days: number
  students: TeacherStudentProgress[]
  classDailyActivity: DailyActivityPoint[]
  recentPendingDocs: TeacherPendingDocItem[]
}

export interface ExerciseOverviewStats {
  dailyActivity: DailyActivityPoint[]
  streak: StreakSummary
  docBreakdown: DocBreakdownSummary
  leaderboard: LeaderboardEntry[]
  classOverview?: TeacherClassOverview
}

const VN_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function toVnDateKey(input: string | Date): string | null {
  const date = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(date.getTime())) return null
  return VN_DATE_FORMATTER.format(date)
}

function dateKeyToLabel(dateKey: string): string {
  const [, month, day] = dateKey.split('-')
  return `${day}/${month}`
}

function dateKeyToUtcMs(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

function shiftDateKey(baseDateKey: string, deltaDays: number): string {
  const ms = dateKeyToUtcMs(baseDateKey) + deltaDays * 86_400_000
  const date = new Date(ms)
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function buildDateWindow(days: number, nowDate = new Date()): string[] {
  const todayKey = toVnDateKey(nowDate) ?? '1970-01-01'
  const keys: string[] = []
  for (let i = -(days - 1); i <= 0; i += 1) {
    keys.push(shiftDateKey(todayKey, i))
  }
  return keys
}

function buildDailyActivity(
  dateKeys: string[],
  doneDates: string[],
  docDates: string[],
): DailyActivityPoint[] {
  const doneCounts = new Map<string, number>()
  const docCounts = new Map<string, number>()

  for (const key of doneDates) {
    doneCounts.set(key, (doneCounts.get(key) ?? 0) + 1)
  }
  for (const key of docDates) {
    docCounts.set(key, (docCounts.get(key) ?? 0) + 1)
  }

  return dateKeys.map((date) => {
    const doneCount = doneCounts.get(date) ?? 0
    const docCount = docCounts.get(date) ?? 0
    return {
      date,
      label: dateKeyToLabel(date),
      doneCount,
      docCount,
      total: doneCount + docCount,
    }
  })
}

function computeStreak(activeDateKeys: Set<string>, nowDate = new Date()): StreakSummary {
  const todayKey = toVnDateKey(nowDate) ?? '1970-01-01'
  const activeToday = activeDateKeys.has(todayKey)

  let current = 0
  let cursor = activeToday ? todayKey : shiftDateKey(todayKey, -1)
  if (activeDateKeys.has(cursor)) {
    while (activeDateKeys.has(cursor)) {
      current += 1
      cursor = shiftDateKey(cursor, -1)
    }
  }

  const sorted = [...activeDateKeys].sort()
  let longest = 0
  let run = 0
  let prevMs: number | null = null
  for (const key of sorted) {
    const ms = dateKeyToUtcMs(key)
    if (prevMs !== null && ms - prevMs === 86_400_000) {
      run += 1
    } else {
      run = 1
    }
    if (run > longest) longest = run
    prevMs = ms
  }

  return { current, longest, activeToday }
}

function resolveLevel(doneCount: number): string {
  if (doneCount >= 100) return 'Chinh phục'
  if (doneCount >= 50) return 'Cao thủ'
  if (doneCount >= 20) return 'Bứt tốc'
  if (doneCount >= 5) return 'Luyện công'
  return 'Khởi động'
}

export interface SaveExerciseDocInput {
  content?: unknown
  status?: unknown
}

export interface ReviewDocInput {
  status?: unknown
  teacherFeedback?: unknown
}

const VALID_DIFFICULTIES = new Set<ExerciseDifficulty>([
  'Dễ',
  'Trung bình',
  'Khó',
])

const VALID_DOC_STATUSES = new Set<ExerciseDocStatus>([
  'draft',
  'submitted',
  'approved',
  'needs_revision',
])

const MAX_DOC_CONTENT_LENGTH = 100_000
const MAX_TEACHER_FEEDBACK_LENGTH = 10_000

function isValidOptionalUrl(value: string): boolean {
  if (!value) return true
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function createInMemoryExerciseRepository(options?: {
  seedStudents?: Array<{ id: string; name: string }>
}): ExerciseRepository {
  const additions = new Map<string, ExerciseRecord>()
  const deletedCodes = new Set<string>()
  const progressByUser = new Map<string, Map<string, string>>()
  const unlocksByKey = new Map<string, SolutionUnlockLogRecord>()
  const docsByKey = new Map<string, ExerciseDocRecord>()
  const topicOrders = new Map<string, Map<string, number>>()
  const seedStudents = options?.seedStudents ?? []

  const unlockKey = (userId: string, exerciseCode: string) =>
    `${userId}::${exerciseCode}`
  const docKey = (userId: string, exerciseCode: string) =>
    `${userId}::${exerciseCode}`

  return {
    async ensureSchema() {},

    async listAdditions() {
      return [...additions.values()].map((item) => ({ ...item }))
    },

    async addExercise(input: CreateExerciseRecordInput) {
      const code = input.code.trim()
      const record: ExerciseRecord = {
        code,
        order: 0,
        topic: input.topic.trim(),
        title: input.title.trim(),
        source: input.source.trim(),
        difficulty: input.difficulty,
        problemUrl: input.problemUrl.trim(),
        pdfSolutionUrl: input.pdfSolutionUrl.trim(),
        pdfFileName: input.pdfFileName.trim(),
        mainIdea: input.mainIdea.trim(),
        origin: 'custom',
        createdBy: input.createdBy,
        createdAt: new Date().toISOString(),
      }
      additions.set(code, record)
      return { ...record }
    },

    async removeAddition(code: string) {
      return additions.delete(code.trim())
    },

    async listDeletedCodes() {
      return [...deletedCodes]
    },

    async markDeleted(code: string, _deletedBy: string) {
      deletedCodes.add(code.trim())
    },

    async unmarkDeleted(code: string) {
      deletedCodes.delete(code.trim())
    },

    async listDoneCodes(userId: string) {
      const map = progressByUser.get(userId)
      return map ? [...map.keys()] : []
    },

    async setDone(userId: string, exerciseCode: string, done: boolean) {
      let map = progressByUser.get(userId)
      if (!map) {
        map = new Map<string, string>()
        progressByUser.set(userId, map)
      }
      const code = exerciseCode.trim()
      if (done) {
        map.set(code, new Date().toISOString())
      } else {
        map.delete(code)
      }
    },

    async listUserDoneProgress(userId: string) {
      const map = progressByUser.get(userId)
      if (!map) return []
      return [...map.entries()].map(([exerciseCode, updatedAt]) => ({
        exerciseCode,
        updatedAt,
      }))
    },

    async listUserDocs(userId: string) {
      return [...docsByKey.values()]
        .filter((doc) => doc.userId === userId)
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
        .map((doc) => ({ ...doc }))
    },

    async listAllDoneProgress() {
      const rows: Array<{ userId: string; exerciseCode: string; updatedAt: string }> = []
      for (const [userId, map] of progressByUser.entries()) {
        for (const [exerciseCode, updatedAt] of map.entries()) {
          rows.push({ userId, exerciseCode, updatedAt })
        }
      }
      return rows
    },

    async listStudents() {
      if (seedStudents.length > 0) {
        return seedStudents
          .map((s) => ({ id: s.id, name: s.name }))
          .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
      }
      const inferred = new Map<string, string>()
      for (const doc of docsByKey.values()) {
        if (!inferred.has(doc.userId)) {
          inferred.set(doc.userId, doc.userName)
        }
      }
      return [...inferred.entries()]
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
    },

    async listUnlockedCodes(userId: string) {
      const codes: string[] = []
      for (const entry of unlocksByKey.values()) {
        if (entry.userId === userId) {
          codes.push(entry.exerciseCode)
        }
      }
      return codes
    },

    async recordUnlock(input) {
      const code = input.exerciseCode.trim()
      const key = unlockKey(input.userId, code)
      const existing = unlocksByKey.get(key)
      if (existing) {
        return { ...existing }
      }
      const log: SolutionUnlockLogRecord = {
        id: input.id,
        userId: input.userId,
        userName: input.userName,
        userEmail: input.userEmail,
        exerciseCode: code,
        exerciseTitle: input.exerciseTitle,
        unlockedAt: new Date().toISOString(),
      }
      unlocksByKey.set(key, log)
      return { ...log }
    },

    async listUnlockLogs(limit = 200) {
      return [...unlocksByKey.values()]
        .sort((a, b) => Date.parse(b.unlockedAt) - Date.parse(a.unlockedAt))
        .slice(0, limit)
        .map((entry) => ({ ...entry }))
    },

    async getDoc(userId: string, exerciseCode: string) {
      const existing = docsByKey.get(docKey(userId, exerciseCode.trim()))
      return existing ? { ...existing } : null
    },

    async listUserDocStatuses(userId: string) {
      const statuses: Record<string, ExerciseDocStatus> = {}
      for (const doc of docsByKey.values()) {
        if (doc.userId === userId) {
          statuses[doc.exerciseCode] = doc.status
        }
      }
      return statuses
    },

    async upsertDoc(input: UpsertExerciseDocInput) {
      const code = input.exerciseCode.trim()
      const key = docKey(input.userId, code)
      const now = new Date().toISOString()
      const existing = docsByKey.get(key)
      if (existing) {
        // Clear stale review metadata while preserving teacherFeedback for revision context
        const updated: ExerciseDocRecord = {
          ...existing,
          userName: input.userName,
          userEmail: input.userEmail,
          exerciseTitle: input.exerciseTitle,
          content: input.content,
          status: input.status,
          reviewedBy: null,
          reviewedAt: null,
          updatedAt: now,
        }
        docsByKey.set(key, updated)
        return { ...updated }
      }
      const created: ExerciseDocRecord = {
        id: input.id,
        userId: input.userId,
        userName: input.userName,
        userEmail: input.userEmail,
        exerciseCode: code,
        exerciseTitle: input.exerciseTitle,
        content: input.content,
        status: input.status,
        teacherFeedback: '',
        reviewedBy: null,
        reviewedAt: null,
        createdAt: now,
        updatedAt: now,
      }
      docsByKey.set(key, created)
      return { ...created }
    },

    async listAllDocs(filter?: ListExerciseDocsFilter) {
      let rows = [...docsByKey.values()]
        .filter((doc) => {
          if (filter?.status && doc.status !== filter.status) return false
          if (filter?.userId && doc.userId !== filter.userId) return false
          return true
        })
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      if (typeof filter?.offset === 'number' && Number.isFinite(filter.offset)) {
        rows = rows.slice(Math.max(0, Math.floor(filter.offset)))
      }
      if (typeof filter?.limit === 'number' && Number.isFinite(filter.limit)) {
        rows = rows.slice(0, Math.max(1, Math.min(1000, Math.floor(filter.limit))))
      }
      return rows.map((doc) => ({ ...doc }))
    },

    async listAllDocMetas(filter?: ListExerciseDocsFilter) {
      let rows = [...docsByKey.values()]
        .filter((doc) => {
          if (filter?.status && doc.status !== filter.status) return false
          if (filter?.userId && doc.userId !== filter.userId) return false
          return true
        })
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      if (typeof filter?.offset === 'number' && Number.isFinite(filter.offset)) {
        rows = rows.slice(Math.max(0, Math.floor(filter.offset)))
      }
      if (typeof filter?.limit === 'number' && Number.isFinite(filter.limit)) {
        rows = rows.slice(0, Math.max(1, Math.min(1000, Math.floor(filter.limit))))
      }
      return rows.map(({ content: _content, ...meta }) => ({ ...meta }))
    },

    async countApprovedDocsByUser() {
      const counts = new Map<string, number>()
      for (const doc of docsByKey.values()) {
        if (doc.status === 'approved') {
          counts.set(doc.userId, (counts.get(doc.userId) ?? 0) + 1)
        }
      }
      return [...counts.entries()].map(([userId, count]) => ({ userId, count }))
    },

    async findDocById(id: string) {
      for (const doc of docsByKey.values()) {
        if (doc.id === id) return { ...doc }
      }
      return null
    },

    async reviewDoc(id: string, input: ReviewExerciseDocInput) {
      for (const [key, doc] of docsByKey.entries()) {
        if (doc.id === id) {
          const now = new Date().toISOString()
          const updated: ExerciseDocRecord = {
            ...doc,
            status: input.status,
            teacherFeedback: input.teacherFeedback,
            reviewedBy: input.reviewedBy,
            reviewedAt: now,
            updatedAt: now,
          }
          docsByKey.set(key, updated)
          return { ...updated }
        }
      }
      return null
    },

    async listTopicOrders() {
      const result: Record<string, Record<string, number>> = {}
      for (const [topic, map] of topicOrders.entries()) {
        result[topic] = {}
        for (const [code, position] of map.entries()) {
          result[topic][code] = position
        }
      }
      return result
    },

    async setTopicOrder(topic: string, codes: string[], _updatedBy: string) {
      const map = new Map<string, number>()
      for (let i = 0; i < codes.length; i += 1) {
        map.set(codes[i].trim(), i + 1)
      }
      topicOrders.set(topic.trim(), map)
    },

    async clearTopicOrder(topic: string) {
      topicOrders.delete(topic.trim())
    },
  }
}

export interface TeacherExerciseDoc extends ExerciseDocRecord {
  problemUrl?: string
}

export interface ExerciseService {
  list(options: {
    user: PublicUser | null
    refresh?: boolean
  }): Promise<ExerciseListResponse>
  setDone(
    user: PublicUser,
    code: string,
    done: unknown,
  ): Promise<{ code: string; done: boolean }>
  unlockSolution(
    user: PublicUser,
    code: string,
  ): Promise<UnlockSolutionResponse>
  create(
    user: PublicUser,
    input: CreateExerciseInput,
  ): Promise<ExerciseItem>
  remove(
    user: PublicUser,
    code: string,
  ): Promise<{ code: string; deleted: boolean }>
  listUnlockLogs(limit?: number): Promise<SolutionUnlockLogRecord[]>
  getMyDoc(user: PublicUser, code: string): Promise<ExerciseDocRecord | null>
  saveMyDoc(
    user: PublicUser,
    code: string,
    input: SaveExerciseDocInput,
  ): Promise<ExerciseDocRecord>
  listAllDocs(filter?: {
    status?: unknown
    userId?: unknown
    limit?: unknown
    offset?: unknown
  }): Promise<TeacherExerciseDoc[]>
  reviewDoc(
    teacher: PublicUser,
    docId: string,
    input: ReviewDocInput,
  ): Promise<ExerciseDocRecord>
  getOverviewStats(user: PublicUser | null): Promise<ExerciseOverviewStats>
  setTopicOrder(
    teacher: PublicUser,
    input: { topic?: unknown; codes?: unknown },
  ): Promise<{ topic: string; codes: string[] }>
  clearTopicOrder(
    teacher: PublicUser,
    rawTopic: unknown,
  ): Promise<{ topic: string; reset: boolean }>
}

function mergeExercises(
  sheetRows: ExerciseRecord[],
  additions: ExerciseRecord[],
  deletedCodes: Set<string>,
): ExerciseRecord[] {
  const merged = new Map<string, ExerciseRecord>()
  let maxOrder = 0

  for (const row of sheetRows) {
    if (row.order > maxOrder) maxOrder = row.order
    if (deletedCodes.has(row.code)) continue
    merged.set(row.code, row)
  }

  for (const addition of additions) {
    const order =
      addition.order && addition.order > 0 ? addition.order : ++maxOrder
    merged.set(addition.code, { ...addition, order })
  }

  return [...merged.values()].sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order
    return a.code.localeCompare(b.code, 'vi')
  })
}

function toExerciseItem(
  record: ExerciseRecord,
  context: {
    isTeacher: boolean
    doneCodes: Set<string>
    unlockedCodes: Set<string>
    docStatuses?: Record<string, ExerciseDocStatus>
    topicOrder?: number
  },
): ExerciseItem {
  const done = context.doneCodes.has(record.code)
  const solutionUnlocked = context.unlockedCodes.has(record.code)
  const canViewSolution = context.isTeacher || solutionUnlocked
  const docStatus = context.docStatuses?.[record.code]

  const item: ExerciseItem = {
    code: record.code,
    order: record.order,
    topic: record.topic,
    title: record.title,
    source: record.source,
    difficulty: record.difficulty,
    problemUrl: record.problemUrl,
    origin: record.origin,
    done,
    solutionUnlocked,
    canViewSolution,
  }

  if (typeof context.topicOrder === 'number') {
    item.topicOrder = context.topicOrder
  }

  if (docStatus) {
    item.docStatus = docStatus
  }

  // CRITICAL: Strip solution fields unless viewer is teacher or has unlocked this exercise
  if (canViewSolution) {
    if (record.pdfSolutionUrl) {
      item.pdfSolutionUrl = record.pdfSolutionUrl
    }
    if (record.pdfFileName) {
      item.pdfFileName = record.pdfFileName
    }
    if (record.mainIdea) {
      item.mainIdea = record.mainIdea
    }
  }

  return item
}

function normalizeCodeParam(code: string): string {
  const trimmed = code.trim()
  if (!trimmed || trimmed.length > 64) {
    throw new ExerciseError(
      'VALIDATION_ERROR',
      400,
      'Mã bài tập không hợp lệ.',
    )
  }
  return trimmed
}

export function createExerciseService(
  repository: ExerciseRepository,
  sheetLoader: ExerciseSheetLoader = createExerciseSheetLoader(),
): ExerciseService {
  let readyPromise: Promise<void> | undefined

  async function ensureReady(): Promise<void> {
    if (!readyPromise) {
      readyPromise = repository.ensureSchema().catch((error) => {
        readyPromise = undefined
        throw error
      })
    }
    await readyPromise
  }

  async function loadSheetSafe(forceRefresh: boolean) {
    try {
      return await sheetLoader.load({ forceRefresh })
    } catch (error) {
      if (error instanceof ExerciseSheetFetchError) {
        throw new ExerciseError('SHEET_FETCH_FAILED', 502, error.message)
      }
      throw new ExerciseError(
        'SHEET_FETCH_FAILED',
        502,
        'Không thể tải danh sách bài tập từ Google Sheet.',
      )
    }
  }

  async function loadMergedRecords(forceRefresh = false) {
    await ensureReady()
    const [sheetData, additions, deletedList] = await Promise.all([
      loadSheetSafe(forceRefresh),
      repository.listAdditions(),
      repository.listDeletedCodes(),
    ])
    const deletedCodes = new Set(deletedList)
    const records = mergeExercises(sheetData.rows, additions, deletedCodes)
    return {
      records,
      sheetRows: sheetData.rows,
      additions,
      deletedCodes,
      syncedAt: sheetData.syncedAt,
    }
  }

  async function loadProblemUrlMap(): Promise<Map<string, string>> {
    const urlByCode = new Map<string, string>()
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('Problem URL sheet lookup timed out'))
        }, 5_000)
      })
      const { records } = await Promise.race([
        loadMergedRecords(false),
        timeoutPromise,
      ])
      for (const record of records) {
        const trimmed = record.problemUrl.trim()
        if (trimmed) {
          urlByCode.set(record.code.trim().toLowerCase(), trimmed)
        }
      }
      return urlByCode
    } catch {
      try {
        const additions = await repository.listAdditions()
        for (const addition of additions) {
          const trimmed = addition.problemUrl.trim()
          if (trimmed) {
            urlByCode.set(addition.code.trim().toLowerCase(), trimmed)
          }
        }
      } catch {
        // Ignore enrichment errors so teacher doc listing never fails
      }
      return urlByCode
    } finally {
      if (timer) clearTimeout(timer)
    }
  }

  return {
    async list({ user, refresh = false }) {
      const isTeacher = user?.role === 'teacher'
      const forceRefresh = Boolean(refresh && isTeacher)
      const [{ records, syncedAt }, doneList, unlockedList, docStatuses, topicOrders] =
        await Promise.all([
          loadMergedRecords(forceRefresh),
          user ? repository.listDoneCodes(user.id) : Promise.resolve([]),
          user ? repository.listUnlockedCodes(user.id) : Promise.resolve([]),
          user
            ? repository.listUserDocStatuses(user.id)
            : Promise.resolve({} as Record<string, ExerciseDocStatus>),
          repository.listTopicOrders(),
        ])

      const doneCodes = new Set(doneList)
      const unlockedCodes = new Set(unlockedList)

      const exercises = records.map((record) =>
        toExerciseItem(record, {
          isTeacher,
          doneCodes,
          unlockedCodes,
          docStatuses,
          topicOrder: topicOrders[record.topic]?.[record.code],
        }),
      )

      const topics = [...new Set(records.map((r) => r.topic).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, 'vi'),
      )
      const sources = [...new Set(records.map((r) => r.source).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, 'vi'),
      )
      const doneCount = exercises.reduce((acc, item) => acc + (item.done ? 1 : 0), 0)

      return {
        exercises,
        total: exercises.length,
        doneCount,
        topics,
        sources,
        syncedAt,
        isTeacher,
      }
    },

    async setDone(user, rawCode, rawDone) {
      const code = normalizeCodeParam(rawCode)
      if (typeof rawDone !== 'boolean') {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Trạng thái hoàn thành phải là giá trị boolean.',
        )
      }

      const { records } = await loadMergedRecords(false)
      const exists = records.some((r) => r.code === code)
      if (!exists) {
        throw new ExerciseError(
          'EXERCISE_NOT_FOUND',
          404,
          'Không tìm thấy bài tập.',
        )
      }

      await repository.setDone(user.id, code, rawDone)
      return { code, done: rawDone }
    },

    async unlockSolution(user, rawCode) {
      const code = normalizeCodeParam(rawCode)
      const { records } = await loadMergedRecords(false)
      const exercise = records.find((r) => r.code === code)
      if (!exercise) {
        throw new ExerciseError(
          'EXERCISE_NOT_FOUND',
          404,
          'Không tìm thấy bài tập.',
        )
      }

      const log = await repository.recordUnlock({
        id: randomUUID(),
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        exerciseCode: exercise.code,
        exerciseTitle: exercise.title,
      })

      return {
        code: exercise.code,
        pdfSolutionUrl: exercise.pdfSolutionUrl || undefined,
        pdfFileName: exercise.pdfFileName || undefined,
        mainIdea: exercise.mainIdea || undefined,
        unlockedAt: log.unlockedAt,
      }
    },

    async create(user, input) {
      const code = typeof input.code === 'string' ? input.code.trim() : ''
      const topic = typeof input.topic === 'string' ? input.topic.trim() : ''
      const title = typeof input.title === 'string' ? input.title.trim() : ''
      const source = typeof input.source === 'string' ? input.source.trim() : ''
      const difficulty =
        typeof input.difficulty === 'string' ? input.difficulty.trim() : ''
      const problemUrl =
        typeof input.problemUrl === 'string' ? input.problemUrl.trim() : ''
      const pdfSolutionUrl =
        typeof input.pdfSolutionUrl === 'string'
          ? input.pdfSolutionUrl.trim()
          : ''
      const pdfFileName =
        typeof input.pdfFileName === 'string' ? input.pdfFileName.trim() : ''
      const mainIdea =
        typeof input.mainIdea === 'string' ? input.mainIdea.trim() : ''

      if (!code || code.length > 64) {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Mã bài tập là bắt buộc và tối đa 64 ký tự.',
        )
      }
      if (!topic || topic.length > 160) {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Chủ đề là bắt buộc và tối đa 160 ký tự.',
        )
      }
      if (!title || title.length > 240) {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Tên bài tập là bắt buộc và tối đa 240 ký tự.',
        )
      }
      if (source.length > 120) {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Nguồn bài tập tối đa 120 ký tự.',
        )
      }
      if (!VALID_DIFFICULTIES.has(difficulty as ExerciseDifficulty)) {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Độ khó chỉ chấp nhận "Dễ", "Trung bình" hoặc "Khó".',
        )
      }
      if (!problemUrl || !isValidOptionalUrl(problemUrl)) {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Link đề bài phải là URL http(s) hợp lệ.',
        )
      }
      if (!isValidOptionalUrl(pdfSolutionUrl)) {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Link PDF lời giải phải là URL http(s) hợp lệ.',
        )
      }

      const { records } = await loadMergedRecords(false)
      if (records.some((r) => r.code.toLowerCase() === code.toLowerCase())) {
        throw new ExerciseError(
          'EXERCISE_EXISTS',
          409,
          `Mã bài tập "${code}" đã tồn tại.`,
        )
      }

      let created: ExerciseRecord
      try {
        created = await repository.addExercise({
          code,
          topic,
          title,
          source,
          difficulty: difficulty as ExerciseDifficulty,
          problemUrl,
          pdfSolutionUrl,
          pdfFileName,
          mainIdea,
          createdBy: user.id,
        })
      } catch (error) {
        const pgCode =
          typeof error === 'object' && error !== null && 'code' in error
            ? String((error as { code: unknown }).code)
            : ''
        const message = error instanceof Error ? error.message : ''
        if (pgCode === '23505' || message.includes('UNIQUE constraint failed')) {
          throw new ExerciseError(
            'EXERCISE_EXISTS',
            409,
            `Mã bài tập "${code}" đã tồn tại.`,
          )
        }
        throw error
      }

      // Only unmark deleted after addExercise succeeds so failures never resurrect a deleted code
      await repository.unmarkDeleted(code)

      return toExerciseItem(created, {
        isTeacher: true,
        doneCodes: new Set(),
        unlockedCodes: new Set(),
      })
    },

    async remove(user, rawCode) {
      const code = normalizeCodeParam(rawCode)
      const { sheetRows, deletedCodes } = await loadMergedRecords(false)

      const removedAddition = await repository.removeAddition(code)
      if (removedAddition) {
        return { code, deleted: true }
      }

      const existsInSheet = sheetRows.some((r) => r.code === code)
      if (existsInSheet && !deletedCodes.has(code)) {
        await repository.markDeleted(code, user.id)
        return { code, deleted: true }
      }

      throw new ExerciseError(
        'EXERCISE_NOT_FOUND',
        404,
        'Không tìm thấy bài tập để xóa.',
      )
    },

    async listUnlockLogs(limit = 200) {
      await ensureReady()
      return repository.listUnlockLogs(limit)
    },

    async getMyDoc(user, rawCode) {
      const code = normalizeCodeParam(rawCode)
      await ensureReady()
      return repository.getDoc(user.id, code)
    },

    async saveMyDoc(user, rawCode, input) {
      const code = normalizeCodeParam(rawCode)
      const content = typeof input.content === 'string' ? input.content : ''
      const status = typeof input.status === 'string' ? input.status.trim() : ''

      if (status !== 'draft' && status !== 'submitted') {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Trạng thái bài làm chỉ chấp nhận "draft" hoặc "submitted".',
        )
      }
      if (content.length > MAX_DOC_CONTENT_LENGTH) {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          `Nội dung lời giải tối đa ${MAX_DOC_CONTENT_LENGTH} ký tự.`,
        )
      }

      const { records } = await loadMergedRecords(false)
      const exercise = records.find((r) => r.code === code)
      if (!exercise) {
        throw new ExerciseError(
          'EXERCISE_NOT_FOUND',
          404,
          'Không tìm thấy bài tập.',
        )
      }

      return repository.upsertDoc({
        id: randomUUID(),
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        exerciseCode: exercise.code,
        exerciseTitle: exercise.title,
        content,
        status,
      })
    },

    async listAllDocs(filter) {
      await ensureReady()
      const parsed: ListExerciseDocsFilter = {}
      if (typeof filter?.status === 'string' && filter.status.trim()) {
        const status = filter.status.trim() as ExerciseDocStatus
        if (!VALID_DOC_STATUSES.has(status)) {
          throw new ExerciseError(
            'VALIDATION_ERROR',
            400,
            'Bộ lọc trạng thái bài làm không hợp lệ.',
          )
        }
        parsed.status = status
      }
      if (typeof filter?.userId === 'string' && filter.userId.trim()) {
        parsed.userId = filter.userId.trim()
      }
      if (filter?.limit !== undefined && filter.limit !== '') {
        const parsedLimit = Number(filter.limit)
        if (Number.isFinite(parsedLimit) && parsedLimit >= 1) {
          parsed.limit = Math.min(1000, Math.floor(parsedLimit))
        }
      }
      if (filter?.offset !== undefined && filter.offset !== '') {
        const parsedOffset = Number(filter.offset)
        if (Number.isFinite(parsedOffset) && parsedOffset >= 0) {
          parsed.offset = Math.floor(parsedOffset)
        }
      }
      const docs = await repository.listAllDocs(parsed)
      if (docs.length === 0) return docs
      const urlByCode = await loadProblemUrlMap()
      return docs.map((doc) => {
        const problemUrl = urlByCode.get(doc.exerciseCode.trim().toLowerCase())
        return problemUrl ? { ...doc, problemUrl } : doc
      })
    },

    async reviewDoc(teacher, rawDocId, input) {
      const docId = rawDocId.trim()
      if (!docId) {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Mã bài làm không hợp lệ.',
        )
      }

      const status = typeof input.status === 'string' ? input.status.trim() : ''
      if (status !== 'approved' && status !== 'needs_revision') {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Trạng thái duyệt chỉ chấp nhận "approved" hoặc "needs_revision".',
        )
      }

      const teacherFeedback =
        typeof input.teacherFeedback === 'string'
          ? input.teacherFeedback.trim()
          : ''
      if (teacherFeedback.length > MAX_TEACHER_FEEDBACK_LENGTH) {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          `Nhận xét tối đa ${MAX_TEACHER_FEEDBACK_LENGTH} ký tự.`,
        )
      }

      await ensureReady()
      const existing = await repository.findDocById(docId)
      if (!existing) {
        throw new ExerciseError(
          'DOC_NOT_FOUND',
          404,
          'Không tìm thấy bài làm của học sinh.',
        )
      }

      const updated = await repository.reviewDoc(docId, {
        status,
        teacherFeedback,
        reviewedBy: teacher.name,
      })
      if (!updated) {
        throw new ExerciseError(
          'DOC_NOT_FOUND',
          404,
          'Không tìm thấy bài làm của học sinh.',
        )
      }

      // CRITICAL: Automatically mark exercise as done when teacher approves
      if (status === 'approved') {
        await repository.setDone(updated.userId, updated.exerciseCode, true)
      }

      return updated
    },

    async getOverviewStats(user) {
      await ensureReady()
      const now = new Date()
      const last28Days = buildDateWindow(28, now)

      if (!user) {
        return {
          dailyActivity: buildDailyActivity(last28Days, [], []),
          streak: { current: 0, longest: 0, activeToday: false },
          docBreakdown: {
            draft: 0,
            submitted: 0,
            approved: 0,
            needsRevision: 0,
            needsRevisionItems: [],
          },
          leaderboard: [],
        }
      }

      const [userProgress, userDocs, students, allDoneProgress, approvedCounts] =
        await Promise.all([
          repository.listUserDoneProgress(user.id),
          repository.listUserDocs(user.id),
          repository.listStudents(),
          repository.listAllDoneProgress(),
          repository.countApprovedDocsByUser
            ? repository.countApprovedDocsByUser()
            : (repository.listAllDocMetas
                ? repository.listAllDocMetas({ status: 'approved' })
                : repository.listAllDocs({ status: 'approved' })
              ).then((docs) => {
                const counts = new Map<string, number>()
                for (const doc of docs) {
                  counts.set(doc.userId, (counts.get(doc.userId) ?? 0) + 1)
                }
                return [...counts.entries()].map(([userId, count]) => ({
                  userId,
                  count,
                }))
              }),
        ])

      const doneDateKeys = userProgress
        .map((row) => toVnDateKey(row.updatedAt))
        .filter((k): k is string => k !== null)
      const docDateKeys = userDocs
        .map((doc) => toVnDateKey(doc.updatedAt))
        .filter((k): k is string => k !== null)

      const dailyActivity = buildDailyActivity(last28Days, doneDateKeys, docDateKeys)
      const activeDates = new Set<string>([...doneDateKeys, ...docDateKeys])
      const streak = computeStreak(activeDates, now)

      let draft = 0
      let submitted = 0
      let approved = 0
      let needsRevision = 0
      const needsRevisionItems: RevisionDocAlert[] = []
      for (const doc of userDocs) {
        if (doc.status === 'draft') draft += 1
        else if (doc.status === 'submitted') submitted += 1
        else if (doc.status === 'approved') approved += 1
        else if (doc.status === 'needs_revision') {
          needsRevision += 1
          needsRevisionItems.push({
            id: doc.id,
            exerciseCode: doc.exerciseCode,
            exerciseTitle: doc.exerciseTitle,
            teacherFeedback: doc.teacherFeedback,
            updatedAt: doc.updatedAt,
          })
        }
      }

      const doneCountByUser = new Map<string, number>()
      for (const row of allDoneProgress) {
        doneCountByUser.set(row.userId, (doneCountByUser.get(row.userId) ?? 0) + 1)
      }
      const approvedCountByUser = new Map<string, number>()
      for (const entry of approvedCounts) {
        approvedCountByUser.set(entry.userId, entry.count)
      }

      const rankedStudents = students
        .map((student) => {
          const doneCount = doneCountByUser.get(student.id) ?? 0
          const approvedDocs = approvedCountByUser.get(student.id) ?? 0
          const score = doneCount * 10 + approvedDocs * 15
          return {
            id: student.id,
            name: student.name,
            doneCount,
            approvedDocs,
            score,
          }
        })
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score
          if (b.doneCount !== a.doneCount) return b.doneCount - a.doneCount
          if (b.approvedDocs !== a.approvedDocs) return b.approvedDocs - a.approvedDocs
          return a.name.localeCompare(b.name, 'vi')
        })

      // Leaderboard NEVER exposes student emails
      const leaderboard: LeaderboardEntry[] = rankedStudents
        .slice(0, 10)
        .map((entry, idx) => ({
          rank: idx + 1,
          name: entry.name,
          doneCount: entry.doneCount,
          approvedDocs: entry.approvedDocs,
          score: entry.score,
          level: resolveLevel(entry.doneCount),
          isCurrentUser: entry.id === user.id,
        }))

      const result: ExerciseOverviewStats = {
        dailyActivity,
        streak,
        docBreakdown: {
          draft,
          submitted,
          approved,
          needsRevision,
          needsRevisionItems,
        },
        leaderboard,
      }

      if (user.role === 'teacher') {
        const allDocs: ExerciseDocMeta[] = repository.listAllDocMetas
          ? await repository.listAllDocMetas()
          : await repository.listAllDocs()
        const studentIdSet = new Set(students.map((s) => s.id))
        const submittedCountByUser = new Map<string, number>()
        const needsRevCountByUser = new Map<string, number>()
        const pendingDocs: ExerciseDocMeta[] = []

        for (const doc of allDocs) {
          if (doc.status === 'submitted') {
            pendingDocs.push(doc)
            submittedCountByUser.set(
              doc.userId,
              (submittedCountByUser.get(doc.userId) ?? 0) + 1,
            )
          } else if (doc.status === 'needs_revision') {
            needsRevCountByUser.set(
              doc.userId,
              (needsRevCountByUser.get(doc.userId) ?? 0) + 1,
            )
          }
        }

        const studentProgressList: TeacherStudentProgress[] = rankedStudents.map(
          (entry) => ({
            userId: entry.id,
            name: entry.name,
            doneCount: entry.doneCount,
            approvedDocs: entry.approvedDocs,
            submittedDocs: submittedCountByUser.get(entry.id) ?? 0,
            needsRevisionDocs: needsRevCountByUser.get(entry.id) ?? 0,
            score: entry.score,
          }),
        )

        const totalStudents = students.length
        const totalDoneSum = studentProgressList.reduce(
          (acc, s) => acc + s.doneCount,
          0,
        )
        const avgDoneCount =
          totalStudents > 0
            ? Math.round((totalDoneSum / totalStudents) * 10) / 10
            : 0

        const last7DaysSet = new Set(buildDateWindow(7, now))
        const activeStudents7d = new Set<string>()
        const last14Days = buildDateWindow(14, now)

        const classDoneDates: string[] = []
        for (const row of allDoneProgress) {
          const dk = toVnDateKey(row.updatedAt)
          if (!dk) continue
          if (studentIdSet.has(row.userId)) {
            classDoneDates.push(dk)
            if (last7DaysSet.has(dk)) activeStudents7d.add(row.userId)
          }
        }

        const classDocDates: string[] = []
        for (const doc of allDocs) {
          const dk = toVnDateKey(doc.updatedAt)
          if (!dk) continue
          if (studentIdSet.has(doc.userId)) {
            classDocDates.push(dk)
            if (last7DaysSet.has(dk)) activeStudents7d.add(doc.userId)
          }
        }

        const classDailyActivity = buildDailyActivity(
          last14Days,
          classDoneDates,
          classDocDates,
        )

        const recentPendingDocs: TeacherPendingDocItem[] = pendingDocs
          .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
          .slice(0, 6)
          .map((doc) => ({
            id: doc.id,
            userName: doc.userName,
            exerciseCode: doc.exerciseCode,
            exerciseTitle: doc.exerciseTitle,
            updatedAt: doc.updatedAt,
          }))

        result.classOverview = {
          totalStudents,
          avgDoneCount,
          pendingReviewCount: pendingDocs.length,
          activeLast7Days: activeStudents7d.size,
          students: studentProgressList,
          classDailyActivity,
          recentPendingDocs,
        }
      }

      return result
    },

    async setTopicOrder(teacher, input) {
      const topic = typeof input.topic === 'string' ? input.topic.trim() : ''
      if (!topic || topic.length > 160) {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Chủ đề là bắt buộc và tối đa 160 ký tự.',
        )
      }
      if (!Array.isArray(input.codes) || input.codes.length === 0) {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Danh sách mã bài tập không được để trống.',
        )
      }
      if (input.codes.length > 1000) {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Số lượng bài tập trong một chủ đề quá lớn.',
        )
      }

      const seen = new Set<string>()
      const codes: string[] = []
      for (const raw of input.codes) {
        if (typeof raw !== 'string') {
          throw new ExerciseError(
            'VALIDATION_ERROR',
            400,
            'Mã bài tập không hợp lệ.',
          )
        }
        const trimmed = raw.trim()
        if (!trimmed || trimmed.length > 64) {
          throw new ExerciseError(
            'VALIDATION_ERROR',
            400,
            'Mã bài tập không hợp lệ.',
          )
        }
        if (seen.has(trimmed)) {
          throw new ExerciseError(
            'VALIDATION_ERROR',
            400,
            `Mã bài tập "${trimmed}" bị trùng lặp trong danh sách.`,
          )
        }
        seen.add(trimmed)
        codes.push(trimmed)
      }

      const { records } = await loadMergedRecords(false)
      const validCodesInTopic = new Set(
        records.filter((r) => r.topic === topic).map((r) => r.code),
      )
      if (validCodesInTopic.size === 0) {
        throw new ExerciseError(
          'EXERCISE_NOT_FOUND',
          404,
          `Không tìm thấy chủ đề "${topic}".`,
        )
      }
      for (const code of codes) {
        if (!validCodesInTopic.has(code)) {
          throw new ExerciseError(
            'VALIDATION_ERROR',
            400,
            `Bài tập "${code}" không thuộc chủ đề "${topic}".`,
          )
        }
      }

      await repository.setTopicOrder(topic, codes, teacher.id)
      return { topic, codes }
    },

    async clearTopicOrder(_teacher, rawTopic) {
      const topic = typeof rawTopic === 'string' ? rawTopic.trim() : ''
      if (!topic || topic.length > 160) {
        throw new ExerciseError(
          'VALIDATION_ERROR',
          400,
          'Chủ đề là bắt buộc và tối đa 160 ký tự.',
        )
      }
      await ensureReady()
      await repository.clearTopicOrder(topic)
      return { topic, reset: true }
    },
  }
}
