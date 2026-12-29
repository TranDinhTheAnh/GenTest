import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  Activity,
  ArrowRight,
  BookOpen,
  Box,
  Clock,
  Code2,
  FileText,
  History,
  LayoutDashboard,
  ListChecks,
  Loader2,
  Moon,
  Search,
  Sun,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  addRecentSearch,
  clearRecentSearches,
  getRecentSearches,
  removeRecentSearch,
  scoreSearchMatch,
  splitHighlightSegments,
} from '../lib/search'
import { type ExercisesTab, type Page } from '../lib/router'
import { visualizerMeta } from '../lib/visualizer/meta'
import {
  activityStore,
  type ActivityTool,
  type LocalActivity,
} from '../services/activityStore'
import { type AuthUser } from '../services/authService'
import {
  exerciseService,
  type ExerciseDoc,
  type ExerciseItem,
} from '../services/exerciseService'
import './GlobalSearch.css'

type Theme = 'dark' | 'light'

export interface GlobalSearchProps {
  theme: Theme
  user: AuthUser | null
  onNavigate: (
    page: Page,
    options?: {
      replace?: boolean
      tab?: ExercisesTab | null
      topic?: string | null
      q?: string | null
      algo?: string | null
    },
  ) => void
  onToggleTheme: () => void
  onOpenAuthModal?: () => void
}

interface SearchOption {
  id: string
  group: string
  title: string
  subtitle?: string
  meta?: string
  Icon: LucideIcon
  highlightQuery?: boolean
  kind: 'recent' | 'action' | 'exercise' | 'algorithm' | 'doc' | 'activity'
  recentValue?: string
  onSelect: () => void
}

interface ResultGroup {
  id: string
  label: string
  totalCount: number
  items: SearchOption[]
  seeAllLabel?: string
  onSeeAll?: () => void
}

const MAX_GROUP_ITEMS = 4
const MAX_EXERCISE_ITEMS = 5

const DOC_STATUS_LABEL: Record<ExerciseDoc['status'], string> = {
  draft: 'Nháp',
  submitted: 'Chờ duyệt',
  approved: 'Đã duyệt',
  needs_revision: 'Cần sửa',
}

function activityToolToPage(tool: ActivityTool): Page {
  if (tool === 'projects') return 'exercises'
  return tool
}

function activityToolLabel(tool: ActivityTool): string {
  switch (tool) {
    case 'projects':
      return 'Bài tập'
    case 'solver':
      return 'Giải bài'
    case 'review':
      return 'Tìm lỗi'
    case 'visualizer':
      return 'Mô phỏng 3D'
  }
}

function HighlightedText({
  text,
  query,
}: {
  text: string
  query: string
}): ReactNode {
  if (!query.trim()) return text
  const segments = splitHighlightSegments(text, query)
  return segments.map((segment, index) =>
    segment.match ? (
      <mark key={index} className="gs-mark">
        {segment.text}
      </mark>
    ) : (
      <span key={index}>{segment.text}</span>
    ),
  )
}

