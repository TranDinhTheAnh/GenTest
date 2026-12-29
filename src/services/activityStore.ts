export type ActivityTool =
  | 'projects'
  | 'solver'
  | 'review'
  | 'visualizer'

const validActivityTools = new Set<ActivityTool>([
  'projects',
  'solver',
  'review',
  'visualizer',
])

export type ActivityKind = 'created' | 'completed' | 'opened' | 'issue'

const validActivityKinds = new Set<ActivityKind>([
  'created',
  'completed',
  'opened',
  'issue',
])

export interface LocalActivity {
  id: string
  tool: ActivityTool
  kind: ActivityKind
  title: string
  detail: string
  projectName?: string
  createdAt: string
}

const MAX_ACTIVITIES = 24
export const WORKSPACE_UPDATED_EVENT = 'testgen:workspace-updated'

const STORAGE_KEY = 'testgen-activities'

function generateActivityId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
  } catch {
    // Fallback for non-HTTPS LAN origins where randomUUID may be unavailable.
  }
  return `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function readRawActivities(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function writeRawActivities(activities: LocalActivity[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(activities))
    return true
  } catch {
    return false
  }
}

export function notifyWorkspaceUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(WORKSPACE_UPDATED_EVENT))
  }
}

function isValidActivity(value: unknown): value is LocalActivity {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<LocalActivity>
  return (
    typeof item.id === 'string' &&
    typeof item.tool === 'string' &&
    validActivityTools.has(item.tool as ActivityTool) &&
    typeof item.kind === 'string' &&
    validActivityKinds.has(item.kind as ActivityKind) &&
    typeof item.title === 'string' &&
    typeof item.detail === 'string' &&
    (item.projectName === undefined || typeof item.projectName === 'string') &&
    typeof item.createdAt === 'string'
  )
}

export const activityStore = {
  list(): LocalActivity[] {
    try {
      const raw = readRawActivities()
      if (!raw) return []
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed
        .filter(isValidActivity)
        .sort((a, b) => {
          const timeA = Date.parse(a.createdAt)
          const timeB = Date.parse(b.createdAt)
          const safeA = Number.isFinite(timeA) ? timeA : 0
          const safeB = Number.isFinite(timeB) ? timeB : 0
          return safeB - safeA
        })
    } catch {
      return []
    }
  },

  record(input: Omit<LocalActivity, 'id' | 'createdAt'>): LocalActivity | null {
    const entry: LocalActivity = {
      ...input,
      id: generateActivityId(),
      createdAt: new Date().toISOString(),
    }
    const next = [entry, ...this.list()].slice(0, MAX_ACTIVITIES)
    if (!writeRawActivities(next)) {
      return null
    }
    notifyWorkspaceUpdated()
    return entry
  },

  clear(): void {
    try {
      localStorage.setItem(STORAGE_KEY, '[]')
      notifyWorkspaceUpdated()
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage hoặc đầy bộ nhớ.
    }
  },

  clearForLogout(): void {
    this.clear()
  },
}
