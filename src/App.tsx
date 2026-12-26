import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Bell,
  BookOpen,
  Code2,
  Box,
  ChevronDown,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  LogIn,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import OverviewHub from './OverviewHub'
import { GlassOptic } from './components/GlassOptic'
import { AuthModal } from './components/AuthModal'
import { authService, roleLabel, type AuthUser } from './services/authService'
import {
  activityStore,
  WORKSPACE_UPDATED_EVENT,
  type LocalActivity,
} from './services/activityStore'
import {
  dashboardService,
  type DashboardOverview,
} from './services/dashboardService'
import { projectStore } from './services/projectStore'
import type { Project, SolverLanguage } from './lib/api'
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
type PendingSolverSolution = {
  projectName: string
  statement: string
  language: SolverLanguage
  code: string
}
type Page =
  | 'overview'
  | 'projects'
  | 'exercises'
  | 'solver'
  | 'review'
  | 'visualizer'
  | 'account'
type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; data: DashboardOverview }
  | { status: 'error'; message: string }

const numberFormat = new Intl.NumberFormat('vi-VN')
const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

const ProjectsPage = lazy(() => import('./pages/ProjectsPage'))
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
        id: 'projects',
        label: 'Dự án',
        Icon: FolderKanban,
        enabled: true,
        page: 'projects',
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

function getErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.trim()) return error.message
  return 'Đã có lỗi khi tải dữ liệu tổng quan.'
}

