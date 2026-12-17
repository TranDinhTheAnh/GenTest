import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import {
  AlertCircle,
  FolderOpen,
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import { ProjectCard } from '../components/ProjectCard'
import {
  api,
  type Project,
  type ProjectDifficulty,
  type ProjectStatus,
  type SolverLanguage,
} from '../lib/api'
import './ProjectsPage.css'

type StatusFilter = 'all' | ProjectStatus
type SortOption = 'updated' | 'name' | 'difficulty'
type ProjectView = 'grid' | 'list'
type LoadState = 'loading' | 'ready' | 'error'
type DialogMode = 'create' | 'delete' | null

const pageSize = 12
const numberFormat = new Intl.NumberFormat('vi-VN')
const relativeTime = new Intl.RelativeTimeFormat('vi-VN', { numeric: 'auto' })
const collator = new Intl.Collator('vi', { sensitivity: 'base' })
const difficultyRank: Record<ProjectDifficulty, number> = {
  easy: 0,
  medium: 1,
  hard: 2,
  'very-hard': 3,
}

const statusTabs: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'draft', label: 'Nháp' },
  { id: 'running', label: 'Đang sinh' },
  { id: 'verified', label: 'Đã kiểm chứng' },
  { id: 'error', label: 'Lỗi' },
]

function formatRelativeTime(date: string) {
  const elapsedSeconds = Math.max(0, (Date.now() - new Date(date).getTime()) / 1000)
  const units: { value: Intl.RelativeTimeFormatUnit; seconds: number }[] = [
    { value: 'year', seconds: 31_536_000 },
    { value: 'month', seconds: 2_592_000 },
    { value: 'week', seconds: 604_800 },
    { value: 'day', seconds: 86_400 },
    { value: 'hour', seconds: 3_600 },
    { value: 'minute', seconds: 60 },
  ]
  const unit = units.find((item) => elapsedSeconds >= item.seconds)
  if (!unit) return 'vừa xong'
  return relativeTime.format(-Math.floor(elapsedSeconds / unit.seconds), unit.value)
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.trim()) return error.message
  return 'Không thể hoàn tất thao tác với dự án. Vui lòng thử lại.'
}

function isSortOption(value: string): value is SortOption {
  return value === 'updated' || value === 'name' || value === 'difficulty'
}

function isStatusFilter(value: string): value is StatusFilter {
  return statusTabs.some((tab) => tab.id === value)
}

type ProjectsPageProps = {
  onOpenProject: (project: Project) => void
  onProjectCountChange: (count: number) => void
  pendingSolution?: {
    projectName: string
    statement: string
    language: SolverLanguage
    code: string
  }
  onPendingSolutionSaved: () => void
}

