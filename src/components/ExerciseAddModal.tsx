import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Plus, X } from 'lucide-react'
import { GlassOptic } from './GlassOptic'
import {
  exerciseService,
  type ExerciseDifficulty,
  type ExerciseItem,
} from '../services/exerciseService'

export interface ExerciseAddModalProps {
  open: boolean
  theme: 'dark' | 'light'
  existingTopics: string[]
  existingSources: string[]
  onClose: () => void
  onCreated: (exercise: ExerciseItem) => void
}

const DIFFICULTIES: ExerciseDifficulty[] = ['Dễ', 'Trung bình', 'Khó']

export function ExerciseAddModal({
  open,
  theme,
  existingTopics,
  existingSources,
  onClose,
  onCreated,
}: ExerciseAddModalProps) {
  const [code, setCode] = useState('')
  const [topic, setTopic] = useState('')
  const [title, setTitle] = useState('')
  const [source, setSource] = useState('')
  const [difficulty, setDifficulty] = useState<ExerciseDifficulty>('Dễ')
  const [problemUrl, setProblemUrl] = useState('')
  const [pdfSolutionUrl, setPdfSolutionUrl] = useState('')
  const [pdfFileName, setPdfFileName] = useState('')
  const [mainIdea, setMainIdea] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const isReducedMotion = useReducedMotion()

  const handleClose = useCallback(() => {
    if (submitting) return
    setError(null)
    onClose()
  }, [submitting, onClose])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, handleClose])

  const resetForm = () => {
    setCode('')
    setTopic('')
    setTitle('')
    setSource('')
    setDifficulty('Dễ')
    setProblemUrl('')
    setPdfSolutionUrl('')
    setPdfFileName('')
    setMainIdea('')
    setError(null)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)

    const trimmedCode = code.trim()
    const trimmedTopic = topic.trim()
    const trimmedTitle = title.trim()
    const trimmedSource = source.trim()
    const trimmedProblemUrl = problemUrl.trim()

    if (!trimmedCode || !trimmedTopic || !trimmedTitle || !trimmedSource || !trimmedProblemUrl) {
      setError('Vui lòng điền đầy đủ các trường bắt buộc.')
      return
    }

    setSubmitting(true)
    try {
      const created = await exerciseService.create({
        code: trimmedCode,
        topic: trimmedTopic,
        title: trimmedTitle,
        source: trimmedSource,
        difficulty,
        problemUrl: trimmedProblemUrl,
        pdfSolutionUrl: pdfSolutionUrl.trim() || undefined,
        pdfFileName: pdfFileName.trim() || undefined,
        mainIdea: mainIdea.trim() || undefined,
      })
      resetForm()
      onCreated(created)
      onClose()
    } catch (err) {
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể thêm bài tập mới.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="exercise-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: isReducedMotion ? 0.1 : 0.18 }}
          onClick={(event) => {
            if (event.target === event.currentTarget) handleClose()
          }}
        >
          <motion.div
            className="exercise-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exercise-modal-title"
            initial={isReducedMotion ? false : { opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: isReducedMotion ? 0 : 8, scale: 0.98 }}
            transition={{ duration: isReducedMotion ? 0.1 : 0.2 }}
          >
            <GlassOptic tone={theme} blur={26} liquid />

            <div className="exercise-modal-header">
              <div>
                <h2 id="exercise-modal-title">Thêm bài tập mới</h2>
                <p>Bài tập mới sẽ hiển thị ngay với nhãn “Mới” cho toàn bộ lớp.</p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Đóng hộp thoại thêm bài tập"
                disabled={submitting}
                onClick={handleClose}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <form className="exercise-modal-form" onSubmit={handleSubmit}>
              <div className="exercise-modal-grid">
                <label className="auth-field">
                  <span>Mã bài *</span>
                  <div className="auth-input-wrap">
                    <input
                      type="text"
                      required
                      maxLength={64}
                      placeholder="Ví dụ: DP042"
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                    />
                  </div>
                </label>

                <div className="auth-field">
                  <span id="exercise-difficulty-label">Độ khó *</span>
                  <div
                    className="exercise-modal-pills"
                    role="radiogroup"
                    aria-labelledby="exercise-difficulty-label"
                  >
                    {DIFFICULTIES.map((level) => {
                      const active = difficulty === level
                      const tone =
                        level === 'Dễ'
                          ? 'easy'
                          : level === 'Trung bình'
                            ? 'medium'
                            : 'hard'
                      return (
                        <button
                          key={level}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`exercise-modal-pill exercise-modal-pill--${tone}${active ? ' exercise-modal-pill--active' : ''}`}
                          onClick={() => setDifficulty(level)}
                        >
                          {level}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <label className="auth-field exercise-modal-field--wide">
                  <span>Tên bài *</span>
                  <div className="auth-input-wrap">
                    <input
                      type="text"
                      required
                      maxLength={200}
                      placeholder="Ví dụ: Dãy con tăng dài nhất"
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                    />
                  </div>
                </label>

                <label className="auth-field">
                  <span>Chủ đề *</span>
                  <div className="auth-input-wrap">
                    <input
                      type="text"
                      required
                      list="exercise-topic-options"
                      maxLength={120}
                      placeholder="Chọn hoặc nhập chủ đề"
                      value={topic}
                      onChange={(event) => setTopic(event.target.value)}
                    />
                    <datalist id="exercise-topic-options">
                      {existingTopics.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
                  </div>
                </label>

                <label className="auth-field">
                  <span>Nguồn *</span>
                  <div className="auth-input-wrap">
                    <input
                      type="text"
                      required
                      list="exercise-source-options"
                      maxLength={120}
                      placeholder="Ví dụ: CSES, Codeforces, VNOJ"
                      value={source}
                      onChange={(event) => setSource(event.target.value)}
                    />
                    <datalist id="exercise-source-options">
                      {existingSources.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
                  </div>
                </label>

                <label className="auth-field exercise-modal-field--wide">
                  <span>Link đề bài *</span>
                  <div className="auth-input-wrap">
                    <input
                      type="url"
                      required
                      placeholder="https://..."
                      value={problemUrl}
                      onChange={(event) => setProblemUrl(event.target.value)}
                    />
                  </div>
                </label>

                <label className="auth-field">
                  <span>Link PDF lời giải (tuỳ chọn)</span>
                  <div className="auth-input-wrap">
                    <input
                      type="url"
                      placeholder="https://drive.google.com/..."
                      value={pdfSolutionUrl}
                      onChange={(event) => setPdfSolutionUrl(event.target.value)}
                    />
                  </div>
                </label>

                <label className="auth-field">
                  <span>Tên file PDF (tuỳ chọn)</span>
                  <div className="auth-input-wrap">
                    <input
                      type="text"
                      maxLength={180}
                      placeholder="Ví dụ: DP042_editorial.pdf"
                      value={pdfFileName}
                      onChange={(event) => setPdfFileName(event.target.value)}
                    />
                  </div>
                </label>

                <label className="auth-field exercise-modal-field--wide">
                  <span>Ý tưởng chính (tuỳ chọn)</span>
                  <div className="auth-input-wrap exercise-modal-textarea-wrap">
                    <textarea
                      rows={3}
                      maxLength={2000}
                      placeholder="Tóm tắt hướng giải, cấu trúc dữ liệu hoặc nhận xét quan trọng..."
                      value={mainIdea}
                      onChange={(event) => setMainIdea(event.target.value)}
                    />
                  </div>
                </label>
              </div>

              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}

              <footer className="exercise-modal-actions">
                <button
                  type="button"
                  className="button button--secondary"
                  disabled={submitting}
                  onClick={handleClose}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="button button--primary"
                  disabled={submitting}
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>{submitting ? 'Đang thêm…' : 'Thêm bài tập'}</span>
                </button>
              </footer>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
