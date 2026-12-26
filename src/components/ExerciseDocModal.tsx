import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import {
  Bold,
  CheckCircle2,
  Code2,
  Columns2,
  Eye,
  Heading2,
  Loader2,
  MessageSquareQuote,
  PenLine,
  Save,
  Send,
  Sigma,
  SquareFunction,
  X,
} from 'lucide-react'
import { GlassOptic } from './GlassOptic'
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

type EditorMode = 'write' | 'split' | 'preview'

const DEFAULT_TEMPLATE = `## Ý tưởng


## Độ phức tạp
- Thời gian: $O(?)$
- Bộ nhớ: $O(?)$

## Code
\`\`\`cpp
#include <bits/stdc++.h>
using namespace std;

int main() {
  
  return 0;
}
\`\`\``

const STATUS_LABELS: Record<ExerciseDocStatus, string> = {
  draft: 'Nháp',
  submitted: 'Đã gửi',
  approved: 'Đã duyệt',
  needs_revision: 'Cần sửa',
}

interface ToolbarSnippet {
  id: string
  label: string
  icon: typeof Heading2
  before: string
  after: string
  placeholder: string
}

const TOOLBAR_SNIPPETS: ToolbarSnippet[] = [
  {
    id: 'heading',
    label: 'Tiêu đề',
    icon: Heading2,
    before: '## ',
    after: '',
    placeholder: 'Tiêu đề mục',
  },
  {
    id: 'bold',
    label: 'In đậm',
    icon: Bold,
    before: '**',
    after: '**',
    placeholder: 'nội dung',
  },
  {
    id: 'math-inline',
    label: 'Công thức',
    icon: Sigma,
    before: '$',
    after: '$',
    placeholder: 'O(n \\log n)',
  },
  {
    id: 'math-block',
    label: 'Khối toán',
    icon: SquareFunction,
    before: '\n$$\n',
    after: '\n$$\n',
    placeholder: 'dp[i] = \\max(dp[i-1], a[i])',
  },
  {
    id: 'code-cpp',
    label: 'Code C++',
    icon: Code2,
    before: '\n```cpp\n',
    after: '\n```\n',
    placeholder: '// Viết code C++ tại đây',
  },
  {
    id: 'code-python',
    label: 'Code Python',
    icon: Code2,
    before: '\n```python\n',
    after: '\n```\n',
    placeholder: '# Viết code Python tại đây',
  },
]

function formatSavedTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
  } catch {
    return iso
  }
}

