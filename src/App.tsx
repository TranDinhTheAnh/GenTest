import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Bell,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  Code2,
  Box,
  FolderKanban,
  KeyRound,
  Laptop,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import AuthPage from './AuthPage'
import OverviewHub from './OverviewHub'
import { authService, type AuthUser } from './services/authService'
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

type Theme = 'dark' | 'light'
type PendingSolverSolution = {
  projectName: string
  statement: string
  language: SolverLanguage
  code: string
}
type Page =
  | 'overview'
  | 'projects'
  | 'solver'
  | 'review'
  | 'visualizer'
  | 'settings'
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
const SolverPage = lazy(() => import('./SolverPage'))
const DebuggerPage = lazy(() => import('./DebuggerPage'))
const VisualizerPage = lazy(() => import('./pages/VisualizerPage'))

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
  collapsed,
  mobileOpen,
  activePage,
  projectCount,
  accountMenuOpen,
  user,
  onToggleCollapsed,
  onCloseMobile,
  onToggleAccountMenu,
  onCloseAccountMenu,
  onNavigate,
  onLogout,
}: {
  collapsed: boolean
  mobileOpen: boolean
  activePage: Page
  projectCount: number
  accountMenuOpen: boolean
  user: AuthUser
  onToggleCollapsed: () => void
  onCloseMobile: () => void
  onToggleAccountMenu: () => void
  onCloseAccountMenu: () => void
  onNavigate: (page: Page) => void
  onLogout: () => void
}) {
  const isReducedMotion = useReducedMotion()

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

        <div className="sidebar-bottom">
          <div className="sidebar-account-wrap">
            <button
              type="button"
              className="sidebar-account"
              aria-label={accountMenuOpen ? 'Đóng menu tài khoản' : `Mở menu tài khoản của ${user.name}`}
              aria-expanded={accountMenuOpen}
              aria-controls="sidebar-account-menu"
              onClick={onToggleAccountMenu}
            >
              <span className="avatar avatar--small" aria-hidden="true">
                {user.name
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join('')
                  .toUpperCase()
                  .slice(0, 2)}
              </span>
              <span className="account-copy">
                <strong title={user.name}>{user.name}</strong>
                <span title={user.role}>{user.role}</span>
              </span>
              <ChevronDown size={15} aria-hidden="true" />
            </button>
            <AnimatePresence>
              {accountMenuOpen && (
                <motion.div
                  id="sidebar-account-menu"
                  className="sidebar-account-menu"
                  initial={{ opacity: 0, y: isReducedMotion ? 0 : 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: isReducedMotion ? 0 : 5 }}
                  transition={{ duration: isReducedMotion ? 0.12 : 0.18 }}
                >
                  <button
                    type="button"
                    aria-current={activePage === 'settings' ? 'page' : undefined}
                    onClick={() => {
                      onNavigate('settings')
                      onCloseMobile()
                      onCloseAccountMenu()
                    }}
                  >
                    <Settings size={17} strokeWidth={1.8} aria-hidden="true" />
                    <span>Cài đặt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseAccountMenu()
                      onCloseMobile()
                      onLogout()
                    }}
                  >
                    <LogOut size={17} strokeWidth={1.8} aria-hidden="true" />
                    <span>Đăng xuất</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </aside>
    </>
  )
}

