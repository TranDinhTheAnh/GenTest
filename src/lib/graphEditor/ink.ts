import { getStroke } from 'perfect-freehand'
import { hitTestInkShape } from './shapeRecognizer'
import type { InkStroke } from './types'

const round = (n: number) => Math.round(n * 10) / 10

export function resolveInkColor(color: string, theme: 'dark' | 'light'): string {
  if (color === 'adaptive') {
    return theme === 'dark' ? '#f8fafc' : '#0f172a'
  }
  return color
}

/**
 * Converts a polygon outline returned by `perfect-freehand` into a closed
 * smooth SVG path using midpoint quadratic Bézier curves.
 */
export function getSvgPathFromStroke(stroke: number[][]): string {
  if (!stroke.length) return ''
  const d = stroke.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length]
      acc.push(round(x0), round(y0), round((x0 + x1) / 2), round((y0 + y1) / 2))
      return acc
    },
    ['M', round(stroke[0][0]), round(stroke[0][1]), 'Q'] as (string | number)[],
  )
  d.push('Z')
  return d.join(' ')
}

/**
 * Builds a crisp, smooth Scrble Ink-style ballpoint stroke path using `perfect-freehand`.
 */
export function buildInkStrokePath(
  stroke: InkStroke,
  options?: { last?: boolean; hasRealPressure?: boolean },
): string {
  if (stroke.points.length === 0) return ''
  const pts = stroke.points.map((pt) => [pt.x, pt.y, pt.p])
  const hasRealPressure =
    options?.hasRealPressure ?? stroke.points.some((pt) => Math.abs(pt.p - 0.5) > 0.02)

  const outline = getStroke(pts, {
    size: stroke.size,
    thinning: 0.12,
    smoothing: 0.5,
    streamline: 0.45,
    simulatePressure: !hasRealPressure,
    last: options?.last ?? true,
    start: { cap: true, taper: 2 },
    end: { cap: true, taper: 3 },
  })

  return getSvgPathFromStroke(outline)
}

export function distancePointToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy
  if (lenSq < 0.0001) return Math.hypot(px - x1, py - y1)
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

export function hitTestInkStroke(
  stroke: InkStroke,
  wx: number,
  wy: number,
  eraserRadius: number,
): boolean {
  if (stroke.shape) {
    return hitTestInkShape(stroke.shape, stroke.size, wx, wy, eraserRadius)
  }
  const pts = stroke.points
  if (pts.length === 0) return false
  const strokeHalf = stroke.size * 0.85
  const threshold = eraserRadius + strokeHalf

  if (pts.length === 1) {
    return Math.hypot(wx - pts[0].x, wy - pts[0].y) <= threshold
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const d = distancePointToSegment(wx, wy, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y)
    if (d <= threshold) return true
  }
  return false
}

export interface InkBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export function getInkStrokeBounds(stroke: InkStroke): InkBounds {
  const pad = stroke.size * 1.1
  if (stroke.shape) {
    const s = stroke.shape
    if (s.type === 'line') {
      return {
        minX: Math.min(s.x1, s.x2) - pad,
        minY: Math.min(s.y1, s.y2) - pad,
        maxX: Math.max(s.x1, s.x2) + pad,
        maxY: Math.max(s.y1, s.y2) + pad,
      }
    }
    if (s.type === 'ellipse') {
      return {
        minX: s.cx - s.rx - pad,
        minY: s.cy - s.ry - pad,
        maxX: s.cx + s.rx + pad,
        maxY: s.cy + s.ry + pad,
      }
    }
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const p of s.points) {
      if (p.x < minX) minX = p.x
      if (p.y < minY) minY = p.y
      if (p.x > maxX) maxX = p.x
      if (p.y > maxY) maxY = p.y
    }
    return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad }
  }

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of stroke.points) {
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad }
}

export function getCombinedInkBounds(strokes: InkStroke[]): InkBounds | null {
  if (strokes.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const s of strokes) {
    const b = getInkStrokeBounds(s)
    if (b.minX < minX) minX = b.minX
    if (b.minY < minY) minY = b.minY
    if (b.maxX > maxX) maxX = b.maxX
    if (b.maxY > maxY) maxY = b.maxY
  }
  return { minX, minY, maxX, maxY }
}

export function boundsIntersect(a: InkBounds, b: InkBounds): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY
}

export function translateInkStroke(stroke: InkStroke, dx: number, dy: number): InkStroke {
  const points = stroke.points.map((p) => ({
    x: round(p.x + dx),
    y: round(p.y + dy),
    p: p.p,
  }))
  let shape = stroke.shape
  if (shape) {
    if (shape.type === 'line') {
      shape = {
        type: 'line',
        x1: round(shape.x1 + dx),
        y1: round(shape.y1 + dy),
        x2: round(shape.x2 + dx),
        y2: round(shape.y2 + dy),
      }
    } else if (shape.type === 'ellipse') {
      shape = {
        type: 'ellipse',
        cx: round(shape.cx + dx),
        cy: round(shape.cy + dy),
        rx: shape.rx,
        ry: shape.ry,
      }
    } else {
      shape = {
        type: 'polygon',
        points: shape.points.map((p) => ({ x: round(p.x + dx), y: round(p.y + dy) })),
        closed: true,
      }
    }
  }
  return { ...stroke, points, shape }
}
