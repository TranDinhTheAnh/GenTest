import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { OnMount } from '@monaco-editor/react'
import MonacoEditor from './editor/MonacoEditor'
import type { editor } from 'monaco-editor'
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CircleCheck,
  CircleHelp,
  Clipboard,
  ClipboardCheck,
  Code2,
  FileCode2,
  FileText,
  Info,
  LoaderCircle,
  MessageCircle,
  Paperclip,
  Plus,
  Play,
  RotateCcw,
  ShieldAlert,
  Square,
  TriangleAlert,
  X,
} from 'lucide-react'
import SolverChatPanel from './components/SolverChatPanel'
import {
  api,
  type DebuggerAnalysis,
  type DebuggerConfidence,
  type DebuggerIssue,
  type DebuggerTestCase,
} from './lib/api'
import {
  acceptedProblemAttachmentTypes,
  getProblemAttachmentKind,
  type ProblemAttachment,
  type ProblemAttachmentInput,
} from './lib/problemAttachment'
import {
  acceptedCodeFileTypes,
  readCodeFile,
  type CodeLanguage,
} from './lib/codeFile'
import {
  testGeneratorMonacoLightTheme,
  testGeneratorMonacoTheme,
} from './editor/monacoTheme'
import './DebuggerPage.css'

type Theme = 'dark' | 'light'
type MobileTab = 'code' | 'results'
type InputSection = 'statement' | 'tests' | 'code'
type RunStatus = 'idle' | 'loading' | 'stopped' | 'error'
type RunInput = {
  code: string
  language: CodeLanguage
  statement: string
  failedTests: DebuggerTestCase[]
  attachmentKey: string | null
}
type FailedTestDraft = DebuggerTestCase & { id: number }
type SplitSettings = { ratio: number; warning: string | null }

const EMPTY_ISSUES: DebuggerIssue[] = []
const splitStorageKey = 'test-generator.debugger-split-ratio'
const chatWidthStorageKey = 'debugger-chat-width'
const minSplitRatio = 32
const maxSplitRatio = 68
const MAX_CODE_CHARS = 30_000
const MAX_STATEMENT_CHARS = 12_000
const MAX_FAILED_TESTS = 10
const MAX_TEST_FIELD_CHARS = 4_000
const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024
const MAX_CHAT_CONTEXT_CHARS = 30_000

const confidenceLabels: Record<DebuggerConfidence, string> = {
  high: 'Cao',
  medium: 'Trung bình',
  low: 'Thấp',
}

const confidenceIcons = {
  high: CircleCheck,
  medium: TriangleAlert,
  low: CircleHelp,
} satisfies Record<DebuggerConfidence, typeof CircleCheck>

const editorOptions = {
  automaticLayout: true,
  fontFamily: '"IBM Plex Mono", monospace',
  fontSize: 14,
  lineHeight: 22,
  glyphMargin: true,
  minimap: { enabled: true, renderCharacters: false, scale: 1 },
  overviewRulerLanes: 3,
  padding: { top: 14, bottom: 14 },
  scrollBeyondLastLine: false,
  tabSize: 4,
  wordWrap: 'on' as const,
  renderLineHighlight: 'line' as const,
  smoothScrolling: true,
}

function readSplitSettings(): SplitSettings {
  if (typeof window === 'undefined') return { ratio: 52, warning: null }
  try {
    const savedRatio = window.localStorage.getItem(splitStorageKey)
    if (savedRatio === null) return { ratio: 52, warning: null }
    const ratio = Number(savedRatio)
    if (
      Number.isFinite(ratio) &&
      ratio >= minSplitRatio &&
      ratio <= maxSplitRatio
    ) {
      return { ratio, warning: null }
    }
    return {
      ratio: 52,
      warning: 'Độ rộng cột đã lưu không hợp lệ; đang dùng tỉ lệ mặc định.',
    }
  } catch {
    return {
      ratio: 52,
      warning: 'Không thể khôi phục độ rộng cột đã lưu trên thiết bị này.',
    }
  }
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.trim()) return error.message
  return 'Đã có lỗi khi phân tích code. Code của bạn vẫn được giữ nguyên.'
}

function replaceUnique(
  source: string,
  search: string,
  replacement: string,
  preferredLine?: number,
): string | null {
  if (!search) return null

  const lineIndexOf = (offset: number) =>
    source.slice(0, offset).split('\n').length

  // 1. Exact match (pick unique or closest to preferredLine)
  const exactMatches: number[] = []
  let cursor = 0
  while (cursor <= source.length) {
    const idx = source.indexOf(search, cursor)
    if (idx < 0) break
    exactMatches.push(idx)
    cursor = idx + Math.max(1, search.length)
  }
  if (exactMatches.length === 1) {
    const idx = exactMatches[0]
    return `${source.slice(0, idx)}${replacement}${source.slice(idx + search.length)}`
  }
  if (exactMatches.length > 1 && preferredLine !== undefined) {
    const best = exactMatches.reduce((a, b) =>
      Math.abs(lineIndexOf(a) - preferredLine) <=
      Math.abs(lineIndexOf(b) - preferredLine)
        ? a
        : b,
    )
    return `${source.slice(0, best)}${replacement}${source.slice(best + search.length)}`
  }

  // 2. Line-by-line trimmed match (tolerates CRLF/LF and indentation mismatches)
  const newline = source.includes('\r\n') ? '\r\n' : '\n'
  const srcLines = source.split(/\r?\n/)
  const searchLines = search.replace(/^\r?\n|\r?\n$/g, '').split(/\r?\n/)
  if (searchLines.length === 0 || searchLines.every((l) => l.trim() === '')) {
    return null
  }
  const applyLineRange = (startLine: number, lineCount: number) => {
    const matchedSlice = srcLines.slice(startLine, startLine + lineCount)
    let baseIndent = ''
    let minMatchedIndent = Infinity
    for (const line of matchedSlice) {
      if (line.trim().length === 0) continue
      const indent = line.match(/^[ \t]*/)![0]
      if (indent.length < minMatchedIndent) {
        minMatchedIndent = indent.length
        baseIndent = indent
      }
    }
    const trimmedReplacement = replacement.replace(/^\r?\n|\r?\n$/g, '')
    const normalizedRep =
      trimmedReplacement.length === 0
        ? []
        : (() => {
            const rawRepLines = trimmedReplacement.split(/\r?\n/)
            const repMinIndent = rawRepLines
              .filter((l) => l.trim().length > 0)
              .reduce<number>((min, l) => {
                const len = l.match(/^[ \t]*/)![0].length
                return Math.min(min, len)
              }, Infinity)
            return rawRepLines.map((l) => {
              if (l.trim().length === 0) return ''
              const stripped = Number.isFinite(repMinIndent)
                ? l.slice(repMinIndent)
                : l
              return `${baseIndent}${stripped}`
            })
          })()

    const nextLines = [
      ...srcLines.slice(0, startLine),
      ...normalizedRep,
      ...srcLines.slice(startLine + lineCount),
    ]
    return nextLines.join(newline)
  }

  const pickCandidate = (candidates: number[]) => {
    if (candidates.length === 0) return null
    if (candidates.length === 1) return candidates[0]
    if (preferredLine === undefined) return null
    return candidates.reduce((a, b) =>
      Math.abs(a + 1 - preferredLine) <= Math.abs(b + 1 - preferredLine)
        ? a
        : b,
    )
  }

  const trimmedSearch = searchLines.map((l) => l.trim())
  const trimmedCandidates: number[] = []
  for (let i = 0; i <= srcLines.length - trimmedSearch.length; i++) {
    let ok = true
    for (let j = 0; j < trimmedSearch.length; j++) {
      if (srcLines[i + j].trim() !== trimmedSearch[j]) {
        ok = false
        break
      }
    }
    if (ok) trimmedCandidates.push(i)
  }
  const trimmedStart = pickCandidate(trimmedCandidates)
  if (trimmedStart !== null) {
    return applyLineRange(trimmedStart, trimmedSearch.length)
  }

  // 3. Whitespace-normalized match (tolerates internal spacing & blank lines)
  const squash = (line: string) => line.replace(/\s+/g, '')
  const searchCompact = searchLines.map(squash).filter((l) => l.length > 0)
  if (searchCompact.length === 0) return null

  const compactCandidates: Array<{ start: number; len: number }> = []
  for (let i = 0; i < srcLines.length; i++) {
    if (squash(srcLines[i]).length === 0) continue
    let sIdx = 0
    let j = i
    while (j < srcLines.length && sIdx < searchCompact.length) {
      const cur = squash(srcLines[j])
      if (cur.length === 0) {
        j += 1
        continue
      }
      if (cur !== searchCompact[sIdx]) break
      sIdx += 1
      j += 1
    }
    if (sIdx === searchCompact.length) {
      compactCandidates.push({ start: i, len: j - i })
    }
  }
  const compactStart = pickCandidate(compactCandidates.map((c) => c.start))
  if (compactStart !== null) {
    const matched = compactCandidates.find((c) => c.start === compactStart)!
    return applyLineRange(matched.start, matched.len)
  }

  return null
}

