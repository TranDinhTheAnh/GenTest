import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  boundsIntersect,
  buildInkStrokePath,
  getCombinedInkBounds,
  getInkStrokeBounds,
  hitTestInkStroke,
  resolveInkColor,
} from '../../lib/graphEditor/ink'
import {
  CODE_HEADER_HEIGHT,
  CODE_PAD_X,
  CODE_PAD_Y,
  GRID_INDEX_H,
  GRID_INDEX_W,
  computeResizedDims,
  getBoardElementBounds,
  getCodeBoxSize,
  getCombinedElementsBounds,
  getDsBoxSize,
  getElementScale,
  getGridBoxSize,
  getTextBoxSize,
  parseDsValues,
  parseGridValues,
  resizeBoardElement,
  type ResizeMode,
} from '../../lib/graphEditor/boardElements'
import {
  getCodeLangBadge,
  getCodeTokenColors,
  tokenizeCodeLine,
} from '../../lib/graphEditor/codeHighlight'
import { recognizeInkShape } from '../../lib/graphEditor/shapeRecognizer'
import {
  CELL_HIGHLIGHT_COLORS,
  type AlgoStep,
  type BoardBackground,
  type BoardElement,
  type CanvasTool,
  type CodeBoardElement,
  type CodeLang,
  type DsBoardElement,
  type GraphEdge,
  type GraphNode,
  type GraphState,
  type GridBoardElement,
  type InkPoint,
  type InkStroke,
  type TextBoardElement,
  type TextSize,
} from '../../lib/graphEditor/types'

const NODE_RADIUS = 22

export interface SelectedItem {
  kind: 'node' | 'edge'
  id: string
}

function safeSetPointerCapture(el: Element | null | undefined, pointerId: number) {
  if (!el || typeof el.setPointerCapture !== 'function') return
  try {
    el.setPointerCapture(pointerId)
  } catch {
    // Ignore driver-specific stylus errors (e.g. InvalidStateError / NotFoundError)
  }
}

interface GraphCanvas2DProps {
  state: GraphState
  theme: 'dark' | 'light'
  tool: CanvasTool
  physics: boolean
  background: BoardBackground
  selected: SelectedItem | null
  algoStep?: AlgoStep | null
  fitTick: number
  inkStrokes: InkStroke[]
  inkVisible: boolean
  inkColor: string
  inkSize: number
  selectedInkIds: string[]
  elements: BoardElement[]
  selectedElementIds: string[]
  selectedNodeIds: string[]
  svgExportRef?: React.MutableRefObject<SVGSVGElement | null>
  viewportCenterRef?: React.MutableRefObject<(() => { x: number; y: number }) | null>
  onSelect: (item: SelectedItem | null) => void
  onMoveNode: (id: string, x: number, y: number) => void
  onMoveNodes: (ids: string[], dx: number, dy: number) => void
  onApplyPositions: (positions: Record<string, { x: number; y: number }>) => void
  onAddNode: (x: number, y: number) => void
  onAddEdge: (source: string, target: string) => string | void
  onDeleteNode: (id: string) => void
  onDeleteEdge: (id: string) => void
  onRenameNode: (id: string, label: string) => void
  onUpdateEdgeWeight: (id: string, weight: number | undefined) => void
  onTogglePinNode: (id: string) => void
  onReverseEdge: (id: string) => void
  onAddInkStroke: (stroke: InkStroke) => void
  onEraseInkStrokes: (ids: string[]) => void
  onSelectInkIds: (ids: string[]) => void
  onMoveInkStrokes: (ids: string[], dx: number, dy: number) => void
  onSelectElementIds: (ids: string[]) => void
  onSelectNodeIds: (ids: string[]) => void
  onMoveElements: (ids: string[], dx: number, dy: number) => void
  onResizeElement: (id: string, width: number, height: number) => void
  onUpdateElement: (el: BoardElement) => void
  onAddText?: (x: number, y: number, content: string) => void
  onDuplicateElement?: (id: string) => void
  onDeleteElements?: (ids: string[]) => void
}

interface EdgeCurveMeta {
  edge: GraphEdge
  indexInGroup: number
  groupSize: number
  isSelfLoop: boolean
}

type ContextMenuState =
  | { kind: 'node'; id: string; clientX: number; clientY: number }
  | { kind: 'edge'; id: string; clientX: number; clientY: number }

type InlineEditState =
  | { kind: 'node'; id: string; value: string; x: number; y: number }
  | { kind: 'edge'; id: string; value: string; x: number; y: number }

function buildCurveGroups(edges: GraphEdge[], directed: boolean): EdgeCurveMeta[] {
  const groups = new Map<string, GraphEdge[]>()
  for (const e of edges) {
    const key =
      e.source === e.target
        ? `loop:${e.source}`
        : directed
          ? `${e.source}->${e.target}`
          : [e.source, e.target].sort().join('--')
    const arr = groups.get(key) ?? []
    arr.push(e)
    groups.set(key, arr)
  }

  const hasEdgePair = new Set<string>()
  for (const e of edges) {
    if (e.source !== e.target) hasEdgePair.add(`${e.source}->${e.target}`)
  }

  return edges.map((edge) => {
    const isSelfLoop = edge.source === edge.target
    const key = isSelfLoop
      ? `loop:${edge.source}`
      : directed
        ? `${edge.source}->${edge.target}`
        : [edge.source, edge.target].sort().join('--')
    const group = groups.get(key) ?? [edge]
    const indexInGroup = group.indexOf(edge)
    const hasReverse =
      directed && !isSelfLoop && hasEdgePair.has(`${edge.target}->${edge.source}`)
    return {
      edge,
      indexInGroup,
      groupSize: hasReverse && group.length === 1 ? 2 : group.length,
      isSelfLoop,
    }
  })
}

function getPalette(theme: 'dark' | 'light') {
  return theme === 'dark'
    ? {
        bg: '#0f141c',
        grid: 'rgba(148,163,184,0.08)',
        nodeFill: '#1c2533',
        nodeStroke: '#64748b',
        nodeText: '#f1f5f9',
        edge: '#64748b',
        edgeHover: '#93c5fd',
        edgeLabelBg: '#131922',
        edgeLabelText: '#e2e8f0',
        active: '#3b82f6',
        visited: '#10b981',
        frontier: '#f59e0b',
        rejected: '#ef4444',
        selected: '#60a5fa',
        badgeBg: '#1e293b',
        badgeText: '#93c5fd',
        pin: '#f59e0b',
      }
    : {
        bg: '#f8fafc',
        grid: 'rgba(15,23,42,0.06)',
        nodeFill: '#ffffff',
        nodeStroke: '#64748b',
        nodeText: '#0f172a',
        edge: '#64748b',
        edgeHover: '#1d4ed8',
        edgeLabelBg: '#ffffff',
        edgeLabelText: '#1e293b',
        active: '#1d4ed8',
        visited: '#059669',
        frontier: '#d97706',
        rejected: '#dc2626',
        selected: '#1d4ed8',
        badgeBg: '#eff6ff',
        badgeText: '#1d4ed8',
        pin: '#d97706',
      }
}

