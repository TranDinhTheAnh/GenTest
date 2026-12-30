import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FilePenLine,
  FileText,
  GripVertical,
  History,
  LayoutList,
  Lightbulb,
  ListChecks,
  Lock,
  LockOpen,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { GlassOptic } from '../components/GlassOptic'
import { ExerciseAddModal } from '../components/ExerciseAddModal'
import { ExerciseDocModal } from '../components/ExerciseDocModal'
import { TeacherDocsPanel } from '../components/TeacherDocsPanel'
import { scoreSearchMatch } from '../lib/search'
import type { ExercisesStatusFilter } from '../lib/router'
import { notifyWorkspaceUpdated } from '../services/activityStore'
import { isTeacher, type AuthUser } from '../services/authService'
import {
  exerciseService,
  getGuestDoneCodes,
  setGuestDone,
  toSafeExternalUrl,
  type ExerciseDifficulty,
  type ExerciseDoc,
  type ExerciseDocStatus,
  type ExerciseItem,
  type SolutionUnlockLog,
} from '../services/exerciseService'

type PageTab = 'list' | 'docs' | 'logs'
type ViewMode = 'topic' | 'table'
type DifficultyFilter = 'all' | ExerciseDifficulty
type StatusFilter = ExercisesStatusFilter

const DIFFICULTY_OPTIONS: Array<{ value: DifficultyFilter; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'Dễ', label: 'Dễ' },
  { value: 'Trung bình', label: 'Trung bình' },
  { value: 'Khó', label: 'Khó' },
]

function difficultyTone(difficulty: ExerciseDifficulty): 'easy' | 'medium' | 'hard' {
  if (difficulty === 'Dễ') return 'easy'
  if (difficulty === 'Trung bình') return 'medium'
  return 'hard'
}

function docStatusLabel(status: ExerciseDocStatus): string {
  switch (status) {
    case 'draft':
      return 'Nháp'
    case 'submitted':
      return 'Đã gửi'
    case 'approved':
      return 'Đã duyệt'
    case 'needs_revision':
      return 'Cần sửa'
  }
}

function formatViTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date)
}

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'H'
  )
}

const compareNaturalAsc = (a: string, b: string) =>
  a.localeCompare(b, 'vi', { numeric: true, sensitivity: 'base' })

const DIFFICULTY_RANK: Record<ExerciseDifficulty, number> = {
  'Dễ': 0,
  'Trung bình': 1,
  'Khó': 2,
}

const compareDifficultyAsc = (a: ExerciseItem, b: ExerciseItem) =>
  (DIFFICULTY_RANK[a.difficulty] ?? 99) - (DIFFICULTY_RANK[b.difficulty] ?? 99)

const compareInTopic = (a: ExerciseItem, b: ExerciseItem) => {
  const aHas = typeof a.topicOrder === 'number'
  const bHas = typeof b.topicOrder === 'number'
  if (aHas && bHas) return a.topicOrder! - b.topicOrder!
  if (aHas !== bHas) return aHas ? -1 : 1
  return (
    compareDifficultyAsc(a, b) ||
    a.order - b.order ||
    compareNaturalAsc(a.code, b.code)
  )
}

const compareExercisesAsc = (a: ExerciseItem, b: ExerciseItem) =>
  compareDifficultyAsc(a, b) ||
  compareNaturalAsc(a.topic, b.topic) ||
  a.order - b.order ||
  compareNaturalAsc(a.code, b.code)

const sortTopicsAsc = (list: string[]) => [...list].sort(compareNaturalAsc)

const EXERCISES_UI_STATE_KEY = 'testgen:exercises:ui-state'

interface StoredExercisesUiState {
  activeTab: PageTab
  viewMode: ViewMode
  searchQuery: string
  selectedTopic: string
  selectedSource: string
  selectedDifficulty: DifficultyFilter
  selectedStatus: StatusFilter
  expandedTopics: Record<string, boolean>
  expandedSolutions: Record<string, boolean>
}

const VALID_PAGE_TABS = new Set<PageTab>(['list', 'docs', 'logs'])
const VALID_VIEW_MODES = new Set<ViewMode>(['topic', 'table'])
const VALID_DIFFICULTIES = new Set<DifficultyFilter>(['all', 'Dễ', 'Trung bình', 'Khó'])
const VALID_STATUSES = new Set<StatusFilter>([
  'all',
  'todo',
  'done',
  'doc_approved',
  'doc_pending',
])

function toBooleanMap(value: unknown): Record<string, boolean> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const result: Record<string, boolean> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (typeof entry === 'boolean') {
      result[key] = entry
    }
  }
  return result
}

function readStoredExercisesUiState(): Partial<StoredExercisesUiState> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {}
    const raw = window.localStorage.getItem(EXERCISES_UI_STATE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown> | null
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const state: Partial<StoredExercisesUiState> = {}
    if (typeof parsed.activeTab === 'string' && VALID_PAGE_TABS.has(parsed.activeTab as PageTab)) {
      state.activeTab = parsed.activeTab as PageTab
    }
    if (typeof parsed.viewMode === 'string' && VALID_VIEW_MODES.has(parsed.viewMode as ViewMode)) {
      state.viewMode = parsed.viewMode as ViewMode
    }
    if (typeof parsed.searchQuery === 'string') {
      state.searchQuery = parsed.searchQuery
    }
    if (typeof parsed.selectedTopic === 'string' && parsed.selectedTopic.trim()) {
      state.selectedTopic = parsed.selectedTopic
    }
    if (typeof parsed.selectedSource === 'string' && parsed.selectedSource.trim()) {
      state.selectedSource = parsed.selectedSource
    }
    if (
      typeof parsed.selectedDifficulty === 'string' &&
      VALID_DIFFICULTIES.has(parsed.selectedDifficulty as DifficultyFilter)
    ) {
      state.selectedDifficulty = parsed.selectedDifficulty as DifficultyFilter
    }
    if (
      typeof parsed.selectedStatus === 'string' &&
      VALID_STATUSES.has(parsed.selectedStatus as StatusFilter)
    ) {
      state.selectedStatus = parsed.selectedStatus as StatusFilter
    }
    if (parsed.expandedTopics !== undefined) {
      state.expandedTopics = toBooleanMap(parsed.expandedTopics)
    }
    if (parsed.expandedSolutions !== undefined) {
      state.expandedSolutions = toBooleanMap(parsed.expandedSolutions)
    }
    return state
  } catch {
    return {}
  }
}

