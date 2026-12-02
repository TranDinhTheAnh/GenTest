import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import 'katex/dist/katex.min.css'
import ConstraintView from './ConstraintView'
import LatexToolbar from './LatexToolbar'
import { insertAtCursor, isInsideMath } from '../lib/constraintInput/insertAtCursor'
import { applyConstraintShorthand } from '../lib/constraintInput/shorthand'
import type { LatexSnippet } from '../lib/constraintInput/snippets'
import './ConstraintInput.css'

export type ConstraintInputProps = {
  value: string
  onChange: (next: string) => void
  placeholder?: string
  disabled?: boolean
}

export default function ConstraintInput({
  value,
  onChange,
  placeholder = 'Chưa có ràng buộc',
  disabled = false,
}: ConstraintInputProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const rootRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<HTMLButtonElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const selectionRef = useRef({ start: value.length, end: value.length })
  const pendingToolbarSelectionRef = useRef(false)
  const pendingCursorRef = useRef<number | null>(null)
  const editingRef = useRef(false)

  useLayoutEffect(() => {
    const textarea = textareaRef.current
    if (!editing || !textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${textarea.scrollHeight}px`
    if (pendingCursorRef.current !== null) {
      const cursor = pendingCursorRef.current
      pendingCursorRef.current = null
      textarea.focus()
      textarea.setSelectionRange(cursor, cursor)
    }
  }, [draft, editing])

  const finishEditing = useCallback(
    (returnFocus: boolean) => {
      if (!editingRef.current) return
      editingRef.current = false
      if (draft !== value) onChange(draft)
      setEditing(false)
      if (returnFocus) {
        window.requestAnimationFrame(() => viewRef.current?.focus())
      }
    },
    [draft, onChange, value],
  )

  useEffect(() => {
    if (!editing) return

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node) || rootRef.current?.contains(target)) return

      const targetIsFocusable =
        target instanceof Element &&
        Boolean(target.closest('button, input, textarea, select, a, [tabindex]'))
      finishEditing(!targetIsFocusable)
    }

    document.addEventListener('pointerdown', handlePointerDown, true)
    return () => document.removeEventListener('pointerdown', handlePointerDown, true)
  }, [editing, finishEditing])

  useLayoutEffect(() => {
    if (!editing || !textareaRef.current) return
    const textarea = textareaRef.current
    textarea.focus()
    textarea.setSelectionRange(textarea.value.length, textarea.value.length)
  }, [editing])

  const startEditing = () => {
    if (disabled) return
    editingRef.current = true
    pendingToolbarSelectionRef.current = false
    selectionRef.current = { start: value.length, end: value.length }
    setDraft(value)
    setEditing(true)
  }

  const updateDraft = (nextValue: string, cursor: number) => {
    selectionRef.current = { start: cursor, end: cursor }
    pendingCursorRef.current = cursor
    setDraft(nextValue)
  }

  const insertSnippet = (snippet: LatexSnippet) => {
    const { start: selectionStart, end: selectionEnd } = selectionRef.current
    pendingToolbarSelectionRef.current = false
    const result = insertAtCursor({
      value: draft,
      selectionStart,
      selectionEnd,
      snippet: snippet.value,
      wrapInMath: !isInsideMath(draft, selectionStart),
      hasCursorMarker: snippet.hasCursorMarker,
      replaceRange: snippet.replaceRange,
    })
    updateDraft(result.value, result.cursor)
  }

  const insertSample = (sample: string) => {
    pendingToolbarSelectionRef.current = false
    const nextValue = `${draft}${draft.trim() ? '; ' : ''}${sample}`
    updateDraft(nextValue, nextValue.length)
  }

  return (
    <div
      ref={rootRef}
      className={`constraint-input${editing ? ' is-editing' : ''}`}
    >
      {editing ? (
        <div className="constraint-input-editor">
          <textarea
            ref={textareaRef}
            className="constraint-input-textarea"
            aria-label="Ràng buộc"
            rows={1}
            value={draft}
            disabled={disabled}
            onChange={(event) => {
              const textarea = event.currentTarget
              const result = applyConstraintShorthand(
                textarea.value,
                textarea.selectionStart ?? textarea.value.length,
                textarea.selectionEnd ?? textarea.value.length,
              )
              selectionRef.current = { start: result.cursor, end: result.cursor }
              pendingCursorRef.current = result.cursor
              setDraft(result.value)
            }}
            onSelect={(event) => {
              if (pendingToolbarSelectionRef.current) return
              selectionRef.current = {
                start: event.currentTarget.selectionStart ?? draft.length,
                end: event.currentTarget.selectionEnd ?? draft.length,
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                finishEditing(true)
              } else if (event.key === 'Escape') {
                event.preventDefault()
                finishEditing(true)
              }
            }}
            onBlur={(event) => {
              if (!rootRef.current?.contains(event.relatedTarget as Node | null)) {
                finishEditing(false)
              }
            }}
          />
          <div className="constraint-input-preview" aria-label="Xem trước ràng buộc">
            <span className="constraint-input-preview-label">Xem trước</span>
            <ConstraintView value={draft} preview />
          </div>
          <LatexToolbar
            onInsert={insertSnippet}
            onInsertSample={insertSample}
            onPrepareInsert={() => {
              const textarea = textareaRef.current
              if (!textarea) return
              pendingToolbarSelectionRef.current = true
              selectionRef.current = {
                start: textarea.selectionStart ?? draft.length,
                end: textarea.selectionEnd ?? textarea.selectionStart ?? draft.length,
              }
            }}
            onClearPendingSelection={() => {
              pendingToolbarSelectionRef.current = false
            }}
          />
        </div>
      ) : (
        <button
          ref={viewRef}
          type="button"
          className="constraint-input-view"
          aria-label={value ? `Sửa ràng buộc: ${value}` : placeholder}
          disabled={disabled}
          onClick={startEditing}
        >
          <ConstraintView value={value} placeholder={placeholder} />
        </button>
      )}
    </div>
  )
}
