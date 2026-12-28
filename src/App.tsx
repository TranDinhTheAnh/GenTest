import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Bell,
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
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import OverviewHub from './OverviewHub'
import { GlassOptic } from './components/GlassOptic'
import { DuskRelay } from './components/DuskRelay'
import { AuthModal } from './components/AuthModal'
import {
  navigateTo,
  parseLocation,
  type ExercisesTab,
  type Page,
} from './lib/router'
import { authService, roleLabel, type AuthUser } from './services/authService'
import './App.css'
import './glass.css'

type Theme = 'dark' | 'light'

const THEME_STORAGE_KEY = 'testgen:theme'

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
            <div className="sidebar-auth-wrap">
              <button
                type="button"
                className="sidebar-auth-trigger"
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
  } | null>(() =>
    initialRoute.page === 'exercises' &&
    (initialRoute.exercisesTopic || initialRoute.exercisesTab)
      ? {
          topic: initialRoute.exercisesTopic,
          tab: initialRoute.exercisesTab,
        }
      : null,
  )
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null)
  const [impersonator, setImpersonator] = useState<AuthUser | null>(null)
  const [switchingAccount, setSwitchingAccount] = useState(false)
  const [impersonationError, setImpersonationError] = useState<string | null>(null)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [openPanel, setOpenPanel] = useState<'notifications' | 'account' | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const isReducedMotion = useReducedMotion()

  const markPageVisited = (page: Page) => {
    setVisitedPages((prev) => {
      if (prev.has(page)) return prev
      const next = new Set(prev)
      next.add(page)
      return next
    })
  }

  const handleNavigate = (
    page: Page,
    options?: { replace?: boolean; tab?: ExercisesTab | null; topic?: string | null },
  ) => {
    navigateTo(page, options)
    markPageVisited(page)
    setActivePage(page)
    if (page === 'exercises') {
      setExercisePreset(
        options?.tab || options?.topic
          ? {
              tab: options.tab ?? undefined,
              topic: options.topic ?? undefined,
            }
          : null,
      )
    } else {
      setExercisePreset(null)
    }
  }

  useEffect(() => {
    if (!initialRoute.matched) {
      navigateTo('overview', { replace: true })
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
        })
      } else {
        setExercisePreset(null)
      }
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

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
    authService.getSessionDetails().then((session) => {
      if (!active) return
      setCurrentUser(session.user)
      setImpersonator(session.impersonator)
    })
    return () => {
      active = false
    }
  }, [])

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
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchRef.current?.focus()
      }
      if (event.key === 'Escape') {
        setOpenPanel(null)
        setMobileMenuOpen(false)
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
  const motionDuration = isReducedMotion ? 0.12 : 0.18

  return (
    <div className="app-shell" data-theme={theme}>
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
          void authService.logout()
          setCurrentUser(null)
          setImpersonator(null)
          setImpersonationError(null)
          setOpenPanel(null)
          if (activePage === 'account') handleNavigate('overview', { replace: true })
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
          <form
            className="global-search"
            role="search"
            onSubmit={(event) => event.preventDefault()}
          >
            <Search size={17} aria-hidden="true" />
            <label className="sr-only" htmlFor="global-search">
              Tìm kiếm hoạt động
            </label>
            <input
              ref={searchRef}
              id="global-search"
              type="search"
              placeholder="Tìm hoạt động..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
            <span className="search-shortcut" aria-hidden="true">
              <span>Ctrl</span>
              <span>K</span>
            </span>
          </form>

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

            <div className="popover-anchor">
              <button
                type="button"
                className="icon-button notification-button"
                aria-label="Thông báo"
                aria-expanded={openPanel === 'notifications'}
                aria-controls="notification-popover"
                onClick={() =>
                  setOpenPanel((current) =>
                    current === 'notifications' ? null : 'notifications',
                  )
                }
              >
                <Bell size={18} aria-hidden="true" />
              </button>
              <AnimatePresence>
                {openPanel === 'notifications' && (
                  <motion.section
                    id="notification-popover"
                    className="popover notification-popover"
                    aria-label="Thông báo"
                    initial={{ opacity: 0, y: isReducedMotion ? 0 : -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: isReducedMotion ? 0 : -5 }}
                    transition={{ duration: motionDuration }}
                  >
                    <div className="popover-heading">
                      <div>
                        <h2>Thông báo</h2>
                        <span>Chưa có thông báo</span>
                      </div>
                      <button
                        type="button"
                        className="popover-close"
                        aria-label="Đóng thông báo"
                        onClick={() => setOpenPanel(null)}
                      >
                        <X size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </motion.section>
                )}
              </AnimatePresence>
            </div>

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

        <main className="main-scroll">
          {visitedPages.has('overview') && (
            <div
              className="page-transition"
              hidden={activePage !== 'overview'}
              aria-hidden={activePage !== 'overview'}
            >
              <OverviewHub
                theme={theme}
                today={today}
                user={currentUser}
                searchQuery={searchQuery}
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
                  })
                }}
                onExerciseCountChange={setExerciseCount}
              />
            </div>
          )}

          {visitedPages.has('exercises') && (
            <div
              className="page-transition"
              hidden={activePage !== 'exercises'}
              aria-hidden={activePage !== 'exercises'}
            >
              <Suspense fallback={<div className="generator-loading-page">Đang mở bài tập…</div>}>
                <ExercisesPage
                  user={currentUser}
                  theme={theme}
                  initialTopic={exercisePreset?.topic}
                  initialTab={exercisePreset?.tab}
                  onInitialPresetConsumed={() => setExercisePreset(null)}
                  onRouteParamsChange={({ tab, topic }) => {
                    if (activePage === 'exercises') {
                      navigateTo('exercises', { replace: true, tab, topic })
                    }
                  }}
                  onOpenAuthModal={() => setAuthModalOpen(true)}
                  onExerciseCountChange={setExerciseCount}
                />
              </Suspense>
            </div>
          )}

          {visitedPages.has('solver') && (
            <div
              className="page-transition"
              hidden={activePage !== 'solver'}
              aria-hidden={activePage !== 'solver'}
            >
              <Suspense fallback={<div className="generator-loading-page">Đang mở trình giải bài…</div>}>
                <SolverPage theme={theme} />
              </Suspense>
            </div>
          )}

          {visitedPages.has('review') && (
            <div
              className="page-transition"
              hidden={activePage !== 'review'}
              aria-hidden={activePage !== 'review'}
            >
              <Suspense fallback={<div className="generator-loading-page">Đang mở công cụ tìm lỗi…</div>}>
                <DebuggerPage theme={theme} />
              </Suspense>
            </div>
          )}

          {visitedPages.has('visualizer') && (
            <div
              className="page-transition"
              hidden={activePage !== 'visualizer'}
              aria-hidden={activePage !== 'visualizer'}
            >
              <Suspense fallback={<div className="generator-loading-page">Đang mở mô phỏng 3D…</div>}>
                <VisualizerPage theme={theme} />
              </Suspense>
            </div>
          )}

          {visitedPages.has('account') && (
            <div
              className="page-transition"
              hidden={activePage !== 'account'}
              aria-hidden={activePage !== 'account'}
            >
              <Suspense fallback={<div className="generator-loading-page">Đang mở tài khoản…</div>}>
                <AccountPage
                  user={currentUser}
                  theme={theme}
                  onUserChange={setCurrentUser}
                  onOpenAuthModal={() => setAuthModalOpen(true)}
                />
              </Suspense>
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
