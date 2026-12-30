import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  BookOpen,
  Code2,
  Box,
  ChevronDown,
  LayoutDashboard,
  ListChecks,
  LogIn,
  LogOut,
  Menu,
  Monitor,
  PenTool,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import OverviewHub from './OverviewHub'
import { GlassOptic } from './components/GlassOptic'
import { DuskRelay } from './components/DuskRelay'
import { AuthModal } from './components/AuthModal'
import { ErrorBoundary } from './components/ErrorBoundary'
import { GlobalSearch } from './components/GlobalSearch'
import { NotificationCenter } from './components/NotificationCenter'
import {
  navigateTo,
  parseLocation,
  type ExercisesStatusFilter,
  type ExercisesTab,
  type Page,
} from './lib/router'
import { activityStore } from './services/activityStore'
import { authService, roleLabel, type AuthUser } from './services/authService'
import './App.css'
import './glass.css'

type Theme = 'dark' | 'light'

const THEME_STORAGE_KEY = 'testgen:theme'
const SCROLL_POSITIONS_KEY = 'testgen:scroll-positions'

const VALID_PAGES = new Set<Page>([
  'overview',
  'exercises',
  'solver',
  'review',
  'visualizer',
  'graph-editor',
  'account',
])

function readStoredScrollPositions(): Partial<Record<Page, number>> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {}
    const raw = window.localStorage.getItem(SCROLL_POSITIONS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown> | null
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const result: Partial<Record<Page, number>> = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (VALID_PAGES.has(key as Page) && typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        result[key as Page] = value
      }
    }
    return result
  } catch {
    return {}
  }
}

function writeStoredScrollPositions(positions: Partial<Record<Page, number>>): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(SCROLL_POSITIONS_KEY, JSON.stringify(positions))
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function getInitialTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // Ignore storage access errors
  }
  return 'light'
}

const numberFormat = new Intl.NumberFormat('vi-VN')
const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

const ExercisesPage = lazy(() => import('./pages/ExercisesPage'))
const SolverPage = lazy(() => import('./SolverPage'))
const DebuggerPage = lazy(() => import('./DebuggerPage'))
const VisualizerPage = lazy(() => import('./pages/VisualizerPage'))
const GraphEditorPage = lazy(() => import('./pages/GraphEditorPage'))
const AccountPage = lazy(() => import('./pages/AccountPage'))

const navGroups: {
  title: string
  items: {
    id: string
    label: string
    Icon: LucideIcon
    badge?: string
    enabled: boolean
    page?: Page
  }[]
}[] = [
  {
    title: 'Không gian làm việc',
    items: [
      {
        id: 'overview',
        label: 'Tổng quan',
        Icon: LayoutDashboard,
        enabled: true,
        page: 'overview',
      },
      {
        id: 'exercises',
        label: 'Bài tập',
        Icon: ListChecks,
        enabled: true,
        page: 'exercises',
      },
    ],
  },
  {
    title: 'Công cụ',
    items: [
      {
        id: 'solutions',
        label: 'Giải bài',
        Icon: BookOpen,
        enabled: true,
        page: 'solver',
      },
      {
        id: 'review',
        label: 'Tìm lỗi',
        Icon: Code2,
        enabled: true,
        page: 'review',
      },
      {
        id: 'visualizer',
        label: 'Mô phỏng 3D',
        Icon: Box,
        enabled: true,
        page: 'visualizer',
      },
      {
        id: 'graph-editor',
        label: 'Bảng vẽ',
        Icon: PenTool,
        enabled: true,
        page: 'graph-editor',
      },
    ],
  },
]

