import { useRef, useState, type MouseEvent } from 'react'
import {
  commonLatexSnippets,
  constraintSamples,
  moreLatexSnippets,
  type LatexSnippet,
} from '../lib/constraintInput/snippets'
import ConstraintView from './ConstraintView'

type LatexToolbarProps = {
  onInsert: (snippet: LatexSnippet) => void
  onInsertSample: (sample: string) => void
  onPrepareInsert: () => void
  onClearPendingSelection: () => void
}

function keepTextareaFocused(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault()
}

function prepareToolbarMouseDown(
  event: MouseEvent<HTMLButtonElement>,
  onPrepareInsert: () => void,
) {
  onPrepareInsert()
  event.preventDefault()
}

function SnippetButton({
  snippet,
  onInsert,
  onPrepareInsert,
}: {
  snippet: LatexSnippet
  onInsert: (snippet: LatexSnippet) => void
  onPrepareInsert: () => void
}) {
  const handledMouseDownRef = useRef(false)

  return (
    <button
      type="button"
      title={snippet.title}
      aria-label={snippet.ariaLabel}
      onMouseDownCapture={(event) => prepareToolbarMouseDown(event, onPrepareInsert)}
      onMouseDown={(event) => {
        keepTextareaFocused(event)
        handledMouseDownRef.current = true
        onInsert(snippet)
      }}
      onClick={() => {
        if (handledMouseDownRef.current) {
          handledMouseDownRef.current = false
          return
        }
        onInsert(snippet)
      }}
    >
      {snippet.display}
    </button>
  )
}

export default function LatexToolbar({
  onInsert,
  onInsertSample,
  onPrepareInsert,
  onClearPendingSelection,
}: LatexToolbarProps) {
  const [showMore, setShowMore] = useState(false)

  return (
    <div className="constraint-input-tools">
      <div className="constraint-input-tool-row" role="group" aria-label="Chèn công thức">
        {commonLatexSnippets.map((snippet) => (
          <SnippetButton
            key={snippet.id}
            snippet={snippet}
            onInsert={onInsert}
            onPrepareInsert={onPrepareInsert}
          />
        ))}
        <button
          type="button"
          title="Mở thêm ký hiệu"
          aria-label="Mở thêm ký hiệu toán học"
          aria-expanded={showMore}
          onMouseDownCapture={(event) => prepareToolbarMouseDown(event, onPrepareInsert)}
          onMouseDown={keepTextareaFocused}
          onClick={() => {
            onClearPendingSelection()
            setShowMore((current) => !current)
          }}
        >
          ⋯
        </button>
      </div>
      {showMore && (
        <div className="constraint-input-tool-row" role="group" aria-label="Thêm ký hiệu">
          {moreLatexSnippets.map((snippet) => (
            <SnippetButton
              key={snippet.id}
              snippet={snippet}
              onInsert={onInsert}
              onPrepareInsert={onPrepareInsert}
            />
          ))}
        </div>
      )}
      <div className="constraint-input-samples">
        <span>Mẫu</span>
        {constraintSamples.map((sample) => (
          <button
            key={sample}
            type="button"
            title={`Chèn mẫu: ${sample}`}
            aria-label={`Chèn mẫu ràng buộc ${sample}`}
            onMouseDownCapture={(event) => prepareToolbarMouseDown(event, onPrepareInsert)}
            onMouseDown={keepTextareaFocused}
            onClick={() => onInsertSample(sample)}
          >
            <ConstraintView value={sample} />
          </button>
        ))}
      </div>
    </div>
  )
}
