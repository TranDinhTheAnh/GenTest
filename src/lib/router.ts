export type Page =
  | 'overview'
  | 'exercises'
  | 'solver'
  | 'review'
  | 'visualizer'
  | 'graph-editor'
  | 'account'

export type ExercisesTab = 'list' | 'docs' | 'logs'
export type ExercisesStatusFilter =
  | 'all'
  | 'todo'
  | 'done'
  | 'doc_approved'
  | 'doc_pending'

export const PAGE_PATHS: Record<Page, string> = {
  overview: '/',
  exercises: '/exercises',
  solver: '/solver',
  review: '/debugger',
  visualizer: '/visualizer',
  'graph-editor': '/whiteboard',
  account: '/account',
}

const PATH_TO_PAGE = new Map<string, Page>(
  Object.entries(PAGE_PATHS).map(([page, path]) => [path, page as Page]),
)

export interface ParsedRoute {
  page: Page
  matched: boolean
  exercisesTab?: ExercisesTab
  exercisesTopic?: string
  exercisesQuery?: string
  exercisesStatus?: ExercisesStatusFilter
  visualizerAlgo?: string
}

export function getBasePath(): string {
  const base = import.meta.env.BASE_URL || '/'
  if (base === '/') return ''
  return base.endsWith('/') ? base.slice(0, -1) : base
}

function normalizeRelativePath(pathname: string): string {
  const base = getBasePath()
  let relative = pathname
  if (base && (relative === base || relative.startsWith(`${base}/`))) {
    relative = relative.slice(base.length)
  }
  if (!relative.startsWith('/')) {
    relative = `/${relative}`
  }
  if (relative.length > 1 && relative.endsWith('/')) {
    relative = relative.slice(0, -1)
  }
  return relative || '/'
}

function parseExercisesTab(value: string | null): ExercisesTab | undefined {
  if (value === 'list' || value === 'docs' || value === 'logs') return value
  return undefined
}

function parseExercisesStatus(value: string | null): ExercisesStatusFilter | undefined {
  if (
    value === 'all' ||
    value === 'todo' ||
    value === 'done' ||
    value === 'doc_approved' ||
    value === 'doc_pending'
  ) {
    return value
  }
  return undefined
}

export function parseRoute(pathname: string, search = ''): ParsedRoute {
  const relative = normalizeRelativePath(pathname)
  const page = relative === '/graph-editor' ? 'graph-editor' : PATH_TO_PAGE.get(relative)
  if (!page) {
    return { page: 'overview', matched: false }
  }

  if (page === 'exercises') {
    const params = new URLSearchParams(search)
    const exercisesTab = parseExercisesTab(params.get('tab'))
    const topicParam = params.get('topic')?.trim()
    const queryParam = params.get('q')?.trim()
    const statusParam = parseExercisesStatus(params.get('status'))
    return {
      page,
      matched: true,
      exercisesTab,
      exercisesTopic: topicParam && topicParam !== 'all' ? topicParam : undefined,
      exercisesQuery: queryParam || undefined,
      exercisesStatus: statusParam && statusParam !== 'all' ? statusParam : undefined,
    }
  }

  if (page === 'visualizer') {
    const params = new URLSearchParams(search)
    const algoParam = params.get('algo')?.trim()
    return {
      page,
      matched: true,
      visualizerAlgo: algoParam || undefined,
    }
  }

  return { page, matched: true }
}

export function parseLocation(): ParsedRoute {
  if (typeof window === 'undefined') {
    return { page: 'overview', matched: true }
  }
  return parseRoute(window.location.pathname, window.location.search)
}

export function buildPath(
  page: Page,
  options?: {
    tab?: ExercisesTab | null
    topic?: string | null
    q?: string | null
    status?: ExercisesStatusFilter | null
    algo?: string | null
  },
): string {
  const base = getBasePath()
  const routePath = PAGE_PATHS[page]
  const fullPath =
    routePath === '/' ? (base ? `${base}/` : '/') : `${base}${routePath}`

  if (page === 'exercises' && options) {
    const params = new URLSearchParams()
    if (options.tab && options.tab !== 'list') {
      params.set('tab', options.tab)
    }
    const topic = options.topic?.trim()
    if (topic && topic !== 'all') {
      params.set('topic', topic)
    }
    const q = options.q?.trim()
    if (q) {
      params.set('q', q)
    }
    if (options.status && options.status !== 'all') {
      params.set('status', options.status)
    }
    const query = params.toString()
    return query ? `${fullPath}?${query}` : fullPath
  }

  if (page === 'visualizer' && options) {
    const params = new URLSearchParams()
    const algo = options.algo?.trim()
    if (algo) {
      params.set('algo', algo)
    }
    const query = params.toString()
    return query ? `${fullPath}?${query}` : fullPath
  }

  return fullPath
}

export function navigateTo(
  page: Page,
  options?: {
    replace?: boolean
    tab?: ExercisesTab | null
    topic?: string | null
    q?: string | null
    status?: ExercisesStatusFilter | null
    algo?: string | null
  },
): void {
  if (typeof window === 'undefined') return
  const target = buildPath(page, options)
  const current = `${window.location.pathname}${window.location.search}`
  if (target === current) return
  if (options?.replace) {
    window.history.replaceState(null, '', target)
  } else {
    window.history.pushState(null, '', target)
  }
}
