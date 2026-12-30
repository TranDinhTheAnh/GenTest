import {
  TEXT_SIZE_PX,
  type BoardElement,
  type CodeBoardElement,
  type DsBoardElement,
  type GridBoardElement,
  type ImageBoardElement,
  type TextBoardElement,
} from './types'

export interface ElementBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export const CODE_HEADER_HEIGHT = 26
export const CODE_PAD_X = 14
export const CODE_PAD_Y = 10
export const CODE_DEFAULT_FONT_SIZE = 13

export const DS_CELL_W = 54
export const DS_CELL_H = 44
export const DS_STACK_CELL_W = 86
export const DS_STACK_CELL_H = 38

export const GRID_CELL_W = 52
export const GRID_CELL_H = 38
export const GRID_INDEX_W = 30
export const GRID_INDEX_H = 22

export function parseDsValues(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 32)
}

export function parseGridValues(
  raw: string,
  fallbackRows = 4,
  fallbackCols = 4,
): { rows: number; cols: number; cells: string[][] } {
  const rawLines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  if (rawLines.length === 0) {
    const rows = Math.max(1, Math.min(12, Math.round(fallbackRows)))
    const cols = Math.max(1, Math.min(12, Math.round(fallbackCols)))
    return {
      rows,
      cols,
      cells: Array.from({ length: rows }, () => Array.from({ length: cols }, () => '')),
    }
  }

  const parsedRows = rawLines.slice(0, 12).map((line) =>
    line
      .split(/[\s,;\t]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
      .slice(0, 12),
  )
  const rows = parsedRows.length
  const cols = Math.max(1, parsedRows.reduce((m, r) => Math.max(m, r.length), 1))
  const cells = parsedRows.map((r) =>
    Array.from({ length: cols }, (_, ci) => (ci < r.length ? r[ci] : '')),
  )
  return { rows, cols, cells }
}

export function getTextBoxSize(el: TextBoardElement): {
  width: number
  height: number
  fontSize: number
  lineHeight: number
  lines: string[]
} {
  const fontSize = TEXT_SIZE_PX[el.size] ?? 18
  const lineHeight = Math.round(fontSize * 1.4)
  const lines = el.content.replace(/\r\n/g, '\n').split('\n')
  const safeLines = lines.length > 0 ? lines : ['']
  const maxLen = safeLines.reduce((m, line) => Math.max(m, line.length), 4)
  const charW = fontSize * 0.62
  const width = Math.max(64, Math.round(maxLen * charW + 18))
  const height = Math.max(lineHeight + 8, Math.round(safeLines.length * lineHeight + 10))
  return { width, height, fontSize, lineHeight, lines: safeLines }
}

export function getGridBoxSize(el: GridBoardElement): {
  width: number
  height: number
  cellW: number
  cellH: number
  leftOffset: number
  topOffset: number
} {
  let maxLen = 1
  for (const row of el.cells) {
    for (const val of row) {
      if (val.length > maxLen) maxLen = val.length
    }
  }
  const cellW = Math.max(GRID_CELL_W, maxLen * 9 + 20)
  const cellH = GRID_CELL_H
  const titleOffset = el.title ? 20 : 0
  const indexRowOffset = el.showIndex ? GRID_INDEX_H : 0
  const indexColOffset = el.showIndex ? GRID_INDEX_W : 0
  const leftOffset = indexColOffset + 4
  const topOffset = titleOffset + indexRowOffset + 4
  const width = leftOffset + el.cols * cellW + 6
  const height = topOffset + el.rows * cellH + 6
  return { width, height, cellW, cellH, leftOffset, topOffset }
}

export function getCodeBoxSize(el: CodeBoardElement): {
  width: number
  height: number
  lineHeight: number
  fontSize: number
  lines: string[]
} {
  const fontSize = el.fontSize ?? CODE_DEFAULT_FONT_SIZE
  const lineHeight = Math.round(fontSize * 1.55)
  const lines = el.content.replace(/\r\n/g, '\n').split('\n')
  const safeLines = lines.length > 0 ? lines : ['']
  const maxCols = safeLines.reduce((m, line) => Math.max(m, line.length), 12)
  // Monospace character width approximation for IBM Plex Mono / Consolas
  const charW = fontSize * 0.615
  const width = Math.max(160, Math.round(maxCols * charW + CODE_PAD_X * 2 + 12))
  const height = Math.round(
    CODE_HEADER_HEIGHT + CODE_PAD_Y * 2 + safeLines.length * lineHeight,
  )
  return { width, height, lineHeight, fontSize, lines: safeLines }
}

export function getDsBoxSize(el: DsBoardElement): {
  width: number
  height: number
  cellW: number
  cellH: number
  topOffset: number
} {
  const count = Math.max(1, el.items.length)
  const maxItemLen = el.items.reduce((m, s) => Math.max(m, s.length), 1)
  const titleOffset = el.title ? 20 : 0

  const hasPointers = el.pointers && Object.values(el.pointers).some((v) => v.trim().length > 0)

  if (el.dsKind === 'stack') {
    const cellW = Math.max(DS_STACK_CELL_W, maxItemLen * 9 + 24)
    const cellH = DS_STACK_CELL_H
    const topPad = titleOffset + 18 // space for "Top" marker
    const ptrPad = hasPointers ? 56 : 0
    const width = cellW + (el.showIndex ? 30 : 0) + ptrPad + 12
    const height = topPad + count * cellH + 8
    return { width, height, cellW, cellH, topOffset: topPad }
  }

  const cellW = Math.max(DS_CELL_W, maxItemLen * 9 + 22)
  const cellH = DS_CELL_H
  const indexRow = el.showIndex ? 20 : 0
  const ptrRow = hasPointers ? 26 : 0
  const queueLabelRow = el.dsKind === 'queue' || el.dsKind === 'deque' ? 18 : 0
  const topOffset = titleOffset + queueLabelRow + 4
  const width = count * cellW + 8
  const height = topOffset + cellH + indexRow + ptrRow + 6
  return { width, height, cellW, cellH, topOffset }
}

export type ResizeMode = 'x' | 'y' | 'corner'

export function getElementScale(el: BoardElement): { sx: number; sy: number } {
  if (el.kind === 'image') return { sx: 1, sy: 1 }
  if (el.kind === 'code' || el.kind === 'text' || el.kind === 'dp-grid') {
    return { sx: el.scaleX ?? 1, sy: el.scaleY ?? 1 }
  }
  const fallback = el.scale ?? 1
  return { sx: el.scaleX ?? fallback, sy: el.scaleY ?? fallback }
}

export function getBaseElementSize(el: BoardElement): { width: number; height: number } {
  if (el.kind === 'image') return { width: el.width, height: el.height }
  if (el.kind === 'code') {
    const { width, height } = getCodeBoxSize(el)
    return { width, height }
  }
  if (el.kind === 'text') {
    const { width, height } = getTextBoxSize(el)
    return { width, height }
  }
  if (el.kind === 'dp-grid') {
    const { width, height } = getGridBoxSize(el)
    return { width, height }
  }
  const { width, height } = getDsBoxSize(el)
  return { width, height }
}

export function cloneBoardElement(
  el: BoardElement,
  dx = 24,
  dy = 24,
): BoardElement {
  const newId = `el-${el.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  const base = {
    ...el,
    id: newId,
    x: Math.round((el.x + dx) * 10) / 10,
    y: Math.round((el.y + dy) * 10) / 10,
    locked: false,
  }
  if (el.kind === 'ds') {
    return {
      ...base,
      items: [...el.items],
      highlights: el.highlights ? { ...el.highlights } : undefined,
      pointers: el.pointers ? { ...el.pointers } : undefined,
      customPointers: el.customPointers ? [...el.customPointers] : undefined,
    } as DsBoardElement
  }
  if (el.kind === 'dp-grid') {
    return {
      ...base,
      cells: el.cells.map((row) => [...row]),
      highlights: el.highlights ? { ...el.highlights } : undefined,
    } as GridBoardElement
  }
  return base as BoardElement
}

export function getBoardElementBounds(el: BoardElement): ElementBounds {
  const { width, height } = getBaseElementSize(el)
  const { sx, sy } = getElementScale(el)
  return {
    minX: el.x,
    minY: el.y,
    maxX: el.x + width * sx,
    maxY: el.y + height * sy,
  }
}

export function getCombinedElementsBounds(elements: BoardElement[]): ElementBounds | null {
  if (elements.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const el of elements) {
    const b = getBoardElementBounds(el)
    if (b.minX < minX) minX = b.minX
    if (b.minY < minY) minY = b.minY
    if (b.maxX > maxX) maxX = b.maxX
    if (b.maxY > maxY) maxY = b.maxY
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null
}

export function translateBoardElement(el: BoardElement, dx: number, dy: number): BoardElement {
  return {
    ...el,
    x: Math.round((el.x + dx) * 10) / 10,
    y: Math.round((el.y + dy) * 10) / 10,
  }
}

export function resizeImageBoardElement(
  el: ImageBoardElement,
  newWidth: number,
): ImageBoardElement {
  const ratio = el.width > 0 ? el.height / el.width : 1
  const width = Math.max(80, Math.min(1800, Math.round(newWidth)))
  const height = Math.max(50, Math.round(width * ratio))
  return { ...el, width, height }
}

export function computeResizedDims(
  origW: number,
  origH: number,
  mode: ResizeMode,
  rawW: number,
  rawH: number,
): { width: number; height: number } {
  const minW = 60
  const minH = 40
  const maxDim = 2200
  if (mode === 'x') {
    return {
      width: Math.max(minW, Math.min(maxDim, Math.round(rawW))),
      height: origH,
    }
  }
  if (mode === 'y') {
    return {
      width: origW,
      height: Math.max(minH, Math.min(maxDim, Math.round(rawH))),
    }
  }
  // Uniform proportional corner scaling
  const ratio = origW > 0 ? origH / origW : 1
  const scaleW = rawW / Math.max(1, origW)
  const scaleH = rawH / Math.max(1, origH)
  const factor = Math.max(0.25, Math.min(4.5, Math.abs(scaleW - 1) >= Math.abs(scaleH - 1) ? scaleW : scaleH))
  const width = Math.max(minW, Math.min(maxDim, Math.round(origW * factor)))
  const height = Math.max(minH, Math.min(maxDim, Math.round(width * ratio)))
  return { width, height }
}

export function resizeBoardElement(
  el: BoardElement,
  width: number,
  height: number,
): BoardElement {
  if (el.kind === 'image') {
    return {
      ...el,
      width: Math.max(60, Math.min(2200, Math.round(width))),
      height: Math.max(40, Math.min(2200, Math.round(height))),
    }
  }
  const base = getBaseElementSize(el)
  const sx = Math.max(0.35, Math.min(4.5, Math.round((width / Math.max(1, base.width)) * 1000) / 1000))
  const sy = Math.max(0.35, Math.min(4.5, Math.round((height / Math.max(1, base.height)) * 1000) / 1000))
  return {
    ...el,
    scaleX: sx,
    scaleY: sy,
  }
}

export async function compressImageToDataUrl(
  blob: Blob,
  maxWidth = 1100,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const objUrl = URL.createObjectURL(blob)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Không thể đọc ảnh từ clipboard.'))
      el.src = objUrl
    })

    const natW = Math.max(1, img.naturalWidth || img.width || 400)
    const natH = Math.max(1, img.naturalHeight || img.height || 300)
    const scale = natW > maxWidth ? maxWidth / natW : 1
    const drawW = Math.max(1, Math.round(natW * scale))
    const drawH = Math.max(1, Math.round(natH * scale))

    const canvas = document.createElement('canvas')
    canvas.width = drawW
    canvas.height = drawH
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Không thể khởi tạo canvas xử lý ảnh.')
    ctx.drawImage(img, 0, 0, drawW, drawH)

    // WebP gives much smaller size for sharp problem statements; fallback to JPEG
    let dataUrl = canvas.toDataURL('image/webp', 0.84)
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.84)
    }

    // Default board display width capped nicely so pasted images fit the viewport
    const displayW = Math.min(520, drawW)
    const displayH = Math.round(displayW * (drawH / drawW))
    return { dataUrl, width: displayW, height: displayH }
  } finally {
    URL.revokeObjectURL(objUrl)
  }
}
