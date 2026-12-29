import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Lock, LogIn, Mail, UserPlus, UserRound, X } from 'lucide-react'
import { GlassOptic } from './GlassOptic'
import { authService, type AuthUser } from '../services/authService'

type AuthMode = 'login' | 'register'

export interface AuthModalProps {
  open: boolean
  theme: 'dark' | 'light'
  initialMode?: AuthMode
  onClose: () => void
  onAuthenticated: (user: AuthUser) => void
}

export function AuthModal({
  open,
  theme,
  initialMode = 'login',
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [organization, setOrganization] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const isReducedMotion = useReducedMotion()
  const mountedRef = useRef(true)
  const openRef = useRef(open)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    openRef.current = open
  }, [open])

  const [prevOpen, setPrevOpen] = useState(open)
  const [prevInitialMode, setPrevInitialMode] = useState(initialMode)

  if (open !== prevOpen || initialMode !== prevInitialMode) {
    setPrevOpen(open)
    setPrevInitialMode(initialMode)
    if (open) {
      setMode(initialMode)
      setError(null)
    } else {
      setName('')
      setEmail('')
      setPassword('')
      setOrganization('')
      setError(null)
      setSubmitting(false)
    }
  }

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose, submitting])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setError(null)
    const trimmedName = name.trim()
    if (mode === 'register' && trimmedName.length < 2) {
      setError('Họ và tên phải có ít nhất 2 ký tự.')
      return
    }
    setSubmitting(true)
    try {
      const user =
        mode === 'login'
          ? await authService.login({ email: email.trim(), password })
          : await authService.register({
              name: trimmedName,
              email: email.trim(),
              password,
              organization: organization.trim(),
            })
      if (!mountedRef.current || !openRef.current) return
      setName('')
      setEmail('')
      setPassword('')
      setOrganization('')
      setError(null)
      onAuthenticated(user)
      onClose()
    } catch (err) {
      if (!mountedRef.current || !openRef.current) return
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể xác thực tài khoản.',
      )
    } finally {
      if (mountedRef.current) {
        setSubmitting(false)
      }
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="auth-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: isReducedMotion ? 0.1 : 0.18 }}
          onClick={(event) => {
            if (event.target === event.currentTarget && !submitting) onClose()
          }}
        >
          <motion.div
            className="auth-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
            initial={isReducedMotion ? false : { opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: isReducedMotion ? 0 : 8, scale: 0.98 }}
            transition={{ duration: isReducedMotion ? 0.1 : 0.2 }}
          >
            <GlassOptic tone={theme} blur={26} liquid />

            <div className="auth-modal-header">
              <div>
                <h2 id="auth-modal-title">
                  {mode === 'login' ? 'Đăng nhập CodeBase' : 'Tạo tài khoản Học sinh'}
                </h2>
                <p>
                  {mode === 'login'
                    ? 'Đăng nhập để đồng bộ hồ sơ và vai trò của bạn.'
                    : 'Tài khoản đăng ký mới mặc định có vai trò Học sinh.'}
                </p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Đóng hộp thoại tài khoản"
                disabled={submitting}
                onClick={onClose}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="auth-mode-switch" role="tablist" aria-label="Chế độ xác thực">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                disabled={submitting}
                className={mode === 'login' ? 'auth-mode-tab auth-mode-tab--active' : 'auth-mode-tab'}
                onClick={() => {
                  setMode('login')
                  setError(null)
                }}
              >
                <LogIn size={15} aria-hidden="true" />
                <span>Đăng nhập</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                disabled={submitting}
                className={mode === 'register' ? 'auth-mode-tab auth-mode-tab--active' : 'auth-mode-tab'}
                onClick={() => {
                  setMode('register')
                  setError(null)
                }}
              >
                <UserPlus size={15} aria-hidden="true" />
                <span>Đăng ký</span>
              </button>
            </div>

            <form className="auth-modal-form" onSubmit={handleSubmit}>
              {mode === 'register' && (
                <label className="auth-field">
                  <span>Họ và tên</span>
                  <div className="auth-input-wrap">
                    <UserRound size={16} aria-hidden="true" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      placeholder="Ví dụ: Nguyễn Minh Anh"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </div>
                </label>
              )}

              <label className="auth-field">
                <span>Email</span>
                <div className="auth-input-wrap">
                  <Mail size={16} aria-hidden="true" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
              </label>

              <label className="auth-field">
                <span>Mật khẩu</span>
                <div className="auth-input-wrap">
                  <Lock size={16} aria-hidden="true" />
                  <input
                    type="password"
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    maxLength={128}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder={mode === 'register' ? 'Tối thiểu 8 ký tự' : 'Nhập mật khẩu'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </div>
              </label>

              {mode === 'register' && (
                <label className="auth-field">
                  <span>Lớp / Trường (không bắt buộc)</span>
                  <div className="auth-input-wrap">
                    <input
                      type="text"
                      maxLength={160}
                      placeholder="Ví dụ: Lớp 11 Chuyên Tin"
                      value={organization}
                      onChange={(event) => setOrganization(event.target.value)}
                    />
                  </div>
                </label>
              )}

              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="button button--primary auth-submit"
                disabled={submitting}
              >
                {submitting
                  ? 'Đang xử lý…'
                  : mode === 'login'
                    ? 'Đăng nhập'
                    : 'Tạo tài khoản'}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