export function ExerciseDocModal({
  open,
  theme,
  exercise,
  onClose,
  onSaved,
}: ExerciseDocModalProps) {
  const [doc, setDoc] = useState<ExerciseDoc | null>(null)
  const [content, setContent] = useState(DEFAULT_TEMPLATE)
  const [mode, setMode] = useState<EditorMode>('split')
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [savingStatus, setSavingStatus] = useState<'draft' | 'submitted' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const isReducedMotion = useReducedMotion()

  const activeKey = open && exercise ? exercise.code : null
  const loading = activeKey !== null && loadedKey !== activeKey
  const isSaving = savingStatus !== null

  useEffect(() => {
    if (!open || !exercise) return

    let cancelled = false
    const code = exercise.code

    exerciseService
      .getMyDoc(code)
      .then((existing) => {
        if (cancelled) return
        setDoc(existing)
        setError(null)
        setSavedNotice(null)
        if (existing && existing.content.trim().length > 0) {
          setContent(existing.content)
        } else {
          setContent(DEFAULT_TEMPLATE)
        }
      })
      .catch((err) => {
        if (cancelled) return
        setDoc(null)
        setContent(DEFAULT_TEMPLATE)
        setSavedNotice(null)
        setError(
          err instanceof Error && err.message.trim()
            ? err.message
            : 'Không thể tải tài liệu lời giải.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(code)
      })

    return () => {
      cancelled = true
    }
  }, [open, exercise])

  const handleClose = useCallback(() => {
    if (isSaving) return
    setLoadedKey(null)
    setError(null)
    setSavedNotice(null)
    onClose()
  }, [isSaving, onClose])

  const handleSave = useCallback(
    async (status: 'draft' | 'submitted') => {
      if (!exercise || loading || isSaving) return
      setError(null)
      setSavedNotice(null)
      setSavingStatus(status)
      try {
        const saved = await exerciseService.saveMyDoc(exercise.code, {
          content,
          status,
        })
        setDoc(saved)
        setSavedNotice(
          status === 'submitted'
            ? `Đã gửi GV xem lúc ${formatSavedTime(saved.updatedAt)}`
            : `Đã lưu nháp lúc ${formatSavedTime(saved.updatedAt)}`,
        )
        onSaved(saved)
      } catch (err) {
        setError(
          err instanceof Error && err.message.trim()
            ? err.message
            : 'Không thể lưu tài liệu lời giải.',
        )
      } finally {
        setSavingStatus(null)
      }
    },
    [exercise, loading, isSaving, content, onSaved],
  )

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleClose()
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void handleSave('draft')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, handleClose, handleSave])

  const handleInsertSnippet = (snippet: ToolbarSnippet) => {
    const textarea = textareaRef.current
    if (!textarea) {
      setContent((prev) => `${prev}${snippet.before}${snippet.placeholder}${snippet.after}`)
      return
    }
    const start = textarea.selectionStart ?? content.length
    const end = textarea.selectionEnd ?? content.length
    const selected = content.slice(start, end)
    const middle = selected || snippet.placeholder
    const inserted = `${snippet.before}${middle}${snippet.after}`
    const next = `${content.slice(0, start)}${inserted}${content.slice(end)}`
    setContent(next)

    const selectStart = start + snippet.before.length
    const selectEnd = selectStart + middle.length
    requestAnimationFrame(() => {
      textarea.focus()
      textarea.setSelectionRange(selectStart, selectEnd)
    })
  }

  const currentStatus: ExerciseDocStatus | null = doc?.status ?? null
  const hasFeedback = Boolean(doc?.teacherFeedback && doc.teacherFeedback.trim().length > 0)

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
            className="exdoc-modal"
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

            {hasFeedback && doc && (
              <div className="exdoc-feedback" role="note">
                <MessageSquareQuote size={18} aria-hidden="true" className="exdoc-feedback-icon" />
                <div className="exdoc-feedback-body">
                  <div className="exdoc-feedback-title">
                    Nhận xét của Giáo viên
                    {doc.reviewedBy ? ` · ${doc.reviewedBy}` : ''}
                    {doc.reviewedAt ? ` · ${formatSavedTime(doc.reviewedAt)}` : ''}
                  </div>
                  <p className="exdoc-feedback-text">{doc.teacherFeedback}</p>
                </div>
              </div>
            )}

            <div className="exdoc-toolbar">
              <div
                className="exdoc-snippets"
                role="toolbar"
                aria-label="Chèn nhanh định dạng Markdown"
              >
                {TOOLBAR_SNIPPETS.map((snippet) => {
                  const Icon = snippet.icon
                  return (
                    <button
                      key={snippet.id}
                      type="button"
                      className="exdoc-tool-btn"
                      onClick={() => handleInsertSnippet(snippet)}
                      disabled={loading || isSaving}
                      title={snippet.label}
                    >
                      <Icon size={14} aria-hidden="true" />
                      <span>{snippet.label}</span>
                    </button>
                  )
                })}
              </div>

              <div
                className="exdoc-modes"
                role="tablist"
                aria-label="Chế độ hiển thị"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'write'}
                  className={`exdoc-mode-btn${mode === 'write' ? ' exdoc-mode-btn--active' : ''}`}
                  onClick={() => setMode('write')}
                >
                  <PenLine size={14} aria-hidden="true" />
                  <span>Soạn thảo</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'split'}
                  className={`exdoc-mode-btn${mode === 'split' ? ' exdoc-mode-btn--active' : ''}`}
                  onClick={() => setMode('split')}
                >
                  <Columns2 size={14} aria-hidden="true" />
                  <span>Chia đôi</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'preview'}
                  className={`exdoc-mode-btn${mode === 'preview' ? ' exdoc-mode-btn--active' : ''}`}
                  onClick={() => setMode('preview')}
                >
                  <Eye size={14} aria-hidden="true" />
                  <span>Xem trước</span>
                </button>
              </div>
            </div>

            {loading ? (
              <div className="exdoc-loading">
                <Loader2 size={20} className="exdoc-spinner" aria-hidden="true" />
                <span>Đang tải lời giải…</span>
              </div>
            ) : (
              <div className={`exdoc-body exdoc-body--${mode}`}>
                {mode !== 'preview' && (
                  <div className="exdoc-editor-pane">
                    <textarea
                      ref={textareaRef}
                      className="exdoc-textarea"
                      value={content}
                      onChange={(event) => {
                        setContent(event.target.value)
                        if (savedNotice) setSavedNotice(null)
                      }}
                      placeholder="Viết ý tưởng, phân tích độ phức tạp (LaTeX $...$), và dán code lời giải tại đây…"
                      spellCheck={false}
                      aria-label="Nội dung lời giải Markdown"
                    />
                  </div>
                )}

                {mode !== 'write' && (
                  <div className="exdoc-preview-pane">
                    <div className="exdoc-preview">
                      {content.trim().length > 0 ? (
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm, remarkMath]}
                          rehypePlugins={[rehypeKatex]}
                        >
                          {content}
                        </ReactMarkdown>
                      ) : (
                        <p className="exdoc-preview-empty">
                          Chưa có nội dung để xem trước.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <footer className="exdoc-footer">
              <div className="exdoc-footer-status">
                {error ? (
                  <p className="exdoc-error" role="alert">
                    {error}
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
                    Hỗ trợ Markdown, LaTeX ($...$ / $$...$$) · Ctrl+S để lưu nháp
                  </p>
                )}
              </div>

              <div className="exdoc-actions">
                <button
                  type="button"
                  className="button button--secondary exdoc-btn-draft"
                  disabled={loading || isSaving}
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
                  disabled={loading || isSaving}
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
