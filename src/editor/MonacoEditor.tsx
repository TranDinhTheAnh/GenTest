import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
} from 'react'
import type Editor from '@monaco-editor/react'

type EditorProps = ComponentProps<typeof Editor>
type LoadedState = { language: string; component: ComponentType<EditorProps> }
type ErrorState = { language: string; retryCount: number; message: string }

function getErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.trim()) return error.message
  return 'Lỗi không xác định.'
}

export default function MonacoEditor(props: EditorProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [isNearViewport, setIsNearViewport] = useState(false)
  const [loadedEditor, setLoadedEditor] = useState<LoadedState>()
  const [loadError, setLoadError] = useState<ErrorState>()
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    if (typeof IntersectionObserver === 'undefined') {
      const frame = requestAnimationFrame(() => setIsNearViewport(true))
      return () => cancelAnimationFrame(frame)
    } else {
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setIsNearViewport(true)
            observer.disconnect()
          }
        },
        { rootMargin: '160px 0px' },
      )
      observer.observe(container)
      return () => observer.disconnect()
    }
  }, [])

  const language = props.language ?? ''

  useEffect(() => {
    if (!isNearViewport) return

    let active = true
    void import('./monacoSetup')
      .then((module) => module.loadMonacoLanguage(language))
      .then(() => import('./MonacoEditorContent'))
      .then(({ default: LoadedEditorView }) => {
        if (active) {
          setLoadError(undefined)
          setLoadedEditor({
            language,
            component: LoadedEditorView,
          })
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError({
            language,
            retryCount,
            message: getErrorMessage(error),
          })
        }
      })

    return () => {
      active = false
    }
  }, [isNearViewport, language, retryCount])

  const currentError =
    loadError?.language === language && loadError.retryCount === retryCount
      ? loadError.message
      : undefined
  const EditorView =
    loadedEditor?.language === language ? loadedEditor.component : null

  const height = props.height ?? '300px'
  if (currentError) {
    return (
      <div className="editor-loading editor-load-error" role="alert" style={{ height }}>
        <span>Không thể tải trình soạn thảo: {currentError}</span>
        <button
          type="button"
          className="button button--secondary button--compact"
          onClick={() => setRetryCount((count) => count + 1)}
        >
          Thử tải lại
        </button>
      </div>
    )
  }

  if (!EditorView) {
    if (!isNearViewport) {
      return (
        <div
          ref={containerRef}
          className="editor-loading editor-loading--deferred"
          aria-hidden="true"
          style={{ height }}
        />
      )
    }

    return (
      <div className="editor-loading" role="status" style={{ height }}>
        {props.loading ?? 'Đang tải trình soạn thảo…'}
      </div>
    )
  }

  return <EditorView {...props} />
}