function formatShortTime(iso: string): string {
  const ts = Date.parse(iso)
  if (Number.isNaN(ts)) return ''
  const diffMin = Math.floor((Date.now() - ts) / 60000)
  if (diffMin < 1) return 'Vừa xong'
  if (diffMin < 60) return `${diffMin}p`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour}g`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 7) return `${diffDay}n`
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(ts))
}

export function GlobalSearch({
  theme,
  user,
  onNavigate,
  onToggleTheme,
}: GlobalSearchProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [recents, setRecents] = useState<string[]>(() => getRecentSearches())
  const [activities, setActivities] = useState<LocalActivity[]>([])
  const [exerciseCache, setExerciseCache] = useState<{
    key: string
    items: ExerciseItem[]
  }>({ key: '', items: [] })
  const [teacherDocCache, setTeacherDocCache] = useState<{
    key: string
    items: ExerciseDoc[]
  }>({ key: '', items: [] })
  const [loadingRemote, setLoadingRemote] = useState(false)

  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const loadedUserKeyRef = useRef<string | null>(null)
  const docsLoadedForRef = useRef<string | null>(null)
  const inFlightKeyRef = useRef<string | null>(null)
  const requestIdRef = useRef(0)
  const latestUserKeyRef = useRef('')
  const listboxId = useId()

  const isTeacher = user?.role === 'teacher'
  const userCacheKey = `${user?.id ?? 'guest'}:${user?.role ?? 'guest'}`

  const exercises = useMemo(
    () => (exerciseCache.key === userCacheKey ? exerciseCache.items : []),
    [exerciseCache, userCacheKey],
  )
  const teacherDocs = useMemo(
    () =>
      isTeacher && teacherDocCache.key === userCacheKey
        ? teacherDocCache.items
        : [],
    [isTeacher, teacherDocCache, userCacheKey],
  )

  useEffect(() => {
    latestUserKeyRef.current = userCacheKey
  }, [userCacheKey])

  const refreshLocalData = useCallback(() => {
    setRecents(getRecentSearches())
    setActivities(activityStore.list())
  }, [])

  const ensureRemoteDataLoaded = useCallback(async () => {
    const targetKey = userCacheKey
    const targetIsTeacher = isTeacher
    const needExercises = loadedUserKeyRef.current !== targetKey
    const needDocs = targetIsTeacher && docsLoadedForRef.current !== targetKey
    if (!needExercises && !needDocs) return
    if (inFlightKeyRef.current === targetKey) return

    const reqId = ++requestIdRef.current
    inFlightKeyRef.current = targetKey
    setLoadingRemote(true)
    try {
      const tasks: Promise<void>[] = []
      if (needExercises) {
        tasks.push(
          exerciseService
            .list()
            .then((res) => {
              if (
                requestIdRef.current !== reqId ||
                latestUserKeyRef.current !== targetKey
              ) {
                return
              }
              loadedUserKeyRef.current = targetKey
              setExerciseCache({ key: targetKey, items: res.exercises ?? [] })
            })
            .catch(() => {
              // Fail quietly; user can still search local items and retry on next open.
            }),
        )
      }
      if (needDocs) {
        tasks.push(
          exerciseService
            .listDocs()
            .then((docs) => {
              if (
                requestIdRef.current !== reqId ||
                latestUserKeyRef.current !== targetKey
              ) {
                return
              }
              docsLoadedForRef.current = targetKey
              setTeacherDocCache({ key: targetKey, items: docs ?? [] })
            })
            .catch(() => {
              // Fail quietly.
            }),
        )
      }
      await Promise.all(tasks)
    } finally {
      if (requestIdRef.current === reqId) {
        inFlightKeyRef.current = null
        setLoadingRemote(false)
      }
    }
  }, [isTeacher, userCacheKey])

  // Re-fetch when user or role changes while dropdown is already open
  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      void ensureRemoteDataLoaded()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [open, userCacheKey, isTeacher, ensureRemoteDataLoaded])

  const openSearch = useCallback(() => {
    setOpen(true)
    setActiveIndex(0)
    refreshLocalData()
    void ensureRemoteDataLoaded()
  }, [ensureRemoteDataLoaded, refreshLocalData])

  const closeSearch = useCallback(() => {
    setOpen(false)
  }, [])

  // Keyboard shortcut: Ctrl+K / Cmd+K focuses & opens
  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        !event.altKey &&
        event.key.toLowerCase() === 'k'
      ) {
        const target = event.target as Element | null
        if (target?.closest('.monaco-editor')) return
        if (document.querySelector('[aria-modal="true"]')) return
        event.preventDefault()
        inputRef.current?.focus()
        openSearch()
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [openSearch])

  // Close when clicking/tapping outside
  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  const recordAndClose = useCallback((rawQuery: string, action: () => void) => {
    const trimmed = rawQuery.trim()
    if (trimmed) {
      setRecents(addRecentSearch(trimmed))
    }
    setOpen(false)
    action()
  }, [])

  const quickActions = useMemo(
    () => [
      {
        id: 'nav-overview',
        title: 'Tổng quan',
        subtitle: 'Bảng điều khiển học tập & thống kê',
        keywords: 'trang chu dashboard home thong ke',
        Icon: LayoutDashboard,
        run: () => onNavigate('overview'),
      },
      {
        id: 'nav-exercises',
        title: 'Bài tập',
        subtitle: 'Danh sách bài luyện tập & nộp bài',
        keywords: 'bai tap luyen tap nop bai exercises',
        Icon: ListChecks,
        run: () => onNavigate('exercises'),
      },
      {
        id: 'nav-solver',
        title: 'Giải bài',
        subtitle: 'Phân tích & gợi ý lời giải thuật toán',
        keywords: 'giai bai solver loi giai phan tich',
        Icon: BookOpen,
        run: () => onNavigate('solver'),
      },
      {
        id: 'nav-review',
        title: 'Tìm lỗi',
        subtitle: 'Kiểm tra mã nguồn & phát hiện bug',
        keywords: 'tim loi debug review kiem tra code bug',
        Icon: Code2,
        run: () => onNavigate('review'),
      },
      {
        id: 'nav-visualizer',
        title: 'Mô phỏng 3D',
        subtitle: 'Trực quan hóa thuật toán từng bước',
        keywords: 'mo phong 3d visualizer truc quan thuat toan',
        Icon: Box,
        run: () => onNavigate('visualizer'),
      },
      {
        id: 'nav-account',
        title: 'Tài khoản',
        subtitle: 'Hồ sơ cá nhân & cài đặt bảo mật',
        keywords: 'tai khoan ho so profile account cai dat',
        Icon: UserRound,
        run: () => onNavigate('account'),
      },
      {
        id: 'action-theme',
        title:
          theme === 'dark'
            ? 'Đổi sang giao diện sáng'
            : 'Đổi sang giao diện tối',
        subtitle: 'Chuyển đổi chế độ màu sắc Sáng / Tối',
        keywords: 'doi giao dien sang toi theme dark light',
        Icon: theme === 'dark' ? Sun : Moon,
        run: () => onToggleTheme(),
      },
    ],
    [onNavigate, onToggleTheme, theme],
  )

  const trimmedQuery = query.trim()

  const groups = useMemo<ResultGroup[]>(() => {
    if (!trimmedQuery) {
      const next: ResultGroup[] = []
      if (recents.length > 0) {
        next.push({
          id: 'recent',
          label: 'Tìm kiếm gần đây',
          totalCount: recents.length,
          items: recents.map((term, idx) => ({
            id: `recent-${idx}-${term}`,
            group: 'recent',
            title: term,
            Icon: History,
            kind: 'recent',
            recentValue: term,
            onSelect: () => {
              setQuery(term)
              setActiveIndex(0)
              inputRef.current?.focus()
            },
          })),
        })
      }
      next.push({
        id: 'quick',
        label: 'Lối tắt nhanh',
        totalCount: quickActions.length,
        items: quickActions.map((act) => ({
          id: act.id,
          group: 'quick',
          title: act.title,
          subtitle: act.subtitle,
          Icon: act.Icon,
          kind: 'action',
          onSelect: () => {
            setOpen(false)
            act.run()
          },
        })),
      })
      return next
    }

    const next: ResultGroup[] = []

    // 1. Quick navigation & actions
    const matchedActions = quickActions
      .map((act) => ({
        act,
        score: scoreSearchMatch(trimmedQuery, [
          { text: act.title, weight: 4 },
          { text: act.subtitle, weight: 2 },
          { text: act.keywords, weight: 2 },
        ]),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)

    if (matchedActions.length > 0) {
      next.push({
        id: 'actions',
        label: 'Điều hướng & Thao tác',
        totalCount: matchedActions.length,
        items: matchedActions.slice(0, MAX_GROUP_ITEMS).map(({ act }) => ({
          id: act.id,
          group: 'actions',
          title: act.title,
          subtitle: act.subtitle,
          Icon: act.Icon,
          highlightQuery: true,
          kind: 'action',
          onSelect: () => recordAndClose(trimmedQuery, act.run),
        })),
      })
    }

    // 2. Exercises
    const matchedExercises = exercises
      .map((ex) => ({
        ex,
        score: scoreSearchMatch(trimmedQuery, [
          { text: ex.code, weight: 5 },
          { text: ex.title, weight: 4 },
          { text: ex.topic, weight: 2 },
          { text: ex.source, weight: 1.5 },
          { text: ex.mainIdea ?? '', weight: 1 },
        ]),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)

    if (matchedExercises.length > 0) {
      next.push({
        id: 'exercises',
        label: 'Bài tập',
        totalCount: matchedExercises.length,
        seeAllLabel: 'Xem tất cả',
        onSeeAll: () =>
          recordAndClose(trimmedQuery, () =>
            onNavigate('exercises', {
              q: trimmedQuery,
              tab: 'list',
              topic: 'all',
            }),
          ),
        items: matchedExercises.slice(0, MAX_EXERCISE_ITEMS).map(({ ex }) => ({
          id: `ex-${ex.code}`,
          group: 'exercises',
          title: ex.title,
          subtitle: [ex.code, ex.topic, ex.difficulty].filter(Boolean).join(' · '),
          meta: ex.done ? 'Đã xong' : undefined,
          Icon: ListChecks,
          highlightQuery: true,
          kind: 'exercise',
          onSelect: () =>
            recordAndClose(trimmedQuery, () =>
              onNavigate('exercises', {
                q: ex.code || ex.title,
                tab: 'list',
                topic: 'all',
              }),
            ),
        })),
      })
    }

    // 3. 3D Algorithms
    const matchedAlgos = visualizerMeta
      .map((algo) => ({
        algo,
        score: scoreSearchMatch(trimmedQuery, [
          { text: algo.title, weight: 4 },
          { text: algo.id, weight: 3 },
          { text: algo.topic, weight: 2.5 },
          { text: algo.group, weight: 2 },
          { text: algo.tags.join(' '), weight: 2.5 },
          { text: algo.summary, weight: 1 },
        ]),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)

    if (matchedAlgos.length > 0) {
      next.push({
        id: 'algorithms',
        label: 'Thuật toán 3D',
        totalCount: matchedAlgos.length,
        seeAllLabel: 'Xem tất cả',
        onSeeAll: () =>
          recordAndClose(trimmedQuery, () => onNavigate('visualizer')),
        items: matchedAlgos.slice(0, MAX_GROUP_ITEMS).map(({ algo }) => ({
          id: `algo-${algo.id}`,
          group: 'algorithms',
          title: algo.title,
          subtitle: [algo.topic, algo.level].filter(Boolean).join(' · '),
          meta: algo.timeComplexity,
          Icon: Box,
          highlightQuery: true,
          kind: 'algorithm',
          onSelect: () =>
            recordAndClose(trimmedQuery, () =>
              onNavigate('visualizer', { algo: algo.id }),
            ),
        })),
      })
    }

    // 4. Teacher Docs & Students (teacher role ONLY)
    if (isTeacher && teacherDocs.length > 0) {
      const matchedDocs = teacherDocs
        .map((doc) => ({
          doc,
          score: scoreSearchMatch(trimmedQuery, [
            { text: doc.exerciseCode, weight: 5 },
            { text: doc.exerciseTitle, weight: 4 },
            { text: doc.userName, weight: 3.5 },
            { text: doc.userEmail, weight: 2.5 },
            { text: DOC_STATUS_LABEL[doc.status] ?? doc.status, weight: 1.5 },
          ]),
        }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score)

      if (matchedDocs.length > 0) {
        next.push({
          id: 'docs',
          label: 'Bài nộp & Học sinh',
          totalCount: matchedDocs.length,
          seeAllLabel: 'Xem tất cả',
          onSeeAll: () =>
            recordAndClose(trimmedQuery, () =>
              onNavigate('exercises', { tab: 'docs', q: trimmedQuery }),
            ),
          items: matchedDocs.slice(0, MAX_GROUP_ITEMS).map(({ doc }) => ({
            id: `doc-${doc.id}`,
            group: 'docs',
            title: `${doc.userName} — ${doc.exerciseCode}`,
            subtitle: doc.exerciseTitle,
            meta: DOC_STATUS_LABEL[doc.status] ?? doc.status,
            Icon: FileText,
            highlightQuery: true,
            kind: 'doc',
            onSelect: () =>
              recordAndClose(trimmedQuery, () =>
                onNavigate('exercises', {
                  tab: 'docs',
                  q: doc.exerciseCode || doc.userName || trimmedQuery,
                }),
              ),
          })),
        })
      }
    }

    // 5. Recent activities
    const matchedActivities = activities
      .map((act) => ({
        act,
        score: scoreSearchMatch(trimmedQuery, [
          { text: act.title, weight: 4 },
          { text: act.detail, weight: 2.5 },
          { text: act.projectName ?? '', weight: 2 },
          { text: activityToolLabel(act.tool), weight: 1.5 },
        ]),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)

    if (matchedActivities.length > 0) {
      next.push({
        id: 'activities',
        label: 'Hoạt động gần đây',
        totalCount: matchedActivities.length,
        items: matchedActivities.slice(0, MAX_GROUP_ITEMS).map(({ act }) => ({
          id: `act-${act.id}`,
          group: 'activities',
          title: act.title,
          subtitle: `${activityToolLabel(act.tool)} · ${act.detail}`,
          meta: formatShortTime(act.createdAt),
          Icon: Activity,
          highlightQuery: true,
          kind: 'activity',
          onSelect: () =>
            recordAndClose(trimmedQuery, () =>
              onNavigate(activityToolToPage(act.tool)),
            ),
        })),
      })
    }

    return next
  }, [
    activities,
    exercises,
    isTeacher,
    onNavigate,
    quickActions,
    recents,
    recordAndClose,
    teacherDocs,
    trimmedQuery,
  ])

  const flatItems = useMemo(
    () => groups.flatMap((group) => group.items),
    [groups],
  )

  const safeActiveIndex = flatItems.length
    ? Math.min(activeIndex, flatItems.length - 1)
    : 0

  // Keep active option visible during arrow navigation
  useEffect(() => {
    if (!open || !listRef.current) return
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-gs-index="${safeActiveIndex}"]`,
    )
    activeEl?.scrollIntoView({ block: 'nearest' })
  }, [safeActiveIndex, open])

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return

    if (event.key === 'Escape') {
      event.preventDefault()
      if (open) {
        closeSearch()
      } else {
        inputRef.current?.blur()
      }
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) {
        openSearch()
        return
      }
      if (flatItems.length === 0) return
      setActiveIndex((prev) => (prev + 1) % flatItems.length)
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        openSearch()
        return
      }
      if (flatItems.length === 0) return
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length)
      return
    }

    if (event.key === 'Enter') {
      if (!open) {
        openSearch()
        return
      }
      const target = flatItems[safeActiveIndex]
      if (target) {
        event.preventDefault()
        target.onSelect()
      } else if (trimmedQuery) {
        event.preventDefault()
        recordAndClose(trimmedQuery, () =>
          onNavigate('exercises', {
            q: trimmedQuery,
            tab: 'list',
            topic: 'all',
          }),
        )
      }
    }
  }

  let runningIndex = 0
  const activeOptionId =
    open && flatItems[safeActiveIndex]
      ? `${listboxId}-opt-${flatItems[safeActiveIndex].id}`
      : undefined

  return (
    <div
      ref={containerRef}
      className={`gs-root${open ? ' gs-root--open' : ''}`}
      onBlur={(event) => {
        if (
          open &&
          containerRef.current &&
          !containerRef.current.contains(event.relatedTarget as Node | null)
        ) {
          setOpen(false)
        }
      }}
    >
      <form
        className="global-search"
        role="search"
        onSubmit={(event) => event.preventDefault()}
      >
        <Search size={17} aria-hidden="true" className="gs-search-icon" />
        <label className="sr-only" htmlFor="global-search">
          Tìm kiếm nhanh
        </label>
        <input
          ref={inputRef}
          id="global-search"
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeOptionId}
          placeholder="Tìm bài tập, thuật toán, trang..."
          autoComplete="off"
          value={query}
          onFocus={openSearch}
          onChange={(event) => {
            setQuery(event.target.value)
            setActiveIndex(0)
            if (!open) openSearch()
          }}
          onKeyDown={handleKeyDown}
        />
        {query ? (
          <button
            type="button"
            className="gs-clear-btn"
            aria-label="Xóa từ khóa tìm kiếm"
            onClick={() => {
              setQuery('')
              setActiveIndex(0)
              inputRef.current?.focus()
            }}
          >
            <X size={14} aria-hidden="true" />
          </button>
        ) : (
          <span className="search-shortcut" aria-hidden="true">
            <span>Ctrl</span>
            <span>K</span>
          </span>
        )}
      </form>

      {open && (
        <div
          className="gs-dropdown"
          role="dialog"
          aria-label="Kết quả tìm kiếm nhanh"
        >
          <div className="gs-dropdown-scroll" ref={listRef} id={listboxId} role="listbox">
            {groups.length === 0 ? (
              <div className="gs-empty">
                <Search size={22} strokeWidth={1.6} aria-hidden="true" />
                <p className="gs-empty-title">
                  Không tìm thấy kết quả cho &ldquo;{trimmedQuery}&rdquo;
                </p>
                <p className="gs-empty-hint">
                  Thử tìm theo mã bài, chủ đề, tên thuật toán hoặc tên trang.
                </p>
                <button
                  type="button"
                  className="gs-empty-action"
                  onClick={() =>
                    recordAndClose(trimmedQuery, () =>
                      onNavigate('exercises', {
                        q: trimmedQuery,
                        tab: 'list',
                        topic: 'all',
                      }),
                    )
                  }
                >
                  <span>Tìm trong trang Bài tập</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            ) : (
              groups.map((group) => (
                <section
                  className="gs-group"
                  key={group.id}
                  aria-label={group.label}
                >
                  <div className="gs-group-header">
                    <span className="gs-group-label">{group.label}</span>
                    {group.id === 'recent' ? (
                      <button
                        type="button"
                        className="gs-group-action"
                        onClick={() => {
                          clearRecentSearches()
                          setRecents([])
                        }}
                      >
                        Xóa tất cả
                      </button>
                    ) : group.onSeeAll && group.totalCount > group.items.length ? (
                      <button
                        type="button"
                        className="gs-group-action"
                        onClick={group.onSeeAll}
                      >
                        <span>
                          {group.seeAllLabel} ({group.totalCount})
                        </span>
                        <ArrowRight size={12} aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>

                  <div className="gs-group-items">
                    {group.items.map((item) => {
                      const itemIndex = runningIndex++
                      const isActive = itemIndex === safeActiveIndex
                      const ItemIcon = item.Icon
                      if (item.kind === 'recent' && item.recentValue) {
                        return (
                          <div
                            key={item.id}
                            className={`gs-item${isActive ? ' gs-item--active' : ''}`}
                            onMouseEnter={() => setActiveIndex(itemIndex)}
                            onMouseDown={(event) => event.preventDefault()}
                          >
                            <div
                              id={`${listboxId}-opt-${item.id}`}
                              role="option"
                              aria-selected={isActive}
                              data-gs-index={itemIndex}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 'inherit',
                                flex: 1,
                                minWidth: 0,
                                cursor: 'pointer',
                              }}
                              onClick={item.onSelect}
                            >
                              <span className="gs-item-icon" aria-hidden="true">
                                <ItemIcon size={15} strokeWidth={1.85} />
                              </span>
                              <span className="gs-item-copy">
                                <span className="gs-item-title">{item.title}</span>
                              </span>
                            </div>
                            <button
                              type="button"
                              className="gs-recent-remove"
                              aria-label={`Xóa "${item.recentValue}" khỏi lịch sử`}
                              onClick={(event) => {
                                event.stopPropagation()
                                setRecents(removeRecentSearch(item.recentValue!))
                              }}
                            >
                              <X size={13} aria-hidden="true" />
                            </button>
                          </div>
                        )
                      }
                      return (
                        <div
                          key={item.id}
                          id={`${listboxId}-opt-${item.id}`}
                          role="option"
                          aria-selected={isActive}
                          data-gs-index={itemIndex}
                          className={`gs-item${isActive ? ' gs-item--active' : ''}`}
                          onMouseEnter={() => setActiveIndex(itemIndex)}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={item.onSelect}
                        >
                          <span className="gs-item-icon" aria-hidden="true">
                            <ItemIcon size={15} strokeWidth={1.85} />
                          </span>
                          <span className="gs-item-copy">
                            <span className="gs-item-title">
                              {item.highlightQuery ? (
                                <HighlightedText
                                  text={item.title}
                                  query={trimmedQuery}
                                />
                              ) : (
                                item.title
                              )}
                            </span>
                            {item.subtitle && (
                              <span className="gs-item-subtitle">
                                {item.highlightQuery ? (
                                  <HighlightedText
                                    text={item.subtitle}
                                    query={trimmedQuery}
                                  />
                                ) : (
                                  item.subtitle
                                )}
                              </span>
                            )}
                          </span>
                          {item.meta && (
                            <span className="gs-item-meta">{item.meta}</span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </section>
              ))
            )}
          </div>

          <div className="gs-footer">
            <div className="gs-footer-hints" aria-hidden="true">
              <span>
                <kbd>↑</kbd>
                <kbd>↓</kbd> Di chuyển
              </span>
              <span>
                <kbd>Enter</kbd> Mở
              </span>
              <span>
                <kbd>Esc</kbd> Đóng
              </span>
            </div>
            {loadingRemote ? (
              <span className="gs-loading">
                <Loader2 size={12} className="gs-spin" aria-hidden="true" />
                <span>Đang tải dữ liệu…</span>
              </span>
            ) : !trimmedQuery && recents.length === 0 ? (
              <span className="gs-footer-meta">
                <Clock size={12} aria-hidden="true" />
                <span>Gõ để tìm nhanh</span>
              </span>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}

export default GlobalSearch