function Sidebar({
  theme,
  collapsed,
  mobileOpen,
  activePage,
  exerciseCount,
  user,
  accountMenuOpen,
  onToggleCollapsed,
  onCloseMobile,
  onNavigate,
  onOpenAuthModal,
  onToggleAccountMenu,
  onCloseAccountMenu,
  onLogout,
}: {
  theme: Theme
  collapsed: boolean
  mobileOpen: boolean
  activePage: Page
  exerciseCount: number | null
  user: AuthUser | null
  accountMenuOpen: boolean
  onToggleCollapsed: () => void
  onCloseMobile: () => void
  onNavigate: (page: Page) => void
  onOpenAuthModal: () => void
  onToggleAccountMenu: () => void
  onCloseAccountMenu: () => void
  onLogout: () => void
}) {
  const isReducedMotion = useReducedMotion()
  const authWrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!accountMenuOpen) return
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (authWrapRef.current && target && !authWrapRef.current.contains(target)) {
        onCloseAccountMenu()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [accountMenuOpen, onCloseAccountMenu])

  const initials = user
    ? user.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase() || 'U'
    : ''

  return (
    <>
      <AnimatePresence>
        {mobileOpen && (
          <motion.button
            type="button"
            className="drawer-scrim"
            aria-label="Đóng thanh điều hướng"
            onClick={onCloseMobile}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: isReducedMotion ? 0.12 : 0.18 }}
          />
        )}
      </AnimatePresence>
      <aside
        className={`sidebar${collapsed ? ' sidebar--collapsed' : ''}${mobileOpen ? ' sidebar--mobile-open' : ''}`}
        aria-label="Điều hướng chính"
      >
        <GlassOptic tone={theme} blur={22} liquid />
        <div className="sidebar-brand">
          <span className="brand-mark" aria-hidden="true">
            <Monitor className="brand-logo-monitor" size={25} strokeWidth={1.8} />
            <Code2 className="brand-logo-code" size={12} strokeWidth={2.2} />
          </span>
          <span className="brand-name" title="CodeBase">CodeBase</span>
          <button
            type="button"
            className="icon-button sidebar-collapse"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            aria-expanded={!collapsed}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>

        <nav className="sidebar-nav">
          {navGroups.map((group) => (
            <section className="nav-group" key={group.title}>
              <h2 className="nav-group-title">{group.title}</h2>
              <ul>
                {group.items.map(({ id, label, Icon, badge, enabled, page }) => {
                  const itemBadge =
                    id === 'exercises' && exerciseCount !== null && exerciseCount > 0
                      ? numberFormat.format(exerciseCount)
                      : badge
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        className={`nav-item${page === activePage ? ' nav-item--active' : ''}`}
                        aria-label={label}
                        aria-current={page === activePage ? 'page' : undefined}
                        aria-disabled={!enabled}
                        title={label}
                        onClick={
                          enabled
                            ? () => {
                                onNavigate(page ?? 'overview')
                                onCloseMobile()
                              }
                            : undefined
                        }
                      >
                        <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                        <span className="nav-item-label">{label}</span>
                        {itemBadge && <span className="nav-badge">{itemBadge}</span>}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </nav>

        <div className="sidebar-auth-footer">
          {user ? (
            <div className="sidebar-auth-wrap" ref={authWrapRef}>
              <button
                type="button"
                className="sidebar-auth-trigger"
                aria-label={`Tài khoản: ${user.name}`}
                aria-expanded={accountMenuOpen}
                aria-controls="sidebar-auth-menu"
                onClick={onToggleAccountMenu}
              >
                <span className="sidebar-auth-avatar" aria-hidden="true">
                  {initials}
                </span>
                <span className="sidebar-auth-copy">
                  <strong title={user.name}>{user.name}</strong>
                  <span className={`sidebar-role-text sidebar-role-text--${user.role}`}>
                    {roleLabel(user.role)}
                  </span>
                </span>
                <ChevronDown size={15} className="sidebar-auth-chevron" aria-hidden="true" />
              </button>

              <AnimatePresence>
                {accountMenuOpen && (
                  <motion.div
                    id="sidebar-auth-menu"
                    className="sidebar-auth-menu"
                    initial={{ opacity: 0, y: isReducedMotion ? 0 : 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: isReducedMotion ? 0 : 6 }}
                    transition={{ duration: isReducedMotion ? 0.1 : 0.16 }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('account')
                        onCloseAccountMenu()
                        onCloseMobile()
                      }}
                    >
                      <UserRound size={16} aria-hidden="true" />
                      <span>Hồ sơ tài khoản</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onCloseAccountMenu()
                        onCloseMobile()
                        onLogout()
                      }}
                    >
                      <LogOut size={16} aria-hidden="true" />
                      <span>Đăng xuất</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <button
              type="button"
              className="sidebar-login-button"
              aria-label="Đăng nhập"
              title="Đăng nhập"
              onClick={() => {
                onOpenAuthModal()
                onCloseMobile()
              }}
            >
              <LogIn size={17} aria-hidden="true" />
              <span className="sidebar-login-label">Đăng nhập</span>
            </button>
          )}
        </div>
      </aside>
    </>
  )
}

function App() {
  const [now] = useState(() => new Date())
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const [initialRoute] = useState(() => parseLocation())
  const [activePage, setActivePage] = useState<Page>(initialRoute.page)
  const [visitedPages, setVisitedPages] = useState<Set<Page>>(
    () => new Set<Page>([initialRoute.page]),
  )
  const [exerciseCount, setExerciseCount] = useState<number | null>(null)
  const [exercisePreset, setExercisePreset] = useState<{
    topic?: string
    tab?: ExercisesTab
    q?: string
    status?: ExercisesStatusFilter
  } | null>(() =>
    initialRoute.page === 'exercises' &&
    (initialRoute.exercisesTopic ||
      initialRoute.exercisesTab ||
      initialRoute.exercisesQuery ||
      initialRoute.exercisesStatus)
      ? {
          topic: initialRoute.exercisesTopic,
          tab: initialRoute.exercisesTab,
          q: initialRoute.exercisesQuery,
          status: initialRoute.exercisesStatus,
        }
      : null,
  )
  const [visualizerAlgo, setVisualizerAlgo] = useState<string | undefined>(() =>
    initialRoute.page === 'visualizer' ? initialRoute.visualizerAlgo : undefined,
  )
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null)
  const [impersonator, setImpersonator] = useState<AuthUser | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [switchingAccount, setSwitchingAccount] = useState(false)
  const [impersonationError, setImpersonationError] = useState<string | null>(null)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [openPanel, setOpenPanel] = useState<'notifications' | 'account' | null>(null)
  const mainScrollRef = useRef<HTMLElement>(null)
  const scrollPositionsRef = useRef<Partial<Record<Page, number>>>(
    readStoredScrollPositions(),
  )
  const isRestoringScrollRef = useRef(false)
  const restoreRafRef = useRef<number | null>(null)
  const scrollSaveTimerRef = useRef<number | null>(null)
  const activePageRef = useRef<Page>(initialRoute.page)
  const prevActivePageRef = useRef<Page>(initialRoute.page)
  const exercisesRouteRef = useRef<{
    tab: ExercisesTab
    topic: string
    q?: string
    status?: ExercisesStatusFilter
  } | null>(
    initialRoute.page === 'exercises' &&
      (initialRoute.exercisesTopic ||
        initialRoute.exercisesTab ||
        initialRoute.exercisesQuery ||
        initialRoute.exercisesStatus)
      ? {
          tab: initialRoute.exercisesTab ?? 'list',
          topic: initialRoute.exercisesTopic ?? 'all',
          q: initialRoute.exercisesQuery,
          status: initialRoute.exercisesStatus ?? 'all',
        }
      : null,
  )

  const flushScrollPositions = useCallback(() => {
    if (scrollSaveTimerRef.current !== null) {
      window.clearTimeout(scrollSaveTimerRef.current)
      scrollSaveTimerRef.current = null
    }
    writeStoredScrollPositions(scrollPositionsRef.current)
  }, [])

  const scheduleScrollSave = useCallback(() => {
    if (scrollSaveTimerRef.current !== null) {
      window.clearTimeout(scrollSaveTimerRef.current)
    }
    scrollSaveTimerRef.current = window.setTimeout(() => {
      scrollSaveTimerRef.current = null
      writeStoredScrollPositions(scrollPositionsRef.current)
    }, 100)
  }, [])

  const cancelPendingRestore = useCallback(() => {
    if (restoreRafRef.current !== null) {
      window.cancelAnimationFrame(restoreRafRef.current)
      restoreRafRef.current = null
    }
    isRestoringScrollRef.current = false
  }, [])

  const restoreScrollForPage = useCallback(
    (page: Page, options?: { waitForHeight?: boolean }) => {
      cancelPendingRestore()
      const el = mainScrollRef.current
      if (!el) return
      const target = scrollPositionsRef.current[page] ?? 0
      const waitForHeight = Boolean(options?.waitForHeight) && target > 0
      isRestoringScrollRef.current = true
      el.scrollTop = target

      let attempts = 0
      const maxAttempts = waitForHeight ? 60 : 4
      const tick = () => {
        restoreRafRef.current = null
        const node = mainScrollRef.current
        if (!node || activePageRef.current !== page) {
          isRestoringScrollRef.current = false
          return
        }
        const maxScroll = Math.max(0, node.scrollHeight - node.clientHeight)
        node.scrollTop = target
        attempts += 1
        const reached = Math.abs(node.scrollTop - target) <= 2
        if (reached || (!waitForHeight && attempts >= 2) || (maxScroll >= target && attempts >= 2) || attempts >= maxAttempts) {
          restoreRafRef.current = window.requestAnimationFrame(() => {
            restoreRafRef.current = null
            isRestoringScrollRef.current = false
          })
          return
        }
        restoreRafRef.current = window.requestAnimationFrame(tick)
      }

      restoreRafRef.current = window.requestAnimationFrame(tick)
    },
    [cancelPendingRestore],
  )

  const markPageVisited = useCallback((page: Page) => {
    setVisitedPages((prev) => {
      if (prev.has(page)) return prev
      const next = new Set(prev)
      next.add(page)
      return next
    })
  }, [])

  const handleNavigate = useCallback(
    (
      page: Page,
      options?: {
        replace?: boolean
        tab?: ExercisesTab | null
        topic?: string | null
        q?: string | null
        status?: ExercisesStatusFilter | null
        algo?: string | null
      },
    ) => {
      if (
        mainScrollRef.current &&
        !isRestoringScrollRef.current &&
        page !== prevActivePageRef.current
      ) {
        scrollPositionsRef.current[prevActivePageRef.current] =
          mainScrollRef.current.scrollTop
        flushScrollPositions()
      }
      const hasExplicitExerciseOptions =
        options?.tab !== undefined ||
        options?.topic !== undefined ||
        options?.q !== undefined ||
        options?.status !== undefined
      const effectiveOptions =
        page === 'exercises' && !hasExplicitExerciseOptions && exercisesRouteRef.current
          ? {
              ...options,
              tab: exercisesRouteRef.current.tab,
              topic: exercisesRouteRef.current.topic,
              q: exercisesRouteRef.current.q ?? null,
              status: exercisesRouteRef.current.status ?? null,
            }
          : options
      navigateTo(page, effectiveOptions)
      markPageVisited(page)
      setActivePage(page)
      setOpenPanel(null)
      if (page === 'exercises') {
        if (hasExplicitExerciseOptions) {
          exercisesRouteRef.current = {
            tab: options?.tab ?? 'list',
            topic: options?.topic ?? 'all',
            q: options?.q ?? undefined,
            status: options?.status ?? 'all',
          }
          setExercisePreset(
            options?.tab || options?.topic || options?.q || options?.status
              ? {
                  tab: options.tab ?? undefined,
                  topic: options.topic ?? undefined,
                  q: options.q ?? undefined,
                  status: options.status ?? undefined,
                }
              : null,
          )
        } else {
          setExercisePreset(null)
        }
      } else {
        setExercisePreset(null)
      }
      setVisualizerAlgo(page === 'visualizer' ? (options?.algo ?? undefined) : undefined)
    },
    [flushScrollPositions, markPageVisited],
  )

  useLayoutEffect(() => {
    activePageRef.current = activePage
    const previousPage = prevActivePageRef.current
    if (previousPage === activePage) return
    prevActivePageRef.current = activePage
    restoreScrollForPage(activePage, { waitForHeight: activePage === 'exercises' })
  }, [activePage, restoreScrollForPage])

  useEffect(() => {
    const handleFlush = () => {
      flushScrollPositions()
    }
    window.addEventListener('pagehide', handleFlush)
    window.addEventListener('beforeunload', handleFlush)
    return () => {
      window.removeEventListener('pagehide', handleFlush)
      window.removeEventListener('beforeunload', handleFlush)
      cancelPendingRestore()
      flushScrollPositions()
    }
  }, [cancelPendingRestore, flushScrollPositions])

  const handleMainScroll = useCallback(() => {
    const el = mainScrollRef.current
    if (!el || isRestoringScrollRef.current) return
    const current = activePageRef.current
    if (prevActivePageRef.current !== current) return
    scrollPositionsRef.current[current] = el.scrollTop
    scheduleScrollSave()
  }, [scheduleScrollSave])

  const handleExercisesContentReady = useCallback(() => {
    if (activePageRef.current !== 'exercises') return
    restoreScrollForPage('exercises', { waitForHeight: true })
  }, [restoreScrollForPage])

  const handleResetHome = useCallback(() => {
    handleNavigate('overview')
  }, [handleNavigate])

  useEffect(() => {
    if (!initialRoute.matched) {
      navigateTo('overview', { replace: true })
    } else if (window.location.pathname.replace(/\/+$/, '') === '/graph-editor') {
      navigateTo('graph-editor', { replace: true })
    }
  }, [initialRoute.matched])

  useEffect(() => {
    const handlePopState = () => {
      const next = parseLocation()
      if (!next.matched) {
        navigateTo('overview', { replace: true })
      }
      setActivePage(next.page)
      markPageVisited(next.page)
      if (next.page === 'exercises') {
        setExercisePreset({
          tab: next.exercisesTab,
          topic: next.exercisesTopic,
          q: next.exercisesQuery,
          status: next.exercisesStatus,
        })
      } else {
        setExercisePreset(null)
      }
      setVisualizerAlgo(
        next.page === 'visualizer' ? next.visualizerAlgo : undefined,
      )
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [markPageVisited])

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Ignore storage access errors
    }
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    const metaThemeColor = document.querySelector('meta[name="theme-color"]')
    if (metaThemeColor) {
      metaThemeColor.setAttribute(
        'content',
        theme === 'dark' ? '#040814' : '#e4eefb',
      )
    }
  }, [theme])

  useEffect(() => {
    const pageTitle =
      activePage === 'visualizer'
        ? 'Mô phỏng 3D'
        : activePage === 'solver'
          ? 'Giải bài'
          : activePage === 'review'
            ? 'Tìm lỗi'
            : activePage === 'exercises'
              ? 'Bài tập'
              : activePage === 'account'
                ? 'Tài khoản'
                : 'Tổng quan'
    document.title = `CodeBase — ${pageTitle}`
  }, [activePage])

  useEffect(() => {
    let active = true
    authService
      .getSessionDetails()
      .then((session) => {
        if (!active) return
        setCurrentUser(session.user)
        setImpersonator(session.impersonator)
      })
      .finally(() => {
        if (active) setAuthReady(true)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    return authService.onUnauthorized(() => {
      setCurrentUser(null)
      setImpersonator(null)
      setOpenPanel(null)
      setImpersonationError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
      setActivePage((prev) => {
        if (prev === 'account') {
          navigateTo('overview', { replace: true })
          return 'overview'
        }
        return prev
      })
    })
  }, [])

  const handleLogout = useCallback(async () => {
    setImpersonationError(null)
    try {
      await authService.logout()
      setCurrentUser(null)
      setImpersonator(null)
      setOpenPanel(null)
      activityStore.clearForLogout()
      if (activePage === 'account') {
        handleNavigate('overview', { replace: true })
      }
    } catch (err) {
      setImpersonationError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể đăng xuất. Vui lòng thử lại.',
      )
    }
  }, [activePage, handleNavigate])

  const handleImpersonateStudent = async (userId: string) => {
    if (switchingAccount) return
    setSwitchingAccount(true)
    setImpersonationError(null)
    try {
      const session = await authService.impersonateUser(userId)
      setCurrentUser(session.user)
      setImpersonator(session.impersonator)
      setOpenPanel(null)
      handleNavigate('overview', { replace: true })
    } catch (err) {
      setImpersonationError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể đăng nhập vào tài khoản học sinh.',
      )
    } finally {
      setSwitchingAccount(false)
    }
  }

  const handleStopImpersonation = async () => {
    if (switchingAccount) return
    setSwitchingAccount(true)
    setImpersonationError(null)
    try {
      const teacherUser = await authService.stopImpersonation()
      setCurrentUser(teacherUser)
      setImpersonator(null)
      setOpenPanel(null)
      handleNavigate('overview', { replace: true })
    } catch (err) {
      setImpersonationError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể quay lại tài khoản Giáo viên.',
      )
    } finally {
      setSwitchingAccount(false)
    }
  }

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenPanel(null)
        setMobileMenuOpen(false)
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        setOpenPanel(null)
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  useEffect(() => {
    if (!mobileMenuOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [mobileMenuOpen])

  const today = dateFormat.format(now)

  return (
    <div
      className="app-shell"
      data-theme={theme}
      data-auth-ready={authReady ? 'true' : 'false'}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-[var(--app-action)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
      >
        Chuyển đến nội dung chính
      </a>
      <Sidebar
        theme={theme}
        collapsed={collapsed}
        mobileOpen={mobileMenuOpen}
        activePage={activePage}
        exerciseCount={exerciseCount}
        user={currentUser}
        accountMenuOpen={openPanel === 'account'}
        onToggleCollapsed={() => setCollapsed((value) => !value)}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={(page) => {
          handleNavigate(page)
        }}
        onOpenAuthModal={() => setAuthModalOpen(true)}
        onToggleAccountMenu={() =>
          setOpenPanel((current) => (current === 'account' ? null : 'account'))
        }
        onCloseAccountMenu={() => setOpenPanel(null)}
        onLogout={() => {
          void handleLogout()
        }}
      />

      <div className="workspace">
        <header className="topbar">
          <GlassOptic tone={theme} blur={20} liquid />
          <button
            type="button"
            className="icon-button mobile-menu-button"
            aria-label="Mở thanh điều hướng"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(true)}
          >
            <Menu size={20} aria-hidden="true" />
          </button>
          <GlobalSearch
            theme={theme}
            user={currentUser}
            onNavigate={handleNavigate}
            onToggleTheme={() =>
              setTheme((current) => (current === 'dark' ? 'light' : 'dark'))
            }
            onOpenAuthModal={() => setAuthModalOpen(true)}
          />

          <div className="topbar-actions">
            <DuskRelay
              variant="compact"
              checked={theme === 'dark'}
              bend={32}
              ariaLabel={
                theme === 'dark'
                  ? 'Chuyển sang giao diện sáng'
                  : 'Chuyển sang giao diện tối'
              }
              onChange={(night) => setTheme(night ? 'dark' : 'light')}
            />

            <NotificationCenter
              user={currentUser}
              open={openPanel === 'notifications'}
              onToggle={() =>
                setOpenPanel((current) =>
                  current === 'notifications' ? null : 'notifications',
                )
              }
              onClose={() => setOpenPanel(null)}
              onNavigate={handleNavigate}
            />

          </div>
        </header>

        {(impersonator && currentUser) || impersonationError ? (
          <div className="impersonation-banner" role="status" aria-live="polite">
            <GlassOptic tone={theme} blur={18} />
            {impersonator && currentUser ? (
              <>
                <div className="impersonation-banner-copy">
                  <UserRound size={15} aria-hidden="true" />
                  <span>
                    Đang đăng nhập tài khoản học sinh{' '}
                    <strong>{currentUser.name}</strong>
                    {impersonationError ? ` — ${impersonationError}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  className="button button--primary impersonation-banner-btn"
                  onClick={() => void handleStopImpersonation()}
                  disabled={switchingAccount}
                >
                  <LogOut size={14} aria-hidden="true" />
                  <span>
                    {switchingAccount
                      ? 'Đang quay lại…'
                      : 'Quay lại Giáo viên'}
                  </span>
                </button>
              </>
            ) : (
              <>
                <div className="impersonation-banner-copy">
                  <span>{impersonationError}</span>
                </div>
                <button
                  type="button"
                  className="button button--secondary impersonation-banner-btn"
                  onClick={() => setImpersonationError(null)}
                >
                  Đóng
                </button>
              </>
            )}
          </div>
        ) : null}

        <main
          id="main-content"
          ref={mainScrollRef}
          className="main-scroll"
          tabIndex={-1}
          onScroll={handleMainScroll}
          onWheel={cancelPendingRestore}
          onTouchStart={cancelPendingRestore}
          onPointerDown={cancelPendingRestore}
        >
          {visitedPages.has('overview') && (
            <div
              className="page-transition"
              hidden={activePage !== 'overview'}
              aria-hidden={activePage !== 'overview'}
            >
              <ErrorBoundary
                sectionName="Tổng quan"
                resetKey={activePage}
                onResetHome={handleResetHome}
              >
                <OverviewHub
                  theme={theme}
                  today={today}
                  user={currentUser}
                  isActive={activePage === 'overview'}
                  switchingAccount={switchingAccount}
                  onImpersonateStudent={handleImpersonateStudent}
                  onNavigate={(page) => {
                    handleNavigate(page)
                  }}
                  onOpenAuthModal={() => setAuthModalOpen(true)}
                  onOpenExercisesWithFilter={(opts) => {
                    handleNavigate('exercises', {
                      topic: opts.topic,
                      tab: opts.tab,
                      status: opts.status,
                    })
                  }}
                  onExerciseCountChange={setExerciseCount}
                />
              </ErrorBoundary>
            </div>
          )}

          {visitedPages.has('exercises') && (
            <div
              className="page-transition"
              hidden={activePage !== 'exercises'}
              aria-hidden={activePage !== 'exercises'}
            >
              <ErrorBoundary
                sectionName="Bài tập"
                resetKey={activePage}
                onResetHome={handleResetHome}
              >
                <Suspense fallback={<div className="generator-loading-page">Đang mở bài tập…</div>}>
                  <ExercisesPage
                    user={currentUser}
                    theme={theme}
                    initialTopic={exercisePreset?.topic}
                    initialTab={exercisePreset?.tab}
                    initialQuery={exercisePreset?.q}
                    initialStatus={exercisePreset?.status}
                    onInitialPresetConsumed={() => setExercisePreset(null)}
                    onRouteParamsChange={({ tab, topic, q, status }) => {
                      exercisesRouteRef.current = {
                        tab,
                        topic,
                        q: q ?? undefined,
                        status: status ?? 'all',
                      }
                      if (activePage === 'exercises') {
                        navigateTo('exercises', {
                          replace: true,
                          tab,
                          topic,
                          q: q ?? null,
                          status: status ?? null,
                        })
                      }
                    }}
                    onOpenAuthModal={() => setAuthModalOpen(true)}
                    onExerciseCountChange={setExerciseCount}
                    onContentReady={handleExercisesContentReady}
                  />
                </Suspense>
              </ErrorBoundary>
            </div>
          )}

          {visitedPages.has('solver') && (
            <div
              className="page-transition"
              hidden={activePage !== 'solver'}
              aria-hidden={activePage !== 'solver'}
            >
              <ErrorBoundary
                sectionName="Giải bài"
                resetKey={activePage}
                onResetHome={handleResetHome}
              >
                <Suspense fallback={<div className="generator-loading-page">Đang mở trình giải bài…</div>}>
                  <SolverPage theme={theme} isActive={activePage === 'solver'} />
                </Suspense>
              </ErrorBoundary>
            </div>
          )}

          {visitedPages.has('review') && (
            <div
              className="page-transition"
              hidden={activePage !== 'review'}
              aria-hidden={activePage !== 'review'}
            >
              <ErrorBoundary
                sectionName="Tìm lỗi"
                resetKey={activePage}
                onResetHome={handleResetHome}
              >
                <Suspense fallback={<div className="generator-loading-page">Đang mở công cụ tìm lỗi…</div>}>
                  <DebuggerPage theme={theme} isActive={activePage === 'review'} />
                </Suspense>
              </ErrorBoundary>
            </div>
          )}

          {visitedPages.has('visualizer') && (
            <div
              className="page-transition"
              hidden={activePage !== 'visualizer'}
              aria-hidden={activePage !== 'visualizer'}
            >
              <ErrorBoundary
                sectionName="Mô phỏng 3D"
                resetKey={activePage}
                onResetHome={handleResetHome}
              >
                <Suspense fallback={<div className="generator-loading-page">Đang mở mô phỏng 3D…</div>}>
                  <VisualizerPage
                    theme={theme}
                    isActive={activePage === 'visualizer'}
                    initialAlgo={visualizerAlgo}
                  />
                </Suspense>
              </ErrorBoundary>
            </div>
          )}

          {visitedPages.has('graph-editor') && (
            <div
              className="page-transition"
              hidden={activePage !== 'graph-editor'}
              aria-hidden={activePage !== 'graph-editor'}
            >
              <ErrorBoundary
                sectionName="Bảng vẽ"
                resetKey={activePage}
                onResetHome={handleResetHome}
              >
                <Suspense fallback={<div className="generator-loading-page">Đang mở bảng vẽ…</div>}>
                  <GraphEditorPage
                    theme={theme}
                    isActive={activePage === 'graph-editor'}
                  />
                </Suspense>
              </ErrorBoundary>
            </div>
          )}

          {visitedPages.has('account') && (
            <div
              className="page-transition"
              hidden={activePage !== 'account'}
              aria-hidden={activePage !== 'account'}
            >
              <ErrorBoundary
                sectionName="Tài khoản"
                resetKey={activePage}
                onResetHome={handleResetHome}
              >
                <Suspense fallback={<div className="generator-loading-page">Đang mở tài khoản…</div>}>
                  <AccountPage
                    user={currentUser}
                    impersonator={impersonator}
                    isActive={activePage === 'account'}
                    theme={theme}
                    onUserChange={setCurrentUser}
                    onOpenAuthModal={() => setAuthModalOpen(true)}
                  />
                </Suspense>
              </ErrorBoundary>
            </div>
          )}
        </main>
      </div>

      <AuthModal
        open={authModalOpen}
        theme={theme}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(user) => {
          setCurrentUser(user)
          setImpersonator(null)
          setImpersonationError(null)
          setOpenPanel(null)
        }}
      />
    </div>
  )
}

export default App
