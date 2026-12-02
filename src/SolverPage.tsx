import { useCallback, useEffect, useRef, useState } from 'react'
import MonacoEditor from './editor/MonacoEditor'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import {
  AlertCircle,
  ArrowDownToLine,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clipboard,
  Code2,
  FileText,
  HelpCircle,
  LoaderCircle,
  MessageCircle,
  Paperclip,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Sparkles,
  Square,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  api,
  type Project,
  type SolverConfidence,
  type SolverLanguage,
  type SolverResult,
  type SolverStageUpdate,
} from './lib/api'
import SolverChatPanel from './components/SolverChatPanel'
import 'katex/dist/katex.min.css'
import './SolverPage.css'

const stages = [
  'Hiểu đề',
  'Phân tích ràng buộc',
  'Viết lời giải',
  'Kiểm tra với ví dụ',
  'Viết lời giải vét cạn đối chiếu',
] as const

const sections = [
  { id: 'summary', title: 'Tóm tắt đề' },
  { id: 'constraints', title: 'Phân tích ràng buộc' },
  { id: 'idea', title: 'Ý tưởng chính' },
  { id: 'proof', title: 'Chứng minh' },
  { id: 'complexity', title: 'Độ phức tạp' },
  { id: 'main-code', title: 'Code chính' },
  { id: 'brute-force', title: 'Code vét cạn đối chiếu' },
  { id: 'examples', title: 'Kiểm tra ví dụ' },
] as const

type SectionId = (typeof sections)[number]['id']
type StageStatus = 'pending' | 'active' | 'complete' | 'stopped'
type SolverPageProps = {
  theme: 'dark' | 'light'
  onUseAsSampleCode: (problem: {
    statement: string
    language: 'cpp' | 'python' | 'pascal'
    code: string
  }) => void
}

const confidenceLabels: Record<
  SolverConfidence,
  { label: string; Icon: LucideIcon; className: string }
> = {
  high: {
    label: 'Cao',
    Icon: ShieldCheck,
    className: 'solver-confidence--high',
  },
  medium: {
    label: 'Trung bình',
    Icon: ShieldQuestion,
    className: 'solver-confidence--medium',
  },
  low: {
    label: 'Thấp',
    Icon: ShieldAlert,
    className: 'solver-confidence--low',
  },
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.trim()) return error.message
  return 'Đã có lỗi khi tạo lời giải. Đề bài vẫn được giữ nguyên; hãy thử lại.'
}

function getVisibleConfidence(result: SolverResult): SolverConfidence {
  if (result.examples.some((example) => example.status === 'failed')) return 'low'
  if (
    result.confidence === 'high' &&
    (result.examples.some((example) => example.status !== 'passed') ||
      result.bruteForceStatus !== 'passed')
  ) {
    return 'medium'
  }
  return result.confidence
}

function getFileExtension(language: SolverLanguage) {
  if (language === 'cpp17') return 'cpp'
  if (language === 'python') return 'py'
  return 'pas'
}

function SolverCode({
  code,
  language,
  theme,
  filename,
}: {
  code: string
  language: SolverLanguage
  theme: 'dark' | 'light'
  filename: string
}) {
  return (
    <div className="solver-code-frame">
      <div className="solver-code-toolbar">
        <span>
          <Code2 size={16} aria-hidden="true" />
          {filename}
        </span>
        <span>Chỉ đọc</span>
      </div>
      <div className="solver-monaco">
        <MonacoEditor
          height="360px"
          language={language === 'cpp17' ? 'cpp' : language}
          value={code}
          theme={theme === 'light' ? 'test-generator-light' : 'test-generator'}
          options={{
            readOnly: true,
            domReadOnly: true,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            wordWrap: 'on',
            fontSize: 14,
            lineHeight: 22,
            automaticLayout: true,
            tabSize: 4,
            renderLineHighlight: 'none',
            padding: { top: 16, bottom: 16 },
          }}
        />
      </div>
    </div>
  )
}