function sameInput(left: RunInput, right: RunInput) {
  return (
    left.code === right.code &&
    left.language === right.language &&
    left.statement === right.statement &&
    left.attachmentKey === right.attachmentKey &&
    left.failedTests.length === right.failedTests.length &&
    left.failedTests.every((test, index) => {
      const compared = right.failedTests[index]
      return (
        test.input === compared.input &&
        test.expected === compared.expected &&
        test.actual === compared.actual
      )
    })
  )
}

function snapshotInput(input: RunInput): RunInput {
  return {
    ...input,
    failedTests: input.failedTests.map((test) => ({ ...test })),
  }
}

function DiffBlock({ issue }: { issue: DebuggerIssue }) {
  return (
    <div className="debugger-diff" aria-label="Đoạn code cần thay">
      <div className="debugger-diff-side debugger-diff-side--removed">
        <span className="debugger-diff-label">Xóa</span>
        <pre>
          {issue.fix.before.split('\n').map((line, index) => (
            <span className="debugger-diff-line" key={`${index}-${line}`}>
              <span aria-hidden="true">-</span>
              <code>{line || ' '}</code>
            </span>
          ))}
        </pre>
      </div>
      <div className="debugger-diff-side debugger-diff-side--added">
        <span className="debugger-diff-label">Thêm</span>
        <pre>
          {issue.fix.after.split('\n').map((line, index) => (
            <span className="debugger-diff-line" key={`${index}-${line}`}>
              <span aria-hidden="true">+</span>
              <code>{line || ' '}</code>
            </span>
          ))}
        </pre>
      </div>
    </div>
  )
}

function ResultSkeleton() {
  return (
    <div className="debugger-result-skeleton" aria-label="Đang cập nhật kết quả">
      <span className="debugger-skeleton-summary" />
      <span />
      <span />
      <span />
    </div>
  )
}

function locateLineInCode(
  source: string,
  anchor: string,
  fallbackLine: number,
): number {
  const anchorText = anchor.trim()
  if (!anchorText) return fallbackLine
  const lines = source.split(/\r?\n/)
  const hintedLine = lines[fallbackLine - 1]
  if (hintedLine !== undefined && hintedLine.trim().includes(anchorText)) {
    return fallbackLine
  }
  const positions = lines.reduce<number[]>((matches, line, index) => {
    if (line.trim().includes(anchorText)) matches.push(index + 1)
    return matches
  }, [])
  if (positions.length === 0) return fallbackLine
  return positions.reduce((best, candidate) =>
    Math.abs(candidate - fallbackLine) < Math.abs(best - fallbackLine)
      ? candidate
      : best,
  )
}

function clampChatContext(value: string): string {
  if (value.length <= MAX_CHAT_CONTEXT_CHARS) return value
  const suffix = '\n… (đã cắt bớt nội dung để giữ trong giới hạn 30.000 ký tự)'
  return `${value.slice(0, MAX_CHAT_CONTEXT_CHARS - suffix.length)}${suffix}`
}

