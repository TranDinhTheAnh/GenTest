import { authService } from './authService'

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

function storageKey(userId: string) {
  return `testgen-activities-${userId}`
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
    typeof item.title === 'string' &&
    typeof item.detail === 'string' &&
    typeof item.createdAt === 'string'
  )
}

export const activityStore = {
  list(): LocalActivity[] {
    const user = authService.getSession()
    if (!user) return []
    try {
      const raw = localStorage.getItem(storageKey(user.id))
      if (!raw) return []
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed
        .filter(isValidActivity)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    } catch {
      return []
    }
  },

  record(input: Omit<LocalActivity, 'id' | 'createdAt'>): LocalActivity | null {
    const user = authService.getSession()
    if (!user) return null
    const entry: LocalActivity = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    }
    const next = [entry, ...this.list()].slice(0, MAX_ACTIVITIES)
    try {
      localStorage.setItem(storageKey(user.id), JSON.stringify(next))
      notifyWorkspaceUpdated()
    } catch {
      return null
    }
    return entry
  },

  clear(): void {
    const user = authService.getSession()
    if (!user) return
    try {
      localStorage.removeItem(storageKey(user.id))
      notifyWorkspaceUpdated()
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage.
    }
  },
}