function SolverPage({ theme, onUseAsSampleCode }: SolverPageProps) {
  const [statement, setStatement] = useState('')
  const [problemAttachment, setProblemAttachment] = useState<{
    file: File
    previewUrl: string | null
  } | null>(null)
  const [attachmentError, setAttachmentError] = useState('')
  const attachmentPreviewUrlRef = useRef<string | null>(null)
  const [editorTab, setEditorTab] = useState<'write' | 'preview'>('write')
  const [language, setLanguage] = useState<SolverLanguage>('cpp17')
  const [timeLimit, setTimeLimit] = useState(1)
  const [memoryLimit, setMemoryLimit] = useState(256)
  const [isRunning, setIsRunning] = useState(false)
  const [hasStarted, setHasStarted] = useState(false)
  const [stageStatuses, setStageStatuses] = useState<StageStatus[]>(
    () => stages.map(() => 'pending'),
  )
  const [completedStage, setCompletedStage] = useState(-1)
  const [result, setResult] = useState<SolverResult | null>(null)
  const [clarificationQuestions, setClarificationQuestions] = useState<string[]>([])
  const [errorMessage, setErrorMessage] = useState('')
  const [stopped, setStopped] = useState(false)
  const [openSections, setOpenSections] = useState<Set<SectionId>>(
    () => new Set(['summary', 'constraints', 'idea']),
  )
  const [showConfidenceReason, setShowConfidenceReason] = useState(false)
  const [actionMessage, setActionMessage] = useState('')
  const [savePanelOpen, setSavePanelOpen] = useState(false)
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [projectsLoading, setProjectsLoading] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatExpanded, setChatExpanded] = useState(false)
  const [chatWidth, setChatWidth] = useState(() => {
    const savedWidth = window.localStorage.getItem('solver-chat-width')
    const storedWidth = savedWidth ? Number(savedWidth) : Number.NaN
    return Number.isFinite(storedWidth)
      ? Math.min(640, Math.max(340, storedWidth))
      : 420
  })
  const [mobileTab, setMobileTab] = useState<'solution' | 'chat'>('solution')
  const chatButtonRef = useRef<HTMLButtonElement>(null)
  const controllerRef = useRef<AbortController | null>(null)

  const runProblem = useCallback(async (
    nextStatement: string,
    demoConfidence: 'high' | 'low' = 'high',
  ) => {
    if (controllerRef.current) return
    const controller = new AbortController()
    controllerRef.current = controller
    setStatement(nextStatement)
    setIsRunning(true)
    setHasStarted(true)
    setStageStatuses(stages.map(() => 'pending'))
    setCompletedStage(-1)
    setResult(null)
    setClarificationQuestions([])
    setErrorMessage('')
    setStopped(false)
    setActionMessage('')
    setOpenSections(new Set(['summary', 'constraints', 'idea']))

    try {
      const response = await api.solveProblem(
        {
          statement: nextStatement,
          language,
          timeLimit,
          memoryLimit,
          demoConfidence,
        },
        controller.signal,
        (update: SolverStageUpdate) => {
          setResult(update.result)
          setStageStatuses((current) =>
            current.map((_, index) =>
              index < update.index ||
              (index === update.index && update.status === 'complete')
                ? 'complete'
                : index === update.index
                  ? 'active'
                  : 'pending',
            ),
          )
          if (update.status === 'complete') {
            setCompletedStage((current) => Math.max(current, update.index))
          }
        },
      )

      if (response.kind === 'clarification') {
        setResult(null)
        setStageStatuses(stages.map(() => 'pending'))
        setClarificationQuestions(response.questions)
      } else {
        setResult(response.result)
        setCompletedStage(stages.length - 1)
        setStageStatuses(stages.map(() => 'complete'))
      }
    } catch (error) {
      if (controller.signal.aborted) {
        setStopped(true)
        setStageStatuses((current) =>
          current.map((status) => (status === 'active' ? 'stopped' : status)),
        )
      } else {
        setErrorMessage(getErrorMessage(error))
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null
      setIsRunning(false)
    }
  }, [language, memoryLimit, timeLimit])

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault()
        void runProblem(statement)
      }
      if (event.altKey && event.shiftKey && event.key.toLowerCase() === 'a') {
        event.preventDefault()
        if (chatOpen) {
          setChatOpen(false)
          setChatExpanded(false)
          setMobileTab('solution')
          window.setTimeout(() => chatButtonRef.current?.focus(), 0)
        } else {
          setChatOpen(true)
          setMobileTab('chat')
        }
      }
      if (event.key === 'Escape' && chatOpen) {
        event.preventDefault()
        setChatOpen(false)
        setChatExpanded(false)
        setMobileTab('solution')
        window.setTimeout(() => chatButtonRef.current?.focus(), 0)
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [chatOpen, runProblem, statement])

  useEffect(() => {
    window.localStorage.setItem('solver-chat-width', String(chatWidth))
  }, [chatWidth])

  useEffect(
    () => () => {
      controllerRef.current?.abort()
      if (attachmentPreviewUrlRef.current) {
        URL.revokeObjectURL(attachmentPreviewUrlRef.current)
      }
    },
    [],
  )

  const changeProblemAttachment = (file: File | null) => {
    if (!file) return
    const fileName = file.name.toLowerCase()
    const isSupported =
      file.type.startsWith('image/') ||
      file.type === 'application/pdf' ||
      file.type === 'application/msword' ||
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      /\.(png|jpe?g|webp|gif|pdf|doc|docx)$/i.test(fileName)

    if (!isSupported) {
      setAttachmentError(
        'Chỉ nhận ảnh PNG/JPG/WEBP/GIF, PDF hoặc Word (DOC/DOCX).',
      )
      return
    }

    if (attachmentPreviewUrlRef.current) {
      URL.revokeObjectURL(attachmentPreviewUrlRef.current)
    }
    const previewUrl =
      file.type.startsWith('image/')
        ? URL.createObjectURL(file)
        : null
    attachmentPreviewUrlRef.current = previewUrl
    setAttachmentError('')
    setProblemAttachment({ file, previewUrl })
  }

  const runSample = async (demoConfidence: 'high' | 'low') => {
    setErrorMessage('')
    try {
      const sample = await api.getSolverSample()
      await runProblem(sample, demoConfidence)
    } catch (error) {
      setErrorMessage(getErrorMessage(error))
    }
  }

  const stopProblem = () => controllerRef.current?.abort()

  const toggleSection = (sectionId: SectionId) => {
    setOpenSections((current) => {
      const next = new Set(current)
      if (next.has(sectionId)) next.delete(sectionId)
      else next.add(sectionId)
      return next
    })
  }

  const openAllSections = () =>
    setOpenSections(new Set(sections.map((section) => section.id)))

  const closeAllSections = () => setOpenSections(new Set())

  const copyCode = async () => {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result.code[language])
      setActionMessage('Đã sao chép code chính vào bộ nhớ tạm.')
    } catch {
      setActionMessage('Không thể sao chép tự động. Hãy chọn và sao chép code trong khung.')
    }
  }

  const downloadCode = (code: string, baseName: string) => {
    if (!result) return
    const extension = getFileExtension(language)
    const url = URL.createObjectURL(
      new Blob([code], { type: 'text/plain;charset=utf-8' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = `${baseName}.${extension}`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  const openSavePanel = async () => {
    setSaveError('')
    setSavePanelOpen((open) => !open)
    if (savePanelOpen || projects.length > 0) return
    setProjectsLoading(true)
    try {
      const loadedProjects = await api.getProjects()
      setProjects(loadedProjects)
      setSelectedProjectId(loadedProjects[0]?.id ?? '')
    } catch (error) {
      setSaveError(getErrorMessage(error))
    } finally {
      setProjectsLoading(false)
    }
  }

  const saveResult = async () => {
    if (!result || !selectedProjectId) return
    setIsSaving(true)
    setSaveError('')
    try {
      const saved = await api.saveSolverSolution({
        projectId: selectedProjectId,
        statement,
        language,
        code: result.code[language],
      })
      setActionMessage(`Đã lưu lời giải vào dự án “${saved.projectName}”.`)
      setSavePanelOpen(false)
    } catch (error) {
      setSaveError(getErrorMessage(error))
    } finally {
      setIsSaving(false)
    }
  }

  const useAsSampleCode = () => {
    if (!result) return
    onUseAsSampleCode({
      statement,
      language: language === 'cpp17' ? 'cpp' : language,
      code: result.code[language],
    })
  }

  const effectiveConfidence = result ? getVisibleConfidence(result) : null
  const problemTitle =
    statement.match(/^\s*#\s+(.+)$/m)?.[1]?.trim() ?? ''
  const confidence =
    result && !isRunning && completedStage === stages.length - 1 && effectiveConfidence
    ? confidenceLabels[effectiveConfidence]
    : null
  const hasCompleteResult =
    Boolean(result) && !isRunning && completedStage === stages.length - 1
  const hasExampleFailure = result?.examples.some(
    (example) => example.status === 'failed',
  )
  const readySections: Set<SectionId> = new Set()
  if (result && completedStage >= 0) readySections.add('summary')
  if (result && completedStage >= 1) readySections.add('constraints')
  if (result && completedStage >= 2) {
    readySections.add('idea')
    readySections.add('proof')
    readySections.add('complexity')
  }
  if (result && completedStage >= 3) {
    readySections.add('main-code')
    readySections.add('examples')
  }
  if (result && completedStage >= 4) readySections.add('brute-force')

  const navigateToSection = (sectionId: SectionId) => {
    if (!readySections.has(sectionId)) return
    setOpenSections((current) => new Set(current).add(sectionId))
    window.setTimeout(
      () =>
        document
          .getElementById(`solver-section-${sectionId}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      0,
    )
  }

  return (
    <div
      className={`solver-chat-layout ${chatOpen ? 'is-chat-open' : ''} ${chatExpanded ? 'is-chat-expanded' : ''}`}
      data-mobile-tab={mobileTab}
      style={{
        gridTemplateColumns: chatOpen
          ? chatExpanded
            ? 'minmax(0, 1fr)'
            : `minmax(0, 1fr) 8px ${chatWidth}px`
          : 'minmax(0, 1fr)',
      }}
    >
      <div className="solver-chat-mobile-tabs" role="tablist" aria-label="Nội dung trang giải bài">
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'solution'}
          onClick={() => setMobileTab('solution')}
        >
          Lời giải
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'chat'}
          aria-controls="solver-chat-panel"
          onClick={() => {
            setMobileTab('chat')
            setChatOpen(true)
          }}
        >
          <MessageCircle size={16} aria-hidden="true" />
          Hỏi AI
        </button>
      </div>
      <div className="solver-page">
      <header className="solver-heading">
        <div>
          <h1>Giải bài</h1>
          <p>
            Nhận lời giải có thể kiểm tra, từ cách hiểu đề tới code và bằng chứng.
          </p>
        </div>
        <span className="solver-demo-label">
          <span aria-hidden="true" />
          Dữ liệu minh họa · chưa kết nối AI
        </span>
      </header>

      <section className="work-section statement-section solver-input-panel" aria-labelledby="solver-input-title">
        <div className="section-heading solver-input-heading">
          <div>
            <h2 id="solver-input-title">Đề bài</h2>
            <p>Dán đề hoặc viết bằng Markdown. Các ràng buộc giúp chọn đúng thuật toán.</p>
          </div>
          <span className="format-tag">Markdown</span>
        </div>

        <div className="statement-attachment-row">
          <label className="button button--secondary statement-attachment-upload" htmlFor="solver-problem-attachment">
            <Paperclip size={16} aria-hidden="true" />
            {problemAttachment ? 'Đổi tệp đề bài' : 'Đính kèm tệp đề bài'}
            <input
              id="solver-problem-attachment"
              className="statement-file-input"
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.doc,.docx,image/png,image/jpeg,image/webp,image/gif,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              aria-label="Chọn tệp đề bài"
              onChange={(event) => {
                changeProblemAttachment(event.currentTarget.files?.[0] ?? null)
                event.currentTarget.value = ''
              }}
            />
          </label>
          <p className="statement-attachment-hint">
            Ảnh PNG/JPG/WEBP/GIF · PDF · Word (DOC/DOCX). Có thể dán ảnh chụp vào ô văn bản.
          </p>
        </div>

        {problemAttachment && (
          <div className="statement-attachment-preview">
            <div className="statement-attachment-info">
              {problemAttachment.previewUrl ? (
                <img
                  src={problemAttachment.previewUrl}
                  alt={`Ảnh đề bài: ${problemAttachment.file.name}`}
                />
              ) : (
                <div className="statement-attachment-icon" aria-hidden="true">
                  <FileText size={20} />
                  <span>
                    {problemAttachment.file.type === 'application/pdf' ||
                    /\.pdf$/i.test(problemAttachment.file.name)
                      ? 'PDF'
                      : 'Word'}
                  </span>
                </div>
              )}
              <div className="statement-attachment-meta">
                <span className="statement-attachment-name">{problemAttachment.file.name}</span>
                <span className="statement-attachment-status">
                  Đã đính kèm · AI chưa xử lý tệp trong bản xem trước
                </span>
              </div>
            </div>
            <button
              type="button"
              className="button button--secondary statement-attachment-remove"
              aria-label={`Xóa tệp ${problemAttachment.file.name}`}
              onClick={() => {
                if (attachmentPreviewUrlRef.current) {
                  URL.revokeObjectURL(attachmentPreviewUrlRef.current)
                  attachmentPreviewUrlRef.current = null
                }
                setProblemAttachment(null)
                setAttachmentError('')
              }}
            >
              <X size={15} aria-hidden="true" />
              Xóa tệp
            </button>
          </div>
        )}

        {attachmentError && (
          <p className="statement-attachment-error" role="alert">
            {attachmentError}
          </p>
        )}

        <div className="solver-editor-tabs" role="tablist" aria-label="Chế độ nhập đề">
          <button
            type="button"
            role="tab"
            id="solver-tab-write"
            aria-selected={editorTab === 'write'}
            aria-controls="solver-panel-write"
            className={editorTab === 'write' ? 'is-active' : ''}
            onClick={() => setEditorTab('write')}
          >
            Soạn
          </button>
          <button
            type="button"
            role="tab"
            id="solver-tab-preview"
            aria-selected={editorTab === 'preview'}
            aria-controls="solver-panel-preview"
            className={editorTab === 'preview' ? 'is-active' : ''}
            onClick={() => setEditorTab('preview')}
          >
            Xem trước
          </button>
        </div>

        <div
          id="solver-panel-write"
          role="tabpanel"
          aria-labelledby="solver-tab-write"
          hidden={editorTab !== 'write'}
        >
          <label className="sr-only" htmlFor="solver-statement">
            Nội dung đề bài Markdown
          </label>
          <textarea
            id="solver-statement"
            className="statement-input solver-statement-input"
            value={statement}
            onChange={(event) => setStatement(event.target.value)}
            onPaste={(event) => {
              const imageItem = Array.from(event.clipboardData.items).find((item) =>
                item.type.startsWith('image/'),
              )
              const imageFile = imageItem?.getAsFile()
              if (imageFile) {
                event.preventDefault()
                changeProblemAttachment(imageFile)
              }
            }}
            placeholder={'Dán đề bài tại đây…\n\nBạn có thể dùng tiêu đề, danh sách, code và độ phức tạp như O(n log n).'}
            spellCheck={false}
          />
        </div>
        <div
          id="solver-panel-preview"
          className="solver-markdown-preview"
          role="tabpanel"
          aria-labelledby="solver-tab-preview"
          hidden={editorTab !== 'preview'}
        >
          {statement.trim() ? (
            <ReactMarkdown
              remarkPlugins={[remarkGfm, remarkMath]}
              rehypePlugins={[rehypeKatex]}
            >
              {statement}
            </ReactMarkdown>
          ) : (
            <p className="solver-muted">Bản xem trước Markdown và công thức sẽ hiện ở đây.</p>
          )}
        </div>

        <div className="field-footer">
          <span>
            <FileText size={14} aria-hidden="true" />
            Nhập hoặc dán Markdown
          </span>
          <span>{statement.length.toLocaleString('vi-VN')} ký tự</span>
        </div>

        <div className="solver-controls">
          <fieldset className="solver-language">
            <legend>Ngôn ngữ code lời giải</legend>
            <div role="group" aria-label="Ngôn ngữ code lời giải">
              <button
                type="button"
                aria-pressed={language === 'cpp17'}
                className={language === 'cpp17' ? 'is-selected' : ''}
                onClick={() => setLanguage('cpp17')}
              >
                C++17
              </button>
              <button
                type="button"
                aria-pressed={language === 'python'}
                className={language === 'python' ? 'is-selected' : ''}
                onClick={() => setLanguage('python')}
              >
                Python
              </button>
              <button
                type="button"
                aria-pressed={language === 'pascal'}
                className={language === 'pascal' ? 'is-selected' : ''}
                onClick={() => setLanguage('pascal')}
              >
                Pascal
              </button>
            </div>
          </fieldset>

          <label className="solver-limit">
            <span>Thời gian</span>
            <span className="solver-number-field">
              <input
                type="number"
                min={1}
                max={60}
                value={timeLimit}
                onChange={(event) =>
                  setTimeLimit(Math.max(1, Number(event.target.value) || 1))
                }
              />
              <span>giây</span>
            </span>
          </label>
          <label className="solver-limit">
            <span>Bộ nhớ</span>
            <span className="solver-number-field">
              <input
                type="number"
                min={16}
                max={4096}
                step={16}
                value={memoryLimit}
                onChange={(event) =>
                  setMemoryLimit(Math.max(16, Number(event.target.value) || 16))
                }
              />
              <span>MB</span>
            </span>
          </label>

          <div className="solver-primary-actions">
            <button
              type="button"
              className="solver-button solver-button--primary"
              onClick={() => void runProblem(statement)}
              disabled={isRunning || !statement.trim()}
            >
              {isRunning ? (
                <LoaderCircle size={17} className="solver-spin" aria-hidden="true" />
              ) : (
                <Sparkles size={17} aria-hidden="true" />
              )}
              {isRunning ? 'Đang giải bài…' : 'Giải bài'}
            </button>
            {isRunning && (
              <button
                type="button"
                className="solver-button solver-button--secondary"
                onClick={stopProblem}
              >
                <Square size={14} aria-hidden="true" />
                Dừng
              </button>
            )}
          </div>
        </div>

        {(isRunning || (hasStarted && result)) && (
          <div
            className="solver-stage-progress"
            aria-label="Tiến trình giải bài"
            aria-live="polite"
          >
            {stages.map((stage, index) => {
              const status = stageStatuses[index]
              const StatusIcon =
                status === 'complete'
                  ? CheckCircle2
                  : status === 'active'
                    ? LoaderCircle
                    : status === 'stopped'
                      ? Square
                      : Circle
              const statusLabel =
                status === 'complete'
                  ? 'Đã hoàn tất'
                  : status === 'active'
                    ? 'Đang thực hiện'
                    : status === 'stopped'
                      ? 'Đã dừng'
                      : 'Chưa bắt đầu'
              return (
                <div
                  key={stage}
                  className={`solver-stage solver-stage--${status}`}
                  aria-current={status === 'active' ? 'step' : undefined}
                >
                  <StatusIcon
                    size={17}
                    className={status === 'active' ? 'solver-spin' : undefined}
                    aria-hidden="true"
                  />
                  <span>
                    {stage}
                    <span className="sr-only"> — {statusLabel}</span>
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="solver-results" aria-labelledby="solver-results-title">
        <div className="solver-results-heading">
          <div>
            <h2 id="solver-results-title">Lời giải</h2>
            <p>Đọc lập luận, kiểm tra ví dụ và đối chiếu mức độ xác minh.</p>
          </div>
          {hasCompleteResult && (
            <div className="solver-accordion-actions">
              <button type="button" onClick={openAllSections}>
                Mở tất cả
              </button>
              <button type="button" onClick={closeAllSections}>
                Thu gọn tất cả
              </button>
            </div>
          )}
        </div>

        {errorMessage && (
          <div className="solver-error" role="alert">
            <AlertCircle size={20} aria-hidden="true" />
            <div>
              <strong>Không thể tạo lời giải</strong>
              <p>{errorMessage}</p>
            </div>
            <button
              type="button"
              className="solver-button solver-button--secondary"
              onClick={() => void runProblem(statement)}
              disabled={isRunning || !statement.trim()}
            >
              <RotateCcw size={15} aria-hidden="true" />
              Thử lại
            </button>
          </div>
        )}

        {stopped && (
          <p className="solver-stopped" role="status">
            Đã dừng quá trình giải. Đề bài và phần kết quả đã có vẫn được giữ lại.
          </p>
        )}

        {clarificationQuestions.length > 0 && (
          <section className="solver-clarification" aria-labelledby="solver-clarification-title">
            <div className="solver-clarification-title">
              <HelpCircle size={20} aria-hidden="true" />
              <h3 id="solver-clarification-title">Cần làm rõ trước khi giải</h3>
            </div>
            <p>Đề đang thiếu thông tin ảnh hưởng trực tiếp tới cách chọn thuật toán:</p>
            <ul>
              {clarificationQuestions.map((question) => (
                <li key={question}>{question}</li>
              ))}
            </ul>
          </section>
        )}

        {!hasStarted && !errorMessage && (
          <div className="solver-empty">
            <BookOpen size={23} aria-hidden="true" />
            <h3>Bắt đầu từ đề bài</h3>
            <p>
              Dán đề vào vùng soạn thảo. Trang sẽ trình bày cách hiểu, lập luận,
              code và bằng chứng kiểm tra trong cùng một luồng đọc.
            </p>
            <div>
              <button
                type="button"
                className="solver-button solver-button--primary"
                onClick={() => void runSample('high')}
                disabled={isRunning}
              >
                <Sparkles size={16} aria-hidden="true" />
                Thử với đề mẫu
              </button>
              <button
                type="button"
                className="solver-button solver-button--secondary"
                onClick={() => void runSample('low')}
                disabled={isRunning}
              >
                <ShieldAlert size={16} aria-hidden="true" />
                Xem cảnh báo độ tin cậy thấp
              </button>
            </div>
          </div>
        )}

        {(isRunning || result) && (
          <div className="solver-results-layout">
            <aside className="solver-index">
              {confidence && result && (
                <section className="solver-confidence">
                  <span className="solver-confidence-label">Độ tin cậy</span>
                  <button
                    type="button"
                    className={`solver-confidence-badge ${confidence.className}`}
                    aria-expanded={showConfidenceReason}
                    aria-controls="solver-confidence-reason"
                    onClick={() => setShowConfidenceReason((open) => !open)}
                  >
                    <confidence.Icon size={19} aria-hidden="true" />
                    <span>{confidence.label}</span>
                    <ChevronDown
                      size={15}
                      className={showConfidenceReason ? 'is-open' : ''}
                      aria-hidden="true"
                    />
                  </button>
                  <div
                    id="solver-confidence-reason"
                    className="solver-confidence-reason"
                    hidden={!showConfidenceReason}
                  >
                    <strong>Vì sao có mức này?</strong>
                    <ul>
                      {result.confidenceReasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                  {effectiveConfidence === 'low' && (
                    <div className="solver-low-warning" role="alert">
                      <AlertCircle size={18} aria-hidden="true" />
                      <strong>
                        Lời giải chưa được kiểm chứng, hãy kiểm tra trước khi dùng cho kỳ thi
                      </strong>
                    </div>
                  )}
                  {hasExampleFailure && (
                    <p className="solver-confidence-note">
                      Có ví dụ chưa khớp; mức Cao đã bị loại.
                    </p>
                  )}
                </section>
              )}

              <nav className="solver-section-index" aria-label="Mục lục lời giải">
                <h3>Trong lời giải</h3>
                <ol>
                  {sections.map((section) => (
                    <li key={section.id}>
                      <button
                        type="button"
                        disabled={!readySections.has(section.id)}
                        aria-current={
                          openSections.has(section.id) ? 'location' : undefined
                        }
                        onClick={() => navigateToSection(section.id)}
                      >
                        <span
                          className={
                            readySections.has(section.id)
                              ? 'solver-index-mark is-ready'
                              : 'solver-index-mark'
                          }
                          aria-hidden="true"
                        >
                          {readySections.has(section.id) ? (
                            <Check size={12} />
                          ) : (
                            <span />
                          )}
                        </span>
                        {section.title}
                      </button>
                    </li>
                  ))}
                </ol>
              </nav>
              <div className="solver-index-note">
                <FileText size={16} aria-hidden="true" />
                <span>
                  Nội dung minh họa. Hãy đối chiếu với đề gốc và môi trường chấm.
                </span>
              </div>
            </aside>

            <div className="solver-accordion-list">
              {sections.map((section) => {
                if (!readySections.has(section.id)) {
                  return isRunning ? (
                    <div
                      key={section.id}
                      className="solver-accordion-skeleton"
                      aria-hidden="true"
                    >
                      <span className="solver-skeleton solver-skeleton--title" />
                      <span className="solver-skeleton solver-skeleton--line" />
                    </div>
                  ) : stopped && hasStarted ? (
                    <div className="solver-accordion-paused" key={section.id}>
                      <strong>{section.title}</strong>
                      <span>Chưa tạo — quá trình đã dừng trước giai đoạn này.</span>
                    </div>
                  ) : null
                }

                const isOpen = openSections.has(section.id)
                return (
                  <section
                    className="solver-accordion"
                    id={`solver-section-${section.id}`}
                    key={section.id}
                  >
                    <h3>
                      <button
                        type="button"
                        id={`solver-heading-${section.id}`}
                        aria-expanded={isOpen}
                        aria-controls={`solver-panel-${section.id}`}
                        onClick={() => toggleSection(section.id)}
                      >
                        <span>{section.title}</span>
                        <ChevronDown
                          size={18}
                          className={isOpen ? 'is-open' : ''}
                          aria-hidden="true"
                        />
                      </button>
                    </h3>
                    <div
                      id={`solver-panel-${section.id}`}
                      role="region"
                      aria-labelledby={`solver-heading-${section.id}`}
                      hidden={!isOpen}
                    >
                      {result && section.id === 'summary' && (
                        <div className="solver-reading-copy">
                          <p>{result.summary}</p>
                        </div>
                      )}
                      {result && section.id === 'constraints' && (
                        <div className="solver-reading-copy">
                          <div className="solver-table-wrap">
                            <table className="solver-constraints-table">
                              <caption className="sr-only">Ràng buộc của đề bài</caption>
                              <thead>
                                <tr>
                                  <th scope="col">Đại lượng</th>
                                  <th scope="col">Giới hạn</th>
                                </tr>
                              </thead>
                              <tbody>
                                {result.constraints.map((constraint) => (
                                  <tr key={constraint.label}>
                                    <th scope="row">{constraint.label}</th>
                                    <td>{constraint.value}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <p>
                            Độ phức tạp mục tiêu:{' '}
                            <code>{result.targetComplexity}</code>. Giới hạn chạy đã chọn:{' '}
                            <code>{timeLimit}s / {memoryLimit}MB</code>.
                          </p>
                        </div>
                      )}
                      {result && section.id === 'idea' && (
                        <div className="solver-reading-copy">
                          <ol className="solver-idea-list">
                            {result.idea.map((step) => <li key={step}>{step}</li>)}
                          </ol>
                        </div>
                      )}
                      {result && section.id === 'proof' && (
                        <div className="solver-reading-copy">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm, remarkMath]}
                            rehypePlugins={[rehypeKatex]}
                          >
                            {result.proof}
                          </ReactMarkdown>
                        </div>
                      )}
                      {result && section.id === 'complexity' && (
                        <div className="solver-complexity">
                          <div>
                            <span>Thời gian</span>
                            <code>{result.complexity.time}</code>
                          </div>
                          <div>
                            <span>Bộ nhớ</span>
                            <code>{result.complexity.memory}</code>
                          </div>
                        </div>
                      )}
                      {result && section.id === 'main-code' && (
                        <div className="solver-code-section">
                          <div className="solver-code-actions">
                            <span>Code C++17 / Python · chỉ đọc</span>
                            <button
                              type="button"
                              className="solver-button solver-button--secondary"
                              onClick={() => void copyCode()}
                            >
                              <Clipboard size={15} aria-hidden="true" />
                              Sao chép
                            </button>
                            <button
                              type="button"
                              className="solver-button solver-button--secondary"
                              onClick={() =>
                                downloadCode(result.code[language], 'solution')
                              }
                            >
                              <ArrowDownToLine size={15} aria-hidden="true" />
                              Tải về
                            </button>
                          </div>
                          <SolverCode
                            code={result.code[language]}
                            language={language}
                            theme={theme}
                            filename={`solution.${getFileExtension(language)}`}
                          />
                        </div>
                      )}
                      {result && section.id === 'brute-force' && (
                        <div className="solver-code-section">
                          <p className="solver-note">
                            Chỉ dùng để đối chiếu trên đồ thị nhỏ; số đường đi đơn có thể tăng theo cấp số nhân.
                          </p>
                          <div className="solver-code-actions">
                            <span>Độ phức tạp: hàm mũ theo số đỉnh</span>
                            <button
                              type="button"
                              className="solver-button solver-button--secondary"
                              onClick={() =>
                                downloadCode(
                                  result.bruteForceCode[language],
                                  'brute-force',
                                )
                              }
                            >
                              <ArrowDownToLine size={15} aria-hidden="true" />
                              Tải về
                            </button>
                          </div>
                          <SolverCode
                            code={result.bruteForceCode[language]}
                            language={language}
                            theme={theme}
                            filename={`brute-force.${getFileExtension(language)}`}
                          />
                        </div>
                      )}
                      {result && section.id === 'examples' && (
                        <div className="solver-table-wrap">
                          <table className="solver-examples-table">
                            <caption className="sr-only">
                              Đối chiếu kết quả code với ví dụ
                            </caption>
                            <thead>
                              <tr>
                                <th scope="col">Input</th>
                                <th scope="col">Mong đợi</th>
                                <th scope="col">Code trả về</th>
                                <th scope="col">Trạng thái</th>
                              </tr>
                            </thead>
                            <tbody>
                              {result.examples.map((example) => {
                                const passed = example.status === 'passed'
                                const failed = example.status === 'failed'
                                return (
                                  <tr key={example.id}>
                                    <td><pre>{example.input}</pre></td>
                                    <td><code>{example.expected}</code></td>
                                    <td><code>{example.actual}</code></td>
                                    <td>
                                      <span
                                        className={`solver-example-status ${passed ? 'is-passed' : ''} ${failed ? 'is-failed' : ''}`}
                                      >
                                        {passed ? (
                                          <CheckCircle2 size={16} aria-hidden="true" />
                                        ) : failed ? (
                                          <AlertCircle size={16} aria-hidden="true" />
                                        ) : (
                                          <Circle size={16} aria-hidden="true" />
                                        )}
                                        {passed
                                          ? 'Đạt'
                                          : failed
                                            ? 'Chưa khớp'
                                            : 'Chưa kiểm chứng'}
                                      </span>
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </section>
                )
              })}
            </div>
          </div>
        )}

        {hasCompleteResult && result && (
          <div className="solver-result-footer">
            <div className="solver-result-actions">
              <button
                type="button"
                className="solver-button solver-button--secondary"
                onClick={() => void runProblem(statement)}
              >
                <RotateCcw size={15} aria-hidden="true" />
                Giải lại
              </button>
              <button
                type="button"
                className="solver-button solver-button--secondary"
                onClick={() => void copyCode()}
              >
                <Clipboard size={15} aria-hidden="true" />
                Sao chép lời giải
              </button>
              <button
                type="button"
                className="solver-button solver-button--secondary"
                onClick={useAsSampleCode}
              >
                <Code2 size={15} aria-hidden="true" />
                Dùng làm code mẫu cho trình sinh test
              </button>
              <button
                type="button"
                className="solver-button solver-button--secondary"
                onClick={() => void openSavePanel()}
                aria-expanded={savePanelOpen}
                aria-controls="solver-save-panel"
              >
                <Save size={15} aria-hidden="true" />
                Lưu vào dự án
              </button>
            </div>
            {actionMessage && <p className="solver-action-message" role="status">{actionMessage}</p>}

            {savePanelOpen && (
              <form
                id="solver-save-panel"
                className="solver-save-panel"
                onSubmit={(event) => {
                  event.preventDefault()
                  void saveResult()
                }}
              >
                <label htmlFor="solver-project-select">Chọn dự án lưu lời giải</label>
                {projectsLoading ? (
                  <p role="status">Đang tải danh sách dự án…</p>
                ) : (
                  <>
                    <select
                      id="solver-project-select"
                      value={selectedProjectId}
                      onChange={(event) => setSelectedProjectId(event.target.value)}
                      disabled={projects.length === 0}
                    >
                      {projects.length === 0 ? (
                        <option value="">Chưa có dự án</option>
                      ) : (
                        projects.map((project) => (
                          <option key={project.id} value={project.id}>
                            {project.name}
                          </option>
                        ))
                      )}
                    </select>
                    <button
                      type="submit"
                      className="solver-button solver-button--primary"
                      disabled={isSaving || projects.length === 0}
                    >
                      {isSaving ? (
                        <LoaderCircle size={15} className="solver-spin" aria-hidden="true" />
                      ) : (
                        <Save size={15} aria-hidden="true" />
                      )}
                      Lưu lời giải
                    </button>
                  </>
                )}
                {saveError && <p className="solver-save-error" role="alert">{saveError}</p>}
                <button
                  type="button"
                  className="solver-save-close"
                  aria-label="Đóng chọn dự án"
                  onClick={() => setSavePanelOpen(false)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </form>
            )}
          </div>
        )}
      </section>
      </div>
      <SolverChatPanel
        open={chatOpen}
        hasSolution={hasCompleteResult}
        problemTitle={problemTitle}
        width={chatWidth}
        expanded={chatExpanded}
        onClose={() => {
          setChatOpen(false)
          setChatExpanded(false)
          setMobileTab('solution')
          window.setTimeout(() => chatButtonRef.current?.focus(), 0)
        }}
        onExpandedChange={setChatExpanded}
        onWidthChange={setChatWidth}
      />
      {!chatOpen && (
        <button
          ref={chatButtonRef}
          type="button"
          className="solver-chat-launcher"
          aria-controls="solver-chat-panel"
          aria-expanded={chatOpen}
          onClick={() => {
            setChatOpen(true)
            setMobileTab('chat')
          }}
        >
          <MessageCircle size={19} aria-hidden="true" />
          Hỏi AI
          <kbd>Alt+Shift+A</kbd>
        </button>
      )}
    </div>
  )
}

export default SolverPage
