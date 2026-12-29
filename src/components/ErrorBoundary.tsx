import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, Home, RotateCcw } from 'lucide-react'

interface ErrorBoundaryProps {
  children: ReactNode
  sectionName?: string
  resetKey?: string | number
  onResetHome?: () => void
}

interface ErrorBoundaryState {
  hasError: boolean
  error: Error | null
  prevResetKey?: string | number
}

function isChunkLoadError(error: Error | null): boolean {
  if (!error) return false
  const text = `${error.name} ${error.message}`
  return (
    text.includes('Failed to fetch dynamically imported module') ||
    text.includes('Importing a module script failed') ||
    text.includes('ChunkLoadError')
  )
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    error: null,
    prevResetKey: this.props.resetKey,
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      error,
    }
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    if (props.resetKey !== state.prevResetKey) {
      return {
        hasError: false,
        error: null,
        prevResetKey: props.resetKey,
      }
    }
    return null
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    const scope = this.props.sectionName ? ` (${this.props.sectionName})` : ''
    console.error(`[ErrorBoundary] Lỗi hiển thị${scope}:`, error, errorInfo)
  }

  private handleRetry = () => {
    if (isChunkLoadError(this.state.error)) {
      window.location.reload()
      return
    }
    this.setState({ hasError: false, error: null })
  }

  private handleResetHome = () => {
    this.setState({ hasError: false, error: null })
    this.props.onResetHome?.()
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    const { sectionName, onResetHome } = this.props
    const errorMessage = this.state.error?.message?.trim()
    const errorDetail = import.meta.env.DEV
      ? this.state.error?.stack?.trim() || errorMessage
      : errorMessage

    return (
      <section
        role="alert"
        aria-live="assertive"
        style={{
          display: 'grid',
          placeItems: 'center',
          minHeight: '320px',
          padding: '24px',
        }}
      >
        <div
          style={{
            width: 'min(100%, 540px)',
            padding: '28px',
            borderRadius: '14px',
            border: '1px solid var(--app-border)',
            background: 'var(--app-surface)',
            color: 'var(--app-text-primary)',
            boxShadow: '0 12px 32px var(--app-shadow)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              marginBottom: '12px',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                display: 'grid',
                width: '40px',
                height: '40px',
                flexShrink: 0,
                placeItems: 'center',
                borderRadius: '10px',
                background: 'color-mix(in srgb, var(--app-error) 14%, transparent)',
                color: 'var(--app-error)',
              }}
            >
              <AlertTriangle size={20} strokeWidth={2} />
            </span>
            <div>
              <h2
                style={{
                  margin: 0,
                  fontSize: '1.05rem',
                  fontWeight: 600,
                  lineHeight: 1.35,
                  color: 'var(--app-text-primary)',
                }}
              >
                Đã xảy ra lỗi khi hiển thị trang
              </h2>
              {sectionName && (
                <p
                  style={{
                    margin: '2px 0 0',
                    fontSize: '0.875rem',
                    color: 'var(--app-text-secondary)',
                  }}
                >
                  Khu vực: {sectionName}
                </p>
              )}
            </div>
          </div>

          <p
            style={{
              margin: '0 0 16px',
              fontSize: '0.925rem',
              lineHeight: 1.55,
              color: 'var(--app-text-secondary)',
            }}
          >
            Nội dung này gặp sự cố ngoài dự kiến. Các trang khác vẫn hoạt động bình
            thường — bạn có thể thử tải lại khu vực này hoặc quay về Tổng quan.
          </p>

          {errorDetail && (
            <details
              style={{
                marginBottom: '20px',
                borderRadius: '8px',
                border: '1px solid var(--app-border)',
                background: 'var(--app-surface-raised)',
                padding: '10px 12px',
              }}
            >
              <summary
                style={{
                  cursor: 'pointer',
                  fontSize: '0.85rem',
                  fontWeight: 500,
                  color: 'var(--app-text-secondary)',
                }}
              >
                Xem chi tiết lỗi
              </summary>
              <pre
                style={{
                  margin: '10px 0 0',
                  maxHeight: '160px',
                  overflow: 'auto',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  fontSize: '0.78rem',
                  lineHeight: 1.5,
                  color: 'var(--app-text-primary)',
                }}
              >
                {errorDetail}
              </pre>
            </details>
          )}

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <button
              type="button"
              className="button button--primary"
              onClick={this.handleRetry}
            >
              <RotateCcw size={15} aria-hidden="true" />
              <span>Thử lại</span>
            </button>
            {onResetHome && (
              <button
                type="button"
                className="button button--secondary"
                onClick={this.handleResetHome}
              >
                <Home size={15} aria-hidden="true" />
                <span>Quay về Tổng quan</span>
              </button>
            )}
          </div>
        </div>
      </section>
    )
  }
}
