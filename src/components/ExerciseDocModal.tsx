import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Check,
  CheckCircle2,
  ClipboardPaste,
  Code2,
  Copy,
  Lightbulb,
  Loader2,
  MessageSquareQuote,
  RotateCcw,
  Save,
  Send,
  Timer,
  X,
} from 'lucide-react'
import MonacoEditor from '../editor/MonacoEditor'
import { GlassOptic } from './GlassOptic'
import { DocAnnotatedText } from './DocAnnotatedText'
import {
  DEFAULT_CPP_TEMPLATE,
  SECTION_LABELS,
  TIME_COMPLEXITY_PRESETS,
  emptyStructuredDoc,
  offsetToMonacoRange,
  parseExerciseDocContent,
  parseTeacherFeedback,
  resolveCommentRange,
  serializeExerciseDocContent,
  type DocInlineComment,
  type DocSectionKey,
  type StructuredExerciseDoc,
} from '../lib/exerciseDocCodec'
import {
  exerciseService,
  type ExerciseDoc,
  type ExerciseDocStatus,
  type ExerciseItem,
} from '../services/exerciseService'

export interface ExerciseDocModalProps {
  open: boolean
  theme: 'dark' | 'light'
  exercise: ExerciseItem | null
  onClose: () => void
  onSaved: (doc: ExerciseDoc) => void
}

const STATUS_LABELS: Record<ExerciseDocStatus, string> = {
  draft: 'Nháp',
  submitted: 'Đã gửi',
  approved: 'Đã duyệt',
  needs_revision: 'Cần sửa',
}

function formatSavedTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

function isMonacoPopupOpen(): boolean {
  if (typeof document === 'undefined') return false
  return Boolean(
    document.querySelector(
      '.exdoc-monaco-wrap .suggest-widget.visible, ' +
        '.exdoc-monaco-wrap .find-widget.visible, ' +
        '.exdoc-monaco-wrap .parameter-hints-widget.visible, ' +
        '.exdoc-monaco-wrap .rename-box.visible, ' +
        '.context-view.monaco-menu-container',
    ),
  )
}

function truncateQuote(quote: string, maxLen = 72): string {
  const clean = quote.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  return `${clean.slice(0, maxLen)}…`
}