function SettingsPage({ user, onUserChange }: {
  user: AuthUser
  onUserChange: (user: AuthUser) => void
}) {
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'access'>('profile')
  const [name, setName] = useState(user.name)
  const [email, setEmail] = useState(user.email)
  const [organization, setOrganization] = useState(user.organization)
  const [role, setRole] = useState(user.role)
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)

  const saveProfile = () => {
    try {
      const updated = authService.updateProfile({ name, email, role, organization })
      onUserChange(updated)
      setDirty(false)
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }

  const resetProfile = () => {
    setName(user.name)
    setEmail(user.email)
    setOrganization(user.organization)
    setRole(user.role)
    setDirty(false)
    setSaved(false)
  }

  return (
    <section className="account-page" aria-labelledby="settings-title">
      <header className="account-heading">
        <div>
          <h1 id="settings-title">Hồ sơ tài khoản</h1>
          <p>Quản lý thông tin cá nhân, bảo mật và quyền truy cập.</p>
        </div>
        {dirty && <span className="account-unsaved">Có thay đổi chưa lưu</span>}
        {saved && !dirty && (
          <span className="account-saved" role="status">
            <CheckCircle2 size={15} aria-hidden="true" />
            Đã lưu thay đổi
          </span>
        )}
      </header>

      <div className="account-layout">
        <nav className="account-tabs" aria-label="Mục tài khoản">
          <button
            type="button"
            className={activeTab === 'profile' ? 'account-tab account-tab--active' : 'account-tab'}
            aria-current={activeTab === 'profile' ? 'page' : undefined}
            onClick={() => setActiveTab('profile')}
          >
            <UserRound size={18} aria-hidden="true" />
            <span>Hồ sơ</span>
          </button>
          <button
            type="button"
            className={activeTab === 'security' ? 'account-tab account-tab--active' : 'account-tab'}
            aria-current={activeTab === 'security' ? 'page' : undefined}
            onClick={() => setActiveTab('security')}
          >
            <KeyRound size={18} aria-hidden="true" />
            <span>Bảo mật</span>
          </button>
          <button
            type="button"
            className={activeTab === 'access' ? 'account-tab account-tab--active' : 'account-tab'}
            aria-current={activeTab === 'access' ? 'page' : undefined}
            onClick={() => setActiveTab('access')}
          >
            <ShieldCheck size={18} aria-hidden="true" />
            <span>Quyền truy cập</span>
          </button>
        </nav>

        <div className="account-content">
          {activeTab === 'profile' && (
            <>
              <section className="account-profile-card" aria-labelledby="profile-identity-title">
                <div className="account-avatar-wrap">
                  <span className="account-avatar" aria-hidden="true">
                    {name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}
                  </span>
                  <button type="button" className="account-avatar-edit" aria-label="Thay đổi ảnh đại diện">
                    <Camera size={16} aria-hidden="true" />
                  </button>
                </div>
                <div>
                  <h2 id="profile-identity-title">{name}</h2>
                  <p>{role}</p>
                </div>
              </section>

              <section className="account-section" aria-labelledby="personal-info-title">
                <div className="account-section-heading">
                  <div>
                    <h2 id="personal-info-title">Thông tin cá nhân</h2>
                    <p>Thông tin hiển thị trong không gian làm việc.</p>
                  </div>
                </div>
                <div className="account-field-grid">
                  <label className="account-field">
                    <span>Họ và tên</span>
                    <input
                      value={name}
                      onChange={(event) => {
                        setName(event.target.value)
                        setDirty(true)
                        setSaved(false)
                      }}
                    />
                  </label>
                  <label className="account-field">
                    <span>Vai trò</span>
                    <select
                      value={role}
                      onChange={(event) => {
                        setRole(event.target.value)
                        setDirty(true)
                        setSaved(false)
                      }}
                    >
                      <option>Huấn luyện viên</option>
                      <option>Người đặt đề</option>
                      <option>Giảng viên</option>
                      <option>Học sinh</option>
                    </select>
                  </label>
                  <label className="account-field account-field--wide">
                    <span>Email</span>
                    <input
                      type="email"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value)
                        setDirty(true)
                        setSaved(false)
                      }}
                    />
                  </label>
                  <label className="account-field account-field--wide">
                    <span>Tổ chức</span>
                    <input
                      value={organization}
                      onChange={(event) => {
                        setOrganization(event.target.value)
                        setDirty(true)
                        setSaved(false)
                      }}
                    />
                  </label>
                </div>
                <footer className="account-section-actions">
                  <button type="button" className="secondary-button" onClick={resetProfile}>Hủy thay đổi</button>
                  <button type="button" className="primary-button" onClick={saveProfile} disabled={!dirty}>
                    Lưu thay đổi
                  </button>
                </footer>
              </section>
            </>
          )}

          {activeTab === 'security' && (
            <>
              <section className="account-section" aria-labelledby="password-title">
                <div className="account-section-heading">
                  <div>
                    <h2 id="password-title">Mật khẩu và xác thực</h2>
                    <p>Giữ tài khoản được bảo vệ khi truy cập từ thiết bị mới.</p>
                  </div>
                </div>
                <div className="account-security-row">
                  <div>
                    <strong>Mật khẩu</strong>
                    <span>Đổi lần cuối 18 ngày trước</span>
                  </div>
                  <button type="button" className="secondary-button">Đổi mật khẩu</button>
                </div>
                <div className="account-security-row">
                  <div>
                    <strong>Xác thực hai bước</strong>
                    <span>Chưa bật cho tài khoản minh họa</span>
                  </div>
                  <button type="button" className="secondary-button">Thiết lập</button>
                </div>
              </section>

              <section className="account-section" aria-labelledby="sessions-title">
                <div className="account-section-heading">
                  <div>
                    <h2 id="sessions-title">Phiên đăng nhập</h2>
                    <p>Các thiết bị đang truy cập tài khoản.</p>
                  </div>
                  <button type="button" className="account-text-action">Đăng xuất thiết bị khác</button>
                </div>
                <div className="account-session">
                  <span className="account-session-icon"><Laptop size={19} aria-hidden="true" /></span>
                  <div>
                    <strong>Windows · Chrome</strong>
                    <span>Thiết bị hiện tại · Hà Nội</span>
                  </div>
                  <span className="account-current">Đang hoạt động</span>
                </div>
              </section>
            </>
          )}

          {activeTab === 'access' && (
            <section className="account-section" aria-labelledby="access-title">
              <div className="account-section-heading">
                <div>
                  <h2 id="access-title">Quyền trong không gian làm việc</h2>
                  <p>Vai trò hiện tại xác định các thao tác bạn có thể thực hiện.</p>
                </div>
                <span className="account-role-badge">{role}</span>
              </div>
              {[
                ['Quản lý dự án', 'Tạo, sửa và quản lý các dự án bài toán'],
                ['Giải bài', 'Tạo lời giải và xem phân tích'],
                ['Tìm lỗi', 'Gửi code và xem kết quả gỡ lỗi'],
                ['Mô phỏng 3D', 'Quan sát giải thuật và chạy thử mã C++ trong 3D'],
              ].map(([title, description]) => (
                <div className="account-permission" key={title}>
                  <div>
                    <strong>{title}</strong>
                    <span>{description}</span>
                  </div>
                  <span className="account-permitted">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    Được phép
                  </span>
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
    </section>
  )
}

function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() =>
    authService.getSession(),
  )
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' })
  const [retryCount, setRetryCount] = useState(0)
  const [now] = useState(() => new Date())
  const [theme, setTheme] = useState<Theme>('dark')
  const [activePage, setActivePage] = useState<Page>('overview')
  const [openCreateProjectOnProjects, setOpenCreateProjectOnProjects] =
    useState(false)
  const [pendingSolverSolution, setPendingSolverSolution] =
    useState<PendingSolverSolution>()
  const [projectCount, setProjectCount] = useState(() =>
    projectStore.list().length,
  )
  const [collapsed, setCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [openPanel, setOpenPanel] = useState<'notifications' | 'profile' | null>(
    null,
  )
  const [searchQuery, setSearchQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const isReducedMotion = useReducedMotion()
  const isLoading = loadState.status === 'loading'
  const data = loadState.status === 'ready' ? loadState.data : undefined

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
              : activePage === 'settings'
                ? 'Hồ sơ tài khoản'
                : 'Tổng quan'
    document.title = `TestGen — ${pageTitle}`
  }, [activePage])

  useEffect(() => {
    if (!currentUser) return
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
  }, [currentUser, retryCount])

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

  if (!currentUser) {
    return <AuthPage onAuthenticated={setCurrentUser} />
  }

  return (
    <div className="app-shell" data-theme={theme}>
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileMenuOpen}
        activePage={activePage}
        projectCount={projectCount}
        accountMenuOpen={openPanel === 'profile'}
        user={currentUser!}
        onToggleCollapsed={() => setCollapsed((value) => !value)}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onToggleAccountMenu={() =>
          setOpenPanel((current) => (current === 'profile' ? null : 'profile'))
        }
        onCloseAccountMenu={() => setOpenPanel(null)}
        onNavigate={(page) => {
          setActivePage(page)
          if (page === 'overview') {
            const latest = dashboardService.getOverviewSync()
            setLoadState({ status: 'ready', data: latest })
            setProjectCount(latest.totalProjectCount)
          }
        }}
        onLogout={() => {
          authService.logout()
          setCurrentUser(null)
          setOpenPanel(null)
        }}
      />

      <div className="workspace">
        <header className="topbar">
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
          ) : activePage === 'settings' ? (
            <SettingsPage user={currentUser} onUserChange={setCurrentUser} />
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
          ) : activePage === 'visualizer' ? (
            <Suspense fallback={<div className="generator-loading-page">Đang mở mô phỏng 3D…</div>}>
              <VisualizerPage theme={theme} />
            </Suspense>
          ) : (
            <OverviewHub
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
    </div>
  )
}

export default App
