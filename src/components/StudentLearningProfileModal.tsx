import { useEffect, useRef, useState } from 'react'
import { RotateCcw, Sparkles, X } from 'lucide-react'
import type { LearningProfile } from '../../test-generator/shared/src/learning-profile'
import { authService } from '../services/authService'
import { GlassOptic } from './GlassOptic'
import { LearningProfileContent } from './LearningProfileContent'

export function StudentLearningProfileModal({
  theme,
  student,
  onClose,
}: {
  theme: 'dark' | 'light'
  student: { userId: string; name: string }
  onClose: () => void
}) {
  const [profile, setProfile] = useState<LearningProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [resetError, setResetError] = useState<string | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [prevUserId, setPrevUserId] = useState(student.userId)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  if (student.userId !== prevUserId) {
    setPrevUserId(student.userId)
    setProfile(null)
    setResetting(false)
    setLoading(true)
    setError(null)
    setResetError(null)
    setConfirmReset(false)
  }

  useEffect(() => {
    let active = true
    authService
      .getStudentLearningProfile(student.userId)
      .then((result) => {
        if (active) setProfile(result)
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Không thể tải hồ sơ cá nhân của học sinh.',
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [student.userId])

  useEffect(() => {
    const previousActive =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      previousActive?.focus()
    }
  }, [])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !resetting) onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose, resetting])

  const handleReset = async () => {
    setResetting(true)
    setResetError(null)
    try {
      await authService.resetStudentLearningProfile(student.userId)
      setProfile(null)
      setConfirmReset(false)
    } catch (err) {
      setResetError(
        err instanceof Error
          ? err.message
          : 'Không thể đặt lại hồ sơ học sinh.',
      )
    } finally {
      setResetting(false)
    }
  }

  return (
    <div
      className="auth-modal-backdrop lp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lp-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !resetting) onClose()
      }}
    >
      <div className="lp-modal-card">
        <GlassOptic tone={theme} blur={24} liquid />
        <header className="lp-modal-head">
          <div className="lp-modal-title-group">
            <span className="lp-modal-icon" aria-hidden="true">
              <Sparkles size={18} />
            </span>
            <div>
              <h3 id="lp-modal-title">Hồ sơ cá nhân · {student.name}</h3>
              <p>Phân tích điểm yếu và lộ trình khắc phục từ AI</p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="lp-modal-close"
            onClick={() => {
              if (!resetting) onClose()
            }}
            disabled={resetting}
            aria-label="Đóng hộp thoại hồ sơ cá nhân"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="lp-modal-content">
          {resetError && (
            <p className="auth-error" role="alert">
              {resetError}
            </p>
          )}
          <LearningProfileContent
            profile={profile}
            loading={loading}
            error={error}
          />
        </div>

        <footer className="lp-modal-footer">
          {!loading && !error && profile && profile.analysisCount > 0 ? (
            confirmReset ? (
              <div className="lp-reset-confirm">
                <span>Xóa toàn bộ phân tích AI của học sinh này?</span>
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={() => {
                    setConfirmReset(false)
                    setResetError(null)
                  }}
                  disabled={resetting}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="button button--primary lp-btn-danger"
                  onClick={() => void handleReset()}
                  disabled={resetting}
                >
                  {resetting ? 'Đang xóa…' : 'Xác nhận đặt lại'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="button button--secondary lp-btn-reset"
                onClick={() => {
                  setResetError(null)
                  setConfirmReset(true)
                }}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Đặt lại hồ sơ</span>
              </button>
            )
          ) : (
            <span />
          )}
          <button
            type="button"
            className="button button--secondary"
            onClick={() => {
              if (!resetting) onClose()
            }}
            disabled={resetting}
          >
            Đóng
          </button>
        </footer>
      </div>
    </div>
  )
}
