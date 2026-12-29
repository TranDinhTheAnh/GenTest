import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import MonacoEditor from './editor/MonacoEditor'
import ReactMarkdown from 'react-markdown'
import SolverPdfPreview from './components/SolverPdfPreview'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clipboard,
  Code2,
  FileText,
  HelpCircle,
  LoaderCircle,
  Lock,
  MessageCircle,
  Paperclip,
  RotateCcw,
  Sparkles,
  Square,
  Unlock,
  X,
} from 'lucide-react'
import {
  api,
  type SolverClarification,
  type SolverLanguage,
  type SolverResult,
} from './lib/api'
import { solverHtmlToText } from './lib/solverHtml'
import {
  normalizePastedAttachmentFile,
  validateProblemAttachmentSize,
} from './lib/problemAttachment'
import SolverChatPanel, { HtmlPreview } from './components/SolverChatPanel'
import 'katex/dist/katex.min.css'
import './SolverPage.css'

const stages = ['Mình đang đọc đề và chuẩn bị các bước gợi ý cho bạn'] as const

type StageStatus = 'pending' | 'active' | 'complete' | 'stopped'
type SolverPageProps = {
  theme: 'dark' | 'light'
  isActive?: boolean
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.trim()) return error.message
  return 'Đã có lỗi khi tạo lời giải. Đề bài vẫn được giữ nguyên; hãy thử lại.'
}

function getFileExtension(language: SolverLanguage) {
  if (language === 'cpp17') return 'cpp'
  if (language === 'python') return 'py'
  return 'pas'
}

function getLanguageLabel(language: SolverLanguage) {
  if (language === 'cpp17') return 'C++17'
  if (language === 'python') return 'Python'
  return 'Pascal'
}

function normalizeSolverMath(value: string) {
  const superscripts: Record<string, string> = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5',
    '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  }

  const markdown = value
    .replace(
      /\\\[([\s\S]*?)\\\]/g,
      (_match, expression: string) => `$$\n${expression}\n$$`,
    )
    .replace(
      /\\\(([\s\S]*?)\\\)/g,
      (_match, expression: string) => `$${expression}$`,
    )

  const protectedSegments = /(```[\s\S]*?```|`[^`\n]*`|\$\$[\s\S]*?\$\$|\$(?:\\.|[^$\n])+\$)/g
  return markdown
    .split(protectedSegments)
    .map((segment) => {
      if (segment.startsWith('`')) return segment
      if (segment.startsWith('$')) {
        return segment.replace(
          /\\\\([A-Za-z]+)/g,
          (_escape, command: string) => `\\${command}`,
        )
      }
      let normalized = segment.replace(/(?:\\n|\\\\n|\\r\\n|\\\\r\\\\n)/g, '\n')
      const inequalityPlaceholders: string[] = []
      normalized = normalized.replace(
        /(?<![$\w])([A-Za-z0-9_{}^]+)\s*(<=|≤|>=|≥|<|>)\s*([A-Za-z0-9_{}^]+(?:\s*(?:<=|≤|>=|≥|<|>)\s*[A-Za-z0-9_{}^]+)*)/g,
        (_m: string) => {
          const latex = _m
            .replace(/<=/g, ' \\le ')
            .replace(/≤/g, ' \\le ')
            .replace(/>=/g, ' \\ge ')
            .replace(/≥/g, ' \\ge ')
            .replace(/</g, ' < ')
            .replace(/>/g, ' > ')
            .replace(/×/g, '\\times ')
            .replace(/\s+/g, ' ')
            .trim()
          const placeholder = `\uE000${inequalityPlaceholders.length}\uE001`
          inequalityPlaceholders.push(`$${latex.trim()}$`)
          return placeholder
        },
      )
      normalized = normalized.replace(
        /(?<![$\w])(?:O|Ω|Theta|Θ)\s*\([^()\n]+\)(?![$\w])/g,
        (expression) => `$${expression.trim()}$`,
      )
      normalized = normalized.replace(/([0-9A-Za-z]+)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)(?!\))/g,
        (_m, base: string, exponent: string) =>
          `$${base}${(() => {
            const power = Array.from(exponent).map((char) => superscripts[char] ?? '').join('')
            return power.length === 1 ? `^${power}` : `^{${power}}`
          })()}$`)
      normalized = normalized.replace(
        /(?<![$\w])([A-Za-z][A-Za-z0-9]*|\d+(?:\.\d+)?)\^(\{[^{}]+\}|[A-Za-z0-9]+)(?!\))/g,
        (_m, base: string, exponent: string) =>
          `$${base}^{${exponent.replace(/^\{|\}$/g, '')}}$`,
      )
      inequalityPlaceholders.forEach((value, index) => {
        normalized = normalized.replace(`\uE000${index}\uE001`, value)
      })
      return normalized
    })
    .join('')
}

const SOLVER_REMARK_PLUGINS = [remarkGfm, remarkMath]
const SOLVER_REHYPE_PLUGINS = [rehypeKatex]
const SOLVER_INLINE_COMPONENTS = {
  p: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
}

const SolverMarkdown = memo(function SolverMarkdown({
  value,
  inline = false,
}: {
  value: string
  inline?: boolean
}) {
  const normalized = useMemo(() => normalizeSolverMath(value), [value])
  return (
    <ReactMarkdown
      remarkPlugins={SOLVER_REMARK_PLUGINS}
      rehypePlugins={SOLVER_REHYPE_PLUGINS}
      components={inline ? SOLVER_INLINE_COMPONENTS : undefined}
    >
      {normalized}
    </ReactMarkdown>
  )
})

function SolverInlineMarkdown({ value }: { value: string }) {
  return <SolverMarkdown value={value} inline />
}

function generatePreviewNonce() {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  let binary = ''
  bytes.forEach((b) => {
    binary += String.fromCharCode(b)
  })
  return btoa(binary).replace(/[+/=]/g, '')
}

function buildSolverHtmlPreviewCsp(nonce: string) {
  return `default-src 'none'; script-src 'nonce-${nonce}'; script-src-attr 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'`
}

const solverHtmlThemes = {
  dark: '--bg:#0D1117;--fg:#F1F5F9;--mut:#94A3B8;--line:rgba(148,163,184,.2);--card:#18202B;--acc:#60A5FA;--ok:#34D399;--bad:#F87171;--warn:#FBBF24;--idea-ask:#60A5FA;--idea-guess:#FBBF24;--idea-check:#34D399;color-scheme:dark',
  light: '--bg:#F4F6F9;--fg:#0F172A;--mut:#475569;--line:#D8E0EA;--card:#FFFFFF;--acc:#1D4ED8;--ok:#059669;--bad:#DC2626;--warn:#B45309;--idea-ask:#1D4ED8;--idea-guess:#B45309;--idea-check:#059669;color-scheme:light',
} as const

type SolverHtmlTocItem = {
  id: string
  title: string
  level: 2 | 3
}

