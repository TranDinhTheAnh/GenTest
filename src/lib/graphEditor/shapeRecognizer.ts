import type { InkPoint, InkShape } from './types'

const round = (n: number) => Math.round(n * 10) / 10

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay)
}

function pointToSegDist(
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

function computePathLength(points: InkPoint[]): number {
  let len = 0
  for (let i = 1; i < points.length; i++) {
    len += dist(points[i - 1].x, points[i - 1].y, points[i].x, points[i].y)
  }
  return len
}

function getBounds(points: InkPoint[]) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of points) {
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY }
}

function rdpSimplify(points: InkPoint[], epsilon: number): InkPoint[] {
  if (points.length <= 2) return points
  const first = points[0]
  const last = points[points.length - 1]
  let maxD = -1
  let index = 0
  for (let i = 1; i < points.length - 1; i++) {
    const d = pointToSegDist(points[i].x, points[i].y, first.x, first.y, last.x, last.y)
    if (d > maxD) {
      maxD = d
      index = i
    }
  }
  if (maxD > epsilon) {
    const left = rdpSimplify(points.slice(0, index + 1), epsilon)
    const right = rdpSimplify(points.slice(index), epsilon)
    return [...left.slice(0, -1), ...right]
  }
  return [first, last]
}

function snapLineAngle(x1: number, y1: number, x2: number, y2: number): InkShape {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy)
  if (len < 1) {
    return { type: 'line', x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2) }
  }
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI
  const targets = [0, 45, 90, 135, 180, -180, -135, -90, -45]
  for (const t of targets) {
    if (Math.abs(angleDeg - t) <= 5) {
      const rad = (t * Math.PI) / 180
      return {
        type: 'line',
        x1: round(x1),
        y1: round(y1),
        x2: round(x1 + Math.cos(rad) * len),
        y2: round(y1 + Math.sin(rad) * len),
      }
    }
  }
  return { type: 'line', x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2) }
}

function angleBetween(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }): number {
  const v1x = a.x - b.x
  const v1y = a.y - b.y
  const v2x = c.x - b.x
  const v2y = c.y - b.y
  const l1 = Math.hypot(v1x, v1y)
  const l2 = Math.hypot(v2x, v2y)
  if (l1 < 0.001 || l2 < 0.001) return 180
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)))
  return (Math.acos(cos) * 180) / Math.PI
}

/**
 * Resamples a polyline to evenly spaced points along arc length so
 * fast straight edges and slow corners carry equal weight in shape fitting.
 */
function resamplePath(points: InkPoint[], targetCount: number): { x: number; y: number }[] {
  if (points.length <= 2) return points.map((p) => ({ x: p.x, y: p.y }))
  const totalLen = computePathLength(points)
  if (totalLen < 0.001) return [{ x: points[0].x, y: points[0].y }]

  const step = totalLen / (targetCount - 1)
  const out: { x: number; y: number }[] = [{ x: points[0].x, y: points[0].y }]
  let acc = 0
  let prev = { x: points[0].x, y: points[0].y }

  for (let i = 1; i < points.length; i++) {
    let curr = { x: points[i].x, y: points[i].y }
    let segLen = dist(prev.x, prev.y, curr.x, curr.y)
    while (acc + segLen >= step && out.length < targetCount - 1) {
      const remain = step - acc
      const t = segLen > 0.0001 ? remain / segLen : 0
      const nx = prev.x + (curr.x - prev.x) * t
      const ny = prev.y + (curr.y - prev.y) * t
      const nextPt = { x: nx, y: ny }
      out.push(nextPt)
      prev = nextPt
      segLen = dist(prev.x, prev.y, curr.x, curr.y)
      acc = 0
    }
    acc += segLen
    prev = curr
  }

  const last = points[points.length - 1]
  out.push({ x: last.x, y: last.y })
  return out
}

function polygonArea(pts: { x: number; y: number }[]): number {
  let sum = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    sum += a.x * b.y - b.x * a.y
  }
  return Math.abs(sum) * 0.5
}

function meanDistToRect(
  pts: { x: number; y: number }[],
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): number {
  const w = Math.max(1, maxX - minX)
  const h = Math.max(1, maxY - minY)
  const norm = Math.max(w, h)
  let sum = 0
  for (const p of pts) {
    const dLeft = Math.abs(p.x - minX)
    const dRight = Math.abs(p.x - maxX)
    const dTop = Math.abs(p.y - minY)
    const dBottom = Math.abs(p.y - maxY)
    const d = Math.min(dLeft, dRight, dTop, dBottom)
    sum += d / norm
  }
  return sum / pts.length
}

