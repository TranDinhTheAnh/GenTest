import { useCallback, useMemo, useRef, useState } from 'react'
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
  selected: SelectedItem | null
  algoStep?: AlgoStep | null
  fitTick: number
  onSelect: (item: SelectedItem | null) => void
  onMoveNode: (id: string, x: number, y: number) => void
  onAddNode: (x: number, y: number) => void
  onAddEdge: (source: string, target: string) => void
  onDeleteNode: (id: string) => void
  onDeleteEdge: (id: string) => void
}

interface EdgeCurveMeta {
  edge: GraphEdge
  indexInGroup: number
  groupSize: number
  isSelfLoop: boolean
}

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

  // Also check if reverse directed edge exists so single A->B and B->A don't overlap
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
        edgeLabelBg: '#131922',
        edgeLabelText: '#e2e8f0',
        active: '#3b82f6',
        visited: '#10b981',
        frontier: '#f59e0b',
        rejected: '#ef4444',
        selected: '#60a5fa',
        badgeBg: '#1e293b',
        badgeText: '#93c5fd',
      }
    : {
        bg: '#f8fafc',
        grid: 'rgba(15,23,42,0.06)',
        nodeFill: '#ffffff',
        nodeStroke: '#64748b',
        nodeText: '#0f172a',
        edge: '#64748b',
        edgeLabelBg: '#ffffff',
        edgeLabelText: '#1e293b',
        active: '#1d4ed8',
        visited: '#059669',
        frontier: '#d97706',
        rejected: '#dc2626',
        selected: '#1d4ed8',
        badgeBg: '#eff6ff',
        badgeText: '#1d4ed8',
      }
}

