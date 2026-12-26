import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  Search,
  UserRound,
} from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import { GlassOptic } from './GlassOptic'
import {
  exerciseService,
  type ExerciseDoc,
  type ExerciseDocStatus,
} from '../services/exerciseService'

export interface TeacherDocsPanelProps {
  theme: 'dark' | 'light'
  onPendingCountChange?: (count: number) => void
  onDocReviewed?: (doc: ExerciseDoc) => void
}

type StatusFilter = 'all' | ExerciseDocStatus

const STATUS_META: Record<
  ExerciseDocStatus,
  { label: string; modifier: string }
> = {
  submitted: { label: 'Chờ duyệt', modifier: 'submitted' },
  approved: { label: 'Đã duyệt', modifier: 'approved' },
  needs_revision: { label: 'Cần sửa', modifier: 'needs-revision' },
  draft: { label: 'Nháp', modifier: 'draft' },
}

const STATUS_FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'submitted', label: 'Chờ duyệt' },
  { value: 'approved', label: 'Đã duyệt' },
  { value: 'needs_revision', label: 'Cần sửa' },
  { value: 'draft', label: 'Nháp' },
]

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'HS'
  )
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

export function TeacherDocsPanel({
  theme,
  onPendingCountChange,
  onDocReviewed,
}: TeacherDocsPanelProps) {
  const [docs, setDocs] = useState<ExerciseDoc[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [studentFilter, setStudentFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>(
    {},
  )
  const [reviewingStatus, setReviewingStatus] = useState<
    'approved' | 'needs_revision' | null
  >(null)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [reviewSuccess, setReviewSuccess] = useState<string | null>(null)

  const onPendingCountChangeRef = useRef(onPendingCountChange)

  useEffect(() => {
    onPendingCountChangeRef.current = onPendingCountChange
  }, [onPendingCountChange])

  const applyLoadedDocs = useCallback((list: ExerciseDoc[]) => {
    setDocs(list)
    setSelectedId((prev) => {
      if (prev && list.some((d) => d.id === prev)) return prev
      const firstSubmitted = list.find((d) => d.status === 'submitted')
      return firstSubmitted?.id ?? list[0]?.id ?? null
    })
  }, [])

  useEffect(() => {
    if (loading) return
    const pendingCount = docs.filter((d) => d.status === 'submitted').length
    onPendingCountChangeRef.current?.(pendingCount)
  }, [docs, loading])

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    setError(null)
    try {
      const list = await exerciseService.listDocs()
      applyLoadedDocs(list)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải danh sách bài làm học sinh.',
      )
    } finally {
      setRefreshing(false)
    }
  }, [applyLoadedDocs])

  useEffect(() => {
    let active = true
    exerciseService
      .listDocs()
      .then((list) => {
        if (!active) return
        applyLoadedDocs(list)
      })
      .catch((err) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách bài làm học sinh.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [applyLoadedDocs])

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: docs.length,
      submitted: 0,
      approved: 0,
      needs_revision: 0,
      draft: 0,
    }
    for (const doc of docs) {
      counts[doc.status] += 1
    }
    return counts
  }, [docs])

  const students = useMemo(() => {
    const map = new Map<string, { id: string; name: string; email: string }>()
    for (const doc of docs) {
      if (!map.has(doc.userId)) {
        map.set(doc.userId, {
          id: doc.userId,
          name: doc.userName,
          email: doc.userEmail,
        })
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'vi'),
    )
  }, [docs])

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return docs.filter((doc) => {
      if (statusFilter !== 'all' && doc.status !== statusFilter) return false
      if (studentFilter !== 'all' && doc.userId !== studentFilter) return false
      if (!q) return true
      return (
        doc.exerciseCode.toLowerCase().includes(q) ||
        doc.exerciseTitle.toLowerCase().includes(q) ||
        doc.userName.toLowerCase().includes(q) ||
        doc.userEmail.toLowerCase().includes(q)
      )
    })
  }, [docs, statusFilter, studentFilter, searchQuery])

  const selectedDoc = useMemo(() => {
    if (filteredDocs.length === 0) return null
    if (selectedId) {
      const found = filteredDocs.find((d) => d.id === selectedId)
      if (found) return found
    }
    return filteredDocs[0] ?? null
  }, [filteredDocs, selectedId])

  const currentFeedback = selectedDoc
    ? (feedbackDrafts[selectedDoc.id] ?? selectedDoc.teacherFeedback ?? '')
    : ''

  const handleSelectDoc = (doc: ExerciseDoc) => {
    setSelectedId(doc.id)
    setReviewError(null)
    setReviewSuccess(null)
  }

  const handleReview = async (status: 'approved' | 'needs_revision') => {
    if (!selectedDoc || reviewingStatus) return
    setReviewingStatus(status)
    setReviewError(null)
    setReviewSuccess(null)

    try {
      const updated = await exerciseService.reviewDoc(selectedDoc.id, {
        status,
        teacherFeedback: currentFeedback.trim(),
      })
      setDocs((prev) =>
        prev.map((doc) => (doc.id === updated.id ? updated : doc)),
      )
      setFeedbackDrafts((prev) => ({
        ...prev,
        [updated.id]: updated.teacherFeedback ?? '',
      }))
      setReviewSuccess(
        status === 'approved'
          ? 'Đã duyệt bài và tự động đánh dấu Đã làm cho học sinh.'
          : 'Đã gửi yêu cầu sửa kèm nhận xét cho học sinh.',
      )
      onDocReviewed?.(updated)
    } catch (err) {
      setReviewError(
        err instanceof Error
          ? err.message
          : 'Không thể lưu kết quả đánh giá. Vui lòng thử lại.',
      )
    } finally {
      setReviewingStatus(null)
    }
  }

  const hasFilters =
    statusFilter !== 'all' ||
    studentFilter !== 'all' ||
    searchQuery.trim().length > 0

  return (
    <div className="exrev-panel">
      <div className="exrev-toolbar">
        <GlassOptic tone={theme} blur={20} />
        <div className="exrev-toolbar-row">
          <div className="exrev-status-pills" role="group" aria-label="Lọc theo trạng thái">
            {STATUS_FILTERS.map((item) => {
              const active = statusFilter === item.value
              return (
                <button
                  key={item.value}
                  type="button"
                  className={`exrev-pill exrev-pill--${item.value}${active ? ' exrev-pill--active' : ''}`}
                  onClick={() => setStatusFilter(item.value)}
                  aria-pressed={active}
                >
                  <span>{item.label}</span>
                  <span className="exrev-pill-count">{statusCounts[item.value]}</span>
                </button>
              )
            })}
          </div>
          <button
            type="button"
            className="button button--secondary exrev-refresh-btn"
            onClick={() => void handleRefresh()}
            disabled={loading || refreshing}
          >
            <RefreshCw
              size={15}
              className={refreshing ? 'exrev-spin' : undefined}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </button>
        </div>

        <div className="exrev-toolbar-row exrev-toolbar-row--controls">
          <div className="exrev-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo mã bài, tên bài hoặc tên học sinh..."
              aria-label="Tìm kiếm bài làm học sinh"
            />
          </div>

          <label className="exrev-student-select">
            <UserRound size={15} aria-hidden="true" />
            <select
              value={studentFilter}
              onChange={(e) => setStudentFilter(e.target.value)}
              aria-label="Lọc theo học sinh"
            >
              <option value="all">Tất cả học sinh ({students.length})</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.name}
                </option>
              ))}
            </select>
          </label>

          {hasFilters && (
            <button
              type="button"
              className="exrev-reset-btn"
              onClick={() => {
                setStatusFilter('all')
                setStudentFilter('all')
                setSearchQuery('')
              }}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Đặt lại</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="exrev-alert exrev-alert--error" role="alert">
          <GlassOptic tone={theme} blur={20} />
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
          <button
            type="button"
            className="exrev-alert-retry"
            onClick={() => void handleRefresh()}
          >
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <div className="exrev-empty-card">
          <GlassOptic tone={theme} blur={20} />
          <RefreshCw size={22} className="exrev-spin" aria-hidden="true" />
          <p>Đang tải danh sách bài làm học sinh...</p>
        </div>
      ) : filteredDocs.length === 0 ? (
        <div className="exrev-empty-card">
          <GlassOptic tone={theme} blur={20} />
          <FileText size={26} aria-hidden="true" />
          <h3>
            {docs.length === 0
              ? 'Chưa có bài làm nào từ học sinh'
              : 'Không tìm thấy bài làm phù hợp'}
          </h3>
          <p>
            {docs.length === 0
              ? 'Khi học sinh viết và gửi lời giải bài tập, bài làm sẽ hiển thị tại đây để bạn duyệt.'
              : 'Hãy thử đổi bộ lọc trạng thái, chọn học sinh khác hoặc xóa từ khóa tìm kiếm.'}
          </p>
        </div>
      ) : (
        <div className="exrev-layout">
          <div className="exrev-list-card">
            <GlassOptic tone={theme} blur={20} />
            <div className="exrev-list-head">
              <span>Danh sách bài nộp</span>
              <span className="exrev-list-count">{filteredDocs.length}</span>
            </div>
            <div className="exrev-list" role="listbox" aria-label="Bài làm học sinh">
              {filteredDocs.map((doc) => {
                const isActive = selectedDoc?.id === doc.id
                const meta = STATUS_META[doc.status]
                return (
                  <button
                    key={doc.id}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    className={`exrev-item${isActive ? ' exrev-item--active' : ''}`}
                    onClick={() => handleSelectDoc(doc)}
                  >
                    <span className="exrev-item-avatar" aria-hidden="true">
                      {getInitials(doc.userName)}
                    </span>
                    <span className="exrev-item-body">
                      <span className="exrev-item-top">
                        <span className="exrev-item-student">{doc.userName}</span>
                        <span className={`exrev-status exrev-status--${meta.modifier}`}>
                          {meta.label}
                        </span>
                      </span>
                      <span className="exrev-item-exercise">
                        <span className="exrev-item-code">{doc.exerciseCode}</span>
                        <span className="exrev-item-title">{doc.exerciseTitle}</span>
                      </span>
                      <span className="exrev-item-time">
                        <Clock size={11} aria-hidden="true" />
                        <span>{formatDateTime(doc.updatedAt)}</span>
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {selectedDoc && (
            <div className="exrev-detail">
              <GlassOptic tone={theme} blur={20} />
              <div className="exrev-detail-head">
                <div className="exrev-detail-identity">
                  <span className="exrev-detail-avatar" aria-hidden="true">
                    {getInitials(selectedDoc.userName)}
                  </span>
                  <div className="exrev-detail-info">
                    <div className="exrev-detail-student-row">
                      <strong className="exrev-detail-student">
                        {selectedDoc.userName}
                      </strong>
                      <span
                        className={`exrev-status exrev-status--${STATUS_META[selectedDoc.status].modifier}`}
                      >
                        {STATUS_META[selectedDoc.status].label}
                      </span>
                    </div>
                    <span className="exrev-detail-email">{selectedDoc.userEmail}</span>
                  </div>
                </div>

                <div className="exrev-detail-meta">
                  <span>Cập nhật: {formatDateTime(selectedDoc.updatedAt)}</span>
                  {selectedDoc.reviewedAt && (
                    <span>
                      Duyệt lúc: {formatDateTime(selectedDoc.reviewedAt)}
                      {selectedDoc.reviewedBy ? ` • ${selectedDoc.reviewedBy}` : ''}
                    </span>
                  )}
                </div>
              </div>

              <div className="exrev-detail-exercise">
                <span className="exrev-item-code">{selectedDoc.exerciseCode}</span>
                <h3 className="exrev-detail-title">{selectedDoc.exerciseTitle}</h3>
              </div>

              <div className="exrev-preview-wrap">
                <div className="exrev-section-label">
                  <FileText size={14} aria-hidden="true" />
                  <span>Nội dung lời giải của học sinh</span>
                </div>
                <div className="exrev-preview">
                  {selectedDoc.content.trim() ? (
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm, remarkMath]}
                      rehypePlugins={[rehypeKatex]}
                    >
                      {selectedDoc.content}
                    </ReactMarkdown>
                  ) : (
                    <p className="exrev-preview-empty">
                      Học sinh chưa nhập nội dung lời giải.
                    </p>
                  )}
                </div>
              </div>

              <div className="exrev-review-box">
                <label
                  htmlFor={`exrev-feedback-${selectedDoc.id}`}
                  className="exrev-section-label"
                >
                  <MessageSquareText size={14} aria-hidden="true" />
                  <span>Nhận xét của Giáo viên</span>
                </label>
                <textarea
                  id={`exrev-feedback-${selectedDoc.id}`}
                  className="exrev-textarea"
                  rows={3}
                  value={currentFeedback}
                  onChange={(e) => {
                    const value = e.target.value
                    setFeedbackDrafts((prev) => ({
                      ...prev,
                      [selectedDoc.id]: value,
                    }))
                    if (reviewSuccess) setReviewSuccess(null)
                    if (reviewError) setReviewError(null)
                  }}
                  placeholder="Nhập nhận xét, góp ý độ phức tạp hoặc trường hợp biên cho học sinh..."
                  disabled={reviewingStatus !== null}
                />

                {reviewError && (
                  <div className="exrev-inline-msg exrev-inline-msg--error" role="alert">
                    <AlertCircle size={14} aria-hidden="true" />
                    <span>{reviewError}</span>
                  </div>
                )}

                {reviewSuccess && (
                  <div className="exrev-inline-msg exrev-inline-msg--success" role="status">
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <span>{reviewSuccess}</span>
                  </div>
                )}

                <div className="exrev-review-footer">
                  <p className="exrev-review-hint">
                    Khi nhấn <strong>Duyệt bài</strong>, hệ thống sẽ tự động đánh dấu bài tập là{' '}
                    <strong>Đã làm</strong> cho học sinh.
                  </p>
                  <div className="exrev-review-actions">
                    <button
                      type="button"
                      className="button button--secondary exrev-btn-revise"
                      onClick={() => void handleReview('needs_revision')}
                      disabled={reviewingStatus !== null}
                    >
                      <RotateCcw size={15} aria-hidden="true" />
                      <span>
                        {reviewingStatus === 'needs_revision'
                          ? 'Đang gửi...'
                          : 'Yêu cầu sửa'}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="button button--primary exrev-btn-approve"
                      onClick={() => void handleReview('approved')}
                      disabled={reviewingStatus !== null}
                    >
                      <CheckCircle2 size={15} aria-hidden="true" />
                      <span>
                        {reviewingStatus === 'approved' ? 'Đang duyệt...' : 'Duyệt bài'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default TeacherDocsPanel