function ProjectsPage({
  onOpenProject,
  onProjectCountChange,
  pendingSolution,
  onPendingSolutionSaved,
}: ProjectsPageProps) {
  const [projects, setProjects] = useState<Project[]>([])
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [loadError, setLoadError] = useState('')
  const [retryLoadCount, setRetryLoadCount] = useState(0)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [sortOption, setSortOption] = useState<SortOption>('updated')
  const [projectView, setProjectView] = useState<ProjectView>('list')
  const [visibleCount, setVisibleCount] = useState(pageSize)
  const [dialogMode, setDialogMode] = useState<DialogMode>(() =>
    pendingSolution ? 'create' : null,
  )
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null)
  const [formError, setFormError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [pendingSaveProjectId, setPendingSaveProjectId] = useState('')
  const [retryingIds, setRetryingIds] = useState<Set<string>>(() => new Set())
  const [newName, setNewName] = useState(() => pendingSolution?.projectName ?? '')
  const [newTags, setNewTags] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const cancelDeleteRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let active = true
    api
      .getProjects()
      .then((loadedProjects) => {
        if (!active) return
        setProjects(loadedProjects)
        setLoadError('')
        setLoadState('ready')
      })
      .catch((error: unknown) => {
        if (!active) return
        setLoadError(getErrorMessage(error))
        setLoadState('error')
      })

    return () => {
      active = false
    }
  }, [retryLoadCount])

  useEffect(() => {
    if (loadState === 'ready') onProjectCountChange(projects.length)
  }, [loadState, onProjectCountChange, projects.length])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 180)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    const handleSlashShortcut = (event: KeyboardEvent) => {
      const target = event.target
      const isEditing =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target instanceof HTMLSelectElement)
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !isEditing) {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleSlashShortcut)
    return () => window.removeEventListener('keydown', handleSlashShortcut)
  }, [])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (dialogMode && !dialog.open) dialog.showModal()
    if (!dialogMode && dialog.open) dialog.close()
    if (dialogMode === 'create') nameInputRef.current?.focus()
    if (dialogMode === 'delete') cancelDeleteRef.current?.focus()
  }, [dialogMode])

  const statusCounts = useMemo(
    () => ({
      all: projects.length,
      draft: projects.filter((project) => project.status === 'draft').length,
      running: projects.filter((project) => project.status === 'running').length,
      verified: projects.filter((project) => project.status === 'verified').length,
      error: projects.filter((project) => project.status === 'error').length,
    }),
    [projects],
  )

  const filteredProjects = useMemo(() => {
    const normalizedQuery = debouncedQuery.toLocaleLowerCase('vi')
    const matchingProjects = projects.filter((project) => {
      const matchesStatus =
        statusFilter === 'all' || project.status === statusFilter
      const searchableText = `${project.name} ${project.tags.join(' ')}`.toLocaleLowerCase(
        'vi',
      )
      return matchesStatus && searchableText.includes(normalizedQuery)
    })

    return matchingProjects.sort((first, second) => {
      if (sortOption === 'name') return collator.compare(first.name, second.name)
      if (sortOption === 'difficulty') {
        return (
          difficultyRank[first.difficulty] - difficultyRank[second.difficulty] ||
          collator.compare(first.name, second.name)
        )
      }
      return Date.parse(second.updatedAt) - Date.parse(first.updatedAt)
    })
  }, [debouncedQuery, projects, sortOption, statusFilter])

  const visibleProjects = filteredProjects.slice(0, visibleCount)
  const retryLoading = () => {
    setLoadError('')
    setLoadState('loading')
    setRetryLoadCount((count) => count + 1)
  }

  const closeDialog = () => {
    setDialogMode(null)
    setDeleteTarget(null)
    setFormError('')
  }

  const openCreateDialog = () => {
    setNewName(pendingSolution?.projectName ?? '')
    setNewTags('')
    setFormError('')
    setDialogMode('create')
  }

  const openDeleteDialog = (project: Project) => {
    setDeleteTarget(project)
    setFormError('')
    setDialogMode('delete')
  }

  const handleCreateProject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!newName.trim()) {
      setFormError('Nhập tên dự án trước khi tiếp tục.')
      nameInputRef.current?.focus()
      return
    }

    setIsSubmitting(true)
    setFormError('')
    try {
      const project = pendingSolution && pendingSaveProjectId
        ? await api.getProject(pendingSaveProjectId)
        : await api.createProject({
            name: newName,
            difficulty: 'medium',
            tags: newTags
              .split(',')
              .map((tag) => tag.trim())
              .filter(Boolean),
          })
      if (pendingSolution && !pendingSaveProjectId) {
        setPendingSaveProjectId(project.id)
        setProjects((current) => [project, ...current])
        onProjectCountChange(projects.length + 1)
        await api.saveSolverSolution({
          projectId: project.id,
          statement: pendingSolution.statement,
          language: pendingSolution.language,
          code: pendingSolution.code,
        })
        setPendingSaveProjectId('')
        onPendingSolutionSaved()
        closeDialog()
        setNotice(`Đã tạo dự án “${project.name}” và lưu lời giải vào đó.`)
        return
      }
      if (pendingSolution) {
        await api.saveSolverSolution({
          projectId: project.id,
          statement: pendingSolution.statement,
          language: pendingSolution.language,
          code: pendingSolution.code,
        })
        setPendingSaveProjectId('')
        onPendingSolutionSaved()
        closeDialog()
        setNotice(`Đã lưu lời giải vào dự án “${project.name}”.`)
        return
      }
      setProjects((current) => [project, ...current])
      closeDialog()
      setNotice(`Đã tạo dự án “${project.name}”.`)
      onOpenProject(project)
    } catch (error: unknown) {
      setFormError(getErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  const duplicateProject = async (project: Project) => {
    setActionError('')
    setNotice('')
    try {
      const duplicate = await api.duplicateProject(project.id)
      setProjects((current) => [duplicate, ...current])
      setNotice(`Đã nhân bản “${project.name}”.`)
    } catch (error: unknown) {
      setActionError(getErrorMessage(error))
    }
  }

  const exportProject = async (project: Project) => {
    setActionError('')
    setNotice('')
    try {
      const archive = await api.exportProject(project.id)
      const url = URL.createObjectURL(archive)
      const link = document.createElement('a')
      link.href = url
      link.download = `project-${project.id}.zip`
      document.body.append(link)
      link.click()
      window.setTimeout(() => {
        link.remove()
        URL.revokeObjectURL(url)
      }, 1000)
      setNotice(`Đã xuất ZIP cho “${project.name}”.`)
    } catch (error: unknown) {
      setActionError(getErrorMessage(error))
    }
  }

  const deleteProject = async () => {
    if (!deleteTarget) return
    setIsSubmitting(true)
    setFormError('')
    try {
      await api.deleteProject(deleteTarget.id)
      setProjects((current) =>
        current.filter((project) => project.id !== deleteTarget.id),
      )
      setNotice(`Đã xóa “${deleteTarget.name}”.`)
      closeDialog()
    } catch (error: unknown) {
      setFormError(getErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  const retryProject = async (project: Project) => {
    setActionError('')
    setRetryingIds((current) => new Set(current).add(project.id))
    try {
      const retriedProject = await api.retryProject(project.id)
      setProjects((current) =>
        current.map((item) => (item.id === retriedProject.id ? retriedProject : item)),
      )
      setNotice(`Đã bắt đầu sinh lại “${project.name}”.`)
    } catch (error: unknown) {
      setActionError(getErrorMessage(error))
    } finally {
      setRetryingIds((current) => {
        const next = new Set(current)
        next.delete(project.id)
        return next
      })
    }
  }

  const clearFilters = () => {
    setQuery('')
    setDebouncedQuery('')
    setStatusFilter('all')
    setSortOption('updated')
    setVisibleCount(pageSize)
  }

  const onDialogClose = () => {
    setDialogMode(null)
    setDeleteTarget(null)
  }

  return (
    <section className="projects-page" aria-labelledby="projects-title">
      <header className="projects-page__heading">
        <div>
          <h1 id="projects-title">Dự án</h1>
          <p>{pendingSolution
            ? 'Tạo dự án mới để lưu lời giải vừa tạo.'
            : `${numberFormat.format(projects.length)} dự án`}
          </p>
        </div>
        <button
          className="projects-page__create-button"
          type="button"
          onClick={openCreateDialog}
        >
          <Plus size={18} aria-hidden="true" />
          Tạo dự án mới
        </button>
      </header>

      <section className="projects-toolbar" aria-label="Tìm kiếm, lọc và sắp xếp dự án">
        <form
          className="projects-search"
          role="search"
          onSubmit={(event) => event.preventDefault()}
        >
          <Search size={18} aria-hidden="true" />
          <label className="sr-only" htmlFor="projects-search-input">
            Tìm theo tên bài hoặc thẻ chủ đề
          </label>
          <input
            ref={searchRef}
            id="projects-search-input"
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setVisibleCount(pageSize)
            }}
            placeholder="Tìm tên bài hoặc thẻ chủ đề"
            autoComplete="off"
          />
          <kbd aria-hidden="true">/</kbd>
          {query && (
            <button
              type="button"
              className="projects-search__clear"
              aria-label="Xóa nội dung tìm kiếm"
              onClick={() => {
                setQuery('')
                setDebouncedQuery('')
                searchRef.current?.focus()
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </form>

        <div className="projects-toolbar__actions">
          <label className="projects-control">
            <span className="sr-only">Lọc theo trạng thái</span>
            <select
              aria-label="Lọc theo trạng thái"
              value={statusFilter}
              onChange={(event) => {
                if (isStatusFilter(event.target.value)) {
                  setStatusFilter(event.target.value)
                  setVisibleCount(pageSize)
                }
              }}
            >
              {statusTabs.map((tab) => (
                <option key={tab.id} value={tab.id}>
                  {tab.label} ({numberFormat.format(statusCounts[tab.id])})
                </option>
              ))}
            </select>
          </label>
          <label className="projects-control">
            <span className="sr-only">Sắp xếp dự án</span>
            <select
              aria-label="Sắp xếp dự án"
              value={sortOption}
              onChange={(event) => {
                if (isSortOption(event.target.value)) setSortOption(event.target.value)
              }}
            >
              <option value="updated">Mới cập nhật</option>
              <option value="name">Tên A-Z</option>
              <option value="difficulty">Độ khó</option>
            </select>
          </label>
          <div className="projects-view-toggle" role="group" aria-label="Kiểu hiển thị dự án">
            <button
              type="button"
              aria-label="Hiển thị dạng lưới"
              aria-pressed={projectView === 'grid'}
              onClick={() => setProjectView('grid')}
            >
              <LayoutGrid size={17} aria-hidden="true" />
              <span>Lưới</span>
            </button>
            <button
              type="button"
              aria-label="Hiển thị dạng danh sách"
              aria-pressed={projectView === 'list'}
              onClick={() => setProjectView('list')}
            >
              <List size={17} aria-hidden="true" />
              <span>Danh sách</span>
            </button>
          </div>
        </div>
      </section>

      {actionError && (
        <div className="projects-feedback projects-feedback--error" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{actionError}</span>
          <button type="button" aria-label="Đóng thông báo lỗi" onClick={() => setActionError('')}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {notice && (
        <p className="projects-feedback projects-feedback--success" role="status">
          {notice}
        </p>
      )}

      <div
        className="projects-results"
        id="projects-panel"
        aria-busy={loadState === 'loading'}
      >
        {loadState === 'loading' && (
          <div
            className={`projects-grid projects-grid--${projectView}`}
            aria-label="Đang tải dự án"
          >
            {Array.from({ length: 6 }, (_, index) => (
              <div className="projects-skeleton" key={index} aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </div>
            ))}
          </div>
        )}

        {loadState === 'error' && (
          <div className="projects-empty projects-empty--error" role="alert">
            <AlertCircle size={28} aria-hidden="true" />
            <h2>Không tải được dự án</h2>
            <p>{loadError}</p>
            <button type="button" onClick={retryLoading}>
              <RotateCcw size={16} aria-hidden="true" />
              Thử lại
            </button>
          </div>
        )}

        {loadState === 'ready' && projects.length === 0 && (
          <div className="projects-empty">
            <FolderOpen size={30} aria-hidden="true" />
            <h2>Chưa có dự án nào</h2>
            <p>Tạo dự án đầu tiên để bắt đầu chuẩn bị bộ test cho đề bài.</p>
            <button type="button" onClick={openCreateDialog}>
              <Plus size={17} aria-hidden="true" />
              Tạo dự án đầu tiên
            </button>
          </div>
        )}

        {loadState === 'ready' && projects.length > 0 && filteredProjects.length === 0 && (
          <div className="projects-empty">
            <Search size={28} aria-hidden="true" />
            <h2>Không tìm thấy dự án phù hợp</h2>
            <p>Thử đổi từ khóa hoặc xóa bộ lọc để xem lại toàn bộ dự án.</p>
            <button type="button" onClick={clearFilters}>
              Xóa bộ lọc
            </button>
          </div>
        )}

        {loadState === 'ready' && filteredProjects.length > 0 && (
          <>
            <p className="projects-results__count" role="status" aria-live="polite">
              Hiển thị {numberFormat.format(visibleProjects.length)} /{' '}
              {numberFormat.format(filteredProjects.length)} dự án
            </p>
            <div className={`projects-grid projects-grid--${projectView}`}>
              {visibleProjects.map((project) => (
                <ProjectCard
                  key={project.id}
                  layout={projectView}
                  project={{
                    ...project,
                    updatedAt: formatRelativeTime(project.updatedAt),
                  }}
                  retrying={retryingIds.has(project.id)}
                  onOpen={() => onOpenProject(project)}
                  onDuplicate={() => void duplicateProject(project)}
                  onExport={() => void exportProject(project)}
                  onDelete={() => openDeleteDialog(project)}
                  onRetry={() => void retryProject(project)}
                />
              ))}
            </div>
            {filteredProjects.length > visibleCount && (
              <button
                type="button"
                className="projects-page__load-more"
                onClick={() => setVisibleCount((count) => count + pageSize)}
              >
                Xem thêm
                <span>
                  {numberFormat.format(
                    Math.min(pageSize, filteredProjects.length - visibleCount),
                  )}{' '}
                  dự án
                </span>
              </button>
            )}
          </>
        )}
      </div>

      <dialog
        className="projects-dialog"
        ref={dialogRef}
        aria-labelledby="projects-dialog-title"
        onClose={onDialogClose}
        onCancel={(event) => {
          event.preventDefault()
          closeDialog()
        }}
      >
        {dialogMode === 'create' && (
          <form onSubmit={(event) => void handleCreateProject(event)}>
            <div className="projects-dialog__heading">
              <h2 id="projects-dialog-title">
                {pendingSolution ? 'Tạo dự án để lưu lời giải' : 'Tạo dự án mới'}
              </h2>
              <p>
                {pendingSaveProjectId
                  ? 'Dự án đã được tạo. Thử lưu lời giải vào dự án này lần nữa.'
                  : pendingSolution
                    ? 'Lời giải hiện tại sẽ được lưu vào dự án sau khi tạo.'
                    : 'Đặt thông tin ban đầu cho đề bài.'}
              </p>
            </div>
            <label>
              Tên bài
              <input
                ref={nameInputRef}
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                maxLength={160}
                required
                disabled={Boolean(pendingSaveProjectId)}
              />
            </label>
            <label>
              Thẻ chủ đề
              <input
                value={newTags}
                onChange={(event) => setNewTags(event.target.value)}
                placeholder="Ví dụ: Đồ thị, QHĐ"
                disabled={Boolean(pendingSaveProjectId)}
              />
              <span className="projects-dialog__hint">
                Phân tách nhiều thẻ bằng dấu phẩy.
              </span>
            </label>
            {formError && <p className="projects-dialog__error" role="alert">{formError}</p>}
            <div className="projects-dialog__actions">
              <button type="button" className="button-secondary" onClick={closeDialog}>
                Hủy
              </button>
              <button
                type="submit"
                className="button-primary"
                disabled={isSubmitting || !newName.trim()}
              >
                {isSubmitting
                  ? pendingSaveProjectId ? 'Đang lưu…' : 'Đang tạo…'
                  : pendingSolution
                    ? pendingSaveProjectId ? 'Lưu lời giải' : 'Tạo dự án và lưu lời giải'
                    : 'Tạo và mở dự án'}
              </button>
            </div>
          </form>
        )}

        {dialogMode === 'delete' && deleteTarget && (
          <div>
            <div className="projects-dialog__heading">
              <h2 id="projects-dialog-title">Xóa dự án?</h2>
              <p>
                Dự án <strong>“{deleteTarget.name}”</strong> cùng dữ liệu và bộ test
                liên quan sẽ bị xóa khỏi danh sách này. Thao tác không thể hoàn tác.
              </p>
            </div>
            {formError && <p className="projects-dialog__error" role="alert">{formError}</p>}
            <div className="projects-dialog__actions">
              <button
                ref={cancelDeleteRef}
                type="button"
                className="button-secondary"
                onClick={closeDialog}
              >
                Hủy
              </button>
              <button
                type="button"
                className="button-danger"
                disabled={isSubmitting}
                onClick={() => void deleteProject()}
              >
                {isSubmitting ? 'Đang xóa…' : 'Xóa dự án'}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  )
}

export default ProjectsPage
