import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  Box,
  Magnet,
  Maximize2,
  MousePointer2,
  PencilLine,
  Trash2,
} from 'lucide-react'
import GraphCanvas2D, { type SelectedItem } from '../components/graphEditor/GraphCanvas2D'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { applyLayout } from '../lib/graphEditor/layouts'
import { parseGraphText, serializeGraph } from '../lib/graphEditor/parser'
import {
  GRAPH_PRESETS,
  loadGraphDraft,
  saveGraphDraft,
} from '../lib/graphEditor/presets'
import type {
  CanvasTool,
  GraphConfig,
  GraphEdge,
  GraphNode,
  GraphState,
  ParseError,
  ViewMode,
} from '../lib/graphEditor/types'
import './GraphEditorPage.css'

const GraphCanvas3D = lazy(() => import('../components/graphEditor/GraphCanvas3D'))

const EDGE_LIST_PLACEHOLDER = 'Mỗi dòng:\nu v\nu v w (có trọng số)\nhoặc u (đỉnh cô lập)'

function createInitialState(): { state: GraphState; text: string; errors: ParseError[] } {
  const draft = loadGraphDraft()
  if (draft) {
    const prevConfig = draft.state.config
    const normalizedConfig: GraphConfig = {
      ...prevConfig,
      inputFormat: 'edge-list',
      indexMode: '1-based',
    }
    if (prevConfig.inputFormat !== 'edge-list') {
      const convertedText = serializeGraph(
        draft.state.nodes,
        draft.state.edges,
        normalizedConfig,
        'edge-list',
      )
      return {
        state: { ...draft.state, config: normalizedConfig },
        text: convertedText,
        errors: [],
      }
    }
    const parsed = parseGraphText(draft.text, normalizedConfig, draft.state.nodes, draft.state.edges)
    return {
      state: { ...draft.state, config: normalizedConfig },
      text: draft.text,
      errors: parsed.errors,
    }
  }
  const preset = GRAPH_PRESETS[0]
  const parsed = parseGraphText(preset.text, preset.config)
  const laidOut = applyLayout(parsed.nodes, parsed.edges, preset.layout, preset.config.directed)
  return {
    state: {
      nodes: laidOut,
      edges: parsed.edges,
      config: preset.config,
    },
    text: preset.text,
    errors: parsed.errors,
  }
}

function nextNodeId(nodes: GraphNode[]): string {
  const existing = new Set(nodes.map((n) => n.id))
  let cur = 1
  while (existing.has(String(cur))) cur++
  return String(cur)
}

