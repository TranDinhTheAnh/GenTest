import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Code2,
  ExternalLink,
  FileText,
  Lightbulb,
  MessageSquarePlus,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  Search,
  Timer,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import MonacoEditor from '../editor/MonacoEditor'
import { GlassOptic } from './GlassOptic'
import {
  DocAnnotatedText,
  type CapturedTextSelection,
} from './DocAnnotatedText'
import {
  SECTION_LABELS,
  createCommentId,
  monacoRangeToOffset,
  offsetToMonacoRange,
  parseExerciseDocContent,
  parseTeacherFeedback,
  resolveCommentRange,
  serializeTeacherFeedback,
  type DocInlineComment,
  type DocSectionKey,
  type ParsedTeacherFeedback,
} from '../lib/exerciseDocCodec'
import {
  exerciseService,
  toSafeExternalUrl,
  type ExerciseDoc,
  type ExerciseDocStatus,
  type ExerciseItem,
} from '../services/exerciseService'
import { scoreSearchMatch } from '../lib/search'

export interface TeacherDocsPanelProps {
  theme: 'dark' | 'light'
  exercises?: ExerciseItem[]
  initialQuery?: string
  onPendingCountChange?: (count: number) => void
  onDocReviewed?: (doc: ExerciseDoc) => void
}

type StatusFilter = 'all' | ExerciseDocStatus

interface PendingSelection {
  section: DocSectionKey
  quote: string
  start: number
  end: number
  rect: { top: number; left: number }
}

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

function truncateQuote(quote: string, maxLen = 78): string {
  const clean = quote.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  return `${clean.slice(0, maxLen)}…`
}

