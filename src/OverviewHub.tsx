import { useMemo } from 'react'
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Box,
  Code2,
  FolderKanban,
  Plus,
  type LucideIcon,
} from 'lucide-react'
import type { Project } from './lib/api'
import { GlassOptic } from './components/GlassOptic'
import type { ActivityTool, LocalActivity } from './services/activityStore'
import {
  formatRelativeTimestamp,
  type DashboardOverview,
  type OverviewProjectItem,
  type ProjectDifficulty,
  type ProjectStatus,
} from './services/dashboardService'

export type OverviewTargetPage =
  | 'projects'
  | 'solver'
  | 'review'
  | 'visualizer'

type OverviewHubProps = {
  theme?: 'dark' | 'light'
  today: string
  overview?: DashboardOverview
  loading: boolean
  errorMessage?: string
  searchQuery: string
  onRetry: () => void
  onClearSearch: () => void
  onNavigate: (page: OverviewTargetPage) => void
  onCreateProject: () => void
  onOpenProject: (project: Project) => void
  onOpenActivity: (activity: LocalActivity) => void
  onClearActivities: () => void
}

const numberFormat = new Intl.NumberFormat('vi-VN')

const difficultyLabels: Record<ProjectDifficulty, string> = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
  'very-hard': 'Rất khó',
}

const projectStatusMeta: Record<
  ProjectStatus,
  { label: string; className: string }
> = {
  draft: { label: 'Nháp', className: 'status--draft' },
  running: { label: 'Đang tạo', className: 'status--running' },
  verified: { label: 'Đã kiểm chứng', className: 'status--verified' },
  error: { label: 'Cần xử lý', className: 'status--error' },
}

const toolIcons: Record<ActivityTool, LucideIcon> = {
  projects: FolderKanban,
  solver: BookOpen,
  review: Code2,
  visualizer: Box,
}

const toolLaunchers: {
  id: OverviewTargetPage
  title: string
  capability: string
  description: string
  cta: string
  Icon: LucideIcon
}[] = [
  {
    id: 'solver',
    title: 'Giải bài',
    capability: 'Đề bài · PDF · Video',
    description:
      'Đọc đề từ văn bản, PDF, DOCX hoặc ảnh; gợi ý từng bước, tạo bản giải thích trực quan và video.',
    cta: 'Mở Giải bài',
    Icon: BookOpen,
  },
  {
    id: 'review',
    title: 'Tìm lỗi',
    capability: 'Mã nguồn · Diff · Test sai',
    description:
      'Phân tích code theo từng dòng, chỉ rõ tràn số, sai chỉ số mảng, thuật toán và đề xuất bản vá.',
    cta: 'Mở Tìm lỗi',
    Icon: Code2,
  },
  {
    id: 'visualizer',
    title: 'Mô phỏng 3D',
    capability: 'Giải thuật · C++ 3D',
    description:
      'Quan sát từng bước chạy giải thuật mẫu hoặc chạy thử mã C++ trực tiếp trong không gian 3D.',
    cta: 'Mở Mô phỏng 3D',
    Icon: Box,
  },
]

const workflowRecipes: {
  id: string
  title: string
  description: string
  action: 'solver' | 'create-project' | 'review' | 'visualizer'
}[] = [
  {
    id: 'solver-to-visualizer',
    title: 'Giải bài → Mô phỏng 3D',
    description:
      'Nắm vững ý tưởng từ trình Giải bài rồi quan sát từng bước chạy giải thuật trực tiếp trong 3D.',
    action: 'visualizer',
  },
  {
    id: 'project-to-solver',
    title: 'Tạo dự án → Lưu lời giải',
    description:
      'Tạo bài toán mới, gắn thẻ chủ đề và quản lý các lời giải đã lưu tại một chỗ.',
    action: 'create-project',
  },
  {
    id: 'debug-with-failed-test',
    title: 'Code lỗi → Phân tích diff',
    description:
      'Dán mã nguồn cùng test chạy sai để khoanh vùng dòng lỗi và xem cách sửa.',
    action: 'review',
  },
]

