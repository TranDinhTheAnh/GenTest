import { randomUUID } from 'node:crypto'
import type {
  CreateExerciseRecordInput,
  ExerciseDifficulty,
  ExerciseOrigin,
  ExerciseRecord,
  ExerciseRepository,
  SolutionUnlockLogRecord,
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

const VALID_DIFFICULTIES = new Set<ExerciseDifficulty>([
  'Dễ',
  'Trung bình',
  'Khó',
])

function isValidOptionalUrl(value: string): boolean {
  if (!value) return true
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export function createInMemoryExerciseRepository(): ExerciseRepository {
  const additions = new Map<string, ExerciseRecord>()
  const deletedCodes = new Set<string>()
  const progressByUser = new Map<string, Set<string>>()
  const unlocksByKey = new Map<string, SolutionUnlockLogRecord>()

  const unlockKey = (userId: string, exerciseCode: string) =>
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
      const set = progressByUser.get(userId)
      return set ? [...set] : []
    },

    async setDone(userId: string, exerciseCode: string, done: boolean) {
      let set = progressByUser.get(userId)
      if (!set) {
        set = new Set<string>()
        progressByUser.set(userId, set)
      }
      const code = exerciseCode.trim()
      if (done) {
        set.add(code)
      } else {
        set.delete(code)
      }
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
  }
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
  },
): ExerciseItem {
  const done = context.doneCodes.has(record.code)
  const solutionUnlocked = context.unlockedCodes.has(record.code)
  const canViewSolution = context.isTeacher || solutionUnlocked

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

  return {
    async list({ user, refresh = false }) {
      const isTeacher = user?.role === 'teacher'
      const forceRefresh = Boolean(refresh && isTeacher)
      const [{ records, syncedAt }, doneList, unlockedList] = await Promise.all([
        loadMergedRecords(forceRefresh),
        user ? repository.listDoneCodes(user.id) : Promise.resolve([]),
        user ? repository.listUnlockedCodes(user.id) : Promise.resolve([]),
      ])

      const doneCodes = new Set(doneList)
      const unlockedCodes = new Set(unlockedList)

      const exercises = records.map((record) =>
        toExerciseItem(record, { isTeacher, doneCodes, unlockedCodes }),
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

      await repository.unmarkDeleted(code)

      const created = await repository.addExercise({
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
  }
}
