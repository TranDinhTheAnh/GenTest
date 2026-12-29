import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import {
  Download,
  Maximize2,
  MessageCircle,
  Minimize2,
  MoreHorizontal,
  Send,
  Sparkles,
  X,
} from 'lucide-react'
import { api, type AIChatMessage } from '../lib/api'
import '../SolverPage.css'

const downloadedHtmlCsp =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'"

function downloadHtml(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('meta[http-equiv="content-security-policy" i], meta[http-equiv="refresh" i], base').forEach((node) => node.remove())
  if (!doc.head) {
    const head = doc.createElement('head')
    doc.documentElement.prepend(head)
  }
  const meta = doc.createElement('meta')
  meta.setAttribute('http-equiv', 'Content-Security-Policy')
  meta.setAttribute('content', downloadedHtmlCsp)
  doc.head.prepend(meta)
  const serialized = `<!doctype html>\n${doc.documentElement.outerHTML}`

  const url = URL.createObjectURL(
    new Blob([serialized], { type: 'text/html;charset=utf-8' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'response.html'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function HtmlPreview({
  html,
  previewId,
  title = 'Trang HTML',
}: {
  html?: string
  previewId: string
  title?: string
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [loading, setLoading] = useState(true)
  const [previewReady, setPreviewReady] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [fullscreenError, setFullscreenError] = useState('')
  const [prevPreviewId, setPrevPreviewId] = useState(previewId)

  if (previewId !== prevPreviewId) {
    setPrevPreviewId(previewId)
    setLoading(true)
    setPreviewReady(false)
    setPreviewError('')
    setFullscreenError('')
  }

  useEffect(() => {
    const controller = new AbortController()
    void api.checkChatHtmlPreview(previewId, controller.signal)
      .then((available) => {
        if (!available) {
          throw new Error(
            'Bản xem trước đã hết hạn hoặc không còn thuộc phiên này. Hãy hỏi lại để tạo bản xem trước mới.',
          )
        }
        setPreviewReady(true)
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return
        setPreviewError(
          error instanceof Error
            ? error.message
            : 'Không thể tải bản xem trước HTML.',
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [previewId])

  const openFullscreen = async () => {
    try {
      await iframeRef.current?.requestFullscreen()
    } catch {
      setFullscreenError('Không thể mở bản xem trước toàn màn hình.')
    }
  }

  return (
    <section className="solver-chat-html-preview" aria-label="Bản xem trước HTML">
      <header className="solver-chat-html-preview-header">
        <strong>{title}</strong>
        <button type="button" onClick={() => void openFullscreen()}>
          <Maximize2 size={15} aria-hidden="true" />
          Mở toàn màn hình
        </button>
        {html && (
          <button type="button" onClick={() => downloadHtml(html)}>
            <Download size={15} aria-hidden="true" />
            Tải về .html
          </button>
        )}
      </header>
      {(loading || previewError) && (
        <p className="solver-chat-html-preview-status" role={previewError ? 'alert' : 'status'}>
          {previewError || 'Đang tải bản xem trước HTML...'}
        </p>
      )}
      {fullscreenError && (
        <p className="solver-chat-html-preview-status" role="alert">
          {fullscreenError}
        </p>
      )}
      {previewReady && !previewError && (
        <iframe
          ref={iframeRef}
          title={title}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          loading="lazy"
          scrolling="yes"
          src={api.chatHtmlUrl(previewId)}
          onLoad={() => setLoading(false)}
          onError={() => {
            setPreviewReady(false)
            setPreviewError(
              'Bản xem trước đã hết hạn hoặc không còn thuộc phiên này. Hãy hỏi lại để tạo bản xem trước mới.',
            )
          }}
        />
      )}
    </section>
  )
}

const suggestedQuestions = [
  'Vì sao cách này đúng?',
  'Có cách nào nhanh hơn không?',
  'Giải thích từng dòng của code chính',
  'Những test nào dễ làm sai lời giải này?',
]

const hintSuggestedQuestions = [
  'Giải thích kỹ hơn gợi ý hiện tại giúp mình với',
  'Cho mình thêm một ví dụ nhỏ để dễ hình dung hơn',
  'Mình đang nghĩ hướng này, bạn xem giúp có đi đúng không?',
  'Ở bước này mình cần chú ý ràng buộc nào của đề?',
]

type SolverChatPanelProps = {
  open: boolean
  hasSolution: boolean
  problemTitle: string
  context: string
  variant?: 'solver' | 'debugger'
  hintScope?: {
    unlocked: number
    total: number
    isLocked: boolean
  }
  width: number
  expanded: boolean
  onClose: () => void
  onExpandedChange: (expanded: boolean) => void
  onWidthChange: (width: number) => void
}

function saveChatMarkdown(messages: AIChatMessage[]) {
  const markdown = messages
    .map((message) => {
      const html = message.html
        ? `\n\nTệp HTML:\n\n\`\`\`html\n${message.html}\n\`\`\``
        : ''
      return `**${message.role === 'user' ? 'Bạn' : 'AI'}**\n\n${message.content}${html}`
    })
    .join('\n\n---\n\n')
  const url = URL.createObjectURL(
    new Blob([markdown], { type: 'text/markdown;charset=utf-8' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'hoi-ai.md'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function SolverChatPanel({
  open,
  hasSolution,
  problemTitle,
  context,
  variant = 'solver',
  hintScope,
  width,
  expanded,
  onClose,
  onExpandedChange,
  onWidthChange,
}: SolverChatPanelProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (!open) setMenuOpen(false)
  }
  const [draft, setDraft] = useState('')
  const [previewNotice, setPreviewNotice] = useState('')
  const [messages, setMessages] = useState<AIChatMessage[]>([])
  const [sending, setSending] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const menuWrapRef = useRef<HTMLDivElement>(null)
  const requestControllerRef = useRef<AbortController | null>(null)
  const isDebugger = variant === 'debugger'
  const isHintLocked = !isDebugger && Boolean(hintScope?.isLocked)

  useEffect(() => {
    if (open) {
      if (hasSolution) inputRef.current?.focus()
      else closeButtonRef.current?.focus()
    }
  }, [open, hasSolution])

  useEffect(() => {
    if (!menuOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      if (
        event.target instanceof Node &&
        !menuWrapRef.current?.contains(event.target)
      ) {
        setMenuOpen(false)
      }
    }
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [menuOpen])

  useEffect(
    () => () => {
      requestControllerRef.current?.abort()
      requestControllerRef.current = null
    },
    [],
  )

  const resizeFromPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (event.buttons !== 1) return
    onWidthChange(Math.min(640, Math.max(340, window.innerWidth - event.clientX)))
  }

  const resetComposerHeight = () => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto'
    }
  }

  const submitPreview = async () => {
    const content = draft.trim()
    if (!content || !hasSolution || sending) return
    const previousDraft = draft
    const userMessage: AIChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content,
    }
    const conversation = [...messages, userMessage]
    const recentConversation = conversation.slice(-20)
    const latestAssistantIdInSlice = [...recentConversation]
      .reverse()
      .find((item) => item.role === 'assistant' && item.html)?.id

    requestControllerRef.current?.abort()
    const controller = new AbortController()
    requestControllerRef.current = controller

    setMessages(conversation)
    setDraft('')
    resetComposerHeight()
    setPreviewNotice('')
    setSending(true)
    try {
      const response = await api.chatWithAI(
        {
          variant,
          context,
          messages: recentConversation.map(({ id, role, content: message, html }) => ({
            role,
            content: message,
            ...(role === 'assistant' && html && id === latestAssistantIdInSlice ? { html } : {}),
          })),
        },
        controller.signal,
      )
      if (controller.signal.aborted) return
      const { html, previewId } = response
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: 'Phản hồi được trình bày bằng HTML.',
          html,
          previewId,
        },
      ])
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        return
      }
      setMessages((current) => current.filter((item) => item.id !== userMessage.id))
      setDraft(previousDraft)
      setPreviewNotice(
        error instanceof Error ? error.message : 'Không thể gửi câu hỏi tới AI.',
      )
    } finally {
      if (requestControllerRef.current === controller) {
        requestControllerRef.current = null
        setSending(false)
      }
    }
  }

  const handleInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault()
      void submitPreview()
    }
  }

  const updateDraft = (value: string) => {
    setDraft(value)
    setPreviewNotice('')
  }
  const latestAssistantHtmlId = [...messages]
    .reverse()
    .find((message) => message.role === 'assistant' && message.html)?.id

  return (
    <>
      {open && !expanded && (
        <div
          className="solver-chat-resizer"
          role="separator"
          aria-label="Điều chỉnh độ rộng ngăn Hỏi AI"
          aria-orientation="vertical"
          aria-valuemin={340}
          aria-valuemax={640}
          aria-valuenow={width}
          tabIndex={0}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId)
            resizeFromPointer(event)
          }}
          onPointerMove={resizeFromPointer}
          onKeyDown={(event) => {
            if (event.key === 'ArrowLeft') {
              event.preventDefault()
              onWidthChange(Math.min(640, width + 24))
            } else if (event.key === 'ArrowRight') {
              event.preventDefault()
              onWidthChange(Math.max(340, width - 24))
            }
          }}
        >
          <span aria-hidden="true" />
        </div>
      )}
      <aside
        id="solver-chat-panel"
        className={`solver-chat-panel ${open ? 'is-open' : ''} ${expanded ? 'is-expanded' : ''}`}
        aria-label={isDebugger ? 'Hỏi AI về kết quả tìm lỗi' : 'Hỏi AI về lời giải'}
        aria-hidden={!open}
        inert={!open}
      >
        <header className="solver-chat-header">
          <div className="solver-chat-title">
            <h2>
              {isDebugger
                ? 'Hỏi về kết quả tìm lỗi'
                : isHintLocked
                  ? 'Hỏi thêm về gợi ý hiện tại'
                  : 'Hỏi về lời giải này'}
            </h2>
            <p title={problemTitle}>{problemTitle || 'Bài toán hiện tại'}</p>
          </div>
          <div className="solver-chat-header-actions">
            <div className="solver-chat-menu-wrap" ref={menuWrapRef}>
              <button
                type="button"
                className="solver-chat-icon-button"
                aria-label="Tùy chọn cuộc trò chuyện"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((isOpen) => !isOpen)}
              >
                <MoreHorizontal size={19} aria-hidden="true" />
              </button>
              {menuOpen && (
                <div className="solver-chat-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      requestControllerRef.current?.abort()
                      requestControllerRef.current = null
                      setSending(false)
                      setMessages([])
                      setPreviewNotice('')
                      setMenuOpen(false)
                    }}
                  >
                    <MessageCircle size={15} aria-hidden="true" />
                    Cuộc trò chuyện mới
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={messages.length === 0}
                    onClick={() => {
                      saveChatMarkdown(messages)
                      setMenuOpen(false)
                    }}
                  >
                    <Download size={15} aria-hidden="true" />
                    Xuất ra Markdown
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className="solver-chat-icon-button solver-chat-expand"
              aria-label={expanded ? 'Thu nhỏ ngăn chat' : 'Mở rộng ngăn chat'}
              aria-pressed={expanded}
              onClick={() => onExpandedChange(!expanded)}
            >
              {expanded ? (
                <Minimize2 size={17} aria-hidden="true" />
              ) : (
                <Maximize2 size={17} aria-hidden="true" />
              )}
            </button>
            <button
              ref={closeButtonRef}
              type="button"
              className="solver-chat-icon-button"
              aria-label="Thu nhỏ ngăn Hỏi AI"
              onClick={onClose}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="solver-chat-demo-note">
          <Sparkles size={14} aria-hidden="true" />
          <span>
            {isHintLocked && hintScope
              ? `Đang ở gợi ý ${hintScope.unlocked}/${hintScope.total} · chỉ giải thích bước đã mở, chưa lộ đáp án`
              : 'Trợ lý giải bài · phản hồi qua backend'}
          </span>
        </div>

        {!hasSolution ? (
          <div className="solver-chat-locked" role="status">
            <MessageCircle size={22} aria-hidden="true" />
            <h3>
              {isDebugger
                ? 'Chưa có kết quả tìm lỗi để hỏi'
                : 'Chưa có bài đang giải để hỏi'}
            </h3>
            <p>
              {isDebugger
                ? 'Hãy chạy phân tích code trước để hỏi về kết quả.'
                : 'Bạn gửi đề bài trước để mình tạo các bước gợi ý rồi cùng trao đổi nhé.'}
            </p>
          </div>
        ) : (
          <>
            <div className="solver-chat-messages" aria-live="polite">
              {messages.length > 0 ? (
                messages.map((message) => (
                  <article
                    key={message.id}
                    className={`solver-chat-message solver-chat-message--${message.role}`}
                  >
                    <div className="solver-chat-message-meta">
                      <strong>{message.role === 'user' ? 'Bạn' : 'Mình (Trợ lý)'}</strong>
                    </div>
                    {message.role === 'user' ? (
                      <div className="solver-chat-message-content">
                        {message.content}
                      </div>
                    ) : (
                      message.html &&
                      (message.id === latestAssistantHtmlId ? (
                        message.previewId ? (
                          <HtmlPreview
                            html={message.html}
                            previewId={message.previewId}
                          />
                        ) : (
                          <div className="solver-chat-message-content" role="status">
                            Bản xem trước đã hết hạn, bạn hỏi lại để mình tạo bản xem trước mới nhé.
                          </div>
                        )
                      ) : (
                        <div className="solver-chat-message-content">
                          Trang HTML của lượt này được giữ làm nền cho cuộc trò chuyện.
                        </div>
                      ))
                    )}
                  </article>
                ))
              ) : (
                <div className="solver-chat-empty">
                  <span className="solver-chat-empty-icon">
                    <MessageCircle size={20} aria-hidden="true" />
                  </span>
                  <h3>
                    {isDebugger
                      ? 'Tiếp tục từ kết quả phân tích'
                      : isHintLocked
                        ? 'Chưa rõ chỗ nào trong gợi ý này?'
                        : 'Tiếp tục từ lời giải'}
                  </h3>
                  <p>
                    {isDebugger
                      ? 'Đặt câu hỏi về nguyên nhân lỗi, test tái hiện hoặc cách sửa. Cuộc trò chuyện sẽ giữ ngữ cảnh code và kết quả phân tích.'
                      : isHintLocked
                        ? 'Cứ hỏi tự nhiên nhé — mình sẽ giải thích thêm trong phạm vi những gợi ý bạn đã mở và không làm lộ đáp án trước.'
                        : 'Hỏi thêm mình về lập luận, độ phức tạp hoặc từng dòng code của bài này nhé.'}
                  </p>
                  <div className="solver-chat-suggestions">
                    {(isDebugger
                      ? [
                          'Giải thích lỗi có độ tin cậy cao nhất',
                          'Test nào có thể tái hiện lỗi này?',
                          'Vì sao cách sửa này khắc phục được lỗi?',
                          'Còn trường hợp biên nào cần kiểm tra?',
                        ]
                      : isHintLocked
                        ? hintSuggestedQuestions
                        : suggestedQuestions
                    ).map((question) => (
                      <button
                        type="button"
                        key={question}
                        onClick={() => {
                          updateDraft(question)
                          inputRef.current?.focus()
                        }}
                      >
                        {question}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <form
              className="solver-chat-composer"
              onSubmit={(event) => {
                event.preventDefault()
                void submitPreview()
              }}
            >
              <label className="sr-only" htmlFor="solver-chat-input">
                Tin nhắn cho AI
              </label>
              <textarea
                id="solver-chat-input"
                ref={inputRef}
                value={draft}
                disabled={!hasSolution}
                maxLength={4000}
                rows={1}
                placeholder={
                  isDebugger
                    ? 'Hỏi thêm về lỗi trong code…'
                    : isHintLocked
                      ? 'Hỏi chỗ bạn còn lấn cấn trong gợi ý này…'
                      : 'Hỏi thêm về lời giải…'
                }
                onChange={(event) => {
                  updateDraft(event.target.value)
                  event.target.style.height = 'auto'
                  event.target.style.height = `${Math.min(event.target.scrollHeight, 192)}px`
                }}
                onKeyDown={handleInputKeyDown}
              />
              <div className="solver-chat-composer-footer">
                <span>Enter gửi · Shift+Enter xuống dòng</span>
                <button
                  type="submit"
                  className="solver-chat-send"
                  aria-label="Gửi tin nhắn"
                  disabled={!draft.trim() || !hasSolution || sending}
                >
                  {sending ? (
                    <Sparkles size={17} aria-hidden="true" />
                  ) : (
                    <Send size={17} aria-hidden="true" />
                  )}
                </button>
              </div>
              <p className="solver-chat-preview-status" role="status">
                {sending
                  ? 'Mình đang viết phần giải thích cho bạn...'
                  : previewNotice ||
                  (isDebugger
                    ? 'Gợi ý: hỏi về nguyên nhân lỗi hoặc cách sửa.'
                    : isHintLocked
                      ? 'Chỉ trao đổi trong các gợi ý đã mở — chưa tiết lộ lời giải.'
                      : 'Gợi ý: hỏi về cách chứng minh hoặc độ phức tạp.')}
              </p>
            </form>
          </>
        )}
      </aside>
    </>
  )
}

export default SolverChatPanel
