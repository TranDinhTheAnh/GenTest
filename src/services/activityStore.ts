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

const STORAGE_KEY = 'testgen-activities'
const LEGACY_PREFIX = 'testgen-activities-'
const LEGACY_SESSION_KEY = 'testgen-auth-session'

function readLegacyArray(key: string): string | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? raw : null
  } catch {
    return null
  }
}

function readRawActivities(): string | null {
  try {
    const current = localStorage.getItem(STORAGE_KEY)
    if (current !== null) return current

    const candidates: string[] = []
    try {
      const sessionRaw = localStorage.getItem(LEGACY_SESSION_KEY)
      if (sessionRaw) {
        const session = JSON.parse(sessionRaw) as { id?: unknown }
        if (typeof session.id === 'string' && session.id) {
          candidates.push(`${LEGACY_PREFIX}${session.id}`)
        }
      }
    } catch {
      // Bỏ qua nếu dữ liệu session cũ không hợp lệ.
    }

    candidates.push(`${LEGACY_PREFIX}local-guest`)
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i)
      if (key && key.startsWith(LEGACY_PREFIX) && !candidates.includes(key)) {
        candidates.push(key)
      }
    }

    let firstValid: string | null = null
    for (const key of candidates) {
      const raw = readLegacyArray(key)
      if (!raw) continue
      if (firstValid === null) firstValid = raw
      const parsed = JSON.parse(raw) as unknown[]
      if (parsed.length > 0) {
        localStorage.setItem(STORAGE_KEY, raw)
        return raw
      }
    }

    if (firstValid !== null) {
      localStorage.setItem(STORAGE_KEY, firstValid)
      return firstValid
    }
    return null
  } catch {
    return null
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
    typeof item.title === 'string' &&
    typeof item.detail === 'string' &&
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
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    } catch {
      return []
    }
  },

  record(input: Omit<LocalActivity, 'id' | 'createdAt'>): LocalActivity | null {
    const entry: LocalActivity = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    }
    const next = [entry, ...this.list()].slice(0, MAX_ACTIVITIES)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      notifyWorkspaceUpdated()
    } catch {
      return null
    }
    return entry
  },

  clear(): void {
    try {
      localStorage.removeItem(STORAGE_KEY)
      notifyWorkspaceUpdated()
    } catch {
      // Bỏ qua nếu trình duyệt chặn localStorage.
    }
  },
}
