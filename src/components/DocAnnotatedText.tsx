import { useMemo, useRef } from 'react'
import {
  splitTextWithComments,
  type DocInlineComment,
} from '../lib/exerciseDocCodec'

export interface CapturedTextSelection {
  quote: string
  start: number
  end: number
  rect: {
    top: number
    left: number
  }
}

export interface DocAnnotatedTextProps {
  text: string
  comments: DocInlineComment[]
  activeCommentId?: string | null
  onSelectComment?: (commentId: string) => void
  onSelectionCapture?: (selection: CapturedTextSelection) => void
  emptyText?: string
  markTitle?: string
  className?: string
  inline?: boolean
}

export function DocAnnotatedText({
  text,
  comments,
  activeCommentId = null,
  onSelectComment,
  onSelectionCapture,
  emptyText = 'Chưa có nội dung.',
  markTitle = 'Nhấn để xem nhận xét',
  className = '',
  inline = false,
}: DocAnnotatedTextProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  const segments = useMemo(
    () => splitTextWithComments(text, comments),
    [text, comments],
  )

  const handleMouseUp = () => {
    if (!onSelectionCapture || !containerRef.current || !text) return
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return

    const range = sel.getRangeAt(0)
    const root = containerRef.current
    if (!root.contains(range.commonAncestorContainer)) return

    const quote = range.toString()
    if (!quote.trim()) return

    try {
      const preRange = document.createRange()
      preRange.selectNodeContents(root)
      preRange.setEnd(range.startContainer, range.startOffset)
      const start = preRange.toString().length
      const end = start + quote.length
      if (end <= start) return

      const rect = range.getBoundingClientRect()
      onSelectionCapture({
        quote,
        start,
        end,
        rect: {
          top: rect.top,
          left: rect.left + rect.width / 2,
        },
      })
    } catch {
      // Ignore invalid DOM range errors
    }
  }

  if (!text.trim()) {
    return (
      <div className={`exdoc-annot-empty ${className}`.trim()}>{emptyText}</div>
    )
  }

  return (
    <div
      ref={containerRef}
      className={`exdoc-annot-text${inline ? ' exdoc-annot-text--inline' : ''}${onSelectionCapture ? ' exdoc-annot-text--selectable' : ''} ${className}`.trim()}
      onMouseUp={handleMouseUp}
    >
      {segments.map((seg, index) => {
        if (seg.commentIds.length === 0) {
          return <span key={index}>{seg.text}</span>
        }
        const isActive =
          activeCommentId !== null && seg.commentIds.includes(activeCommentId)
        const primaryId =
          isActive && activeCommentId ? activeCommentId : seg.commentIds[0]
        return (
          <mark
            key={index}
            data-comment-id={primaryId}
            role="button"
            tabIndex={0}
            className={`exdoc-mark${isActive ? ' exdoc-mark--active' : ''}`}
            onClick={(event) => {
              event.stopPropagation()
              onSelectComment?.(primaryId)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                event.stopPropagation()
                onSelectComment?.(primaryId)
              }
            }}
            title={markTitle}
          >
            {seg.text}
          </mark>
        )
      })}
    </div>
  )
}

export default DocAnnotatedText
