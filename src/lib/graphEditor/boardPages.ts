import { cloneBoardElement } from './boardElements'
import { parseGraphText, serializeGraph } from './parser'
import { loadGraphDraft } from './presets'
import type {
  BoardBackground,
  BoardElement,
  GraphConfig,
  GraphState,
  InkStroke,
  ParseError,
} from './types'

export interface BoardPage {
  id: string
  title: string
  state: GraphState
  text: string
  inkStrokes: InkStroke[]
  elements: BoardElement[]
  background: BoardBackground
  updatedAt: number
}

export interface BoardWorkbook {
  version: 1
  activePageId: string
  pages: BoardPage[]
}

export const DEFAULT_BOARD_CONFIG: GraphConfig = {
  directed: false,
  weighted: true,
  indexMode: '1-based',
  inputFormat: 'edge-list',
  allowNegativeWeights: true,
}

const DB_NAME = 'codebase-whiteboard-db'
const DB_VERSION = 1
const STORE_NAME = 'workbook'
const WORKBOOK_KEY = 'default'

export function createPageId(): string {
  return `page-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

export function createEmptyBoardPage(
  title = 'Trang 1',
  background: BoardBackground = 'blank',
): BoardPage {
  return {
    id: createPageId(),
    title,
    state: {
      nodes: [],
      edges: [],
      config: { ...DEFAULT_BOARD_CONFIG },
    },
    text: '',
    inkStrokes: [],
    elements: [],
    background,
    updatedAt: Date.now(),
  }
}

export function normalizeBoardPage(
  raw: {
    id?: string
    title?: string
    state?: GraphState
    text?: string
    inkStrokes?: InkStroke[]
    elements?: BoardElement[]
    background?: BoardBackground
    updatedAt?: number
  },
  fallbackTitle = 'Trang 1',
): { page: BoardPage; errors: ParseError[] } {
  const prevConfig = raw.state?.config ?? DEFAULT_BOARD_CONFIG
  const normalizedConfig: GraphConfig = {
    ...prevConfig,
    inputFormat: 'edge-list',
    indexMode: '1-based',
  }
  const nodes = Array.isArray(raw.state?.nodes) ? raw.state.nodes : []
  const edges = Array.isArray(raw.state?.edges) ? raw.state.edges : []
  const inkStrokes = Array.isArray(raw.inkStrokes)
    ? raw.inkStrokes.filter((s) => s && s.kind === 'pen')
    : []
  const elements = Array.isArray(raw.elements)
    ? raw.elements.filter(
        (el) =>
          el &&
          (el.kind === 'code' ||
            el.kind === 'image' ||
            el.kind === 'ds' ||
            el.kind === 'text' ||
            el.kind === 'dp-grid'),
      )
    : []
  const background: BoardBackground =
    raw.background === 'grid' || raw.background === 'dots' ? raw.background : 'blank'
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id : createPageId()
  const title =
    typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : fallbackTitle
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
      ? raw.updatedAt
      : Date.now()

  if (prevConfig.inputFormat !== 'edge-list') {
    const convertedText = serializeGraph(nodes, edges, normalizedConfig, 'edge-list')
    return {
      page: {
        id,
        title,
        state: { nodes, edges, config: normalizedConfig },
        text: convertedText,
        inkStrokes,
        elements,
        background,
        updatedAt,
      },
      errors: [],
    }
  }

  const text = typeof raw.text === 'string' ? raw.text : ''
  const parsed = parseGraphText(text, normalizedConfig, nodes, edges)
  return {
    page: {
      id,
      title,
      state: { nodes, edges, config: normalizedConfig },
      text,
      inkStrokes,
      elements,
      background,
      updatedAt,
    },
    errors: parsed.errors,
  }
}

export function duplicateBoardPage(page: BoardPage, nextTitle: string): BoardPage {
  const clonedStrokes: InkStroke[] = page.inkStrokes.map((s) => ({
    ...s,
    id: `ink-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    points: s.points.map((pt) => ({ ...pt })),
    shape: s.shape ? { ...s.shape } : undefined,
  }))
  const clonedElements: BoardElement[] = page.elements.map((el) => cloneBoardElement(el, 0, 0))
  return {
    id: createPageId(),
    title: nextTitle,
    state: {
      config: { ...page.state.config },
      nodes: page.state.nodes.map((n) => ({ ...n })),
      edges: page.state.edges.map((e) => ({ ...e })),
    },
    text: page.text,
    inkStrokes: clonedStrokes,
    elements: clonedElements,
    background: page.background,
    updatedAt: Date.now(),
  }
}

export function buildInitialWorkbookFromDraft(): {
  workbook: BoardWorkbook
  activeErrors: ParseError[]
} {
  const draft = loadGraphDraft()
  if (draft) {
    const { page, errors } = normalizeBoardPage(
      {
        title: 'Trang 1',
        state: draft.state,
        text: draft.text,
        inkStrokes: draft.inkStrokes,
        elements: draft.elements,
        background: draft.background,
      },
      'Trang 1',
    )
    return {
      workbook: {
        version: 1,
        activePageId: page.id,
        pages: [page],
      },
      activeErrors: errors,
    }
  }
  const page = createEmptyBoardPage('Trang 1', 'blank')
  return {
    workbook: {
      version: 1,
      activePageId: page.id,
      pages: [page],
    },
    activeErrors: [],
  }
}

function openBoardDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'))
  })
}

export async function loadBoardWorkbook(): Promise<BoardWorkbook | null> {
  let db: IDBDatabase | null = null
  try {
    db = await openBoardDb()
    const raw = await new Promise<unknown>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly')
      const store = tx.objectStore(STORE_NAME)
      const req = store.get(WORKBOOK_KEY)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error ?? new Error('Failed to read workbook'))
    })
    if (!raw || typeof raw !== 'object') return null
    const candidate = raw as Partial<BoardWorkbook>
    if (!Array.isArray(candidate.pages) || candidate.pages.length === 0) return null
    const pages = candidate.pages.map((p, idx) => normalizeBoardPage(p, `Trang ${idx + 1}`).page)
    const activePageId = pages.some((p) => p.id === candidate.activePageId)
      ? (candidate.activePageId as string)
      : pages[0].id
    return {
      version: 1,
      activePageId,
      pages,
    }
  } catch {
    return null
  } finally {
    db?.close()
  }
}

export async function saveBoardWorkbook(workbook: BoardWorkbook): Promise<void> {
  let db: IDBDatabase | null = null
  try {
    db = await openBoardDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      const req = store.put(workbook, WORKBOOK_KEY)
      req.onsuccess = () => resolve()
      req.onerror = () => reject(req.error ?? new Error('Failed to save workbook'))
    })
  } catch {
    // Ignore storage quota or private browsing errors
  } finally {
    db?.close()
  }
}