function meanDistToEllipse(
  pts: { x: number; y: number }[],
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): number {
  let sum = 0
  for (const p of pts) {
    const nx = (p.x - cx) / rx
    const ny = (p.y - cy) / ry
    const r = Math.hypot(nx, ny)
    sum += Math.abs(r - 1)
  }
  return sum / pts.length
}

function mergeCloseVertices(
  verts: InkPoint[],
  minDist: number,
): InkPoint[] {
  if (verts.length <= 3) return verts
  const out: InkPoint[] = [verts[0]]
  for (let i = 1; i < verts.length; i++) {
    const last = out[out.length - 1]
    if (dist(last.x, last.y, verts[i].x, verts[i].y) >= minDist) {
      out.push(verts[i])
    }
  }
  while (
    out.length > 3 &&
    dist(out[0].x, out[0].y, out[out.length - 1].x, out[out.length - 1].y) < minDist
  ) {
    out.pop()
  }
  return out
}

function simplifyClosedPolygon(points: InkPoint[], maxDim: number): InkPoint[] {
  // Find two farthest points (approximate diameter) so RDP never gets a degenerate start===end segment
  let idxA = 0
  let bestD = -1
  for (let i = 1; i < points.length; i++) {
    const d = dist(points[0].x, points[0].y, points[i].x, points[i].y)
    if (d > bestD) {
      bestD = d
      idxA = i
    }
  }
  let idxB = 0
  bestD = -1
  for (let i = 0; i < points.length; i++) {
    const d = dist(points[idxA].x, points[idxA].y, points[i].x, points[i].y)
    if (d > bestD) {
      bestD = d
      idxB = i
    }
  }
  const i1 = Math.min(idxA, idxB)
  const i2 = Math.max(idxA, idxB)
  const half1 = points.slice(i1, i2 + 1)
  const half2 = [...points.slice(i2), ...points.slice(0, i1 + 1)]

  const eps = maxDim * 0.08
  const s1 = rdpSimplify(half1, eps)
  const s2 = rdpSimplify(half2, eps)
  const combined = [...s1.slice(0, -1), ...s2.slice(0, -1)]
  const merged = mergeCloseVertices(combined, maxDim * 0.12)

  // Iteratively drop nearly collinear vertices (e.g. start point in middle of an edge)
  let verts = merged
  let changed = true
  while (changed && verts.length > 3) {
    changed = false
    const next: InkPoint[] = []
    for (let i = 0; i < verts.length; i++) {
      const prev = verts[(i - 1 + verts.length) % verts.length]
      const curr = verts[i]
      const nxt = verts[(i + 1) % verts.length]
      if (angleBetween(prev, curr, nxt) > 148) {
        changed = true
      } else {
        next.push(curr)
      }
    }
    verts = next
  }
  return verts
}

function makeRectShape(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): InkShape {
  const w0 = maxX - minX
  const h0 = maxY - minY
  const maxDim = Math.max(w0, h0)
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  const aspect = Math.min(w0, h0) / Math.max(1, maxDim)
  const w = aspect >= 0.82 ? maxDim : w0
  const h = aspect >= 0.82 ? maxDim : h0
  return {
    type: 'polygon',
    points: [
      { x: round(cx - w / 2), y: round(cy - h / 2) },
      { x: round(cx + w / 2), y: round(cy - h / 2) },
      { x: round(cx + w / 2), y: round(cy + h / 2) },
      { x: round(cx - w / 2), y: round(cy + h / 2) },
    ],
    closed: true,
  }
}

/**
 * Recognizes simple geometric shapes when the user draws and holds briefly at the end of a stroke.
 * Uses uniform resampling, diameter-split RDP for closed polygons, area ratio, and best-fit scoring.
 */