export default function GraphCanvas2D({
  state,
  theme,
  tool,
  selected,
  algoStep,
  fitTick,
  onSelect,
  onMoveNode,
  onAddNode,
  onAddEdge,
  onDeleteNode,
  onDeleteEdge,
}: GraphCanvas2DProps) {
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

  const [dragState, setDragState] = useState<
    | { kind: 'node'; id: string; startClientX: number; startClientY: number; origX: number; origY: number }
    | { kind: 'pan'; startClientX: number; startClientY: number; origPanX: number; origPanY: number }
    | { kind: 'edge'; sourceId: string; currX: number; currY: number }
    | null
  >(null)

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

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault()
    const delta = e.deltaY < 0 ? 1.1 : 0.91
    setZoom((z) => Math.max(0.35, Math.min(2.8, Number((z * delta).toFixed(3)))))
  }

  const handleBackgroundPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return
    onSelect(null)
    if (tool === 'select') {
      e.currentTarget.setPointerCapture(e.pointerId)
      setDragState({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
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
    e.stopPropagation()
    if (tool === 'delete') {
      onDeleteNode(node.id)
      return
    }
    onSelect({ kind: 'node', id: node.id })
    if (tool === 'add-edge' || e.shiftKey) {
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
    })
  }

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState) return
    if (dragState.kind === 'pan') {
      setPan({
        x: dragState.origPanX + (e.clientX - dragState.startClientX),
        y: dragState.origPanY + (e.clientY - dragState.startClientY),
      })
      return
    }
    if (dragState.kind === 'node') {
      const dx = (e.clientX - dragState.startClientX) / zoom
      const dy = (e.clientY - dragState.startClientY) / zoom
      onMoveNode(dragState.id, Math.round(dragState.origX + dx), Math.round(dragState.origY + dy))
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
        onAddEdge(dragState.sourceId, targetNode.id)
      }
    }
    setDragState(null)
  }

  const edgeStrokeColor = (edge: GraphEdge, isSelected: boolean) => {
    if (activeEdgeSet.has(edge.id)) return pal.active
    if (treeEdgeSet.has(edge.id)) return pal.visited
    if (rejectedEdgeSet.has(edge.id)) return pal.rejected
    if (isSelected) return pal.selected
    return edge.color || pal.edge
  }

  const nodeStyle = (node: GraphNode, isSelected: boolean) => {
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
        stroke: isSelected ? pal.selected : node.color,
        text: '#ffffff',
        width: isSelected ? 3.5 : 2,
      }
    }
    return {
      fill: pal.nodeFill,
      stroke: isSelected ? pal.selected : pal.nodeStroke,
      text: pal.nodeText,
      width: isSelected ? 3 : 2,
    }
  }

  const markerColorList = [
    { id: 'arrow-default', color: pal.edge },
    { id: 'arrow-active', color: pal.active },
    { id: 'arrow-visited', color: pal.visited },
    { id: 'arrow-rejected', color: pal.rejected },
    { id: 'arrow-selected', color: pal.selected },
  ]

  const resolveArrowId = (edge: GraphEdge, isSelected: boolean) => {
    if (activeEdgeSet.has(edge.id)) return 'arrow-active'
    if (treeEdgeSet.has(edge.id)) return 'arrow-visited'
    if (rejectedEdgeSet.has(edge.id)) return 'arrow-rejected'
    if (isSelected) return 'arrow-selected'
    return 'arrow-default'
  }

  return (
    <svg
      ref={svgRef}
      className={`ge-canvas-svg ge-canvas-svg--${tool}`}
      style={{ background: pal.bg }}
      onWheel={handleWheel}
      onPointerDown={handleBackgroundPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDoubleClick={handleBackgroundDoubleClick}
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

      {/* Background grid */}
      <rect
        data-role="bg"
        x="0"
        y="0"
        width="100%"
        height="100%"
        fill={`url(#ge-grid-${theme})`}
      />

      {/* World transform group anchored at center */}
      <g
        transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}
        style={{ transformOrigin: '50% 50%' }}
      >
        {/* Inner SVG centered at 0,0 via nested percentage translate */}
        <svg x="50%" y="50%" overflow="visible">
          {/* Edges */}
          {curves.map(({ edge, indexInGroup, groupSize, isSelfLoop }) => {
            const src = nodeMap.get(edge.source)
            const dst = nodeMap.get(edge.target)
            if (!src || !dst) return null

            const isSelected = selected?.kind === 'edge' && selected.id === edge.id
            const stroke = edgeStrokeColor(edge, isSelected)
            const isHighlighted =
              activeEdgeSet.has(edge.id) || treeEdgeSet.has(edge.id) || isSelected
            const strokeWidth = isHighlighted ? 3 : 2
            const dashed = rejectedEdgeSet.has(edge.id) ? '6 5' : undefined
            const markerEnd = state.config.directed
              ? `url(#${resolveArrowId(edge, isSelected)}-${theme})`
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
                if (state.config.directed && state.edges.some((other) => other.source === edge.target && other.target === edge.source) && indexInGroup === 0 && groupSize === 2) {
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
                onPointerDown={(e) => {
                  e.stopPropagation()
                  if (tool === 'delete') {
                    onDeleteEdge(edge.id)
                  } else {
                    onSelect({ kind: 'edge', id: edge.id })
                  }
                }}
              >
                {/* Invisible wider hit target */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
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
                    >
                      {weightText}
                    </text>
                  </g>
                )}
              </g>
            )
          })}

          {/* Preview edge while Shift+dragging */}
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

          {/* Nodes */}
          {state.nodes.map((node) => {
            const isSelected = selected?.kind === 'node' && selected.id === node.id
            const st = nodeStyle(node, isSelected)
            const distVal = algoStep?.distances?.[node.id]
            const showDist = distVal !== undefined
            const fontSize = node.label.length > 3 ? 11 : node.label.length > 2 ? 12 : 14

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                className="ge-node-group"
                onPointerDown={(e) => handleNodePointerDown(e, node)}
                style={{
                  cursor:
                    tool === 'delete'
                      ? 'not-allowed'
                      : tool === 'add-edge'
                        ? 'crosshair'
                        : 'grab',
                }}
              >
                {isSelected && (
                  <circle
                    r={NODE_RADIUS + 5}
                    fill="none"
                    stroke={pal.selected}
                    strokeWidth={2}
                    strokeDasharray="4 3"
                  />
                )}
                <circle
                  r={NODE_RADIUS}
                  fill={st.fill}
                  stroke={st.stroke}
                  strokeWidth={st.width}
                />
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
          Nhấp đúp vào vùng trống để tạo đỉnh hoặc nhập dữ liệu bên trái
        </text>
      )}
    </svg>
  )
}