export default function GraphCanvas2D({
  state,
  theme,
  tool,
  physics,
  background,
  selected,
  algoStep,
  fitTick,
  inkStrokes,
  inkVisible,
  inkColor,
  inkSize,
  selectedInkIds,
  elements,
  selectedElementIds,
  selectedNodeIds,
  svgExportRef,
  viewportCenterRef,
  onSelect,
  onMoveNode,
  onMoveNodes,
  onApplyPositions,
  onAddNode,
  onAddEdge,
  onDeleteNode,
  onDeleteEdge,
  onRenameNode,
  onUpdateEdgeWeight,
  onTogglePinNode,
  onReverseEdge,
  onAddInkStroke,
  onEraseInkStrokes,
  onSelectInkIds,
  onMoveInkStrokes,
  onSelectElementIds,
  onSelectNodeIds,
  onMoveElements,
  onResizeElement,
  onUpdateElement,
  onAddText,
}: GraphCanvas2DProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const pal = getPalette(theme)

  useEffect(() => {
    if (svgExportRef) {
      svgExportRef.current = svgRef.current
    }
    return () => {
      if (svgExportRef) {
        svgExportRef.current = null
      }
    }
  }, [svgExportRef])

  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [prevFitTick, setPrevFitTick] = useState(fitTick)

  if (fitTick !== prevFitTick) {
    setPrevFitTick(fitTick)
    setPan({ x: 0, y: 0 })
    setZoom(1)
  }

  // Click-to-connect pending source node (CS Academy draw workflow)
  const [pendingSourceId, setPendingSourceId] = useState<string | null>(null)
  const [cursorWorld, setCursorWorld] = useState<{ x: number; y: number } | null>(null)
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null)
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null)
  const [inlineEdit, setInlineEdit] = useState<InlineEditState | null>(null)
  const inlineInputRef = useRef<HTMLInputElement | null>(null)

  // Freehand ink drawing state (for tablet / stylus teaching annotations)
  const isInkTool =
    tool === 'pen' ||
    tool === 'eraser' ||
    tool === 'ink-select' ||
    tool === 'text' ||
    tool === 'laser' ||
    tool === 'hand'

  // Ephemeral laser pointer trail (never saved to inkStrokes or Undo history)
  const laserPointsRef = useRef<{ x: number; y: number; t: number }[]>([])
  const laserRafRef = useRef<number | null>(null)
  const [laserFrame, setLaserFrame] = useState<{ points: { x: number; y: number; t: number }[]; now: number }>({
    points: [],
    now: 0,
  })
  const isLaserDownRef = useRef(false)

  const scheduleLaserTick = useCallback(() => {
    if (laserRafRef.current !== null) return
    const tick = () => {
      const now = performance.now()
      const maxAge = 1200
      const alive = laserPointsRef.current.filter((pt) => now - pt.t < maxAge)
      laserPointsRef.current = alive
      setLaserFrame({ points: alive, now })
      if (alive.length > 0) {
        laserRafRef.current = window.requestAnimationFrame(tick)
      } else {
        laserRafRef.current = null
      }
    }
    laserRafRef.current = window.requestAnimationFrame(tick)
  }, [])

  useEffect(() => {
    return () => {
      if (laserRafRef.current !== null) {
        window.cancelAnimationFrame(laserRafRef.current)
      }
    }
  }, [])
  const [spaceHeld, setSpaceHeld] = useState(false)
  const [activeStroke, setActiveStroke] = useState<InkStroke | null>(null)
  const activeStrokeRef = useRef<InkStroke | null>(null)
  const isErasingRef = useRef(false)
  const erasedIdsRef = useRef<Set<string>>(new Set())
  const [eraserCursor, setEraserCursor] = useState<{ x: number; y: number } | null>(null)
  const inkStrokesRef = useRef(inkStrokes)

  // Hold-to-snap timer (~450ms pause at end of pen stroke)
  const snapTimerRef = useRef<number | null>(null)
  const lastSnapClientRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 })

  const clearSnapTimer = useCallback(() => {
    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current)
      snapTimerRef.current = null
    }
  }, [])

  const scheduleHoldToSnap = useCallback(
    (clientX: number, clientY: number) => {
      clearSnapTimer()
      lastSnapClientRef.current = { x: clientX, y: clientY }
      snapTimerRef.current = window.setTimeout(() => {
        const curr = activeStrokeRef.current
        if (!curr || curr.kind !== 'pen' || curr.shape) return
        const snapped = recognizeInkShape(curr.points)
        if (snapped) {
          const updated: InkStroke = { ...curr, shape: snapped }
          activeStrokeRef.current = updated
          setActiveStroke(updated)
        }
      }, 450)
    },
    [clearSnapTimer],
  )

  useEffect(() => () => clearSnapTimer(), [clearSnapTimer])

  // Rectangular selection (marquee) & group drag state
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(
    null,
  )
  const marqueeRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null)
  const [inkMoveOffset, setInkMoveOffset] = useState<{ dx: number; dy: number } | null>(null)
  const inkDragRef = useRef<{
    startX: number
    startY: number
    dx: number
    dy: number
    pointerId?: number
    captured?: boolean
  } | null>(null)
  const elementsRef = useRef(elements)

  useEffect(() => {
    elementsRef.current = elements
  }, [elements])

  // Board element resize drag state (horizontal / vertical / uniform corner)
  const resizeDragRef = useRef<{
    id: string
    mode: ResizeMode
    origX: number
    origY: number
    origW: number
    origH: number
    currW: number
    currH: number
  } | null>(null)
  const [resizePreview, setResizePreview] = useState<{
    id: string
    width: number
    height: number
  } | null>(null)

  // Floating inline editor for Code / DS / Text / DP Grid elements
  const [elementEdit, setElementEdit] = useState<
    | {
        kind: 'code'
        id: string
        lang: CodeLang
        content: string
        x: number
        y: number
      }
    | {
        kind: 'ds'
        id: string
        title: string
        rawItems: string
        indexBase: 0 | 1
        showIndex: boolean
        x: number
        y: number
      }
    | {
        kind: 'text-new'
        worldX: number
        worldY: number
        content: string
        x: number
        y: number
      }
    | {
        kind: 'text'
        id: string
        content: string
        color: string
        size: TextSize
        x: number
        y: number
      }
    | {
        kind: 'dp-grid'
        id: string
        title: string
        rows: number
        cols: number
        rawCells: string
        indexBase: 0 | 1
        showIndex: boolean
        x: number
        y: number
      }
    | null
  >(null)

  // Cell quick-edit popover (highlight color / pointer)
  const [dsCellEdit, setDsCellEdit] = useState<{
    id: string
    idx: number
    ptrInput: string
    x: number
    y: number
  } | null>(null)

  // In-place inline input when double-clicking a DS cell or pushing a new cell
  const [dsCellInlineEdit, setDsCellInlineEdit] = useState<{
    id: string
    idx: number
    value: string
    fallbackValue: string
    left: number
    top: number
    width: number
    height: number
  } | null>(null)
  const dsCellInputRef = useRef<HTMLInputElement | null>(null)

  const [gridCellEdit, setGridCellEdit] = useState<{
    id: string
    r: number
    c: number
    value: string
    x: number
    y: number
  } | null>(null)

  const dsCellClickRef = useRef<{ id: string; idx: number; startClientX: number; startClientY: number } | null>(null)
  const gridCellClickRef = useRef<{ id: string; r: number; c: number; startClientX: number; startClientY: number } | null>(null)

  const selectedInkSet = useMemo(() => new Set(selectedInkIds), [selectedInkIds])
  const selectedElementSet = useMemo(() => new Set(selectedElementIds), [selectedElementIds])
  const selectedNodeSet = useMemo(() => new Set(selectedNodeIds), [selectedNodeIds])

  const selectedCombinedBounds = useMemo(() => {
    const strokeBounds =
      selectedInkIds.length > 0 && inkVisible
        ? getCombinedInkBounds(inkStrokes.filter((s) => selectedInkSet.has(s.id)))
        : null
    const elemBounds =
      selectedElementIds.length > 0
        ? getCombinedElementsBounds(
            elements
              .filter((el) => selectedElementSet.has(el.id))
              .map((el) => {
                if (resizePreview && resizePreview.id === el.id) {
                  return resizeBoardElement(el, resizePreview.width, resizePreview.height)
                }
                return el
              }),
          )
        : null
    let nodeBounds: { minX: number; minY: number; maxX: number; maxY: number } | null = null
    if (selectedNodeIds.length > 0) {
      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity
      for (const n of state.nodes) {
        if (!selectedNodeSet.has(n.id)) continue
        if (n.x - NODE_RADIUS < minX) minX = n.x - NODE_RADIUS
        if (n.y - NODE_RADIUS < minY) minY = n.y - NODE_RADIUS
        if (n.x + NODE_RADIUS > maxX) maxX = n.x + NODE_RADIUS
        if (n.y + NODE_RADIUS > maxY) maxY = n.y + NODE_RADIUS
      }
      if (Number.isFinite(minX)) {
        nodeBounds = { minX, minY, maxX, maxY }
      }
    }

    const list = [strokeBounds, elemBounds, nodeBounds].filter(
      (b): b is { minX: number; minY: number; maxX: number; maxY: number } => b !== null,
    )
    if (list.length === 0) return null
    return {
      minX: Math.min(...list.map((b) => b.minX)),
      minY: Math.min(...list.map((b) => b.minY)),
      maxX: Math.max(...list.map((b) => b.maxX)),
      maxY: Math.max(...list.map((b) => b.maxY)),
    }
  }, [
    inkStrokes,
    selectedInkIds.length,
    selectedInkSet,
    inkVisible,
    elements,
    selectedElementIds.length,
    selectedElementSet,
    state.nodes,
    selectedNodeIds.length,
    selectedNodeSet,
    resizePreview,
  ])

  const singleSelectedElement = useMemo(() => {
    if (selectedInkIds.length > 0 || selectedNodeIds.length > 0 || selectedElementIds.length !== 1) {
      return null
    }
    return elements.find((el) => el.id === selectedElementIds[0]) ?? null
  }, [selectedInkIds.length, selectedNodeIds.length, selectedElementIds, elements])

  useEffect(() => {
    if (!viewportCenterRef) return
    viewportCenterRef.current = () => ({
      x: Math.round((-pan.x / zoom) * 10) / 10,
      y: Math.round((-pan.y / zoom) * 10) / 10,
    })
    return () => {
      viewportCenterRef.current = null
    }
  }, [viewportCenterRef, pan.x, pan.y, zoom])

  useEffect(() => {
    inkStrokesRef.current = inkStrokes
  }, [inkStrokes])

  const getPointPressure = (e: { pointerType?: string; pressure?: number }): number => {
    if (e.pointerType === 'pen' && Number.isFinite(e.pressure) && (e.pressure ?? 0) > 0) {
      return Math.max(0.1, Math.min(1, e.pressure!))
    }
    return 0.5
  }

  const isStylusEraser = (e: React.PointerEvent): boolean =>
    e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) === 32)

  const [dragState, setDragState] = useState<
    | {
        kind: 'node'
        id: string
        startClientX: number
        startClientY: number
        origX: number
        origY: number
        moved: boolean
      }
    | {
        kind: 'pan'
        startClientX: number
        startClientY: number
        origPanX: number
        origPanY: number
        moved: boolean
      }
    | {
        kind: 'edge'
        sourceId: string
        currX: number
        currY: number
      }
    | null
  >(null)

  const [prevTool, setPrevTool] = useState(tool)
  if (tool !== prevTool) {
    setPrevTool(tool)
    setPendingSourceId(null)
    setContextMenu(null)
  }

  // Focus inline edit input when opened
  useEffect(() => {
    if (!inlineEdit) return
    const raf = window.requestAnimationFrame(() => {
      inlineInputRef.current?.focus()
      inlineInputRef.current?.select()
    })
    return () => window.cancelAnimationFrame(raf)
  }, [inlineEdit])

  useEffect(() => {
    if (!dsCellInlineEdit) return
    const raf = window.requestAnimationFrame(() => {
      dsCellInputRef.current?.focus()
      dsCellInputRef.current?.select()
    })
    return () => window.cancelAnimationFrame(raf)
  }, [dsCellInlineEdit?.id, dsCellInlineEdit?.idx])

  // Escape cancels pending edge, context menu, inline edit; Space enables temporary pan
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      const isEditingText = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      if (e.code === 'Space' && !isEditingText) {
        setSpaceHeld(true)
      }
      if (e.key === 'Escape') {
        setPendingSourceId(null)
        setContextMenu(null)
        setInlineEdit(null)
        setElementEdit(null)
        setDsCellInlineEdit(null)
        setDragState(null)
        clearSnapTimer()
        activeStrokeRef.current = null
        setActiveStroke(null)
        isErasingRef.current = false
        erasedIdsRef.current.clear()
        marqueeRef.current = null
        setMarquee(null)
        inkDragRef.current = null
        setInkMoveOffset(null)
        resizeDragRef.current = null
        setResizePreview(null)
        onSelectInkIds([])
        onSelectElementIds([])
        onSelectNodeIds([])
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpaceHeld(false)
      }
    }
    const onBlur = () => setSpaceHeld(false)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [clearSnapTimer, onSelectInkIds, onSelectElementIds, onSelectNodeIds])

  // Close context menu on outside pointer down
  useEffect(() => {
    if (!contextMenu) return
    const close = () => setContextMenu(null)
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [contextMenu])

  // Live force-directed physics loop (CS Academy feel)
  const stateRef = useRef(state)
  const draggingNodeIdRef = useRef<string | null>(null)
  const onApplyPositionsRef = useRef(onApplyPositions)
  const velRef = useRef<Map<string, { vx: number; vy: number }>>(new Map())
  const wakeTickRef = useRef(0)

  useEffect(() => {
    stateRef.current = state
    wakeTickRef.current++
  }, [state])

  useEffect(() => {
    onApplyPositionsRef.current = onApplyPositions
  }, [onApplyPositions])

  useEffect(() => {
    draggingNodeIdRef.current = dragState?.kind === 'node' ? dragState.id : null
    if (dragState?.kind === 'node') {
      wakeTickRef.current++
    }
  }, [dragState])

  useEffect(() => {
    if (!physics) return
    let rafId = 0
    let lastWake = -1
    let idleFrames = 0

    const stepPhysics = () => {
      const current = stateRef.current
      const nodes = current.nodes
      const edges = current.edges
      const n = nodes.length
      if (n <= 1) {
        rafId = window.requestAnimationFrame(stepPhysics)
        return
      }

      if (lastWake !== wakeTickRef.current) {
        lastWake = wakeTickRef.current
        idleFrames = 0
      }

      // Skip updating if completely settled and not dragging
      if (idleFrames > 45 && !draggingNodeIdRef.current) {
        rafId = window.requestAnimationFrame(stepPhysics)
        return
      }

      const vels = velRef.current
      const idxMap = new Map<string, number>()
      nodes.forEach((node, i) => {
        idxMap.set(node.id, i)
        if (!vels.has(node.id)) vels.set(node.id, { vx: 0, vy: 0 })
      })

      const forces = nodes.map(() => ({ fx: 0, fy: 0 }))
      const repulsion = 5200
      const springLen = 115
      const springK = 0.045
      const gravity = 0.012

      // Repulsion between all node pairs
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const dx = nodes[i].x - nodes[j].x
          const dy = nodes[i].y - nodes[j].y
          const distSq = Math.max(400, dx * dx + dy * dy)
          const dist = Math.sqrt(distSq)
          const f = repulsion / distSq
          const fx = (dx / dist) * f
          const fy = (dy / dist) * f
          forces[i].fx += fx
          forces[i].fy += fy
          forces[j].fx -= fx
          forces[j].fy -= fy
        }
      }

      // Spring attraction along edges
      for (const e of edges) {
        if (e.source === e.target) continue
        const u = idxMap.get(e.source)
        const v = idxMap.get(e.target)
        if (u === undefined || v === undefined) continue
        const dx = nodes[v].x - nodes[u].x
        const dy = nodes[v].y - nodes[u].y
        const dist = Math.hypot(dx, dy) || 1
        const stretch = dist - springLen
        const f = stretch * springK
        const fx = (dx / dist) * f
        const fy = (dy / dist) * f
        forces[u].fx += fx
        forces[u].fy += fy
        forces[v].fx -= fx
        forces[v].fy -= fy
      }

      // Gentle pull toward center
      for (let i = 0; i < n; i++) {
        forces[i].fx -= nodes[i].x * gravity
        forces[i].fy -= nodes[i].y * gravity
      }

      const draggedId = draggingNodeIdRef.current
      let maxMove = 0
      const nextPos: Record<string, { x: number; y: number }> = {}

      for (let i = 0; i < n; i++) {
        const node = nodes[i]
        const v = vels.get(node.id)!
        if (node.pinned || node.id === draggedId) {
          v.vx = 0
          v.vy = 0
          continue
        }
        v.vx = (v.vx + forces[i].fx) * 0.78
        v.vy = (v.vy + forces[i].fy) * 0.78
        const speed = Math.hypot(v.vx, v.vy)
        const maxStep = 14
        if (speed > maxStep) {
          v.vx = (v.vx / speed) * maxStep
          v.vy = (v.vy / speed) * maxStep
        }
        const nx = node.x + v.vx
        const ny = node.y + v.vy
        const moved = Math.hypot(v.vx, v.vy)
        if (moved > maxMove) maxMove = moved
        if (moved > 0.12) {
          nextPos[node.id] = { x: Math.round(nx * 10) / 10, y: Math.round(ny * 10) / 10 }
        }
      }

      if (Object.keys(nextPos).length > 0) {
        onApplyPositionsRef.current(nextPos)
      }

      if (maxMove < 0.35) {
        idleFrames++
      } else {
        idleFrames = 0
      }

      rafId = window.requestAnimationFrame(stepPhysics)
    }

    rafId = window.requestAnimationFrame(stepPhysics)
    return () => window.cancelAnimationFrame(rafId)
  }, [physics])

  const nodeMap = useMemo(() => {
    const map = new Map<string, GraphNode>()
    const dx = inkMoveOffset?.dx ?? 0
    const dy = inkMoveOffset?.dy ?? 0
    for (const n of state.nodes) {
      if ((dx || dy) && selectedNodeSet.has(n.id)) {
        map.set(n.id, { ...n, x: n.x + dx, y: n.y + dy })
      } else {
        map.set(n.id, n)
      }
    }
    return map
  }, [state.nodes, inkMoveOffset, selectedNodeSet])

  const curves = useMemo(
    () => buildCurveGroups(state.edges, state.config.directed),
    [state.edges, state.config.directed],
  )

  const activeNodeSet = useMemo(() => new Set(algoStep?.activeNodes ?? []), [algoStep])
  const visitedNodeSet = useMemo(() => new Set(algoStep?.visitedNodes ?? []), [algoStep])
  const frontierNodeSet = useMemo(() => new Set(algoStep?.frontierNodes ?? []), [algoStep])
  const activeEdgeSet = useMemo(() => new Set(algoStep?.activeEdges ?? []), [algoStep])
  const treeEdgeSet = useMemo(() => new Set(algoStep?.treeEdges ?? []), [algoStep])
  const rejectedEdgeSet = useMemo(() => new Set(algoStep?.rejectedEdges ?? []), [algoStep])

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current
      if (!svg) return { x: 0, y: 0 }
      const rect = svg.getBoundingClientRect()
      const sx = clientX - rect.left - rect.width / 2 - pan.x
      const sy = clientY - rect.top - rect.height / 2 - pan.y
      return { x: sx / zoom, y: sy / zoom }
    },
    [pan.x, pan.y, zoom],
  )

  const worldToContainerPx = useCallback(
    (wx: number, wy: number) => {
      const svg = svgRef.current
      if (!svg) return { x: 0, y: 0 }
      const rect = svg.getBoundingClientRect()
      return {
        x: rect.width / 2 + pan.x + wx * zoom,
        y: rect.height / 2 + pan.y + wy * zoom,
      }
    },
    [pan.x, pan.y, zoom],
  )

  const openDsCellInlineEdit = useCallback(
    (ds: DsBoardElement, idx: number) => {
      const { cellW, cellH, topOffset } = getDsBoxSize(ds)
      const { sx, sy } = getElementScale(ds)
      const count = Math.max(1, ds.items.length)
      let localX = 0
      let localY = 0
      if (ds.dsKind === 'stack') {
        const revIdx = count - 1 - idx
        localX = 6
        localY = topOffset + revIdx * cellH
      } else {
        localX = 4 + idx * cellW
        localY = topOffset
      }
      const p1 = worldToContainerPx(ds.x + localX * sx, ds.y + localY * sy)
      const p2 = worldToContainerPx(ds.x + (localX + cellW) * sx, ds.y + (localY + cellH) * sy)
      const val = ds.items[idx] ?? ''
      setDsCellEdit(null)
      setGridCellEdit(null)
      setElementEdit(null)
      setDsCellInlineEdit({
        id: ds.id,
        idx,
        value: val,
        fallbackValue: val,
        left: p1.x,
        top: p1.y,
        width: Math.max(36, p2.x - p1.x),
        height: Math.max(28, p2.y - p1.y),
      })
    },
    [worldToContainerPx],
  )

  const commitDsCellInlineEdit = useCallback(() => {
    if (!dsCellInlineEdit) return
    const target = elementsRef.current.find((x) => x.id === dsCellInlineEdit.id) as
      | DsBoardElement
      | undefined
    const trimmed = dsCellInlineEdit.value.trim()
    const nextVal = trimmed.length > 0 ? trimmed : dsCellInlineEdit.fallbackValue
    if (
      target &&
      dsCellInlineEdit.idx < target.items.length &&
      nextVal !== (target.items[dsCellInlineEdit.idx] ?? '')
    ) {
      const nextItems = target.items.map((it, i) => (i === dsCellInlineEdit.idx ? nextVal : it))
      onUpdateElement({ ...target, items: nextItems })
    }
    setDsCellInlineEdit(null)
  }, [dsCellInlineEdit, onUpdateElement])

  const openEdgeWeightEditor = useCallback(
    (edgeId: string, sourceId: string, targetId: string) => {
      if (!state.config.weighted) return
      const src = nodeMap.get(sourceId)
      const dst = nodeMap.get(targetId)
      if (!src || !dst) return
      const wx = sourceId === targetId ? src.x : (src.x + dst.x) / 2
      const wy = sourceId === targetId ? src.y - NODE_RADIUS - 38 : (src.y + dst.y) / 2
      const pos = worldToContainerPx(wx, wy)
      setInlineEdit({
        kind: 'edge',
        id: edgeId,
        value: '1',
        x: pos.x,
        y: pos.y,
      })
    },
    [state.config.weighted, nodeMap, worldToContainerPx, setInlineEdit],
  )

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault()
    const delta = e.deltaY < 0 ? 1.1 : 0.91
    setZoom((z) => Math.max(0.35, Math.min(2.8, Number((z * delta).toFixed(3)))))
  }

  const eraseAtWorldPoint = useCallback(
    (wx: number, wy: number) => {
      if (!inkVisible) return
      const radius = 14 / zoom
      const hits: string[] = []
      for (const stroke of inkStrokesRef.current) {
        if (erasedIdsRef.current.has(stroke.id)) continue
        if (hitTestInkStroke(stroke, wx, wy, radius)) {
          erasedIdsRef.current.add(stroke.id)
          hits.push(stroke.id)
        }
      }
      if (hits.length > 0) {
        onEraseInkStrokes(hits)
      }
    },
    [inkVisible, zoom, onEraseInkStrokes],
  )

  const handleBackgroundPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button === 2) return
    setContextMenu(null)
    if (inlineEdit) return

    // Release focus from external inputs (e.g. edge-list textarea) even when preventDefault() is called
    const activeEl = document.activeElement as HTMLElement | null
    if (activeEl && (activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'INPUT')) {
      activeEl.blur()
    }

    // Space + drag (or Hand tool) pans smoothly anywhere on the board
    if (spaceHeld || tool === 'hand') {
      safeSetPointerCapture(e.currentTarget, e.pointerId)
      setDragState({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
        moved: false,
      })
      return
    }

    // Laser pointer: ephemeral glowing trail, never saved to history
    if (tool === 'laser') {
      e.preventDefault()
      isLaserDownRef.current = true
      const pt = clientToWorld(e.clientX, e.clientY)
      laserPointsRef.current.push({ x: pt.x, y: pt.y, t: performance.now() })
      scheduleLaserTick()
      return
    }

    // Text tool: click anywhere to open floating inline text editor
    if (tool === 'text') {
      if (e.button !== 0 && e.pointerType !== 'pen') return
      e.preventDefault()
      e.stopPropagation()
      const pt = clientToWorld(e.clientX, e.clientY)
      const pos = worldToContainerPx(pt.x, pt.y)
      setDsCellEdit(null)
      setGridCellEdit(null)
      setElementEdit({
        kind: 'text-new',
        worldX: Math.round(pt.x),
        worldY: Math.round(pt.y),
        content: '',
        x: Math.max(12, Math.min(pos.x, (wrapRef.current?.clientWidth ?? 800) - 240)),
        y: Math.max(12, Math.min(pos.y, (wrapRef.current?.clientHeight ?? 600) - 140)),
      })
      return
    }

    // Stylus eraser end (or Eraser tool) erases strokes on sweep
    if (tool === 'eraser' || isStylusEraser(e)) {
      e.preventDefault()
      safeSetPointerCapture(e.currentTarget, e.pointerId)
      isErasingRef.current = true
      erasedIdsRef.current.clear()
      const pt = clientToWorld(e.clientX, e.clientY)
      setEraserCursor(pt)
      eraseAtWorldPoint(pt.x, pt.y)
      return
    }

    // Rectangular selection tool (drag inside bounds to move, otherwise marquee-select)
    if (tool === 'ink-select') {
      if (e.button !== 0 && e.pointerType !== 'pen') return
      if (elementEdit) return
      e.preventDefault()
      safeSetPointerCapture(e.currentTarget, e.pointerId)
      const pt = clientToWorld(e.clientX, e.clientY)
      if (
        selectedCombinedBounds &&
        pt.x >= selectedCombinedBounds.minX - 6 &&
        pt.x <= selectedCombinedBounds.maxX + 6 &&
        pt.y >= selectedCombinedBounds.minY - 6 &&
        pt.y <= selectedCombinedBounds.maxY + 6
      ) {
        inkDragRef.current = { startX: pt.x, startY: pt.y, dx: 0, dy: 0 }
        setInkMoveOffset({ dx: 0, dy: 0 })
      } else {
        onSelectInkIds([])
        onSelectElementIds([])
        onSelectNodeIds([])
        setDsCellEdit(null)
        setGridCellEdit(null)
        const box = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y }
        marqueeRef.current = box
        setMarquee(box)
      }
      return
    }

    // Freehand pen stroke in world coordinates
    if (tool === 'pen') {
      if (e.button !== 0 && e.pointerType !== 'pen') return
      e.preventDefault()
      safeSetPointerCapture(e.currentTarget, e.pointerId)
      const pt = clientToWorld(e.clientX, e.clientY)
      const stroke: InkStroke = {
        id: `ink-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'pen',
        color: inkColor,
        size: inkSize,
        points: [{ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10, p: getPointPressure(e) }],
      }
      activeStrokeRef.current = stroke
      setActiveStroke(stroke)
      scheduleHoldToSnap(e.clientX, e.clientY)
      return
    }

    if (e.button !== 0) return
    onSelect(null)

    if (tool === 'add-edge') {
      if (pendingSourceId) {
        setPendingSourceId(null)
        return
      }
      // Single click empty space in Draw mode creates a node (CS Academy style)
      const pt = clientToWorld(e.clientX, e.clientY)
      onAddNode(Math.round(pt.x), Math.round(pt.y))
      return
    }

    if (tool === 'select') {
      safeSetPointerCapture(e.currentTarget, e.pointerId)
      setDragState({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
        moved: false,
      })
    }
  }

  const handleBackgroundDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isInkTool || spaceHeld) return
    const target = e.target as SVGElement
    if (target.dataset.role !== 'bg') return
    const pt = clientToWorld(e.clientX, e.clientY)
    onAddNode(Math.round(pt.x), Math.round(pt.y))
  }

  const handleNodePointerDown = (e: React.PointerEvent, node: GraphNode) => {
    if (e.button === 2) return
    e.stopPropagation()
    setContextMenu(null)
    if (inlineEdit) return

    if (tool === 'delete') {
      onDeleteNode(node.id)
      return
    }

    onSelect({ kind: 'node', id: node.id })

    // Draw / add-edge mode: click-to-connect A -> B (or drag A -> B)
    if (tool === 'add-edge') {
      if (pendingSourceId) {
        e.preventDefault()
        const newEdgeId = onAddEdge(pendingSourceId, node.id)
        const srcId = pendingSourceId
        setPendingSourceId(null)
        if (newEdgeId && state.config.weighted) {
          openEdgeWeightEditor(newEdgeId, srcId, node.id)
        }
      } else {
        setPendingSourceId(node.id)
        setCursorWorld(clientToWorld(e.clientX, e.clientY))
        safeSetPointerCapture(svgRef.current, e.pointerId)
        setDragState({
          kind: 'edge',
          sourceId: node.id,
          currX: node.x,
          currY: node.y,
        })
      }
      return
    }

    if (e.shiftKey) {
      safeSetPointerCapture(svgRef.current, e.pointerId)
      setDragState({
        kind: 'edge',
        sourceId: node.id,
        currX: node.x,
        currY: node.y,
      })
      return
    }

    safeSetPointerCapture(svgRef.current, e.pointerId)
    setDragState({
      kind: 'node',
      id: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: node.x,
      origY: node.y,
      moved: false,
    })
  }

  const handleNodeDoubleClick = (e: React.MouseEvent, node: GraphNode) => {
    e.stopPropagation()
    const pos = worldToContainerPx(node.x, node.y)
    setInlineEdit({
      kind: 'node',
      id: node.id,
      value: node.label,
      x: pos.x,
      y: pos.y,
    })
  }

  const handleNodeContextMenu = (e: React.MouseEvent, node: GraphNode) => {
    e.preventDefault()
    e.stopPropagation()
    onSelect({ kind: 'node', id: node.id })
    const rect = wrapRef.current?.getBoundingClientRect()
    setContextMenu({
      kind: 'node',
      id: node.id,
      clientX: e.clientX - (rect?.left ?? 0),
      clientY: e.clientY - (rect?.top ?? 0),
    })
  }

  const handleEdgeDoubleClick = (
    e: React.MouseEvent,
    edge: GraphEdge,
    labelX: number,
    labelY: number,
  ) => {
    e.stopPropagation()
    const pos = worldToContainerPx(labelX, labelY)
    setInlineEdit({
      kind: 'edge',
      id: edge.id,
      value: edge.weight !== undefined ? String(edge.weight) : '1',
      x: pos.x,
      y: pos.y,
    })
  }

  const handleEdgeContextMenu = (e: React.MouseEvent, edge: GraphEdge) => {
    e.preventDefault()
    e.stopPropagation()
    onSelect({ kind: 'edge', id: edge.id })
    const rect = wrapRef.current?.getBoundingClientRect()
    setContextMenu({
      kind: 'edge',
      id: edge.id,
      clientX: e.clientX - (rect?.left ?? 0),
      clientY: e.clientY - (rect?.top ?? 0),
    })
  }

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    // Ephemeral laser pointer trail (moves on hover or drag)
    if (tool === 'laser') {
      if (isLaserDownRef.current || e.buttons === 0) {
        const pt = clientToWorld(e.clientX, e.clientY)
        const arr = laserPointsRef.current
        const last = arr[arr.length - 1]
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.5 / zoom) {
          arr.push({ x: pt.x, y: pt.y, t: performance.now() })
          if (arr.length > 90) arr.shift()
          scheduleLaserTick()
        }
      }
      return
    }

    // Eraser hover cursor and sweep erase
    if (tool === 'eraser' || isErasingRef.current) {
      const pt = clientToWorld(e.clientX, e.clientY)
      setEraserCursor(pt)
      if (isErasingRef.current) {
        eraseAtWorldPoint(pt.x, pt.y)
        return
      }
    } else if (eraserCursor) {
      setEraserCursor(null)
    }

    // Resizing selected board element (horizontal / vertical / uniform corner)
    if (resizeDragRef.current) {
      const d = resizeDragRef.current
      const pt = clientToWorld(e.clientX, e.clientY)
      const { width, height } = computeResizedDims(
        d.origW,
        d.origH,
        d.mode,
        pt.x - d.origX,
        pt.y - d.origY,
      )
      resizeDragRef.current = { ...d, currW: width, currH: height }
      setResizePreview({ id: d.id, width, height })
      return
    }

    // Moving selected ink strokes & board elements
    if (inkDragRef.current) {
      const pt = clientToWorld(e.clientX, e.clientY)
      const dx = pt.x - inkDragRef.current.startX
      const dy = pt.y - inkDragRef.current.startY
      let captured = inkDragRef.current.captured
      if (!captured && inkDragRef.current.pointerId !== undefined && Math.hypot(dx, dy) > 2) {
        safeSetPointerCapture(svgRef.current, inkDragRef.current.pointerId)
        captured = true
      }
      inkDragRef.current = { ...inkDragRef.current, dx, dy, captured }
      setInkMoveOffset({ dx, dy })
      return
    }

    // Dragging marquee selection rectangle
    if (marqueeRef.current) {
      const pt = clientToWorld(e.clientX, e.clientY)
      const next = { ...marqueeRef.current, x2: pt.x, y2: pt.y }
      marqueeRef.current = next
      setMarquee(next)
      return
    }

    // Active freehand pen drawing with high-frequency coalesced events
    if (activeStrokeRef.current) {
      const curr = activeStrokeRef.current
      if (curr.shape) {
        // Already snapped; ignore micro-jitter while user holds or lifts pen
        return
      }
      const native = e.nativeEvent
      const rawSamples =
        typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [native]
      const samples = rawSamples.length > 0 ? rawSamples : [native]
      const minDist = Math.max(0.6, 1.0 / zoom)
      const added: InkPoint[] = []
      let last = curr.points[curr.points.length - 1]

      for (const sample of samples) {
        const pt = clientToWorld(sample.clientX, sample.clientY)
        if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= minDist) {
          const nextPt: InkPoint = {
            x: Math.round(pt.x * 10) / 10,
            y: Math.round(pt.y * 10) / 10,
            p: getPointPressure(sample),
          }
          added.push(nextPt)
          last = nextPt
        }
      }

      if (added.length > 0) {
        const updated: InkStroke = { ...curr, points: [...curr.points, ...added] }
        activeStrokeRef.current = updated
        setActiveStroke(updated)
      }

      if (
        curr.kind === 'pen' &&
        Math.hypot(e.clientX - lastSnapClientRef.current.x, e.clientY - lastSnapClientRef.current.y) > 5
      ) {
        scheduleHoldToSnap(e.clientX, e.clientY)
      }
      return
    }

    if (pendingSourceId && tool === 'add-edge') {
      setCursorWorld(clientToWorld(e.clientX, e.clientY))
    }
    if (!dragState) return
    if (dragState.kind === 'pan') {
      const dx = e.clientX - dragState.startClientX
      const dy = e.clientY - dragState.startClientY
      setPan({ x: dragState.origPanX + dx, y: dragState.origPanY + dy })
      if (!dragState.moved && Math.hypot(dx, dy) > 4) {
        setDragState({ ...dragState, moved: true })
      }
      return
    }
    if (dragState.kind === 'node') {
      const dx = (e.clientX - dragState.startClientX) / zoom
      const dy = (e.clientY - dragState.startClientY) / zoom
      onMoveNode(dragState.id, Math.round(dragState.origX + dx), Math.round(dragState.origY + dy))
      wakeTickRef.current++
      if (!dragState.moved && Math.hypot(dx, dy) > 3) {
        setDragState({ ...dragState, moved: true })
      }
      return
    }
    if (dragState.kind === 'edge') {
      const pt = clientToWorld(e.clientX, e.clientY)
      setDragState({ ...dragState, currX: pt.x, currY: pt.y })
    }
  }

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isLaserDownRef.current) {
      isLaserDownRef.current = false
      return
    }
    if (resizeDragRef.current) {
      const { id, currW, currH, origW, origH } = resizeDragRef.current
      resizeDragRef.current = null
      setResizePreview(null)
      if (Math.abs(currW - origW) >= 2 || Math.abs(currH - origH) >= 2) {
        onResizeElement(id, currW, currH)
      }
      return
    }
    if (inkDragRef.current) {
      const { dx, dy } = inkDragRef.current
      inkDragRef.current = null
      setInkMoveOffset(null)
      if (Math.hypot(dx, dy) > 2) {
        dsCellClickRef.current = null
        gridCellClickRef.current = null
        const unlockedIds = selectedElementIds.filter(
          (id) => !elementsRef.current.find((el) => el.id === id)?.locked,
        )
        if (selectedInkIds.length > 0) {
          onMoveInkStrokes(selectedInkIds, dx, dy)
        }
        if (unlockedIds.length > 0) {
          onMoveElements(unlockedIds, dx, dy)
        }
        if (selectedNodeIds.length > 0) {
          onMoveNodes(selectedNodeIds, dx, dy)
        }
      } else {
        // Short click on a DS or DP Grid cell -> open quick cell popover
        if (dsCellClickRef.current) {
          const { id, idx, startClientX, startClientY } = dsCellClickRef.current
          dsCellClickRef.current = null
          const el = elementsRef.current.find((x) => x.id === id) as DsBoardElement | undefined
          const rect = wrapRef.current?.getBoundingClientRect()
          if (el && rect) {
            const bounds = getBoardElementBounds(el)
            const tl = worldToContainerPx(bounds.minX, bounds.minY)
            const br = worldToContainerPx(bounds.maxX, bounds.maxY)
            const popW = 220
            const popH = 122
            let popX = Math.max(12, Math.min(startClientX - rect.left - 80, rect.width - popW - 12))
            let popY: number
            if (el.dsKind === 'stack') {
              const rightRoom = rect.width - (br.x + 12)
              if (rightRoom >= popW) {
                popX = br.x + 12
              } else {
                popX = Math.max(12, tl.x - popW - 12)
              }
              popY = Math.max(12, Math.min(startClientY - rect.top - 40, rect.height - popH - 12))
            } else {
              const belowY = br.y + 12
              const aboveY = tl.y - popH - 52 // keep clear of floating quick bar above array
              if (belowY + popH <= rect.height - 12) {
                popY = belowY
              } else if (aboveY >= 12) {
                popY = aboveY
              } else {
                popY = Math.max(12, Math.min(belowY, rect.height - popH - 12))
              }
            }
            setGridCellEdit(null)
            setDsCellInlineEdit(null)
            setDsCellEdit({
              id,
              idx,
              ptrInput: el.pointers?.[idx] ?? '',
              x: Math.round(popX),
              y: Math.round(popY),
            })
          }
        } else if (gridCellClickRef.current) {
          const { id, r, c, startClientX, startClientY } = gridCellClickRef.current
          gridCellClickRef.current = null
          const el = elementsRef.current.find((x) => x.id === id) as GridBoardElement | undefined
          const rect = wrapRef.current?.getBoundingClientRect()
          if (el && rect) {
            setDsCellEdit(null)
            setGridCellEdit({
              id,
              r,
              c,
              value: el.cells[r]?.[c] ?? '',
              x: Math.max(12, Math.min(startClientX - rect.left - 80, rect.width - 230)),
              y: Math.max(12, Math.min(startClientY - rect.top + 18, rect.height - 150)),
            })
          }
        }
      }
      return
    }
    if (marqueeRef.current) {
      const box = marqueeRef.current
      marqueeRef.current = null
      setMarquee(null)
      const rectBounds = {
        minX: Math.min(box.x1, box.x2),
        minY: Math.min(box.y1, box.y2),
        maxX: Math.max(box.x1, box.x2),
        maxY: Math.max(box.y1, box.y2),
      }
      if (rectBounds.maxX - rectBounds.minX < 3 && rectBounds.maxY - rectBounds.minY < 3) {
        // Click select single topmost board element or graph node
        const px = rectBounds.minX
        const py = rectBounds.minY
        let clickedElId: string | null = null
        for (let i = elementsRef.current.length - 1; i >= 0; i--) {
          const b = getBoardElementBounds(elementsRef.current[i])
          if (px >= b.minX && px <= b.maxX && py >= b.minY && py <= b.maxY) {
            clickedElId = elementsRef.current[i].id
            break
          }
        }
        let clickedNodeId: string | null = null
        if (!clickedElId) {
          for (let i = stateRef.current.nodes.length - 1; i >= 0; i--) {
            const n = stateRef.current.nodes[i]
            if (Math.hypot(px - n.x, py - n.y) <= NODE_RADIUS + 4) {
              clickedNodeId = n.id
              break
            }
          }
        }
        onSelectInkIds([])
        onSelectElementIds(clickedElId ? [clickedElId] : [])
        onSelectNodeIds(clickedNodeId ? [clickedNodeId] : [])
      } else {
        const inkHits = inkVisible
          ? inkStrokesRef.current
              .filter((s) => boundsIntersect(getInkStrokeBounds(s), rectBounds))
              .map((s) => s.id)
          : []
        const elemHits = elementsRef.current
          .filter((el) => !el.locked && boundsIntersect(getBoardElementBounds(el), rectBounds))
          .map((el) => el.id)
        const nodeHits = stateRef.current.nodes
          .filter((n) =>
            boundsIntersect(
              {
                minX: n.x - NODE_RADIUS,
                minY: n.y - NODE_RADIUS,
                maxX: n.x + NODE_RADIUS,
                maxY: n.y + NODE_RADIUS,
              },
              rectBounds,
            ),
          )
          .map((n) => n.id)
        onSelectInkIds(inkHits)
        onSelectElementIds(elemHits)
        onSelectNodeIds(nodeHits)
      }
      return
    }
    if (isErasingRef.current) {
      isErasingRef.current = false
      erasedIdsRef.current.clear()
      return
    }
    if (activeStrokeRef.current) {
      clearSnapTimer()
      const finished = activeStrokeRef.current
      activeStrokeRef.current = null
      setActiveStroke(null)
      if (finished.points.length > 0) {
        onAddInkStroke(finished)
      }
      return
    }
    if (!dragState) return
    if (dragState.kind === 'edge') {
      const pt = clientToWorld(e.clientX, e.clientY)
      let targetNode: GraphNode | undefined
      for (const n of state.nodes) {
        const d = Math.hypot(n.x - pt.x, n.y - pt.y)
        if (d <= NODE_RADIUS + 10) {
          targetNode = n
          break
        }
      }
      if (targetNode) {
        // In draw mode: if user just clicked the same node without dragging away, keep it pending!
        const src = nodeMap.get(dragState.sourceId)
        const dragDist = src ? Math.hypot(pt.x - src.x, pt.y - src.y) : 0
        if (tool === 'add-edge' && targetNode.id === dragState.sourceId && dragDist < NODE_RADIUS) {
          setPendingSourceId(dragState.sourceId)
          setCursorWorld(pt)
        } else {
          const newEdgeId = onAddEdge(dragState.sourceId, targetNode.id)
          setPendingSourceId(null)
          if (newEdgeId && state.config.weighted) {
            openEdgeWeightEditor(newEdgeId, dragState.sourceId, targetNode.id)
          }
        }
      } else if (tool !== 'add-edge') {
        setPendingSourceId(null)
      }
    }
    setDragState(null)
  }

  const commitInlineEdit = () => {
    if (!inlineEdit) return
    if (inlineEdit.kind === 'node') {
      const trimmed = inlineEdit.value.trim()
      if (trimmed) onRenameNode(inlineEdit.id, trimmed)
    } else {
      const trimmed = inlineEdit.value.trim()
      if (trimmed === '') {
        onUpdateEdgeWeight(inlineEdit.id, undefined)
      } else {
        const num = Number(trimmed)
        if (Number.isFinite(num)) {
          onUpdateEdgeWeight(inlineEdit.id, num)
        }
      }
    }
    setInlineEdit(null)
  }

  const edgeStrokeColor = (edge: GraphEdge, isSelected: boolean, isHover: boolean) => {
    if (activeEdgeSet.has(edge.id)) return pal.active
    if (treeEdgeSet.has(edge.id)) return pal.visited
    if (rejectedEdgeSet.has(edge.id)) return pal.rejected
    if (isSelected) return pal.selected
    if (isHover) return pal.edgeHover
    return edge.color || pal.edge
  }

  const nodeStyle = (node: GraphNode, isSelected: boolean, isPending: boolean) => {
    if (activeNodeSet.has(node.id)) {
      return { fill: pal.active, stroke: pal.active, text: '#ffffff', width: 3 }
    }
    if (visitedNodeSet.has(node.id)) {
      return { fill: pal.visited, stroke: pal.visited, text: '#ffffff', width: 2.5 }
    }
    if (frontierNodeSet.has(node.id)) {
      return { fill: pal.frontier, stroke: pal.frontier, text: '#ffffff', width: 2.5 }
    }
    if (node.color) {
      return {
        fill: node.color,
        stroke: isSelected || isPending ? pal.selected : node.color,
        text: '#ffffff',
        width: isSelected || isPending ? 3.5 : 2,
      }
    }
    return {
      fill: pal.nodeFill,
      stroke: isPending || isSelected ? pal.selected : pal.nodeStroke,
      text: pal.nodeText,
      width: isPending || isSelected ? 3 : hoveredNodeId === node.id ? 2.5 : 2,
    }
  }

  const markerColorList = [
    { id: 'arrow-default', color: pal.edge },
    { id: 'arrow-hover', color: pal.edgeHover },
    { id: 'arrow-active', color: pal.active },
    { id: 'arrow-visited', color: pal.visited },
    { id: 'arrow-rejected', color: pal.rejected },
    { id: 'arrow-selected', color: pal.selected },
  ]

  const resolveArrowId = (edge: GraphEdge, isSelected: boolean, isHover: boolean) => {
    if (activeEdgeSet.has(edge.id)) return 'arrow-active'
    if (treeEdgeSet.has(edge.id)) return 'arrow-visited'
    if (rejectedEdgeSet.has(edge.id)) return 'arrow-rejected'
    if (isSelected) return 'arrow-selected'
    if (isHover) return 'arrow-hover'
    return 'arrow-default'
  }

  const pendingNode = pendingSourceId ? nodeMap.get(pendingSourceId) : undefined
  const ctxNode = contextMenu?.kind === 'node' ? nodeMap.get(contextMenu.id) : undefined
  const ctxEdge =
    contextMenu?.kind === 'edge'
      ? state.edges.find((e) => e.id === contextMenu.id)
      : undefined

  return (
    <div ref={wrapRef} className="ge-canvas-wrap">
      <svg
        ref={svgRef}
        className={`ge-canvas-svg ge-canvas-svg--${spaceHeld ? 'panning' : tool}`}
        style={{ background: pal.bg }}
        onWheel={handleWheel}
        onPointerDown={handleBackgroundPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          if (!isErasingRef.current) setEraserCursor(null)
        }}
        onDoubleClick={handleBackgroundDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="Khung vẽ đồ thị 2D tương tác"
      >
        <defs>
          <pattern
            id={`ge-grid-${theme}`}
            width="32"
            height="32"
            patternUnits="userSpaceOnUse"
          >
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke={pal.grid} strokeWidth="1" />
          </pattern>
          <pattern
            id={`ge-dots-${theme}`}
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="14" cy="14" r="1.4" fill={theme === 'dark' ? 'rgba(148,163,184,0.22)' : 'rgba(15,23,42,0.16)'} />
          </pattern>
          {markerColorList.map((m) => (
            <marker
              key={m.id}
              id={`${m.id}-${theme}`}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill={m.color} />
            </marker>
          ))}
        </defs>

        <rect
          data-role="bg"
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill={
            background === 'grid'
              ? `url(#ge-grid-${theme})`
              : background === 'dots'
                ? `url(#ge-dots-${theme})`
                : pal.bg
          }
        />

        <g
          transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}
          style={{ transformOrigin: '50% 50%' }}
        >
          <svg x="50%" y="50%" overflow="visible">
            {/* Edges */}
            <g style={{ pointerEvents: isInkTool || spaceHeld ? 'none' : 'auto' }}>
            {curves.map(({ edge, indexInGroup, groupSize, isSelfLoop }) => {
              const src = nodeMap.get(edge.source)
              const dst = nodeMap.get(edge.target)
              if (!src || !dst) return null

              const isSelected = selected?.kind === 'edge' && selected.id === edge.id
              const isHover =
                hoveredEdgeId === edge.id ||
                hoveredNodeId === edge.source ||
                hoveredNodeId === edge.target
              const stroke = edgeStrokeColor(edge, isSelected, isHover)
              const isHighlighted =
                activeEdgeSet.has(edge.id) ||
                treeEdgeSet.has(edge.id) ||
                isSelected ||
                hoveredEdgeId === edge.id
              const strokeWidth = isHighlighted ? 3 : isHover ? 2.4 : 2
              const dashed = rejectedEdgeSet.has(edge.id) ? '6 5' : undefined
              const markerEnd = state.config.directed
                ? `url(#${resolveArrowId(edge, isSelected, isHover)}-${theme})`
                : undefined

              let pathD = ''
              let labelX = 0
              let labelY = 0

              if (isSelfLoop) {
                const r = NODE_RADIUS + 20 + indexInGroup * 20
                const startX = src.x - 10
                const startY = src.y - NODE_RADIUS + 2
                const endX = src.x + 10
                const endY = src.y - NODE_RADIUS + 2
                pathD = `M ${startX} ${startY} C ${src.x - r} ${src.y - r - 24}, ${src.x + r} ${src.y - r - 24}, ${endX} ${endY}`
                labelX = src.x
                labelY = src.y - r - 18
              } else {
                const dx = dst.x - src.x
                const dy = dst.y - src.y
                const dist = Math.hypot(dx, dy) || 1
                const ux = dx / dist
                const uy = dy / dist
                const nx = -uy
                const ny = ux

                let offset = 0
                if (groupSize > 1) {
                  if (
                    state.config.directed &&
                    state.edges.some(
                      (other) => other.source === edge.target && other.target === edge.source,
                    ) &&
                    indexInGroup === 0 &&
                    groupSize === 2
                  ) {
                    offset = 24
                  } else {
                    offset = (indexInGroup - (groupSize - 1) / 2) * 34
                  }
                }

                const midX = (src.x + dst.x) / 2 + nx * offset
                const midY = (src.y + dst.y) / 2 + ny * offset

                const sx = src.x + ux * NODE_RADIUS
                const sy = src.y + uy * NODE_RADIUS
                const ex = dst.x - ux * (NODE_RADIUS + (state.config.directed ? 3 : 0))
                const ey = dst.y - uy * (NODE_RADIUS + (state.config.directed ? 3 : 0))

                if (Math.abs(offset) < 1) {
                  pathD = `M ${sx} ${sy} L ${ex} ${ey}`
                  labelX = (sx + ex) / 2
                  labelY = (sy + ey) / 2
                } else {
                  const ctrlX = (src.x + dst.x) / 2 + nx * offset * 1.65
                  const ctrlY = (src.y + dst.y) / 2 + ny * offset * 1.65
                  pathD = `M ${sx} ${sy} Q ${ctrlX} ${ctrlY} ${ex} ${ey}`
                  labelX = 0.25 * sx + 0.5 * ctrlX + 0.25 * ex
                  labelY = 0.25 * sy + 0.5 * ctrlY + 0.25 * ey
                  if (!Number.isFinite(labelX)) {
                    labelX = midX
                    labelY = midY
                  }
                }
              }

              const weightText =
                edge.label ||
                (state.config.weighted || edge.weight !== undefined
                  ? String(edge.weight ?? 1)
                  : '')

              return (
                <g
                  key={edge.id}
                  className="ge-edge-group"
                  onPointerEnter={() => setHoveredEdgeId(edge.id)}
                  onPointerLeave={() => setHoveredEdgeId((id) => (id === edge.id ? null : id))}
                  onPointerDown={(e) => {
                    if (e.button === 2) return
                    e.stopPropagation()
                    setContextMenu(null)
                    if (tool === 'delete') {
                      onDeleteEdge(edge.id)
                    } else {
                      onSelect({ kind: 'edge', id: edge.id })
                    }
                  }}
                  onDoubleClick={(e) => handleEdgeDoubleClick(e, edge, labelX, labelY)}
                  onContextMenu={(e) => handleEdgeContextMenu(e, edge)}
                >
                  <path
                    d={pathD}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={16}
                    style={{ cursor: tool === 'delete' ? 'not-allowed' : 'pointer' }}
                  />
                  <path
                    d={pathD}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                    strokeDasharray={dashed}
                    strokeLinecap="round"
                    markerEnd={markerEnd}
                  />
                  {weightText && (
                    <g transform={`translate(${labelX}, ${labelY})`}>
                      <rect
                        x={-Math.max(11, weightText.length * 4.5 + 6)}
                        y={-10}
                        width={Math.max(22, weightText.length * 9 + 12)}
                        height={20}
                        rx={6}
                        fill={pal.edgeLabelBg}
                        stroke={stroke}
                        strokeWidth={isHighlighted ? 1.5 : 1}
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize="12"
                        fontWeight="500"
                        fontFamily='"IBM Plex Mono", monospace'
                        fill={pal.edgeLabelText}
                        style={{ userSelect: 'none', pointerEvents: 'none' }}
                      >
                        {weightText}
                      </text>
                    </g>
                  )}
                </g>
              )
            })}
            </g>

            {/* Rubber-band preview line when dragging or click-connecting */}
            {dragState?.kind === 'edge' && nodeMap.has(dragState.sourceId) && (
              <line
                x1={nodeMap.get(dragState.sourceId)!.x}
                y1={nodeMap.get(dragState.sourceId)!.y}
                x2={dragState.currX}
                y2={dragState.currY}
                stroke={pal.active}
                strokeWidth={2.5}
                strokeDasharray="5 5"
                pointerEvents="none"
              />
            )}
            {!dragState && pendingNode && cursorWorld && (
              <line
                x1={pendingNode.x}
                y1={pendingNode.y}
                x2={cursorWorld.x}
                y2={cursorWorld.y}
                stroke={pal.active}
                strokeWidth={2.5}
                strokeDasharray="5 5"
                pointerEvents="none"
              />
            )}

            {/* Nodes */}
            <g style={{ pointerEvents: isInkTool || spaceHeld ? 'none' : 'auto' }}>
            {state.nodes.map((node) => {
              const effNode = nodeMap.get(node.id) ?? node
              const isSelected =
                (selected?.kind === 'node' && selected.id === node.id) ||
                (tool === 'ink-select' && selectedNodeSet.has(node.id))
              const isPending = pendingSourceId === node.id
              const st = nodeStyle(node, isSelected, isPending)
              const distVal = algoStep?.distances?.[node.id]
              const showDist = distVal !== undefined
              const fontSize = node.label.length > 3 ? 11 : node.label.length > 2 ? 12 : 14

              return (
                <g
                  key={node.id}
                  transform={`translate(${effNode.x}, ${effNode.y})`}
                  className="ge-node-group"
                  onPointerEnter={() => setHoveredNodeId(node.id)}
                  onPointerLeave={() => setHoveredNodeId((id) => (id === node.id ? null : id))}
                  onPointerDown={(e) => handleNodePointerDown(e, node)}
                  onDoubleClick={(e) => handleNodeDoubleClick(e, node)}
                  onContextMenu={(e) => handleNodeContextMenu(e, node)}
                  style={{
                    cursor:
                      tool === 'delete'
                        ? 'not-allowed'
                        : tool === 'add-edge'
                          ? 'crosshair'
                          : dragState?.kind === 'node' && dragState.id === node.id
                            ? 'grabbing'
                            : 'grab',
                  }}
                >
                  {(isSelected || isPending) && (
                    <circle
                      r={NODE_RADIUS + 5}
                      fill="none"
                      stroke={pal.selected}
                      strokeWidth={2}
                      strokeDasharray={isPending ? '3 3' : '4 3'}
                    />
                  )}
                  <circle
                    r={NODE_RADIUS}
                    fill={st.fill}
                    stroke={st.stroke}
                    strokeWidth={st.width}
                  />
                  {node.pinned && (
                    <circle
                      cx={NODE_RADIUS * 0.72}
                      cy={-NODE_RADIUS * 0.72}
                      r={4.5}
                      fill={pal.pin}
                      stroke={pal.bg}
                      strokeWidth={1.5}
                    />
                  )}
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={fontSize}
                    fontWeight="600"
                    fontFamily='"IBM Plex Mono", monospace'
                    fill={st.text}
                    style={{ userSelect: 'none', pointerEvents: 'none' }}
                  >
                    {node.label}
                  </text>
                  {showDist && (
                    <g transform={`translate(0, ${NODE_RADIUS + 14})`}>
                      <rect
                        x={-22}
                        y={-9}
                        width={44}
                        height={18}
                        rx={5}
                        fill={pal.badgeBg}
                        stroke={pal.selected}
                        strokeWidth={0.8}
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize="10.5"
                        fontWeight="500"
                        fontFamily='"IBM Plex Mono", monospace'
                        fill={pal.badgeText}
                      >
                        {`d=${distVal}`}
                      </text>
                    </g>
                  )}
                </g>
              )
            })}
            </g>

            {/* Board Elements Layer: Code blocks, Pasted Images, Array/Stack/Queue */}
            <g
              className="ge-elements-layer"
              style={{
                pointerEvents: tool === 'ink-select' && !spaceHeld ? 'auto' : 'none',
              }}
            >
              {elements.map((el) => {
                const isSel = selectedElementSet.has(el.id)
                const isLocked = Boolean(el.locked)
                const tx = isSel && !isLocked && inkMoveOffset ? inkMoveOffset.dx : 0
                const ty = isSel && !isLocked && inkMoveOffset ? inkMoveOffset.dy : 0
                const transform = tx || ty ? `translate(${tx}, ${ty})` : undefined

                const handleElPointerDown = (e: React.PointerEvent) => {
                  if (tool !== 'ink-select' || spaceHeld) return
                  if (e.button !== 0 && e.pointerType !== 'pen') return
                  e.stopPropagation()
                  e.preventDefault()
                  const activeEl = document.activeElement as HTMLElement | null
                  if (activeEl && (activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'INPUT')) {
                    activeEl.blur()
                  }
                  if (!selectedElementSet.has(el.id)) {
                    onSelectInkIds([])
                    onSelectElementIds([el.id])
                  }
                  if (isLocked) return
                  const pt = clientToWorld(e.clientX, e.clientY)
                  inkDragRef.current = {
                    startX: pt.x,
                    startY: pt.y,
                    dx: 0,
                    dy: 0,
                    pointerId: e.pointerId,
                    captured: false,
                  }
                  setInkMoveOffset({ dx: 0, dy: 0 })
                }

                const openElEditor = (target: BoardElement) => {
                  setDsCellEdit(null)
                  setGridCellEdit(null)
                  if (target.kind === 'code') {
                    const pos = worldToContainerPx(target.x, target.y)
                    setElementEdit({
                      kind: 'code',
                      id: target.id,
                      lang: target.lang,
                      content: target.content,
                      x: Math.max(12, Math.min(pos.x, (wrapRef.current?.clientWidth ?? 800) - 300)),
                      y: Math.max(12, Math.min(pos.y, (wrapRef.current?.clientHeight ?? 600) - 210)),
                    })
                  } else if (target.kind === 'ds') {
                    const pos = worldToContainerPx(target.x, target.y)
                    setElementEdit({
                      kind: 'ds',
                      id: target.id,
                      title: target.title ?? '',
                      rawItems: target.items.join(' '),
                      indexBase: target.indexBase,
                      showIndex: target.showIndex,
                      x: Math.max(12, Math.min(pos.x, (wrapRef.current?.clientWidth ?? 800) - 280)),
                      y: Math.max(12, Math.min(pos.y, (wrapRef.current?.clientHeight ?? 600) - 180)),
                    })
                  } else if (target.kind === 'text') {
                    const pos = worldToContainerPx(target.x, target.y)
                    setElementEdit({
                      kind: 'text',
                      id: target.id,
                      content: target.content,
                      color: target.color,
                      size: target.size,
                      x: Math.max(12, Math.min(pos.x, (wrapRef.current?.clientWidth ?? 800) - 260)),
                      y: Math.max(12, Math.min(pos.y, (wrapRef.current?.clientHeight ?? 600) - 170)),
                    })
                  } else if (target.kind === 'dp-grid') {
                    const pos = worldToContainerPx(target.x, target.y)
                    setElementEdit({
                      kind: 'dp-grid',
                      id: target.id,
                      title: target.title ?? '',
                      rows: target.rows,
                      cols: target.cols,
                      rawCells: target.cells.map((row) => row.join(' ')).join('\n'),
                      indexBase: target.indexBase,
                      showIndex: target.showIndex,
                      x: Math.max(12, Math.min(pos.x, (wrapRef.current?.clientWidth ?? 800) - 300)),
                      y: Math.max(12, Math.min(pos.y, (wrapRef.current?.clientHeight ?? 600) - 240)),
                    })
                  }
                }

                const handleElDoubleClick = (e: React.MouseEvent) => {
                  if (tool !== 'ink-select' || spaceHeld || isLocked) return
                  e.stopPropagation()
                  openElEditor(el)
                }

                const effectiveEl =
                  resizePreview && resizePreview.id === el.id
                    ? resizeBoardElement(el, resizePreview.width, resizePreview.height)
                    : el

                if (effectiveEl.kind === 'image') {
                  return (
                    <g
                      key={effectiveEl.id}
                      transform={transform}
                      onPointerDown={handleElPointerDown}
                      style={{ cursor: tool === 'ink-select' ? (isLocked ? 'default' : 'move') : 'default' }}
                    >
                      <image
                        x={effectiveEl.x}
                        y={effectiveEl.y}
                        width={effectiveEl.width}
                        height={effectiveEl.height}
                        href={effectiveEl.dataUrl}
                        preserveAspectRatio="none"
                      />
                      <rect
                        x={effectiveEl.x}
                        y={effectiveEl.y}
                        width={effectiveEl.width}
                        height={effectiveEl.height}
                        fill="transparent"
                        stroke={
                          isLocked
                            ? (theme === 'dark' ? 'rgba(251,191,36,0.5)' : 'rgba(217,119,6,0.45)')
                            : (theme === 'dark' ? 'rgba(148,163,184,0.22)' : 'rgba(15,23,42,0.14)')
                        }
                        strokeWidth={1}
                        strokeDasharray={isLocked ? '4 3' : undefined}
                      />
                    </g>
                  )
                }

                if (effectiveEl.kind === 'text') {
                  const tEl = effectiveEl as TextBoardElement
                  const { fontSize, lineHeight, lines } = getTextBoxSize(tEl)
                  const { sx, sy } = getElementScale(tEl)
                  const textTransform =
                    sx !== 1 || sy !== 1
                      ? `${transform ? `${transform} ` : ''}translate(${tEl.x}, ${tEl.y}) scale(${sx}, ${sy}) translate(${-tEl.x}, ${-tEl.y})`
                      : transform
                  const fillColor = resolveInkColor(tEl.color, theme)
                  return (
                    <g
                      key={tEl.id}
                      transform={textTransform}
                      onPointerDown={handleElPointerDown}
                      onDoubleClick={handleElDoubleClick}
                      style={{ cursor: tool === 'ink-select' ? (isLocked ? 'default' : 'move') : 'default' }}
                    >
                      <rect
                        x={tEl.x}
                        y={tEl.y}
                        width={getTextBoxSize(tEl).width}
                        height={getTextBoxSize(tEl).height}
                        rx={4}
                        fill="transparent"
                      />
                      {lines.map((line, li) => (
                        <text
                          key={li}
                          x={tEl.x + 8}
                          y={tEl.y + 6 + li * lineHeight + fontSize * 0.85}
                          fontSize={fontSize}
                          fontWeight="500"
                          fontFamily='"Be Vietnam Pro", system-ui, sans-serif'
                          fill={fillColor}
                          xmlSpace="preserve"
                        >
                          {line || ' '}
                        </text>
                      ))}
                    </g>
                  )
                }

                if (effectiveEl.kind === 'dp-grid') {
                  const g = effectiveEl as GridBoardElement
                  const { cellW, cellH, leftOffset, topOffset } = getGridBoxSize(g)
                  const { sx, sy } = getElementScale(g)
                  const gridTransform =
                    sx !== 1 || sy !== 1
                      ? `${transform ? `${transform} ` : ''}translate(${g.x}, ${g.y}) scale(${sx}, ${sy}) translate(${-g.x}, ${-g.y})`
                      : transform
                  const boxFill = theme === 'dark' ? '#1c2533' : '#ffffff'
                  const boxStroke = theme === 'dark' ? '#64748b' : '#475569'
                  const textColor = theme === 'dark' ? '#f1f5f9' : '#0f172a'
                  const mutedColor = theme === 'dark' ? '#94a3b8' : '#64748b'
                  const accentColor = theme === 'dark' ? '#60a5fa' : '#1d4ed8'
                  return (
                    <g
                      key={g.id}
                      transform={gridTransform}
                      onPointerDown={handleElPointerDown}
                      onDoubleClick={handleElDoubleClick}
                      style={{ cursor: tool === 'ink-select' ? (isLocked ? 'default' : 'move') : 'default' }}
                    >
                      {g.title && (
                        <text
                          x={g.x + leftOffset}
                          y={g.y + 13}
                          fontSize={12}
                          fontWeight="600"
                          fontFamily='"IBM Plex Mono", Consolas, monospace'
                          fill={accentColor}
                        >
                          {g.title}
                        </text>
                      )}
                      {g.showIndex &&
                        Array.from({ length: g.cols }, (_, ci) => (
                          <text
                            key={`col-${ci}`}
                            x={g.x + leftOffset + ci * cellW + cellW / 2}
                            y={g.y + topOffset - GRID_INDEX_H / 2 + 2}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize={10.5}
                            fontFamily='"IBM Plex Mono", Consolas, monospace'
                            fill={mutedColor}
                          >
                            {ci + g.indexBase}
                          </text>
                        ))}
                      {g.showIndex &&
                        Array.from({ length: g.rows }, (_, ri) => (
                          <text
                            key={`row-${ri}`}
                            x={g.x + leftOffset - GRID_INDEX_W / 2}
                            y={g.y + topOffset + ri * cellH + cellH / 2}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontSize={10.5}
                            fontFamily='"IBM Plex Mono", Consolas, monospace'
                            fill={mutedColor}
                          >
                            {ri + g.indexBase}
                          </text>
                        ))}
                      {g.cells.map((row, ri) =>
                        row.map((val, ci) => {
                          const rx = g.x + leftOffset + ci * cellW
                          const ry = g.y + topOffset + ri * cellH
                          const hlKey = g.highlights?.[`${ri},${ci}`] ?? ''
                          const hlMeta = hlKey
                            ? CELL_HIGHLIGHT_COLORS.find((c) => c.value === hlKey)
                            : undefined
                          const fill = hlMeta
                            ? theme === 'dark'
                              ? hlMeta.darkBg
                              : hlMeta.lightBg
                            : boxFill
                          const stroke = hlMeta
                            ? theme === 'dark'
                              ? hlMeta.darkBorder
                              : hlMeta.lightBorder
                            : boxStroke
                          return (
                            <g
                              key={`${ri}-${ci}`}
                              onPointerDown={(e) => {
                                if (tool === 'ink-select' && !spaceHeld && !isLocked) {
                                  gridCellClickRef.current = {
                                    id: g.id,
                                    r: ri,
                                    c: ci,
                                    startClientX: e.clientX,
                                    startClientY: e.clientY,
                                  }
                                }
                              }}
                            >
                              <rect
                                x={rx}
                                y={ry}
                                width={cellW}
                                height={cellH}
                                fill={fill}
                                stroke={stroke}
                                strokeWidth={hlMeta ? 1.8 : 1.2}
                              />
                              <text
                                x={rx + cellW / 2}
                                y={ry + cellH / 2}
                                textAnchor="middle"
                                dominantBaseline="central"
                                fontSize={13}
                                fontWeight="600"
                                fontFamily='"IBM Plex Mono", Consolas, monospace'
                                fill={textColor}
                              >
                                {val}
                              </text>
                            </g>
                          )
                        }),
                      )}
                    </g>
                  )
                }

                if (effectiveEl.kind === 'code') {
                  const { width, height, lineHeight, fontSize, lines } = getCodeBoxSize(effectiveEl)
                  const { sx, sy } = getElementScale(effectiveEl)
                  const codeTransform =
                    sx !== 1 || sy !== 1
                      ? `${transform ? `${transform} ` : ''}translate(${effectiveEl.x}, ${effectiveEl.y}) scale(${sx}, ${sy}) translate(${-effectiveEl.x}, ${-effectiveEl.y})`
                      : transform
                  const colors = getCodeTokenColors(theme)
                  const cardBg = theme === 'dark' ? '#131922' : '#ffffff'
                  const headerBg = theme === 'dark' ? '#1e293b' : '#f1f5f9'
                  const borderColor = theme === 'dark' ? '#334155' : '#cbd5e1'
                  const badgeText = getCodeLangBadge(effectiveEl.lang)
                  return (
                    <g
                      key={effectiveEl.id}
                      transform={codeTransform}
                      onPointerDown={handleElPointerDown}
                      onDoubleClick={handleElDoubleClick}
                      style={{ cursor: tool === 'ink-select' ? 'move' : 'default' }}
                    >
                      <rect
                        x={el.x}
                        y={el.y}
                        width={width}
                        height={height}
                        rx={8}
                        fill={cardBg}
                        stroke={borderColor}
                        strokeWidth={1.2}
                      />
                      <path
                        d={`M ${el.x + 8} ${el.y} H ${el.x + width - 8} Q ${el.x + width} ${el.y} ${el.x + width} ${el.y + 8} V ${el.y + CODE_HEADER_HEIGHT} H ${el.x} V ${el.y + 8} Q ${el.x} ${el.y} ${el.x + 8} ${el.y} Z`}
                        fill={headerBg}
                      />
                      <line
                        x1={el.x}
                        y1={el.y + CODE_HEADER_HEIGHT}
                        x2={el.x + width}
                        y2={el.y + CODE_HEADER_HEIGHT}
                        stroke={borderColor}
                        strokeWidth={1}
                      />
                      <text
                        x={el.x + 12}
                        y={el.y + CODE_HEADER_HEIGHT / 2 + 1}
                        dominantBaseline="central"
                        fontSize={10.5}
                        fontWeight="600"
                        fontFamily='"IBM Plex Mono", Consolas, monospace'
                        fill={theme === 'dark' ? '#93c5fd' : '#1d4ed8'}
                      >
                        {badgeText}
                      </text>
                      {lines.map((line, li) => {
                        const tokens = tokenizeCodeLine(line, effectiveEl.lang)
                        return (
                          <text
                            key={li}
                            x={el.x + CODE_PAD_X}
                            y={el.y + CODE_HEADER_HEIGHT + CODE_PAD_Y + li * lineHeight + fontSize * 0.85}
                            fontSize={fontSize}
                            fontFamily='"IBM Plex Mono", Consolas, monospace'
                            xmlSpace="preserve"
                          >
                            {tokens.map((tok, ti) => (
                              <tspan key={ti} fill={colors[tok.role]}>
                                {tok.text}
                              </tspan>
                            ))}
                          </text>
                        )
                      })}
                    </g>
                  )
                }

                // Data structure element: Array / Stack / Queue
                const ds = effectiveEl as DsBoardElement
                const { cellW, cellH, topOffset } = getDsBoxSize(ds)
                const { sx, sy } = getElementScale(ds)
                const dsTransform =
                  sx !== 1 || sy !== 1
                    ? `${transform ? `${transform} ` : ''}translate(${ds.x}, ${ds.y}) scale(${sx}, ${sy}) translate(${-ds.x}, ${-ds.y})`
                    : transform
                const boxFill = theme === 'dark' ? '#1c2533' : '#ffffff'
                const boxStroke = theme === 'dark' ? '#64748b' : '#475569'
                const textColor = theme === 'dark' ? '#f1f5f9' : '#0f172a'
                const mutedColor = theme === 'dark' ? '#94a3b8' : '#64748b'
                const accentColor = theme === 'dark' ? '#60a5fa' : '#1d4ed8'
                const items = ds.items.length > 0 ? ds.items : ['']

                return (
                  <g
                    key={ds.id}
                    transform={dsTransform}
                    onPointerDown={handleElPointerDown}
                    onDoubleClick={handleElDoubleClick}
                    style={{ cursor: tool === 'ink-select' ? 'move' : 'default' }}
                  >
                    {ds.title && (
                      <text
                        x={ds.x + 4}
                        y={ds.y + 13}
                        fontSize={12}
                        fontWeight="600"
                        fontFamily='"IBM Plex Mono", Consolas, monospace'
                        fill={accentColor}
                      >
                        {ds.title}
                      </text>
                    )}

                    {ds.dsKind === 'stack' ? (
                      <>
                        <text
                          x={ds.x + 6 + cellW / 2}
                          y={ds.y + topOffset - 5}
                          textAnchor="middle"
                          fontSize={10}
                          fontWeight="600"
                          fontFamily='"IBM Plex Mono", Consolas, monospace'
                          fill={accentColor}
                        >
                          ↓ Top
                        </text>
                        {items.map((item, idx) => {
                          // Stack renders last element at the top
                          const revIdx = items.length - 1 - idx
                          const ry = ds.y + topOffset + revIdx * cellH
                          const rx = ds.x + 6
                          const displayIdx = idx + ds.indexBase
                          const hlKey = ds.highlights?.[idx] ?? ''
                          const hlMeta = hlKey
                            ? CELL_HIGHLIGHT_COLORS.find((c) => c.value === hlKey)
                            : undefined
                          const cellFill = hlMeta
                            ? theme === 'dark'
                              ? hlMeta.darkBg
                              : hlMeta.lightBg
                            : boxFill
                          const cellStroke = hlMeta
                            ? theme === 'dark'
                              ? hlMeta.darkBorder
                              : hlMeta.lightBorder
                            : boxStroke
                          const ptrLabel = ds.pointers?.[idx]
                          return (
                            <g
                              key={idx}
                              onPointerDown={(e) => {
                                if (tool === 'ink-select' && !spaceHeld && !isLocked) {
                                  dsCellClickRef.current = {
                                    id: ds.id,
                                    idx,
                                    startClientX: e.clientX,
                                    startClientY: e.clientY,
                                  }
                                }
                              }}
                              onDoubleClick={(e) => {
                                if (tool !== 'ink-select' || spaceHeld || isLocked) return
                                e.stopPropagation()
                                dsCellClickRef.current = null
                                openDsCellInlineEdit(ds, idx)
                              }}
                            >
                              <rect
                                x={rx}
                                y={ry}
                                width={cellW}
                                height={cellH}
                                fill={cellFill}
                                stroke={cellStroke}
                                strokeWidth={hlMeta ? 1.9 : 1.4}
                              />
                              <text
                                x={rx + cellW / 2}
                                y={ry + cellH / 2}
                                textAnchor="middle"
                                dominantBaseline="central"
                                fontSize={14}
                                fontWeight="600"
                                fontFamily='"IBM Plex Mono", Consolas, monospace'
                                fill={textColor}
                              >
                                {item}
                              </text>
                              {ds.showIndex && (
                                <text
                                  x={rx + cellW + 8}
                                  y={ry + cellH / 2}
                                  dominantBaseline="central"
                                  fontSize={11}
                                  fontFamily='"IBM Plex Mono", Consolas, monospace'
                                  fill={mutedColor}
                                >
                                  {displayIdx}
                                </text>
                              )}
                              {ptrLabel && (
                                <text
                                  x={rx + cellW + (ds.showIndex ? 26 : 10)}
                                  y={ry + cellH / 2}
                                  dominantBaseline="central"
                                  fontSize={15}
                                  fontWeight="700"
                                  fontFamily='"IBM Plex Mono", Consolas, monospace'
                                  fill={accentColor}
                                >
                                  ← {ptrLabel}
                                </text>
                              )}
                            </g>
                          )
                        })}
                        {/* Open-top stack walls highlight */}
                        <line
                          x1={ds.x + 6}
                          y1={ds.y + topOffset}
                          x2={ds.x + 6 + cellW}
                          y2={ds.y + topOffset}
                          stroke={boxFill}
                          strokeWidth={2.2}
                        />
                      </>
                    ) : (
                      <>
                        {(ds.dsKind === 'queue' || ds.dsKind === 'deque') && (
                          <>
                            <text
                              x={ds.x + 4 + cellW / 2}
                              y={ds.y + topOffset - 6}
                              textAnchor="middle"
                              fontSize={10}
                              fontWeight="600"
                              fontFamily='"IBM Plex Mono", Consolas, monospace'
                              fill={accentColor}
                            >
                              Front
                            </text>
                            <text
                              x={ds.x + 4 + (items.length - 0.5) * cellW}
                              y={ds.y + topOffset - 6}
                              textAnchor="middle"
                              fontSize={10}
                              fontWeight="600"
                              fontFamily='"IBM Plex Mono", Consolas, monospace'
                              fill={mutedColor}
                            >
                              Rear
                            </text>
                          </>
                        )}
                        {items.map((item, idx) => {
                          const rx = ds.x + 4 + idx * cellW
                          const ry = ds.y + topOffset
                          const displayIdx = idx + ds.indexBase
                          const hlKey = ds.highlights?.[idx] ?? ''
                          const hlMeta = hlKey
                            ? CELL_HIGHLIGHT_COLORS.find((c) => c.value === hlKey)
                            : undefined
                          const cellFill = hlMeta
                            ? theme === 'dark'
                              ? hlMeta.darkBg
                              : hlMeta.lightBg
                            : boxFill
                          const cellStroke = hlMeta
                            ? theme === 'dark'
                              ? hlMeta.darkBorder
                              : hlMeta.lightBorder
                            : boxStroke
                          const ptrLabel = ds.pointers?.[idx]
                          return (
                            <g
                              key={idx}
                              onPointerDown={(e) => {
                                if (tool === 'ink-select' && !spaceHeld && !isLocked) {
                                  dsCellClickRef.current = {
                                    id: ds.id,
                                    idx,
                                    startClientX: e.clientX,
                                    startClientY: e.clientY,
                                  }
                                }
                              }}
                              onDoubleClick={(e) => {
                                if (tool !== 'ink-select' || spaceHeld || isLocked) return
                                e.stopPropagation()
                                dsCellClickRef.current = null
                                openDsCellInlineEdit(ds, idx)
                              }}
                            >
                              <rect
                                x={rx}
                                y={ry}
                                width={cellW}
                                height={cellH}
                                fill={cellFill}
                                stroke={cellStroke}
                                strokeWidth={hlMeta ? 1.9 : 1.4}
                              />
                              <text
                                x={rx + cellW / 2}
                                y={ry + cellH / 2}
                                textAnchor="middle"
                                dominantBaseline="central"
                                fontSize={14}
                                fontWeight="600"
                                fontFamily='"IBM Plex Mono", Consolas, monospace'
                                fill={textColor}
                              >
                                {item}
                              </text>
                              {ds.showIndex && (
                                <text
                                  x={rx + cellW / 2}
                                  y={ry + cellH + 13}
                                  textAnchor="middle"
                                  fontSize={11}
                                  fontFamily='"IBM Plex Mono", Consolas, monospace'
                                  fill={mutedColor}
                                >
                                  {displayIdx}
                                </text>
                              )}
                              {ptrLabel && (
                                <text
                                  x={rx + cellW / 2}
                                  y={ry + cellH + (ds.showIndex ? 35 : 19)}
                                  textAnchor="middle"
                                  fontSize={15}
                                  fontWeight="700"
                                  fontFamily='"IBM Plex Mono", Consolas, monospace'
                                  fill={accentColor}
                                >
                                  ↑ {ptrLabel}
                                </text>
                              )}
                            </g>
                          )
                        })}
                      </>
                    )}
                  </g>
                )
              })}
            </g>

            {/* World-space Ink Annotation Layer */}
            {inkVisible && (
              <g className="ge-ink-layer" style={{ pointerEvents: 'none' }}>
                {(() => {
                  const renderStroke = (stroke: InkStroke, isLive = false) => {
                    const color = resolveInkColor(stroke.color, theme)
                    const isSel = selectedInkSet.has(stroke.id)
                    const tx = isSel && inkMoveOffset ? inkMoveOffset.dx : 0
                    const ty = isSel && inkMoveOffset ? inkMoveOffset.dy : 0
                    const transform = tx || ty ? `translate(${tx}, ${ty})` : undefined

                    if (stroke.shape) {
                      const sh = stroke.shape
                      if (sh.type === 'line') {
                        return (
                          <line
                            key={stroke.id}
                            x1={sh.x1}
                            y1={sh.y1}
                            x2={sh.x2}
                            y2={sh.y2}
                            transform={transform}
                            stroke={color}
                            strokeWidth={stroke.size}
                            strokeLinecap="round"
                          />
                        )
                      }
                      if (sh.type === 'ellipse') {
                        return (
                          <ellipse
                            key={stroke.id}
                            cx={sh.cx}
                            cy={sh.cy}
                            rx={sh.rx}
                            ry={sh.ry}
                            transform={transform}
                            fill="none"
                            stroke={color}
                            strokeWidth={stroke.size}
                          />
                        )
                      }
                      return (
                        <polygon
                          key={stroke.id}
                          points={sh.points.map((p) => `${p.x},${p.y}`).join(' ')}
                          transform={transform}
                          fill="none"
                          stroke={color}
                          strokeWidth={stroke.size}
                          strokeLinejoin="round"
                        />
                      )
                    }

                    return (
                      <path
                        key={stroke.id}
                        d={buildInkStrokePath(stroke, { last: !isLive })}
                        transform={transform}
                        fill={color}
                        stroke="none"
                      />
                    )
                  }

                  return (
                    <>
                      {inkStrokes.map((s) => renderStroke(s, false))}
                      {activeStroke && renderStroke(activeStroke, true)}
                    </>
                  )
                })()}
              </g>
            )}

            {/* Selected ink & elements bounding box */}
            {selectedCombinedBounds && tool === 'ink-select' && (
              <rect
                x={selectedCombinedBounds.minX - 6 + (inkMoveOffset?.dx ?? 0)}
                y={selectedCombinedBounds.minY - 6 + (inkMoveOffset?.dy ?? 0)}
                width={selectedCombinedBounds.maxX - selectedCombinedBounds.minX + 12}
                height={selectedCombinedBounds.maxY - selectedCombinedBounds.minY + 12}
                rx={6 / zoom}
                fill={theme === 'dark' ? 'rgba(96,165,250,0.08)' : 'rgba(29,78,216,0.06)'}
                stroke={pal.selected}
                strokeWidth={1.5 / zoom}
                strokeDasharray={`${5 / zoom} ${4 / zoom}`}
                style={{ pointerEvents: 'none' }}
              />
            )}

            {/* Element resize handles: hidden when element is locked */}
            {singleSelectedElement && !singleSelectedElement.locked && tool === 'ink-select' && !spaceHeld && (() => {
              const eff =
                resizePreview && resizePreview.id === singleSelectedElement.id
                  ? resizeBoardElement(singleSelectedElement, resizePreview.width, resizePreview.height)
                  : singleSelectedElement
              const bounds = getBoardElementBounds(eff)
              const dx = inkMoveOffset?.dx ?? 0
              const dy = inkMoveOffset?.dy ?? 0
              const bx = bounds.minX + dx
              const by = bounds.minY + dy
              const bw = bounds.maxX - bounds.minX
              const bh = bounds.maxY - bounds.minY
              const pad = 6
              const rx = bx + bw + pad
              const ry = by + bh / 2
              const btmX = bx + bw / 2
              const btmY = by + bh + pad
              const cx = bx + bw + pad
              const cy = by + bh + pad
              const sq = 11 / zoom
              const barLong = 18 / zoom
              const barShort = 6 / zoom
              const hit = 24 / zoom

              const startResize = (mode: ResizeMode) => (e: React.PointerEvent) => {
                e.stopPropagation()
                e.preventDefault()
                safeSetPointerCapture(svgRef.current, e.pointerId)
                const curBounds = getBoardElementBounds(singleSelectedElement)
                const origW = Math.max(1, curBounds.maxX - curBounds.minX)
                const origH = Math.max(1, curBounds.maxY - curBounds.minY)
                resizeDragRef.current = {
                  id: singleSelectedElement.id,
                  mode,
                  origX: singleSelectedElement.x,
                  origY: singleSelectedElement.y,
                  origW,
                  origH,
                  currW: origW,
                  currH: origH,
                }
                setResizePreview({ id: singleSelectedElement.id, width: origW, height: origH })
              }

              return (
                <>
                  {/* Right edge: horizontal resize */}
                  <g
                    style={{ cursor: 'ew-resize', pointerEvents: 'auto' }}
                    onPointerDown={startResize('x')}
                  >
                    <circle cx={rx} cy={ry} r={hit / 2} fill="transparent" />
                    <rect
                      x={rx - barShort / 2}
                      y={ry - barLong / 2}
                      width={barShort}
                      height={barLong}
                      rx={barShort / 2}
                      fill={pal.selected}
                      stroke={pal.bg}
                      strokeWidth={1.5 / zoom}
                    />
                  </g>

                  {/* Bottom edge: vertical resize */}
                  <g
                    style={{ cursor: 'ns-resize', pointerEvents: 'auto' }}
                    onPointerDown={startResize('y')}
                  >
                    <circle cx={btmX} cy={btmY} r={hit / 2} fill="transparent" />
                    <rect
                      x={btmX - barLong / 2}
                      y={btmY - barShort / 2}
                      width={barLong}
                      height={barShort}
                      rx={barShort / 2}
                      fill={pal.selected}
                      stroke={pal.bg}
                      strokeWidth={1.5 / zoom}
                    />
                  </g>

                  {/* Bottom-right corner: uniform proportional scale */}
                  <g
                    style={{ cursor: 'nwse-resize', pointerEvents: 'auto' }}
                    onPointerDown={startResize('corner')}
                  >
                    <circle cx={cx} cy={cy} r={hit / 2} fill="transparent" />
                    <rect
                      x={cx - sq / 2}
                      y={cy - sq / 2}
                      width={sq}
                      height={sq}
                      rx={3 / zoom}
                      fill={pal.selected}
                      stroke={pal.bg}
                      strokeWidth={1.8 / zoom}
                    />
                  </g>
                </>
              )
            })()}

            {/* Rectangular marquee selection box */}
            {marquee && (
              <rect
                x={Math.min(marquee.x1, marquee.x2)}
                y={Math.min(marquee.y1, marquee.y2)}
                width={Math.abs(marquee.x2 - marquee.x1)}
                height={Math.abs(marquee.y2 - marquee.y1)}
                fill={theme === 'dark' ? 'rgba(96,165,250,0.12)' : 'rgba(29,78,216,0.09)'}
                stroke={pal.selected}
                strokeWidth={1.5 / zoom}
                strokeDasharray={`${4 / zoom} ${3 / zoom}`}
                style={{ pointerEvents: 'none' }}
              />
            )}

            {/* Ephemeral Laser Pointer trail */}
            {laserFrame.points.length > 0 && (() => {
              const { points, now } = laserFrame
              const maxAge = 1200
              const head = points[points.length - 1]
              return (
                <g style={{ pointerEvents: 'none' }}>
                  {points.slice(1).map((pt, i) => {
                    const prev = points[i]
                    const age = now - pt.t
                    const alpha = Math.max(0, 1 - age / maxAge)
                    return (
                      <line
                        key={`${pt.t}-${i}`}
                        x1={prev.x}
                        y1={prev.y}
                        x2={pt.x}
                        y2={pt.y}
                        stroke="#ef4444"
                        strokeWidth={(5.5 * alpha + 1.5) / zoom}
                        strokeOpacity={alpha * 0.72}
                        strokeLinecap="round"
                      />
                    )
                  })}
                  <circle
                    cx={head.x}
                    cy={head.y}
                    r={9 / zoom}
                    fill="rgba(239,68,68,0.28)"
                  />
                  <circle
                    cx={head.x}
                    cy={head.y}
                    r={4.2 / zoom}
                    fill="#ef4444"
                  />
                </g>
              )
            })()}

            {/* Eraser ring cursor */}
            {tool === 'eraser' && eraserCursor && !spaceHeld && (
              <circle
                cx={eraserCursor.x}
                cy={eraserCursor.y}
                r={14 / zoom}
                fill="none"
                stroke={pal.edgeHover}
                strokeWidth={1.5 / zoom}
                strokeDasharray={`${3 / zoom} ${3 / zoom}`}
                style={{ pointerEvents: 'none' }}
              />
            )}
          </svg>
        </g>

        {state.nodes.length === 0 && !isInkTool && inkStrokes.length === 0 && (
          <text
            x="50%"
            y="50%"
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="14"
            fill={pal.edge}
            style={{ pointerEvents: 'none' }}
          >
            Nhấp đúp để tạo đỉnh, hoặc mở nút &quot;Đồ thị&quot; để nhập danh sách cạnh
          </text>
        )}
      </svg>

      {/* Inline floating editor (double-click node or edge) */}
      {inlineEdit && (
        <input
          ref={inlineInputRef}
          className="ge-inline-editor"
          style={{ left: inlineEdit.x, top: inlineEdit.y }}
          value={inlineEdit.value}
          onChange={(e) => setInlineEdit({ ...inlineEdit, value: e.target.value })}
          onBlur={commitInlineEdit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitInlineEdit()
            } else if (e.key === 'Escape') {
              setInlineEdit(null)
            }
          }}
          aria-label={inlineEdit.kind === 'node' ? 'Sửa nhãn đỉnh' : 'Sửa trọng số cạnh'}
        />
      )}

      {/* Quick Action Bar above single selected element (Lock, Duplicate, Push/Pop, Delete) */}
      {singleSelectedElement && tool === 'ink-select' && !spaceHeld && !elementEdit && (() => {
        const eff =
          resizePreview && resizePreview.id === singleSelectedElement.id
            ? resizeBoardElement(singleSelectedElement, resizePreview.width, resizePreview.height)
            : singleSelectedElement
        const bounds = getBoardElementBounds(eff)
        const dx = !singleSelectedElement.locked && inkMoveOffset ? inkMoveOffset.dx : 0
        const dy = !singleSelectedElement.locked && inkMoveOffset ? inkMoveOffset.dy : 0
        const topLeft = worldToContainerPx(bounds.minX + dx, bounds.minY + dy)
        const topRight = worldToContainerPx(bounds.maxX + dx, bounds.minY + dy)
        const cx = (topLeft.x + topRight.x) / 2
        const barTop = Math.max(8, topLeft.y - 42)
        const barLeft = Math.max(10, Math.min(cx - 120, (wrapRef.current?.clientWidth ?? 800) - 320))
        const isDs = singleSelectedElement.kind === 'ds'
        const dsEl = isDs ? (singleSelectedElement as DsBoardElement) : null
        const canEditEl = singleSelectedElement.kind !== 'image' && !singleSelectedElement.locked

        return (
          <div
            className="ge-quick-bar"
            style={{ left: barLeft, top: barTop }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {canEditEl && (
              <button
                type="button"
                className="ge-quick-btn"
                title="Sửa nội dung (hoặc nhấp đúp)"
                onClick={() => {
                  const target = singleSelectedElement
                  setDsCellEdit(null)
                  setGridCellEdit(null)
                  const pos = worldToContainerPx(target.x, target.y)
                  if (target.kind === 'code') {
                    setElementEdit({
                      kind: 'code',
                      id: target.id,
                      lang: target.lang,
                      content: target.content,
                      x: Math.max(12, Math.min(pos.x, (wrapRef.current?.clientWidth ?? 800) - 300)),
                      y: Math.max(12, Math.min(pos.y, (wrapRef.current?.clientHeight ?? 600) - 210)),
                    })
                  } else if (target.kind === 'ds') {
                    setElementEdit({
                      kind: 'ds',
                      id: target.id,
                      title: target.title ?? '',
                      rawItems: target.items.join(' '),
                      indexBase: target.indexBase,
                      showIndex: target.showIndex,
                      x: Math.max(12, Math.min(pos.x, (wrapRef.current?.clientWidth ?? 800) - 280)),
                      y: Math.max(12, Math.min(pos.y, (wrapRef.current?.clientHeight ?? 600) - 180)),
                    })
                  } else if (target.kind === 'text') {
                    setElementEdit({
                      kind: 'text',
                      id: target.id,
                      content: target.content,
                      color: target.color,
                      size: target.size,
                      x: Math.max(12, Math.min(pos.x, (wrapRef.current?.clientWidth ?? 800) - 260)),
                      y: Math.max(12, Math.min(pos.y, (wrapRef.current?.clientHeight ?? 600) - 170)),
                    })
                  } else if (target.kind === 'dp-grid') {
                    setElementEdit({
                      kind: 'dp-grid',
                      id: target.id,
                      title: target.title ?? '',
                      rows: target.rows,
                      cols: target.cols,
                      rawCells: target.cells.map((row) => row.join(' ')).join('\n'),
                      indexBase: target.indexBase,
                      showIndex: target.showIndex,
                      x: Math.max(12, Math.min(pos.x, (wrapRef.current?.clientWidth ?? 800) - 300)),
                      y: Math.max(12, Math.min(pos.y, (wrapRef.current?.clientHeight ?? 600) - 240)),
                    })
                  }
                }}
              >
                Sửa
              </button>
            )}
            <button
              type="button"
              className={`ge-quick-btn${singleSelectedElement.locked ? ' is-active' : ''}`}
              title={singleSelectedElement.locked ? 'Mở khóa vị trí' : 'Khóa vị trí (tránh kéo nhầm)'}
              onClick={() =>
                onUpdateElement({
                  ...singleSelectedElement,
                  locked: !singleSelectedElement.locked,
                })
              }
            >
              {singleSelectedElement.locked ? 'Mở khóa' : 'Khóa'}
            </button>
            {dsEl && !dsEl.locked && dsEl.dsKind === 'stack' && (
              <>
                <span className="ge-quick-sep" />
                <button
                  type="button"
                  className="ge-quick-btn"
                  title="Thêm phần tử lên đỉnh Stack (Push)"
                  onClick={() => {
                    const updated: DsBoardElement = { ...dsEl, items: [...dsEl.items, '0'] }
                    onUpdateElement(updated)
                    openDsCellInlineEdit(updated, updated.items.length - 1)
                  }}
                >
                  + Push
                </button>
                <button
                  type="button"
                  className="ge-quick-btn"
                  disabled={dsEl.items.length <= 1}
                  title="Xóa phần tử đỉnh Stack (Pop)"
                  onClick={() => {
                    if (dsEl.items.length <= 1) return
                    const nextItems = dsEl.items.slice(0, -1)
                    const nextHl: Record<number, string> = {}
                    const nextPtr: Record<number, string> = {}
                    if (dsEl.highlights) {
                      for (const [k, v] of Object.entries(dsEl.highlights)) {
                        const idx = Number(k)
                        if (idx < nextItems.length) nextHl[idx] = v
                      }
                    }
                    if (dsEl.pointers) {
                      for (const [k, v] of Object.entries(dsEl.pointers)) {
                        const idx = Number(k)
                        if (idx < nextItems.length) nextPtr[idx] = v
                      }
                    }
                    onUpdateElement({
                      ...dsEl,
                      items: nextItems,
                      highlights: Object.keys(nextHl).length ? nextHl : undefined,
                      pointers: Object.keys(nextPtr).length ? nextPtr : undefined,
                    })
                    setDsCellEdit(null)
                    setDsCellInlineEdit(null)
                  }}
                >
                  − Pop
                </button>
              </>
            )}
            {dsEl && !dsEl.locked && (dsEl.dsKind === 'queue' || dsEl.dsKind === 'deque') && (
              <>
                <span className="ge-quick-sep" />
                <button
                  type="button"
                  className="ge-quick-btn"
                  title="Thêm phần tử vào đầu Deque (Push Front)"
                  onClick={() => {
                    const nextHl: Record<number, string> = {}
                    const nextPtr: Record<number, string> = {}
                    if (dsEl.highlights) {
                      for (const [k, v] of Object.entries(dsEl.highlights)) {
                        nextHl[Number(k) + 1] = v
                      }
                    }
                    if (dsEl.pointers) {
                      for (const [k, v] of Object.entries(dsEl.pointers)) {
                        nextPtr[Number(k) + 1] = v
                      }
                    }
                    const updated: DsBoardElement = {
                      ...dsEl,
                      items: ['0', ...dsEl.items],
                      highlights: Object.keys(nextHl).length ? nextHl : undefined,
                      pointers: Object.keys(nextPtr).length ? nextPtr : undefined,
                    }
                    onUpdateElement(updated)
                    openDsCellInlineEdit(updated, 0)
                  }}
                >
                  + Front
                </button>
                <button
                  type="button"
                  className="ge-quick-btn"
                  disabled={dsEl.items.length <= 1}
                  title="Xóa phần tử đầu Deque (Pop Front)"
                  onClick={() => {
                    if (dsEl.items.length <= 1) return
                    const nextItems = dsEl.items.slice(1)
                    const nextHl: Record<number, string> = {}
                    const nextPtr: Record<number, string> = {}
                    if (dsEl.highlights) {
                      for (const [k, v] of Object.entries(dsEl.highlights)) {
                        const idx = Number(k)
                        if (idx > 0) nextHl[idx - 1] = v
                      }
                    }
                    if (dsEl.pointers) {
                      for (const [k, v] of Object.entries(dsEl.pointers)) {
                        const idx = Number(k)
                        if (idx > 0) nextPtr[idx - 1] = v
                      }
                    }
                    onUpdateElement({
                      ...dsEl,
                      items: nextItems,
                      highlights: Object.keys(nextHl).length ? nextHl : undefined,
                      pointers: Object.keys(nextPtr).length ? nextPtr : undefined,
                    })
                    setDsCellEdit(null)
                    setDsCellInlineEdit(null)
                  }}
                >
                  − Front
                </button>
                <span className="ge-quick-sep" />
                <button
                  type="button"
                  className="ge-quick-btn"
                  title="Thêm phần tử vào cuối Deque (Push Rear)"
                  onClick={() => {
                    const updated: DsBoardElement = { ...dsEl, items: [...dsEl.items, '0'] }
                    onUpdateElement(updated)
                    openDsCellInlineEdit(updated, updated.items.length - 1)
                  }}
                >
                  + Rear
                </button>
                <button
                  type="button"
                  className="ge-quick-btn"
                  disabled={dsEl.items.length <= 1}
                  title="Xóa phần tử cuối Deque (Pop Rear)"
                  onClick={() => {
                    if (dsEl.items.length <= 1) return
                    const nextItems = dsEl.items.slice(0, -1)
                    const nextHl: Record<number, string> = {}
                    const nextPtr: Record<number, string> = {}
                    if (dsEl.highlights) {
                      for (const [k, v] of Object.entries(dsEl.highlights)) {
                        const idx = Number(k)
                        if (idx < nextItems.length) nextHl[idx] = v
                      }
                    }
                    if (dsEl.pointers) {
                      for (const [k, v] of Object.entries(dsEl.pointers)) {
                        const idx = Number(k)
                        if (idx < nextItems.length) nextPtr[idx] = v
                      }
                    }
                    onUpdateElement({
                      ...dsEl,
                      items: nextItems,
                      highlights: Object.keys(nextHl).length ? nextHl : undefined,
                      pointers: Object.keys(nextPtr).length ? nextPtr : undefined,
                    })
                    setDsCellEdit(null)
                    setDsCellInlineEdit(null)
                  }}
                >
                  − Rear
                </button>
              </>
            )}
          </div>
        )
      })()}

      {/* In-place inline input for double-clicked Array / Stack / Deque cell */}
      {dsCellInlineEdit && (
        <input
          ref={dsCellInputRef}
          type="text"
          className="ge-ds-cell-input"
          style={{
            left: dsCellInlineEdit.left,
            top: dsCellInlineEdit.top,
            width: dsCellInlineEdit.width,
            height: dsCellInlineEdit.height,
          }}
          value={dsCellInlineEdit.value}
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) =>
            setDsCellInlineEdit({ ...dsCellInlineEdit, value: e.target.value })
          }
          onBlur={commitDsCellInlineEdit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitDsCellInlineEdit()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              setDsCellInlineEdit(null)
            }
          }}
          aria-label="Sửa giá trị ô phần tử"
        />
      )}

      {/* Quick cell popover for Array / Stack / Deque: highlight + pointer label */}
      {dsCellEdit && tool === 'ink-select' && selectedElementSet.has(dsCellEdit.id) && (() => {
        const ds = elements.find((x) => x.id === dsCellEdit.id) as DsBoardElement | undefined
        if (!ds) return null
        const currHl = ds.highlights?.[dsCellEdit.idx] ?? ''
        const currPtr = ds.pointers?.[dsCellEdit.idx] ?? ''
        const savedCustom = ds.customPointers ?? []
        const activePtrs = ds.pointers
          ? Object.values(ds.pointers)
              .map((v) => v.trim())
              .filter(Boolean)
          : []
        const ptrChips = Array.from(new Set(['i', 'j', ...savedCustom, ...activePtrs]))
        const updateCell = (nextHl: string, nextPtr: string) => {
          const highlights = { ...(ds.highlights ?? {}) }
          if (nextHl) highlights[dsCellEdit.idx] = nextHl
          else delete highlights[dsCellEdit.idx]
          const pointers = { ...(ds.pointers ?? {}) }
          const trimmedPtr = nextPtr.trim()
          let nextCustom = savedCustom
          if (trimmedPtr) {
            for (const [k, v] of Object.entries(pointers)) {
              if (Number(k) !== dsCellEdit.idx && v.trim() === trimmedPtr) {
                delete pointers[Number(k)]
              }
            }
            pointers[dsCellEdit.idx] = trimmedPtr
            if (trimmedPtr !== 'i' && trimmedPtr !== 'j' && !savedCustom.includes(trimmedPtr)) {
              nextCustom = [...savedCustom, trimmedPtr]
            }
          } else {
            delete pointers[dsCellEdit.idx]
          }
          onUpdateElement({
            ...ds,
            highlights: Object.keys(highlights).length ? highlights : undefined,
            pointers: Object.keys(pointers).length ? pointers : undefined,
            customPointers: nextCustom.length ? nextCustom : undefined,
          })
        }
        return (
          <div
            className="ge-cell-popover"
            style={{ left: dsCellEdit.x, top: dsCellEdit.y }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="ge-cell-popover-row">
              {CELL_HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`ge-cell-swatch${currHl === c.value ? ' is-active' : ''}`}
                  title={c.label}
                  onClick={() => updateCell(c.value, currPtr)}
                >
                  <span
                    style={{
                      background: c.value
                        ? theme === 'dark'
                          ? c.darkBorder
                          : c.lightBorder
                        : 'transparent',
                    }}
                  />
                </button>
              ))}
            </div>
            <div className="ge-cell-popover-row" style={{ flexWrap: 'wrap' }}>
              {ptrChips.map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  className={`ge-ptr-chip${currPtr === lbl ? ' is-active' : ''}`}
                  onClick={() => {
                    const nextPtr = currPtr === lbl ? '' : lbl
                    updateCell(currHl, nextPtr)
                    setDsCellEdit({ ...dsCellEdit, ptrInput: nextPtr })
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="ge-cell-popover-row">
              <input
                type="text"
                className="ge-insert-input ge-mono"
                style={{ flex: 1, minWidth: 56, padding: '2px 6px', fontSize: '0.72rem' }}
                value={dsCellEdit.ptrInput}
                placeholder="Thêm biến..."
                aria-label="Tên biến con trỏ"
                onChange={(e) => setDsCellEdit({ ...dsCellEdit, ptrInput: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    updateCell(currHl, dsCellEdit.ptrInput)
                  } else if (e.key === 'Escape') {
                    setDsCellEdit(null)
                  }
                }}
              />
              <button
                type="button"
                className="ge-quick-btn is-primary"
                onClick={() => updateCell(currHl, dsCellEdit.ptrInput)}
              >
                OK
              </button>
            </div>
          </div>
        )
      })()}

      {/* Quick cell popover for DP Grid: value + highlight color */}
      {gridCellEdit && tool === 'ink-select' && selectedElementSet.has(gridCellEdit.id) && (() => {
        const g = elements.find((x) => x.id === gridCellEdit.id) as GridBoardElement | undefined
        if (!g) return null
        const key = `${gridCellEdit.r},${gridCellEdit.c}`
        const currHl = g.highlights?.[key] ?? ''
        const saveGridCell = (nextVal: string, nextHl: string) => {
          const cells = g.cells.map((row, ri) =>
            ri === gridCellEdit.r
              ? row.map((v, ci) => (ci === gridCellEdit.c ? nextVal : v))
              : row,
          )
          const highlights = { ...(g.highlights ?? {}) }
          if (nextHl) highlights[key] = nextHl
          else delete highlights[key]
          onUpdateElement({
            ...g,
            cells,
            highlights: Object.keys(highlights).length ? highlights : undefined,
          })
        }
        return (
          <div
            className="ge-cell-popover"
            style={{ left: gridCellEdit.x, top: gridCellEdit.y }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="ge-cell-popover-row">
              <input
                type="text"
                className="ge-insert-input ge-mono"
                autoFocus
                value={gridCellEdit.value}
                placeholder={`[${gridCellEdit.r + g.indexBase}][${gridCellEdit.c + g.indexBase}]`}
                onChange={(e) => setGridCellEdit({ ...gridCellEdit, value: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    saveGridCell(gridCellEdit.value, currHl)
                    setGridCellEdit(null)
                  } else if (e.key === 'Escape') {
                    setGridCellEdit(null)
                  }
                }}
              />
              <button
                type="button"
                className="ge-quick-btn is-primary"
                onClick={() => {
                  saveGridCell(gridCellEdit.value, currHl)
                  setGridCellEdit(null)
                }}
              >
                OK
              </button>
            </div>
            <div className="ge-cell-popover-row">
              {CELL_HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`ge-cell-swatch${currHl === c.value ? ' is-active' : ''}`}
                  title={c.label}
                  onClick={() => saveGridCell(gridCellEdit.value, c.value)}
                >
                  <span
                    style={{
                      background: c.value
                        ? theme === 'dark'
                          ? c.darkBorder
                          : c.lightBorder
                        : 'transparent',
                    }}
                  />
                </button>
              ))}
            </div>
          </div>
        )
      })()}

      {/* Floating editor for Code / DS / Text / DP Grid elements */}
      {elementEdit && (
        <div
          className="ge-element-editor"
          style={{ left: elementEdit.x, top: elementEdit.y }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {elementEdit.kind === 'code' ? (
            <>
              <textarea
                className="ge-insert-textarea ge-mono"
                rows={6}
                autoFocus
                value={elementEdit.content}
                onChange={(e) => setElementEdit({ ...elementEdit, content: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setElementEdit(null)
                }}
              />
              <div className="ge-insert-footer">
                <button type="button" className="ge-btn ge-btn--ghost" onClick={() => setElementEdit(null)}>
                  Hủy
                </button>
                <button
                  type="button"
                  className="ge-btn ge-btn--primary"
                  onClick={() => {
                    const target = elements.find((x) => x.id === elementEdit.id) as
                      | CodeBoardElement
                      | undefined
                    if (target && elementEdit.content.trim()) {
                      onUpdateElement({
                        ...target,
                        lang: 'cpp',
                        content: elementEdit.content.replace(/\s+$/, ''),
                      })
                    }
                    setElementEdit(null)
                  }}
                >
                  Lưu
                </button>
              </div>
            </>
          ) : elementEdit.kind === 'text-new' || elementEdit.kind === 'text' ? (
            <>
              <textarea
                className="ge-insert-textarea"
                rows={3}
                autoFocus
                placeholder="Gõ ghi chú (Ctrl+Enter để lưu)..."
                value={elementEdit.content}
                onChange={(e) => setElementEdit({ ...elementEdit, content: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setElementEdit(null)
                  } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault()
                    const content = elementEdit.content.replace(/\s+$/, '')
                    if (content.trim()) {
                      if (elementEdit.kind === 'text-new') {
                        onAddText?.(elementEdit.worldX, elementEdit.worldY, content)
                      } else {
                        const target = elements.find((x) => x.id === elementEdit.id) as
                          | TextBoardElement
                          | undefined
                        if (target) {
                          onUpdateElement({
                            ...target,
                            content,
                            color: elementEdit.color,
                            size: elementEdit.size,
                          })
                        }
                      }
                    }
                    setElementEdit(null)
                  }
                }}
              />
              {elementEdit.kind === 'text' && (
                <div className="ge-insert-row">
                  <div className="ge-segmented">
                    {(['sm', 'md', 'lg'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        className={elementEdit.size === sz ? 'is-active' : ''}
                        onClick={() => setElementEdit({ ...elementEdit, size: sz })}
                      >
                        {sz.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="ge-insert-footer">
                <button type="button" className="ge-btn ge-btn--ghost" onClick={() => setElementEdit(null)}>
                  Hủy
                </button>
                <button
                  type="button"
                  className="ge-btn ge-btn--primary"
                  disabled={!elementEdit.content.trim()}
                  onClick={() => {
                    const content = elementEdit.content.replace(/\s+$/, '')
                    if (content.trim()) {
                      if (elementEdit.kind === 'text-new') {
                        onAddText?.(elementEdit.worldX, elementEdit.worldY, content)
                      } else {
                        const target = elements.find((x) => x.id === elementEdit.id) as
                          | TextBoardElement
                          | undefined
                        if (target) {
                          onUpdateElement({
                            ...target,
                            content,
                            color: elementEdit.color,
                            size: elementEdit.size,
                          })
                        }
                      }
                    }
                    setElementEdit(null)
                  }}
                >
                  Lưu
                </button>
              </div>
            </>
          ) : elementEdit.kind === 'dp-grid' ? (
            <>
              <input
                type="text"
                className="ge-insert-input ge-mono"
                value={elementEdit.title}
                onChange={(e) => setElementEdit({ ...elementEdit, title: e.target.value })}
                placeholder="Tên (vd: dp)"
              />
              <textarea
                className="ge-insert-textarea ge-mono"
                rows={4}
                autoFocus
                value={elementEdit.rawCells}
                onChange={(e) => setElementEdit({ ...elementEdit, rawCells: e.target.value })}
                placeholder="Mỗi dòng 1 hàng..."
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setElementEdit(null)
                }}
              />
              <div className="ge-insert-row">
                <label className="ge-toggle ge-toggle--sm">
                  <input
                    type="checkbox"
                    checked={elementEdit.showIndex}
                    onChange={(e) =>
                      setElementEdit({ ...elementEdit, showIndex: e.target.checked })
                    }
                  />
                  <span>Chỉ số i, j</span>
                </label>
                {elementEdit.showIndex && (
                  <div className="ge-segmented">
                    <button
                      type="button"
                      className={elementEdit.indexBase === 0 ? 'is-active' : ''}
                      onClick={() => setElementEdit({ ...elementEdit, indexBase: 0 })}
                    >
                      0-based
                    </button>
                    <button
                      type="button"
                      className={elementEdit.indexBase === 1 ? 'is-active' : ''}
                      onClick={() => setElementEdit({ ...elementEdit, indexBase: 1 })}
                    >
                      1-based
                    </button>
                  </div>
                )}
              </div>
              <div className="ge-insert-footer">
                <button type="button" className="ge-btn ge-btn--ghost" onClick={() => setElementEdit(null)}>
                  Hủy
                </button>
                <button
                  type="button"
                  className="ge-btn ge-btn--primary"
                  onClick={() => {
                    const target = elements.find((x) => x.id === elementEdit.id) as
                      | GridBoardElement
                      | undefined
                    if (target) {
                      const parsed = parseGridValues(
                        elementEdit.rawCells,
                        elementEdit.rows,
                        elementEdit.cols,
                      )
                      onUpdateElement({
                        ...target,
                        title: elementEdit.title.trim() || undefined,
                        rows: parsed.rows,
                        cols: parsed.cols,
                        cells: parsed.cells,
                        indexBase: elementEdit.indexBase,
                        showIndex: elementEdit.showIndex,
                      })
                    }
                    setElementEdit(null)
                  }}
                >
                  Lưu
                </button>
              </div>
            </>
          ) : (
            <>
              <input
                type="text"
                className="ge-insert-input ge-mono"
                value={elementEdit.title}
                onChange={(e) => setElementEdit({ ...elementEdit, title: e.target.value })}
                placeholder="Tên (vd: a)"
              />
              <input
                type="text"
                className="ge-insert-input ge-mono"
                autoFocus
                value={elementEdit.rawItems}
                onChange={(e) => setElementEdit({ ...elementEdit, rawItems: e.target.value })}
                placeholder="VD: 3 7 1 9 4"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    const target = elements.find((x) => x.id === elementEdit.id) as
                      | DsBoardElement
                      | undefined
                    const nextItems = parseDsValues(elementEdit.rawItems)
                    if (target && nextItems.length > 0) {
                      const nextHl: Record<number, string> = {}
                      const nextPtr: Record<number, string> = {}
                      if (target.highlights) {
                        for (const [k, v] of Object.entries(target.highlights)) {
                          const idx = Number(k)
                          if (idx < nextItems.length) nextHl[idx] = v
                        }
                      }
                      if (target.pointers) {
                        for (const [k, v] of Object.entries(target.pointers)) {
                          const idx = Number(k)
                          if (idx < nextItems.length) nextPtr[idx] = v
                        }
                      }
                      onUpdateElement({
                        ...target,
                        title: elementEdit.title.trim(),
                        items: nextItems,
                        indexBase: elementEdit.indexBase,
                        showIndex: elementEdit.showIndex,
                        highlights: Object.keys(nextHl).length ? nextHl : undefined,
                        pointers: Object.keys(nextPtr).length ? nextPtr : undefined,
                      })
                    }
                    setElementEdit(null)
                  } else if (e.key === 'Escape') {
                    setElementEdit(null)
                  }
                }}
              />
              <div className="ge-insert-row">
                <label className="ge-toggle ge-toggle--sm">
                  <input
                    type="checkbox"
                    checked={elementEdit.showIndex}
                    onChange={(e) =>
                      setElementEdit({ ...elementEdit, showIndex: e.target.checked })
                    }
                  />
                  <span>Chỉ số</span>
                </label>
                {elementEdit.showIndex && (
                  <div className="ge-segmented">
                    <button
                      type="button"
                      className={elementEdit.indexBase === 0 ? 'is-active' : ''}
                      onClick={() => setElementEdit({ ...elementEdit, indexBase: 0 })}
                    >
                      0-based
                    </button>
                    <button
                      type="button"
                      className={elementEdit.indexBase === 1 ? 'is-active' : ''}
                      onClick={() => setElementEdit({ ...elementEdit, indexBase: 1 })}
                    >
                      1-based
                    </button>
                  </div>
                )}
              </div>
              <div className="ge-insert-footer">
                <button type="button" className="ge-btn ge-btn--ghost" onClick={() => setElementEdit(null)}>
                  Hủy
                </button>
                <button
                  type="button"
                  className="ge-btn ge-btn--primary"
                  onClick={() => {
                    const target = elements.find((x) => x.id === elementEdit.id) as
                      | DsBoardElement
                      | undefined
                    const nextItems = parseDsValues(elementEdit.rawItems)
                    if (target && nextItems.length > 0) {
                      const nextHl: Record<number, string> = {}
                      const nextPtr: Record<number, string> = {}
                      if (target.highlights) {
                        for (const [k, v] of Object.entries(target.highlights)) {
                          const idx = Number(k)
                          if (idx < nextItems.length) nextHl[idx] = v
                        }
                      }
                      if (target.pointers) {
                        for (const [k, v] of Object.entries(target.pointers)) {
                          const idx = Number(k)
                          if (idx < nextItems.length) nextPtr[idx] = v
                        }
                      }
                      onUpdateElement({
                        ...target,
                        title: elementEdit.title.trim(),
                        items: nextItems,
                        indexBase: elementEdit.indexBase,
                        showIndex: elementEdit.showIndex,
                        highlights: Object.keys(nextHl).length ? nextHl : undefined,
                        pointers: Object.keys(nextPtr).length ? nextPtr : undefined,
                      })
                    }
                    setElementEdit(null)
                  }}
                >
                  Lưu
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Right-click context menu */}
      {contextMenu && (ctxNode || ctxEdge) && (
        <div
          className="ge-context-menu"
          style={{ left: contextMenu.clientX, top: contextMenu.clientY }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {ctxNode && (
            <>
              <button
                type="button"
                onClick={() => {
                  const pos = worldToContainerPx(ctxNode.x, ctxNode.y)
                  setInlineEdit({
                    kind: 'node',
                    id: ctxNode.id,
                    value: ctxNode.label,
                    x: pos.x,
                    y: pos.y,
                  })
                  setContextMenu(null)
                }}
              >
                Đổi nhãn đỉnh
              </button>
              <button
                type="button"
                onClick={() => {
                  onTogglePinNode(ctxNode.id)
                  setContextMenu(null)
                }}
              >
                {ctxNode.pinned ? 'Bỏ ghim vị trí' : 'Ghim cố định'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onAddEdge(ctxNode.id, ctxNode.id)
                  setContextMenu(null)
                }}
              >
                Thêm khuyên (self-loop)
              </button>
              <button
                type="button"
                className="is-danger"
                onClick={() => {
                  onDeleteNode(ctxNode.id)
                  setContextMenu(null)
                }}
              >
                Xóa đỉnh {ctxNode.label}
              </button>
            </>
          )}
          {ctxEdge && (
            <>
              <button
                type="button"
                onClick={() => {
                  const src = nodeMap.get(ctxEdge.source)
                  const dst = nodeMap.get(ctxEdge.target)
                  const mx = src && dst ? (src.x + dst.x) / 2 : 0
                  const my = src && dst ? (src.y + dst.y) / 2 : 0
                  const pos = worldToContainerPx(mx, my)
                  setInlineEdit({
                    kind: 'edge',
                    id: ctxEdge.id,
                    value: ctxEdge.weight !== undefined ? String(ctxEdge.weight) : '1',
                    x: pos.x,
                    y: pos.y,
                  })
                  setContextMenu(null)
                }}
              >
                Sửa trọng số
              </button>
              {state.config.directed && ctxEdge.source !== ctxEdge.target && (
                <button
                  type="button"
                  onClick={() => {
                    onReverseEdge(ctxEdge.id)
                    setContextMenu(null)
                  }}
                >
                  Đảo chiều ({ctxEdge.target} → {ctxEdge.source})
                </button>
              )}
              <button
                type="button"
                className="is-danger"
                onClick={() => {
                  onDeleteEdge(ctxEdge.id)
                  setContextMenu(null)
                }}
              >
                Xóa cạnh ({ctxEdge.source}–{ctxEdge.target})
              </button>
            </>
          )}
        </div>
      )}

      {/* Mode status pill */}
      {tool === 'add-edge' && (
        <div className="ge-mode-hint">
          {pendingNode
            ? `Đang nối từ "${pendingNode.label}" — nhấp đỉnh đích (hoặc Esc để hủy)`
            : 'Nhấp vùng trống tạo đỉnh · Nhấp 2 đỉnh (hoặc kéo) để nối cạnh'}
        </div>
      )}
    </div>
  )
}
