import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  AlgoStep,
  CanvasTool,
  GraphEdge,
  GraphNode,
  GraphState,
} from '../../lib/graphEditor/types'

const NODE_RADIUS = 22

export interface SelectedItem {
  kind: 'node' | 'edge'
  id: string
}

interface GraphCanvas2DProps {
  state: GraphState
  theme: 'dark' | 'light'
  tool: CanvasTool
  physics: boolean
  selected: SelectedItem | null
  algoStep?: AlgoStep | null
  fitTick: number
  onSelect: (item: SelectedItem | null) => void
  onMoveNode: (id: string, x: number, y: number) => void
  onApplyPositions: (positions: Record<string, { x: number; y: number }>) => void
  onAddNode: (x: number, y: number) => void
  onAddEdge: (source: string, target: string) => string | void
  onDeleteNode: (id: string) => void
  onDeleteEdge: (id: string) => void
  onRenameNode: (id: string, label: string) => void
  onUpdateEdgeWeight: (id: string, weight: number | undefined) => void
  onTogglePinNode: (id: string) => void
  onReverseEdge: (id: string) => void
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
  selected,
  algoStep,
  fitTick,
  onSelect,
  onMoveNode,
  onApplyPositions,
  onAddNode,
  onAddEdge,
  onDeleteNode,
  onDeleteEdge,
  onRenameNode,
  onUpdateEdgeWeight,
  onTogglePinNode,
  onReverseEdge,
}: GraphCanvas2DProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const pal = getPalette(theme)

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

  // Escape cancels pending edge, context menu, inline edit
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingSourceId(null)
        setContextMenu(null)
        setInlineEdit(null)
        setDragState(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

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
    for (const n of state.nodes) map.set(n.id, n)
    return map
  }, [state.nodes])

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

  const handleBackgroundPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return
    setContextMenu(null)
    if (inlineEdit) return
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
      e.currentTarget.setPointerCapture(e.pointerId)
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
        svgRef.current?.setPointerCapture(e.pointerId)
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
      svgRef.current?.setPointerCapture(e.pointerId)
      setDragState({
        kind: 'edge',
        sourceId: node.id,
        currX: node.x,
        currY: node.y,
      })
      return
    }

    svgRef.current?.setPointerCapture(e.pointerId)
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
        className={`ge-canvas-svg ge-canvas-svg--${tool}`}
        style={{ background: pal.bg }}
        onWheel={handleWheel}
        onPointerDown={handleBackgroundPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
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
          fill={`url(#ge-grid-${theme})`}
        />

        <g
          transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}
          style={{ transformOrigin: '50% 50%' }}
        >
          <svg x="50%" y="50%" overflow="visible">
            {/* Edges */}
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
            {state.nodes.map((node) => {
              const isSelected = selected?.kind === 'node' && selected.id === node.id
              const isPending = pendingSourceId === node.id
              const st = nodeStyle(node, isSelected, isPending)
              const distVal = algoStep?.distances?.[node.id]
              const showDist = distVal !== undefined
              const fontSize = node.label.length > 3 ? 11 : node.label.length > 2 ? 12 : 14

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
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
          </svg>
        </g>

        {state.nodes.length === 0 && (
          <text
            x="50%"
            y="50%"
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="14"
            fill={pal.edge}
            style={{ pointerEvents: 'none' }}
          >
            Nhấp đúp vào vùng trống (hoặc chọn chế độ Vẽ) để tạo đỉnh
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

      {/* Draw-mode status pill */}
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