// Báo chiều cao, tiêu đề và vị trí tiêu đề cho trang cha mà không đọc nội dung
// iframe từ bên ngoài sandbox.
const solverHtmlResizeScriptBody = (frameId: string) => `
(function () {
  var id = ${JSON.stringify(frameId)}
  function send(type, data) {
    parent.postMessage(Object.assign({ type: type, id: id }, data || {}), '*')
  }
  function enhanceReading() {
    document.querySelectorAll('p').forEach(function (paragraph) {
      var text = paragraph.textContent || ''
      if (/^\\s*\\[(HỎI|ĐOÁN|KIỂM TRA)\\]\\s*/i.test(text)) {
        var walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT)
        var firstText = walker.nextNode()
        if (firstText) {
          firstText.textContent = firstText.textContent.replace(
            /^\\s*\\[(HỎI|ĐOÁN|KIỂM TRA)\\]\\s*/i,
            ''
          )
        }
      }

      var formula = /^\\s*\\$\\$([\\s\\S]+?)\\$\\$\\s*$/.exec(text)
      if (formula) {
        var block = document.createElement('div')
        block.className = 'solver-formula-block'
        block.textContent = formula[1].trim()
        paragraph.replaceWith(block)
      }
    })

    document.querySelectorAll('table').forEach(function (table) {
      if (table.closest('.solver-table-wrap, .scroll')) return
      var wrap = document.createElement('div')
      wrap.className = 'solver-table-wrap'
      table.parentNode.insertBefore(wrap, table)
      wrap.appendChild(table)
    })
  }
  function buildLessonSections() {
    var headings = Array.from(document.querySelectorAll('main h2'))
    headings.forEach(function (heading, index) {
      var parent = heading.parentElement
      if (!parent || heading.closest('.solver-lesson-section')) return
      var section = document.createElement('section')
      section.className = index === 0 ? 'solver-lesson-section is-first' : 'solver-lesson-section'
      parent.insertBefore(section, heading)
      section.appendChild(heading)
      var next = section.nextSibling
      while (next) {
        if (next.nodeType === Node.ELEMENT_NODE && next.tagName === 'H2') break
        var following = next.nextSibling
        section.appendChild(next)
        next = following
      }
    })
  }
  function setup() {
    enhanceReading()
    buildLessonSections()
    var headings = Array.from(document.querySelectorAll('h2, h3'))
    var used = new Set(
      Array.from(document.querySelectorAll('[id]')).map(function (node) {
        return node.id
      })
    )
    var sections = headings.map(function (node, index) {
      var title = (node.textContent || '').replace(/\\s+/g, ' ').trim()
      if (!title) return null
      var headingId = node.id
      if (
        !headingId ||
        headings.some(function (other) {
          return other !== node && other.id === headingId
        })
      ) {
        headingId = 'solver-answer-' + (index + 1)
        while (used.has(headingId)) headingId += '-next'
        node.id = headingId
        used.add(headingId)
      }
      return { id: headingId, title: title, level: node.tagName === 'H3' ? 3 : 2 }
    }).filter(Boolean)
    send('solver-html-sections', { sections: sections })
    window.addEventListener('message', function (event) {
      var data = event.data
      if (
        event.source !== parent ||
        data?.type !== 'solver-html-navigate' ||
        data.id !== id ||
        typeof data.headingId !== 'string'
      ) return
      var heading = document.getElementById(data.headingId)
      if (heading) {
        send('solver-html-scroll-target', {
          top: Math.max(0, heading.getBoundingClientRect().top + window.scrollY)
        })
      }
    })
    function post() {
      var height = Math.ceil(document.documentElement.getBoundingClientRect().height)
      send('solver-html-height', { height: height })
    }
    if (window.ResizeObserver) new ResizeObserver(post).observe(document.documentElement)
    window.addEventListener('load', post)
    window.addEventListener('resize', post)
    post()
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setup, { once: true })
  } else {
    setup()
  }
})()
`

const solverHtmlThemeStyle = (theme: 'dark' | 'light') => `
:root,:root[data-theme]{${solverHtmlThemes[theme]};--type-body-size:1.0625rem;--type-heading-size:1.125rem;--type-title-size:1.3125rem;--type-display-size:1.75rem}
html,body{height:auto!important;min-height:0!important;overflow:hidden!important;background:transparent!important}
body{margin:0;color:var(--fg);font-family:'Be Vietnam Pro','Segoe UI',system-ui,sans-serif;font-size:var(--type-body-size);line-height:1.72;-webkit-font-smoothing:antialiased}
main{width:100%!important;max-width:none!important;box-sizing:border-box;padding:24px clamp(18px,2.4vw,32px) 28px!important}
h1{font-size:var(--type-display-size);font-weight:600;letter-spacing:-0.025em;line-height:1.3;margin:0 0 18px;color:var(--fg)}
h2{font-size:var(--type-title-size);font-weight:600;letter-spacing:-0.02em;line-height:1.35;margin:0 0 12px;color:var(--fg)}
h3{font-size:var(--type-heading-size);font-weight:600;line-height:1.4;margin:22px 0 8px;color:var(--fg)}
p,li{width:100%;max-width:none;line-height:1.72;color:var(--fg);text-align:left}
p{margin:0 0 12px}
ul,ol{margin:8px 0 14px;padding-left:22px;display:grid;gap:8px}
li::marker{color:var(--mut)}
strong{font-weight:600;color:var(--fg)}
.solver-lesson-section{width:100%;box-sizing:border-box;padding-top:24px;margin-top:24px;border-top:1px solid var(--line)}
.solver-lesson-section.is-first{padding-top:0;margin-top:0;border-top:0}
.solver-lesson-section > :last-child{margin-bottom:0}
.scroll,.solver-table-wrap{max-width:100%;overflow-x:auto;margin:14px 0 16px;border:1px solid var(--line);border-radius:12px}
table{width:100%;border-collapse:collapse;font-family:'Be Vietnam Pro','Segoe UI',sans-serif;font-size:.975rem;line-height:1.55}
th,td{padding:11px 14px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;overflow-wrap:anywhere}
tbody tr:last-child td{border-bottom:0}
thead th{font-weight:600;color:var(--mut);background:var(--card);font-size:.875rem}
tbody tr:nth-child(even){background:color-mix(in srgb,var(--card) 55%,transparent)}
.solver-formula-block,.formula-block,.math-block,[data-formula]{display:block;max-width:100%;margin:16px 0;padding:14px 18px;border:1px solid var(--line);border-radius:12px;background:var(--card);font-family:'IBM Plex Mono',ui-monospace,Consolas,monospace;font-size:1rem;line-height:1.6;text-align:center;overflow-x:auto;white-space:nowrap;color:var(--fg)}
code,pre,kbd,samp{font-family:'IBM Plex Mono',ui-monospace,Consolas,monospace}
p code,li code,td code{padding:2px 6px;border:1px solid var(--line);border-radius:6px;background:var(--card);font-size:.88em}
blockquote{margin:14px 0;padding:12px 16px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--mut)}
@media(max-width:700px){:root,:root[data-theme]{--type-body-size:1rem;--type-title-size:1.2rem;--type-heading-size:1.0625rem;--type-display-size:1.5rem}main{padding:18px 16px 22px!important}table{font-size:.9rem}th,td{padding:9px 10px}}
`

