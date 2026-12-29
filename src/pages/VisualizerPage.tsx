import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  Compass,
  FileText,
  Info,
  Maximize2,
  Minimize2,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  X,
  XCircle,
} from 'lucide-react'
import MonacoEditor from '../editor/MonacoEditor'
import {
  algorithms,
  catalogTree,
  defaultParams,
  getTopicSiblings,
  type Step,
  type StepAction,
} from '../lib/visualizer/algorithms'
import CatalogModal from '../components/visualizer/CatalogModal'
import { ErrorBoundary } from '../components/ErrorBoundary'
import {
  codeSnippets,
  sampleCode,
  traceProgram,
  type TraceResult,
} from '../lib/visualizer/interpreter'
import { activityStore } from '../services/activityStore'
import type { CameraPreset } from '../components/visualizer/Scene3D'
import './VisualizerPage.css'

const Scene3D = lazy(() => import('../components/visualizer/Scene3D'))

type Mode = 'sample' | 'custom'
type PopoverKind = 'catalog' | 'siblings' | 'params' | 'problem' | 'snippets' | 'legend' | null

const ACTION_META: Record<StepAction, { label: string; tone: string }> = {
  init: { label: 'Khởi tạo', tone: 'neutral' },
  compare: { label: 'So sánh', tone: 'amber' },
  swap: { label: 'Hoán đổi', tone: 'coral' },
  assign: { label: 'Cập nhật', tone: 'blue' },
  branch: { label: 'Rẽ nhánh', tone: 'amber' },
  call: { label: 'Gọi hàm', tone: 'blue' },
  return: { label: 'Trả về', tone: 'sage' },
  found: { label: 'Tìm thấy', tone: 'sage' },
  output: { label: 'In kết quả', tone: 'sage' },
  done: { label: 'Hoàn tất', tone: 'sage' },
}

const SPEEDS = [0.5, 1, 1.5, 2, 3] as const

const monacoOptions = {
  automaticLayout: true,
  fontFamily: '"IBM Plex Mono", monospace',
  fontSize: 14,
  lineHeight: 22,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  padding: { top: 10, bottom: 10 },
  tabSize: 4,
  renderLineHighlight: 'line' as const,
  overviewRulerLanes: 0,
  folding: false,
}

