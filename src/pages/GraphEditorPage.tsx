import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  BoxSelect,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  FilePlus2,
  Grid2x2,
  Hand,
  Layers,
  Magnet,
  Maximize,
  Maximize2,
  Minimize,
  MousePointer2,
  Network,
  PenTool,
  Pencil,
  PencilLine,
  Plus,
  Redo2,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react'
import GraphCanvas2D, { type SelectedItem } from '../components/graphEditor/GraphCanvas2D'
import InsertPopover from '../components/graphEditor/InsertPopover'
import {
  cloneBoardElement,
  compressImageToDataUrl,
  resizeBoardElement,
  translateBoardElement,
} from '../lib/graphEditor/boardElements'
import {
  buildInitialWorkbookFromDraft,
  createEmptyBoardPage,
  duplicateBoardPage,
  loadBoardWorkbook,
  normalizeBoardPage,
  saveBoardWorkbook,
  type BoardPage,
} from '../lib/graphEditor/boardPages'
import { copyBoardSvgToClipboard } from '../lib/graphEditor/exportPng'
import { resolveInkColor, translateInkStroke } from '../lib/graphEditor/ink'
import {
  DEFAULT_TEXT_SIZE_PX,
  INK_COLORS,
  INK_SIZES,
  type BoardBackground,
  type BoardElement,
  type CanvasTool,
  type CodeLang,
  type DsKind,
  type GraphConfig,
  type GraphEdge,
  type GraphNode,
  type GraphState,
  type InkStroke,
  type ParseError,
  type TextSize,
} from '../lib/graphEditor/types'
import { parseGraphText, serializeGraph } from '../lib/graphEditor/parser'
import './GraphEditorPage.css'

const EDGE_LIST_PLACEHOLDER = 'Mỗi dòng:\nu v\nu v w (có trọng số)\nhoặc u (đỉnh cô lập)'

