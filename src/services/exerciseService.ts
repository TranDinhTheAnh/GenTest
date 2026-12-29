export type ExerciseDifficulty = 'Dễ' | 'Trung bình' | 'Khó'

export type ExerciseOrigin = 'sheet' | 'custom'

export type ExerciseDocStatus =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'needs_revision'

export interface ExerciseDoc {
  id: string
  userId: string
  userName: string
  userEmail: string
  exerciseCode: string
  exerciseTitle: string
  problemUrl?: string
  content: string
  status: ExerciseDocStatus
  teacherFeedback: string
  reviewedBy: string | null
  reviewedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface SaveExerciseDocInput {
  content: string
  status: 'draft' | 'submitted'
}

export interface ReviewExerciseDocInput {
  status: 'approved' | 'needs_revision'
  teacherFeedback: string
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

export interface SolutionUnlockLog {
  id: string
  userId: string
  userName: string
  userEmail: string
  exerciseCode: string
  exerciseTitle: string
  unlockedAt: string
}

export interface CreateExerciseInput {
  code: string
  topic: string
  title: string
  source: string
  difficulty: ExerciseDifficulty
  problemUrl: string
  pdfSolutionUrl?: string
  pdfFileName?: string
  mainIdea?: string
}

export interface UnlockSolutionResponse {
  code: string
  pdfSolutionUrl?: string
  pdfFileName?: string
  mainIdea?: string
  unlockedAt: string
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

const GUEST_DONE_STORAGE_KEY = 'testgen-exercises-guest-done'

export function getGuestDoneCodes(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return []
    const raw = window.localStorage.getItem(GUEST_DONE_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return Array.from(
      new Set(
        parsed
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    )
  } catch {
    return []
  }
}

export function setGuestDone(code: string, done: boolean): string[] {
  const normalizedCode = code.trim()
  const current = new Set(getGuestDoneCodes())
  if (normalizedCode) {
    if (done) {
      current.add(normalizedCode)
    } else {
      current.delete(normalizedCode)
    }
  }
  const next = Array.from(current)
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(GUEST_DONE_STORAGE_KEY, JSON.stringify(next))
    }
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
  return next
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '')
  .trim()
  .replace(/\/+$/, '')

function exerciseUrl(path: string): string {
  return API_BASE_URL ? `${API_BASE_URL}${path}` : path
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as {
      error?: { message?: string }
    }
    if (body?.error?.message) return body.error.message
  } catch {
    // Fallback below
  }
  if (response.status >= 500) {
    return 'Không thể kết nối máy chủ bài tập.'
  }
  return `Yêu cầu thất bại (HTTP ${response.status}).`
}

export function toSafeExternalUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href
    }
  } catch {
    // Invalid URL
  }
  return null
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  let response: Response
  try {
    response = await fetch(exerciseUrl(path), {
      ...init,
      credentials: 'include',
      headers: {
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    })
  } catch (err) {
    if (
      (err instanceof DOMException && err.name === 'AbortError') ||
      (err instanceof Error && err.name === 'AbortError')
    ) {
      throw err
    }
    throw new Error('Không thể kết nối tới máy chủ. Vui lòng thử lại sau.')
  }

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response))
  }

  let envelope: unknown
  try {
    envelope = await response.json()
  } catch {
    throw new Error('Phản hồi từ máy chủ không hợp lệ. Vui lòng thử lại sau.')
  }

  if (!envelope || typeof envelope !== 'object' || !('data' in envelope)) {
    throw new Error('Dữ liệu trả về từ máy chủ không hợp lệ.')
  }

  return (envelope as { data: T }).data
}

export const exerciseService = {
  async list(options?: { refresh?: boolean }): Promise<ExerciseListResponse> {
    const query = options?.refresh ? '?refresh=1' : ''
    return requestJson<ExerciseListResponse>(`/api/exercises${query}`, {
      method: 'GET',
    })
  },

  async setDone(
    code: string,
    done: boolean,
  ): Promise<{ code: string; done: boolean }> {
    return requestJson<{ code: string; done: boolean }>(
      `/api/exercises/${encodeURIComponent(code)}/done`,
      {
        method: 'POST',
        body: JSON.stringify({ done }),
      },
    )
  },

  async unlockSolution(code: string): Promise<UnlockSolutionResponse> {
    return requestJson<UnlockSolutionResponse>(
      `/api/exercises/${encodeURIComponent(code)}/unlock-solution`,
      {
        method: 'POST',
      },
    )
  },

  async create(input: CreateExerciseInput): Promise<ExerciseItem> {
    const data = await requestJson<{ exercise: ExerciseItem }>(
      '/api/exercises',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    )
    return data.exercise
  },

  async remove(code: string): Promise<{ code: string; deleted: boolean }> {
    return requestJson<{ code: string; deleted: boolean }>(
      `/api/exercises/${encodeURIComponent(code)}`,
      {
        method: 'DELETE',
      },
    )
  },

  async listUnlockLogs(): Promise<SolutionUnlockLog[]> {
    const data = await requestJson<{ logs: SolutionUnlockLog[] }>(
      '/api/exercises/unlock-logs',
      {
        method: 'GET',
      },
    )
    return data.logs
  },

  async getMyDoc(code: string): Promise<ExerciseDoc | null> {
    const data = await requestJson<{ doc: ExerciseDoc | null }>(
      `/api/exercises/${encodeURIComponent(code)}/doc`,
      {
        method: 'GET',
      },
    )
    return data.doc ?? null
  },

  async saveMyDoc(
    code: string,
    input: SaveExerciseDocInput,
  ): Promise<ExerciseDoc> {
    const data = await requestJson<{ doc: ExerciseDoc }>(
      `/api/exercises/${encodeURIComponent(code)}/doc`,
      {
        method: 'PUT',
        body: JSON.stringify(input),
      },
    )
    return data.doc
  },

  async listDocs(filter?: {
    status?: ExerciseDocStatus
    userId?: string
  }): Promise<ExerciseDoc[]> {
    const params = new URLSearchParams()
    if (filter?.status) params.set('status', filter.status)
    if (filter?.userId) params.set('userId', filter.userId)
    const query = params.toString()
    const path = query ? `/api/exercises/docs?${query}` : '/api/exercises/docs'
    const data = await requestJson<{ docs: ExerciseDoc[] }>(path, {
      method: 'GET',
    })
    return data.docs
  },

  async reviewDoc(
    docId: string,
    input: ReviewExerciseDocInput,
  ): Promise<ExerciseDoc> {
    const data = await requestJson<{ doc: ExerciseDoc }>(
      `/api/exercises/docs/${encodeURIComponent(docId)}/review`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    )
    return data.doc
  },

  async getOverviewStats(): Promise<ExerciseOverviewStats> {
    return requestJson<ExerciseOverviewStats>('/api/exercises/overview-stats', {
      method: 'GET',
    })
  },

  async setTopicOrder(
    topic: string,
    codes: string[],
  ): Promise<{ topic: string; codes: string[] }> {
    return requestJson<{ topic: string; codes: string[] }>(
      '/api/exercises/topic-order',
      {
        method: 'PUT',
        body: JSON.stringify({ topic, codes }),
      },
    )
  },

  async clearTopicOrder(
    topic: string,
  ): Promise<{ topic: string; reset: boolean }> {
    return requestJson<{ topic: string; reset: boolean }>(
      `/api/exercises/topic-order?topic=${encodeURIComponent(topic)}`,
      {
        method: 'DELETE',
      },
    )
  },
}