export default function GraphEditorPage({
  theme,
  isActive = true,
}: {
  theme: 'dark' | 'light'
  isActive?: boolean
}) {
  const [initial] = useState(() => createInitialState())
  const [state, setState] = useState<GraphState>(initial.state)
  const [text, setText] = useState<string>(initial.text)
  const [errors, setErrors] = useState<ParseError[]>(initial.errors)

  const [viewMode, setViewMode] = useState<ViewMode>('2d')
  const [tool, setTool] = useState<CanvasTool>('select')
  const [physics, setPhysics] = useState<boolean>(true)
  const [fitTick, setFitTick] = useState(0)
  const [selected, setSelected] = useState<SelectedItem | null>(null)

  // Undo / Redo history (snapshots exclude live physics frames)
  const MAX_HISTORY = 80
  const historyRef = useRef<{ state: GraphState; text: string }[]>([])
  const futureRef = useRef<{ state: GraphState; text: string }[]>([])
  const latestRef = useRef<{ state: GraphState; text: string }>({ state, text })
  const lastDragPushRef = useRef<number>(0)
  const lastTextPushRef = useRef<number>(0)

  useEffect(() => {
    latestRef.current = { state, text }
  }, [state, text])

  const pushHistory = useCallback(() => {
    const snap = latestRef.current
    const prev = historyRef.current[historyRef.current.length - 1]
    if (prev && prev.text === snap.text && prev.state === snap.state) return
    historyRef.current.push({ state: snap.state, text: snap.text })
    if (historyRef.current.length > MAX_HISTORY) {
      historyRef.current.shift()
    }
    futureRef.current = []
  }, [])

  const handleUndo = useCallback(() => {
    const prev = historyRef.current.pop()
    if (!prev) return
    futureRef.current.push({
      state: latestRef.current.state,
      text: latestRef.current.text,
    })
    setState(prev.state)
    setText(prev.text)
    setErrors([])
  }, [])

  const handleRedo = useCallback(() => {
    const next = futureRef.current.pop()
    if (!next) return
    historyRef.current.push({
      state: latestRef.current.state,
      text: latestRef.current.text,
    })
    setState(next.state)
    setText(next.text)
    setErrors([])
  }, [])

  // Persist draft in localStorage (debounced so live physics stays 60fps)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveGraphDraft({ state, text })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [state, text])

  const commitGraph = useCallback(
    (nextNodes: GraphNode[], nextEdges: GraphEdge[], nextConfig: GraphConfig = state.config) => {
      pushHistory()
      const nextState: GraphState = { nodes: nextNodes, edges: nextEdges, config: nextConfig }
      setState(nextState)
      setText(serializeGraph(nextNodes, nextEdges, nextConfig, 'edge-list'))
      setErrors([])
    },
    [state.config, pushHistory],
  )

  const handleTextChange = (nextText: string) => {
    const now = Date.now()
    if (now - lastTextPushRef.current > 600) {
      pushHistory()
    }
    lastTextPushRef.current = now

    setText(nextText)
    const parsed = parseGraphText(nextText, state.config, state.nodes, state.edges)
    setErrors(parsed.errors)
    const nextConfig: GraphConfig =
      parsed.detectedWeighted && !state.config.weighted
        ? { ...state.config, weighted: true }
        : state.config

    setState({
      nodes: parsed.nodes,
      edges: parsed.edges,
      config: nextConfig,
    })
  }

  const handleConfigChange = (patch: Partial<GraphConfig>) => {
    const nextConfig: GraphConfig = {
      ...state.config,
      ...patch,
      inputFormat: 'edge-list',
      indexMode: '1-based',
    }
    if (patch.weighted !== undefined) {
      const nextEdges = state.edges.map((e) => ({
        ...e,
        weight: patch.weighted ? (e.weight ?? 1) : undefined,
      }))
      commitGraph(state.nodes, nextEdges, nextConfig)
    } else {
      pushHistory()
      const nextText = serializeGraph(state.nodes, state.edges, nextConfig, 'edge-list')
      setText(nextText)
      setState((prev) => ({ ...prev, config: nextConfig }))
    }
  }

  const handleClear = () => {
    if (state.nodes.length === 0 && state.edges.length === 0 && text === '') return
    commitGraph([], [])
    setSelected(null)
  }

  const handleMoveNode = useCallback(
    (id: string, x: number, y: number, z?: number) => {
      const now = Date.now()
      if (now - lastDragPushRef.current > 600) {
        pushHistory()
      }
      lastDragPushRef.current = now
      setState((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          n.id === id ? { ...n, x, y, z: z !== undefined ? z : n.z } : n,
        ),
      }))
    },
    [pushHistory],
  )

  const handleApplyPositions = useCallback(
    (positions: Record<string, { x: number; y: number; z?: number }>) => {
      setState((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          const p = positions[n.id]
          return p ? { ...n, x: p.x, y: p.y, z: p.z !== undefined ? p.z : n.z } : n
        }),
      }))
    },
    [],
  )

  const handleRenameNode = useCallback(
    (id: string, label: string) => {
      pushHistory()
      setState((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === id ? { ...n, label } : n)),
      }))
    },
    [pushHistory],
  )

  const handleTogglePinNode = useCallback(
    (id: string) => {
      pushHistory()
      setState((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)),
      }))
    },
    [pushHistory],
  )

  const handleReverseEdge = useCallback(
    (id: string) => {
      const nextEdges = state.edges.map((e) =>
        e.id === id ? { ...e, source: e.target, target: e.source } : e,
      )
      commitGraph(state.nodes, nextEdges)
    },
    [state.nodes, state.edges, commitGraph],
  )

  const handleUpdateEdgeWeight = useCallback(
    (id: string, weight: number | undefined) => {
      const nextEdges = state.edges.map((e) => (e.id === id ? { ...e, weight } : e))
      const nextConfig =
        weight !== undefined && !state.config.weighted
          ? { ...state.config, weighted: true }
          : state.config
      commitGraph(state.nodes, nextEdges, nextConfig)
    },
    [state.nodes, state.edges, state.config, commitGraph],
  )

  const handleAddNode = useCallback(
    (x: number, y: number, z?: number) => {
      const id = nextNodeId(state.nodes)
      const newNode: GraphNode = {
        id,
        label: id,
        x,
        y,
        z: z !== undefined ? z : Math.round((Math.random() - 0.5) * 60),
      }
      commitGraph([...state.nodes, newNode], state.edges)
      setSelected({ kind: 'node', id })
    },
    [state.nodes, state.edges, commitGraph],
  )

  const handleAddEdge = useCallback(
    (source: string, target: string): string => {
      const id = `e-${Date.now()}-${state.edges.length + 1}`
      const edge: GraphEdge = {
        id,
        source,
        target,
        weight: state.config.weighted ? 1 : undefined,
      }
      commitGraph(state.nodes, [...state.edges, edge])
      setSelected({ kind: 'edge', id })
      return id
    },
    [state.nodes, state.edges, state.config.weighted, commitGraph],
  )

  const handleDeleteNode = useCallback(
    (id: string) => {
      const nextNodes = state.nodes.filter((n) => n.id !== id)
      const nextEdges = state.edges.filter((e) => e.source !== id && e.target !== id)
      commitGraph(nextNodes, nextEdges)
      setSelected((sel) => (sel?.kind === 'node' && sel.id === id ? null : sel))
    },
    [state.nodes, state.edges, commitGraph],
  )

  const handleDeleteEdge = useCallback(
    (id: string) => {
      const nextEdges = state.edges.filter((e) => e.id !== id)
      commitGraph(state.nodes, nextEdges)
      setSelected((sel) => (sel?.kind === 'edge' && sel.id === id ? null : sel))
    },
    [state.nodes, state.edges, commitGraph],
  )

  const handleDeleteSelected = useCallback(() => {
    if (!selected) return
    if (selected.kind === 'node') handleDeleteNode(selected.id)
    else handleDeleteEdge(selected.id)
  }, [selected, handleDeleteNode, handleDeleteEdge])

  // Keyboard shortcuts for Undo/Redo & dock tools
  useEffect(() => {
    if (!isActive) return
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      const isEditingText = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      const key = e.key.toLowerCase()

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (isEditingText) return
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault()
          handleUndo()
        } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
          e.preventDefault()
          handleRedo()
        }
        return
      }

      if (isEditingText || e.altKey) return

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selected) {
          e.preventDefault()
          handleDeleteSelected()
        }
        return
      }

      if (key === 'v') {
        e.preventDefault()
        setTool('select')
      } else if (key === 'd') {
        e.preventDefault()
        setTool('add-edge')
      } else if (key === 'x') {
        e.preventDefault()
        setTool('delete')
      } else if (key === 'f') {
        e.preventDefault()
        setPhysics((p) => !p)
      } else if (key === 'r') {
        e.preventDefault()
        setFitTick((t) => t + 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isActive, selected, handleDeleteSelected, handleUndo, handleRedo])

  return (
    <div className="ge-page">
      <header className="ge-topbar">
        <div className="ge-topbar-group">
          <div className="ge-segmented" role="group" aria-label="Chế độ hiển thị">
            <button
              type="button"
              className={viewMode === '2d' ? 'is-active' : ''}
              onClick={() => setViewMode('2d')}
            >
              2D SVG
            </button>
            <button
              type="button"
              className={viewMode === '3d' ? 'is-active' : ''}
              onClick={() => setViewMode('3d')}
            >
              <Box size={14} aria-hidden="true" />
              <span>3D</span>
            </button>
          </div>

          <div className="ge-segmented" role="group" aria-label="Hướng đồ thị">
            <button
              type="button"
              className={!state.config.directed ? 'is-active' : ''}
              onClick={() => handleConfigChange({ directed: false })}
            >
              Vô hướng
            </button>
            <button
              type="button"
              className={state.config.directed ? 'is-active' : ''}
              onClick={() => handleConfigChange({ directed: true })}
            >
              Có hướng
            </button>
          </div>

          <label className="ge-toggle">
            <input
              type="checkbox"
              checked={state.config.weighted}
              onChange={(e) => handleConfigChange({ weighted: e.target.checked })}
            />
            <span>Trọng số</span>
          </label>
        </div>

        <div className="ge-topbar-group">
          <button
            type="button"
            className="ge-btn ge-btn--ghost"
            onClick={handleClear}
            title="Xóa toàn bộ đồ thị"
          >
            <Trash2 size={14} aria-hidden="true" />
            <span>Xóa trắng</span>
          </button>
        </div>
      </header>

      <div className="ge-workspace">
        {/* Left: Edge List Input */}
        <section className="ge-input-panel" aria-label="Danh sách cạnh">
          <div className="ge-panel-header">
            <h2>Danh sách cạnh</h2>
            <span className="ge-mono ge-panel-meta">
              {state.nodes.length}V · {state.edges.length}E
            </span>
          </div>

          <textarea
            className={`ge-textarea${errors.length > 0 ? ' ge-textarea--error' : ''}`}
            value={text}
            onChange={(e) => handleTextChange(e.target.value)}
            placeholder={EDGE_LIST_PLACEHOLDER}
            spellCheck={false}
            aria-label="Danh sách cạnh đồ thị"
          />

          {errors.length > 0 && (
            <div className="ge-error-list" role="alert">
              {errors.slice(0, 4).map((err, i) => (
                <div key={`${err.line}-${i}`} className="ge-error-item">
                  <AlertCircle size={13} aria-hidden="true" />
                  <span>
                    <strong>Dòng {err.line}:</strong> {err.message}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="ge-shortcuts">
            <h3>Thao tác</h3>
            <ul>
              <li><strong>Vẽ:</strong> nhấp vùng trống tạo đỉnh; nhấp 2 đỉnh (hoặc kéo) để nối cạnh.</li>
              <li><strong>Nhấp đúp:</strong> vùng trống tạo đỉnh · đỉnh/cạnh sửa nhãn hoặc trọng số ngay trên hình.</li>
              <li><strong>Chuột phải:</strong> ghim đỉnh, thêm khuyên, đảo chiều hoặc xóa.</li>
              <li><strong>Vật lý:</strong> kéo đỉnh để các đỉnh liên kết tự giãn đàn hồi.</li>
            </ul>
          </div>
        </section>

        {/* Main: 2D / 3D Canvas */}
        <section className="ge-canvas-panel" aria-label="Khung trực quan hóa đồ thị">
          {viewMode === '2d' ? (
            <GraphCanvas2D
              state={state}
              theme={theme}
              tool={tool}
              physics={physics}
              selected={selected}
              fitTick={fitTick}
              onSelect={setSelected}
              onMoveNode={handleMoveNode}
              onApplyPositions={handleApplyPositions}
              onAddNode={handleAddNode}
              onAddEdge={handleAddEdge}
              onDeleteNode={handleDeleteNode}
              onDeleteEdge={handleDeleteEdge}
              onRenameNode={handleRenameNode}
              onUpdateEdgeWeight={handleUpdateEdgeWeight}
              onTogglePinNode={handleTogglePinNode}
              onReverseEdge={handleReverseEdge}
            />
          ) : (
            <ErrorBoundary sectionName="Khung 3D đồ thị" resetKey={viewMode}>
              <Suspense fallback={<div className="ge-loading">Đang mở không gian 3D…</div>}>
                <GraphCanvas3D
                  state={state}
                  theme={theme}
                  tool={tool}
                  physics={physics}
                  selected={selected}
                  cameraPreset="front"
                  fitTick={fitTick}
                  onSelect={setSelected}
                  onMoveNode={handleMoveNode}
                  onApplyPositions={handleApplyPositions}
                  onAddNode={handleAddNode}
                  onAddEdge={handleAddEdge}
                  onDeleteNode={handleDeleteNode}
                  onDeleteEdge={handleDeleteEdge}
                  onRenameNode={handleRenameNode}
                  onUpdateEdgeWeight={handleUpdateEdgeWeight}
                />
              </Suspense>
            </ErrorBoundary>
          )}

          {/* Floating bottom canvas toolbar (shared between 2D & 3D) */}
          <div className="ge-canvas-dock">
            <button
              type="button"
              className={tool === 'select' ? 'is-active' : ''}
              onClick={() => setTool('select')}
              title="Chọn / Kéo thả (V) · Shift + kéo để nối cạnh"
              aria-label="Chọn và kéo thả (phím V)"
            >
              <MousePointer2 size={15} />
              <span>Chọn</span>
              <kbd className="ge-kbd">V</kbd>
            </button>
            <button
              type="button"
              className={tool === 'add-edge' ? 'is-active' : ''}
              onClick={() => setTool('add-edge')}
              title="Chế độ Vẽ (D): nhấp vùng trống tạo đỉnh, nhấp 2 đỉnh nối cạnh"
              aria-label="Vẽ đỉnh và nối cạnh (phím D)"
            >
              <PencilLine size={15} />
              <span>Vẽ</span>
              <kbd className="ge-kbd">D</kbd>
            </button>
            <button
              type="button"
              className={tool === 'delete' ? 'is-active' : ''}
              onClick={() => setTool('delete')}
              title="Xóa đỉnh / cạnh (X)"
              aria-label="Xóa đỉnh hoặc cạnh (phím X)"
            >
              <Trash2 size={15} />
              <kbd className="ge-kbd">X</kbd>
            </button>
            <span className="ge-dock-sep" />
            <button
              type="button"
              className={physics ? 'is-active' : ''}
              onClick={() => setPhysics((p) => !p)}
              title="Bật/tắt lực vật lý tự giãn (F)"
              aria-label="Bật hoặc tắt lực vật lý (phím F)"
              aria-pressed={physics}
            >
              <Magnet size={14} aria-hidden="true" />
              <span>Vật lý</span>
              <kbd className="ge-kbd">F</kbd>
            </button>
            <span className="ge-dock-sep" />
            <button
              type="button"
              onClick={() => setFitTick((t) => t + 1)}
              title="Căn giữa khung nhìn (R)"
              aria-label="Căn giữa khung nhìn (phím R)"
            >
              <Maximize2 size={14} />
              <kbd className="ge-kbd">R</kbd>
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