function DebuggerPage({
  theme,
  isActive = true,
}: {
  theme: Theme
  isActive?: boolean
}) {
  const [initialSplitSettings] = useState(readSplitSettings)
  const [splitRatio, setSplitRatio] = useState(initialSplitSettings.ratio)
  const [splitStorageWarning, setSplitStorageWarning] = useState(
    initialSplitSettings.warning,
  )
  const [code, setCode] = useState('')
  const [language, setLanguage] = useState<CodeLanguage>('cpp')
  const [codeUploadError, setCodeUploadError] = useState('')
  const [uploadedCodeName, setUploadedCodeName] = useState('')
  const [statement, setStatement] = useState('')
  const [problemAttachment, setProblemAttachment] =
    useState<ProblemAttachment | null>(null)
  const [statementAttachmentError, setStatementAttachmentError] = useState('')
  const [activeInputSection, setActiveInputSection] =
    useState<InputSection>('code')
  const [failedTests, setFailedTests] = useState<FailedTestDraft[]>([
    { id: 0, input: '', expected: '', actual: '' },
  ])
  const [runStatus, setRunStatus] = useState<RunStatus>('idle')
  const [runError, setRunError] = useState<string | null>(null)
  const [analysis, setAnalysis] = useState<DebuggerAnalysis | null>(null)
  const [analyzedInput, setAnalyzedInput] = useState<RunInput | null>(null)
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null)
  const [activeMobileTab, setActiveMobileTab] = useState<MobileTab>('code')
  const [editorReady, setEditorReady] = useState(false)
  const [appliedFixes, setAppliedFixes] = useState<Record<string, boolean>>({})
  const [fixErrors, setFixErrors] = useState<Record<string, string>>({})
  const [copyFeedback, setCopyFeedback] = useState<Record<string, string>>({})
  const [codeCopyFeedback, setCodeCopyFeedback] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatExpanded, setChatExpanded] = useState(false)
  const [chatWidth, setChatWidth] = useState(() => {
    if (typeof window === 'undefined') return 420
    try {
      const savedWidth = window.localStorage.getItem(chatWidthStorageKey)
      const storedWidth = savedWidth ? Number(savedWidth) : Number.NaN
      return Number.isFinite(storedWidth)
        ? Math.min(640, Math.max(340, storedWidth))
        : 420
    } catch {
      return 420
    }
  })
  const [mobileChatTab, setMobileChatTab] = useState<'debugger' | 'chat'>('debugger')
  const chatWidthRef = useRef(chatWidth)
  const nextFailedTestIdRef = useRef(1)
  const statementPreviewUrlRef = useRef<string | null>(null)
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null)
  const monacoRef = useRef<Parameters<OnMount>[1] | null>(null)
  const runControllerRef = useRef<AbortController | null>(null)
  const decorationIdsRef = useRef<string[]>([])
  const resolvedIssuesRef = useRef<DebuggerIssue[]>([])
  const issueCardRefs = useRef(new Map<string, HTMLElement>())
  const splitContainerRef = useRef<HTMLDivElement>(null)
  const chatButtonRef = useRef<HTMLButtonElement>(null)
  const debuggerTabButtonRef = useRef<HTMLButtonElement>(null)
  const splitDragRef = useRef<{
    startX: number
    startRatio: number
    containerWidth: number
  } | null>(null)

  const attachmentKey = problemAttachment
    ? `${problemAttachment.file.name}:${problemAttachment.file.size}:${problemAttachment.file.lastModified}`
    : null
  const currentInput = useMemo<RunInput>(
    () => ({
      code,
      language,
      statement,
      failedTests: failedTests.map(({ input, expected, actual }) => ({
        input,
        expected,
        actual,
      })),
      attachmentKey,
    }),
    [code, language, statement, failedTests, attachmentKey],
  )
  const analysisIssues =
    analysis?.kind === 'findings' ? analysis.issues : EMPTY_ISSUES
  const lineContent = useMemo(() => code.split(/\r?\n/), [code])
  const locatedIssues = useMemo(
    () =>
      analysisIssues.map((issue) => {
        const anchorText = issue.anchor.trim()
        if (!anchorText) return null
        const hintedLine = lineContent[issue.line - 1]
        if (hintedLine !== undefined && hintedLine.trim().includes(anchorText)) {
          return { ...issue, line: issue.line }
        }
        const positions = lineContent.reduce<number[]>((matches, line, index) => {
          if (line.trim().includes(anchorText)) matches.push(index + 1)
          return matches
        }, [])
        if (positions.length === 0) return null
        const closestLine = positions.reduce((best, candidate) =>
          Math.abs(candidate - issue.line) < Math.abs(best - issue.line)
            ? candidate
            : best,
        )
        return { ...issue, line: closestLine }
      }),
    [analysisIssues, lineContent],
  )
  const hasUnresolvedAnchors =
    analysisIssues.length > 0 &&
    analysisIssues.some(
      (issue, index) => !appliedFixes[issue.id] && locatedIssues[index] === null,
    )
  const resolvedIssues = useMemo(
    () =>
      locatedIssues.filter(
        (issue): issue is DebuggerIssue =>
          issue !== null && !appliedFixes[issue.id],
      ),
    [appliedFixes, locatedIssues],
  )
  const analysisIsOutdated = Boolean(
    analysis &&
      (!analyzedInput || !sameInput(analyzedInput, currentInput)),
  )
  const analysisIsStale = analysisIsOutdated || hasUnresolvedAnchors
  const canUseChat = Boolean(analysis && runStatus !== 'loading')

  const closeChat = useCallback(() => {
    setChatOpen(false)
    setChatExpanded(false)
    setMobileChatTab('debugger')
    window.setTimeout(() => {
      if (window.matchMedia('(max-width: 1023px)').matches) {
        debuggerTabButtonRef.current?.focus()
      } else {
        chatButtonRef.current?.focus()
      }
    }, 0)
  }, [])

  const runAnalysis = useCallback(
    async (inputOverride?: RunInput) => {
      const input = snapshotInput(inputOverride ?? currentInput)
      if (!input.code.trim()) {
        setRunError('Hãy nhập code trước khi tìm lỗi.')
        setRunStatus('error')
        return
      }
      if (input.code.length > MAX_CODE_CHARS) {
        setRunError(
          `Code vượt quá giới hạn ${MAX_CODE_CHARS.toLocaleString('vi-VN')} ký tự. Hãy rút gọn trước khi tìm lỗi.`,
        )
        setRunStatus('error')
        return
      }
      if (input.statement.length > MAX_STATEMENT_CHARS) {
        setRunError(
          `Đề bài vượt quá giới hạn ${MAX_STATEMENT_CHARS.toLocaleString('vi-VN')} ký tự. Hãy rút gọn trước khi tìm lỗi.`,
        )
        setRunStatus('error')
        return
      }
      if (input.failedTests.length > MAX_FAILED_TESTS) {
        setRunError(
          `Tối đa ${MAX_FAILED_TESTS} test thất bại mỗi lần phân tích.`,
        )
        setRunStatus('error')
        return
      }
      const oversizedTestIndex = input.failedTests.findIndex(
        (test) =>
          test.input.length > MAX_TEST_FIELD_CHARS ||
          test.expected.length > MAX_TEST_FIELD_CHARS ||
          test.actual.length > MAX_TEST_FIELD_CHARS,
      )
      if (oversizedTestIndex >= 0) {
        setRunError(
          `Test ${oversizedTestIndex + 1} có ô vượt quá ${MAX_TEST_FIELD_CHARS.toLocaleString('vi-VN')} ký tự.`,
        )
        setRunStatus('error')
        return
      }

      runControllerRef.current?.abort()
      const controller = new AbortController()
      runControllerRef.current = controller
      setRunError(null)
      setFixErrors({})
      setCopyFeedback({})
      setRunStatus('loading')

      try {
        const attachmentFile = inputOverride ? null : problemAttachment?.file ?? null
        const result = await api.analyzeDebuggerCode(
          input,
          controller.signal,
          attachmentFile,
        )
        if (controller.signal.aborted) return
        setAnalysis(result)
        setAnalyzedInput(input)
        setSelectedIssueId(
          result.kind === 'findings' ? result.issues[0]?.id ?? null : null,
        )
        setAppliedFixes({})
        setFixErrors({})
        setCopyFeedback({})
        setRunStatus('idle')
      } catch (error: unknown) {
        if (runControllerRef.current !== controller) return
        if (error instanceof Error && error.name === 'AbortError') {
          setRunStatus('stopped')
          return
        }
        setRunError(getErrorMessage(error))
        setRunStatus('error')
      } finally {
        if (runControllerRef.current === controller) {
          runControllerRef.current = null
        }
      }
    },
    [currentInput, problemAttachment],
  )

  const navigateToIssue = useCallback(
    (issueId: string, destination: MobileTab = 'code') => {
      const issue = resolvedIssuesRef.current.find(
        (candidate) => candidate.id === issueId,
      )
      if (!issue) return

      setSelectedIssueId(issue.id)
      setActiveMobileTab(destination)
      if (destination === 'code') {
        setActiveInputSection('code')
      }
      window.requestAnimationFrame(() => {
        const activeEditor = editorRef.current
        if (activeEditor) {
          activeEditor.layout()
          activeEditor.revealLineInCenter(issue.line)
          activeEditor.setPosition({ lineNumber: issue.line, column: 1 })
          if (destination === 'code') activeEditor.focus()
        }
        issueCardRefs.current.get(issueId)?.scrollIntoView({
          block: 'nearest',
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'auto'
            : 'smooth',
        })
      })
    },
    [],
  )

  const handleEditorMount: OnMount = (mountedEditor, monaco) => {
    editorRef.current = mountedEditor
    monacoRef.current = monaco
    decorationIdsRef.current = []
    setEditorReady(true)
    mountedEditor.onMouseDown((event) => {
      if (
        event.target.type !==
        monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN
      ) {
        return
      }
      const line = event.target.position?.lineNumber
      const issue = resolvedIssuesRef.current.find(
        (candidate) => candidate.line === line,
      )
      if (issue) navigateToIssue(issue.id, 'results')
    })
  }

  useEffect(() => {
    resolvedIssuesRef.current = resolvedIssues
    const activeEditor = editorRef.current
    const monaco = monacoRef.current
    if (!editorReady || !activeEditor || !monaco) return

    const currentTheme =
      theme === 'light'
        ? testGeneratorMonacoLightTheme
        : testGeneratorMonacoTheme
    const markerColors: Record<DebuggerConfidence, string> = {
      high: currentTheme.colors['editorError.foreground'],
      medium: currentTheme.colors['editorWarning.foreground'],
      low: currentTheme.colors['editorInfo.foreground'],
    }
    decorationIdsRef.current = activeEditor.deltaDecorations(
      decorationIdsRef.current,
      resolvedIssues.map((issue) => ({
        range: new monaco.Range(issue.line, 1, issue.line, 1),
        options: {
          isWholeLine: true,
          className:
            issue.id === selectedIssueId
              ? `debugger-line debugger-line--${issue.confidence} debugger-line--selected`
              : `debugger-line debugger-line--${issue.confidence}`,
          glyphMarginClassName: `debugger-glyph debugger-glyph--${issue.confidence}`,
          minimap: {
            color: markerColors[issue.confidence],
            position: monaco.editor.MinimapPosition.Inline,
          },
          overviewRuler: {
            color: markerColors[issue.confidence],
            position: monaco.editor.OverviewRulerLane.Right,
          },
          zIndex: issue.id === selectedIssueId ? 20 : 10,
        },
      })),
    )
  }, [editorReady, resolvedIssues, selectedIssueId, theme])

  useEffect(() => {
    if (!editorReady || !selectedIssueId) return
    const issue = resolvedIssues.find(
      (candidate) => candidate.id === selectedIssueId,
    )
    if (!issue || !editorRef.current) return
    editorRef.current.revealLineInCenter(issue.line)
    editorRef.current.setPosition({ lineNumber: issue.line, column: 1 })
  }, [editorReady, resolvedIssues, selectedIssueId])

  useEffect(() => {
    if (!isActive) return
    const handleShortcuts = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault()
        void runAnalysis()
        return
      }
      if (event.altKey && event.shiftKey && event.key.toLowerCase() === 'a') {
        event.preventDefault()
        if (chatOpen) {
          closeChat()
        } else {
          setChatOpen(true)
          setMobileChatTab('chat')
        }
        return
      }
      if (event.key === 'Escape' && chatOpen) {
        event.preventDefault()
        closeChat()
        return
      }
      if (!(event.ctrlKey || event.metaKey) || !event.shiftKey) return
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      const issues = resolvedIssuesRef.current
      if (issues.length === 0) return
      event.preventDefault()
      const currentIndex = issues.findIndex(
        (issue) => issue.id === selectedIssueId,
      )
      const direction = event.key === 'ArrowUp' ? -1 : 1
      const nextIndex =
        (currentIndex + direction + issues.length) % issues.length
      navigateToIssue(issues[nextIndex].id)
    }

    window.addEventListener('keydown', handleShortcuts, true)
    return () => window.removeEventListener('keydown', handleShortcuts, true)
  }, [chatOpen, closeChat, isActive, navigateToIssue, runAnalysis, selectedIssueId])

  useEffect(() => {
    chatWidthRef.current = chatWidth
  }, [chatWidth])

  useEffect(() => {
    const persistChatWidth = () => {
      try {
        window.localStorage.setItem(
          chatWidthStorageKey,
          String(chatWidthRef.current),
        )
      } catch {
        // Ignore storage errors (e.g. private browsing or quota exceeded)
      }
    }
    window.addEventListener('pointerup', persistChatWidth)
    window.addEventListener('pointercancel', persistChatWidth)
    return () => {
      window.removeEventListener('pointerup', persistChatWidth)
      window.removeEventListener('pointercancel', persistChatWidth)
      persistChatWidth()
    }
  }, [])

  useEffect(
    () => () => {
      runControllerRef.current?.abort()
      if (statementPreviewUrlRef.current) {
        URL.revokeObjectURL(statementPreviewUrlRef.current)
      }
    },
    [],
  )

  const moveSelection = (direction: -1 | 1) => {
    if (resolvedIssues.length === 0) return
    const currentIndex = resolvedIssues.findIndex(
      (issue) => issue.id === selectedIssueId,
    )
    const nextIndex =
      (currentIndex + direction + resolvedIssues.length) %
      resolvedIssues.length
    navigateToIssue(resolvedIssues[nextIndex].id)
  }

  const stopAnalysis = () => {
    runControllerRef.current?.abort()
    setRunStatus('stopped')
  }

  const addFailedTest = () => {
    const id = nextFailedTestIdRef.current++
    setFailedTests((current) => [
      ...current,
      { id, input: '', expected: '', actual: '' },
    ])
  }

  const updateFailedTest = (
    id: number,
    field: keyof DebuggerTestCase,
    value: string,
  ) => {
    setFailedTests((current) =>
      current.map((test) =>
        test.id === id ? { ...test, [field]: value } : test,
      ),
    )
  }

  const removeFailedTest = (id: number) => {
    setFailedTests((current) => current.filter((test) => test.id !== id))
  }

  const changeProblemAttachment = (
    attachment: ProblemAttachmentInput | null,
  ) => {
    if (statementPreviewUrlRef.current) {
      URL.revokeObjectURL(statementPreviewUrlRef.current)
    }
    const previewUrl =
      attachment?.kind === 'image'
        ? URL.createObjectURL(attachment.file)
        : null
    statementPreviewUrlRef.current = previewUrl
    setProblemAttachment(attachment ? { ...attachment, previewUrl } : null)
  }

  const handleProblemAttachmentFile = (file: File | null) => {
    if (!file) return
    const kind = getProblemAttachmentKind(file)
    if (!kind) {
      setStatementAttachmentError(
        'Chỉ nhận ảnh PNG/JPG/WEBP/GIF, PDF hoặc Word (DOC/DOCX).',
      )
      return
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setStatementAttachmentError('Tệp đính kèm vượt quá giới hạn 8 MB.')
      return
    }

    setStatementAttachmentError('')
    changeProblemAttachment({ file, kind })
  }

  const handleCodeFile = async (file: File | null) => {
    if (!file) return
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setCodeUploadError('Tệp code vượt quá giới hạn 8 MB.')
      return
    }
    runControllerRef.current?.abort()
    runControllerRef.current = null
    try {
      const loaded = await readCodeFile(file)
      setCode(loaded.code)
      setLanguage(loaded.language)
      setUploadedCodeName(file.name)
      setCodeUploadError('')
      setAnalysis(null)
      setAnalyzedInput(null)
      setSelectedIssueId(null)
      setAppliedFixes({})
      setFixErrors({})
      setCopyFeedback({})
      setRunStatus('idle')
      setRunError(null)
    } catch (error: unknown) {
      setCodeUploadError(
        error instanceof Error ? error.message : 'Không thể đọc tệp code.',
      )
    }
  }

  const handleCopy = async (issue: DebuggerIssue) => {
    try {
      await navigator.clipboard.writeText(issue.reproduction)
      setCopyFeedback((current) => ({ ...current, [issue.id]: 'Đã sao chép' }))
    } catch {
      setCopyFeedback((current) => ({
        ...current,
        [issue.id]: 'Không thể sao chép. Hãy chọn và sao chép thủ công.',
      }))
    }
  }

  const handleFix = (issue: DebuggerIssue) => {
    const isApplied = appliedFixes[issue.id]
    const locatedLine =
      locatedIssues.find((candidate) => candidate?.id === issue.id)?.line ??
      issue.line
    const nextCode = isApplied
      ? replaceUnique(code, issue.fix.after, issue.fix.before, locatedLine)
      : replaceUnique(code, issue.fix.before, issue.fix.after, locatedLine)
    if (nextCode === null) {
      setFixErrors((current) => ({
        ...current,
        [issue.id]: isApplied
          ? 'Không thể hoàn tác an toàn vì đoạn code đã thay đổi.'
          : 'Không tìm thấy duy nhất đoạn code cần sửa; code không bị thay đổi.',
      }))
      return
    }

    setCode(nextCode)
    setFixErrors((current) => {
      const next = { ...current }
      delete next[issue.id]
      return next
    })
    setAppliedFixes((current) => {
      const next = { ...current }
      if (isApplied) delete next[issue.id]
      else next[issue.id] = true
      return next
    })
  }

  const handleApplyAllFixes = () => {
    if (analysis?.kind !== 'findings') return
    let nextCode = code
    let lineDelta = 0
    const newlyApplied: Record<string, boolean> = {}
    const nextErrors: Record<string, string> = {}

    for (const issue of analysis.issues) {
      if (appliedFixes[issue.id]) continue
      const originalLocated =
        locatedIssues.find((candidate) => candidate?.id === issue.id)?.line ??
        issue.line
      const preferredLine = locateLineInCode(
        nextCode,
        issue.anchor,
        Math.max(1, originalLocated + lineDelta),
      )
      const patched = replaceUnique(
        nextCode,
        issue.fix.before,
        issue.fix.after,
        preferredLine,
      )
      if (patched === null) {
        nextErrors[issue.id] =
          'Không tìm thấy duy nhất đoạn code cần sửa; bỏ qua bản vá này.'
        continue
      }
      const prevLineCount = nextCode.split(/\r?\n/).length
      const nextLineCount = patched.split(/\r?\n/).length
      lineDelta += nextLineCount - prevLineCount
      nextCode = patched
      newlyApplied[issue.id] = true
    }

    if (Object.keys(newlyApplied).length > 0) {
      setCode(nextCode)
      setAppliedFixes((current) => ({ ...current, ...newlyApplied }))
    }
    setFixErrors((current) => {
      const merged = { ...current }
      for (const id of Object.keys(newlyApplied)) delete merged[id]
      return { ...merged, ...nextErrors }
    })
  }

  const handleCopyCode = async () => {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setCodeCopyFeedback(true)
      window.setTimeout(() => setCodeCopyFeedback(false), 2000)
    } catch {
      setCodeUploadError('Không thể sao chép code. Hãy chọn và sao chép thủ công.')
    }
  }

  const handleClearCode = () => {
    runControllerRef.current?.abort()
    runControllerRef.current = null
    setCode('')
    setUploadedCodeName('')
    setCodeUploadError('')
    setAnalysis(null)
    setAnalyzedInput(null)
    setSelectedIssueId(null)
    setAppliedFixes({})
    setFixErrors({})
    setCopyFeedback({})
    setRunError(null)
    setRunStatus('idle')
  }

  const setSplit = (ratio: number) => {
    setSplitStorageWarning(null)
    setSplitRatio(
      Math.min(maxSplitRatio, Math.max(minSplitRatio, ratio)),
    )
  }

  const persistSplit = (ratio: number) => {
    try {
      window.localStorage.setItem(splitStorageKey, String(ratio))
    } catch {
      setSplitStorageWarning(
        'Không thể lưu độ rộng cột trên thiết bị này; lựa chọn chỉ giữ trong phiên hiện tại.',
      )
    }
  }

  const handleSplitterKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      const delta = event.shiftKey ? 5 : 2
      const nextRatio = Math.min(
        maxSplitRatio,
        Math.max(
          minSplitRatio,
          splitRatio + (event.key === 'ArrowLeft' ? -delta : delta),
        ),
      )
      setSplit(nextRatio)
      persistSplit(nextRatio)
    } else if (event.key === 'Home') {
      event.preventDefault()
      setSplit(minSplitRatio)
      persistSplit(minSplitRatio)
    } else if (event.key === 'End') {
      event.preventDefault()
      setSplit(maxSplitRatio)
      persistSplit(maxSplitRatio)
    }
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const bounds = splitContainerRef.current?.getBoundingClientRect()
    if (!bounds) return
    splitDragRef.current = {
      startX: event.clientX,
      startRatio: splitRatio,
      containerWidth: bounds.width,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = splitDragRef.current
    if (!drag) return
    setSplit(
      drag.startRatio +
        ((event.clientX - drag.startX) / drag.containerWidth) * 100,
    )
  }

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = splitDragRef.current
    if (drag) {
      const finalRatio = Math.min(
        maxSplitRatio,
        Math.max(
          minSplitRatio,
          drag.startRatio +
            ((event.clientX - drag.startX) / drag.containerWidth) * 100,
        ),
      )
      setSplit(finalRatio)
      persistSplit(finalRatio)
    }
    splitDragRef.current = null
  }

  const isAnalyzing = runStatus === 'loading'
  const isEmpty = !code.trim()
  const providedTestCount = failedTests.filter(
    (test) => test.input.trim() || test.expected.trim() || test.actual.trim(),
  ).length
  const resultIssues =
    analysis?.kind === 'findings' ? analysis.issues : EMPTY_ISSUES
  const appliedFixCount = resultIssues.filter(
    (issue) => Boolean(appliedFixes[issue.id]),
  ).length
  const pendingApplicableCount = resultIssues.filter((issue) => {
    if (appliedFixes[issue.id]) return false
    const locatedLine =
      locatedIssues.find((candidate) => candidate?.id === issue.id)?.line ??
      issue.line
    return (
      replaceUnique(code, issue.fix.before, issue.fix.after, locatedLine) !==
      null
    )
  }).length
  const codeTooLong = code.length > MAX_CODE_CHARS
  const statementTooLong = statement.length > MAX_STATEMENT_CHARS
  const tooManyFailedTests = failedTests.length > MAX_FAILED_TESTS
  const oversizedTestFieldIndex = failedTests.findIndex(
    (test) =>
      test.input.length > MAX_TEST_FIELD_CHARS ||
      test.expected.length > MAX_TEST_FIELD_CHARS ||
      test.actual.length > MAX_TEST_FIELD_CHARS,
  )
  const chatContext = useMemo(
    () =>
      clampChatContext(
        `Đề bài:\n${currentInput.statement || '(chưa cung cấp)'}\nNgôn ngữ: ${currentInput.language}\nCode:\n${currentInput.code}\nTest thất bại:\n${JSON.stringify(currentInput.failedTests)}\nKết quả phân tích:\n${analysis ? JSON.stringify(analysis) : '(chưa có)'}`,
      ),
    [analysis, currentInput],
  )

  return (
    <div
      className={`debugger-chat-layout ${chatOpen ? 'is-chat-open' : ''} ${chatExpanded ? 'is-chat-expanded' : ''}`}
      data-mobile-tab={mobileChatTab}
      style={{
        gridTemplateColumns: chatOpen
          ? chatExpanded
            ? 'minmax(0, 1fr)'
            : `minmax(0, 1fr) 8px ${chatWidth}px`
          : 'minmax(0, 1fr)',
      }}
    >
      <div
        className="solver-chat-mobile-tabs debugger-chat-mobile-tabs"
        role="tablist"
        aria-label="Nội dung trang tìm lỗi"
      >
        <button
          ref={debuggerTabButtonRef}
          type="button"
          role="tab"
          aria-selected={mobileChatTab === 'debugger'}
          onClick={() => setMobileChatTab('debugger')}
        >
          Tìm lỗi
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileChatTab === 'chat'}
          aria-controls="solver-chat-panel"
          onClick={() => {
            setMobileChatTab('chat')
            setChatOpen(true)
          }}
        >
          <MessageCircle size={16} aria-hidden="true" />
          Hỏi AI
        </button>
      </div>
      <section className="debugger-page" aria-labelledby="debugger-title">
      <header className="debugger-heading">
        <div>
          <h1 id="debugger-title">Tìm lỗi</h1>
          <p>Dán đề, code và test lỗi để xem nguyên nhân ngay trên dòng code.</p>
        </div>
      </header>

      <div className="debugger-mobile-tabs" role="tablist" aria-label="Khu vực làm việc">
        <button
          type="button"
          role="tab"
          id="debugger-tab-code"
          aria-selected={activeMobileTab === 'code'}
          aria-controls="debugger-code-panel"
          onClick={() => setActiveMobileTab('code')}
        >
          Code
          {resultIssues.length > 0 && (
            <span>{resultIssues.length}</span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          id="debugger-tab-results"
          aria-selected={activeMobileTab === 'results'}
          aria-controls="debugger-results-panel"
          onClick={() => setActiveMobileTab('results')}
        >
          Kết quả
          {resultIssues.length > 0 && (
            <span>{resultIssues.length}</span>
          )}
        </button>
      </div>

      <div
        className="debugger-workspace"
        ref={splitContainerRef}
        data-mobile-tab={activeMobileTab}
        style={{
          gridTemplateColumns: `minmax(0, ${splitRatio}fr) 12px minmax(0, ${100 - splitRatio}fr)`,
        }}
      >
        <section
          className="debugger-pane debugger-code-pane"
          id="debugger-code-panel"
          role="tabpanel"
          aria-labelledby="debugger-tab-code"
        >
          <header className="debugger-pane-heading">
            <div className="debugger-pane-title">
              <FileCode2 size={17} aria-hidden="true" />
              <h2>Code của bạn</h2>
            </div>
            <label className="debugger-language-control">
              <span>Ngôn ngữ</span>
              <select
                aria-label="Ngôn ngữ code"
                value={language}
                onChange={(event) => setLanguage(event.target.value as CodeLanguage)}
              >
                <option value="cpp">C++</option>
                <option value="python">Python</option>
                <option value="pascal">Pascal</option>
              </select>
            </label>
            <label className="button button--secondary button--compact statement-attachment-upload">
              <FileCode2 size={15} aria-hidden="true" />
              Tải code
              <input
                className="statement-file-input"
                type="file"
                accept={acceptedCodeFileTypes.join(',')}
                aria-label="Tải tệp code cần tìm lỗi"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0] ?? null
                  event.currentTarget.value = ''
                  void handleCodeFile(file)
                }}
              />
            </label>
          </header>

          <div className="debugger-input-tabs" role="tablist" aria-label="Nội dung cần tìm lỗi">
            <button
              type="button"
              role="tab"
              id="debugger-input-tab-statement"
              aria-controls="debugger-input-panel-statement"
              aria-selected={activeInputSection === 'statement'}
              onClick={() => setActiveInputSection('statement')}
            >
              Đề bài
              <span>{statement.trim() || problemAttachment ? 'Đã nhập' : 'Tuỳ chọn'}</span>
            </button>
            <button
              type="button"
              role="tab"
              id="debugger-input-tab-tests"
              aria-controls="debugger-input-panel-tests"
              aria-selected={activeInputSection === 'tests'}
              onClick={() => setActiveInputSection('tests')}
            >
              Test thất bại
              <span>{providedTestCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              id="debugger-input-tab-code"
              aria-controls="debugger-input-panel-code"
              aria-selected={activeInputSection === 'code'}
              onClick={() => setActiveInputSection('code')}
            >
              Code
              <span>{uploadedCodeName ? 'Đã tải' : 'Editor'}</span>
            </button>
          </div>

          {activeInputSection === 'statement' && (
            <div
              className="debugger-input-panel"
              id="debugger-input-panel-statement"
              role="tabpanel"
              aria-labelledby="debugger-input-tab-statement"
            >
              <div className="debugger-statement-form">
                <p className="debugger-statement-intro">
                  Nhập hoặc dán nội dung đề bài bằng văn bản thuần.
                </p>
                <div className="statement-attachment-row">
                  <label
                    className="button button--secondary statement-attachment-upload"
                    htmlFor="debugger-problem-attachment-input"
                  >
                    <Paperclip size={16} aria-hidden="true" />
                    {problemAttachment
                      ? 'Đổi tệp đề bài'
                      : 'Đính kèm tệp đề bài'}
                    <input
                      id="debugger-problem-attachment-input"
                      className="statement-file-input"
                      type="file"
                      accept={acceptedProblemAttachmentTypes.join(',')}
                      aria-label="Chọn tệp đề bài"
                      onChange={(event) => {
                        handleProblemAttachmentFile(
                          event.currentTarget.files?.[0] ?? null,
                        )
                        event.currentTarget.value = ''
                      }}
                    />
                  </label>
                  <p className="statement-attachment-hint">
                    Ảnh PNG/JPG/WEBP/GIF · PDF · Word (DOC/DOCX). Có thể dán
                    ảnh chụp vào ô văn bản.
                  </p>
                </div>
                {problemAttachment && (
                  <div className="statement-attachment-preview">
                    <div className="statement-attachment-info">
                      {problemAttachment.kind === 'image' &&
                      problemAttachment.previewUrl ? (
                        <img
                          src={problemAttachment.previewUrl}
                          alt={`Ảnh đề bài: ${problemAttachment.file.name}`}
                        />
                      ) : (
                        <div
                          className="statement-attachment-icon"
                          aria-hidden="true"
                        >
                          <FileText size={20} />
                          <span>
                            {problemAttachment.kind === 'pdf' ? 'PDF' : 'Word'}
                          </span>
                        </div>
                      )}
                      <div className="statement-attachment-meta">
                        <span className="statement-attachment-name">
                          {problemAttachment.file.name}
                        </span>
                        <span className="statement-attachment-status">
                          Đã đính kèm · gửi kèm khi phân tích AI
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="button button--secondary statement-attachment-remove"
                      aria-label={`Xóa tệp ${problemAttachment.file.name}`}
                      onClick={() => {
                        changeProblemAttachment(null)
                        setStatementAttachmentError('')
                      }}
                    >
                      <X size={15} aria-hidden="true" />
                      Xóa tệp
                    </button>
                  </div>
                )}
                {statementAttachmentError && (
                  <p className="statement-attachment-error" role="alert">
                    {statementAttachmentError}
                  </p>
                )}
                <textarea
                  className="statement-input"
                  aria-label="Nội dung đề bài"
                  value={statement}
                  onChange={(event) => setStatement(event.target.value)}
                  placeholder="Nhập hoặc dán nội dung đề bài…"
                  onPaste={(event) => {
                    const imageItem = Array.from(
                      event.clipboardData.items,
                    ).find((item) => item.type.startsWith('image/'))
                    const imageFile = imageItem?.getAsFile()
                    if (imageFile) {
                      event.preventDefault()
                      handleProblemAttachmentFile(imageFile)
                    }
                  }}
                />
                <div className="field-footer">
                  <span>
                    <FileText size={14} aria-hidden="true" />
                    Nhập hoặc dán văn bản thuần
                  </span>
                  <span>
                    {statement.length.toLocaleString('vi-VN')} /{' '}
                    {MAX_STATEMENT_CHARS.toLocaleString('vi-VN')} ký tự
                  </span>
                </div>
                {statementTooLong && (
                  <p className="debugger-inline-error" role="alert">
                    Đề bài vượt quá giới hạn{' '}
                    {MAX_STATEMENT_CHARS.toLocaleString('vi-VN')} ký tự. Hãy rút
                    gọn trước khi tìm lỗi.
                  </p>
                )}
              </div>
            </div>
          )}

          {activeInputSection === 'tests' && (
            <div
              className="debugger-input-panel"
              id="debugger-input-panel-tests"
              role="tabpanel"
              aria-labelledby="debugger-input-tab-tests"
            >
              <div className="debugger-test-case-list">
                {failedTests.map((test, index) => (
                  <div
                    className="debugger-test-case"
                    key={test.id}
                    role="group"
                    aria-labelledby={`debugger-test-title-${test.id}`}
                  >
                    <div className="debugger-test-case-heading">
                      <h3 id={`debugger-test-title-${test.id}`}>
                        Test {index + 1}
                      </h3>
                      <button
                        type="button"
                        className="debugger-remove-test"
                        aria-label={`Xóa test ${index + 1}`}
                        onClick={() => removeFailedTest(test.id)}
                      >
                        <X size={14} aria-hidden="true" />
                        Xóa
                      </button>
                    </div>
                    <div className="debugger-test-fields">
                      <label className="debugger-field">
                        <span>Input</span>
                        <textarea
                          value={test.input}
                          onChange={(event) =>
                            updateFailedTest(
                              test.id,
                              'input',
                              event.target.value,
                            )
                          }
                          placeholder="Dữ liệu đầu vào"
                          rows={3}
                        />
                      </label>
                      <label className="debugger-field">
                        <span>Kết quả mong đợi</span>
                        <textarea
                          value={test.expected}
                          onChange={(event) =>
                            updateFailedTest(
                              test.id,
                              'expected',
                              event.target.value,
                            )
                          }
                          placeholder="Output đúng"
                          rows={3}
                        />
                      </label>
                      <label className="debugger-field">
                        <span>Kết quả thực tế</span>
                        <textarea
                          value={test.actual}
                          onChange={(event) =>
                            updateFailedTest(
                              test.id,
                              'actual',
                              event.target.value,
                            )
                          }
                          placeholder="Output chương trình của bạn"
                          rows={3}
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
              <div className="debugger-test-actions">
                <button
                  type="button"
                  className="debugger-add-test"
                  onClick={addFailedTest}
                  disabled={failedTests.length >= MAX_FAILED_TESTS}
                >
                  <Plus size={15} aria-hidden="true" />
                  Thêm test ({failedTests.length}/{MAX_FAILED_TESTS})
                </button>
                <p className="debugger-test-hint">
                  Test thất bại giúp khoanh vùng chính xác hơn là chỉ đọc code.
                </p>
              </div>
              {tooManyFailedTests && (
                <p className="debugger-inline-error" role="alert">
                  Chỉ hỗ trợ tối đa {MAX_FAILED_TESTS} test thất bại mỗi lần
                  phân tích.
                </p>
              )}
              {oversizedTestFieldIndex >= 0 && (
                <p className="debugger-inline-error" role="alert">
                  Test {oversizedTestFieldIndex + 1} có ô vượt quá{' '}
                  {MAX_TEST_FIELD_CHARS.toLocaleString('vi-VN')} ký tự.
                </p>
              )}
            </div>
          )}

          <div className="debugger-editor-toolbar">
            <div className="debugger-editor-navigation">
              <button
                type="button"
                className="debugger-step-button"
                onClick={() => moveSelection(-1)}
                disabled={resolvedIssues.length === 0}
                aria-label="Lỗi trước"
                title="Lỗi trước · Ctrl+Shift+↑"
              >
                <ArrowUp size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="debugger-step-button"
                onClick={() => moveSelection(1)}
                disabled={resolvedIssues.length === 0}
                aria-label="Lỗi sau"
                title="Lỗi sau · Ctrl+Shift+↓"
              >
                <ArrowDown size={15} aria-hidden="true" />
              </button>
              <span>Ctrl+Enter</span>
            </div>
            <div className="debugger-run-actions">
              <button
                type="button"
                className="debugger-util-btn"
                onClick={() => void handleCopyCode()}
                disabled={isEmpty}
                title="Sao chép toàn bộ mã nguồn"
              >
                {codeCopyFeedback ? (
                  <ClipboardCheck size={14} aria-hidden="true" />
                ) : (
                  <Clipboard size={14} aria-hidden="true" />
                )}
                <span>{codeCopyFeedback ? 'Đã sao chép' : 'Sao chép'}</span>
              </button>
              <button
                type="button"
                className="debugger-util-btn"
                onClick={handleClearCode}
                disabled={isEmpty || isAnalyzing}
                title="Xóa mã nguồn và kết quả hiện tại"
              >
                <X size={14} aria-hidden="true" />
                <span>Xóa</span>
              </button>
              {isAnalyzing ? (
                <button
                  type="button"
                  className="debugger-button debugger-button--stop"
                  onClick={stopAnalysis}
                >
                  <Square size={14} fill="currentColor" aria-hidden="true" />
                  Dừng
                </button>
              ) : (
                <button
                  type="button"
                  className="debugger-button debugger-button--primary"
                  onClick={() => void runAnalysis()}
                  disabled={isEmpty}
                >
                  <Play size={15} fill="currentColor" aria-hidden="true" />
                  Tìm lỗi
                </button>
              )}
            </div>
          </div>

          {activeInputSection === 'code' && (codeUploadError || uploadedCodeName) && (
            <p
              className={codeUploadError ? 'code-upload-message is-error' : 'code-upload-message'}
              role={codeUploadError ? 'alert' : 'status'}
            >
              {codeUploadError || `Đã tải ${uploadedCodeName}`}
            </p>
          )}

          {activeInputSection === 'code' && analysisIsStale && (
            <div className="debugger-stale-notice" role="status">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>
                {appliedFixCount > 0
                  ? `Đã áp dụng ${appliedFixCount} bản sửa — bấm Chạy lại để kiểm tra code mới.`
                  : hasUnresolvedAnchors
                    ? 'Code đã đổi; không thể giữ chính xác mọi vị trí lỗi.'
                    : 'Code hoặc dữ liệu đầu vào đã đổi; kết quả có thể đã cũ.'}
              </span>
              <button
                type="button"
                onClick={() => void runAnalysis()}
                disabled={isAnalyzing || isEmpty}
              >
                Chạy lại
              </button>
            </div>
          )}

          {activeInputSection === 'code' && codeTooLong && (
            <p className="code-upload-message is-error" role="alert">
              Code vượt quá giới hạn {MAX_CODE_CHARS.toLocaleString('vi-VN')} ký
              tự (hiện tại {code.length.toLocaleString('vi-VN')} ký tự). Hãy rút
              gọn trước khi tìm lỗi.
            </p>
          )}

          {activeInputSection === 'code' && isEmpty && (
            <div className="debugger-empty-code" role="note">
              <Code2 size={15} aria-hidden="true" />
              Dán code vào editor để bắt đầu tìm lỗi.
            </div>
          )}

          <div
            className="debugger-editor-wrap"
            id="debugger-input-panel-code"
            role="tabpanel"
            aria-labelledby="debugger-input-tab-code"
            hidden={activeInputSection !== 'code'}
            style={activeInputSection !== 'code' ? { display: 'none' } : undefined}
          >
            <MonacoEditor
              height="100%"
              language={language}
              theme={
                theme === 'light'
                  ? 'test-generator-light'
                  : 'test-generator'
              }
              value={code}
              onChange={(value) => {
                setCode(value ?? '')
                setUploadedCodeName('')
                setCodeUploadError('')
              }}
              onMount={handleEditorMount}
              options={editorOptions}
              loading={
                <div className="debugger-editor-loading">
                  Đang mở trình soạn thảo…
                </div>
              }
            />
          </div>

          {activeInputSection === 'code' && (
            <footer className="debugger-editor-footer">
              <span>
                {analysisIssues.length > 0 && !hasUnresolvedAnchors
                  ? `${resolvedIssues.length} dấu lỗi · bấm dấu ở lề để xem thẻ`
                  : 'Sẵn sàng nhập code'}
              </span>
              <span>Ctrl+Shift+↑ / ↓ để duyệt</span>
            </footer>
          )}
        </section>

        <div
          className="debugger-splitter"
          role="separator"
          aria-label="Điều chỉnh độ rộng cột code và kết quả"
          aria-orientation="vertical"
          aria-controls="debugger-code-panel debugger-results-panel"
          aria-valuemin={minSplitRatio}
          aria-valuemax={maxSplitRatio}
          aria-valuenow={Math.round(splitRatio)}
          aria-valuetext={`Code ${Math.round(splitRatio)}%, Kết quả ${Math.round(100 - splitRatio)}%`}
          tabIndex={0}
          onKeyDown={handleSplitterKeyDown}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onLostPointerCapture={handlePointerEnd}
        >
          <span aria-hidden="true" />
        </div>

        <section
          className="debugger-pane debugger-results-pane"
          id="debugger-results-panel"
          role="tabpanel"
          aria-labelledby="debugger-tab-results"
          aria-busy={isAnalyzing}
        >
          <header className="debugger-results-heading">
            <div>
              <h2>Kết quả</h2>
              <span>Bằng chứng gắn với từng dòng code</span>
            </div>
            {analysis?.kind === 'findings' && (
              <span className="debugger-issue-count">
                {String(analysis.issues.length).padStart(2, '0')}
              </span>
            )}
          </header>

          {runStatus === 'loading' ? (
            <div className="debugger-results-scroll">
              <div className="debugger-updating" role="status">
                <LoaderCircle
                  size={16}
                  className="debugger-spinner"
                  aria-hidden="true"
                />
                Kết quả đang cập nhật
              </div>
              <ResultSkeleton />
            </div>
          ) : (
            <div className="debugger-results-scroll">
              {runStatus === 'error' && (
                <div className="debugger-system-error" role="alert">
                  <AlertCircle size={19} aria-hidden="true" />
                  <div>
                    <strong>Không thể phân tích code</strong>
                    <p>{runError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void runAnalysis()}
                    disabled={isEmpty}
                  >
                    Thử lại
                  </button>
                </div>
              )}

              {runStatus === 'stopped' && (
                <div className="debugger-stopped-note" role="status">
                  <Info size={17} aria-hidden="true" />
                  Đã dừng phân tích. Code của bạn vẫn được giữ nguyên.
                </div>
              )}

              {runStatus !== 'error' && analysis?.kind === 'unavailable' && (
                <div className="debugger-unavailable" role="status">
                  <Info size={20} aria-hidden="true" />
                  <div>
                    <h3>Chưa có phân tích cho code này</h3>
                    <p>{analysis.message}</p>
                  </div>
                </div>
              )}

              {runStatus !== 'error' &&
                runStatus !== 'stopped' &&
                !analysis &&
                isEmpty && (
                  <div className="debugger-empty-results">
                    <span className="debugger-empty-mark" aria-hidden="true">
                      <Code2 size={19} />
                    </span>
                    <h3>Chưa có code để phân tích</h3>
                    <p>
                      Dán lời giải vào editor rồi bấm Tìm lỗi để bắt đầu phân
                      tích.
                    </p>
                  </div>
                )}

              {runStatus === 'idle' && !analysis && !isEmpty && (
                <div className="debugger-empty-results">
                  <span className="debugger-empty-mark" aria-hidden="true">
                    <Play size={18} />
                  </span>
                  <h3>Sẵn sàng tìm lỗi</h3>
                  <p>
                    Bấm <strong>Tìm lỗi</strong> hoặc nhấn{' '}
                    <strong>Ctrl+Enter</strong> để AI phân tích code và khoanh
                    vùng từng dòng lỗi.
                  </p>
                  <button
                    type="button"
                    className="debugger-button debugger-button--primary"
                    onClick={() => void runAnalysis()}
                  >
                    <Play size={15} fill="currentColor" aria-hidden="true" />
                    Tìm lỗi ngay
                  </button>
                </div>
              )}

              {runStatus !== 'error' &&
                analysis?.kind === 'no-clear-findings' && (
                  <section className="debugger-no-findings" role="status">
                    <div className="debugger-no-findings-head">
                      <div className="debugger-no-findings-title">
                        <CircleCheck size={20} aria-hidden="true" />
                        <h3>Kiểm tra thành công</h3>
                      </div>
                      <span className="debugger-success-badge">Đạt</span>
                    </div>
                    <p>{analysis.conclusion}</p>
                    {analysis.notes.map((note) => (
                      <p className="debugger-note" key={note}>
                        {note}
                      </p>
                    ))}
                  </section>
                )}

              {runStatus !== 'error' &&
                runStatus !== 'stopped' &&
                analysis?.kind === 'findings' && (
                  <>
                    <section className="debugger-conclusion">
                      <div className="debugger-conclusion-topline">
                        <div>
                          <span>Kết luận</span>
                          <h3>{analysis.issues.length} lỗi cần xem</h3>
                        </div>
                        <span className="debugger-conclusion-mark">
                          <ShieldAlert size={18} aria-hidden="true" />
                        </span>
                      </div>
                      <p>{analysis.conclusion}</p>
                      <div className="debugger-conclusion-actions">
                        <span className="debugger-evidence-label">
                          {analysis.basis === 'provided-test-and-code'
                            ? 'Phân tích AI dựa trên mã nguồn và test thất bại đã cung cấp'
                            : 'Phân tích AI tĩnh trên mã nguồn (thêm test thất bại để tăng độ chính xác)'}
                        </span>
                        {pendingApplicableCount > 0 && (
                          <button
                            type="button"
                            className="debugger-apply-all-btn"
                            onClick={handleApplyAllFixes}
                          >
                            <Check size={14} aria-hidden="true" />
                            <span>
                              Áp dụng tất cả ({pendingApplicableCount})
                            </span>
                          </button>
                        )}
                        {appliedFixCount > 0 && (
                          <span className="debugger-applied-progress">
                            Đã áp dụng {appliedFixCount}/{analysis.issues.length} bản sửa
                          </span>
                        )}
                      </div>
                    </section>

                    {analysisIsStale && (
                      <div className="debugger-result-stale">
                        Kết quả dựa trên phiên bản code trước đó.
                      </div>
                    )}

                    {hasUnresolvedAnchors && (
                      <div className="debugger-stale-detail" role="status">
                        Có vị trí không còn khớp với code hiện tại; các dấu
                        editor đã được ẩn để tránh điều hướng sai.
                      </div>
                    )}

                    <div className="debugger-issue-list" aria-label="Danh sách lỗi">
                      {analysis.issues.map((issue, issueIndex) => {
                        const isSelected = issue.id === selectedIssueId
                        const currentIssue = locatedIssues[issueIndex]
                        const line = currentIssue?.line ?? issue.line
                        const isApplied = Boolean(appliedFixes[issue.id])
                        const isIssueUnresolved =
                          !isApplied && currentIssue === null
                        const canApply = isApplied
                          ? replaceUnique(
                              code,
                              issue.fix.after,
                              issue.fix.before,
                              line,
                            ) !== null
                          : replaceUnique(
                              code,
                              issue.fix.before,
                              issue.fix.after,
                              line,
                            ) !== null
                        const ConfidenceIcon =
                          confidenceIcons[issue.confidence]
                        return (
                          <article
                            className={`debugger-issue${isSelected ? ' debugger-issue--selected' : ''}${isIssueUnresolved ? ' debugger-issue--stale' : ''}`}
                            key={issue.id}
                            ref={(node) => {
                              if (node) issueCardRefs.current.set(issue.id, node)
                              else issueCardRefs.current.delete(issue.id)
                            }}
                          >
                            <div className="debugger-issue-topline">
                              <span className="debugger-issue-kind">
                                {issue.kind}
                              </span>
                              <span
                                className={`debugger-confidence debugger-confidence--${issue.confidence}`}
                              >
                                <ConfidenceIcon
                                  size={15}
                                  strokeWidth={2}
                                  aria-hidden="true"
                                />
                                {confidenceLabels[issue.confidence]}
                              </span>
                              <button
                                type="button"
                                className="debugger-line-chip"
                                onClick={() => navigateToIssue(issue.id)}
                                disabled={isIssueUnresolved || isApplied}
                                aria-label={
                                  isIssueUnresolved
                                    ? `Vị trí cũ, dòng ${line}`
                                    : isApplied
                                      ? `Đã áp dụng sửa ở dòng ${line}`
                                      : `Đi tới dòng ${line}`
                                }
                              >
                                Dòng {line}
                                {isIssueUnresolved && ' · cũ'}
                              </button>
                            </div>

                            <button
                              type="button"
                              className="debugger-issue-explanation"
                              aria-label={`${issue.kind}, dòng ${line}, độ chắc chắn ${confidenceLabels[issue.confidence]}`}
                              aria-pressed={isSelected}
                              onClick={() => navigateToIssue(issue.id)}
                              disabled={isIssueUnresolved || isApplied}
                            >
                              {issue.explanation}
                            </button>

                            <div className="debugger-reproduction">
                              <div className="debugger-subsection-heading">
                                <span>Test tái hiện nhỏ nhất</span>
                                <button
                                  type="button"
                                  className="debugger-copy-button"
                                  onClick={() => void handleCopy(issue)}
                                >
                                  {copyFeedback[issue.id] === 'Đã sao chép' ? (
                                    <ClipboardCheck
                                      size={14}
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Clipboard size={14} aria-hidden="true" />
                                  )}
                                  {copyFeedback[issue.id] ?? 'Sao chép'}
                                </button>
                              </div>
                              <pre>
                                <code>{issue.reproduction}</code>
                              </pre>
                            </div>

                            <div className="debugger-fix">
                              <div className="debugger-subsection-heading">
                                <span>Cách sửa</span>
                                <span>Diff</span>
                              </div>
                              <DiffBlock issue={issue} />
                              <button
                                type="button"
                                className={`debugger-fix-button${isApplied ? ' debugger-fix-button--undo' : ''}`}
                                onClick={() => handleFix(issue)}
                                disabled={!canApply}
                              >
                                {isApplied ? (
                                  <RotateCcw size={14} aria-hidden="true" />
                                ) : (
                                  <Check size={15} aria-hidden="true" />
                                )}
                                {isApplied ? 'Hoàn tác sửa' : 'Áp dụng sửa'}
                              </button>
                              {fixErrors[issue.id] && (
                                <p className="debugger-inline-error" role="alert">
                                  {fixErrors[issue.id]}
                                </p>
                              )}
                              {!canApply && !fixErrors[issue.id] && (
                                <p className="debugger-muted-note">
                                  {isApplied
                                    ? 'Không thể tự động hoàn tác vì đoạn code đã thay đổi.'
                                    : 'Không tìm thấy đoạn code khớp an toàn (có thể bản sửa trước đã đụng tới dòng liên quan). Hãy sửa trực tiếp theo Diff.'}
                                </p>
                              )}
                              {copyFeedback[issue.id] &&
                                copyFeedback[issue.id] !== 'Đã sao chép' && (
                                  <p
                                    className="debugger-inline-error"
                                    role="alert"
                                  >
                                    {copyFeedback[issue.id]}
                                  </p>
                                )}
                            </div>
                          </article>
                        )
                      })}
                    </div>

                    {analysis.notes.length > 0 && (
                      <section className="debugger-notes">
                        <h3>Ghi chú thêm</h3>
                        {analysis.notes.map((note) => (
                          <p key={note}>{note}</p>
                        ))}
                      </section>
                    )}
                  </>
                )}

              {runError && runStatus !== 'error' && (
                <div className="debugger-system-error" role="alert">
                  <AlertCircle size={17} aria-hidden="true" />
                  {runError}
                </div>
              )}
            </div>
          )}

          {splitStorageWarning && (
            <p className="debugger-storage-warning" role="status">
              {splitStorageWarning}
            </p>
          )}
        </section>
      </div>
      </section>
      <SolverChatPanel
        open={chatOpen}
        hasSolution={canUseChat}
        problemTitle={statement.trim() || 'Code hiện tại'}
        context={chatContext}
        variant="debugger"
        width={chatWidth}
        expanded={chatExpanded}
        onClose={closeChat}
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
            setMobileChatTab('chat')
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

export default DebuggerPage