export function ExerciseDocModal({
  open,
  theme,
  exercise,
  onClose,
  onSaved,
}: ExerciseDocModalProps) {
  const [doc, setDoc] = useState<ExerciseDoc | null>(null)
  const [fields, setFields] = useState<StructuredExerciseDoc>(emptyStructuredDoc)
  const [feedbackGeneral, setFeedbackGeneral] = useState('')
  const [comments, setComments] = useState<DocInlineComment[]>([])
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null)
  const [showAnnotatedSections, setShowAnnotatedSections] = useState<
    Record<'idea' | 'timeComplexity', boolean>
  >({ idea: false, timeComplexity: false })

  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)
  const [savingStatus, setSavingStatus] = useState<'draft' | 'submitted' | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [initialSerialized, setInitialSerialized] = useState<string>(() =>
    serializeExerciseDocContent(emptyStructuredDoc()),
  )
  const [savedNotice, setSavedNotice] = useState<string | null>(null)
  const [copiedCode, setCopiedCode] = useState(false)

  const isReducedMotion = useReducedMotion()
  const ideaSectionRef = useRef<HTMLDivElement>(null)
  const timeSectionRef = useRef<HTMLDivElement>(null)
  const codeSectionRef = useRef<HTMLDivElement>(null)
  const copiedTimerRef = useRef<number | null>(null)
  const monacoRef = useRef<{
    editor: any
    monaco: any
    decorations: string[]
  } | null>(null)

  const activeKey = open && exercise ? `${exercise.code}:${reloadNonce}` : null
  const loading = activeKey !== null && loadedKey !== activeKey
  const isSaving = savingStatus !== null

  const currentSerialized = useMemo(
    () => serializeExerciseDocContent(fields),
    [fields],
  )
  const isDirty =
    !loading && !loadError && open && exercise !== null && currentSerialized !== initialSerialized

  useEffect(() => {
    return () => {
      monacoRef.current = null
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current)
        copiedTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (!open || !exercise) {
      monacoRef.current = null
      return
    }

    let cancelled = false
    const code = exercise.code
    const key = `${code}:${reloadNonce}`

    exerciseService
      .getMyDoc(code)
      .then((existing) => {
        if (cancelled) return
        setDoc(existing)
        setLoadError(null)
        setSaveError(null)
        setSavedNotice(null)
        setActiveCommentId(null)
        const nextFields =
          existing && existing.content.trim().length > 0
            ? parseExerciseDocContent(existing.content)
            : emptyStructuredDoc()
        setFields(nextFields)
        setInitialSerialized(serializeExerciseDocContent(nextFields))
        const parsedFeedback = parseTeacherFeedback(existing?.teacherFeedback)
        setFeedbackGeneral(parsedFeedback.general)
        setComments(parsedFeedback.comments)
        const hasIdeaCmt = parsedFeedback.comments.some((c) => c.section === 'idea' && !c.resolved)
        const hasTimeCmt = parsedFeedback.comments.some(
          (c) => c.section === 'timeComplexity' && !c.resolved,
        )
        setShowAnnotatedSections({
          idea: hasIdeaCmt,
          timeComplexity: hasTimeCmt,
        })
      })
      .catch((err) => {
        if (cancelled) return
        setDoc(null)
        const empty = emptyStructuredDoc()
        setFields(empty)
        setInitialSerialized(serializeExerciseDocContent(empty))
        setFeedbackGeneral('')
        setComments([])
        setActiveCommentId(null)
        setSavedNotice(null)
        setSaveError(null)
        setShowAnnotatedSections({ idea: false, timeComplexity: false })
        setLoadError(
          err instanceof Error && err.message.trim()
            ? err.message
            : 'Không thể tải tài liệu lời giải.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(key)
      })

    return () => {
      cancelled = true
    }
  }, [open, exercise, reloadNonce])

  const unresolvedComments = useMemo(
    () => comments.filter((c) => !c.resolved),
    [comments],
  )
  const ideaComments = useMemo(
    () => unresolvedComments.filter((c) => c.section === 'idea'),
    [unresolvedComments],
  )
  const timeComments = useMemo(
    () => unresolvedComments.filter((c) => c.section === 'timeComplexity'),
    [unresolvedComments],
  )
  const codeComments = useMemo(
    () => unresolvedComments.filter((c) => c.section === 'code'),
    [unresolvedComments],
  )

  const syncCodeDecorations = useCallback(() => {
    const ref = monacoRef.current
    if (!ref) return
    const { editor, monaco } = ref
    const nextDecorations = codeComments
      .map((cmt) => {
        const range = resolveCommentRange(fields.code, cmt)
        if (!range) return null
        const mRange = offsetToMonacoRange(fields.code, range.start, range.end)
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
            hoverMessage: { value: `**Nhận xét GV:** ${cmt.comment}` },
          },
        }
      })
      .filter(Boolean)

    ref.decorations = editor.deltaDecorations(ref.decorations, nextDecorations)
  }, [codeComments, fields.code, activeCommentId])

  useEffect(() => {
    syncCodeDecorations()
  }, [syncCodeDecorations])

  const handleRetryLoad = useCallback(() => {
    if (!exercise || loading) return
    setLoadError(null)
    setSaveError(null)
    setReloadNonce((prev) => prev + 1)
  }, [exercise, loading])

  const handleClose = useCallback(() => {
    if (isSaving) return
    if (isDirty) {
      const confirmed = window.confirm(
        'Bạn có thay đổi chưa lưu. Bạn có chắc muốn đóng và bỏ các thay đổi này?',
      )
      if (!confirmed) return
    }
    monacoRef.current = null
    setLoadedKey(null)
    setLoadError(null)
    setSaveError(null)
    setSavedNotice(null)
    setActiveCommentId(null)
    onClose()
  }, [isSaving, isDirty, onClose])

  const docStatus = doc?.status ?? null

  const handleSave = useCallback(
    async (status: 'draft' | 'submitted') => {
      if (!exercise || loading || isSaving || loadError) return
      if (
        status === 'draft' &&
        (docStatus === 'approved' || docStatus === 'submitted')
      ) {
        const statusText = docStatus === 'approved' ? 'Đã duyệt' : 'Đã gửi'
        const confirmed = window.confirm(
          `Bài làm đang ở trạng thái "${statusText}". Lưu nháp sẽ chuyển trạng thái về "Nháp". Bạn có muốn tiếp tục?`,
        )
        if (!confirmed) return
      }
      setSaveError(null)
      setSavedNotice(null)
      setSavingStatus(status)
      try {
        const serializedContent = serializeExerciseDocContent(fields)
        const saved = await exerciseService.saveMyDoc(exercise.code, {
          content: serializedContent,
          status,
        })
        setDoc(saved)
        setInitialSerialized(serializedContent)
        setSavedNotice(
          status === 'submitted'
            ? `Đã gửi GV xem lúc ${formatSavedTime(saved.updatedAt)}`
            : `Đã lưu nháp lúc ${formatSavedTime(saved.updatedAt)}`,
        )
        onSaved(saved)
      } catch (err) {
        setSaveError(
          err instanceof Error && err.message.trim()
            ? err.message
            : 'Không thể lưu tài liệu lời giải.',
        )
      } finally {
        setSavingStatus(null)
      }
    },
    [exercise, loading, isSaving, loadError, docStatus, fields, onSaved],
  )

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (event.defaultPrevented || isMonacoPopupOpen()) return
        handleClose()
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        if (!loadError) {
          void handleSave('draft')
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, loadError, handleClose, handleSave])

  const handlePasteCode = async () => {
    try {
      const clip = await navigator.clipboard.readText()
      if (!clip) return
      setFields((prev) => ({ ...prev, code: clip.replace(/\r\n/g, '\n') }))
      if (savedNotice) setSavedNotice(null)
    } catch {
      setSaveError('Không thể đọc clipboard. Hãy dán trực tiếp bằng Ctrl+V vào ô code.')
    }
  }

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(fields.code)
      setCopiedCode(true)
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current)
      }
      copiedTimerRef.current = window.setTimeout(() => {
        setCopiedCode(false)
        copiedTimerRef.current = null
      }, 1600)
    } catch {
      setSaveError('Không thể sao chép code vào clipboard.')
    }
  }

  const handleResetTemplate = () => {
    setFields((prev) => ({ ...prev, code: DEFAULT_CPP_TEMPLATE }))
    if (savedNotice) setSavedNotice(null)
  }

  const handleJumpToComment = (cmt: DocInlineComment) => {
    setActiveCommentId(cmt.id)
    if (cmt.section === 'idea') {
      setShowAnnotatedSections((prev) => ({ ...prev, idea: true }))
      ideaSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    } else if (cmt.section === 'timeComplexity') {
      setShowAnnotatedSections((prev) => ({ ...prev, timeComplexity: true }))
      timeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    } else {
      codeSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      const ref = monacoRef.current
      if (ref) {
        const range = resolveCommentRange(fields.code, cmt)
        if (range) {
          const mRange = offsetToMonacoRange(fields.code, range.start, range.end)
          ref.editor.revealRangeInCenter(mRange)
        }
      }
    }
  }

  const handleToggleResolve = (commentId: string) => {
    setComments((prev) =>
      prev.map((c) => (c.id === commentId ? { ...c, resolved: !c.resolved } : c)),
    )
    if (activeCommentId === commentId) {
      setActiveCommentId(null)
    }
  }

  const currentStatus: ExerciseDocStatus | null = doc?.status ?? null
  const hasFeedback =
    feedbackGeneral.trim().length > 0 || comments.length > 0

  return (
    <AnimatePresence>
      {open && exercise && (
        <motion.div
          className="exdoc-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: isReducedMotion ? 0.1 : 0.18 }}
          onClick={(event) => {
            if (event.target === event.currentTarget) handleClose()
          }}
        >
          <motion.div
            className="exdoc-modal exdoc-modal--structured"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exdoc-title"
            initial={isReducedMotion ? false : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: isReducedMotion ? 0 : 8, scale: 0.98 }}
            transition={{ duration: isReducedMotion ? 0.1 : 0.2 }}
          >
            <GlassOptic tone={theme} blur={26} liquid />

            <header className="exdoc-header">
              <div className="exdoc-header-main">
                <div className="exdoc-meta">
                  <span className="exdoc-code">{exercise.code}</span>
                  {currentStatus && (
                    <span
                      className={`exdoc-status exdoc-status--${currentStatus}`}
                    >
                      {STATUS_LABELS[currentStatus]}
                    </span>
                  )}
                  <span className="exdoc-lang-badge">C++</span>
                </div>
                <h2 id="exdoc-title" className="exdoc-title">
                  {exercise.title}
                </h2>
              </div>

              <button
                type="button"
                className="icon-button exdoc-close"
                aria-label="Đóng trình soạn thảo lời giải"
                onClick={handleClose}
                disabled={isSaving}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>

            {loading ? (
              <div className="exdoc-loading">
                <Loader2 size={20} className="exdoc-spinner" aria-hidden="true" />
                <span>Đang tải lời giải…</span>
              </div>
            ) : loadError ? (
              <div className="exdoc-loading">
                <p className="exdoc-error" role="alert">
                  {loadError}
                </p>
                <p className="exdoc-hint">
                  Trình soạn thảo đã tạm khóa để tránh ghi đè dữ liệu cũ khi chưa tải được bài làm.
                </p>
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={handleRetryLoad}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  <span>Thử lại</span>
                </button>
              </div>
            ) : (
              <div className="exdoc-form-scroll">
                {hasFeedback && doc && (
                  <section className="exdoc-feedback-panel" aria-label="Nhận xét của giáo viên">
                    <div className="exdoc-feedback-head">
                      <MessageSquareQuote size={17} aria-hidden="true" className="exdoc-feedback-icon" />
                      <div className="exdoc-feedback-title">
                        Nhận xét của Giáo viên
                        {doc.reviewedBy ? ` · ${doc.reviewedBy}` : ''}
                        {doc.reviewedAt ? ` · ${formatSavedTime(doc.reviewedAt)}` : ''}
                      </div>
                    </div>

                    {feedbackGeneral.trim().length > 0 && (
                      <p className="exdoc-feedback-text">{feedbackGeneral}</p>
                    )}

                    {comments.length > 0 && (
                      <div className="exdoc-cmt-list">
                        {comments.map((cmt) => {
                          const isActive = activeCommentId === cmt.id
                          return (
                            <div
                              key={cmt.id}
                              className={`exdoc-cmt-card${isActive ? ' exdoc-cmt-card--active' : ''}${cmt.resolved ? ' exdoc-cmt-card--resolved' : ''}`}
                              onClick={() => {
                                if (!cmt.resolved) handleJumpToComment(cmt)
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.target !== e.currentTarget) return
                                if ((e.key === 'Enter' || e.key === ' ') && !cmt.resolved) {
                                  e.preventDefault()
                                  handleJumpToComment(cmt)
                                }
                              }}
                            >
                              <div className="exdoc-cmt-card-top">
                                <span className={`exdoc-cmt-badge exdoc-cmt-badge--${cmt.section}`}>
                                  {SECTION_LABELS[cmt.section as DocSectionKey]}
                                </span>
                                <button
                                  type="button"
                                  className="exdoc-cmt-resolve-btn"
                                  title="Chỉ ẩn tạm trên màn hình này (không lưu lên máy chủ)"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    handleToggleResolve(cmt.id)
                                  }}
                                >
                                  <Check size={12} aria-hidden="true" />
                                  <span>{cmt.resolved ? 'Mở lại' : 'Đã hiểu (tạm)'}</span>
                                </button>
                              </div>
                              <div className="exdoc-cmt-quote">“{truncateQuote(cmt.quote)}”</div>
                              <div className="exdoc-cmt-body">{cmt.comment}</div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </section>
                )}

                <div className="exdoc-form-grid">
                  {/* 1. Ý tưởng */}
                  <section ref={ideaSectionRef} className="exdoc-field">
                    <div className="exdoc-field-head">
                      <label htmlFor="exdoc-idea-input" className="exdoc-field-label">
                        <Lightbulb size={15} aria-hidden="true" />
                        <span>Ý tưởng</span>
                      </label>
                      {ideaComments.length > 0 && (
                        <button
                          type="button"
                          className="exdoc-mode-toggle"
                          onClick={() =>
                            setShowAnnotatedSections((prev) => ({
                              ...prev,
                              idea: !prev.idea,
                            }))
                          }
                        >
                          {showAnnotatedSections.idea
                            ? 'Chuyển sang chỉnh sửa'
                            : `Xem ${ideaComments.length} đoạn góp ý`}
                        </button>
                      )}
                    </div>

                    {showAnnotatedSections.idea && ideaComments.length > 0 ? (
                      <div className="exdoc-annotated-box">
                        <DocAnnotatedText
                          text={fields.idea}
                          comments={ideaComments}
                          activeCommentId={activeCommentId}
                          onSelectComment={(id) => setActiveCommentId(id)}
                          emptyText="Chưa nhập ý tưởng."
                        />
                      </div>
                    ) : (
                      <textarea
                        id="exdoc-idea-input"
                        className="exdoc-plain-textarea"
                        rows={5}
                        value={fields.idea}
                        onChange={(event) => {
                          setFields((prev) => ({ ...prev, idea: event.target.value }))
                          if (savedNotice) setSavedNotice(null)
                        }}
                        placeholder="Trình bày hướng giải bài toán bằng lời văn bình thường (không cần Markdown)…"
                      />
                    )}
                  </section>

                  {/* 2. Độ phức tạp thời gian */}
                  <section ref={timeSectionRef} className="exdoc-field">
                    <div className="exdoc-field-head">
                      <label htmlFor="exdoc-time-input" className="exdoc-field-label">
                        <Timer size={15} aria-hidden="true" />
                        <span>Độ phức tạp thời gian</span>
                      </label>
                      {timeComments.length > 0 && (
                        <button
                          type="button"
                          className="exdoc-mode-toggle"
                          onClick={() =>
                            setShowAnnotatedSections((prev) => ({
                              ...prev,
                              timeComplexity: !prev.timeComplexity,
                            }))
                          }
                        >
                          {showAnnotatedSections.timeComplexity
                            ? 'Chuyển sang chỉnh sửa'
                            : `Xem ${timeComments.length} đoạn góp ý`}
                        </button>
                      )}
                    </div>

                    {showAnnotatedSections.timeComplexity && timeComments.length > 0 ? (
                      <div className="exdoc-annotated-box exdoc-annotated-box--inline">
                        <DocAnnotatedText
                          text={fields.timeComplexity}
                          comments={timeComments}
                          activeCommentId={activeCommentId}
                          onSelectComment={(id) => setActiveCommentId(id)}
                          emptyText="Chưa ghi độ phức tạp thời gian."
                          inline
                        />
                      </div>
                    ) : (
                      <>
                        <input
                          id="exdoc-time-input"
                          type="text"
                          className="exdoc-plain-input"
                          value={fields.timeComplexity}
                          onChange={(event) => {
                            setFields((prev) => ({
                              ...prev,
                              timeComplexity: event.target.value,
                            }))
                            if (savedNotice) setSavedNotice(null)
                          }}
                          placeholder="Ví dụ: O(n log n)"
                        />
                        <div className="exdoc-presets" aria-label="Chọn nhanh độ phức tạp thời gian">
                          {TIME_COMPLEXITY_PRESETS.map((preset) => {
                            const active = fields.timeComplexity.trim() === preset
                            return (
                              <button
                                key={preset}
                                type="button"
                                className={`exdoc-preset-chip${active ? ' exdoc-preset-chip--active' : ''}`}
                                onClick={() => {
                                  setFields((prev) => ({ ...prev, timeComplexity: preset }))
                                  if (savedNotice) setSavedNotice(null)
                                }}
                              >
                                {preset}
                              </button>
                            )
                          })}
                        </div>
                      </>
                    )}
                  </section>

                  {/* 3. Code C++ */}
                  <section ref={codeSectionRef} className="exdoc-field">
                    <div className="exdoc-field-head">
                      <span className="exdoc-field-label">
                        <Code2 size={15} aria-hidden="true" />
                        <span>Code C++</span>
                        {codeComments.length > 0 && (
                          <span className="exdoc-field-cmt-count">
                            {codeComments.length} góp ý
                          </span>
                        )}
                      </span>
                      <div className="exdoc-code-actions">
                        <button
                          type="button"
                          className="exdoc-tool-btn"
                          onClick={() => void handlePasteCode()}
                          disabled={isSaving}
                          title="Dán code từ clipboard"
                        >
                          <ClipboardPaste size={13} aria-hidden="true" />
                          <span>Dán</span>
                        </button>
                        <button
                          type="button"
                          className="exdoc-tool-btn"
                          onClick={() => void handleCopyCode()}
                          disabled={isSaving}
                          title="Sao chép code"
                        >
                          {copiedCode ? (
                            <Check size={13} aria-hidden="true" />
                          ) : (
                            <Copy size={13} aria-hidden="true" />
                          )}
                          <span>{copiedCode ? 'Đã chép' : 'Sao chép'}</span>
                        </button>
                        <button
                          type="button"
                          className="exdoc-tool-btn"
                          onClick={handleResetTemplate}
                          disabled={isSaving}
                          title="Đặt lại khung code C++ mẫu"
                        >
                          <RotateCcw size={13} aria-hidden="true" />
                          <span>Đặt lại mẫu</span>
                        </button>
                      </div>
                    </div>

                    <div className="exdoc-monaco-wrap">
                      <MonacoEditor
                        height="300px"
                        language="cpp"
                        theme={theme === 'light' ? 'test-generator-light' : 'test-generator'}
                        value={fields.code}
                        onChange={(value) => {
                          setFields((prev) => ({ ...prev, code: value ?? '' }))
                          if (savedNotice) setSavedNotice(null)
                        }}
                        onMount={(editor, monaco) => {
                          monacoRef.current = { editor, monaco, decorations: [] }
                          syncCodeDecorations()
                        }}
                        options={{
                          minimap: { enabled: false },
                          fontSize: 13.5,
                          lineHeight: 22,
                          tabSize: 4,
                          scrollBeyondLastLine: false,
                          wordWrap: 'on',
                          automaticLayout: true,
                          padding: { top: 10, bottom: 10 },
                        }}
                      />
                    </div>
                  </section>
                </div>
              </div>
            )}

            <footer className="exdoc-footer">
              <div className="exdoc-footer-status">
                {saveError ? (
                  <p className="exdoc-error" role="alert">
                    {saveError}
                  </p>
                ) : loadError ? (
                  <p className="exdoc-hint">
                    Vui lòng nhấn &ldquo;Thử lại&rdquo; để tải bài làm trước khi chỉnh sửa hoặc lưu.
                  </p>
                ) : savedNotice ? (
                  <p className="exdoc-saved" role="status">
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span>{savedNotice}</span>
                  </p>
                ) : doc?.updatedAt ? (
                  <p className="exdoc-hint">
                    Cập nhật lần cuối: {formatSavedTime(doc.updatedAt)} · Ctrl+S để lưu nháp
                  </p>
                ) : (
                  <p className="exdoc-hint">
                    Ghi văn bản thường, không cần Markdown · Ctrl+S để lưu nháp
                  </p>
                )}
              </div>

              <div className="exdoc-actions">
                <button
                  type="button"
                  className="button button--secondary exdoc-btn-draft"
                  disabled={loading || isSaving || Boolean(loadError)}
                  onClick={() => void handleSave('draft')}
                >
                  {savingStatus === 'draft' ? (
                    <Loader2 size={15} className="exdoc-spinner" aria-hidden="true" />
                  ) : (
                    <Save size={15} aria-hidden="true" />
                  )}
                  <span>{savingStatus === 'draft' ? 'Đang lưu…' : 'Lưu nháp'}</span>
                </button>
                <button
                  type="button"
                  className="button button--primary exdoc-btn-submit"
                  disabled={loading || isSaving || Boolean(loadError)}
                  onClick={() => void handleSave('submitted')}
                >
                  {savingStatus === 'submitted' ? (
                    <Loader2 size={15} className="exdoc-spinner" aria-hidden="true" />
                  ) : (
                    <Send size={15} aria-hidden="true" />
                  )}
                  <span>
                    {savingStatus === 'submitted' ? 'Đang gửi…' : 'Gửi GV xem'}
                  </span>
                </button>
              </div>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default ExerciseDocModal
