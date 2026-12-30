import { useState } from 'react'
import { Code2, Grid3x3, Layers, X } from 'lucide-react'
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

const DEFAULT_CODE_SAMPLE = `for (int i = 0; i < n; i++) {\n  // TODO\n}`

export default function InsertPopover({
  onInsertCode,
  onInsertDs,
  onInsertGrid,
  onClose,
}: InsertPopoverProps) {
  const [tab, setTab] = useState<'code' | 'ds' | 'grid'>('code')

  // Code state (C++ only)
  const lang: CodeLang = 'cpp'
  const [codeText, setCodeText] = useState<string>(DEFAULT_CODE_SAMPLE)

  // Data structure state
  const [dsKind, setDsKind] = useState<DsKind>('array')
  const [dsTitle, setDsTitle] = useState<string>('a')
  const [dsRaw, setDsRaw] = useState<string>('3 7 1 9 4')
  const [indexBase, setIndexBase] = useState<0 | 1>(1)
  const [showIndex, setShowIndex] = useState<boolean>(true)

  // DP Grid state
  const [gridTitle, setGridTitle] = useState<string>('dp')
  const [gridRows, setGridRows] = useState<number>(3)
  const [gridCols, setGridCols] = useState<number>(4)
  const [gridRaw, setGridRaw] = useState<string>('0 0 0 0\n0 1 1 2\n0 1 2 3')
  const [gridIndexBase, setGridIndexBase] = useState<0 | 1>(0)
  const [gridShowIndex, setGridShowIndex] = useState<boolean>(true)

  const parsedItems = parseDsValues(dsRaw)
  const parsedGrid = parseGridValues(gridRaw, gridRows, gridCols)

  const handleSubmitCode = () => {
    const trimmed = codeText.replace(/\s+$/, '')
    if (!trimmed.trim()) return
    onInsertCode(lang, trimmed)
    onClose()
  }

  const handleSubmitDs = () => {
    if (parsedItems.length === 0) return
    onInsertDs({
      dsKind,
      title: dsTitle.trim(),
      items: parsedItems,
      indexBase,
      showIndex,
    })
    onClose()
  }

  const handleSubmitGrid = () => {
    onInsertGrid({
      title: gridTitle.trim(),
      rows: parsedGrid.rows,
      cols: parsedGrid.cols,
      cells: parsedGrid.cells,
      indexBase: gridIndexBase,
      showIndex: gridShowIndex,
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
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'grid'}
            className={tab === 'grid' ? 'is-active' : ''}
            onClick={() => setTab('grid')}
          >
            <Grid3x3 size={13} aria-hidden="true" />
            <span>Bảng DP</span>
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
          <textarea
            className="ge-insert-textarea ge-mono"
            value={codeText}
            onChange={(e) => setCodeText(e.target.value)}
            rows={5}
            spellCheck={false}
            placeholder="Dán hoặc gõ đoạn code C++..."
            aria-label="Nội dung code C++"
          />
          <div className="ge-insert-footer">
            <button
              type="button"
              className="ge-btn ge-btn--primary"
              onClick={handleSubmitCode}
              disabled={!codeText.trim()}
            >
              Chèn code
            </button>
          </div>
        </div>
      ) : tab === 'ds' ? (
        <div className="ge-insert-body">
          <div className="ge-segmented ge-segmented--3" role="group" aria-label="Loại cấu trúc dữ liệu">
            <button
              type="button"
              className={dsKind === 'array' ? 'is-active' : ''}
              onClick={() => {
                setDsKind('array')
                if (dsTitle === 'st' || dsTitle === 'q' || dsTitle === 'dq') setDsTitle('a')
              }}
            >
              Mảng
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

          <div className="ge-insert-row">
            <label className="ge-toggle ge-toggle--sm">
              <input
                type="checkbox"
                checked={showIndex}
                onChange={(e) => setShowIndex(e.target.checked)}
              />
              <span>Chỉ số</span>
            </label>
            {showIndex && (
              <div className="ge-segmented" role="group" aria-label="Bắt đầu chỉ số">
                <button
                  type="button"
                  className={indexBase === 0 ? 'is-active' : ''}
                  onClick={() => setIndexBase(0)}
                >
                  0-based
                </button>
                <button
                  type="button"
                  className={indexBase === 1 ? 'is-active' : ''}
                  onClick={() => setIndexBase(1)}
                >
                  1-based
                </button>
              </div>
            )}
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
        </div>
      ) : (
        <div className="ge-insert-body">
          <div className="ge-insert-fields ge-insert-fields--grid">
            <input
              type="text"
              className="ge-insert-input ge-mono"
              value={gridTitle}
              onChange={(e) => setGridTitle(e.target.value)}
              placeholder="Tên (vd: dp)"
              aria-label="Tên bảng DP"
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
            aria-label="Dữ liệu bảng DP"
          />

          <div className="ge-insert-row">
            <label className="ge-toggle ge-toggle--sm">
              <input
                type="checkbox"
                checked={gridShowIndex}
                onChange={(e) => setGridShowIndex(e.target.checked)}
              />
              <span>Chỉ số i, j</span>
            </label>
            {gridShowIndex && (
              <div className="ge-segmented" role="group" aria-label="Bắt đầu chỉ số">
                <button
                  type="button"
                  className={gridIndexBase === 0 ? 'is-active' : ''}
                  onClick={() => setGridIndexBase(0)}
                >
                  0-based
                </button>
                <button
                  type="button"
                  className={gridIndexBase === 1 ? 'is-active' : ''}
                  onClick={() => setGridIndexBase(1)}
                >
                  1-based
                </button>
              </div>
            )}
          </div>

          <div className="ge-insert-footer">
            <span className="ge-insert-meta ge-mono">
              {parsedGrid.rows}×{parsedGrid.cols}
            </span>
            <button
              type="button"
              className="ge-btn ge-btn--primary"
              onClick={handleSubmitGrid}
            >
              Chèn bảng
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