function writeStoredExercisesUiState(state: StoredExercisesUiState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(EXERCISES_UI_STATE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export default function ExercisesPage({
  user,
  theme,
  initialTopic,
  initialTab,
  initialQuery,
  initialStatus,
  onInitialPresetConsumed,
  onRouteParamsChange,
  onOpenAuthModal,
  onExerciseCountChange,
  onContentReady,
}: {
  user: AuthUser | null
  theme: 'dark' | 'light'
  initialTopic?: string | null
  initialTab?: 'list' | 'docs' | 'logs' | null
  initialQuery?: string
  initialStatus?: StatusFilter | null
  onInitialPresetConsumed?: () => void
  onRouteParamsChange?: (params: {
    tab: PageTab
    topic: string
    q?: string
    status?: StatusFilter
  }) => void
  onOpenAuthModal: () => void
  onExerciseCountChange?: (count: number) => void
  onContentReady?: () => void
}) {
  const teacher = isTeacher(user)
  const isReducedMotion = useReducedMotion()
  const [storedUiState] = useState<Partial<StoredExercisesUiState>>(() =>
    readStoredExercisesUiState(),
  )

  const [exercises, setExercises] = useState<ExerciseItem[]>([])
  const [topics, setTopics] = useState<string[]>([])
  const [sources, setSources] = useState<string[]>([])
  const [syncedAt, setSyncedAt] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [activeTab, setActiveTab] = useState<PageTab>(
    () => initialTab ?? storedUiState.activeTab ?? 'list',
  )
  const [viewMode, setViewMode] = useState<ViewMode>(
    () => storedUiState.viewMode ?? 'topic',
  )
  const [searchQuery, setSearchQuery] = useState(
    () => initialQuery ?? storedUiState.searchQuery ?? '',
  )
  const [selectedTopic, setSelectedTopic] = useState(
    () => initialTopic || storedUiState.selectedTopic || 'all',
  )
  const [selectedSource, setSelectedSource] = useState(
    () => storedUiState.selectedSource || 'all',
  )
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyFilter>(
    () => storedUiState.selectedDifficulty ?? 'all',
  )
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>(
    () => initialStatus ?? storedUiState.selectedStatus ?? 'all',
  )

  const [guestDoneCodes, setGuestDoneCodes] = useState<string[]>(() =>
    getGuestDoneCodes(),
  )
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>(() => {
    const saved = storedUiState.expandedTopics ?? {}
    return initialTopic ? { ...saved, [initialTopic]: true } : saved
  })
  const [expandedSolutions, setExpandedSolutions] = useState<Record<string, boolean>>(
    () => storedUiState.expandedSolutions ?? {},
  )
  const [busyDoneCodes, setBusyDoneCodes] = useState<Record<string, boolean>>({})
  const [unlockingCodes, setUnlockingCodes] = useState<Record<string, boolean>>({})
  const [deletingCodes, setDeletingCodes] = useState<Record<string, boolean>>({})
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null)
  const [actionFeedback, setActionFeedback] = useState<string | null>(null)

  const [addModalOpen, setAddModalOpen] = useState(false)
  const [docModalExercise, setDocModalExercise] = useState<ExerciseItem | null>(null)
  const [pendingDocsCount, setPendingDocsCount] = useState(0)

  const [reorderingTopic, setReorderingTopic] = useState<string | null>(null)
  const [reorderDraftCodes, setReorderDraftCodes] = useState<string[]>([])
  const [savingOrder, setSavingOrder] = useState(false)
  const [draggedCode, setDraggedCode] = useState<string | null>(null)
  const [dragOverCode, setDragOverCode] = useState<string | null>(null)

  const [logs, setLogs] = useState<SolutionUnlockLog[]>([])
  const [loadingLogs, setLoadingLogs] = useState(false)
  const [logsError, setLogsError] = useState<string | null>(null)

  const loadSeqRef = useRef(0)
  const prevUserIdRef = useRef<string | undefined>(user?.id)
  const hasNotifiedReadyRef = useRef(false)

  const effectiveTab: PageTab = teacher ? activeTab : 'list'

  const hasIncomingPreset =
    Boolean(initialTopic) ||
    Boolean(initialTab) ||
    initialQuery !== undefined ||
    Boolean(initialStatus)
  const incomingPresetKey = hasIncomingPreset
    ? `${initialTab ?? ''}\0${initialTopic ?? ''}\0${initialQuery ?? ''}\0${initialStatus ?? ''}`
    : null
  const [prevPresetKey, setPrevPresetKey] = useState<string | null>(incomingPresetKey)

  if (incomingPresetKey !== null && incomingPresetKey !== prevPresetKey) {
    setPrevPresetKey(incomingPresetKey)
    setActiveTab(initialTab ?? 'list')
    if (initialTopic) {
      setSelectedTopic(initialTopic)
      setExpandedTopics((prev) => ({ ...prev, [initialTopic]: true }))
    } else if (initialQuery !== undefined || initialStatus) {
      setSelectedTopic('all')
    }
    if (initialQuery !== undefined) {
      setSearchQuery(initialQuery)
    }
    if (initialStatus) {
      setSelectedStatus(initialStatus)
    }
  } else if (incomingPresetKey === null && prevPresetKey !== null) {
    setPrevPresetKey(null)
  }

  useEffect(() => {
    if (!hasIncomingPreset) return
    onInitialPresetConsumed?.()
  }, [hasIncomingPreset, incomingPresetKey, onInitialPresetConsumed])

  const loadExercises = useCallback(
    async (refresh = false) => {
      const seq = ++loadSeqRef.current
      if (refresh) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError(null)
      try {
        const res = await exerciseService.list({ refresh })
        if (seq !== loadSeqRef.current) return
        const sortedTopics = sortTopicsAsc(res.topics)
        setExercises(res.exercises)
        setTopics(sortedTopics)
        setSources(res.sources)
        setSyncedAt(res.syncedAt)
        onExerciseCountChange?.(res.total)
      } catch (err) {
        if (seq !== loadSeqRef.current) return
        setError(
          err instanceof Error && err.message.trim()
            ? err.message
            : 'Không thể tải danh sách bài tập.',
        )
      } finally {
        if (seq === loadSeqRef.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [onExerciseCountChange],
  )

  useEffect(() => {
    writeStoredExercisesUiState({
      activeTab,
      viewMode,
      searchQuery,
      selectedTopic,
      selectedSource,
      selectedDifficulty,
      selectedStatus,
      expandedTopics,
      expandedSolutions,
    })
  }, [
    activeTab,
    viewMode,
    searchQuery,
    selectedTopic,
    selectedSource,
    selectedDifficulty,
    selectedStatus,
    expandedTopics,
    expandedSolutions,
  ])

  useEffect(() => {
    if (loading || hasNotifiedReadyRef.current || exercises.length === 0) return
    hasNotifiedReadyRef.current = true
    onContentReady?.()
  }, [loading, exercises.length, onContentReady])

  useEffect(() => {
    const seq = ++loadSeqRef.current
    if (prevUserIdRef.current !== user?.id) {
      const hadPreviousUser = prevUserIdRef.current !== undefined
      prevUserIdRef.current = user?.id
      if (hadPreviousUser) {
        setExpandedSolutions({})
      }
      setConfirmDeleteCode(null)
      setDocModalExercise(null)
      setPendingDocsCount(0)
      setLogs([])
      setLogsError(null)
      setActionFeedback(null)
      setError(null)
    }

    const run = async () => {
      try {
        const res = await exerciseService.list()
        if (seq !== loadSeqRef.current) return
        const sortedTopics = sortTopicsAsc(res.topics)
        setExercises(res.exercises)
        setTopics(sortedTopics)
        setSources(res.sources)
        setSyncedAt(res.syncedAt)
        onExerciseCountChange?.(res.total)
        setError(null)
      } catch (err) {
        if (seq !== loadSeqRef.current) return
        setError(
          err instanceof Error && err.message.trim()
            ? err.message
            : 'Không thể tải danh sách bài tập.',
        )
      } finally {
        if (seq === loadSeqRef.current) setLoading(false)
      }
    }
    void run()
    return () => {
      if (loadSeqRef.current === seq) {
        loadSeqRef.current += 1
      }
    }
  }, [user?.id, onExerciseCountChange])

  useEffect(() => {
    if (!teacher) return
    let active = true
    exerciseService
      .listDocs({ status: 'submitted' })
      .then((list) => {
        if (!active) return
        setPendingDocsCount(list.length)
      })
      .catch(() => {
        // Non-fatal: badge will update when the teacher opens the docs tab.
      })
    return () => {
      active = false
    }
  }, [teacher, user?.id])

  const loadUnlockLogs = useCallback(async () => {
    setLoadingLogs(true)
    setLogsError(null)
    try {
      const list = await exerciseService.listUnlockLogs()
      setLogs(list)
    } catch (err) {
      setLogsError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể tải nhật ký xem lời giải.',
      )
    } finally {
      setLoadingLogs(false)
    }
  }, [])

  useEffect(() => {
    if (effectiveTab !== 'logs' || !teacher) return
    let active = true
    exerciseService
      .listUnlockLogs()
      .then((list) => {
        if (!active) return
        setLogs(list)
        setLogsError(null)
      })
      .catch((err) => {
        if (!active) return
        setLogsError(
          err instanceof Error && err.message.trim()
            ? err.message
            : 'Không thể tải nhật ký xem lời giải.',
        )
      })
      .finally(() => {
        if (active) setLoadingLogs(false)
      })
    return () => {
      active = false
    }
  }, [effectiveTab, teacher, user?.id])

  const handleSwitchTab = (tab: PageTab) => {
    setActiveTab(tab)
    onRouteParamsChange?.({
      tab,
      topic: selectedTopic,
      q: searchQuery,
      status: selectedStatus,
    })
  }

  const handleSelectTopic = (topic: string) => {
    setSelectedTopic(topic)
    onRouteParamsChange?.({
      tab: effectiveTab,
      topic,
      q: searchQuery,
      status: selectedStatus,
    })
  }

  const handleSearchChange = (value: string) => {
    setSearchQuery(value)
    onRouteParamsChange?.({
      tab: effectiveTab,
      topic: selectedTopic,
      q: value,
      status: selectedStatus,
    })
  }

  const guestDoneSet = useMemo(() => new Set(guestDoneCodes), [guestDoneCodes])

  const isExerciseDone = useCallback(
    (item: ExerciseItem) => (user ? item.done : guestDoneSet.has(item.code)),
    [user, guestDoneSet],
  )

  const totalCount = exercises.length
  const doneCount = useMemo(
    () => exercises.reduce((acc, item) => acc + (isExerciseDone(item) ? 1 : 0), 0),
    [exercises, isExerciseDone],
  )
  const progressPercent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0

  const filteredExercises = useMemo(() => {
    const query = searchQuery.trim()
    const matches: Array<{ item: ExerciseItem; score: number }> = []

    for (const item of exercises) {
      if (selectedTopic !== 'all' && item.topic !== selectedTopic) continue
      if (selectedSource !== 'all' && item.source !== selectedSource) continue
      if (selectedDifficulty !== 'all' && item.difficulty !== selectedDifficulty) continue
      const done = isExerciseDone(item)
      if (selectedStatus === 'done' && !done) continue
      if (selectedStatus === 'todo' && done) continue
      if (selectedStatus === 'doc_approved' && item.docStatus !== 'approved') continue
      if (
        selectedStatus === 'doc_pending' &&
        item.docStatus !== 'submitted' &&
        item.docStatus !== 'needs_revision'
      ) {
        continue
      }

      if (query) {
        const fields = [
          { text: item.code, weight: 5 },
          { text: item.title, weight: 4 },
          { text: item.topic, weight: 2 },
          { text: item.source, weight: 1.5 },
          ...(item.mainIdea ? [{ text: item.mainIdea, weight: 1 }] : []),
        ]
        const score = scoreSearchMatch(query, fields)
        if (score <= 0) continue
        matches.push({ item, score })
      } else {
        matches.push({ item, score: 0 })
      }
    }

    if (query) {
      matches.sort((a, b) => b.score - a.score || compareExercisesAsc(a.item, b.item))
    } else {
      matches.sort((a, b) => compareExercisesAsc(a.item, b.item))
    }

    return matches.map((m) => m.item)
  }, [
    exercises,
    searchQuery,
    selectedTopic,
    selectedSource,
    selectedDifficulty,
    selectedStatus,
    isExerciseDone,
  ])

  const groupedByTopic = useMemo(() => {
    const groups = new Map<string, ExerciseItem[]>()
    for (const item of filteredExercises) {
      const existing = groups.get(item.topic)
      if (existing) {
        existing.push(item)
      } else {
        groups.set(item.topic, [item])
      }
    }
    return Array.from(groups.entries())
      .sort(([topicA], [topicB]) => compareNaturalAsc(topicA, topicB))
      .map(([topic, items]) => {
        const sortedItems = [...items].sort(compareInTopic)
        const doneInTopic = sortedItems.filter((item) => isExerciseDone(item)).length
        return { topic, items: sortedItems, doneInTopic }
      })
  }, [filteredExercises, isExerciseDone])

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedTopic !== 'all' ||
    selectedSource !== 'all' ||
    selectedDifficulty !== 'all' ||
    selectedStatus !== 'all'

  const canReorderTopics =
    teacher &&
    viewMode === 'topic' &&
    searchQuery.trim() === '' &&
    selectedSource === 'all' &&
    selectedDifficulty === 'all' &&
    selectedStatus === 'all'

  const handleResetFilters = () => {
    setSearchQuery('')
    setSelectedTopic('all')
    setSelectedSource('all')
    setSelectedDifficulty('all')
    setSelectedStatus('all')
    onRouteParamsChange?.({ tab: effectiveTab, topic: 'all', q: '', status: 'all' })
  }

  const handleStartReorder = (topic: string, items: ExerciseItem[]) => {
    if (reorderingTopic === topic) {
      setReorderingTopic(null)
      setReorderDraftCodes([])
      setDraggedCode(null)
      setDragOverCode(null)
      return
    }
    setReorderingTopic(topic)
    setReorderDraftCodes(items.map((item) => item.code))
    setDraggedCode(null)
    setDragOverCode(null)
    setExpandedTopics((prev) => ({ ...prev, [topic]: true }))
    setActionFeedback(null)
  }

  const handleCancelReorder = () => {
    setReorderingTopic(null)
    setReorderDraftCodes([])
    setDraggedCode(null)
    setDragOverCode(null)
  }

  const handleMoveDraftItem = (fromIndex: number, toIndex: number) => {
    setReorderDraftCodes((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev
      }
      const next = [...prev]
      const [moved] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, moved)
      return next
    })
  }

  const handleSaveTopicOrder = async (topic: string) => {
    if (reorderDraftCodes.length === 0) return
    setSavingOrder(true)
    setError(null)
    try {
      const saved = await exerciseService.setTopicOrder(topic, reorderDraftCodes)
      const orderByCode = new Map<string, number>()
      saved.codes.forEach((code, idx) => orderByCode.set(code, idx + 1))
      setExercises((prev) =>
        prev.map((row) =>
          row.topic === topic
            ? { ...row, topicOrder: orderByCode.get(row.code) }
            : row,
        ),
      )
      setReorderingTopic(null)
      setReorderDraftCodes([])
      setDraggedCode(null)
      setDragOverCode(null)
      setActionFeedback(`Đã lưu thứ tự cho chủ đề "${topic}".`)
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể lưu thứ tự bài tập.',
      )
    } finally {
      setSavingOrder(false)
    }
  }

  const handleResetTopicOrder = async (topic: string) => {
    setSavingOrder(true)
    setError(null)
    try {
      await exerciseService.clearTopicOrder(topic)
      setExercises((prev) =>
        prev.map((row) =>
          row.topic === topic ? { ...row, topicOrder: undefined } : row,
        ),
      )
      setReorderingTopic(null)
      setReorderDraftCodes([])
      setDraggedCode(null)
      setDragOverCode(null)
      setActionFeedback(`Đã đặt lại thứ tự mặc định cho chủ đề "${topic}".`)
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể đặt lại thứ tự bài tập.',
      )
    } finally {
      setSavingOrder(false)
    }
  }

  const handleToggleDone = async (item: ExerciseItem) => {
    const nextDone = !isExerciseDone(item)
    setActionFeedback(null)

    if (!user) {
      setGuestDoneCodes(setGuestDone(item.code, nextDone))
      return
    }

    setBusyDoneCodes((prev) => ({ ...prev, [item.code]: true }))
    setExercises((prev) =>
      prev.map((row) => (row.code === item.code ? { ...row, done: nextDone } : row)),
    )
    try {
      await exerciseService.setDone(item.code, nextDone)
    } catch (err) {
      setExercises((prev) =>
        prev.map((row) => (row.code === item.code ? { ...row, done: !nextDone } : row)),
      )
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể cập nhật trạng thái bài tập.',
      )
    } finally {
      setBusyDoneCodes((prev) => {
        const next = { ...prev }
        delete next[item.code]
        return next
      })
    }
  }

  const handleRequestSolution = async (item: ExerciseItem) => {
    if (!user) {
      onOpenAuthModal()
      return
    }

    setUnlockingCodes((prev) => ({ ...prev, [item.code]: true }))
    setError(null)
    try {
      const unlocked = await exerciseService.unlockSolution(item.code)
      setExercises((prev) =>
        prev.map((row) =>
          row.code === item.code
            ? {
                ...row,
                solutionUnlocked: true,
                canViewSolution: true,
                pdfSolutionUrl: unlocked.pdfSolutionUrl,
                pdfFileName: unlocked.pdfFileName,
                mainIdea: unlocked.mainIdea,
              }
            : row,
        ),
      )
      setExpandedSolutions((prev) => ({ ...prev, [item.code]: true }))
      setActionFeedback(`Đã mở khóa lời giải cho bài ${item.code}.`)
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể mở khóa lời giải.',
      )
    } finally {
      setUnlockingCodes((prev) => {
        const next = { ...prev }
        delete next[item.code]
        return next
      })
    }
  }

  const handleDeleteExercise = async (item: ExerciseItem) => {
    setDeletingCodes((prev) => ({ ...prev, [item.code]: true }))
    setError(null)
    try {
      await exerciseService.remove(item.code)
      const nextExercises = exercises.filter((row) => row.code !== item.code)
      setExercises(nextExercises)
      onExerciseCountChange?.(nextExercises.length)
      setConfirmDeleteCode(null)
      setActionFeedback(`Đã xóa bài ${item.code}.`)
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể xóa bài tập.',
      )
    } finally {
      setDeletingCodes((prev) => {
        const next = { ...prev }
        delete next[item.code]
        return next
      })
    }
  }

  const handleCreatedExercise = (created: ExerciseItem) => {
    const filtered = exercises.filter((item) => item.code !== created.code)
    const nextExercises = [created, ...filtered]
    setExercises(nextExercises)
    onExerciseCountChange?.(nextExercises.length)
    setTopics((prev) =>
      prev.includes(created.topic) ? prev : sortTopicsAsc([...prev, created.topic]),
    )
    setSources((prev) =>
      prev.includes(created.source)
        ? prev
        : [...prev, created.source].sort(compareNaturalAsc),
    )
    setExpandedTopics((prev) => ({ ...prev, [created.topic]: true }))
    setActionFeedback(`Đã thêm bài tập mới ${created.code} — ${created.title}.`)
  }

  const handleOpenDocEditor = (item: ExerciseItem) => {
    if (!user) {
      onOpenAuthModal()
      return
    }
    setDocModalExercise(item)
  }

  const handleDocSaved = (doc: ExerciseDoc) => {
    setExercises((prev) =>
      prev.map((row) =>
        row.code === doc.exerciseCode ? { ...row, docStatus: doc.status } : row,
      ),
    )
    notifyWorkspaceUpdated()
    setActionFeedback(
      doc.status === 'submitted'
        ? `Đã gửi bài làm ${doc.exerciseCode} cho Giáo viên xem.`
        : `Đã lưu nháp bài làm ${doc.exerciseCode}.`,
    )
  }

  const handleDocReviewed = useCallback(
    (doc: ExerciseDoc) => {
      if (doc.userId !== user?.id) return
      setExercises((prev) =>
        prev.map((row) =>
          row.code === doc.exerciseCode
            ? {
                ...row,
                docStatus: doc.status,
                done: doc.status === 'approved' ? true : row.done,
              }
            : row,
        ),
      )
      notifyWorkspaceUpdated()
    },
    [user?.id],
  )

  const toggleTopicAccordion = (topic: string) => {
    setExpandedTopics((prev) => {
      const currentlyOpen = hasActiveFilters
        ? prev[topic] !== false
        : Boolean(prev[topic])
      return { ...prev, [topic]: !currentlyOpen }
    })
  }

  const toggleSolutionDetails = (code: string) => {
    setExpandedSolutions((prev) => ({ ...prev, [code]: !prev[code] }))
  }

  const renderSolutionArea = (item: ExerciseItem, compact = false) => {
    const canView = teacher || item.solutionUnlocked || item.canViewSolution
    const isExpanded = Boolean(expandedSolutions[item.code])
    const isUnlocking = Boolean(unlockingCodes[item.code])
    const safePdfUrl = toSafeExternalUrl(item.pdfSolutionUrl)
    const hasIdea = Boolean(item.mainIdea?.trim())

    if (!canView) {
      return (
        <button
          type="button"
          className={`exercises-solution-lock${compact ? ' exercises-solution-lock--compact' : ''}`}
          disabled={isUnlocking}
          onClick={() => void handleRequestSolution(item)}
          title={user ? 'Mở khóa lời giải và ghi nhật ký cho Giáo viên' : 'Đăng nhập để xem lời giải'}
        >
          <Lock size={13} aria-hidden="true" />
          <span>{isUnlocking ? 'Đang mở…' : 'Xin xem lời giải'}</span>
        </button>
      )
    }

    return (
      <div className="exercises-solution-unlocked">
        <div className="exercises-solution-actions">
          {safePdfUrl ? (
            <a
              href={safePdfUrl}
              target="_blank"
              rel="noreferrer"
              className="exercises-pdf-link"
              title={item.pdfFileName || 'Mở PDF lời giải'}
            >
              <FileText size={13} aria-hidden="true" />
              <span>PDF lời giải</span>
            </a>
          ) : (
            <span className="exercises-solution-empty">
              <LockOpen size={12} aria-hidden="true" />
              <span>Chưa có PDF</span>
            </span>
          )}
          {hasIdea && (
            <button
              type="button"
              className={`exercises-idea-toggle${isExpanded ? ' exercises-idea-toggle--active' : ''}`}
              aria-expanded={isExpanded}
              onClick={() => toggleSolutionDetails(item.code)}
            >
              <Lightbulb size={13} aria-hidden="true" />
              <span>{isExpanded ? 'Ẩn ý tưởng' : 'Ý tưởng chính'}</span>
            </button>
          )}
        </div>
      </div>
    )
  }

  const renderDeleteControl = (item: ExerciseItem) => {
    if (!teacher) return null
    const isDeleting = Boolean(deletingCodes[item.code])
    const confirming = confirmDeleteCode === item.code

    if (confirming) {
      return (
        <div className="exercises-delete-confirm">
          <button
            type="button"
            className="exercises-delete-yes"
            disabled={isDeleting}
            onClick={() => void handleDeleteExercise(item)}
          >
            {isDeleting ? 'Đang xóa…' : 'Xác nhận'}
          </button>
          <button
            type="button"
            className="exercises-delete-no"
            disabled={isDeleting}
            onClick={() => setConfirmDeleteCode(null)}
          >
            Hủy
          </button>
        </div>
      )
    }

    return (
      <button
        type="button"
        className="exercises-delete-btn"
        aria-label={`Xóa bài ${item.code}`}
        title={`Xóa bài ${item.code}`}
        onClick={() => setConfirmDeleteCode(item.code)}
      >
        <Trash2 size={14} aria-hidden="true" />
      </button>
    )
  }

  const renderExerciseRow = (item: ExerciseItem, showTopic = false) => {
    const done = isExerciseDone(item)
    const isBusy = Boolean(busyDoneCodes[item.code])
    const canView = teacher || item.solutionUnlocked || item.canViewSolution
    const ideaExpanded = canView && Boolean(item.mainIdea?.trim()) && Boolean(expandedSolutions[item.code])

    return (
      <article
        key={item.code}
        className={`exercises-item${done ? ' exercises-item--done' : ''}`}
      >
        <div className="exercises-item-main">
          <button
            type="button"
            className={`exercises-check${done ? ' exercises-check--checked' : ''}`}
            aria-label={done ? `Đánh dấu chưa làm ${item.code}` : `Đánh dấu đã làm ${item.code}`}
            aria-pressed={done}
            disabled={isBusy}
            onClick={() => void handleToggleDone(item)}
          >
            {done && <Check size={13} strokeWidth={2.8} aria-hidden="true" />}
          </button>

          <div className="exercises-item-content">
            <div className="exercises-item-top">
              {(() => {
                const safeProblemUrl = toSafeExternalUrl(item.problemUrl)
                return safeProblemUrl ? (
                  <a
                    href={safeProblemUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="exercises-title exercises-title--link"
                    title={`Mở đề bài ${item.title}`}
                  >
                    <span>{item.title}</span>
                    <ExternalLink size={13} className="exercises-title-icon" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="exercises-title">{item.title}</span>
                )
              })()}
              {item.origin === 'custom' && (
                <span className="exercises-new-badge">
                  <Sparkles size={11} aria-hidden="true" />
                  <span>Mới</span>
                </span>
              )}
            </div>

            <div className="exercises-item-meta">
              {showTopic && <span className="exercises-topic-tag">{item.topic}</span>}
              {item.source && <span className="exercises-source-tag">{item.source}</span>}
              <span
                className={`exercises-difficulty exercises-difficulty--${difficultyTone(item.difficulty)}`}
              >
                {item.difficulty}
              </span>
            </div>
          </div>

          <div className="exercises-item-actions">
            <div className="exercises-doc-actions">
              {user && item.docStatus && (
                <span
                  className={`exercises-doc-status exercises-doc-status--${item.docStatus}`}
                >
                  {docStatusLabel(item.docStatus)}
                </span>
              )}
              <button
                type="button"
                className="exercises-doc-btn"
                onClick={() => handleOpenDocEditor(item)}
                title={
                  user
                    ? item.docStatus
                      ? 'Sửa lời giải (ý tưởng, độ phức tạp, code C++) của bạn'
                      : 'Ghi lời giải (ý tưởng, độ phức tạp, code C++) gửi Giáo viên'
                    : 'Đăng nhập để ghi lời giải'
                }
              >
                <FilePenLine size={13} aria-hidden="true" />
                <span>{user && item.docStatus ? 'Sửa lời giải' : 'Ghi lời giải'}</span>
              </button>
            </div>
            {renderSolutionArea(item)}
            {renderDeleteControl(item)}
          </div>
        </div>

        <AnimatePresence initial={false}>
          {ideaExpanded && (
            <motion.div
              className="exercises-idea-panel"
              initial={isReducedMotion ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={isReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: isReducedMotion ? 0.08 : 0.18 }}
            >
              <div className="exercises-idea-inner">
                <div className="exercises-idea-label">
                  <Lightbulb size={13} aria-hidden="true" />
                  <span>Ý tưởng chính</span>
                </div>
                <p>{item.mainIdea}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </article>
    )
  }

  return (
    <section className="exercises-page" aria-labelledby="exercises-page-title">
      <header className="page-heading exercises-header">
        <div>
          <h1 id="exercises-page-title">Bài tập</h1>
          <p className="page-description">
            Kho bài tập luyện thi theo chủ đề, theo dõi tiến độ làm bài và mở khóa lời giải.
          </p>
        </div>

        <div className="exercises-header-actions">
          {teacher && (
            <>
              <button
                type="button"
                className="button button--secondary exercises-refresh-btn"
                disabled={refreshing || loading}
                onClick={() => void loadExercises(true)}
              >
                <RefreshCw
                  size={15}
                  className={refreshing ? 'exercises-spin' : undefined}
                  aria-hidden="true"
                />
                <span>{refreshing ? 'Đang đồng bộ…' : 'Làm mới từ Sheet'}</span>
              </button>
              <button
                type="button"
                className="button button--primary"
                onClick={() => setAddModalOpen(true)}
              >
                <Plus size={16} aria-hidden="true" />
                <span>Thêm bài tập</span>
              </button>
            </>
          )}
        </div>
      </header>

      {teacher && (
        <div className="exercises-tabs" role="tablist" aria-label="Quản lý bài tập">
          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === 'list'}
            className={`exercises-tab${effectiveTab === 'list' ? ' exercises-tab--active' : ''}`}
            onClick={() => handleSwitchTab('list')}
          >
            <ListChecks size={15} aria-hidden="true" />
            <span>Danh sách bài</span>
            <span className="exercises-tab-count">{totalCount}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === 'docs'}
            className={`exercises-tab${effectiveTab === 'docs' ? ' exercises-tab--active' : ''}`}
            onClick={() => handleSwitchTab('docs')}
          >
            <ClipboardCheck size={15} aria-hidden="true" />
            <span>Bài làm học sinh</span>
            {pendingDocsCount > 0 && (
              <span className="exercises-tab-count exercises-doc-tab-pending">
                {pendingDocsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === 'logs'}
            className={`exercises-tab${effectiveTab === 'logs' ? ' exercises-tab--active' : ''}`}
            onClick={() => handleSwitchTab('logs')}
          >
            <History size={15} aria-hidden="true" />
            <span>Nhật ký xem lời giải</span>
          </button>
        </div>
      )}

      {error && (
        <div className="exercises-alert exercises-alert--error" role="alert">
          <span>{error}</span>
          <div className="exercises-alert-actions">
            <button
              type="button"
              className="exercises-alert-dismiss"
              disabled={loading || refreshing}
              onClick={() => void loadExercises(false)}
            >
              Thử lại
            </button>
            <button
              type="button"
              className="exercises-alert-dismiss"
              onClick={() => setError(null)}
            >
              Đóng
            </button>
          </div>
        </div>
      )}

      {actionFeedback && (
        <div className="exercises-alert exercises-alert--success" role="status">
          <span>{actionFeedback}</span>
          <button
            type="button"
            className="exercises-alert-dismiss"
            onClick={() => setActionFeedback(null)}
          >
            Đóng
          </button>
        </div>
      )}

      {effectiveTab === 'list' ? (
        <>
          <div className="exercises-progress-card">
            <GlassOptic tone={theme} blur={20} liquid />
            <div className="exercises-progress-head">
              <div className="exercises-progress-stats">
                <span className="exercises-progress-label">Tiến độ hoàn thành</span>
                <strong className="exercises-progress-value">
                  Đã làm {doneCount} / {totalCount} bài
                </strong>
                {!user && (
                  <span className="exercises-guest-note">
                    Lưu tạm trên trình duyệt ·{' '}
                    <button
                      type="button"
                      className="exercises-inline-link"
                      onClick={onOpenAuthModal}
                    >
                      Đăng nhập để đồng bộ
                    </button>
                  </span>
                )}
              </div>
              <div className="exercises-progress-right">
                <span className="exercises-progress-pct">{progressPercent}%</span>
                {syncedAt && (
                  <span className="exercises-sync-time">
                    <Clock size={12} aria-hidden="true" />
                    <span>Cập nhật {formatViTimestamp(syncedAt)}</span>
                  </span>
                )}
              </div>
            </div>
            <div
              className="exercises-progress-track"
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <motion.div
                className="exercises-progress-fill"
                initial={false}
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: isReducedMotion ? 0.1 : 0.45, ease: 'easeOut' }}
              />
            </div>
          </div>

          <div className="exercises-toolbar">
            <GlassOptic tone={theme} blur={18} />
            <div className="exercises-toolbar-row">
              <label className="exercises-search">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Tìm tên bài, chủ đề hoặc nguồn…"
                  value={searchQuery}
                  onChange={(event) => handleSearchChange(event.target.value)}
                />
              </label>

              <select
                className="exercises-select"
                aria-label="Lọc theo chủ đề"
                value={selectedTopic}
                onChange={(event) => handleSelectTopic(event.target.value)}
              >
                <option value="all">Tất cả chủ đề</option>
                {topics.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>

              <select
                className="exercises-select"
                aria-label="Lọc theo nguồn"
                value={selectedSource}
                onChange={(event) => setSelectedSource(event.target.value)}
              >
                <option value="all">Tất cả nguồn</option>
                {sources.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>

              <select
                className="exercises-select"
                aria-label="Lọc theo trạng thái"
                value={selectedStatus}
                onChange={(event) => {
                  const nextStatus = event.target.value as StatusFilter
                  setSelectedStatus(nextStatus)
                  onRouteParamsChange?.({
                    tab: effectiveTab,
                    topic: selectedTopic,
                    q: searchQuery,
                    status: nextStatus,
                  })
                }}
              >
                <option value="all">Mọi trạng thái</option>
                <option value="todo">Chưa làm</option>
                <option value="done">Đã làm</option>
                <option value="doc_approved">Lời giải đã duyệt</option>
                <option value="doc_pending">Chờ duyệt / Cần sửa</option>
              </select>
            </div>

            <div className="exercises-toolbar-row exercises-toolbar-row--secondary">
              <div className="exercises-filter-pills" role="group" aria-label="Lọc theo độ khó">
                {DIFFICULTY_OPTIONS.map((option) => {
                  const active = selectedDifficulty === option.value
                  const tone =
                    option.value === 'all' ? 'all' : difficultyTone(option.value)
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      className={`exercises-filter-pill exercises-filter-pill--${tone}${active ? ' exercises-filter-pill--active' : ''}`}
                      onClick={() => setSelectedDifficulty(option.value)}
                    >
                      {option.label}
                    </button>
                  )
                })}
              </div>

              <div className="exercises-toolbar-right">
                <span className="exercises-result-count">
                  {filteredExercises.length} kết quả
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    className="exercises-reset-btn"
                    onClick={handleResetFilters}
                  >
                    Đặt lại
                  </button>
                )}
                <div className="exercises-view-toggle" role="group" aria-label="Chế độ hiển thị">
                  <button
                    type="button"
                    aria-pressed={viewMode === 'topic'}
                    className={`exercises-view-btn${viewMode === 'topic' ? ' exercises-view-btn--active' : ''}`}
                    onClick={() => setViewMode('topic')}
                  >
                    <BookOpen size={14} aria-hidden="true" />
                    <span>Theo chủ đề</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewMode === 'table'}
                    className={`exercises-view-btn${viewMode === 'table' ? ' exercises-view-btn--active' : ''}`}
                    onClick={() => setViewMode('table')}
                  >
                    <LayoutList size={14} aria-hidden="true" />
                    <span>Bảng phẳng</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {loading ? (
            <div className="exercises-empty-card">
              <GlassOptic tone={theme} blur={18} />
              <RefreshCw size={22} className="exercises-spin" aria-hidden="true" />
              <p>Đang tải danh sách bài tập…</p>
            </div>
          ) : error && exercises.length === 0 ? (
            <div className="exercises-empty-card">
              <GlassOptic tone={theme} blur={18} />
              <RefreshCw size={24} aria-hidden="true" />
              <h3>Không thể tải danh sách bài tập</h3>
              <p>{error}</p>
              <button
                type="button"
                className="button button--secondary"
                disabled={loading || refreshing}
                onClick={() => void loadExercises(false)}
              >
                Thử lại
              </button>
            </div>
          ) : filteredExercises.length === 0 ? (
            <div className="exercises-empty-card">
              <GlassOptic tone={theme} blur={18} />
              <Search size={24} aria-hidden="true" />
              <h3>Không tìm thấy bài tập phù hợp</h3>
              <p>Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc.</p>
              {hasActiveFilters && (
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={handleResetFilters}
                >
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          ) : viewMode === 'topic' ? (
            <div className="exercises-groups">
              {groupedByTopic.map(({ topic, items, doneInTopic }) => {
                const isReordering = canReorderTopics && reorderingTopic === topic
                const isOpen = isReordering
                  ? true
                  : hasActiveFilters
                    ? expandedTopics[topic] !== false
                    : Boolean(expandedTopics[topic])
                const groupPct =
                  items.length > 0 ? Math.round((doneInTopic / items.length) * 100) : 0
                const hasCustomOrder = items.some(
                  (item) => typeof item.topicOrder === 'number',
                )
                const draftItems = isReordering
                  ? reorderDraftCodes
                      .map((code) => items.find((item) => item.code === code))
                      .filter((item): item is ExerciseItem => Boolean(item))
                  : []
                return (
                  <section key={topic} className="exercises-group">
                    <GlassOptic tone={theme} blur={18} />
                    <div
                      className={`exercises-group-header${groupPct >= 100 ? ' exercises-group-header--complete' : ''}`}
                    >
                      {groupPct > 0 && (
                        <span
                          className={`exercises-group-water${groupPct >= 100 ? ' exercises-group-water--complete' : ''}`}
                          style={{ width: `${groupPct}%` }}
                          aria-hidden="true"
                        >
                          <span className="exercises-group-water-surface" />
                          {groupPct < 100 && (
                            <span className="exercises-group-water-wave" />
                          )}
                          <span className="exercises-group-bubble exercises-group-bubble--1" />
                          <span className="exercises-group-bubble exercises-group-bubble--2" />
                          <span className="exercises-group-bubble exercises-group-bubble--3" />
                          <span className="exercises-group-bubble exercises-group-bubble--4" />
                          <span className="exercises-group-bubble exercises-group-bubble--5" />
                          <span className="exercises-group-bubble exercises-group-bubble--6" />
                        </span>
                      )}
                      <button
                        type="button"
                        className="exercises-group-toggle"
                        aria-expanded={isOpen}
                        onClick={() => toggleTopicAccordion(topic)}
                      >
                        <span className="exercises-group-chevron" aria-hidden="true">
                          {isOpen ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                        </span>
                        <span className="exercises-group-title">{topic}</span>
                        <span className="exercises-group-meta">
                          <span className="exercises-group-count">
                            {doneInTopic}/{items.length} bài · {groupPct}%
                          </span>
                        </span>
                      </button>

                      {canReorderTopics && (items.length > 1 || hasCustomOrder) && (
                        <button
                          type="button"
                          className={`exercises-reorder-trigger${isReordering ? ' exercises-reorder-trigger--active' : ''}`}
                          aria-pressed={isReordering}
                          title={
                            isReordering
                              ? 'Đóng chế độ sắp xếp'
                              : `Sắp xếp thứ tự bài trong chủ đề ${topic}`
                          }
                          onClick={() => handleStartReorder(topic, items)}
                        >
                          <ArrowUpDown size={13} aria-hidden="true" />
                          <span>{isReordering ? 'Đang sắp xếp' : 'Sắp xếp'}</span>
                        </button>
                      )}
                    </div>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          className="exercises-group-body"
                          initial={isReducedMotion ? false : { opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={isReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                          transition={{ duration: isReducedMotion ? 0.08 : 0.2 }}
                        >
                          {isReordering ? (
                            <div className="exercises-reorder-panel">
                              <div className="exercises-reorder-bar">
                                <span className="exercises-reorder-hint">
                                  Kéo thả hoặc dùng mũi tên để đổi thứ tự bài trong chủ đề.
                                </span>
                                <div className="exercises-reorder-actions">
                                  {hasCustomOrder && (
                                    <button
                                      type="button"
                                      className="exercises-reorder-reset"
                                      disabled={savingOrder}
                                      onClick={() => void handleResetTopicOrder(topic)}
                                    >
                                      <RotateCcw size={13} aria-hidden="true" />
                                      <span>Đặt lại mặc định</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="exercises-reorder-cancel"
                                    disabled={savingOrder}
                                    onClick={handleCancelReorder}
                                  >
                                    Hủy
                                  </button>
                                  <button
                                    type="button"
                                    className="button button--primary exercises-reorder-save"
                                    disabled={savingOrder}
                                    onClick={() => void handleSaveTopicOrder(topic)}
                                  >
                                    {savingOrder ? 'Đang lưu…' : 'Lưu thứ tự'}
                                  </button>
                                </div>
                              </div>

                              <div className="exercises-reorder-list">
                                {draftItems.map((item, idx) => {
                                  const isDragging = draggedCode === item.code
                                  const isDragOver =
                                    dragOverCode === item.code && draggedCode !== item.code
                                  return (
                                    <div
                                      key={item.code}
                                      draggable={!savingOrder}
                                      onDragStart={(event) => {
                                        setDraggedCode(item.code)
                                        event.dataTransfer.effectAllowed = 'move'
                                        event.dataTransfer.setData('text/plain', item.code)
                                      }}
                                      onDragOver={(event) => {
                                        event.preventDefault()
                                        event.dataTransfer.dropEffect = 'move'
                                        if (dragOverCode !== item.code) {
                                          setDragOverCode(item.code)
                                        }
                                      }}
                                      onDragLeave={() => {
                                        if (dragOverCode === item.code) {
                                          setDragOverCode(null)
                                        }
                                      }}
                                      onDrop={(event) => {
                                        event.preventDefault()
                                        const fromCode =
                                          draggedCode ||
                                          event.dataTransfer.getData('text/plain')
                                        const fromIdx = reorderDraftCodes.indexOf(fromCode)
                                        if (fromIdx !== -1 && fromIdx !== idx) {
                                          handleMoveDraftItem(fromIdx, idx)
                                        }
                                        setDraggedCode(null)
                                        setDragOverCode(null)
                                      }}
                                      onDragEnd={() => {
                                        setDraggedCode(null)
                                        setDragOverCode(null)
                                      }}
                                      className={`exercises-reorder-row${isDragging ? ' exercises-reorder-row--dragging' : ''}${isDragOver ? ' exercises-reorder-row--over' : ''}`}
                                    >
                                      <span
                                        className="exercises-reorder-grip"
                                        aria-hidden="true"
                                      >
                                        <GripVertical size={15} />
                                      </span>
                                      <span className="exercises-reorder-index">
                                        {idx + 1}
                                      </span>
                                      <div className="exercises-reorder-info">
                                        <span className="exercises-reorder-title">
                                          {item.title}
                                        </span>
                                        <div className="exercises-item-meta">
                                          <span className="exercises-code">{item.code}</span>
                                          {item.source && (
                                            <span className="exercises-source-tag">
                                              {item.source}
                                            </span>
                                          )}
                                          <span
                                            className={`exercises-difficulty exercises-difficulty--${difficultyTone(item.difficulty)}`}
                                          >
                                            {item.difficulty}
                                          </span>
                                        </div>
                                      </div>
                                      <div className="exercises-reorder-arrows">
                                        <button
                                          type="button"
                                          className="exercises-reorder-arrow"
                                          disabled={savingOrder || idx === 0}
                                          aria-label={`Di chuyển bài ${item.code} lên`}
                                          title="Di chuyển lên"
                                          onClick={() => handleMoveDraftItem(idx, idx - 1)}
                                        >
                                          <ArrowUp size={14} aria-hidden="true" />
                                        </button>
                                        <button
                                          type="button"
                                          className="exercises-reorder-arrow"
                                          disabled={
                                            savingOrder || idx === draftItems.length - 1
                                          }
                                          aria-label={`Di chuyển bài ${item.code} xuống`}
                                          title="Di chuyển xuống"
                                          onClick={() => handleMoveDraftItem(idx, idx + 1)}
                                        >
                                          <ArrowDown size={14} aria-hidden="true" />
                                        </button>
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          ) : (
                            items.map((item) => renderExerciseRow(item, false))
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </section>
                )
              })}
            </div>
          ) : (
            <div className="exercises-table-card">
              <GlassOptic tone={theme} blur={18} />
              <div className="exercises-table-list">
                {filteredExercises.map((item) => renderExerciseRow(item, true))}
              </div>
            </div>
          )}
        </>
      ) : effectiveTab === 'docs' ? (
        <TeacherDocsPanel
          theme={theme}
          exercises={exercises}
          initialQuery={searchQuery}
          onPendingCountChange={setPendingDocsCount}
          onDocReviewed={handleDocReviewed}
        />
      ) : (
        <section className="exercises-logs-card">
          <GlassOptic tone={theme} blur={20} />
          <div className="exercises-logs-head">
            <div>
              <h2>Nhật ký xem lời giải</h2>
              <p>Ghi nhận học sinh đã mở khóa PDF lời giải hoặc ý tưởng chính.</p>
            </div>
            <button
              type="button"
              className="button button--secondary"
              disabled={loadingLogs}
              onClick={() => void loadUnlockLogs()}
            >
              <RefreshCw
                size={14}
                className={loadingLogs ? 'exercises-spin' : undefined}
                aria-hidden="true"
              />
              <span>Tải lại</span>
            </button>
          </div>

          {logsError && (
            <p className="auth-error" role="alert">
              {logsError}
            </p>
          )}

          {loadingLogs ? (
            <p className="exercises-logs-empty">Đang tải nhật ký…</p>
          ) : logs.length === 0 ? (
            <div className="exercises-logs-empty">
              <History size={22} aria-hidden="true" />
              <p>Chưa có học sinh nào mở khóa lời giải.</p>
            </div>
          ) : (
            <div className="exercises-logs-table-wrap">
              <table className="exercises-logs-table">
                <thead>
                  <tr>
                    <th>Học sinh</th>
                    <th>Email</th>
                    <th>Bài tập</th>
                    <th>Thời gian mở</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((entry) => (
                    <tr key={entry.id}>
                      <td>
                        <div className="exercises-log-user">
                          <span className="exercises-log-avatar" aria-hidden="true">
                            {getInitials(entry.userName)}
                          </span>
                          <strong>{entry.userName}</strong>
                        </div>
                      </td>
                      <td className="exercises-log-email">{entry.userEmail}</td>
                      <td>
                        <div className="exercises-log-exercise">
                          <span className="exercises-code">{entry.exerciseCode}</span>
                          <span>{entry.exerciseTitle}</span>
                        </div>
                      </td>
                      <td className="exercises-log-time">
                        {formatViTimestamp(entry.unlockedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <ExerciseAddModal
        open={addModalOpen}
        theme={theme}
        existingTopics={topics}
        existingSources={sources}
        onClose={() => setAddModalOpen(false)}
        onCreated={handleCreatedExercise}
      />

      <ExerciseDocModal
        open={docModalExercise !== null}
        theme={theme}
        exercise={docModalExercise}
        onClose={() => setDocModalExercise(null)}
        onSaved={handleDocSaved}
      />
    </section>
  )
}
