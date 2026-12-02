import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertCircle,
  Bell,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  Code2,
  FileCode2,
  FlaskConical,
  FolderKanban,
  Gauge,
  KeyRound,
  Laptop,
  LayoutDashboard,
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
import {
  dashboardService,
  type DashboardActivity,
  type DashboardOverview,
  type DashboardRange,
  type ProjectStatus,
  type ProjectSummary,
} from './services/dashboardService'
import type { CodeLanguage } from './lib/codeFile'
import './App.css'

type Theme = 'dark' | 'light'
type Page =
  | 'overview'
  | 'projects'
  | 'solver'
  | 'review'
  | 'generator'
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

const DashboardCharts = lazy(() => import('./DashboardCharts'))
const ProjectsPage = lazy(() => import('./pages/ProjectsPage'))
const SolverPage = lazy(() => import('./SolverPage'))
const DebuggerPage = lazy(() => import('./DebuggerPage'))
const TestGeneratorPage = lazy(() => import('./TestGeneratorPage'))

const projectStatus: Record<
  ProjectStatus,
  { label: string; className: string }
> = {
  verified: { label: 'Đã kiểm chứng', className: 'status--verified' },
  running: { label: 'Đang tạo', className: 'status--running' },
  review: { label: 'Cần rà soát', className: 'status--review' },
}

const activityStatus: Record<
  DashboardActivity['status'],
  { label: string; Icon: LucideIcon; className: string }
> = {
  verified: {
    label: 'Đã kiểm chứng',
    Icon: CheckCircle2,
    className: 'activity-icon--verified',
  },
  created: {
    label: 'Đã cập nhật',
    Icon: FileCode2,
    className: 'activity-icon--created',
  },
  review: {
    label: 'Cần rà soát',
    Icon: AlertCircle,
    className: 'activity-icon--review',
  },
}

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
        id: 'generator',
        label: 'Sinh test',
        Icon: FlaskConical,
        enabled: true,
        page: 'generator',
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
  onToggleCollapsed,
  onCloseMobile,
  onToggleAccountMenu,
  onCloseAccountMenu,
  onNavigate,
}: {
  collapsed: boolean
  mobileOpen: boolean
  activePage: Page
  projectCount: number
  accountMenuOpen: boolean
  onToggleCollapsed: () => void
  onCloseMobile: () => void
  onToggleAccountMenu: () => void
  onCloseAccountMenu: () => void
  onNavigate: (page: Page) => void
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
          <div className="usage-card" aria-label="Mức sử dụng mẫu">
            <div className="usage-topline">
              <span className="usage-icon">
                <Gauge size={16} aria-hidden="true" />
              </span>
              <span className="usage-label">Mức dùng mẫu</span>
              <span className="usage-count">320 / 500</span>
            </div>
            <div
              className="usage-progress"
              role="meter"
              aria-label="Lượt tạo test minh họa"
              aria-valuemin={0}
              aria-valuemax={500}
              aria-valuenow={320}
            >
              <span />
            </div>
            <p className="usage-caption">lượt tạo test trong kỳ</p>
          </div>
          <div className="sidebar-account-wrap">
            <button
              type="button"
              className="sidebar-account"
              aria-label={accountMenuOpen ? 'Đóng menu tài khoản' : 'Mở menu tài khoản của Tài khoản demo'}
              aria-expanded={accountMenuOpen}
              aria-controls="sidebar-account-menu"
              onClick={onToggleAccountMenu}
            >
              <span className="avatar avatar--small" aria-hidden="true">
                TN
              </span>
              <span className="account-copy">
                <strong title="Tài khoản demo">Tài khoản demo</strong>
                <span title="Huấn luyện viên">Huấn luyện viên</span>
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
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </aside>
    </>
  )
}