export default function VisualizerPage({
  theme,
  isActive = true,
  initialAlgo,
}: {
  theme: 'dark' | 'light'
  isActive?: boolean
  initialAlgo?: string
}) {
  const [mode, setMode] = useState<Mode>('sample')
  const [algoId, setAlgoId] = useState(() => {
    if (initialAlgo) {
      const match = algorithms.find((a) => a.id === initialAlgo)
      if (match) return match.id
    }
    return algorithms[0].id
  })
  const algorithm = algorithms.find((a) => a.id === algoId) ?? algorithms[0]
  const topicSiblings = useMemo(() => getTopicSiblings(algorithms, algorithm.id), [algorithm.id])
  const [params, setParams] = useState<Record<string, string>>(() => defaultParams(algorithm))
  const [prevInitialAlgo, setPrevInitialAlgo] = useState<string | undefined>(initialAlgo)
  const [runRevision, setRunRevision] = useState(0)

  const [code, setCode] = useState(sampleCode)
  const [activeSnippetId, setActiveSnippetId] = useState(codeSnippets[0].id)
  const [input, setInput] = useState('')
  const [editing, setEditing] = useState(false)
  const [trace, setTrace] = useState<TraceResult | undefined>(undefined)
  const [tracedCode, setTracedCode] = useState(sampleCode)

  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<number>(1)

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('iso')
  const [cameraResetTick, setCameraResetTick] = useState(0)
  const [presentationMode, setPresentationMode] = useState(false)
  const [openPopover, setOpenPopover] = useState<PopoverKind>(null)

  // Active learning: Predict Mode
  const [predictMode, setPredictMode] = useState(false)
  const [answers, setAnswers] = useState<Record<number, number>>({})

  if (initialAlgo !== prevInitialAlgo) {
    setPrevInitialAlgo(initialAlgo)
    if (initialAlgo) {
      const match = algorithms.find((a) => a.id === initialAlgo)
      if (match) {
        setMode('sample')
        setAlgoId(match.id)
        setParams(defaultParams(match))
        setOpenPopover(null)
        setIndex(0)
        setPlaying(false)
        setAnswers({})
        setRunRevision((r) => r + 1)
      }
    }
  }

  const activeLineRef = useRef<HTMLDivElement | null>(null)
  const studioRef = useRef<HTMLElement | null>(null)

  const presetSteps = useMemo(() => algorithm.run(params), [algorithm, params])
  const presetCallNodes = useMemo(() => algorithm.callTree?.(params), [algorithm, params])

  const custom = mode === 'custom'
  const customSteps = trace?.steps
  const steps: Step[] = useMemo(() => (custom ? (customSteps ?? []) : presetSteps), [custom, customSteps, presetSteps])
  const callNodes = custom ? trace?.callNodes : presetCallNodes
  const codeLines = custom
    ? tracedCode.replace(/\r\n/g, '\n').split('\n')
    : (algorithm.getCode ? algorithm.getCode(params) : algorithm.code)
  const hasSteps = steps.length > 0
  const safeIndex = hasSteps ? Math.min(index, steps.length - 1) : 0
  const step: Step | undefined = steps[safeIndex]
  const prevStep: Step | undefined = safeIndex > 0 ? steps[safeIndex - 1] : undefined

  const visited = useMemo(
    () => new Set(steps.slice(0, safeIndex + 1).flatMap((s) => (s.node ? [s.node] : []))),
    [steps, safeIndex],
  )
  const atEnd = !hasSteps || safeIndex >= steps.length - 1

  const pendingQuestion = predictMode && step?.question && answers[safeIndex] === undefined ? step.question : undefined
  const answeredChoice = step?.question ? answers[safeIndex] : undefined
  const running = isActive && playing && !atEnd && !pendingQuestion

  const predictStats = useMemo(() => {
    let total = 0
    let correct = 0
    Object.entries(answers).forEach(([stepIdx, choice]) => {
      const q = steps[Number(stepIdx)]?.question
      if (q) {
        total++
        if (choice === q.correctIndex) correct++
      }
    })
    return { total, correct }
  }, [answers, steps])

  useEffect(() => {
    if (!running) return
    const timer = window.setTimeout(() => setIndex((i) => i + 1), 1350 / speed)
    return () => window.clearTimeout(timer)
  }, [running, safeIndex, speed])

  useEffect(() => {
    activeLineRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [safeIndex, mode, editing])

  // Close popovers on outside click
  useEffect(() => {
    if (!openPopover || openPopover === 'catalog') return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (target?.closest('[data-viz-popover-root]')) return
      setOpenPopover(null)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [openPopover])

  const resetPlayback = useCallback(() => {
    setIndex(0)
    setPlaying(false)
    setAnswers({})
  }, [])

  const chooseAlgorithm = (id: string) => {
    const next = algorithms.find((a) => a.id === id) ?? algorithms[0]
    setMode('sample')
    setAlgoId(next.id)
    setParams(defaultParams(next))
    setOpenPopover(null)
    setRunRevision((r) => r + 1)
    resetPlayback()
  }

  const changeParam = (key: string, value: string) => {
    setParams((current) => ({ ...current, [key]: value }))
    setRunRevision((r) => r + 1)
    resetPlayback()
  }

  const runCode = useCallback(
    (source: string, stdinValue = input) => {
      const result = traceProgram(source, stdinValue)
      setTrace(result)
      setTracedCode(source)
      setRunRevision((r) => r + 1)
      resetPlayback()
      setEditing(result.steps.length === 0)
      activityStore.record({
        tool: 'visualizer',
        kind: result.error ? 'issue' : 'completed',
        title: 'Chạy mô phỏng 3D',
        detail: result.error
          ? `Lỗi cú pháp dòng ${result.error.line}`
          : `${result.steps.length} bước thực thi`,
      })
    },
    [input, resetPlayback],
  )

  const loadSnippet = (snippetId: string) => {
    const found = codeSnippets.find((s) => s.id === snippetId)
    if (!found) return
    setActiveSnippetId(found.id)
    setCode(found.code)
    const nextIn = found.input ?? ''
    setInput(nextIn)
    setOpenPopover(null)
    runCode(found.code, nextIn)
  }

  useEffect(() => {
    if (!isActive) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key === 'Escape') {
        if (openPopover) {
          setOpenPopover(null)
          return
        }
        if (presentationMode) {
          setPresentationMode(false)
          return
        }
      }
      if (openPopover === 'catalog') return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.closest('.monaco-editor'))
      ) {
        return
      }
      if (event.code === 'Space') {
        if (target?.closest('button, a, summary')) return
        event.preventDefault()
        if (!hasSteps || pendingQuestion) return
        if (atEnd) {
          setIndex(0)
          setPlaying(true)
        } else {
          setPlaying((p) => !p)
        }
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        if (!atEnd && !pendingQuestion) {
          setIndex((i) => Math.min(steps.length - 1, i + 1))
          setPlaying(false)
        }
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        if (safeIndex > 0) {
          setIndex((i) => Math.max(0, i - 1))
          setPlaying(false)
        }
      } else if (event.key === 'Home') {
        event.preventDefault()
        resetPlayback()
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault()
        setCameraResetTick((t) => t + 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isActive, hasSteps, atEnd, safeIndex, steps.length, pendingQuestion, presentationMode, openPopover, resetPlayback])

  const errorLine = custom && trace?.error ? trace.error.line : undefined
  const actionMeta = ACTION_META[step?.action ?? 'assign']
  const deltaMap = useMemo(() => {
    const map = new Map<string, { before?: string; after: string }>()
    step?.delta?.forEach((d) => map.set(d.name, { before: d.before, after: d.after }))
    return map
  }, [step])

  const inlineLineHint = useMemo(() => {
    if (!step) return ''
    if (step.delta && step.delta.length > 0) {
      return step.delta
        .slice(0, 2)
        .map((d) => (d.before !== undefined ? `${d.name}: ${d.before}→${d.after}` : `${d.name}=${d.after}`))
        .join(', ')
    }
    if (step.expr) {
      const verdict =
        typeof step.expr.result === 'boolean' ? (step.expr.result ? 'ĐÚNG' : 'SAI') : (step.expr.result ?? '')
      if (!verdict) return step.expr.evaluated
      return verdict.trim().startsWith('=') ? `${step.expr.evaluated} ${verdict.trim()}` : `${step.expr.evaluated} ⇒ ${verdict}`
    }
    return ''
  }, [step])

  const paramSummary = useMemo(() => {
    if (!algorithm.params.length) return ''
    return algorithm.params
      .filter((p) => !(p.kind === 'select' && p.options && p.options.length >= 2 && p.options.length <= 3))
      .map((p) => {
        const val = params[p.key] ?? p.value
        if (p.kind === 'list') {
          const count = val.split(/[\s,;]+/).filter(Boolean).length
          return `${count} số`
        }
        if (p.kind === 'select') {
          const opt = p.options?.find((o) => o.value === val)
          return opt?.shortLabel ?? opt?.label ?? val
        }
        return `${p.key}=${val}`
      })
      .join(' · ')
  }, [algorithm.params, params])

  const milestones = useMemo(() => {
    if (steps.length <= 1) return []
    const last = steps.length - 1
    const items: { idx: number; pct: number; tone: string; title: string }[] = []
    steps.forEach((s, i) => {
      if (
        s.action === 'swap' ||
        s.action === 'found' ||
        s.action === 'compare' ||
        s.action === 'call' ||
        s.action === 'return'
      ) {
        items.push({
          idx: i,
          pct: (i / last) * 100,
          tone: ACTION_META[s.action].tone,
          title: `Bước ${i + 1}: ${s.headline ?? s.note}`,
        })
      }
    })
    return items.slice(0, 80)
  }, [steps])

  // Concise single detail line under headline (avoid repeating headline)
  const focusDetail = useMemo(() => {
    if (!step) return ''
    if (step.reason) return step.reason
    if (step.headline && step.note !== step.headline) return step.note
    return ''
  }, [step])

  const currentSnippet = codeSnippets.find((s) => s.id === activeSnippetId) ?? codeSnippets[0]
  const activeProblem = useMemo(() => {
    if (!custom) return algorithm.problem
    if (editing) return undefined
    return tracedCode.trim() === currentSnippet.code.trim() ? currentSnippet.problem : undefined
  }, [custom, algorithm.problem, editing, tracedCode, currentSnippet])

  return (
    <section
      ref={studioRef}
      className={`viz-studio${presentationMode ? ' viz-studio--presentation' : ''}`}
      aria-label="Phòng thí nghiệm Thuật toán 3D"
    >
      {/* ==================== TOP TOOLBAR ==================== */}
      <header className="viz-bar">
        <div className="viz-bar-left">
          {!custom ? (
            <>
              {/* Algorithm Catalog Modal Trigger */}
              <div className="viz-pop-anchor">
                <button
                  type="button"
                  className={`viz-picker-btn${openPopover === 'catalog' ? ' viz-picker-btn--open' : ''}`}
                  aria-expanded={openPopover === 'catalog'}
                  aria-haspopup="dialog"
                  onClick={() => setOpenPopover((p) => (p === 'catalog' ? null : 'catalog'))}
                >
                  <span className="viz-picker-group">{algorithm.group}</span>
                  <strong className="viz-picker-title" title={algorithm.title}>{algorithm.title}</strong>
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
              </div>

              {/* Quick Sibling Switcher for algorithms in the same topic */}
              {topicSiblings && topicSiblings.items.length > 1 && (
                <div className="viz-pop-anchor viz-sibling-anchor" data-viz-popover-root>
                  <div className="viz-sibling-switcher" role="group" aria-label={`Chuyển nhanh bài trong ${topicSiblings.topic}`}>
                    <button
                      type="button"
                      className="viz-sibling-nav"
                      disabled={topicSiblings.index <= 0}
                      title="Bài trước cùng kỹ thuật"
                      aria-label="Bài trước cùng kỹ thuật"
                      onClick={() => {
                        const prev = topicSiblings.items[topicSiblings.index - 1]
                        if (prev) chooseAlgorithm(prev.id)
                      }}
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={`viz-sibling-trigger${openPopover === 'siblings' ? ' viz-sibling-trigger--open' : ''}`}
                      aria-expanded={openPopover === 'siblings'}
                      title={topicSiblings.topic}
                      onClick={() => setOpenPopover((p) => (p === 'siblings' ? null : 'siblings'))}
                    >
                      <span>Bài {topicSiblings.index + 1}/{topicSiblings.items.length}</span>
                      <ChevronDown size={13} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="viz-sibling-nav"
                      disabled={topicSiblings.index >= topicSiblings.items.length - 1}
                      title="Bài tiếp theo cùng kỹ thuật"
                      aria-label="Bài tiếp theo cùng kỹ thuật"
                      onClick={() => {
                        const next = topicSiblings.items[topicSiblings.index + 1]
                        if (next) chooseAlgorithm(next.id)
                      }}
                    >
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>

                  {openPopover === 'siblings' && (
                    <div className="viz-popover viz-popover--siblings" role="dialog" aria-label={`Danh sách bài trong ${topicSiblings.topic}`}>
                      <div className="viz-popover-head">
                        <strong>{topicSiblings.topic}</strong>
                        <span className="viz-sibling-count">{topicSiblings.items.length} bài</span>
                      </div>
                      <div className="viz-catalog-list">
                        {topicSiblings.items.map((sib, idx) => (
                          <button
                            key={sib.id}
                            type="button"
                            className={`viz-sibling-item${sib.id === algorithm.id ? ' viz-sibling-item--active' : ''}`}
                            aria-current={sib.id === algorithm.id ? 'true' : undefined}
                            onClick={() => chooseAlgorithm(sib.id)}
                          >
                            <span className="viz-sibling-item-main">
                              <em className="viz-sibling-idx">{idx + 1}.</em>
                              <span>{sib.title}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Parameters Popover Trigger */}
              {algorithm.params.length > 0 && (
                <div className="viz-pop-anchor" data-viz-popover-root>
                  <button
                    type="button"
                    className={`viz-bar-btn${openPopover === 'params' ? ' viz-bar-btn--active' : ''}`}
                    aria-expanded={openPopover === 'params'}
                    onClick={() => setOpenPopover((p) => (p === 'params' ? null : 'params'))}
                  >
                    <SlidersHorizontal size={14} aria-hidden="true" />
                    <span>Đầu vào</span>
                    <code className="viz-param-preview">{paramSummary}</code>
                  </button>

                  {openPopover === 'params' && (
                    <div className="viz-popover viz-popover--params" role="dialog" aria-label="Chỉnh dữ liệu đầu vào">
                      <div className="viz-popover-head">
                        <strong>Dữ liệu đầu vào</strong>
                        <button
                          type="button"
                          className="viz-icon-btn"
                          aria-label="Đóng bảng đầu vào"
                          onClick={() => setOpenPopover(null)}
                        >
                          <X size={15} aria-hidden="true" />
                        </button>
                      </div>
                      <div className="viz-params-stack">
                        {algorithm.params.map((param) => (
                          <label key={param.key} className="viz-field">
                            <span>{param.label}</span>
                            {param.kind === 'select' && param.options ? (
                              param.options.length <= 3 ? (
                                <div className="viz-segmented viz-field-segmented" role="group" aria-label={param.label}>
                                  {param.options.map((opt) => {
                                    const active = (params[param.key] ?? param.value) === opt.value
                                    return (
                                      <button
                                        key={opt.value}
                                        type="button"
                                        className={`viz-seg-btn${active ? ' viz-seg-btn--active' : ''}`}
                                        aria-pressed={active}
                                        onClick={() => changeParam(param.key, opt.value)}
                                      >
                                        {opt.label}
                                      </button>
                                    )
                                  })}
                                </div>
                              ) : (
                                <select
                                  value={params[param.key] ?? param.value}
                                  onChange={(event) => changeParam(param.key, event.target.value)}
                                >
                                  {param.options.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              )
                            ) : (
                              <input
                                type={param.kind === 'number' ? 'number' : 'text'}
                                value={params[param.key] ?? ''}
                                min={param.min}
                                max={param.max}
                                onChange={(event) => changeParam(param.key, event.target.value)}
                              />
                            )}
                            {param.hint && <small>{param.hint}</small>}
                          </label>
                        ))}
                      </div>
                      {algorithm.complexity.hint && <p className="viz-pop-note">{algorithm.complexity.hint}</p>}
                    </div>
                  )}
                </div>
              )}

              {/* Quick inline segmented toggle for select params (e.g. Min / Max) */}
              {algorithm.params
                .filter((p) => p.kind === 'select' && p.options && p.options.length >= 2 && p.options.length <= 3)
                .map((param) => (
                  <div key={param.key} className="viz-segmented" role="group" aria-label={param.label}>
                    {param.options!.map((opt) => {
                      const active = (params[param.key] ?? param.value) === opt.value
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          className={`viz-seg-btn${active ? ' viz-seg-btn--active' : ''}`}
                          aria-pressed={active}
                          onClick={() => changeParam(param.key, opt.value)}
                        >
                          {opt.shortLabel ?? opt.label}
                        </button>
                      )
                    })}
                  </div>
                ))}
            </>
          ) : (
            /* Custom C++ Snippet Selector */
            <div className="viz-pop-anchor" data-viz-popover-root>
              <button
                type="button"
                className={`viz-picker-btn${openPopover === 'snippets' ? ' viz-picker-btn--open' : ''}`}
                aria-expanded={openPopover === 'snippets'}
                onClick={() => setOpenPopover((p) => (p === 'snippets' ? null : 'snippets'))}
              >
                <span className="viz-picker-group">Ví dụ C++</span>
                <strong className="viz-picker-title" title={currentSnippet.title}>{currentSnippet.title}</strong>
                <ChevronDown size={15} aria-hidden="true" />
              </button>

              {openPopover === 'snippets' && (
                <div className="viz-popover viz-popover--snippets" role="dialog" aria-label="Nạp nhanh ví dụ C++">
                  <div className="viz-popover-head">
                    <strong>Nạp nhanh đoạn code C++</strong>
                    <button
                      type="button"
                      className="viz-icon-btn"
                      aria-label="Đóng danh sách ví dụ"
                      onClick={() => setOpenPopover(null)}
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="viz-catalog-list">
                    {codeSnippets.map((sn) => (
                      <button
                        key={sn.id}
                        type="button"
                        className={`viz-catalog-item${activeSnippetId === sn.id ? ' viz-catalog-item--active' : ''}`}
                        onClick={() => loadSnippet(sn.id)}
                      >
                        {sn.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Problem Statement Popover Trigger (only when available) */}
          {activeProblem && (
            <div className="viz-pop-anchor" data-viz-popover-root>
              <button
                type="button"
                className={`viz-bar-btn${openPopover === 'problem' ? ' viz-bar-btn--active' : ''}`}
                aria-expanded={openPopover === 'problem'}
                onClick={() => setOpenPopover((p) => (p === 'problem' ? null : 'problem'))}
              >
                <FileText size={14} aria-hidden="true" />
                <span>Đề bài</span>
              </button>

              {openPopover === 'problem' && (
                <div className="viz-popover viz-popover--problem" role="dialog" aria-label="Tóm tắt đề bài">
                  <div className="viz-popover-head">
                    <strong>Tóm tắt đề bài</strong>
                    <button
                      type="button"
                      className="viz-icon-btn"
                      aria-label="Đóng đề bài"
                      onClick={() => setOpenPopover(null)}
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  </div>
                  <p className="viz-problem-copy">{activeProblem}</p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="viz-bar-right">
          <div className="viz-segmented" role="tablist" aria-label="Chế độ nguồn">
            <button
              type="button"
              role="tab"
              aria-selected={!custom}
              className={`viz-seg-btn${!custom ? ' viz-seg-btn--active' : ''}`}
              onClick={() => {
                setMode('sample')
                setOpenPopover(null)
                resetPlayback()
              }}
            >
              <Sparkles size={13} aria-hidden="true" />
              Bài mẫu
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={custom}
              className={`viz-seg-btn${custom ? ' viz-seg-btn--active' : ''}`}
              onClick={() => {
                setMode('custom')
                setOpenPopover(null)
                if (!trace) {
                  setTrace(traceProgram(code, input))
                  setTracedCode(code)
                }
                resetPlayback()
              }}
            >
              <Code2 size={13} aria-hidden="true" />
              Code C++
            </button>
          </div>

          <button
            type="button"
            className={`viz-bar-btn${predictMode ? ' viz-bar-btn--warn' : ''}`}
            aria-pressed={predictMode}
            onClick={() => {
              setPredictMode((v) => !v)
              setPlaying(false)
            }}
            title="Tạm dừng trước các điểm rẽ nhánh để học sinh dự đoán bước tiếp theo"
          >
            <Brain size={14} aria-hidden="true" />
            <span>Dự đoán</span>
            {predictMode && predictStats.total > 0 && (
              <strong className="viz-score">
                {predictStats.correct}/{predictStats.total}
              </strong>
            )}
          </button>

          <button
            type="button"
            className="viz-bar-btn"
            onClick={() => setPresentationMode((v) => !v)}
            aria-label={presentationMode ? 'Thoát toàn màn hình' : 'Chế độ trình chiếu toàn màn hình'}
            title="Phóng to toàn màn hình để giảng dạy"
          >
            {presentationMode ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />}
            <span className="viz-hide-sm">{presentationMode ? 'Thu gọn' : 'Toàn màn hình'}</span>
          </button>
        </div>
      </header>

      {/* ==================== MAIN SPLIT WORKBENCH ==================== */}
      <div className="viz-split">
        {/* ---------- LEFT (62%): Focus Strip + 3D Stage ---------- */}
        <div className="viz-stage-pane">
          <div className="viz-focus-strip" aria-live="polite">
            {step ? (
              <>
                <div className="viz-focus-row">
                  <span className={`viz-action-pill viz-action-pill--${actionMeta.tone}`}>{actionMeta.label}</span>
                  <h1 className="viz-focus-headline">{step.headline ?? step.note}</h1>
                  {step.expr && (
                    <div className="viz-expr-pill" aria-label="Biểu thức đang đánh giá">
                      <code>{step.expr.evaluated}</code>
                      {step.expr.result !== undefined && (
                        <strong
                          className={`viz-expr-verdict${
                            step.expr.result === true
                              ? ' viz-expr-verdict--true'
                              : step.expr.result === false
                                ? ' viz-expr-verdict--false'
                                : ''
                          }`}
                        >
                          {typeof step.expr.result === 'boolean'
                            ? step.expr.result
                              ? 'ĐÚNG'
                              : 'SAI'
                            : step.expr.result}
                        </strong>
                      )}
                    </div>
                  )}
                </div>
                {focusDetail && <p className="viz-focus-detail">{focusDetail}</p>}
              </>
            ) : (
              <p className="viz-focus-detail">
                {custom ? 'Soạn hoặc chọn ví dụ C++ bên phải rồi bấm "Chạy mô phỏng 3D".' : algorithm.summary}
              </p>
            )}
          </div>

          <div
            className="viz-stage"
            role="region"
            aria-label={step ? `Mô hình 3D: ${step.headline ?? step.note}` : 'Chưa có mô hình 3D'}
          >
            {step?.metrics && (
              <div className="viz-hud viz-hud--left" aria-label="Thống kê thao tác">
                <span>
                  So sánh <strong>{step.metrics.comparisons}</strong>
                </span>
                {step.metrics.swaps > 0 && (
                  <span>
                    Đổi chỗ <strong>{step.metrics.swaps}</strong>
                  </span>
                )}
                {step.metrics.calls > 0 ? (
                  <span>
                    Gọi hàm <strong>{step.metrics.calls}</strong>
                  </span>
                ) : (
                  <span>
                    Ghi <strong>{step.metrics.writes}</strong>
                  </span>
                )}
              </div>
            )}

            <div className="viz-hud viz-hud--right" role="group" aria-label="Góc nhìn 3D">
              <button
                type="button"
                className={`viz-cam-btn${cameraPreset === 'iso' ? ' viz-cam-btn--active' : ''}`}
                onClick={() => setCameraPreset('iso')}
              >
                3D
              </button>
              <button
                type="button"
                className={`viz-cam-btn${cameraPreset === 'front' ? ' viz-cam-btn--active' : ''}`}
                onClick={() => setCameraPreset('front')}
              >
                2.5D
              </button>
              <button
                type="button"
                className={`viz-cam-btn${cameraPreset === 'top' ? ' viz-cam-btn--active' : ''}`}
                onClick={() => setCameraPreset('top')}
              >
                Trên
              </button>
              <button
                type="button"
                className="viz-cam-btn"
                onClick={() => setCameraResetTick((t) => t + 1)}
                title="Đặt lại góc nhìn (R)"
                aria-label="Đặt lại góc nhìn"
              >
                <Compass size={13} aria-hidden="true" />
              </button>
            </div>

            {step ? (
              <ErrorBoundary
                sectionName="Sân khấu 3D"
                resetKey={custom ? `custom-${runRevision}` : `${algorithm.id}-${runRevision}`}
              >
                <Suspense fallback={<div className="viz-stage-loading">Đang dựng sân khấu 3D…</div>}>
                  <Scene3D
                    sceneKey={custom ? `custom-${runRevision}` : `${algorithm.id}-${runRevision}`}
                    stepIndex={safeIndex}
                    flow={custom ? undefined : algorithm.flow}
                    callNodes={callNodes}
                    steps={steps}
                    step={step}
                    visited={visited}
                    theme={theme}
                    cameraPreset={cameraPreset}
                    cameraResetTick={cameraResetTick}
                    isActive={isActive}
                  />
                </Suspense>
              </ErrorBoundary>
            ) : (
              <div className="viz-stage-loading">Chưa có bước mô phỏng.</div>
            )}

            {predictMode && step?.question && (
              <div className="viz-predict-card" role="dialog" aria-label="Câu hỏi dự đoán bước tiếp theo">
                <div className="viz-predict-head">
                  <Brain size={14} aria-hidden="true" />
                  <strong>Dự đoán bước tiếp theo</strong>
                </div>
                <p className="viz-predict-prompt">{step.question.prompt}</p>
                <div className="viz-predict-options">
                  {step.question.options.map((opt, optIdx) => {
                    const isPicked = answeredChoice === optIdx
                    const isCorrect = optIdx === step.question!.correctIndex
                    let stateClass = ''
                    if (answeredChoice !== undefined) {
                      if (isCorrect) stateClass = ' viz-predict-opt--correct'
                      else if (isPicked) stateClass = ' viz-predict-opt--wrong'
                    }
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={answeredChoice !== undefined}
                        className={`viz-predict-opt${stateClass}`}
                        onClick={() => {
                          setPlaying(false)
                          setAnswers((prev) => ({ ...prev, [safeIndex]: optIdx }))
                        }}
                      >
                        <span>{opt}</span>
                        {answeredChoice !== undefined && isCorrect && <CheckCircle2 size={15} aria-hidden="true" />}
                        {answeredChoice !== undefined && isPicked && !isCorrect && (
                          <XCircle size={15} aria-hidden="true" />
                        )}
                      </button>
                    )
                  })}
                </div>
                {answeredChoice !== undefined && (
                  <div className="viz-predict-feedback">
                    <p>
                      <strong>
                        {answeredChoice === step.question.correctIndex ? 'Chính xác!' : 'Chưa đúng:'}
                      </strong>{' '}
                      {step.question.explanation}
                    </p>
                    {!atEnd && (
                      <button
                        type="button"
                        className="viz-btn viz-btn--primary"
                        onClick={() => setIndex((i) => Math.min(steps.length - 1, i + 1))}
                      >
                        Bước tiếp <ArrowRight size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ---------- RIGHT (38%): Always-Visible Code (Top) + Variables (Bottom) ---------- */}
        <aside className="viz-inspector">
          {/* Upper: Code / Monaco Editor */}
          <div className="viz-code-pane">
            <div className="viz-pane-head">
              <h2>{custom && editing ? 'Soạn thảo C++' : 'Mã nguồn'}</h2>
              <div className="viz-pane-meta">
                {!custom && (
                  <span className="viz-complexity-inline" title="Thời gian · Bộ nhớ">
                    {algorithm.complexity.time} · {algorithm.complexity.space}
                  </span>
                )}
                {custom && !editing && (
                  <button type="button" className="viz-link-btn" onClick={() => setEditing(true)}>
                    <Pencil size={13} aria-hidden="true" /> Sửa code
                  </button>
                )}
                {custom && editing && hasSteps && (
                  <button type="button" className="viz-link-btn" onClick={() => setEditing(false)}>
                    Xem theo dõi
                  </button>
                )}
              </div>
            </div>

            {custom && editing ? (
              <div className="viz-editor-body">
                <div className="viz-monaco-fill">
                  <MonacoEditor
                    height="100%"
                    language="cpp"
                    theme={theme === 'light' ? 'test-generator-light' : 'test-generator'}
                    value={code}
                    onChange={(value) => setCode(value ?? '')}
                    options={monacoOptions}
                  />
                </div>
                <div className="viz-editor-foot">
                  <input
                    type="text"
                    className="viz-stdin-input"
                    value={input}
                    placeholder="cin (cách nhau dấu cách)"
                    aria-label="Dữ liệu nhập cho cin"
                    onChange={(event) => setInput(event.target.value)}
                  />
                  <button type="button" className="viz-btn viz-btn--primary" onClick={() => runCode(code)}>
                    <Wand2 size={14} aria-hidden="true" />
                    Chạy mô phỏng
                  </button>
                </div>
              </div>
            ) : (
              <div className="viz-code-scroll">
                {custom && trace?.error && (
                  <div className="viz-error" role="alert">
                    <AlertCircle size={15} aria-hidden="true" />
                    <p>
                      <strong>Dòng {trace.error.line}:</strong> {trace.error.message}
                    </p>
                  </div>
                )}
                <div className="viz-code" role="region" aria-label="Mã nguồn đang thực thi">
                  {codeLines.map((line, i) => {
                    const isActive = step && i === step.line
                    const isPrev = !isActive && prevStep && i === prevStep.line
                    return (
                      <div
                        key={i}
                        ref={isActive ? activeLineRef : null}
                        className={`viz-code-item${isActive ? ' viz-code-item--active' : ''}${isPrev ? ' viz-code-item--prev' : ''}${errorLine === i + 1 ? ' viz-code-item--error' : ''}`}
                      >
                        <code className="viz-code-line">
                          <span className="viz-code-no">{i + 1}</span>
                          <span className="viz-code-text">{line || ' '}</span>
                        </code>
                        {isActive && inlineLineHint && (
                          <div className="viz-code-trace" title={inlineLineHint}>
                            <span className="viz-code-trace-arrow" aria-hidden="true">↳</span>
                            <span>{inlineLineHint}</span>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Lower: Always-Visible Live Variables & Output */}
          <div className="viz-vars-pane">
            <div className="viz-pane-head">
              <h2>Trạng thái biến</h2>
              {step?.delta && step.delta.length > 0 && (
                <span className="viz-delta-badge">{step.delta.length} vừa đổi</span>
              )}
            </div>

            <div className="viz-vars-scroll">
              {step ? (
                <>
                  <dl className="viz-var-grid">
                    {Object.entries(step.vars).map(([name, value]) => {
                      const change = deltaMap.get(name)
                      return (
                        <div key={name} className={`viz-var-cell${change ? ' viz-var-cell--changed' : ''}`}>
                          <dt title={name}>{name}</dt>
                          <dd title={String(value)}>
                            {change?.before !== undefined ? (
                              <>
                                <span className="viz-var-old">{change.before}</span>
                                <ArrowRight size={11} aria-hidden="true" />
                                <span>{value}</span>
                              </>
                            ) : (
                              value
                            )}
                          </dd>
                        </div>
                      )
                    })}
                    {Object.keys(step.vars).length === 0 && (
                      <p className="viz-empty">Chưa có biến nào trong phạm vi hiện tại.</p>
                    )}
                  </dl>

                  {step.output !== undefined && (
                    <div className="viz-stdout">
                      <span>stdout</span>
                      <pre>{step.output}</pre>
                    </div>
                  )}
                </>
              ) : (
                <p className="viz-empty">Chạy mô phỏng để theo dõi giá trị biến từng bước.</p>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* ==================== DOCKED FOOTER PLAYBACK BAR ==================== */}
      <footer className="viz-footer">
        <div className="viz-buttons">
          <button
            type="button"
            className="viz-btn"
            disabled={!hasSteps}
            onClick={resetPlayback}
            aria-label="Về bước đầu (Home)"
          >
            <RotateCcw size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="viz-btn"
            disabled={safeIndex === 0}
            onClick={() => {
              setIndex(safeIndex - 1)
              setPlaying(false)
            }}
            aria-label="Bước trước (Mũi tên trái)"
          >
            <SkipBack size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="viz-btn viz-btn--primary"
            disabled={!hasSteps || Boolean(pendingQuestion)}
            onClick={() => {
              if (atEnd) {
                setIndex(0)
                setPlaying(true)
              } else {
                setPlaying(!running)
              }
            }}
          >
            {running ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
            <span>{running ? 'Tạm dừng' : atEnd ? 'Chạy lại' : 'Tự chạy'}</span>
          </button>
          <button
            type="button"
            className="viz-btn"
            disabled={atEnd || Boolean(pendingQuestion)}
            onClick={() => {
              setIndex(safeIndex + 1)
              setPlaying(false)
            }}
            aria-label="Bước sau (Mũi tên phải)"
          >
            <SkipForward size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="viz-timeline">
          <span className="viz-step-counter">
            <strong>{hasSteps ? safeIndex + 1 : 0}</strong>/{steps.length}
          </span>
          <div className="viz-timeline-track">
            <div className="viz-milestones" aria-hidden="true">
              {milestones.map((m) => (
                <i
                  key={m.idx}
                  className={`viz-tick viz-tick--${m.tone}`}
                  style={{ left: `${m.pct}%` }}
                  title={m.title}
                />
              ))}
            </div>
            <input
              type="range"
              aria-label="Thanh tiến trình mô phỏng"
              min={0}
              max={Math.max(0, steps.length - 1)}
              value={safeIndex}
              disabled={!hasSteps}
              onChange={(event) => {
                setIndex(Number(event.target.value))
                setPlaying(false)
              }}
            />
          </div>
        </div>

        <div className="viz-footer-right">
          <div className="viz-speed-pills" role="group" aria-label="Tốc độ mô phỏng">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                className={`viz-speed-btn${speed === s ? ' viz-speed-btn--active' : ''}`}
                onClick={() => setSpeed(s)}
              >
                {s}x
              </button>
            ))}
          </div>

          <div className="viz-pop-anchor" data-viz-popover-root>
            <button
              type="button"
              className={`viz-bar-btn${openPopover === 'legend' ? ' viz-bar-btn--active' : ''}`}
              aria-expanded={openPopover === 'legend'}
              aria-label="Chú giải màu 3D và phím tắt"
              onClick={() => setOpenPopover((p) => (p === 'legend' ? null : 'legend'))}
            >
              <Info size={14} aria-hidden="true" />
              <span className="viz-hide-sm">Chú giải</span>
            </button>

            {openPopover === 'legend' && (
              <div className="viz-popover viz-popover--legend" role="dialog" aria-label="Chú giải màu và phím tắt">
                <strong>Ý nghĩa màu sắc 3D</strong>
                <ul className="viz-legend-list">
                  <li><i className="viz-dot viz-dot--active" /> Đang so sánh / nút hoạt động / mốc pivot</li>
                  <li><i className="viz-dot viz-dot--swap" /> Hoán đổi / bài toán con bị tính lặp</li>
                  <li><i className="viz-dot viz-dot--done" /> Tìm thấy / đã cố định / đường đi tối ưu</li>
                  <li><i className="viz-dot viz-dot--wait" /> Con trỏ biên / đang chờ trên Queue-Stack</li>
                  <li><i className="viz-dot viz-dot--idle" /> Đang xét (hạ thấp & mờ = đã loại)</li>
                </ul>
                <p className="viz-pop-shortcuts">
                  Phím tắt: <code>Space</code> chạy/dừng · <code>←</code> <code>→</code> từng bước · <code>R</code> đặt lại góc nhìn
                </p>
              </div>
            )}
          </div>
        </div>
      </footer>

      {/* ==================== 2-COLUMN MASTER-DETAIL CATALOG MODAL ==================== */}
      {openPopover === 'catalog' && (
        <CatalogModal
          categories={catalogTree}
          activeAlgorithm={algorithm}
          totalCount={algorithms.length}
          onSelect={chooseAlgorithm}
          onClose={() => setOpenPopover(null)}
        />
      )}
    </section>
  )
}