function LoadingError({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  return (
    <section className="load-error" role="alert">
      <span className="load-error-icon">
        <AlertCircle size={21} aria-hidden="true" />
      </span>
      <div>
        <h2>Không thể tải dữ liệu Tổng quan</h2>
        <p>{message}</p>
      </div>
      <button
        type="button"
        className="button button--secondary"
        onClick={onRetry}
      >
        Thử tải lại
      </button>
    </section>
  )
}

function StatsStrip({
  stats,
  loading,
}: {
  stats?: DashboardOverview['stats']
  loading: boolean
}) {
  const items = [
    {
      label: 'Dự án',
      value: stats ? numberFormat.format(stats.totalProjects) : '',
      note: 'Trong không gian làm việc',
    },
    {
      label: 'Cần xử lý',
      value: stats ? numberFormat.format(stats.needsAttention) : '',
      note: 'Trạng thái nháp hoặc có lỗi',
    },
    {
      label: 'Đã kiểm chứng',
      value: stats ? numberFormat.format(stats.verifiedProjects) : '',
      note: 'Dự án đã hoàn thiện',
    },
    {
      label: 'Hoạt động đã ghi',
      value: stats ? numberFormat.format(stats.recentActions) : '',
      note: 'Lưu cục bộ trên thiết bị này',
    },
  ]

  return (
    <dl className="overview-stats-strip" aria-label="Tóm tắt không gian làm việc">
      {items.map((item) => (
        <div className="overview-stat" key={item.label}>
          <dt>{item.label}</dt>
          <dd>
            {loading ? (
              <span
                className="skeleton overview-stat-skeleton"
                aria-hidden="true"
              />
            ) : (
              <span className="overview-stat-value">{item.value}</span>
            )}
            <span className="overview-stat-note">{item.note}</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

function ProjectLedger({
  projects,
  totalProjectCount,
  query,
  loading,
  onClearSearch,
  onNavigate,
  onCreateProject,
  onOpenProject,
}: {
  projects?: OverviewProjectItem[]
  totalProjectCount: number
  query: string
  loading: boolean
  onClearSearch: () => void
  onNavigate: (page: OverviewTargetPage) => void
  onCreateProject: () => void
  onOpenProject: (project: Project) => void
}) {
  const filteredProjects = useMemo(() => {
    if (!projects) return []
    const normalizedQuery = query.trim().toLocaleLowerCase('vi')
    if (!normalizedQuery) return projects
    return projects.filter((project) =>
      `${project.name} ${project.code} ${project.tags.join(' ')}`
        .toLocaleLowerCase('vi')
        .includes(normalizedQuery),
    )
  }, [projects, query])

  return (
    <section className="project-panel" aria-labelledby="projects-title">
      <div className="project-panel-heading">
        <div>
          <h2 id="projects-title">Dự án gần đây</h2>
          <p className="project-panel-subtitle">
            Chọn một dự án để tiếp tục làm việc trong trình Giải bài
          </p>
        </div>
        {loading ? (
          <span className="skeleton count-skeleton" aria-hidden="true" />
        ) : (
          <button
            type="button"
            className="ledger-link-button"
            onClick={() => onNavigate('projects')}
          >
            <span>Xem tất cả ({numberFormat.format(totalProjectCount)})</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        )}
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
      ) : totalProjectCount === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon">
            <FolderKanban size={21} aria-hidden="true" />
          </span>
          <h3>Chưa có dự án bài toán nào</h3>
          <p>
            Tạo dự án đầu tiên để lưu đề bài và lời giải, hoặc mở ngay công cụ
            Giải bài với đề mẫu có sẵn.
          </p>
          <div className="empty-state-actions">
            <button
              type="button"
              className="button ledger-button--primary"
              onClick={onCreateProject}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Tạo dự án đầu tiên</span>
            </button>
            <button
              type="button"
              className="button ledger-button--secondary"
              onClick={() => onNavigate('solver')}
            >
              <BookOpen size={16} aria-hidden="true" />
              <span>Mở Giải bài</span>
            </button>
          </div>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="table-empty" role="status">
          <p>Không tìm thấy dự án phù hợp với “{query}”.</p>
          <button
            type="button"
            className="button ledger-button--secondary"
            onClick={onClearSearch}
          >
            Xóa từ khóa tìm kiếm
          </button>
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
                  <th scope="col">Độ khó</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Cập nhật</th>
                </tr>
              </thead>
              <tbody>
                {filteredProjects.map((item) => {
                  const status = projectStatusMeta[item.status]
                  const monogram = item.name.trim().slice(0, 2).toUpperCase() || item.code.slice(0, 2)
                  const subtitle =
                    item.tags.length > 0
                      ? item.tags.slice(0, 2).join(' · ')
                      : item.code
                  return (
                    <tr
                      key={item.id}
                      className="project-table-row--interactive"
                      onClick={() => onOpenProject(item.project)}
                    >
                      <th scope="row">
                        <button
                          type="button"
                          className="project-row-trigger"
                          onClick={(event) => {
                            event.stopPropagation()
                            onOpenProject(item.project)
                          }}
                        >
                          <span className="project-monogram" aria-hidden="true">
                            {monogram}
                          </span>
                          <span className="project-name-copy">
                            <strong title={item.name}>{item.name}</strong>
                            <span title={subtitle}>{subtitle}</span>
                          </span>
                          <ArrowUpRight
                            size={15}
                            className="project-row-arrow"
                            aria-hidden="true"
                          />
                        </button>
                      </th>
                      <td className="difficulty-cell">
                        {difficultyLabels[item.difficulty]}
                      </td>
                      <td>
                        <span className={`status-pill ${status.className}`}>
                          <span className="status-dot" aria-hidden="true" />
                          {status.label}
                        </span>
                      </td>
                      <td className="updated-cell">{item.updatedLabel}</td>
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

function RecentActivityPanel({
  activities,
  query,
  loading,
  onOpenActivity,
  onClearActivities,
}: {
  activities?: LocalActivity[]
  query: string
  loading: boolean
  onOpenActivity: (activity: LocalActivity) => void
  onClearActivities: () => void
}) {
  const filteredActivities = useMemo(() => {
    if (!activities) return []
    const normalizedQuery = query.trim().toLocaleLowerCase('vi')
    const matched = normalizedQuery
      ? activities.filter((activity) =>
          `${activity.title} ${activity.detail} ${activity.projectName ?? ''}`
            .toLocaleLowerCase('vi')
            .includes(normalizedQuery),
        )
      : activities
    return matched.slice(0, 6)
  }, [activities, query])

  const hasAny = (activities?.length ?? 0) > 0

  return (
    <section className="activity-section" aria-labelledby="activity-title">
      <div className="activity-heading">
        <div>
          <h2 id="activity-title">Hoạt động gần đây</h2>
        </div>
        {!loading && hasAny && (
          <button
            type="button"
            className="text-action-button"
            onClick={onClearActivities}
          >
            Xóa lịch sử
          </button>
        )}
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
            const Icon = toolIcons[activity.tool] ?? FolderKanban
            const kindClass =
              activity.kind === 'completed'
                ? 'activity-icon--verified'
                : activity.kind === 'issue'
                  ? 'activity-icon--review'
                  : 'activity-icon--created'
            return (
              <li key={activity.id} className="activity-item">
                <button
                  type="button"
                  className="activity-row-button"
                  onClick={() => onOpenActivity(activity)}
                >
                  <span className={`activity-icon ${kindClass}`}>
                    <Icon size={15} strokeWidth={1.9} aria-hidden="true" />
                  </span>
                  <span className="activity-copy">
                    <span className="activity-copy-title" title={activity.title}>
                      {activity.title}
                    </span>
                    <span className="activity-copy-detail" title={activity.detail}>
                      {activity.detail}
                    </span>
                  </span>
                  <time
                    className="activity-time"
                    dateTime={activity.createdAt}
                  >
                    {formatRelativeTimestamp(activity.createdAt)}
                  </time>
                </button>
              </li>
            )
          })}
        </ol>
      ) : (
        <div className="activity-empty" role="status">
          {query.trim()
            ? 'Không có hoạt động khớp với từ khóa này.'
            : 'Chưa có thao tác nào được ghi nhận. Khi bạn tạo dự án, giải bài, tìm lỗi hoặc chạy mô phỏng 3D, nhật ký sẽ tự xuất hiện tại đây.'}
        </div>
      )}
    </section>
  )
}

function WorkflowShortcuts({
  onNavigate,
  onCreateProject,
}: {
  onNavigate: (page: OverviewTargetPage) => void
  onCreateProject: () => void
}) {
  return (
    <section className="workflow-section" aria-labelledby="workflows-title">
      <div className="workflow-heading">
        <h2 id="workflows-title">Luồng làm việc nối tiếp</h2>
        <p>Đi nhanh theo các bước kết hợp công cụ trong hệ thống</p>
      </div>
      <ul className="workflow-list">
        {workflowRecipes.map((recipe) => (
          <li key={recipe.id}>
            <button
              type="button"
              className="workflow-item"
              onClick={() => {
                if (recipe.action === 'create-project') {
                  onCreateProject()
                } else {
                  onNavigate(recipe.action)
                }
              }}
            >
              <span className="workflow-item-copy">
                <strong>{recipe.title}</strong>
                <span>{recipe.description}</span>
              </span>
              <ArrowRight
                size={16}
                className="workflow-item-arrow"
                aria-hidden="true"
              />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function OverviewHub({
  theme = 'dark',
  today,
  overview,
  loading,
  errorMessage,
  searchQuery,
  onRetry,
  onClearSearch,
  onNavigate,
  onCreateProject,
  onOpenProject,
  onOpenActivity,
  onClearActivities,
}: OverviewHubProps) {
  return (
    <div className="dashboard-content">
      <div className="page-heading">
        <div>
          <h1>Tổng quan</h1>
          <p className="page-description">
            {today} · Quản lý dự án bài toán và khởi động nhanh các công cụ lập
            trình thi đấu.
          </p>
        </div>
        <div className="page-heading-actions">
          <button
            type="button"
            className="button button--primary"
            onClick={onCreateProject}
          >
            <Plus size={16} aria-hidden="true" />
            <span>Tạo dự án mới</span>
          </button>
          <button
            type="button"
            className="button button--secondary"
            onClick={() => onNavigate('solver')}
          >
            <BookOpen size={16} aria-hidden="true" />
            <span>Mở Giải bài</span>
          </button>
        </div>
      </div>

      {errorMessage ? (
        <LoadingError message={errorMessage} onRetry={onRetry} />
      ) : (
        <>
          <StatsStrip stats={overview?.stats} loading={loading} />

          <section
            className="tool-launcher-section"
            aria-labelledby="tools-title"
          >
            <div className="section-inline-heading">
              <h2 id="tools-title">Công cụ làm việc</h2>
            </div>
            <div className="tool-launcher-grid">
              {toolLaunchers.map((tool) => {
                const Icon = tool.Icon
                return (
                  <button
                    key={tool.id}
                    type="button"
                    className="tool-card"
                    onClick={() => onNavigate(tool.id)}
                  >
                    <GlassOptic tone={theme} blur={16} liquid />
                    <div className="tool-card-top">
                      <span className="tool-card-icon" aria-hidden="true">
                        <Icon size={18} strokeWidth={1.85} />
                      </span>
                      <span className="tool-card-capability">
                        {tool.capability}
                      </span>
                    </div>
                    <strong className="tool-card-title">{tool.title}</strong>
                    <p className="tool-card-description">{tool.description}</p>
                    <span className="tool-card-cta">
                      <span>{tool.cta}</span>
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          <div className="overview-grid" aria-busy={loading}>
            <ProjectLedger
              projects={overview?.projects}
              totalProjectCount={overview?.totalProjectCount ?? 0}
              query={searchQuery}
              loading={loading}
              onClearSearch={onClearSearch}
              onNavigate={onNavigate}
              onCreateProject={onCreateProject}
              onOpenProject={onOpenProject}
            />
            <aside
              className="overview-side-column"
              aria-label="Hoạt động và luồng kết nối"
            >
              <RecentActivityPanel
                activities={overview?.activities}
                query={searchQuery}
                loading={loading}
                onOpenActivity={onOpenActivity}
                onClearActivities={onClearActivities}
              />
              <WorkflowShortcuts
                onNavigate={onNavigate}
                onCreateProject={onCreateProject}
              />
            </aside>
          </div>
        </>
      )}
    </div>
  )
}