function Sidebar({
  theme,
  collapsed,
  mobileOpen,
  activePage,
  projectCount,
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
  projectCount: number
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
          <span className="brand-name" title="TestGen">TestGen</span>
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
                    id === 'projects'
                      ? numberFormat.format(projectCount)
                      : id === 'exercises' && exerciseCount !== null && exerciseCount > 0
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
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' })
  const [retryCount, setRetryCount] = useState(0)
  const [now] = useState(() => new Date())
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const [activePage, setActivePage] = useState<Page>('overview')
  const [openCreateProjectOnProjects, setOpenCreateProjectOnProjects] =
    useState(false)
  const [pendingSolverSolution, setPendingSolverSolution] =
    useState<PendingSolverSolution>()
  const [projectCount, setProjectCount] = useState(() =>
    projectStore.list().length,
  )
  const [exerciseCount, setExerciseCount] = useState<number | null>(null)
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [openPanel, setOpenPanel] = useState<'notifications' | 'account' | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const isReducedMotion = useReducedMotion()
  const isLoading = loadState.status === 'loading'
  const data = loadState.status === 'ready' ? loadState.data : undefined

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
            : activePage === 'projects'
              ? 'Dự án'
              : activePage === 'exercises'
                ? 'Bài tập'
                : activePage === 'account'
                  ? 'Tài khoản'
                  : 'Tổng quan'
    document.title = `TestGen — ${pageTitle}`
  }, [activePage])

  useEffect(() => {
    let active = true
    authService.getSession().then((user) => {
      if (active) setCurrentUser(user)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    dashboardService
      .getOverview()
      .then((overview) => {
        if (!active) return
        setLoadState({ status: 'ready', data: overview })
        setProjectCount(overview.totalProjectCount)
      })
      .catch((error: unknown) => {
        if (active) setLoadState({ status: 'error', message: getErrorMessage(error) })
      })

    const syncWorkspace = () => {
      const latest = dashboardService.getOverviewSync()
      setLoadState({ status: 'ready', data: latest })
      setProjectCount(latest.totalProjectCount)
    }

    window.addEventListener(WORKSPACE_UPDATED_EVENT, syncWorkspace)
    return () => {
      active = false
      window.removeEventListener(WORKSPACE_UPDATED_EVENT, syncWorkspace)
    }
  }, [retryCount])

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
  const retryLoading = () => {
    setLoadState({ status: 'loading' })
    setRetryCount((count) => count + 1)
  }

  const openProjectInSolver = (project: Project) => {
    activityStore.record({
      tool: 'solver',
      kind: 'opened',
      title: 'Mở dự án trong trình Giải bài',
      detail: project.name,
      projectName: project.name,
    })
    setActivePage('solver')
  }

  const openCreateProject = () => {
    setOpenCreateProjectOnProjects(true)
    setActivePage('projects')
  }

  const openActivityTarget = (activity: LocalActivity) => {
    setActivePage(activity.tool)
  }

  return (
    <div className="app-shell" data-theme={theme}>
      <Sidebar
        theme={theme}
        collapsed={collapsed}
        mobileOpen={mobileMenuOpen}
        activePage={activePage}
        projectCount={projectCount}
        exerciseCount={exerciseCount}
        user={currentUser}
        accountMenuOpen={openPanel === 'account'}
        onToggleCollapsed={() => setCollapsed((value) => !value)}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={(page) => {
          setActivePage(page)
          if (page === 'overview') {
            const latest = dashboardService.getOverviewSync()
            setLoadState({ status: 'ready', data: latest })
            setProjectCount(latest.totalProjectCount)
          }
        }}
        onOpenAuthModal={() => setAuthModalOpen(true)}
        onToggleAccountMenu={() =>
          setOpenPanel((current) => (current === 'account' ? null : 'account'))
        }
        onCloseAccountMenu={() => setOpenPanel(null)}
        onLogout={() => {
          void authService.logout()
          setCurrentUser(null)
          setOpenPanel(null)
          if (activePage === 'account') setActivePage('overview')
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
              Tìm dự án và hoạt động
            </label>
            <input
              ref={searchRef}
              id="global-search"
              type="search"
              placeholder="Tìm dự án..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
            <span className="search-shortcut" aria-hidden="true">
              <span>Ctrl</span>
              <span>K</span>
            </span>
          </form>

          <div className="topbar-actions">
            <button
              type="button"
              className="icon-button theme-toggle"
              aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              aria-pressed={theme === 'light'}
              onClick={() =>
                setTheme((current) => (current === 'dark' ? 'light' : 'dark'))
              }
            >
              {theme === 'dark' ? (
                <Sun size={18} aria-hidden="true" />
              ) : (
                <Moon size={18} aria-hidden="true" />
              )}
            </button>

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

        <main className="main-scroll">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activePage}
              className="page-transition"
              initial={isReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: isReducedMotion ? 0 : -4 }}
              transition={{
                duration: isReducedMotion ? 0.1 : 0.24,
                ease: 'easeOut',
              }}
            >
          {activePage === 'projects' ? (
            <Suspense fallback={<div className="generator-loading-page">Đang mở dự án…</div>}>
              <ProjectsPage
                onOpenProject={openProjectInSolver}
                onProjectCountChange={setProjectCount}
                autoOpenCreate={openCreateProjectOnProjects}
                onAutoOpenCreateHandled={() => setOpenCreateProjectOnProjects(false)}
                pendingSolution={pendingSolverSolution}
                onPendingSolutionSaved={() => setPendingSolverSolution(undefined)}
              />
            </Suspense>
          ) : activePage === 'exercises' ? (
            <Suspense fallback={<div className="generator-loading-page">Đang mở bài tập…</div>}>
              <ExercisesPage
                user={currentUser}
                theme={theme}
                onOpenAuthModal={() => setAuthModalOpen(true)}
                onExerciseCountChange={setExerciseCount}
              />
            </Suspense>
          ) : activePage === 'solver' ? (
            <Suspense fallback={<div className="generator-loading-page">Đang mở trình giải bài…</div>}>
              <SolverPage
                theme={theme}
                onSaveToNewProject={(solution) => {
                  setPendingSolverSolution(solution)
                  setActivePage('projects')
                }}
              />
            </Suspense>
          ) : activePage === 'review' ? (
            <Suspense fallback={<div className="generator-loading-page">Đang mở công cụ tìm lỗi…</div>}>
              <DebuggerPage theme={theme} />
            </Suspense>
          ) : activePage === 'account' ? (
            <Suspense fallback={<div className="generator-loading-page">Đang mở tài khoản…</div>}>
              <AccountPage
                user={currentUser}
                theme={theme}
                onUserChange={setCurrentUser}
                onOpenAuthModal={() => setAuthModalOpen(true)}
              />
            </Suspense>
          ) : activePage === 'visualizer' ? (
            <Suspense fallback={<div className="generator-loading-page">Đang mở mô phỏng 3D…</div>}>
              <VisualizerPage theme={theme} />
            </Suspense>
          ) : (
            <OverviewHub
              theme={theme}
              today={today}
              overview={data}
              loading={isLoading}
              errorMessage={loadState.status === 'error' ? loadState.message : undefined}
              searchQuery={searchQuery}
              onRetry={retryLoading}
              onClearSearch={() => setSearchQuery('')}
              onNavigate={(page) => {
                setActivePage(page)
              }}
              onCreateProject={openCreateProject}
              onOpenProject={openProjectInSolver}
              onOpenActivity={openActivityTarget}
              onClearActivities={() => activityStore.clear()}
            />
          )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <AuthModal
        open={authModalOpen}
        theme={theme}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(user) => {
          setCurrentUser(user)
          setOpenPanel(null)
        }}
      />
    </div>
  )
}

export default App