function MetricCard({
  label,
  value,
  note,
  loading,
}: {
  label: string
  value: string
  note: string
  loading: boolean
}) {
  return (
    <article className="metric-card">
      <p className="metric-label">{label}</p>
      {loading ? (
        <div className="skeleton metric-value-skeleton" aria-hidden="true" />
      ) : (
        <p className="metric-value">{value}</p>
      )}
      <div className="metric-note">
        {loading ? (
          <span className="skeleton metric-note-skeleton" aria-hidden="true" />
        ) : (
          <span>{note}</span>
        )}
      </div>
    </article>
  )
}

function AnalyticsSkeleton() {
  return (
    <>
      <section className="chart-section" aria-hidden="true">
        <div className="skeleton chart-skeleton" />
      </section>
      <section className="chart-section" aria-hidden="true">
        <div className="skeleton distribution-skeleton" />
      </section>
    </>
  )
}

function ProjectLedger({
  projects,
  query,
  loading,
}: {
  projects?: ProjectSummary[]
  query: string
  loading: boolean
}) {
  const filteredProjects = useMemo(() => {
    if (!projects) return []
    const normalizedQuery = query.trim().toLocaleLowerCase('vi')
    if (!normalizedQuery) return projects
    return projects.filter((project) =>
      `${project.name} ${project.code}`
        .toLocaleLowerCase('vi')
        .includes(normalizedQuery),
    )
  }, [projects, query])

  return (
    <section className="project-panel" aria-labelledby="projects-title">
      <div className="project-panel-heading">
        <div>
          <h2 id="projects-title">Dự án đang theo dõi</h2>
          <p className="project-panel-subtitle">
            Trạng thái tạo và kiểm chứng test gần nhất
          </p>
        </div>
        <span className="project-count">
          {loading ? <span className="skeleton count-skeleton" /> : `${projects?.length ?? 0} gần đây`}
        </span>
      </div>

      {loading ? (
        <div className="ledger-skeleton" aria-hidden="true">
          {Array.from({ length: 4 }, (_, index) => (
            <div className="ledger-skeleton-row" key={index}>
              <span className="skeleton skeleton-project" />
              <span className="skeleton skeleton-number" />
              <span className="skeleton skeleton-number" />
              <span className="skeleton skeleton-status" />
            </div>
          ))}
        </div>
      ) : projects && projects.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon">
            <FolderKanban size={21} aria-hidden="true" />
          </span>
          <h3>Chưa có dự án nào</h3>
          <p>Tạo dự án đầu tiên để bắt đầu chuẩn bị bộ test.</p>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="table-empty" role="status">
          Không tìm thấy dự án phù hợp với “{query}”.
        </div>
      ) : (
        <div className="project-table-wrap">
          <span className="table-scroll-hint" aria-hidden="true">
            Vuốt ngang để xem đầy đủ
          </span>
          <div className="project-table-scroll">
          <table className="project-table">
            <thead>
              <tr>
                <th scope="col">Tên dự án</th>
                <th scope="col" className="numeric-heading">
                  Test sinh
                </th>
                <th scope="col" className="numeric-heading">
                  Đã kiểm chứng
                </th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Cập nhật</th>
              </tr>
            </thead>
            <tbody>
              {filteredProjects.map((project) => {
                const status = projectStatus[project.status]
                const completion =
                  project.generated === 0
                    ? 0
                    : Math.round((project.verified / project.generated) * 100)
                return (
                  <tr key={project.id}>
                    <th scope="row">
                      <div className="project-name-cell">
                        <span className="project-monogram" aria-hidden="true">
                          {project.code.slice(0, 2)}
                        </span>
                        <span className="project-name-copy">
                          <strong title={project.name}>{project.name}</strong>
                          <span title={project.code}>{project.code}</span>
                        </span>
                      </div>
                    </th>
                    <td className="numeric-cell">
                      {numberFormat.format(project.generated)}
                    </td>
                    <td className="verified-cell">
                      <span className="verified-count">
                        {numberFormat.format(project.verified)}
                      </span>
                      <progress
                        className="project-progress"
                        value={completion}
                        max={100}
                        aria-label={`${completion}% test đã kiểm chứng`}
                      />
                    </td>
                    <td>
                      <span className={`status-pill ${status.className}`}>
                        <span className="status-dot" aria-hidden="true" />
                        {status.label}
                      </span>
                    </td>
                    <td className="updated-cell">{project.updatedAt}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}
    </section>
  )
}

function RecentActivity({
  activities,
  query,
  loading,
}: {
  activities?: DashboardActivity[]
  query: string
  loading: boolean
}) {
  const filteredActivities = useMemo(() => {
    if (!activities) return []
    const normalizedQuery = query.trim().toLocaleLowerCase('vi')
    if (!normalizedQuery) return activities
    return activities.filter((activity) =>
      `${activity.title} ${activity.project}`
        .toLocaleLowerCase('vi')
        .includes(normalizedQuery),
    )
  }, [activities, query])

  return (
    <section className="activity-section" aria-labelledby="activity-title">
      <div className="activity-heading">
        <div>
          <h2 id="activity-title">Hoạt động gần đây</h2>
        </div>
        {!loading && <span className="activity-period">Trong hôm nay</span>}
      </div>

      {loading ? (
        <div className="activity-skeleton" aria-hidden="true">
          {Array.from({ length: 3 }, (_, index) => (
            <div className="activity-skeleton-row" key={index}>
              <span className="skeleton activity-icon-skeleton" />
              <span className="skeleton activity-line-skeleton" />
              <span className="skeleton activity-time-skeleton" />
            </div>
          ))}
        </div>
      ) : filteredActivities.length > 0 ? (
        <ol className="activity-list">
          {filteredActivities.map((activity) => {
            const state = activityStatus[activity.status]
            const Icon = state.Icon
            return (
              <li key={activity.id} className="activity-row">
                <span className={`activity-icon ${state.className}`}>
                  <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
                </span>
                <div className="activity-copy">
                  <p title={activity.title}>{activity.title}</p>
                  <span title={activity.project}>{activity.project}</span>
                </div>
                <span className="activity-state">{state.label}</span>
                <time className="activity-time">{activity.time}</time>
              </li>
            )
          })}
        </ol>
      ) : (
        <div className="activity-empty" role="status">
          Không có hoạt động khớp với từ khóa này.
        </div>
      )}
    </section>
  )
}

function LoadingError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <section className="load-error" role="alert">
      <span className="load-error-icon">
        <AlertCircle size={21} aria-hidden="true" />
      </span>
      <div>
        <h2>Không thể tải dữ liệu Tổng quan</h2>
        <p>{message}</p>
      </div>
      <button type="button" className="button button--secondary" onClick={onRetry}>
        Thử tải lại
      </button>
    </section>
  )
}

function SettingsPage() {
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'access'>('profile')
  const [name, setName] = useState('Nguyễn Trần')
  const [email, setEmail] = useState('nguyen.tran@example.com')
  const [organization, setOrganization] = useState('CLB lập trình — Đại học Bách Khoa')
  const [role, setRole] = useState('Huấn luyện viên')
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)

  const saveProfile = () => {
    setDirty(false)
    setSaved(true)
  }

  const resetProfile = () => {
    setName('Nguyễn Trần')
    setEmail('nguyen.tran@example.com')
    setOrganization('CLB lập trình — Đại học Bách Khoa')
    setRole('Huấn luyện viên')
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
                  <span className="account-avatar" aria-hidden="true">TN</span>
                  <button type="button" className="account-avatar-edit" aria-label="Thay đổi ảnh đại diện">
                    <Camera size={16} aria-hidden="true" />
                  </button>
                </div>
                <div>
                  <h2 id="profile-identity-title">Nguyễn Trần</h2>
                  <p>{role}</p>
                </div>
                <span className="account-demo-badge">Hồ sơ minh họa</span>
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
                ['Quản lý dự án', 'Tạo, sửa và kiểm tra các dự án test'],
                ['Sinh test', 'Chạy trình sinh và xuất bộ test'],
                ['Giải bài', 'Tạo lời giải và xem phân tích'],
                ['Tìm lỗi', 'Gửi code và xem kết quả gỡ lỗi'],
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
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' })
  const [retryCount, setRetryCount] = useState(0)
  const [now] = useState(() => new Date())
  const [range, setRange] = useState<DashboardRange>('7d')
  const [theme, setTheme] = useState<Theme>('dark')
  const [activePage, setActivePage] = useState<Page>('overview')
  const [activeProjectTitle, setActiveProjectTitle] = useState<string>()
  const [solverInitialProblem, setSolverInitialProblem] = useState<{
    statement: string
    language: CodeLanguage
    code: string
  }>()
  const [projectCount, setProjectCount] = useState(9)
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
      activePage === 'generator'
        ? 'Sinh test'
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
    let active = true
    dashboardService
      .getOverview()
      .then((overview) => {
        if (active) setLoadState({ status: 'ready', data: overview })
      })
      .catch((error: unknown) => {
        if (active) setLoadState({ status: 'error', message: getErrorMessage(error) })
      })

    return () => {
      active = false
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

  const metricCards = data
    ? [
        {
          label: 'Dự án',
          value: numberFormat.format(projectCount),
          note: 'Trong không gian làm việc',
        },
        {
          label: 'Bộ test đã sinh',
          value: numberFormat.format(data.metrics.suitesGenerated),
          note: 'Từ các bài toán mẫu',
        },
        {
          label: 'Test đã kiểm chứng',
          value: numberFormat.format(data.metrics.testsVerified),
          note: 'Đạt tiêu chí xác minh',
        },
        {
          label: 'Tỷ lệ phát hiện lời giải sai',
          value: `${data.metrics.falseSolutionRate.toLocaleString('vi-VN')}%`,
          note: `${numberFormat.format(data.metrics.falseSolutionsCaught)} lời giải sai · +${data.metrics.rateChange.toLocaleString('vi-VN')} điểm`,
        },
      ]
    : [
        { label: 'Dự án', value: '', note: '' },
        { label: 'Bộ test đã sinh', value: '', note: '' },
        { label: 'Test đã kiểm chứng', value: '', note: '' },
        { label: 'Tỷ lệ phát hiện lời giải sai', value: '', note: '' },
      ]

  const today = dateFormat.format(now)
  const motionDuration = isReducedMotion ? 0.12 : 0.18
  const retryLoading = () => {
    setLoadState({ status: 'loading' })
    setRetryCount((count) => count + 1)
  }

  return (
    <div className="app-shell" data-theme={theme}>
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileMenuOpen}
        activePage={activePage}
        projectCount={projectCount}
        accountMenuOpen={openPanel === 'profile'}
        onToggleCollapsed={() => setCollapsed((value) => !value)}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onToggleAccountMenu={() =>
          setOpenPanel((current) => (current === 'profile' ? null : 'profile'))
        }
        onCloseAccountMenu={() => setOpenPanel(null)}
        onNavigate={(page) => {
          setActivePage(page)
          if (page === 'generator') {
            setActiveProjectTitle(undefined)
            setSolverInitialProblem(undefined)
          }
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
              placeholder="Tìm dự án, bộ test..."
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
                aria-label="Thông báo, 2 mục cần chú ý"
                aria-expanded={openPanel === 'notifications'}
                aria-controls="notification-popover"
                onClick={() =>
                  setOpenPanel((current) =>
                    current === 'notifications' ? null : 'notifications',
                  )
                }
              >
                <Bell size={18} aria-hidden="true" />
                <span className="notification-dot" aria-hidden="true" />
              </button>
              <AnimatePresence>
                {openPanel === 'notifications' && (
                  <motion.section
                    id="notification-popover"
                    className="popover notification-popover"
                    aria-label="Thông báo mẫu"
                    initial={{ opacity: 0, y: isReducedMotion ? 0 : -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: isReducedMotion ? 0 : -5 }}
                    transition={{ duration: motionDuration }}
                  >
                    <div className="popover-heading">
                      <div>
                        <h2>Thông báo</h2>
                        <span>2 mục cần chú ý · dữ liệu mẫu</span>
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
                    <div className="notification-item">
                      <span className="notification-mark notification-mark--amber">
                        <AlertCircle size={15} aria-hidden="true" />
                      </span>
                      <p>
                        <strong>Đường đi ít tốn kém</strong>
                        <span>Còn 13 test cần rà soát.</span>
                      </p>
                    </div>
                    <div className="notification-item">
                      <span className="notification-mark notification-mark--link">
                        <CheckCircle2 size={15} aria-hidden="true" />
                      </span>
                      <p>
                        <strong>Dãy con tăng dài nhất</strong>
                        <span>Đã kiểm chứng xong bộ test mẫu.</span>
                      </p>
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
                onOpenProject={(project) => {
                  setActiveProjectTitle(project.name)
                  setSolverInitialProblem(undefined)
                  setActivePage('generator')
                }}
                onProjectCountChange={setProjectCount}
              />
            </Suspense>
          ) : activePage === 'settings' ? (
            <SettingsPage />
          ) : activePage === 'solver' ? (
            <Suspense fallback={<div className="generator-loading-page">Đang mở trình giải bài…</div>}>
              <SolverPage
                theme={theme}
                onUseAsSampleCode={(problem) => {
                  setSolverInitialProblem(problem)
                  setActiveProjectTitle(undefined)
                  setActivePage('generator')
                }}
              />
            </Suspense>
          ) : activePage === 'review' ? (
            <Suspense fallback={<div className="generator-loading-page">Đang mở công cụ tìm lỗi…</div>}>
              <DebuggerPage theme={theme} />
            </Suspense>
          ) : activePage === 'generator' ? (
            <Suspense fallback={<div className="generator-loading-page">Đang mở trình sinh test…</div>}>
              <TestGeneratorPage
                key={
                  activeProjectTitle
                    ? `project:${activeProjectTitle}`
                    : solverInitialProblem
                      ? 'solver-context'
                      : 'standalone'
                }
                theme={theme}
                initialProjectTitle={activeProjectTitle}
                initialProblem={solverInitialProblem}
              />
            </Suspense>
          ) : (
          <div className="dashboard-content">
            <div className="page-heading">
              <div>
                <p className="page-date">{today}</p>
                <h1>Tổng quan</h1>
                <p className="page-description">
                  Tạo và kiểm chứng bộ test cho các bài toán lập trình.
                </p>
              </div>
              <div className="sample-data-badge">
                <span className="sample-data-dot" aria-hidden="true" />
                Dữ liệu minh họa
              </div>
            </div>

            {loadState.status === 'error' && (
              <LoadingError
                message={loadState.message}
                onRetry={retryLoading}
              />
            )}

            {loadState.status !== 'error' && (
              <>
                <section className="metrics-grid" aria-label="Chỉ số tổng quan">
                  {metricCards.map((metric) => (
                    <MetricCard
                      key={metric.label}
                      label={metric.label}
                      value={metric.value}
                      note={metric.note}
                      loading={isLoading}
                    />
                  ))}
                </section>

                <div className="overview-grid" aria-busy={isLoading}>
                  <ProjectLedger
                    projects={data?.projects}
                    query={searchQuery}
                    loading={isLoading}
                  />
                  <aside className="analytics-column" aria-label="Phân tích bộ test">
                    <Suspense fallback={<AnalyticsSkeleton />}>
                      <DashboardCharts
                        overview={data}
                        range={range}
                        onRangeChange={setRange}
                        loading={isLoading}
                      />
                    </Suspense>
                  </aside>
                </div>

                <RecentActivity
                  activities={data?.activities}
                  query={searchQuery}
                  loading={isLoading}
                />
              </>
            )}

          </div>
          )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  )
}

export default App