// Lọc HTML không tin cậy bằng DOMParser, chèn CSP nonce không dùng unsafe-inline,
// rồi áp dụng biến màu theo theme của website.
function createSolverHtmlPreview(
  html: string,
  theme: 'dark' | 'light',
  frameId: string,
) {
  const nonce = generatePreviewNonce()
  const doc = new DOMParser().parseFromString(html, 'text/html')

  doc
    .querySelectorAll('script, base, form, iframe, meta[http-equiv="refresh" i], meta[http-equiv="content-security-policy" i]')
    .forEach((node) => node.remove())

  doc.querySelectorAll('*').forEach((element) => {
    for (const attr of Array.from(element.attributes)) {
      const name = attr.name.toLowerCase()
      const value = attr.value.trim()
      if (name.startsWith('on')) {
        element.removeAttribute(attr.name)
        continue
      }
      if (name === 'src' || name === 'href') {
        const lower = value.toLowerCase()
        const isSafeHref = name === 'href' && lower.startsWith('#')
        const isSafeSrc = name === 'src' && lower.startsWith('data:')
        if (!isSafeHref && !isSafeSrc) {
          element.removeAttribute(attr.name)
        }
      }
    }
  })

  if (!doc.head) {
    const head = doc.createElement('head')
    doc.documentElement.prepend(head)
  }
  if (!doc.body) {
    const body = doc.createElement('body')
    doc.documentElement.append(body)
  }

  const cspMeta = doc.createElement('meta')
  cspMeta.setAttribute('http-equiv', 'Content-Security-Policy')
  cspMeta.setAttribute('content', buildSolverHtmlPreviewCsp(nonce))
  doc.head.prepend(cspMeta)

  const styleEl = doc.createElement('style')
  styleEl.textContent = solverHtmlThemeStyle(theme)
  doc.head.append(styleEl)

  const scriptEl = doc.createElement('script')
  scriptEl.setAttribute('nonce', nonce)
  scriptEl.textContent = solverHtmlResizeScriptBody(frameId)
  doc.body.append(scriptEl)

  return `<!doctype html>\n${doc.documentElement.outerHTML}`
}