export function TeacherDocsPanel({
  theme,
  exercises,
  initialQuery,
  onPendingCountChange,
  onDocReviewed,
}: TeacherDocsPanelProps) {
  const [docs, setDocs] = useState<ExerciseDoc[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [studentFilter, setStudentFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState(() => initialQuery ?? '')
  const [prevInitialQuery, setPrevInitialQuery] = useState(initialQuery)
  if (initialQuery !== prevInitialQuery) {
    setPrevInitialQuery(initialQuery)
    if (initialQuery !== undefined) {
      setSearchQuery(initialQuery)
    }
  }

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [feedbackDrafts, setFeedbackDrafts] = useState<
    Record<string, ParsedTeacherFeedback>
  >({})
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null)
  const [pendingSelection, setPendingSelection] =
    useState<PendingSelection | null>(null)
  const [composerOpen, setComposerOpen] = useState(false)
  const [composerText, setComposerText] = useState('')

  const [reviewingStatus, setReviewingStatus] = useState<
    'approved' | 'needs_revision' | null
  >(null)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [reviewSuccess, setReviewSuccess] = useState<string | null>(null)

  const onPendingCountChangeRef = useRef(onPendingCountChange)
  const listRequestSeqRef = useRef(0)
  const selectedDocIdRef = useRef<string | null>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const ideaRef = useRef<HTMLDivElement>(null)
  const timeRef = useRef<HTMLDivElement>(null)
  const codeRef = useRef<HTMLDivElement>(null)
  const monacoRef = useRef<{
    editor: any
    monaco: any
    decorations: string[]
  } | null>(null)
  const currentCodeRef = useRef<string>('')

  useEffect(() => {
    onPendingCountChangeRef.current = onPendingCountChange
  }, [onPendingCountChange])

  useEffect(() => {
    return () => {
      monacoRef.current = null
    }
  }, [])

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
    const seq = ++listRequestSeqRef.current
    setRefreshing(true)
    setError(null)
    try {
      const list = await exerciseService.listDocs()
      if (seq !== listRequestSeqRef.current) return
      applyLoadedDocs(list)
    } catch (err) {
      if (seq !== listRequestSeqRef.current) return
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải danh sách bài làm học sinh.',
      )
    } finally {
      if (seq === listRequestSeqRef.current) {
        setRefreshing(false)
      }
    }
  }, [applyLoadedDocs])

  useEffect(() => {
    const seq = ++listRequestSeqRef.current
    exerciseService
      .listDocs()
      .then((list) => {
        if (seq !== listRequestSeqRef.current) return
        applyLoadedDocs(list)
      })
      .catch((err) => {
        if (seq !== listRequestSeqRef.current) return
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách bài làm học sinh.',
        )
      })
      .finally(() => {
        if (seq === listRequestSeqRef.current) setLoading(false)
      })
    return () => {
      if (listRequestSeqRef.current === seq) {
        listRequestSeqRef.current += 1
      }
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
    const q = searchQuery.trim()
    const matches: Array<{ doc: ExerciseDoc; score: number }> = []

    for (const doc of docs) {
      if (statusFilter !== 'all' && doc.status !== statusFilter) continue
      if (studentFilter !== 'all' && doc.userId !== studentFilter) continue
      if (q) {
        const score = scoreSearchMatch(q, [
          { text: doc.exerciseCode, weight: 5 },
          { text: doc.exerciseTitle, weight: 4 },
          { text: doc.userName, weight: 3 },
          { text: doc.userEmail, weight: 2 },
        ])
        if (score <= 0) continue
        matches.push({ doc, score })
      } else {
        matches.push({ doc, score: 0 })
      }
    }

    if (q) {
      matches.sort((a, b) => b.score - a.score)
    }

    return matches.map((m) => m.doc)
  }, [docs, statusFilter, studentFilter, searchQuery])

  const selectedDoc = useMemo(() => {
    if (filteredDocs.length === 0) return null
    if (selectedId) {
      const found = filteredDocs.find((d) => d.id === selectedId)
      if (found) return found
    }
    return filteredDocs[0] ?? null
  }, [filteredDocs, selectedId])

  const currentSelectedDocId = selectedDoc?.id ?? null
  const [prevSelectedDocId, setPrevSelectedDocId] = useState<string | null>(
    currentSelectedDocId,
  )
  if (currentSelectedDocId !== prevSelectedDocId) {
    setPrevSelectedDocId(currentSelectedDocId)
    setPendingSelection(null)
    setComposerOpen(false)
    setComposerText('')
    setActiveCommentId(null)
    setReviewError(null)
    setReviewSuccess(null)
  }

  useEffect(() => {
    selectedDocIdRef.current = currentSelectedDocId
    if (!currentSelectedDocId) {
      monacoRef.current = null
    }
  }, [currentSelectedDocId])

  const problemUrlByCode = useMemo(() => {
    const map = new Map<string, string>()
    if (!exercises) return map
    for (const item of exercises) {
      const safeUrl = toSafeExternalUrl(item.problemUrl)
      if (safeUrl) {
        map.set(item.code.trim().toLowerCase(), safeUrl)
      }
    }
    return map
  }, [exercises])

  const selectedProblemUrl = useMemo(() => {
    if (!selectedDoc) return null
    const directUrl = toSafeExternalUrl(selectedDoc.problemUrl)
    if (directUrl) return directUrl
    return problemUrlByCode.get(selectedDoc.exerciseCode.trim().toLowerCase()) ?? null
  }, [selectedDoc, problemUrlByCode])

  const parsedContent = useMemo(
    () => parseExerciseDocContent(selectedDoc?.content),
    [selectedDoc?.content],
  )

  useEffect(() => {
    currentCodeRef.current = parsedContent.code
  }, [parsedContent.code])

  const currentFeedbackState: ParsedTeacherFeedback = useMemo(() => {
    if (!selectedDoc) return { general: '', comments: [] }
    return (
      feedbackDrafts[selectedDoc.id] ??
      parseTeacherFeedback(selectedDoc.teacherFeedback)
    )
  }, [selectedDoc, feedbackDrafts])

  const ideaComments = useMemo(
    () => currentFeedbackState.comments.filter((c) => c.section === 'idea'),
    [currentFeedbackState.comments],
  )
  const timeComments = useMemo(
    () =>
      currentFeedbackState.comments.filter((c) => c.section === 'timeComplexity'),
    [currentFeedbackState.comments],
  )
  const codeComments = useMemo(
    () => currentFeedbackState.comments.filter((c) => c.section === 'code'),
    [currentFeedbackState.comments],
  )

  const syncCodeDecorations = useCallback(() => {
    const ref = monacoRef.current
    if (!ref) return
    const { editor, monaco } = ref
    const codeText = parsedContent.code
    const nextDecorations = codeComments
      .map((cmt) => {
        const range = resolveCommentRange(codeText, cmt)
        if (!range) return null
        const mRange = offsetToMonacoRange(codeText, range.start, range.end)
        const isActive = activeCommentId === cmt.id
        return {
          range: new monaco.Range(
            mRange.startLineNumber,
            mRange.startColumn,
            mRange.endLineNumber,
            mRange.endColumn,
          ),
          options: {
            inlineClassName: isActive
              ? 'exdoc-monaco-mark exdoc-monaco-mark--active'
              : 'exdoc-monaco-mark',
            hoverMessage: { value: `**Nhận xét:** ${cmt.comment}` },
          },
        }
      })
      .filter(Boolean)

    ref.decorations = editor.deltaDecorations(ref.decorations, nextDecorations)
  }, [codeComments, parsedContent.code, activeCommentId])

  useEffect(() => {
    syncCodeDecorations()
  }, [syncCodeDecorations])

  const updateCurrentDraft = useCallback(
    (updater: (prev: ParsedTeacherFeedback) => ParsedTeacherFeedback) => {
      if (!selectedDoc) return
      setFeedbackDrafts((prev) => {
        const base =
          prev[selectedDoc.id] ??
          parseTeacherFeedback(selectedDoc.teacherFeedback)
        return {
          ...prev,
          [selectedDoc.id]: updater(base),
        }
      })
      if (reviewSuccess) setReviewSuccess(null)
      if (reviewError) setReviewError(null)
    },
    [selectedDoc, reviewSuccess, reviewError],
  )

  const handleSelectDoc = (doc: ExerciseDoc) => {
    setSelectedId(doc.id)
    setActiveCommentId(null)
    setPendingSelection(null)
    setComposerOpen(false)
    setComposerText('')
    setReviewError(null)
    setReviewSuccess(null)
  }

  const handleCancelSelection = useCallback(() => {
    setPendingSelection(null)
    setComposerOpen(false)
    setComposerText('')
  }, [])

  useEffect(() => {
    if (!pendingSelection) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleCancelSelection()
      }
    }
    const onPointerDown = (event: PointerEvent) => {
      if (popoverRef.current?.contains(event.target as Node)) return
      handleCancelSelection()
    }
    const onScrollOrResize = () => {
      handleCancelSelection()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('scroll', onScrollOrResize, true)
    window.addEventListener('resize', onScrollOrResize)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('scroll', onScrollOrResize, true)
      window.removeEventListener('resize', onScrollOrResize)
    }
  }, [pendingSelection, handleCancelSelection])

  const handleCaptureSelection = (
    section: DocSectionKey,
    selection: CapturedTextSelection,
  ) => {
    if (reviewingStatus !== null) return
    setPendingSelection({
      section,
      ...selection,
    })
    setComposerOpen(false)
    setComposerText('')
  }

  const handleAddComment = () => {
    if (!pendingSelection || !composerText.trim() || reviewingStatus !== null) return
    const newComment: DocInlineComment = {
      id: createCommentId(),
      section: pendingSelection.section,
      quote: pendingSelection.quote,
      start: pendingSelection.start,
      end: pendingSelection.end,
      comment: composerText.trim(),
      createdAt: new Date().toISOString(),
      resolved: false,
    }
    updateCurrentDraft((prev) => ({
      ...prev,
      comments: [...prev.comments, newComment],
    }))
    setActiveCommentId(newComment.id)
    handleCancelSelection()
    window.getSelection()?.removeAllRanges()
  }

  const handleDeleteComment = (commentId: string) => {
    if (reviewingStatus !== null) return
    updateCurrentDraft((prev) => ({
      ...prev,
      comments: prev.comments.filter((c) => c.id !== commentId),
    }))
    if (activeCommentId === commentId) {
      setActiveCommentId(null)
    }
  }

  const handleJumpToComment = (cmt: DocInlineComment) => {
    setActiveCommentId(cmt.id)
    if (cmt.section === 'idea') {
      ideaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    } else if (cmt.section === 'timeComplexity') {
      timeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    } else {
      codeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      const ref = monacoRef.current
      if (ref) {
        const range = resolveCommentRange(parsedContent.code, cmt)
        if (range) {
          const mRange = offsetToMonacoRange(
            parsedContent.code,
            range.start,
            range.end,
          )
          ref.editor.revealRangeInCenter(mRange)
        }
      }
    }
  }

  const handleReview = async (status: 'approved' | 'needs_revision') => {
    if (!selectedDoc || reviewingStatus) return
    const targetDocId = selectedDoc.id
    setReviewingStatus(status)
    setReviewError(null)
    setReviewSuccess(null)

    try {
      const serialized = serializeTeacherFeedback(currentFeedbackState)
      const updated = await exerciseService.reviewDoc(targetDocId, {
        status,
        teacherFeedback: serialized,
      })
      setDocs((prev) =>
        prev.map((doc) =>
          doc.id === updated.id
            ? { ...updated, problemUrl: updated.problemUrl ?? doc.problemUrl }
            : doc,
        ),
      )
      setFeedbackDrafts((prev) => {
        if (!(updated.id in prev)) return prev
        const next = { ...prev }
        delete next[updated.id]
        return next
      })
      if (selectedDocIdRef.current === updated.id) {
        setReviewSuccess(
          status === 'approved'
            ? 'Đã duyệt bài và tự động đánh dấu Đã làm cho học sinh.'
            : 'Đã gửi yêu cầu sửa kèm nhận xét cho học sinh.',
        )
      }
      onDocReviewed?.(updated)
    } catch (err) {
      if (selectedDocIdRef.current === targetDocId) {
        setReviewError(
          err instanceof Error
            ? err.message
            : 'Không thể lưu kết quả đánh giá. Vui lòng thử lại.',
        )
      }
    } finally {
      setReviewingStatus(null)
    }
  }

  const hasFilters =
    statusFilter !== 'all' ||
    studentFilter !== 'all' ||
    searchQuery.trim().length > 0

  const popoverStyle = pendingSelection
    ? (() => {
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
        const vh = typeof window !== 'undefined' ? window.innerHeight : 800
        const flipBelow = pendingSelection.rect.top < 260
        const top = flipBelow
          ? Math.min(vh - 24, pendingSelection.rect.top + 32)
          : Math.max(12, pendingSelection.rect.top - 10)
        const minLeft = Math.min(160, Math.floor(vw / 2))
        const maxLeft = Math.max(minLeft, vw - Math.min(180, Math.floor(vw / 2)))
        const left = Math.min(Math.max(minLeft, pendingSelection.rect.left), maxLeft)
        return {
          top,
          left,
          ...(flipBelow ? { transform: 'translate(-50%, 0)' } : {}),
        }
      })()
    : undefined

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
                {selectedProblemUrl && (
                  <a
                    href={selectedProblemUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="exrev-problem-link"
                    title={`Mở đề bài: ${selectedProblemUrl}`}
                    aria-label={`Mở đề bài ${selectedDoc.exerciseTitle} trong tab mới`}
                  >
                    <ExternalLink size={13} aria-hidden="true" />
                    <span>Mở đề bài</span>
                  </a>
                )}
              </div>

              <div className="exrev-tip-bar">
                <MessageSquarePlus size={14} aria-hidden="true" />
                <span>
                  Bôi đen bất kỳ đoạn nào trong <strong>Ý tưởng</strong>,{' '}
                  <strong>Thời gian</strong> hoặc <strong>Code C++</strong> để gắn nhận xét trực tiếp.
                </span>
              </div>

              {/* 1. Ý tưởng */}
              <div ref={ideaRef} className="exrev-section-card">
                <div className="exrev-section-label">
                  <Lightbulb size={14} aria-hidden="true" />
                  <span>Ý tưởng</span>
                  {ideaComments.length > 0 && (
                    <span className="exdoc-field-cmt-count">
                      {ideaComments.length} nhận xét
                    </span>
                  )}
                </div>
                <DocAnnotatedText
                  text={parsedContent.idea}
                  comments={ideaComments}
                  activeCommentId={activeCommentId}
                  onSelectComment={(id) => setActiveCommentId(id)}
                  onSelectionCapture={(sel) => handleCaptureSelection('idea', sel)}
                  emptyText="Học sinh chưa ghi ý tưởng."
                />
              </div>

              {/* 2. Độ phức tạp thời gian */}
              <div ref={timeRef} className="exrev-section-card">
                <div className="exrev-section-label">
                  <Timer size={14} aria-hidden="true" />
                  <span>Độ phức tạp thời gian</span>
                  {timeComments.length > 0 && (
                    <span className="exdoc-field-cmt-count">
                      {timeComments.length} nhận xét
                    </span>
                  )}
                </div>
                <DocAnnotatedText
                  text={parsedContent.timeComplexity}
                  comments={timeComments}
                  activeCommentId={activeCommentId}
                  onSelectComment={(id) => setActiveCommentId(id)}
                  onSelectionCapture={(sel) =>
                    handleCaptureSelection('timeComplexity', sel)
                  }
                  emptyText="Học sinh chưa ghi độ phức tạp thời gian."
                  inline
                />
              </div>

              {/* 3. Code C++ */}
              <div ref={codeRef} className="exrev-section-card">
                <div className="exrev-section-label">
                  <Code2 size={14} aria-hidden="true" />
                  <span>Code C++</span>
                  {codeComments.length > 0 && (
                    <span className="exdoc-field-cmt-count">
                      {codeComments.length} nhận xét
                    </span>
                  )}
                </div>
                <div className="exdoc-monaco-wrap">
                  <MonacoEditor
                    height="280px"
                    language="cpp"
                    theme={theme === 'light' ? 'test-generator-light' : 'test-generator'}
                    value={parsedContent.code}
                    onMount={(editor, monaco) => {
                      monacoRef.current = { editor, monaco, decorations: [] }
                      editor.onMouseUp(() => {
                        const sel = editor.getSelection()
                        if (!sel || sel.isEmpty()) return
                        const model = editor.getModel()
                        if (!model) return
                        const quote = model.getValueInRange(sel)
                        if (!quote || !quote.trim()) return
                        const codeText = currentCodeRef.current
                        const { start, end } = monacoRangeToOffset(codeText, sel)
                        if (end <= start) return
                        const domNode = editor.getDomNode()
                        const pos = editor.getScrolledVisiblePosition(
                          sel.getStartPosition(),
                        )
                        const domRect = domNode?.getBoundingClientRect()
                        if (domRect && pos) {
                          handleCaptureSelection('code', {
                            quote,
                            start,
                            end,
                            rect: {
                              top: domRect.top + pos.top,
                              left: domRect.left + Math.min(pos.left + 80, domRect.width - 120),
                            },
                          })
                        }
                      })
                      syncCodeDecorations()
                    }}
                    options={{
                      readOnly: true,
                      minimap: { enabled: false },
                      fontSize: 13.5,
                      lineHeight: 22,
                      scrollBeyondLastLine: false,
                      wordWrap: 'on',
                      automaticLayout: true,
                      padding: { top: 10, bottom: 10 },
                    }}
                  />
                </div>
              </div>

              {/* Inline comments list */}
              {currentFeedbackState.comments.length > 0 && (
                <div className="exrev-cmt-panel">
                  <div className="exrev-section-label">
                    <MessageSquareText size={14} aria-hidden="true" />
                    <span>
                      Nhận xét theo đoạn ({currentFeedbackState.comments.length})
                    </span>
                  </div>
                  <div className="exdoc-cmt-list">
                    {currentFeedbackState.comments.map((cmt) => {
                      const isActive = activeCommentId === cmt.id
                      return (
                        <div
                          key={cmt.id}
                          className={`exdoc-cmt-card${isActive ? ' exdoc-cmt-card--active' : ''}`}
                          onClick={() => handleJumpToComment(cmt)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              handleJumpToComment(cmt)
                            }
                          }}
                        >
                          <div className="exdoc-cmt-card-top">
                            <span className={`exdoc-cmt-badge exdoc-cmt-badge--${cmt.section}`}>
                              {SECTION_LABELS[cmt.section]}
                            </span>
                            <button
                              type="button"
                              className="exdoc-cmt-delete-btn"
                              disabled={reviewingStatus !== null}
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDeleteComment(cmt.id)
                              }}
                              aria-label="Xóa nhận xét này"
                              title="Xóa nhận xét"
                            >
                              <Trash2 size={13} aria-hidden="true" />
                            </button>
                          </div>
                          <div className="exdoc-cmt-quote">“{truncateQuote(cmt.quote)}”</div>
                          <div className="exdoc-cmt-body">{cmt.comment}</div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="exrev-review-box">
                <label
                  htmlFor={`exrev-feedback-${selectedDoc.id}`}
                  className="exrev-section-label"
                >
                  <MessageSquareText size={14} aria-hidden="true" />
                  <span>Nhận xét chung của Giáo viên</span>
                </label>
                <textarea
                  id={`exrev-feedback-${selectedDoc.id}`}
                  className="exrev-textarea"
                  rows={3}
                  value={currentFeedbackState.general}
                  onChange={(e) => {
                    const value = e.target.value
                    updateCurrentDraft((prev) => ({
                      ...prev,
                      general: value,
                    }))
                  }}
                  placeholder="Nhập nhận xét tổng quát (không bắt buộc nếu đã gắn nhận xét theo đoạn)..."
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

      {/* Floating selection comment trigger / popover */}
      {pendingSelection && popoverStyle && (
        <div
          ref={popoverRef}
          className="exrev-float-popover"
          style={popoverStyle}
          role="dialog"
          aria-label="Gắn nhận xét cho đoạn đã chọn"
        >
          {!composerOpen ? (
            <div className="exrev-float-trigger-row">
              <button
                type="button"
                className="exrev-float-btn"
                onClick={() => setComposerOpen(true)}
              >
                <MessageSquarePlus size={14} aria-hidden="true" />
                <span>Nhận xét</span>
              </button>
              <button
                type="button"
                className="exrev-float-close"
                onClick={handleCancelSelection}
                aria-label="Đóng"
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="exrev-composer">
              <div className="exrev-composer-head">
                <span className={`exdoc-cmt-badge exdoc-cmt-badge--${pendingSelection.section}`}>
                  {SECTION_LABELS[pendingSelection.section]}
                </span>
                <button
                  type="button"
                  className="exrev-float-close"
                  onClick={handleCancelSelection}
                  aria-label="Hủy"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
              <div className="exrev-composer-quote">
                “{truncateQuote(pendingSelection.quote, 90)}”
              </div>
              <textarea
                className="exrev-composer-input"
                rows={3}
                autoFocus
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    handleCancelSelection()
                  } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault()
                    handleAddComment()
                  }
                }}
                placeholder="Nhập nhận xét cho đoạn này…"
              />
              <div className="exrev-composer-actions">
                <button
                  type="button"
                  className="button button--secondary button--compact"
                  onClick={handleCancelSelection}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="button button--primary button--compact"
                  onClick={handleAddComment}
                  disabled={!composerText.trim() || reviewingStatus !== null}
                >
                  Thêm nhận xét
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default TeacherDocsPanel