export function recognizeInkShape(points: InkPoint[]): InkShape | null {
  if (points.length < 4) return null
  const start = points[0]
  const end = points[points.length - 1]
  const pathLen = computePathLength(points)
  if (pathLen < 22) return null

  const straightDist = dist(start.x, start.y, end.x, end.y)

  // 1) Straight line segment
  if (straightDist / pathLen >= 0.88) {
    let maxDev = 0
    for (const p of points) {
      const d = pointToSegDist(p.x, p.y, start.x, start.y, end.x, end.y)
      if (d > maxDev) maxDev = d
    }
    if (maxDev <= Math.max(8, straightDist * 0.08)) {
      return snapLineAngle(start.x, start.y, end.x, end.y)
    }
  }

  // 2) Closed shape checks
  const bounds = getBounds(points)
  const maxDim = Math.max(bounds.w, bounds.h)
  if (maxDim < 20 || points.length < 8) return null
  if (straightDist > Math.max(24, maxDim * 0.24)) return null

  const resampled = resamplePath(points, 64)
  const bboxArea = Math.max(1, bounds.w * bounds.h)
  const fillRatio = polygonArea(resampled) / bboxArea

  const cx = (bounds.minX + bounds.maxX) / 2
  const cy = (bounds.minY + bounds.maxY) / 2
  const rx = bounds.w / 2
  const ry = bounds.h / 2

  const rectErr = meanDistToRect(resampled, bounds.minX, bounds.minY, bounds.maxX, bounds.maxY)
  const ellipseErr =
    rx >= 8 && ry >= 8 ? meanDistToEllipse(resampled, cx, cy, rx, ry) : Infinity

  // Simplify closed contour without degenerate start===end segment
  const verts = simplifyClosedPolygon(points, maxDim)

  // Triangle check (when contour clearly simplifies to 3 corners)
  if (verts.length === 3) {
    let triErr = 0
    for (const p of resampled) {
      const d0 = pointToSegDist(p.x, p.y, verts[0].x, verts[0].y, verts[1].x, verts[1].y)
      const d1 = pointToSegDist(p.x, p.y, verts[1].x, verts[1].y, verts[2].x, verts[2].y)
      const d2 = pointToSegDist(p.x, p.y, verts[2].x, verts[2].y, verts[0].x, verts[0].y)
      triErr += Math.min(d0, d1, d2) / maxDim
    }
    triErr /= resampled.length
    if (triErr <= 0.08 && triErr < ellipseErr) {
      return {
        type: 'polygon',
        points: verts.map((v) => ({ x: round(v.x), y: round(v.y) })),
        closed: true,
      }
    }
  }

  // Axis-aligned square / rectangle check using corner count, fill ratio & best-fit comparison
  const looksLike4Corners =
    verts.length === 4 &&
    verts.every((v, idx, arr) => {
      const prev = arr[(idx - 1 + arr.length) % arr.length]
      const next = arr[(idx + 1) % arr.length]
      const ang = angleBetween(prev, v, next)
      return ang >= 60 && ang <= 122
    })

  // Square/rectangle fillRatio is typically ~0.88–1.0; circle/ellipse is ~0.785
  const strongRectFit = rectErr <= 0.075 && fillRatio >= 0.84
  if ((looksLike4Corners && rectErr <= ellipseErr * 1.15) || (strongRectFit && rectErr < ellipseErr)) {
    return makeRectShape(bounds.minX, bounds.minY, bounds.maxX, bounds.maxY)
  }

  // Circle / Ellipse check with tighter threshold so slightly rounded squares aren't swallowed
  if (ellipseErr <= 0.135 && ellipseErr <= rectErr && rx >= 8 && ry >= 8) {
    const ratio = Math.min(rx, ry) / Math.max(rx, ry)
    const finalR = (rx + ry) / 2
    return {
      type: 'ellipse',
      cx: round(cx),
      cy: round(cy),
      rx: round(ratio >= 0.82 ? finalR : rx),
      ry: round(ratio >= 0.82 ? finalR : ry),
    }
  }

  // Fallback for slightly skewed 4-corner shapes drawn as rectangles
  if (looksLike4Corners && rectErr <= 0.11) {
    return makeRectShape(bounds.minX, bounds.minY, bounds.maxX, bounds.maxY)
  }

  return null
}

export function hitTestInkShape(
  shape: InkShape,
  size: number,
  wx: number,
  wy: number,
  eraserRadius: number,
): boolean {
  const threshold = eraserRadius + size * 0.8
  if (shape.type === 'line') {
    return pointToSegDist(wx, wy, shape.x1, shape.y1, shape.x2, shape.y2) <= threshold
  }
  if (shape.type === 'polygon') {
    const pts = shape.points
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % pts.length]
      if (pointToSegDist(wx, wy, a.x, a.y, b.x, b.y) <= threshold) return true
    }
    return false
  }
  // Ellipse boundary hit-test (approximate using radial distance in normalized space)
  const rx = Math.max(1, shape.rx)
  const ry = Math.max(1, shape.ry)
  const nx = (wx - shape.cx) / rx
  const ny = (wy - shape.cy) / ry
  const r = Math.hypot(nx, ny)
  const avgR = (rx + ry) / 2
  const approxDist = Math.abs(r - 1) * avgR
  return approxDist <= threshold
}