function SolverHtmlAnswer({
  html,
  theme,
}: {
  html: string
  theme: 'dark' | 'light'
}) {
  const frameId = useId()
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(240)
  const [sections, setSections] = useState<SolverHtmlTocItem[]>([])
  const [activeSection, setActiveSection] = useState('')
  const previewDocument = useMemo(
    () => createSolverHtmlPreview(html, theme, frameId),
    [html, theme, frameId],
  )

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: unknown
        id?: unknown
        height?: unknown
        sections?: unknown
        top?: unknown
      }
      if (
        event.source !== frameRef.current?.contentWindow ||
        data?.id !== frameId
      ) {
        return
      }

      if (
        data.type === 'solver-html-height' &&
        typeof data.height === 'number' &&
        Number.isFinite(data.height)
      ) {
        setHeight(Math.min(Math.max(Math.ceil(data.height), 120), 20000))
        return
      }

      if (data.type === 'solver-html-sections' && Array.isArray(data.sections)) {
        const nextSections = data.sections.filter(
          (section): section is SolverHtmlTocItem => {
            if (typeof section !== 'object' || section === null) return false
            const item = section as Partial<SolverHtmlTocItem>
            return (
              typeof item.id === 'string' &&
              typeof item.title === 'string' &&
              (item.level === 2 || item.level === 3)
            )
          },
        )
        setSections(nextSections)
        setActiveSection('')
        return
      }

      if (data.type === 'solver-html-scroll-target' && typeof data.top === 'number') {
        const frame = frameRef.current
        if (!frame || !Number.isFinite(data.top)) return
        const scrollContainer = document.querySelector<HTMLElement>('.main-scroll')
        const frameTop = frame.getBoundingClientRect().top
        const prefersReducedMotion = window.matchMedia(
          '(prefers-reduced-motion: reduce)',
        ).matches
        if (scrollContainer) {
          scrollContainer.scrollTo({
            top:
              scrollContainer.scrollTop +
              frameTop -
              scrollContainer.getBoundingClientRect().top +
              data.top -
              20,
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
          })
        } else {
          window.scrollTo({
            top: window.scrollY + frameTop + data.top - 20,
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
          })
        }
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [frameId])

  return (
    <section
      className={`solver-html-answer${sections.length > 0 ? ' solver-html-answer--indexed' : ''}`}
      aria-label="Lời giải"
    >
      {sections.length > 0 && (
        <nav className="solver-answer-toc" aria-label="Mục lục lời giải">
          <h3>Mục lục</h3>
          <ol>
            {sections.map((section) => (
              <li key={section.id} className={section.level === 3 ? 'is-nested' : undefined}>
                <button
                  type="button"
                  aria-current={activeSection === section.id ? 'location' : undefined}
                  onClick={() => {
                    setActiveSection(section.id)
                    frameRef.current?.contentWindow?.postMessage(
                      {
                        type: 'solver-html-navigate',
                        id: frameId,
                        headingId: section.id,
                      },
                      '*',
                    )
                  }}
                >
                  {section.title}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <iframe
        ref={frameRef}
        title="Lời giải"
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        scrolling="no"
        style={{ height }}
        srcDoc={previewDocument}
      />
    </section>
  )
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

function clampTimeLimit(raw: string | number) {
  const num = Number(raw)
  if (!Number.isFinite(num)) return 1
  return Math.min(60, Math.max(1, Math.round(num)))
}

function clampMemoryLimit(raw: string | number) {
  const num = Number(raw)
  if (!Number.isFinite(num)) return 256
  return Math.min(4096, Math.max(16, Math.round(num)))
}

function fallbackCopyText(text: string): boolean {
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.left = '-9999px'
    textarea.style.top = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    textarea.remove()
    return ok
  } catch {
    return false
  }
}

function SolverPage({ theme, isActive = true }: SolverPageProps) {
  const [statement, setStatement] = useState('')
  const [problemAttachment, setProblemAttachment] = useState<{
    file: File
    previewUrl: string | null
  } | null>(null)
  const [attachmentError, setAttachmentError] = useState('')
  const attachmentPreviewUrlRef = useRef<string | null>(null)
  const [language, setLanguage] = useState<SolverLanguage>('cpp17')
  const [timeLimit, setTimeLimit] = useState(1)
  const [timeLimitDraft, setTimeLimitDraft] = useState('1')
  const [memoryLimit, setMemoryLimit] = useState(256)
  const [memoryLimitDraft, setMemoryLimitDraft] = useState('256')
  const [isRunning, setIsRunning] = useState(false)
  const [hasStarted, setHasStarted] = useState(false)
  const [stageStatuses, setStageStatuses] = useState<StageStatus[]>(
    () => stages.map(() => 'pending'),
  )
  const [completedStage, setCompletedStage] = useState(-1)
  const [result, setResult] = useState<SolverResult | null>(null)
  const [solutionLanguage, setSolutionLanguage] = useState<SolverLanguage | null>(null)
  const [solutionLimits, setSolutionLimits] = useState<{
    timeLimit: number
    memoryLimit: number
  } | null>(null)
  const [pdfPreview, setPdfPreview] = useState<'result' | null>(null)
  const [explainerPreviewId, setExplainerPreviewId] = useState('')
  const [explainerOpen, setExplainerOpen] = useState(false)
  const [isCreatingExplainer, setIsCreatingExplainer] = useState(false)
  const [explainerError, setExplainerError] = useState('')
  const [clarificationQuestions, setClarificationQuestions] = useState<string[]>([])
  const [clarificationDrafts, setClarificationDrafts] = useState<string[]>([])
  const [answeredClarifications, setAnsweredClarifications] = useState<
    SolverClarification[]
  >([])
  const [clarificationError, setClarificationError] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [stopped, setStopped] = useState(false)
  const [unlockedHintCount, setUnlockedHintCount] = useState(0)
  const [solutionUnlocked, setSolutionUnlocked] = useState(false)
  const [inputCollapsed, setInputCollapsed] = useState(false)
  const [solverSessionKey, setSolverSessionKey] = useState(0)
  const [actionMessage, setActionMessage] = useState('')
  const [actionIsError, setActionIsError] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [chatExpanded, setChatExpanded] = useState(false)
  const [chatWidth, setChatWidth] = useState(() => {
    try {
      const savedWidth = window.localStorage.getItem('solver-chat-width')
      const storedWidth = savedWidth ? Number(savedWidth) : Number.NaN
      return Number.isFinite(storedWidth)
        ? Math.min(640, Math.max(340, storedWidth))
        : 420
    } catch {
      return 420
    }
  })
  const chatWidthRef = useRef(chatWidth)
  const lastSavedChatWidthRef = useRef(chatWidth)
  const [mobileTab, setMobileTab] = useState<'solution' | 'chat'>('solution')
  const chatButtonRef = useRef<HTMLButtonElement>(null)
  const activeHintRef = useRef<HTMLElement | null>(null)
  const unlockedSolutionRef = useRef<HTMLDivElement | null>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const explainerControllerRef = useRef<AbortController | null>(null)

  const runProblem = useCallback(async (
    nextStatement: string,
    attachment: File | null = problemAttachment?.file ?? null,
    clarifications: SolverClarification[] = [],
  ) => {
    if (controllerRef.current) return
    if (attachmentError && attachment) {
      setErrorMessage(attachmentError)
      return
    }
    if (!nextStatement.trim() && !attachment) {
      setErrorMessage('Hãy nhập đề bài hoặc đính kèm một tệp trước khi bắt đầu.')
      return
    }
    const normalizedTimeLimit = clampTimeLimit(timeLimitDraft)
    const normalizedMemoryLimit = clampMemoryLimit(memoryLimitDraft)
    setTimeLimit(normalizedTimeLimit)
    setTimeLimitDraft(String(normalizedTimeLimit))
    setMemoryLimit(normalizedMemoryLimit)
    setMemoryLimitDraft(String(normalizedMemoryLimit))

    const controller = new AbortController()
    controllerRef.current = controller
    setStatement(nextStatement)
    setIsRunning(true)
    setHasStarted(true)
    setStageStatuses(['active'])
    setCompletedStage(-1)
    setResult(null)
    setSolutionLanguage(null)
    setUnlockedHintCount(0)
    setSolutionUnlocked(false)
    setInputCollapsed(false)
    explainerControllerRef.current?.abort()
    explainerControllerRef.current = null
    setExplainerPreviewId('')
    setExplainerOpen(false)
    setIsCreatingExplainer(false)
    setExplainerError('')
    setSolutionLimits(null)
    if (clarifications.length === 0) {
      setClarificationQuestions([])
      setClarificationDrafts([])
      setAnsweredClarifications([])
    }
    setClarificationError('')
    setErrorMessage('')
    setStopped(false)
    setActionMessage('')
    setActionIsError(false)

    try {
      const response = await api.solveProblem(
        {
          statement: nextStatement,
          language,
          timeLimit: normalizedTimeLimit,
          memoryLimit: normalizedMemoryLimit,
          ...(clarifications.length > 0 ? { clarifications } : {}),
        },
        controller.signal,
        attachment,
      )

      if (response.kind === 'clarification') {
        setResult(null)
        setSolutionLanguage(null)
        setUnlockedHintCount(0)
        setSolutionUnlocked(false)
        setInputCollapsed(false)
        setStageStatuses(stages.map(() => 'pending'))
        setAnsweredClarifications(clarifications)
        setClarificationQuestions(response.questions)
        setClarificationDrafts(response.questions.map(() => ''))
        setClarificationError('')
      } else {
        setResult(response.result)
        setSolutionLanguage(language)
        setSolutionLimits({
          timeLimit: normalizedTimeLimit,
          memoryLimit: normalizedMemoryLimit,
        })
        setUnlockedHintCount(response.result.hints?.length ? 1 : 0)
        setSolutionUnlocked(!response.result.hints?.length)
        setInputCollapsed(true)
        setSolverSessionKey((current) => current + 1)
        setClarificationQuestions([])
        setClarificationDrafts([])
        setAnsweredClarifications([])
        setCompletedStage(0)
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
  }, [attachmentError, language, memoryLimitDraft, problemAttachment, timeLimitDraft])

  const submitClarification = useCallback(() => {
    const newAnswers = clarificationQuestions.map((question, index) => ({
      question,
      answer: (clarificationDrafts[index] ?? '').trim(),
    }))
    if (newAnswers.some(({ answer }) => answer.length === 0)) {
      setClarificationError('Hãy trả lời từng câu hỏi trước khi tiếp tục.')
      return
    }

    setClarificationError('')
    void runProblem(statement, problemAttachment?.file ?? null, [
      ...answeredClarifications,
      ...newAnswers,
    ])
  }, [
    answeredClarifications,
    clarificationDrafts,
    clarificationQuestions,
    problemAttachment,
    runProblem,
    statement,
  ])

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (!isActive || pdfPreview) return
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        const target = event.target instanceof Element ? event.target : null
        if (target?.closest('#solver-chat-panel, .monaco-editor')) return
        event.preventDefault()
        if (clarificationQuestions.length > 0) submitClarification()
        else void runProblem(statement)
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
  }, [chatOpen, clarificationQuestions.length, isActive, pdfPreview, runProblem, statement, submitClarification])

  useEffect(() => {
    chatWidthRef.current = chatWidth
  }, [chatWidth])

  useEffect(() => {
    const commitWidth = () => {
      const nextWidth = chatWidthRef.current
      if (nextWidth === lastSavedChatWidthRef.current) return
      lastSavedChatWidthRef.current = nextWidth
      try {
        window.localStorage.setItem('solver-chat-width', String(nextWidth))
      } catch {
        // Ignore storage quota/privacy mode errors
      }
    }
    window.addEventListener('pointerup', commitWidth)
    window.addEventListener('keyup', commitWidth)
    return () => {
      window.removeEventListener('pointerup', commitWidth)
      window.removeEventListener('keyup', commitWidth)
      commitWidth()
    }
  }, [])

  useEffect(
    () => () => {
      controllerRef.current?.abort()
      explainerControllerRef.current?.abort()
      explainerControllerRef.current = null
      if (attachmentPreviewUrlRef.current) {
        URL.revokeObjectURL(attachmentPreviewUrlRef.current)
      }
    },
    [],
  )

  const changeProblemAttachment = (rawFile: File | null) => {
    if (!rawFile) return
    const file = normalizePastedAttachmentFile(rawFile)
    const fileName = file.name.toLowerCase()
    const sizeError = validateProblemAttachmentSize(file)
    if (sizeError) {
      setAttachmentError(sizeError)
      return
    }
    const isSupported = /\.(png|jpe?g|webp|gif|pdf|doc|docx)$/i.test(fileName)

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
      /\.(png|jpe?g|webp|gif)$/i.test(fileName)
        ? URL.createObjectURL(file)
        : null
    attachmentPreviewUrlRef.current = previewUrl
    setAttachmentError('')
    setProblemAttachment({ file, previewUrl })
    setClarificationQuestions([])
    setClarificationDrafts([])
    setAnsweredClarifications([])
    setClarificationError('')
  }

  const stopProblem = () => controllerRef.current?.abort()
  const activeSolutionLanguage = solutionLanguage ?? language

  const createExplainer = useCallback(async () => {
    if (!result) return
    const code = result.code[activeSolutionLanguage]?.trim()
    if (!code) {
      setExplainerError('Không có code hợp lệ cho ngôn ngữ đang chọn để tạo mô phỏng.')
      return
    }

    explainerControllerRef.current?.abort()
    const controller = new AbortController()
    explainerControllerRef.current = controller
    setExplainerOpen(true)
    setIsCreatingExplainer(true)
    setExplainerPreviewId('')
    setExplainerError('')
    try {
      const clampedStatement = (result.problemStatement || statement).slice(0, 12_000)
      const clampedConstraints = result.constraints.map((constraint) => ({
        label: constraint.label.slice(0, 120),
        value: constraint.value.slice(0, 500),
      }))
      const { previewId } = await api.generateSolverExplainer(
        {
          problemStatement: clampedStatement,
          idea: solverHtmlToText(result.html, 14000),
          code,
          examples: result.examples.map(({ input, expected }) => ({ input, expected })),
          constraints: clampedConstraints,
        },
        controller.signal,
      )
      if (!controller.signal.aborted) setExplainerPreviewId(previewId)
    } catch (error) {
      if (!controller.signal.aborted) {
        setExplainerError(
          error instanceof Error
            ? `Không thể tạo mô phỏng: ${error.message}`
            : 'Không thể tạo mô phỏng lúc này. Hãy thử lại.',
        )
      }
    } finally {
      if (explainerControllerRef.current === controller) {
        explainerControllerRef.current = null
        setIsCreatingExplainer(false)
      }
    }
  }, [activeSolutionLanguage, result, statement])

  const copyCode = async (code: string, label: string) => {
    try {
      await navigator.clipboard.writeText(code)
      setActionIsError(false)
      setActionMessage(`Đã sao chép ${label} vào bộ nhớ tạm.`)
    } catch {
      if (fallbackCopyText(code)) {
        setActionIsError(false)
        setActionMessage(`Đã sao chép ${label} vào bộ nhớ tạm.`)
      } else {
        setActionIsError(true)
        setActionMessage('Không thể sao chép tự động. Hãy chọn và sao chép code trong khung.')
      }
    }
  }

  const downloadCode = (code: string, baseName: string) => {
    if (!result) return
    const extension = getFileExtension(activeSolutionLanguage)
    const url = URL.createObjectURL(
      new Blob([code], { type: 'text/plain;charset=utf-8' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = `${baseName}.${extension}`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  const problemTitle =
    statement.match(/^\s*#\s+(.+)$/m)?.[1]?.trim() ?? ''
  const suggestedProjectName =
    problemTitle ||
    statement.trim().split(/\r?\n/).find((line) => line.trim())?.replace(/^#+\s*/, '').slice(0, 80) ||
    problemAttachment?.file.name ||
    'Lời giải mới'
  const hasCompleteResult =
    Boolean(result?.html) && !isRunning && completedStage === stages.length - 1
  const hints = useMemo(() => result?.hints ?? [], [result?.hints])
  const totalHints = hints.length
  const visibleHintsCount =
    totalHints > 0 ? Math.min(Math.max(unlockedHintCount, 1), totalHints) : 0
  const allHintsUnlocked = totalHints === 0 || visibleHintsCount >= totalHints
  const canViewFullSolution = hasCompleteResult && allHintsUnlocked && solutionUnlocked
  const remainingHints = Math.max(0, totalHints - visibleHintsCount)
  const coachIntro =
    result?.coachIntro?.trim() ||
    'Mình đã đọc xong đề rồi. Bài này rất đáng để bạn tự nghĩ từng bước — mình sẽ đưa lần lượt từng gợi ý nhỏ, mở hết là mình gửi trọn bài giải đầy đủ cho bạn đối chiếu nhé.'

  const scrollTargetIntoView = (element: HTMLElement | null) => {
    if (!element) return
    const prefersReducedMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches
    element.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'nearest',
    })
  }

  const revealNextHint = () => {
    if (visibleHintsCount >= totalHints) return
    setUnlockedHintCount(visibleHintsCount + 1)
    window.requestAnimationFrame(() => {
      scrollTargetIntoView(activeHintRef.current)
    })
  }

  const unlockFullSolution = () => {
    if (!allHintsUnlocked) return
    setSolutionUnlocked(true)
    window.requestAnimationFrame(() => {
      scrollTargetIntoView(unlockedSolutionRef.current)
    })
  }

  const openStepChat = () => {
    setChatOpen(true)
    setMobileTab('chat')
  }

  const chatContext = useMemo(() => {
    const baseStatement = result?.problemStatement || statement
    const clampContext = (value: string) =>
      value.length > 30_000 ? `${value.slice(0, 29_999)}…` : value
    if (!result) return clampContext(`Đề bài:\n${baseStatement}`)
    if (!canViewFullSolution) {
      const openedHintsText = hints
        .slice(0, visibleHintsCount)
        .map(
          (hint) =>
            `Gợi ý ${hint.step} (${hint.title}): ${hint.content}${hint.question ? `\nCâu hỏi gợi mở: ${hint.question}` : ''}`,
        )
        .join('\n\n')
      return clampContext(
        [
          `TRẠNG THÁI: HINT_LOCKED (Người học mới mở đến Gợi ý ${visibleHintsCount}/${totalHints} và CHƯA mở lời giải đầy đủ. CHỈ giải đáp trong phạm vi đề bài và các gợi ý đã mở bên dưới; TUYỆT ĐỐI không tiết lộ các gợi ý còn khóa, thuật toán hoàn chỉnh hay code lời giải đầy đủ.)`,
          `Đề bài:\n${baseStatement}`,
          openedHintsText ? `Các gợi ý đã mở:\n${openedHintsText}` : '',
        ]
          .filter(Boolean)
          .join('\n\n'),
      )
    }
    return clampContext(
      [
        `Đề bài:\n${baseStatement}`,
        `Lời giải (trích từ trang HTML):\n${solverHtmlToText(result.html)}\nĐộ phức tạp: ${result.complexity.time}, bộ nhớ ${result.complexity.memory}\nCode (${getLanguageLabel(activeSolutionLanguage)}):\n${result.code[activeSolutionLanguage]}`,
      ]
        .filter(Boolean)
        .join('\n\n'),
    )
  }, [activeSolutionLanguage, canViewFullSolution, hints, result, statement, totalHints, visibleHintsCount])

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
          Gợi ý &amp; Lời giải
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
          Hỏi trợ lý
        </button>
      </div>
      <div className="solver-page">
      <header className="solver-heading solver-heading--with-progress">
        <h1>Giải bài</h1>
        {hasCompleteResult && totalHints > 0 && (
          <span
            className={`solver-progress-pill ${canViewFullSolution ? 'is-unlocked' : ''}`}
            aria-live="polite"
          >
            {canViewFullSolution
              ? `Đã mở đủ ${totalHints} / ${totalHints} gợi ý · Đã mở lời giải`
              : `Tiến độ gợi ý: ${visibleHintsCount} / ${totalHints}`}
          </span>
        )}
      </header>

      {hasCompleteResult && inputCollapsed ? (
        <section className="solver-problem-bar" aria-label="Đề bài đang giải">
          <div className="solver-problem-bar-meta">
            <span className="solver-problem-bar-title" title={suggestedProjectName}>
              {suggestedProjectName}
            </span>
            <span className="solver-problem-bar-tag">{getLanguageLabel(activeSolutionLanguage)}</span>
            <span className="solver-problem-bar-tag">
              {solutionLimits?.timeLimit ?? timeLimit}s · {solutionLimits?.memoryLimit ?? memoryLimit}MB
            </span>
          </div>
          <button
            type="button"
            className="solver-button solver-button--secondary solver-problem-bar-toggle"
            onClick={() => setInputCollapsed(false)}
          >
            Xem / sửa đề bài
            <ChevronDown size={15} aria-hidden="true" />
          </button>
        </section>
      ) : (
      <section className="work-section statement-section solver-input-panel" aria-labelledby="solver-input-title">
        <div className="section-heading solver-input-heading">
          <div>
            <h2 id="solver-input-title">Đề bài</h2>
          </div>
          {hasCompleteResult && (
            <button
              type="button"
              className="solver-button solver-button--secondary"
              onClick={() => setInputCollapsed(true)}
            >
              Thu gọn đề bài
              <ChevronUp size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="statement-attachment-row">
          <label className="button button--secondary statement-attachment-upload" htmlFor="solver-problem-attachment">
            <Paperclip size={16} aria-hidden="true" />
            {problemAttachment ? 'Đổi tệp đề bài' : 'Đính kèm tệp đề bài'}
            <input
              id="solver-problem-attachment"
              className="statement-file-input"
              type="file"
              disabled={isRunning}
              accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.doc,.docx,image/png,image/jpeg,image/webp,image/gif,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              aria-label="Chọn tệp đề bài"
              onChange={(event) => {
                changeProblemAttachment(event.currentTarget.files?.[0] ?? null)
                event.currentTarget.value = ''
              }}
            />
          </label>
          <p className="statement-attachment-hint">
            PNG/JPG/WEBP/GIF · PDF/DOC/DOCX · tối đa 8 MB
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
              </div>
            </div>
            <button
              type="button"
              className="button button--secondary statement-attachment-remove"
              disabled={isRunning}
              aria-label={`Xóa tệp ${problemAttachment.file.name}`}
              onClick={() => {
                if (attachmentPreviewUrlRef.current) {
                  URL.revokeObjectURL(attachmentPreviewUrlRef.current)
                  attachmentPreviewUrlRef.current = null
                }
                setProblemAttachment(null)
                setAttachmentError('')
                setClarificationQuestions([])
                setClarificationDrafts([])
                setAnsweredClarifications([])
                setClarificationError('')
              }}
            >
              <X size={15} aria-hidden="true" />
              Xóa tệp
            </button>
          </div>
        )}

        {attachmentError && (
          <div className="statement-attachment-error" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span>{attachmentError}</span>
            <button
              type="button"
              className="solver-button solver-button--secondary"
              aria-label="Đóng thông báo lỗi tệp đính kèm"
              onClick={() => setAttachmentError('')}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        <label className="sr-only" htmlFor="solver-statement">
          Nội dung đề bài
        </label>
        <textarea
          id="solver-statement"
          className="statement-input solver-statement-input"
          value={statement}
          disabled={isRunning}
          onChange={(event) => {
            setStatement(event.target.value)
            if (attachmentError) setAttachmentError('')
            setClarificationQuestions([])
            setClarificationDrafts([])
            setAnsweredClarifications([])
            setClarificationError('')
          }}
          onPaste={(event) => {
            if (event.clipboardData.getData('text/plain').trim()) return
            const imageItem = Array.from(event.clipboardData.items).find((item) =>
              item.type.startsWith('image/'),
            )
            const imageFile = imageItem?.getAsFile()
            if (imageFile) {
              event.preventDefault()
              changeProblemAttachment(imageFile)
            }
          }}
          placeholder="Nhập hoặc dán nội dung đề bài tại đây..."
          spellCheck={false}
        />

        <div className="field-footer">
          <span>{statement.length.toLocaleString('vi-VN')} ký tự</span>
          {!statement.trim() && !problemAttachment && (
            <span className="solver-input-guidance">Nhập đề bài hoặc đính kèm tệp</span>
          )}
        </div>

        <div className="solver-controls">
          <fieldset className="solver-language">
            <legend>Ngôn ngữ code lời giải</legend>
            <div role="group" aria-label="Ngôn ngữ code lời giải">
              <button
                type="button"
                aria-pressed={language === 'cpp17'}
                disabled={isRunning}
                className={language === 'cpp17' ? 'is-selected' : ''}
                onClick={() => setLanguage('cpp17')}
              >
                C++17
              </button>
              <button
                type="button"
                aria-pressed={language === 'python'}
                disabled={isRunning}
                className={language === 'python' ? 'is-selected' : ''}
                onClick={() => setLanguage('python')}
              >
                Python
              </button>
              <button
                type="button"
                aria-pressed={language === 'pascal'}
                disabled={isRunning}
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
                value={timeLimitDraft}
                disabled={isRunning}
                onChange={(event) => setTimeLimitDraft(event.target.value)}
                onBlur={() => {
                  const clamped = clampTimeLimit(timeLimitDraft)
                  setTimeLimit(clamped)
                  setTimeLimitDraft(String(clamped))
                }}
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
                value={memoryLimitDraft}
                disabled={isRunning}
                onChange={(event) => setMemoryLimitDraft(event.target.value)}
                onBlur={() => {
                  const clamped = clampMemoryLimit(memoryLimitDraft)
                  setMemoryLimit(clamped)
                  setMemoryLimitDraft(String(clamped))
                }}
              />
              <span>MB</span>
            </span>
          </label>

          <div className="solver-primary-actions">
            <button
              type="button"
              className="solver-button solver-button--primary"
              onClick={() => void runProblem(statement)}
              disabled={
                isRunning ||
                (!statement.trim() && !problemAttachment) ||
                Boolean(attachmentError && problemAttachment)
              }
            >
              {isRunning ? (
                <LoaderCircle size={17} className="solver-spin" aria-hidden="true" />
              ) : (
                <Sparkles size={17} aria-hidden="true" />
              )}
              {isRunning ? 'Đang chuẩn bị gợi ý…' : 'Bắt đầu giải cùng trợ lý'}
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
      )}

      {(result || errorMessage || stopped || clarificationQuestions.length > 0) && <section
        className="solver-results"
        aria-labelledby={result ? 'solver-results-title' : undefined}
        aria-label={result ? undefined : 'Trạng thái giải bài'}
      >
        {errorMessage && (
          <div className="solver-error" role="alert">
            <AlertCircle size={20} aria-hidden="true" />
            <div>
              <strong>Không thể tạo gợi ý và lời giải</strong>
              <p>{errorMessage}</p>
            </div>
            <button
              type="button"
              className="solver-button solver-button--secondary"
              onClick={() => {
                if (clarificationQuestions.length > 0) submitClarification()
                else void runProblem(statement)
              }}
              disabled={
                isRunning ||
                (!statement.trim() && !problemAttachment) ||
                Boolean(attachmentError && problemAttachment)
              }
            >
              <RotateCcw size={15} aria-hidden="true" />
              Thử lại
            </button>
          </div>
        )}

        {stopped && (
          <p className="solver-stopped" role="status">
            Mình đã dừng lại theo yêu cầu của bạn. Đề bài vẫn được giữ nguyên, bạn có thể bấm chạy lại bất cứ lúc nào nhé.
          </p>
        )}

        {clarificationQuestions.length > 0 && (
          <section className="solver-clarification" aria-labelledby="solver-clarification-title">
            <div className="solver-clarification-title">
              <HelpCircle size={20} aria-hidden="true" />
              <h3 id="solver-clarification-title">Mình cần xác nhận vài ý trước khi bắt đầu</h3>
            </div>
            <p>Bạn trả lời ngắn mấy câu dưới đây để mình bám đúng đề nhé, không cần nhập lại đề bài đâu.</p>
            <form
              className="solver-clarification-form"
              onSubmit={(event) => {
                event.preventDefault()
                submitClarification()
              }}
            >
              <div className="solver-clarification-fields">
                {clarificationQuestions.map((question, index) => {
                  const fieldId = `solver-clarification-answer-${index}`
                  return (
                    <div className="solver-clarification-field" key={`${index}-${question}`}>
                      <label htmlFor={fieldId}>
                        <SolverInlineMarkdown value={question} />
                      </label>
                      <textarea
                        id={fieldId}
                        rows={3}
                        maxLength={2000}
                        required
                        disabled={isRunning}
                        value={clarificationDrafts[index] ?? ''}
                        aria-invalid={Boolean(clarificationError && !(clarificationDrafts[index] ?? '').trim())}
                        onChange={(event) => {
                          const answer = event.target.value
                          setClarificationDrafts((current) =>
                            current.map((draft, draftIndex) =>
                              draftIndex === index ? answer : draft,
                            ),
                          )
                          setClarificationError('')
                        }}
                        placeholder="Nhập câu trả lời của bạn…"
                      />
                    </div>
                  )
                })}
              </div>
              {clarificationError && (
                <p className="solver-clarification-error" role="alert">
                  {clarificationError}
                </p>
              )}
              <div className="solver-clarification-actions">
                <p>
                  Đề bài và tệp đính kèm hiện tại sẽ được gửi cùng câu trả lời của bạn.
                </p>
                <button
                  type="submit"
                  className="solver-button solver-button--primary"
                  disabled={isRunning}
                >
                  {isRunning ? (
                    <LoaderCircle size={16} className="solver-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles size={16} aria-hidden="true" />
                  )}
                  {isRunning ? 'Đang tiếp tục…' : 'Gửi câu trả lời'}
                </button>
              </div>
            </form>
          </section>
        )}

        {result && !result.html && (
          <p className="solver-html-missing" role="alert">
            Backend chưa trả về HTML cho lời giải chính. Hãy khởi động lại hoặc
            triển khai backend mới rồi tạo lời giải lại.
          </p>
        )}

        {hasCompleteResult && result && totalHints > 0 && (
          <section className="solver-coach-section" aria-labelledby="solver-results-title">
            <h2 id="solver-results-title" className="sr-only">
              Trục gợi ý từng bước cùng trợ lý
            </h2>

            <div className="solver-coach-intro">
              <span className="solver-coach-avatar" aria-hidden="true">
                <MessageCircle size={16} />
              </span>
              <p>
                <SolverInlineMarkdown value={coachIntro} />
              </p>
            </div>

            <ol className="solver-hint-track" aria-label="Các bước gợi ý tuần tự">
              {hints.map((hint) => {
                const isUnlocked = hint.step <= visibleHintsCount
                const isCurrent =
                  hint.step === visibleHintsCount && !canViewFullSolution
                const isCompleted =
                  hint.step < visibleHintsCount || canViewFullSolution

                if (!isUnlocked) {
                  return (
                    <li
                      key={hint.step}
                      className="solver-hint-step solver-hint-step--locked"
                    >
                      <div className="solver-hint-rail" aria-hidden="true">
                        <span className="solver-hint-node solver-hint-node--locked">
                          {hint.step}
                        </span>
                        <span className="solver-hint-line" />
                      </div>
                      <div className="solver-hint-locked-row">
                        <span className="solver-hint-locked-label">
                          <Lock size={14} aria-hidden="true" />
                          <strong>Gợi ý {hint.step}</strong>
                          <span>· Đang khóa</span>
                        </span>
                        <span className="solver-hint-locked-meta">
                          {hint.step === visibleHintsCount + 1
                            ? `Bấm tạo gợi ý ${hint.step} để xem`
                            : `Mở sau gợi ý ${hint.step - 1}`}
                        </span>
                      </div>
                    </li>
                  )
                }

                return (
                  <li
                    key={hint.step}
                    className={`solver-hint-step ${isCurrent ? 'solver-hint-step--active' : 'solver-hint-step--done'}`}
                  >
                    <div className="solver-hint-rail" aria-hidden="true">
                      <span
                        className={`solver-hint-node ${
                          isCompleted
                            ? 'solver-hint-node--done'
                            : 'solver-hint-node--active'
                        }`}
                      >
                        {isCompleted ? <Check size={14} strokeWidth={2.4} /> : hint.step}
                      </span>
                      <span
                        className={`solver-hint-line ${isCompleted ? 'is-done' : ''}`}
                      />
                    </div>
                    <article
                      ref={isCurrent ? activeHintRef : undefined}
                      className={`solver-hint-card ${isCurrent ? 'is-active' : ''}`}
                    >
                      <div className="solver-hint-card-head">
                        <h3>
                          Gợi ý {hint.step} · {hint.title}
                        </h3>
                        <span
                          className={`solver-hint-status ${isCurrent ? 'is-current' : 'is-done'}`}
                        >
                          {isCurrent
                            ? `Đang xem · ${hint.step}/${totalHints}`
                            : `Đã mở · ${hint.step}/${totalHints}`}
                        </span>
                      </div>

                      <div className="solver-hint-body">
                        <SolverMarkdown value={hint.content} />
                      </div>

                      {hint.question && (
                        <p className="solver-hint-question">
                          <SolverInlineMarkdown value={hint.question} />
                        </p>
                      )}

                      {isCurrent && (
                        <div className="solver-hint-actions">
                          {!allHintsUnlocked ? (
                            <button
                              type="button"
                              className="solver-button solver-button--primary"
                              onClick={revealNextHint}
                            >
                              Tạo gợi ý tiếp theo ({visibleHintsCount + 1}/{totalHints})
                              <ArrowRight size={16} aria-hidden="true" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="solver-button solver-button--unlock"
                              onClick={unlockFullSolution}
                            >
                              <Unlock size={16} aria-hidden="true" />
                              Mở lời giải đầy đủ
                              <ArrowRight size={16} aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="solver-button solver-button--secondary"
                            onClick={openStepChat}
                          >
                            <MessageCircle size={15} aria-hidden="true" />
                            Mình chưa rõ bước này
                          </button>
                        </div>
                      )}
                    </article>
                  </li>
                )
              })}

              {!canViewFullSolution && (
                <li className="solver-hint-step solver-hint-step--vault">
                  <div className="solver-hint-rail" aria-hidden="true">
                    <span
                      className={`solver-hint-node ${
                        allHintsUnlocked
                          ? 'solver-hint-node--vault-ready'
                          : 'solver-hint-node--vault-locked'
                      }`}
                    >
                      {allHintsUnlocked ? <Unlock size={14} /> : <Lock size={14} />}
                    </span>
                  </div>
                  <div
                    className={`solver-vault-card ${
                      allHintsUnlocked ? 'is-ready' : 'is-locked'
                    }`}
                  >
                    <div className="solver-vault-copy">
                      <strong>
                        {allHintsUnlocked
                          ? `Lời giải đầy đủ, bảng chạy tay & Code ${getLanguageLabel(activeSolutionLanguage)} đã sẵn sàng!`
                          : `Lời giải đầy đủ, bảng chạy tay & Code ${getLanguageLabel(activeSolutionLanguage)}`}
                      </strong>
                      <span>
                        {allHintsUnlocked
                          ? `Bạn đã xem hết ${totalHints}/${totalHints} gợi ý — bấm để mở toàn bộ lời giải của mình và đối chiếu nhé.`
                          : `Tự động mở khóa ngay khi bạn bấm xem hết toàn bộ ${totalHints} gợi ý ở trên.`}
                      </span>
                    </div>
                    {allHintsUnlocked ? (
                      <button
                        type="button"
                        className="solver-vault-action"
                        onClick={unlockFullSolution}
                      >
                        <Unlock size={15} aria-hidden="true" />
                        Mở lời giải đầy đủ
                        <ArrowRight size={15} aria-hidden="true" />
                      </button>
                    ) : (
                      <span className="solver-vault-pill">
                        <Lock size={13} aria-hidden="true" />
                        Đang khóa · Còn {remainingHints} gợi ý
                      </span>
                    )}
                  </div>
                </li>
              )}
            </ol>
          </section>
        )}

        {canViewFullSolution && result && (
          <div ref={unlockedSolutionRef} className="solver-unlocked-solution">
            <div className="solver-unlocked-banner">
              <div className="solver-unlocked-banner-left">
                <span className="solver-unlocked-badge-icon" aria-hidden="true">
                  <Unlock size={16} />
                </span>
                <div>
                  <h2 id={totalHints === 0 ? 'solver-results-title' : 'solver-unlocked-title'}>
                    Lời giải đầy đủ của mình dành cho bạn
                  </h2>
                  <p>
                    {totalHints > 0
                      ? `Bạn đã hoàn thành ${totalHints}/${totalHints} gợi ý — cùng xem bài giảng hoàn chỉnh và đối chiếu code ngay bên dưới nhé.`
                      : 'Bài giảng chi tiết và mã nguồn cho bài toán này.'}
                  </p>
                </div>
              </div>
              {(result.complexity.time || result.complexity.memory) && (
                <div className="solver-unlocked-chips">
                  {result.complexity.time && (
                    <span className="solver-unlocked-chip">
                      Thời gian: <SolverInlineMarkdown value={result.complexity.time} />
                    </span>
                  )}
                  {result.complexity.memory && (
                    <span className="solver-unlocked-chip">
                      Bộ nhớ: <SolverInlineMarkdown value={result.complexity.memory} />
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="solver-lesson-shell">
              <SolverHtmlAnswer html={result.html} theme={theme} />

              <section className="solver-lesson-code" aria-labelledby="solver-lesson-code-title">
                <div className="solver-lesson-code-head">
                  <div>
                    <h3 id="solver-lesson-code-title">
                      Code mẫu ({getLanguageLabel(activeSolutionLanguage)})
                    </h3>
                    <p>Đối chiếu từng khối lệnh với bài giảng ngay phía trên.</p>
                  </div>
                  {!result.degraded && result.code[activeSolutionLanguage] && (
                    <div className="solver-code-actions">
                      <button
                        type="button"
                        className="solver-button solver-button--secondary"
                        onClick={() =>
                          void copyCode(result.code[activeSolutionLanguage], 'code mẫu')
                        }
                      >
                        <Clipboard size={15} aria-hidden="true" />
                        Sao chép
                      </button>
                      <button
                        type="button"
                        className="solver-button solver-button--secondary"
                        onClick={() =>
                          downloadCode(result.code[activeSolutionLanguage], 'solution')
                        }
                      >
                        <ArrowDownToLine size={15} aria-hidden="true" />
                        Tải về
                      </button>
                    </div>
                  )}
                </div>

                {result.degraded || !result.code[activeSolutionLanguage] ? (
                  <div className="solver-reading-copy">
                    <p>Code không khả dụng cho phản hồi chưa đúng định dạng.</p>
                  </div>
                ) : (
                  <SolverCode
                    code={result.code[activeSolutionLanguage]}
                    language={activeSolutionLanguage}
                    theme={theme}
                    filename={`solution.${getFileExtension(activeSolutionLanguage)}`}
                  />
                )}
              </section>
            </div>

            <div className="solver-result-footer">
              <div className="solver-result-actions">
                <button
                  type="button"
                  className={`solver-button solver-button--secondary ${explainerOpen ? 'is-active' : ''}`}
                  aria-expanded={explainerOpen}
                  onClick={() => {
                    if (explainerPreviewId) {
                      setExplainerOpen((open) => !open)
                    } else {
                      void createExplainer()
                    }
                  }}
                  disabled={isCreatingExplainer || !result.code[activeSolutionLanguage]?.trim()}
                >
                  {isCreatingExplainer ? (
                    <LoaderCircle size={15} className="solver-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles size={15} aria-hidden="true" />
                  )}
                  {isCreatingExplainer
                    ? 'Đang tạo mô phỏng…'
                    : explainerOpen && explainerPreviewId
                      ? 'Ẩn mô phỏng tương tác'
                      : 'Mô phỏng tương tác'}
                </button>
                <button
                  type="button"
                  className="solver-button solver-button--secondary"
                  onClick={() => setPdfPreview('result')}
                >
                  <ArrowDownToLine size={15} aria-hidden="true" />
                  Xuất PDF
                </button>
              </div>
              {actionMessage && (
                <p
                  className={actionIsError ? 'solver-explainer-error' : 'solver-action-message'}
                  role={actionIsError ? 'alert' : 'status'}
                >
                  {actionMessage}
                </p>
              )}

              {explainerOpen && (
                <section className="solver-explainer-drawer" aria-labelledby="solver-explainer-title">
                  <div className="solver-explainer-heading">
                    <div>
                      <h3 id="solver-explainer-title">Mô phỏng tương tác</h3>
                      <p>
                        Chạy thuật toán từng bước trên ví dụ nhỏ để bạn tự kiểm chứng trực quan.
                      </p>
                    </div>
                    <div className="solver-explainer-drawer-actions">
                      <button
                        type="button"
                        className="solver-button solver-button--secondary"
                        onClick={() => void createExplainer()}
                        disabled={isCreatingExplainer || !result.code[activeSolutionLanguage]?.trim()}
                      >
                        <RotateCcw size={14} aria-hidden="true" />
                        {isCreatingExplainer ? 'Đang tạo…' : 'Tạo lại'}
                      </button>
                      <button
                        type="button"
                        className="solver-button solver-button--secondary"
                        onClick={() => setExplainerOpen(false)}
                      >
                        <X size={14} aria-hidden="true" />
                        Đóng
                      </button>
                    </div>
                  </div>
                  {isCreatingExplainer && (
                    <p className="solver-explainer-status" role="status">
                      Mình đang dựng mô phỏng riêng cho bài này. Bạn vẫn xem bài giảng và code bình thường trong lúc chờ nhé.
                    </p>
                  )}
                  {explainerError && (
                    <p className="solver-explainer-error" role="alert">
                      {explainerError}
                    </p>
                  )}
                  {explainerPreviewId && (
                    <HtmlPreview
                      previewId={explainerPreviewId}
                      title="Mô phỏng thuật toán"
                    />
                  )}
                </section>
              )}
            </div>
          </div>
        )}
      </section>}
      </div>
      <SolverChatPanel
        key={solverSessionKey}
        open={chatOpen}
        hasSolution={hasCompleteResult}
        problemTitle={problemTitle || suggestedProjectName}
        context={chatContext}
        hintScope={
          hasCompleteResult && totalHints > 0
            ? {
                unlocked: visibleHintsCount,
                total: totalHints,
                isLocked: !canViewFullSolution,
              }
            : undefined
        }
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
          Hỏi trợ lý
          <kbd>Alt+Shift+A</kbd>
        </button>
      )}
      {pdfPreview === 'result' && result && (
        <SolverPdfPreview
          mode="result"
          result={result}
          problemStatement={result.problemStatement}
          language={activeSolutionLanguage}
          timeLimit={solutionLimits?.timeLimit ?? timeLimit}
          memoryLimit={solutionLimits?.memoryLimit ?? memoryLimit}
          onClose={() => setPdfPreview(null)}
          renderMarkdown={(value) => <SolverMarkdown value={value} />}
          renderInlineMarkdown={(value) => <SolverInlineMarkdown value={value} />}
        />
      )}
    </div>
  )
}

export default SolverPage
