import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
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
import '../SolverPage.css'

const sampleMessages = [
  {
    id: 'question-1',
    role: 'user',
    content: 'Vì sao cách dùng Dijkstra đúng cho bài này?',
    time: '10:24',
    dateTime: '2026-12-01T10:24:00+07:00',
  },
  {
    id: 'answer-1',
    role: 'assistant',
    content: `Vì mọi trọng số đều không âm. Khi lấy đỉnh $u$ có khoảng cách nhỏ nhất khỏi hàng đợi ưu tiên, khoảng cách hiện tại của $u$ đã tối ưu: đi vòng qua một đỉnh chưa xử lý không thể làm đường đi ngắn hơn.

Mỗi cạnh $(u, v)$ được dùng để cập nhật:

$$
dist[v] \\gets \\min(dist[v], dist[u] + w(u, v))
$$`,
    time: '10:24',
    dateTime: '2026-12-01T10:24:32+07:00',
  },
  {
    id: 'question-2',
    role: 'user',
    content: 'Nếu N tăng lên 10^6 thì sao?',
    time: '10:26',
    dateTime: '2026-12-01T10:26:00+07:00',
  },
] as const

const suggestedQuestions = [
  'Vì sao cách này đúng?',
  'Có cách nào nhanh hơn không?',
  'Giải thích từng dòng của code chính',
  'Những test nào dễ làm sai lời giải này?',
]

type SolverChatPanelProps = {
  open: boolean
  hasSolution: boolean
  problemTitle: string
  variant?: 'solver' | 'debugger'
  width: number
  expanded: boolean
  onClose: () => void
  onExpandedChange: (expanded: boolean) => void
  onWidthChange: (width: number) => void
}

function saveSampleMarkdown() {
  const markdown = sampleMessages
    .map((message) => `**${message.role === 'user' ? 'Bạn' : 'AI'}**\n\n${message.content}`)
    .join('\n\n---\n\n')
  const url = URL.createObjectURL(
    new Blob([markdown], { type: 'text/markdown;charset=utf-8' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'hoi-ai-duong-di-ngan-nhat.md'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function SolverChatPanel({
  open,
  hasSolution,
  problemTitle,
  variant = 'solver',
  width,
  expanded,
  onClose,
  onExpandedChange,
  onWidthChange,
}: SolverChatPanelProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [showSample, setShowSample] = useState(true)
  const [draft, setDraft] = useState('')
  const [previewNotice, setPreviewNotice] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const isDebugger = variant === 'debugger'
  const isSampleProblem = problemTitle.toLocaleLowerCase('vi').includes('đường đi ngắn nhất')

  useEffect(() => {
    if (open) {
      if (hasSolution) inputRef.current?.focus()
      else closeButtonRef.current?.focus()
    }
  }, [open, hasSolution])

  const resizeFromPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (event.buttons !== 1) return
    onWidthChange(Math.min(640, Math.max(340, window.innerWidth - event.clientX)))
  }

  const submitPreview = () => {
    if (!draft.trim() || !hasSolution) return
    setPreviewNotice('Bản xem trước chưa gửi câu hỏi tới AI.')
  }

  const handleInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault()
      submitPreview()
    }
  }

  const updateDraft = (value: string) => {
    setDraft(value)
    setPreviewNotice('')
  }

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
            <h2>{isDebugger ? 'Hỏi về kết quả tìm lỗi' : 'Hỏi về lời giải này'}</h2>
            <p title={problemTitle}>{problemTitle || 'Bài toán hiện tại'}</p>
          </div>
          <div className="solver-chat-header-actions">
            <div className="solver-chat-menu-wrap">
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
                      setShowSample(false)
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
                    onClick={() => {
                      setShowSample(false)
                      setPreviewNotice('Lịch sử minh họa đã được xóa.')
                      setMenuOpen(false)
                    }}
                  >
                    <X size={15} aria-hidden="true" />
                    Xóa lịch sử
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      saveSampleMarkdown()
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
          <span>Bản xem trước · chưa kết nối AI</span>
        </div>

        {!hasSolution ? (
          <div className="solver-chat-locked" role="status">
            <MessageCircle size={22} aria-hidden="true" />
            <h3>
              {isDebugger
                ? 'Chưa có kết quả tìm lỗi để hỏi'
                : 'Chưa có lời giải để hỏi'}
            </h3>
            <p>
              {isDebugger
                ? 'Hãy chạy phân tích code trước để hỏi về kết quả.'
                : 'Hãy giải bài trước để hỏi về lời giải.'}
            </p>
          </div>
        ) : (
          <>
            <div className="solver-chat-messages" aria-live="polite">
              {showSample && !isDebugger && isSampleProblem ? (
                sampleMessages.map((message) => (
                  <article
                    key={message.id}
                    className={`solver-chat-message solver-chat-message--${message.role}`}
                  >
                    <div className="solver-chat-message-meta">
                      <strong>{message.role === 'user' ? 'Bạn' : 'Trợ lý AI'}</strong>
                      <time dateTime={message.dateTime} title={message.dateTime}>
                        {message.time}
                      </time>
                    </div>
                    <div className="solver-chat-message-content">
                      <ReactMarkdown
                        remarkPlugins={[remarkMath]}
                        rehypePlugins={[rehypeKatex]}
                      >
                        {message.content}
                      </ReactMarkdown>
                    </div>
                  </article>
                ))
              ) : (
                <div className="solver-chat-empty">
                  <span className="solver-chat-empty-icon">
                    <MessageCircle size={20} aria-hidden="true" />
                  </span>
                  <h3>{isDebugger ? 'Tiếp tục từ kết quả phân tích' : 'Tiếp tục từ lời giải'}</h3>
                  <p>
                    {isDebugger
                      ? 'Đặt câu hỏi về nguyên nhân lỗi, test tái hiện hoặc cách sửa. Cuộc trò chuyện sẽ giữ ngữ cảnh code và kết quả phân tích.'
                      : 'Đặt câu hỏi về lập luận, độ phức tạp hoặc code. AI sẽ giữ ngữ cảnh của bài này.'}
                  </p>
                  <div className="solver-chat-suggestions">
                    {(isDebugger
                      ? [
                          'Giải thích lỗi có độ tin cậy cao nhất',
                          'Test nào có thể tái hiện lỗi này?',
                          'Vì sao cách sửa này khắc phục được lỗi?',
                          'Còn trường hợp biên nào cần kiểm tra?',
                        ]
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
                submitPreview()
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
                rows={1}
                placeholder={
                  isDebugger
                    ? 'Hỏi thêm về lỗi trong code…'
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
                  disabled={!draft.trim() || !hasSolution}
                >
                  <Send size={17} aria-hidden="true" />
                </button>
              </div>
              <p className="solver-chat-preview-status" role="status">
                {previewNotice ||
                  (isDebugger
                    ? 'Gợi ý: hỏi về nguyên nhân lỗi hoặc cách sửa.'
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
