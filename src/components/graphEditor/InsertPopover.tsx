import { useState } from 'react'
import { Code2, Layers, X } from 'lucide-react'
import { parseDsValues, parseGridValues } from '../../lib/graphEditor/boardElements'
import type { CodeLang, DsKind } from '../../lib/graphEditor/types'

interface InsertPopoverProps {
  onInsertCode: (lang: CodeLang, content: string) => void
  onInsertDs: (opts: {
    dsKind: DsKind
    title: string
    items: string[]
    indexBase: 0 | 1
    showIndex: boolean
  }) => void
  onInsertGrid: (opts: {
    title: string
    rows: number
    cols: number
    cells: string[][]
    indexBase: 0 | 1
    showIndex: boolean
  }) => void
  onClose: () => void
}

export default function InsertPopover({
  onInsertCode,
  onInsertDs,
  onInsertGrid,
  onClose,
}: InsertPopoverProps) {
  const [tab, setTab] = useState<'code' | 'ds'>('code')

  // Code state (C++ only)
  const lang: CodeLang = 'cpp'

  // Data structure state
  const [dsKind, setDsKind] = useState<DsKind | 'grid'>('array')
  const [dsTitle, setDsTitle] = useState<string>('a')
  const [dsRaw, setDsRaw] = useState<string>('')

  // DP Grid state
  const [gridTitle, setGridTitle] = useState<string>('dp')
  const [gridRows, setGridRows] = useState<number>(3)
  const [gridCols, setGridCols] = useState<number>(4)
  const [gridRaw, setGridRaw] = useState<string>('')

  const parsedItems = parseDsValues(dsRaw)
  const parsedGrid = parseGridValues(gridRaw, gridRows, gridCols)

  const handleSubmitCode = () => {
    onInsertCode(lang, '')
    onClose()
  }

  const handleSubmitDs = () => {
    if (dsKind === 'grid' || parsedItems.length === 0) return
    onInsertDs({
      dsKind,
      title: dsTitle.trim(),
      items: parsedItems,
      indexBase: 1,
      showIndex: true,
    })
    onClose()
  }

  const handleSubmitGrid = () => {
    onInsertGrid({
      title: gridTitle.trim(),
      rows: parsedGrid.rows,
      cols: parsedGrid.cols,
      cells: parsedGrid.cells,
      indexBase: 1,
      showIndex: true,
    })
    onClose()
  }

  return (
    <div
      className="ge-insert-popover"
      role="dialog"
      aria-label="Chèn khối lên bảng vẽ"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="ge-insert-header">
        <div className="ge-segmented ge-insert-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'code'}
            className={tab === 'code' ? 'is-active' : ''}
            onClick={() => setTab('code')}
          >
            <Code2 size={13} aria-hidden="true" />
            <span>Code</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'ds'}
            className={tab === 'ds' ? 'is-active' : ''}
            onClick={() => setTab('ds')}
          >
            <Layers size={13} aria-hidden="true" />
            <span>Mảng / DS</span>
          </button>
        </div>
        <button
          type="button"
          className="ge-icon-close"
          onClick={onClose}
          aria-label="Đóng hộp chèn"
        >
          <X size={14} />
        </button>
      </div>

      {tab === 'code' ? (
        <div className="ge-insert-body">
          <div className="ge-insert-footer">
            <button
              type="button"
              className="ge-btn ge-btn--primary"
              onClick={handleSubmitCode}
            >
              Chèn ô code trống
            </button>
          </div>
        </div>
      ) : (
        <div className="ge-insert-body">
          <div className="ge-segmented ge-segmented--4" role="group" aria-label="Loại cấu trúc dữ liệu">
            <button
              type="button"
              className={dsKind === 'array' ? 'is-active' : ''}
              onClick={() => {
                setDsKind('array')
                if (dsTitle === 'st' || dsTitle === 'q' || dsTitle === 'dq') setDsTitle('a')
              }}
            >
              Mảng 1D
            </button>
            <button
              type="button"
              className={dsKind === 'grid' ? 'is-active' : ''}
              onClick={() => setDsKind('grid')}
            >
              Mảng 2D
            </button>
            <button
              type="button"
              className={dsKind === 'stack' ? 'is-active' : ''}
              onClick={() => {
                setDsKind('stack')
                if (dsTitle === 'a' || dsTitle === 'q' || dsTitle === 'dq') setDsTitle('st')
              }}
            >
              Stack
            </button>
            <button
              type="button"
              className={dsKind === 'queue' || dsKind === 'deque' ? 'is-active' : ''}
              onClick={() => {
                setDsKind('deque')
                if (dsTitle === 'a' || dsTitle === 'st' || dsTitle === 'q') setDsTitle('dq')
              }}
            >
              Deque
            </button>
          </div>

          {dsKind === 'grid' ? (
            <>
              <div className="ge-insert-fields ge-insert-fields--grid">
                <input
                  type="text"
                  className="ge-insert-input ge-mono"
                  value={gridTitle}
                  onChange={(e) => setGridTitle(e.target.value)}
                  placeholder="Tên (vd: dp)"
                  aria-label="Tên mảng 2D"
                />
                <label className="ge-insert-dim" aria-label="Số hàng">
                  <span>R</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={gridRows}
                    onChange={(e) => setGridRows(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
                  />
                </label>
                <label className="ge-insert-dim" aria-label="Số cột">
                  <span>C</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={gridCols}
                    onChange={(e) => setGridCols(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
                  />
                </label>
              </div>

              <textarea
                className="ge-insert-textarea ge-mono"
                value={gridRaw}
                onChange={(e) => setGridRaw(e.target.value)}
                rows={4}
                spellCheck={false}
                placeholder="Mỗi dòng 1 hàng (để trống nếu muốn tạo bảng rỗng R × C)"
                aria-label="Dữ liệu mảng 2D"
              />

              <div className="ge-insert-footer">
                <span className="ge-insert-meta ge-mono">
                  {parsedGrid.rows}×{parsedGrid.cols}
                </span>
                <button
                  type="button"
                  className="ge-btn ge-btn--primary"
                  onClick={handleSubmitGrid}
                >
                  Chèn mảng 2D
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="ge-insert-fields">
                <input
                  type="text"
                  className="ge-insert-input ge-mono"
                  value={dsTitle}
                  onChange={(e) => setDsTitle(e.target.value)}
                  placeholder="Tên (vd: a)"
                  aria-label="Tên cấu trúc dữ liệu"
                />
                <input
                  type="text"
                  className="ge-insert-input ge-mono"
                  value={dsRaw}
                  onChange={(e) => setDsRaw(e.target.value)}
                  placeholder="VD: 3 7 1 9 4"
                  aria-label="Danh sách giá trị"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleSubmitDs()
                    }
                  }}
                />
              </div>

              <div className="ge-insert-footer">
                <span className="ge-insert-meta ge-mono">
                  {parsedItems.length} phần tử
                </span>
                <button
                  type="button"
                  className="ge-btn ge-btn--primary"
                  onClick={handleSubmitDs}
                  disabled={parsedItems.length === 0}
                >
                  Chèn
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