type HistorySnapshot = {
  state: GraphState
  text: string
  inkStrokes: InkStroke[]
  elements: BoardElement[]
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
  const [initialBoot] = useState(() => buildInitialWorkbookFromDraft())
  const initialActivePage =
    initialBoot.workbook.pages.find((p) => p.id === initialBoot.workbook.activePageId) ??
    initialBoot.workbook.pages[0]

  const [pages, setPages] = useState<BoardPage[]>(initialBoot.workbook.pages)
  const [activePageId, setActivePageId] = useState<string>(initialActivePage.id)
  const [pageMenuOpen, setPageMenuOpen] = useState<boolean>(false)
  const [editingPageId, setEditingPageId] = useState<string | null>(null)
  const [editingPageTitle, setEditingPageTitle] = useState<string>('')

  const [state, setState] = useState<GraphState>(initialActivePage.state)
  const [text, setText] = useState<string>(initialActivePage.text)
  const [errors, setErrors] = useState<ParseError[]>(initialBoot.activeErrors)

  // Whiteboard-first defaults: blank board, pen selected, Graph drawer collapsed
  const [graphPanelOpen, setGraphPanelOpen] = useState<boolean>(false)
  const [background, setBackground] = useState<BoardBackground>(initialActivePage.background)
  const [bgMenuOpen, setBgMenuOpen] = useState<boolean>(false)
  const [tool, setTool] = useState<CanvasTool>('pen')
  const [physics, setPhysics] = useState<boolean>(false)
  const [fitTick, setFitTick] = useState(0)
  const [selected, setSelected] = useState<SelectedItem | null>(null)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copying' | 'copied' | 'error'>('idle')
  const copyTimerRef = useRef<number | null>(null)
  const pageRef = useRef<HTMLDivElement | null>(null)
  const canvasPanelRef = useRef<HTMLElement | null>(null)
  const boardActiveRef = useRef<boolean>(false)
  const [isFullscreen, setIsFullscreen] = useState(false)

  // Track whether user last interacted inside the whiteboard panel (no DOM focus needed -> zero caret)
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const panel = canvasPanelRef.current
      if (!panel) return
      if (panel.contains(e.target as Node)) {
        boardActiveRef.current = true
      } else {
        boardActiveRef.current = false
      }
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [])

  useEffect(() => {
    const onFsChange = () => {
      const active = document.fullscreenElement === pageRef.current
      setIsFullscreen(active)
      const kb = (navigator as Navigator & {
        keyboard?: { lock?: (codes?: string[]) => Promise<void>; unlock?: () => void }
      }).keyboard
      if (active) {
        kb?.lock?.(['Escape']).catch(() => {})
      } else {
        kb?.unlock?.()
      }
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange)
      const kb = (navigator as Navigator & { keyboard?: { unlock?: () => void } }).keyboard
      kb?.unlock?.()
    }
  }, [])

  const handleToggleFullscreen = useCallback(async () => {
    const el = pageRef.current
    if (!el) return
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen()
      } else if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen()
      }
    } catch {
      // Fallback CSS fullscreen state if browser blocks Fullscreen API
      setIsFullscreen((prev) => !prev)
    }
  }, [])

  // Freehand ink annotation state
  const [inkStrokes, setInkStrokes] = useState<InkStroke[]>(initialActivePage.inkStrokes)
  const [inkVisible, setInkVisible] = useState<boolean>(true)
  const [inkColor, setInkColor] = useState<string>('#ef4444')
  const [inkSize, setInkSize] = useState<number>(1.4)
  const [textColor, setTextColor] = useState<string>('adaptive')
  const [textSize, setTextSize] = useState<number>(DEFAULT_TEXT_SIZE_PX)
  const [selectedInkIds, setSelectedInkIds] = useState<string[]>([])
  const [pendingCodeEditId, setPendingCodeEditId] = useState<string | null>(null)

  // Internal clipboard for Ctrl+C / Ctrl+V of board elements & ink strokes
  const internalClipboardRef = useRef<{
    elements: BoardElement[]
    strokes: InkStroke[]
    pasteCount: number
  } | null>(null)

  // Board elements (Code blocks, Pasted images, Array/Stack/Queue)
  const [elements, setElements] = useState<BoardElement[]>(initialActivePage.elements)
  const [selectedElementIds, setSelectedElementIds] = useState<string[]>([])
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([])
  const [insertOpen, setInsertOpen] = useState<boolean>(false)

  const hydratedRef = useRef<boolean>(false)
  const dirtyBeforeHydrateRef = useRef<boolean>(false)
  const pagesRef = useRef<BoardPage[]>(pages)
  const activePageIdRef = useRef<string>(activePageId)

  const svgExportRef = useRef<SVGSVGElement | null>(null)
  const viewportCenterRef = useRef<(() => { x: number; y: number }) | null>(null)
  const hasGraph = state.nodes.length > 0 || state.edges.length > 0

  // Undo / Redo history (per page; snapshots exclude live physics frames)
  const MAX_HISTORY = 80
  const historyRef = useRef<HistorySnapshot[]>([])
  const futureRef = useRef<HistorySnapshot[]>([])
  const historyByPageRef = useRef<
    Map<string, { past: HistorySnapshot[]; future: HistorySnapshot[] }>
  >(new Map())
  const latestRef = useRef<HistorySnapshot & { background: BoardBackground }>({
    state,
    text,
    inkStrokes,
    elements,
    background,
  })
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false })
  const lastDragPushRef = useRef<number>(0)
  const lastTextPushRef = useRef<number>(0)
  const lastErasePushRef = useRef<number>(0)

  const syncHistoryMeta = useCallback(() => {
    setHistoryMeta({
      canUndo: historyRef.current.length > 0,
      canRedo: futureRef.current.length > 0,
    })
  }, [])

  useEffect(() => {
    pagesRef.current = pages
  }, [pages])

  useEffect(() => {
    activePageIdRef.current = activePageId
  }, [activePageId])

  useEffect(() => {
    latestRef.current = { state, text, inkStrokes, elements, background }
  }, [state, text, inkStrokes, elements, background])

  // Hydrate multi-page workbook from IndexedDB once on mount
  useEffect(() => {
    let cancelled = false
    void loadBoardWorkbook().then((loaded) => {
      if (cancelled) return
      if (loaded && loaded.pages.length > 0 && !dirtyBeforeHydrateRef.current) {
        const nextActive =
          loaded.pages.find((p) => p.id === loaded.activePageId) ?? loaded.pages[0]
        const { page: normalized, errors: nextErrors } = normalizeBoardPage(
          nextActive,
          nextActive.title,
        )
        const nextPages = loaded.pages.map((p) => (p.id === normalized.id ? normalized : p))
        pagesRef.current = nextPages
        activePageIdRef.current = normalized.id
        historyByPageRef.current.clear()
        historyRef.current = []
        futureRef.current = []
        setPages(nextPages)
        setActivePageId(normalized.id)
        setState(normalized.state)
        setText(normalized.text)
        setErrors(nextErrors)
        setInkStrokes(normalized.inkStrokes)
        setElements(normalized.elements)
        setBackground(normalized.background)
        syncHistoryMeta()
      } else {
        void saveBoardWorkbook({
          version: 1,
          activePageId: activePageIdRef.current,
          pages: pagesRef.current,
        })
      }
      hydratedRef.current = true
    })
    return () => {
      cancelled = true
    }
  }, [syncHistoryMeta])

  const buildCurrentPagesSnapshot = useCallback((overrideActiveId?: string): BoardPage[] => {
    const snap = latestRef.current
    const curId = overrideActiveId ?? activePageIdRef.current
    return pagesRef.current.map((p) =>
      p.id === curId
        ? {
            ...p,
            state: snap.state,
            text: snap.text,
            inkStrokes: snap.inkStrokes,
            elements: snap.elements,
            background: snap.background,
            updatedAt: Date.now(),
          }
        : p,
    )
  }, [])

  const applyActivePageData = useCallback(
    (page: BoardPage, pageErrors: ParseError[] = []) => {
      const savedHistory = historyByPageRef.current.get(page.id)
      historyRef.current = savedHistory ? savedHistory.past : []
      futureRef.current = savedHistory ? savedHistory.future : []
      activePageIdRef.current = page.id
      setActivePageId(page.id)
      setState(page.state)
      setText(page.text)
      setErrors(pageErrors)
      setInkStrokes(page.inkStrokes)
      setElements(page.elements)
      setBackground(page.background)
      setSelected(null)
      setSelectedInkIds([])
      setSelectedElementIds([])
      setSelectedNodeIds([])
      setPendingCodeEditId(null)
      syncHistoryMeta()
    },
    [syncHistoryMeta],
  )

  const persistWorkbookNow = useCallback((nextPages: BoardPage[], nextActiveId: string) => {
    pagesRef.current = nextPages
    setPages(nextPages)
    hydratedRef.current = true
    void saveBoardWorkbook({
      version: 1,
      activePageId: nextActiveId,
      pages: nextPages,
    })
  }, [])

  const handleSwitchPage = useCallback(
    (targetId: string) => {
      const curId = activePageIdRef.current
      if (targetId === curId) {
        setPageMenuOpen(false)
        return
      }
      const nextPages = buildCurrentPagesSnapshot(curId)
      const target = nextPages.find((p) => p.id === targetId)
      if (!target) return
      historyByPageRef.current.set(curId, {
        past: historyRef.current,
        future: futureRef.current,
      })
      const { page: normalized, errors: nextErrors } = normalizeBoardPage(target, target.title)
      const updatedPages = nextPages.map((p) => (p.id === normalized.id ? normalized : p))
      persistWorkbookNow(updatedPages, normalized.id)
      applyActivePageData(normalized, nextErrors)
      setBgMenuOpen(false)
      setInsertOpen(false)
      setPageMenuOpen(false)
      setEditingPageId(null)
    },
    [applyActivePageData, buildCurrentPagesSnapshot, persistWorkbookNow],
  )

  const handleAddPage = useCallback(() => {
    const curId = activePageIdRef.current
    const currentPages = buildCurrentPagesSnapshot(curId)
    historyByPageRef.current.set(curId, {
      past: historyRef.current,
      future: futureRef.current,
    })
    const newPage = createEmptyBoardPage(`Trang ${currentPages.length + 1}`, background)
    const nextPages = [...currentPages, newPage]
    persistWorkbookNow(nextPages, newPage.id)
    applyActivePageData(newPage, [])
    setBgMenuOpen(false)
    setInsertOpen(false)
    setEditingPageId(null)
  }, [applyActivePageData, background, buildCurrentPagesSnapshot, persistWorkbookNow])

  const handleDuplicatePage = useCallback(
    (pageId: string) => {
      const curId = activePageIdRef.current
      const currentPages = buildCurrentPagesSnapshot(curId)
      const idx = currentPages.findIndex((p) => p.id === pageId)
      if (idx === -1) return
      historyByPageRef.current.set(curId, {
        past: historyRef.current,
        future: futureRef.current,
      })
      const source = currentPages[idx]
      const copy = duplicateBoardPage(source, `${source.title} (bản sao)`)
      const nextPages = [...currentPages.slice(0, idx + 1), copy, ...currentPages.slice(idx + 1)]
      persistWorkbookNow(nextPages, copy.id)
      applyActivePageData(copy, [])
      setBgMenuOpen(false)
      setInsertOpen(false)
      setEditingPageId(null)
    },
    [applyActivePageData, buildCurrentPagesSnapshot, persistWorkbookNow],
  )

  const handleCommitRenamePage = useCallback(
    (pageId: string) => {
      const trimmed = editingPageTitle.trim()
      setEditingPageId(null)
      if (!trimmed) return
      const currentPages = buildCurrentPagesSnapshot()
      const nextPages = currentPages.map((p) =>
        p.id === pageId ? { ...p, title: trimmed, updatedAt: Date.now() } : p,
      )
      persistWorkbookNow(nextPages, activePageIdRef.current)
    },
    [buildCurrentPagesSnapshot, editingPageTitle, persistWorkbookNow],
  )

  const handleDeletePage = useCallback(
    (pageId: string) => {
      const curId = activePageIdRef.current
      const currentPages = buildCurrentPagesSnapshot(curId)
      if (currentPages.length <= 1) return
      const idx = currentPages.findIndex((p) => p.id === pageId)
      if (idx === -1) return
      const nextPages = currentPages.filter((p) => p.id !== pageId)
      historyByPageRef.current.delete(pageId)
      if (pageId === curId) {
        const fallback = nextPages[Math.min(idx, nextPages.length - 1)]
        const { page: normalized, errors: nextErrors } = normalizeBoardPage(
          fallback,
          fallback.title,
        )
        const updatedPages = nextPages.map((p) => (p.id === normalized.id ? normalized : p))
        persistWorkbookNow(updatedPages, normalized.id)
        applyActivePageData(normalized, nextErrors)
      } else {
        persistWorkbookNow(nextPages, curId)
      }
      setEditingPageId(null)
    },
    [applyActivePageData, buildCurrentPagesSnapshot, persistWorkbookNow],
  )

  const pushHistory = useCallback(() => {
    dirtyBeforeHydrateRef.current = true
    const snap = latestRef.current
    const prev = historyRef.current[historyRef.current.length - 1]
    if (
      prev &&
      prev.text === snap.text &&
      prev.state === snap.state &&
      prev.inkStrokes === snap.inkStrokes &&
      prev.elements === snap.elements
    ) {
      return
    }
    historyRef.current.push({
      state: snap.state,
      text: snap.text,
      inkStrokes: snap.inkStrokes,
      elements: snap.elements,
    })
    if (historyRef.current.length > MAX_HISTORY) {
      historyRef.current.shift()
    }
    futureRef.current = []
    syncHistoryMeta()
  }, [syncHistoryMeta])

  const handleUndo = useCallback(() => {
    const prev = historyRef.current.pop()
    if (!prev) return
    futureRef.current.push({
      state: latestRef.current.state,
      text: latestRef.current.text,
      inkStrokes: latestRef.current.inkStrokes,
      elements: latestRef.current.elements,
    })
    setState(prev.state)
    setText(prev.text)
    setInkStrokes(prev.inkStrokes)
    setElements(prev.elements)
    setErrors([])
    syncHistoryMeta()
  }, [syncHistoryMeta])

  const handleRedo = useCallback(() => {
    const next = futureRef.current.pop()
    if (!next) return
    historyRef.current.push({
      state: latestRef.current.state,
      text: latestRef.current.text,
      inkStrokes: latestRef.current.inkStrokes,
      elements: latestRef.current.elements,
    })
    setState(next.state)
    setText(next.text)
    setInkStrokes(next.inkStrokes)
    setElements(next.elements)
    setErrors([])
    syncHistoryMeta()
  }, [syncHistoryMeta])

  // Persist multi-page workbook in IndexedDB (debounced so live physics & drawing stay 60fps)
  useEffect(() => {
    if (!hydratedRef.current) return
    const timer = window.setTimeout(() => {
      const nextPages = pagesRef.current.map((p) =>
        p.id === activePageId
          ? {
              ...p,
              state,
              text,
              inkStrokes,
              elements,
              background,
              updatedAt: Date.now(),
            }
          : p,
      )
      pagesRef.current = nextPages
      setPages(nextPages)
      void saveBoardWorkbook({
        version: 1,
        activePageId,
        pages: nextPages,
      })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [activePageId, state, text, inkStrokes, elements, background])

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

  // Separate clear actions: graph vs ink strokes
  const handleClearGraph = () => {
    if (state.nodes.length === 0 && state.edges.length === 0 && text === '') return
    commitGraph([], [])
    setSelected(null)
    setSelectedNodeIds([])
  }

  const handleClearInk = useCallback(() => {
    if (inkStrokes.length === 0) return
    pushHistory()
    setInkStrokes([])
  }, [inkStrokes.length, pushHistory])

  const handleClearBoard = () => {
    if (inkStrokes.length === 0 && elements.length === 0 && !hasGraph && text === '') return
    pushHistory()
    setState((prev) => ({ ...prev, nodes: [], edges: [] }))
    setText('')
    setErrors([])
    setSelected(null)
    setInkStrokes([])
    setSelectedInkIds([])
    setElements([])
    setSelectedElementIds([])
    setSelectedNodeIds([])
  }

  // Board element handlers (Code blocks, Pasted images, Array/Stack/Queue)
  const handleInsertCode = useCallback(
    (lang: CodeLang, content: string) => {
      const center = viewportCenterRef.current?.() ?? { x: 0, y: 0 }
      const offset = (elements.length % 6) * 28
      pushHistory()
      const el: BoardElement = {
        id: `el-code-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'code',
        x: Math.round(center.x - 140 + offset),
        y: Math.round(center.y - 70 + offset),
        lang,
        content,
      }
      setElements((prev) => [...prev, el])
      setTool('ink-select')
      setSelectedInkIds([])
      setSelectedElementIds([el.id])
      setPendingCodeEditId(el.id)
    },
    [pushHistory, elements.length],
  )

  const handleInsertDs = useCallback(
    (opts: {
      dsKind: DsKind
      title: string
      items: string[]
      indexBase: 0 | 1
      showIndex: boolean
    }) => {
      const center = viewportCenterRef.current?.() ?? { x: 0, y: 0 }
      const offset = (elements.length % 6) * 28
      pushHistory()
      const estW = opts.dsKind === 'stack' ? 100 : opts.items.length * 54
      const estH = opts.dsKind === 'stack' ? opts.items.length * 38 : 68
      const el: BoardElement = {
        id: `el-ds-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'ds',
        dsKind: opts.dsKind,
        x: Math.round(center.x - estW / 2 + offset),
        y: Math.round(center.y - estH / 2 + offset),
        title: opts.title || undefined,
        items: opts.items,
        indexBase: 1,
        showIndex: true,
      }
      setElements((prev) => [...prev, el])
      setTool('ink-select')
      setSelectedInkIds([])
      setSelectedElementIds([el.id])
    },
    [pushHistory, elements.length],
  )

  const handleInsertGrid = useCallback(
    (opts: {
      title: string
      rows: number
      cols: number
      cells: string[][]
      indexBase: 0 | 1
      showIndex: boolean
    }) => {
      const center = viewportCenterRef.current?.() ?? { x: 0, y: 0 }
      const offset = (elements.length % 6) * 28
      pushHistory()
      const estW = opts.cols * 52 + 30
      const estH = opts.rows * 38 + 22
      const el: BoardElement = {
        id: `el-grid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'dp-grid',
        x: Math.round(center.x - estW / 2 + offset),
        y: Math.round(center.y - estH / 2 + offset),
        title: opts.title || undefined,
        rows: opts.rows,
        cols: opts.cols,
        cells: opts.cells,
        indexBase: 1,
        showIndex: true,
      }
      setElements((prev) => [...prev, el])
      setTool('ink-select')
      setSelectedInkIds([])
      setSelectedElementIds([el.id])
    },
    [pushHistory, elements.length],
  )

  const handleAddText = useCallback(
    (x: number, y: number, content: string, color?: string, size?: TextSize) => {
      pushHistory()
      const id = `el-text-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      const el: BoardElement = {
        id,
        kind: 'text',
        x,
        y,
        content,
        color: color ?? textColor,
        size: size ?? textSize,
      }
      setElements((prev) => [...prev, el])
      setSelectedInkIds([])
      setSelectedElementIds([id])
    },
    [pushHistory, textColor, textSize],
  )

  const handleDuplicateSelection = useCallback(() => {
    const hasElems = selectedElementIds.length > 0
    const hasStrokes = selectedInkIds.length > 0
    if (!hasElems && !hasStrokes) return
    pushHistory()
    const newElemIds: string[] = []
    if (hasElems) {
      const idSet = new Set(selectedElementIds)
      const clones = elements
        .filter((el) => idSet.has(el.id))
        .map((el) => cloneBoardElement(el, 24, 24))
      newElemIds.push(...clones.map((c) => c.id))
      setElements((prev) => [...prev, ...clones])
    }
    const newStrokeIds: string[] = []
    if (hasStrokes) {
      const idSet = new Set(selectedInkIds)
      const clones = inkStrokes
        .filter((s) => idSet.has(s.id))
        .map((s) => ({
          ...translateInkStroke(s, 24, 24),
          id: `ink-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        }))
      newStrokeIds.push(...clones.map((c) => c.id))
      setInkStrokes((prev) => [...prev, ...clones])
    }
    setSelectedElementIds(newElemIds)
    setSelectedInkIds(newStrokeIds)
    setTool('ink-select')
  }, [selectedElementIds, selectedInkIds, elements, inkStrokes, pushHistory])

  const handleDuplicateElement = useCallback(
    (id: string) => {
      const target = elements.find((el) => el.id === id)
      if (!target) return
      pushHistory()
      const clone = cloneBoardElement(target, 24, 24)
      setElements((prev) => [...prev, clone])
      setSelectedInkIds([])
      setSelectedElementIds([clone.id])
    },
    [elements, pushHistory],
  )

  const handleCopyInternalSelection = useCallback(() => {
    const elemSet = new Set(selectedElementIds)
    const strokeSet = new Set(selectedInkIds)
    const copiedElements = elements.filter((el) => elemSet.has(el.id))
    const copiedStrokes = inkStrokes.filter((s) => strokeSet.has(s.id))
    if (copiedElements.length === 0 && copiedStrokes.length === 0) return
    internalClipboardRef.current = {
      elements: copiedElements,
      strokes: copiedStrokes,
      pasteCount: 0,
    }
  }, [selectedElementIds, selectedInkIds, elements, inkStrokes])

  const handleMoveElements = useCallback(
    (ids: string[], dx: number, dy: number) => {
      if (ids.length === 0 || (dx === 0 && dy === 0)) return
      const idSet = new Set(ids)
      pushHistory()
      setElements((prev) => prev.map((el) => (idSet.has(el.id) ? translateBoardElement(el, dx, dy) : el)))
    },
    [pushHistory],
  )

  const handleMoveNodes = useCallback(
    (ids: string[], dx: number, dy: number) => {
      if (ids.length === 0 || (dx === 0 && dy === 0)) return
      const idSet = new Set(ids)
      pushHistory()
      setState((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          idSet.has(n.id)
            ? {
                ...n,
                x: Math.round((n.x + dx) * 10) / 10,
                y: Math.round((n.y + dy) * 10) / 10,
              }
            : n,
        ),
      }))
    },
    [pushHistory],
  )

  const handleDeleteNodes = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return
      const idSet = new Set(ids)
      const nextNodes = state.nodes.filter((n) => !idSet.has(n.id))
      const nextEdges = state.edges.filter((e) => !idSet.has(e.source) && !idSet.has(e.target))
      commitGraph(nextNodes, nextEdges)
      setSelected((sel) => (sel?.kind === 'node' && idSet.has(sel.id) ? null : sel))
    },
    [state.nodes, state.edges, commitGraph],
  )

  const handleResizeElement = useCallback(
    (id: string, width: number, height: number) => {
      pushHistory()
      setElements((prev) =>
        prev.map((el) => (el.id === id ? resizeBoardElement(el, width, height) : el)),
      )
    },
    [pushHistory],
  )

  const handleUpdateElement = useCallback(
    (updated: BoardElement) => {
      pushHistory()
      setElements((prev) => prev.map((el) => (el.id === updated.id ? updated : el)))
    },
    [pushHistory],
  )

  const handleDeleteElements = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return
      const idSet = new Set(ids)
      pushHistory()
      setElements((prev) => prev.filter((el) => !idSet.has(el.id)))
    },
    [pushHistory],
  )

  // Ctrl+V paste image from clipboard OR paste internal copied elements/strokes
  useEffect(() => {
    if (!isActive) return
    const onPaste = (e: ClipboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const items = e.clipboardData?.items
      let imgFile: File | null = null
      if (items) {
        for (let i = 0; i < items.length; i++) {
          const it = items[i]
          if (it.kind === 'file' && it.type.startsWith('image/')) {
            imgFile = it.getAsFile()
            if (imgFile) break
          }
        }
      }
      if (!imgFile) {
        const clip = internalClipboardRef.current
        if (!clip || (clip.elements.length === 0 && clip.strokes.length === 0)) return
        e.preventDefault()
        clip.pasteCount += 1
        const offset = 24 * clip.pasteCount
        pushHistory()
        const newElems = clip.elements.map((el) => cloneBoardElement(el, offset, offset))
        const newStrokes = clip.strokes.map((s) => ({
          ...translateInkStroke(s, offset, offset),
          id: `ink-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        }))
        if (newElems.length > 0) setElements((prev) => [...prev, ...newElems])
        if (newStrokes.length > 0) setInkStrokes((prev) => [...prev, ...newStrokes])
        setSelectedElementIds(newElems.map((el) => el.id))
        setSelectedInkIds(newStrokes.map((s) => s.id))
        setTool('ink-select')
        return
      }
      e.preventDefault()
      void compressImageToDataUrl(imgFile)
        .then(({ dataUrl, width, height }) => {
          const center = viewportCenterRef.current?.() ?? { x: 0, y: 0 }
          pushHistory()
          const id = `el-img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
          const el: BoardElement = {
            id,
            kind: 'image',
            x: Math.round(center.x - width / 2),
            y: Math.round(center.y - height / 2),
            width,
            height,
            dataUrl,
          }
          setElements((prev) => [...prev, el])
          setTool('ink-select')
          setSelectedInkIds([])
          setSelectedElementIds([id])
        })
        .catch(() => {
          // Ignore unreadable clipboard image
        })
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [isActive, pushHistory])

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const handleCopyImage = async () => {
    const svgEl = svgExportRef.current
    if (!svgEl || copyStatus === 'copying') return
    setCopyStatus('copying')
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
    }
    try {
      const bg = theme === 'dark' ? '#0f141c' : '#f8fafc'
      await copyBoardSvgToClipboard(svgEl, bg)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('error')
    } finally {
      copyTimerRef.current = window.setTimeout(() => {
        setCopyStatus('idle')
      }, 1800)
    }
  }

  const handleAddInkStroke = useCallback(
    (stroke: InkStroke) => {
      pushHistory()
      setInkStrokes((prev) => [...prev, stroke])
      setInkVisible(true)
    },
    [pushHistory],
  )

  const handleEraseInkStrokes = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return
      const now = Date.now()
      if (now - lastErasePushRef.current > 600) {
        pushHistory()
      }
      lastErasePushRef.current = now
      const idSet = new Set(ids)
      setInkStrokes((prev) => prev.filter((s) => !idSet.has(s.id)))
      setSelectedInkIds((prev) => prev.filter((id) => !idSet.has(id)))
    },
    [pushHistory],
  )

  const handleMoveInkStrokes = useCallback(
    (ids: string[], dx: number, dy: number) => {
      if (ids.length === 0) return
      pushHistory()
      const idSet = new Set(ids)
      setInkStrokes((prev) =>
        prev.map((s) => (idSet.has(s.id) ? translateInkStroke(s, dx, dy) : s)),
      )
    },
    [pushHistory],
  )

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
      const inBoard = isFullscreen || boardActiveRef.current

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (isEditingText) return
        if (key === 'a' && inBoard) {
          e.preventDefault()
          window.getSelection()?.removeAllRanges()
          const nextInkIds = inkVisible ? inkStrokes.map((s) => s.id) : []
          const nextElemIds = elements.map((el) => el.id)
          const nextNodeIds = state.nodes.map((n) => n.id)
          setSelectedInkIds(nextInkIds)
          setSelectedElementIds(nextElemIds)
          setSelectedNodeIds(nextNodeIds)
          if (nextInkIds.length > 0 || nextElemIds.length > 0 || nextNodeIds.length > 0) {
            setTool('ink-select')
          }
          return
        }
        if (key === 'c' && inBoard && (selectedElementIds.length > 0 || selectedInkIds.length > 0)) {
          handleCopyInternalSelection()
          return
        }
        if (key === 'd' && inBoard) {
          e.preventDefault()
          handleDuplicateSelection()
          return
        }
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
        if (
          tool === 'ink-select' &&
          (selectedInkIds.length > 0 || selectedElementIds.length > 0 || selectedNodeIds.length > 0)
        ) {
          e.preventDefault()
          if (selectedInkIds.length > 0) {
            handleEraseInkStrokes(selectedInkIds)
            setSelectedInkIds([])
          }
          if (selectedElementIds.length > 0) {
            handleDeleteElements(selectedElementIds)
            setSelectedElementIds([])
          }
          if (selectedNodeIds.length > 0) {
            handleDeleteNodes(selectedNodeIds)
            setSelectedNodeIds([])
          }
          return
        }
        if (selected) {
          e.preventDefault()
          handleDeleteSelected()
        }
        return
      }

      if (key >= '1' && key <= '8') {
        const idx = Number(key) - 1
        e.preventDefault()
        if (idx < INK_COLORS.length) {
          setInkColor(INK_COLORS[idx].value)
        } else {
          const sizeIdx = idx - INK_COLORS.length
          if (sizeIdx < INK_SIZES.length) {
            setInkSize(INK_SIZES[sizeIdx])
          }
        }
        setTool('pen')
        return
      }

      const clearButtonFocus = () => {
        const el = document.activeElement as HTMLElement | null
        if (el && el.tagName === 'BUTTON' && pageRef.current?.contains(el)) {
          el.blur()
        }
      }

      if (key === 'q') {
        e.preventDefault()
        clearButtonFocus()
        setTool('pen')
      } else if (key === 'e') {
        e.preventDefault()
        clearButtonFocus()
        setTool('eraser')
      } else if (key === 's') {
        e.preventDefault()
        clearButtonFocus()
        setTool('ink-select')
      } else if (key === 't') {
        e.preventDefault()
        clearButtonFocus()
        setTool('text')
      } else if (key === 'z') {
        e.preventDefault()
        clearButtonFocus()
        setTool('laser')
      } else if (key === 'c') {
        e.preventDefault()
        clearButtonFocus()
        setBgMenuOpen(false)
        setInsertOpen((o) => !o)
      } else if (key === 'v') {
        e.preventDefault()
        clearButtonFocus()
        setTool('hand')
      } else if (key === 'a' && graphPanelOpen) {
        e.preventDefault()
        clearButtonFocus()
        setTool('select')
      } else if (key === 'd' && graphPanelOpen) {
        e.preventDefault()
        clearButtonFocus()
        setTool('add-edge')
      } else if (key === 'x' && graphPanelOpen) {
        e.preventDefault()
        clearButtonFocus()
        setTool('delete')
      } else if (key === 'f' && graphPanelOpen) {
        e.preventDefault()
        clearButtonFocus()
        setPhysics((p) => !p)
      } else if (key === 'r') {
        e.preventDefault()
        clearButtonFocus()
        setFitTick((t) => t + 1)
      } else if (key === 'g') {
        e.preventDefault()
        clearButtonFocus()
        setGraphPanelOpen((o) => {
          const next = !o
          if (!next) {
            setTool((t) =>
              t === 'pen' || t === 'eraser' || t === 'ink-select' || t === 'hand' ? t : 'pen',
            )
          }
          return next
        })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    isActive,
    isFullscreen,
    inkVisible,
    inkStrokes,
    elements,
    state.nodes,
    selected,
    selectedInkIds,
    selectedElementIds,
    selectedNodeIds,
    tool,
    graphPanelOpen,
    handleDeleteSelected,
    handleEraseInkStrokes,
    handleDeleteElements,
    handleDeleteNodes,
    handleDuplicateSelection,
    handleCopyInternalSelection,
    handleUndo,
    handleRedo,
  ])

  return (
    <div ref={pageRef} className={`ge-page${isFullscreen ? ' is-fullscreen' : ''}`}>
      <header className={`ge-topbar${graphPanelOpen ? ' is-graph-open' : ''}`}>
        {/* Left zone: History & Board Background dropdown */}
        <div className="ge-topbar-group ge-topbar-left">
          <div className="ge-history-group" role="group" aria-label="Hoàn tác và làm lại">
            <button
              type="button"
              className="ge-btn ge-btn--icon"
              onClick={handleUndo}
              disabled={!historyMeta.canUndo}
              title="Hoàn tác (Ctrl+Z)"
              aria-label="Hoàn tác"
            >
              <Undo2 size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="ge-btn ge-btn--icon"
              onClick={handleRedo}
              disabled={!historyMeta.canRedo}
              title="Làm lại (Ctrl+Y)"
              aria-label="Làm lại"
            >
              <Redo2 size={15} aria-hidden="true" />
            </button>
          </div>

          <span className="ge-dock-sep" />

          {(() => {
            const activeIdx = Math.max(
              0,
              pages.findIndex((p) => p.id === activePageId),
            )
            const activePage = pages[activeIdx] ?? pages[0]
            return (
              <div className="ge-page-switcher" role="group" aria-label="Chuyển trang bảng vẽ">
                <button
                  type="button"
                  className="ge-btn ge-btn--icon ge-page-nav-btn"
                  onClick={() => {
                    if (activeIdx > 0) handleSwitchPage(pages[activeIdx - 1].id)
                  }}
                  disabled={activeIdx <= 0}
                  title="Trang trước"
                  aria-label="Trang trước"
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={`ge-btn ge-btn--toggle ge-page-trigger${pageMenuOpen ? ' is-active' : ''}`}
                  onClick={() => {
                    setInsertOpen(false)
                    setBgMenuOpen(false)
                    setPageMenuOpen((o) => !o)
                  }}
                  title={`Quản lý trang: ${activePage?.title ?? 'Trang 1'}`}
                  aria-label="Danh sách trang bảng vẽ"
                  aria-expanded={pageMenuOpen}
                >
                  <Layers size={14} aria-hidden="true" />
                  <span className="ge-mono ge-page-count">
                    {activeIdx + 1}/{pages.length}
                  </span>
                  <ChevronDown size={12} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="ge-btn ge-btn--icon ge-page-nav-btn"
                  onClick={() => {
                    if (activeIdx < pages.length - 1) handleSwitchPage(pages[activeIdx + 1].id)
                  }}
                  disabled={activeIdx >= pages.length - 1}
                  title="Trang sau"
                  aria-label="Trang sau"
                >
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </div>
            )
          })()}

          <span className="ge-dock-sep" />

          <button
            type="button"
            className={`ge-btn ge-btn--toggle${bgMenuOpen ? ' is-active' : ''}`}
            onClick={() => {
              setInsertOpen(false)
              setPageMenuOpen(false)
              setBgMenuOpen((o) => !o)
            }}
            title="Đổi nền bảng vẽ (Trơn / Lưới / Chấm bi)"
            aria-label="Chọn nền bảng vẽ"
            aria-expanded={bgMenuOpen}
          >
            {background === 'grid' ? (
              <Grid2x2 size={14} aria-hidden="true" />
            ) : (
              <Square size={14} aria-hidden="true" />
            )}
            <span className="ge-collapse-with-graph">
              {background === 'blank' ? 'Trơn' : background === 'grid' ? 'Lưới' : 'Chấm bi'}
            </span>
            <ChevronDown size={13} aria-hidden="true" />
          </button>
        </div>

        {/* Center zone: Core Whiteboard & Insert tools (icon + short label) */}
        <div className="ge-topbar-group ge-topbar-center" role="toolbar" aria-label="Công cụ chính">
          <button
            type="button"
            className={`ge-tool-btn${tool === 'pen' ? ' is-active' : ''}`}
            onClick={() => {
              setInsertOpen(false)
              setBgMenuOpen(false)
              setTool('pen')
            }}
            title="Bút mực ghi chú (Q) — hỗ trợ lực nhấn bảng vẽ"
            aria-label="Bút mực (phím Q)"
          >
            <PenTool size={14} />
            <span>Bút</span>
          </button>
          <button
            type="button"
            className={`ge-tool-btn${tool === 'eraser' ? ' is-active' : ''}`}
            onClick={() => {
              setInsertOpen(false)
              setBgMenuOpen(false)
              setTool('eraser')
            }}
            title="Tẩy nét vẽ (E) — lướt qua nét để xóa"
            aria-label="Tẩy nét vẽ (phím E)"
          >
            <Eraser size={14} />
            <span>Tẩy</span>
          </button>
          <button
            type="button"
            className={`ge-tool-btn${tool === 'ink-select' ? ' is-active' : ''}`}
            onClick={() => {
              setInsertOpen(false)
              setBgMenuOpen(false)
              setTool('ink-select')
            }}
            title="Chọn vùng chữ nhật (S) — kéo di chuyển hoặc xóa nhiều nét & khối"
            aria-label="Chọn vùng chữ nhật (phím S)"
          >
            <BoxSelect size={14} />
            <span className="ge-collapse-with-graph">Chọn vùng</span>
          </button>
          <button
            type="button"
            className={`ge-tool-btn${tool === 'text' ? ' is-active' : ''}`}
            onClick={() => {
              setInsertOpen(false)
              setBgMenuOpen(false)
              setTool('text')
            }}
            title="Ghi chú văn bản trực tiếp (T)"
            aria-label="Văn bản (phím T)"
          >
            <Type size={14} />
            <span className="ge-collapse-with-graph">Văn bản</span>
          </button>
          <button
            type="button"
            className={`ge-tool-btn${tool === 'laser' ? ' is-active' : ''}`}
            onClick={() => {
              setInsertOpen(false)
              setBgMenuOpen(false)
              setTool('laser')
            }}
            title="Con trỏ Laser (Z) — chỉ dẫn tạm thời, tự mờ sau 1.2s"
            aria-label="Con trỏ Laser (phím Z)"
          >
            <Sparkles size={14} />
            <span className="ge-collapse-with-graph">Laser</span>
          </button>
          <button
            type="button"
            className={`ge-tool-btn${tool === 'hand' ? ' is-active' : ''}`}
            onClick={() => {
              setInsertOpen(false)
              setBgMenuOpen(false)
              setTool('hand')
            }}
            title="Di chuyển (V) — kéo di chuyển khung bảng vẽ"
            aria-label="Di chuyển khung bảng vẽ (phím V)"
          >
            <Hand size={14} />
            <span className="ge-collapse-with-graph">Di chuyển</span>
          </button>

          <span className="ge-dock-sep" />

          <button
            type="button"
            className={`ge-btn ge-btn--toggle${insertOpen ? ' is-active' : ''}`}
            onClick={() => {
              setBgMenuOpen(false)
              setInsertOpen((o) => !o)
            }}
            title="Chèn hộp Code hoặc Mảng / Stack / Queue (C) — Ctrl+V để dán ảnh đề bài"
            aria-label="Chèn khối lên bảng vẽ"
            aria-expanded={insertOpen}
          >
            <Plus size={14} aria-hidden="true" />
            <span>Chèn</span>
          </button>

          <button
            type="button"
            className={`ge-btn ge-btn--toggle${graphPanelOpen ? ' is-active' : ''}`}
            onClick={() => {
              setBgMenuOpen(false)
              setGraphPanelOpen((open) => {
                const next = !open
                if (!next) {
                  setTool((t) =>
                    t === 'pen' || t === 'eraser' || t === 'ink-select' || t === 'hand'
                      ? t
                      : 'pen',
                  )
                }
                return next
              })
            }}
            title="Mở / đóng ngăn tạo đồ thị (phím G)"
            aria-expanded={graphPanelOpen}
          >
            <Network size={14} aria-hidden="true" />
            <span>Đồ thị</span>
            {hasGraph && (
              <span className="ge-mono ge-chip-count">
                {state.nodes.length}V
              </span>
            )}
          </button>

          {graphPanelOpen && (
            <>
              <button
                type="button"
                className={`ge-btn ge-btn--icon${tool === 'select' ? ' is-active' : ''}`}
                onClick={() => setTool('select')}
                title="Chọn / Kéo đỉnh (A) · Shift + kéo để nối cạnh"
                aria-label="Chọn và kéo thả đỉnh (phím A)"
              >
                <MousePointer2 size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`ge-btn ge-btn--icon${tool === 'add-edge' ? ' is-active' : ''}`}
                onClick={() => setTool('add-edge')}
                title="Tạo đỉnh & nối cạnh (D)"
                aria-label="Tạo đỉnh và nối cạnh (phím D)"
              >
                <PencilLine size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`ge-btn ge-btn--icon ge-btn--hover-danger${tool === 'delete' ? ' is-active' : ''}`}
                onClick={() => setTool('delete')}
                title="Xóa đỉnh / cạnh (X)"
                aria-label="Xóa đỉnh hoặc cạnh (phím X)"
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
              {hasGraph && (
                <button
                  type="button"
                  className={`ge-btn ge-btn--icon${physics ? ' is-active' : ''}`}
                  onClick={() => setPhysics((p) => !p)}
                  title="Bật/tắt lực vật lý tự giãn (F)"
                  aria-label="Bật hoặc tắt lực vật lý (phím F)"
                  aria-pressed={physics}
                >
                  <Magnet size={15} aria-hidden="true" />
                </button>
              )}
            </>
          )}
        </div>

        {/* Right zone: Utilities & actions (icon + tooltip) */}
        <div className="ge-topbar-group ge-topbar-right">
          <button
            type="button"
            className={`ge-btn ge-btn--icon${!inkVisible ? ' is-active' : ''}`}
            onClick={() => setInkVisible((v) => !v)}
            title={inkVisible ? 'Ẩn toàn bộ nét vẽ' : 'Hiện lại nét vẽ'}
            aria-label={inkVisible ? 'Ẩn nét vẽ' : 'Hiện nét vẽ'}
            aria-pressed={!inkVisible}
          >
            {inkVisible ? <Eye size={15} /> : <EyeOff size={15} />}
          </button>

          <button
            type="button"
            className="ge-btn ge-btn--icon ge-btn--hover-danger"
            onClick={handleClearInk}
            disabled={inkStrokes.length === 0}
            title="Xóa toàn bộ nét vẽ tay (giữ nguyên đồ thị và các khối)"
            aria-label="Xóa nét vẽ"
          >
            <Trash2 size={15} />
          </button>

          <span className="ge-dock-sep" />

          <button
            type="button"
            className={`ge-btn ge-btn--icon${copyStatus === 'copied' ? ' is-copied' : ''}`}
            onClick={handleCopyImage}
            disabled={copyStatus === 'copying'}
            title={
              copyStatus === 'copying'
                ? 'Đang sao chép…'
                : copyStatus === 'copied'
                  ? 'Đã sao chép ảnh bảng vẽ'
                  : copyStatus === 'error'
                    ? 'Không sao chép được ảnh'
                    : 'Sao chép ảnh bảng vẽ vào clipboard'
            }
            aria-label="Sao chép ảnh bảng vẽ"
          >
            {copyStatus === 'copied' ? (
              <Check size={15} aria-hidden="true" />
            ) : (
              <Copy size={15} aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            className="ge-btn ge-btn--icon"
            onClick={() => setFitTick((t) => t + 1)}
            title="Căn giữa khung nhìn (R)"
            aria-label="Căn giữa khung nhìn (phím R)"
          >
            <Maximize2 size={15} />
          </button>

          <button
            type="button"
            className="ge-btn ge-btn--icon ge-btn--danger-subtle"
            onClick={handleClearBoard}
            disabled={inkStrokes.length === 0 && elements.length === 0 && !hasGraph && text === ''}
            title="Xóa bảng — xóa toàn bộ đồ thị, khối đã chèn và nét vẽ"
            aria-label="Xóa bảng"
          >
            <Trash2 size={15} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="ge-btn ge-btn--icon"
            onClick={handleToggleFullscreen}
            title={isFullscreen ? 'Thoát toàn màn hình (giữ Esc)' : 'Toàn màn hình'}
            aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            aria-pressed={isFullscreen}
          >
            {isFullscreen ? (
              <Minimize size={15} aria-hidden="true" />
            ) : (
              <Maximize size={15} aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      <div className={`ge-workspace${graphPanelOpen ? ' is-drawer-open' : ''}`}>
        {/* Page Manager Popover (anchored top-left under page switcher) */}
        {pageMenuOpen && (
          <div
            className="ge-page-popover"
            role="dialog"
            aria-label="Quản lý trang bảng vẽ"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="ge-page-popover-head">
              <span>Trang bảng vẽ ({pages.length})</span>
              <button
                type="button"
                className="ge-btn ge-btn--primary ge-page-add-btn"
                onClick={handleAddPage}
                title="Thêm trang trống mới"
              >
                <FilePlus2 size={13} aria-hidden="true" />
                <span>Trang mới</span>
              </button>
            </div>
            <div className="ge-page-list">
              {pages.map((p, idx) => {
                const isActivePage = p.id === activePageId
                const isEditing = editingPageId === p.id
                const bgLabel =
                  p.background === 'grid' ? 'Lưới' : p.background === 'dots' ? 'Chấm bi' : 'Trơn'
                return (
                  <div
                    key={p.id}
                    className={`ge-page-item${isActivePage ? ' is-active' : ''}`}
                  >
                    <button
                      type="button"
                      className="ge-page-item-main"
                      onClick={() => {
                        if (!isEditing) handleSwitchPage(p.id)
                      }}
                    >
                      <span className="ge-mono ge-page-item-idx">{idx + 1}</span>
                      {isEditing ? (
                        <input
                          type="text"
                          className="ge-page-rename-input"
                          value={editingPageTitle}
                          autoFocus
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setEditingPageTitle(e.target.value)}
                          onBlur={() => handleCommitRenamePage(p.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              handleCommitRenamePage(p.id)
                            } else if (e.key === 'Escape') {
                              e.preventDefault()
                              setEditingPageId(null)
                            }
                          }}
                          aria-label="Đổi tên trang"
                        />
                      ) : (
                        <span
                          className="ge-page-item-title"
                          onDoubleClick={(e) => {
                            e.stopPropagation()
                            setEditingPageId(p.id)
                            setEditingPageTitle(p.title)
                          }}
                        >
                          {p.title}
                        </span>
                      )}
                      <span className="ge-page-item-bg">{bgLabel}</span>
                    </button>
                    <div className="ge-page-item-actions">
                      <button
                        type="button"
                        className="ge-page-act-btn"
                        onClick={() => {
                          setEditingPageId(p.id)
                          setEditingPageTitle(p.title)
                        }}
                        title="Đổi tên trang"
                        aria-label={`Đổi tên ${p.title}`}
                      >
                        <Pencil size={12} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="ge-page-act-btn"
                        onClick={() => handleDuplicatePage(p.id)}
                        title="Nhân bản trang"
                        aria-label={`Nhân bản ${p.title}`}
                      >
                        <Copy size={12} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="ge-page-act-btn ge-page-act-btn--danger"
                        onClick={() => handleDeletePage(p.id)}
                        disabled={pages.length <= 1}
                        title={
                          pages.length <= 1 ? 'Cần giữ tối thiểu 1 trang' : 'Xóa trang này'
                        }
                        aria-label={`Xóa ${p.title}`}
                      >
                        <Trash2 size={12} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
        {/* Background Picker Popover (anchored top-left under Nền ▾) */}
        {bgMenuOpen && (
          <div
            className="ge-bg-popover"
            role="menu"
            aria-label="Chọn nền bảng vẽ"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {(
              [
                { id: 'blank', label: 'Trơn' },
                { id: 'grid', label: 'Lưới' },
                { id: 'dots', label: 'Chấm bi' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={background === opt.id}
                className={background === opt.id ? 'is-active' : ''}
                onClick={() => {
                  setBackground(opt.id)
                  setBgMenuOpen(false)
                }}
              >
                <span>{opt.label}</span>
                {background === opt.id && <Check size={14} aria-hidden="true" />}
              </button>
            ))}
          </div>
        )}
        {/* Secondary collapsible Graph drawer */}
        {graphPanelOpen && (
          <aside className="ge-input-panel ge-graph-drawer" aria-label="Ngăn tạo đồ thị">
            <div className="ge-panel-header">
              <h2>Đồ thị</h2>
              <div className="ge-panel-header-right">
                <span className="ge-mono ge-panel-meta">
                  {state.nodes.length}V · {state.edges.length}E
                </span>
                <button
                  type="button"
                  className="ge-icon-close"
                  onClick={() => {
                    setGraphPanelOpen(false)
                    setTool((t) =>
                      t === 'pen' || t === 'eraser' || t === 'ink-select' || t === 'hand'
                        ? t
                        : 'pen',
                    )
                  }}
                  aria-label="Đóng ngăn đồ thị"
                  title="Đóng (G)"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="ge-drawer-controls">
              <div className="ge-segmented ge-segmented--full" role="group" aria-label="Hướng đồ thị">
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

              <div className="ge-drawer-row">
                <label className="ge-toggle">
                  <input
                    type="checkbox"
                    checked={state.config.weighted}
                    onChange={(e) => handleConfigChange({ weighted: e.target.checked })}
                  />
                  <span>Trọng số</span>
                </label>
                <button
                  type="button"
                  className="ge-link-danger"
                  onClick={handleClearGraph}
                  disabled={!hasGraph && text === ''}
                >
                  Xóa đồ thị
                </button>
              </div>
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
          </aside>
        )}

        {/* Primary Full-Width Whiteboard Canvas */}
        <section
          ref={canvasPanelRef}
          className="ge-canvas-panel"
          aria-label="Khung bảng vẽ 2D"
          onPointerDown={(e) => {
            const target = e.target as HTMLElement | null
            if (!target) return
            if (pageMenuOpen) {
              setPageMenuOpen(false)
              setEditingPageId(null)
            }
            if (bgMenuOpen) {
              setBgMenuOpen(false)
            }
            if (target.closest('input, textarea, select, .ge-element-editor, .ge-inline-editor, .ge-ink-bar')) {
              return
            }
            const activeEl = document.activeElement as HTMLElement | null
            if (activeEl && (activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'INPUT')) {
              activeEl.blur()
            }
          }}
        >
          <GraphCanvas2D
            state={state}
            theme={theme}
            tool={tool}
            physics={physics}
            background={background}
            selected={selected}
            fitTick={fitTick}
            inkStrokes={inkStrokes}
            inkVisible={inkVisible}
            inkColor={inkColor}
            inkSize={inkSize}
            textColor={textColor}
            textSize={textSize}
            onTextColorChange={setTextColor}
            onTextSizeChange={setTextSize}
            selectedInkIds={selectedInkIds}
            elements={elements}
            selectedElementIds={selectedElementIds}
            selectedNodeIds={selectedNodeIds}
            svgExportRef={svgExportRef}
            viewportCenterRef={viewportCenterRef}
            onSelect={setSelected}
            onMoveNode={handleMoveNode}
            onMoveNodes={handleMoveNodes}
            onApplyPositions={handleApplyPositions}
            onAddNode={handleAddNode}
            onAddEdge={handleAddEdge}
            onDeleteNode={handleDeleteNode}
            onDeleteEdge={handleDeleteEdge}
            onRenameNode={handleRenameNode}
            onUpdateEdgeWeight={handleUpdateEdgeWeight}
            onTogglePinNode={handleTogglePinNode}
            onReverseEdge={handleReverseEdge}
            onAddInkStroke={handleAddInkStroke}
            onEraseInkStrokes={handleEraseInkStrokes}
            onSelectInkIds={setSelectedInkIds}
            onMoveInkStrokes={handleMoveInkStrokes}
            onSelectElementIds={setSelectedElementIds}
            onSelectNodeIds={setSelectedNodeIds}
            onMoveElements={handleMoveElements}
            onResizeElement={handleResizeElement}
            onUpdateElement={handleUpdateElement}
            onAddText={handleAddText}
            pendingCodeEditId={pendingCodeEditId}
            onPendingCodeEditConsumed={() => setPendingCodeEditId(null)}
            onDuplicateElement={handleDuplicateElement}
            onDeleteElements={handleDeleteElements}
          />

          {/* Ink color & size bar (only when pen tool is active) */}
          {tool === 'pen' && (
            <div className="ge-ink-bar" role="toolbar" aria-label="Tùy chọn bút vẽ tay">
              <div className="ge-ink-group">
                {INK_COLORS.map((c, idx) => {
                  const display = resolveInkColor(c.value, theme)
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`ge-color-swatch${inkColor === c.value ? ' is-active' : ''}`}
                      onClick={() => setInkColor(c.value)}
                      title={`Màu ${c.label} (${idx + 1})`}
                      aria-label={`Chọn màu ${c.label} (phím ${idx + 1})`}
                      aria-pressed={inkColor === c.value}
                    >
                      <span style={{ background: display }} />
                    </button>
                  )
                })}
              </div>
              <span className="ge-dock-sep" />
              <div className="ge-ink-group">
                {INK_SIZES.map((s, idx) => (
                  <button
                    key={s}
                    type="button"
                    className={`ge-size-btn${inkSize === s ? ' is-active' : ''}`}
                    onClick={() => setInkSize(s)}
                    title={`Độ dày ${s <= 1.5 ? 'mảnh' : s <= 2.5 ? 'vừa' : 'dày'} (${INK_COLORS.length + idx + 1})`}
                    aria-label={`Độ dày nét ${s} (phím ${INK_COLORS.length + idx + 1})`}
                    aria-pressed={inkSize === s}
                  >
                    <span
                      style={{
                        width: Math.round(s * 2 + 4),
                        height: Math.round(s * 2 + 4),
                        background: resolveInkColor(inkColor, theme),
                      }}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Text color & size bar (only when text tool is active) */}
          {tool === 'text' && (
            <div className="ge-ink-bar" role="toolbar" aria-label="Tùy chọn văn bản">
              <div className="ge-ink-group">
                {INK_COLORS.map((c) => {
                  const display = resolveInkColor(c.value, theme)
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`ge-color-swatch${textColor === c.value ? ' is-active' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setTextColor(c.value)}
                      title={`Màu chữ ${c.label}`}
                      aria-label={`Chọn màu chữ ${c.label}`}
                      aria-pressed={textColor === c.value}
                    >
                      <span style={{ background: display }} />
                    </button>
                  )
                })}
              </div>
              <span className="ge-dock-sep" />
              <label
                className="ge-insert-dim"
                title="Cỡ chữ (px)"
                aria-label="Cỡ chữ (px)"
                style={{ height: 28, padding: '0 8px' }}
              >
                <span>px</span>
                <input
                  type="number"
                  min={8}
                  max={144}
                  value={textSize}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    if (Number.isFinite(v) && v > 0) {
                      setTextSize(Math.max(8, Math.min(144, Math.round(v))))
                    }
                  }}
                  style={{ width: 42, fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}
                  aria-label="Nhập cỡ chữ tùy ý"
                />
              </label>
            </div>
          )}

          {/* Insert Popover (Code / Array / Stack / Queue / DP Grid) */}
          {insertOpen && (
            <InsertPopover
              onInsertCode={handleInsertCode}
              onInsertDs={handleInsertDs}
              onInsertGrid={handleInsertGrid}
              onClose={() => setInsertOpen(false)}
            />
          )}
        </section>
      </div>
    </div>
  )
}
