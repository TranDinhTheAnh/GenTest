import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BookOpen,
  Box,
  CheckCheck,
  Code2,
  ListChecks,
  Trash2,
  X,
} from 'lucide-react'
import {
  activityStore,
  WORKSPACE_UPDATED_EVENT,
  type ActivityTool,
  type LocalActivity,
} from '../services/activityStore'
import { isTeacher, type AuthUser } from '../services/authService'
import {
  exerciseService,
  type RevisionDocAlert,
} from '../services/exerciseService'
import { parseTeacherFeedback } from '../lib/exerciseDocCodec'
import type {
  ExercisesStatusFilter,
  ExercisesTab,
  Page,
} from '../lib/router'
import './NotificationCenter.css'

const READ_IDS_STORAGE_KEY = 'testgen:notifications-read-ids'
const ACTIVITIES_STORAGE_KEY = 'testgen-activities'
const MAX_READ_IDS = 120
const REVISION_POLL_INTERVAL_MS = 60_000

const absoluteDateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

const toolToPage: Record<ActivityTool, Page> = {
  projects: 'exercises',
  solver: 'solver',
  review: 'review',
  visualizer: 'visualizer',
}

const toolLabels: Record<ActivityTool, string> = {
  projects: 'Bài tập',
  solver: 'Giải bài',
  review: 'Tìm lỗi',
  visualizer: 'Mô phỏng 3D',
}

type NotificationEntry =
  | {
      kind: 'activity'
      id: string
      createdAt: string
      timestamp: number
      activity: LocalActivity
    }
  | {
      kind: 'revision'
      id: string
      createdAt: string
      timestamp: number
      revision: RevisionDocAlert
    }

function getRevisionNotificationId(item: RevisionDocAlert): string {
  return `revision:${item.id}:${item.updatedAt}`
}

function summarizeRevisionFeedback(item: RevisionDocAlert): string {
  const parsed = parseTeacherFeedback(item.teacherFeedback)
  const general = parsed.general.trim()
  if (general) return general
  if (parsed.comments.length > 0) {
    return `Có ${parsed.comments.length} nhận xét theo đoạn cần xem lại cho bài ${item.exerciseTitle}.`
  }
  return `Bài ${item.exerciseTitle} cần chỉnh sửa và nộp lại.`
}

function readPersistedReadIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(READ_IDS_STORAGE_KEY)
    if (!raw) return new Set<string>()
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set<string>()
    return new Set(parsed.filter((item): item is string => typeof item === 'string'))
  } catch {
    return new Set<string>()
  }
}

function persistReadIds(ids: Set<string>): void {
  try {
    const capped = Array.from(ids).slice(-MAX_READ_IDS)
    window.localStorage.setItem(READ_IDS_STORAGE_KEY, JSON.stringify(capped))
  } catch {
    // Ignore storage access errors
  }
}

function formatRelativeTime(isoDate: string): string {
  const timestamp = Date.parse(isoDate)
  if (!Number.isFinite(timestamp)) return ''
  const diffSeconds = Math.floor((Date.now() - timestamp) / 1000)
  if (diffSeconds < 60) return 'Vừa xong'
  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `${diffMinutes} phút trước`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours} giờ trước`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 7) return `${diffDays} ngày trước`
  return absoluteDateFormat.format(new Date(timestamp))
}

function renderActivityIcon(item: LocalActivity) {
  if (item.kind === 'issue') {
    return <AlertCircle size={15} strokeWidth={1.9} aria-hidden="true" />
  }
  switch (item.tool) {
    case 'projects':
      return <ListChecks size={15} strokeWidth={1.9} aria-hidden="true" />
    case 'solver':
      return <BookOpen size={15} strokeWidth={1.9} aria-hidden="true" />
    case 'review':
      return <Code2 size={15} strokeWidth={1.9} aria-hidden="true" />
    case 'visualizer':
      return <Box size={15} strokeWidth={1.9} aria-hidden="true" />
  }
}

function getMarkClassName(item: LocalActivity): string {
  if (item.kind === 'issue') return 'notification-mark notification-mark--error'
  if (item.kind === 'completed') return 'notification-mark notification-mark--success'
  if (item.kind === 'created') return 'notification-mark notification-mark--link'
  return 'notification-mark notification-mark--amber'
}

export interface NotificationCenterProps {
  user?: AuthUser | null
  open: boolean
  onToggle: () => void
  onClose: () => void
  onNavigate: (
    page: Page,
    options?: {
      tab?: ExercisesTab | null
      q?: string | null
      status?: ExercisesStatusFilter | null
    },
  ) => void
}

export function NotificationCenter({
  user,
  open,
  onToggle,
  onClose,
  onNavigate,
}: NotificationCenterProps) {
  const [activities, setActivities] = useState<LocalActivity[]>(() => activityStore.list())
  const [revisionItems, setRevisionItems] = useState<RevisionDocAlert[]>([])
  const [readIds, setReadIds] = useState<Set<string>>(() => readPersistedReadIds())
  const anchorRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const isReducedMotion = useReducedMotion()
  const fetchSeqRef = useRef(0)

  const shouldPollRevisions = Boolean(user && !isTeacher(user))

  const refreshRevisions = useCallback(async () => {
    if (!shouldPollRevisions) {
      fetchSeqRef.current += 1
      setRevisionItems([])
      return
    }
    const seq = ++fetchSeqRef.current
    try {
      const stats = await exerciseService.getOverviewStats()
      if (fetchSeqRef.current !== seq) return
      const items = stats.docBreakdown?.needsRevisionItems ?? []
      setRevisionItems(items)
    } catch {
      // Ignore transient errors so the notification bell stays responsive.
    }
  }, [shouldPollRevisions])

  useEffect(() => {
    void refreshRevisions()
  }, [refreshRevisions, user?.id])

  useEffect(() => {
    if (open && shouldPollRevisions) {
      void refreshRevisions()
    }
  }, [open, shouldPollRevisions, refreshRevisions])

  useEffect(() => {
    const syncAll = () => {
      setActivities(activityStore.list())
      if (shouldPollRevisions) {
        void refreshRevisions()
      }
    }
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === ACTIVITIES_STORAGE_KEY) {
        setActivities(activityStore.list())
      }
      if (event.key === null || event.key === READ_IDS_STORAGE_KEY) {
        setReadIds(readPersistedReadIds())
      }
    }
    const handleFocus = () => {
      if (shouldPollRevisions) {
        void refreshRevisions()
      }
    }
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && shouldPollRevisions) {
        void refreshRevisions()
      }
    }

    window.addEventListener(WORKSPACE_UPDATED_EVENT, syncAll)
    window.addEventListener('storage', handleStorage)
    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    const pollTimer = shouldPollRevisions
      ? window.setInterval(() => {
          if (document.visibilityState === 'visible') {
            void refreshRevisions()
          }
        }, REVISION_POLL_INTERVAL_MS)
      : null

    return () => {
      window.removeEventListener(WORKSPACE_UPDATED_EVENT, syncAll)
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      if (pollTimer !== null) {
        window.clearInterval(pollTimer)
      }
    }
  }, [shouldPollRevisions, refreshRevisions])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (anchorRef.current && target && !anchorRef.current.contains(target)) {
        onClose()
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, onClose])

  const entries = useMemo<NotificationEntry[]>(() => {
    const merged: NotificationEntry[] = [
      ...revisionItems.map((revision) => {
        const ts = Date.parse(revision.updatedAt)
        return {
          kind: 'revision' as const,
          id: getRevisionNotificationId(revision),
          createdAt: revision.updatedAt,
          timestamp: Number.isFinite(ts) ? ts : 0,
          revision,
        }
      }),
      ...activities.map((activity) => {
        const ts = Date.parse(activity.createdAt)
        return {
          kind: 'activity' as const,
          id: activity.id,
          createdAt: activity.createdAt,
          timestamp: Number.isFinite(ts) ? ts : 0,
          activity,
        }
      }),
    ]
    return merged.sort((a, b) => b.timestamp - a.timestamp)
  }, [activities, revisionItems])

  const unreadCount = useMemo(
    () => entries.reduce((count, entry) => (readIds.has(entry.id) ? count : count + 1), 0),
    [entries, readIds],
  )

  const badgeLabel = unreadCount > 9 ? '9+' : String(unreadCount)

  const handleMarkAllRead = () => {
    if (entries.length === 0) return
    const next = new Set(readIds)
    for (const entry of entries) {
      next.add(entry.id)
    }
    setReadIds(next)
    persistReadIds(next)
  }

  const handleClearAll = () => {
    activityStore.clear()
    const next = new Set<string>()
    for (const item of revisionItems) {
      next.add(getRevisionNotificationId(item))
    }
    setReadIds(next)
    persistReadIds(next)
  }

  const handleEntryClick = (entry: NotificationEntry) => {
    if (!readIds.has(entry.id)) {
      const next = new Set(readIds)
      next.add(entry.id)
      setReadIds(next)
      persistReadIds(next)
    }
    onClose()
    if (entry.kind === 'revision') {
      onNavigate('exercises', {
        tab: 'list',
        q: entry.revision.exerciseCode,
        status: 'doc_pending',
      })
      return
    }
    onNavigate(toolToPage[entry.activity.tool])
  }

  return (
    <div className="popover-anchor" ref={anchorRef}>
      <button
        ref={triggerRef}
        type="button"
        className="icon-button notification-button"
        aria-label={
          unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo'
        }
        aria-expanded={open}
        aria-controls="notification-popover"
        onClick={onToggle}
      >
        <Bell size={18} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="notification-badge" aria-hidden="true">
            {badgeLabel}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.section
            id="notification-popover"
            className="popover notification-popover"
            aria-label="Thông báo"
            initial={{ opacity: 0, y: isReducedMotion ? 0 : -5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: isReducedMotion ? 0 : -5 }}
            transition={{ duration: isReducedMotion ? 0.12 : 0.18 }}
          >
            <div className="popover-heading">
              <div>
                <h2>Thông báo</h2>
                <span>
                  {entries.length === 0
                    ? 'Chưa có thông báo'
                    : unreadCount > 0
                      ? `${unreadCount} chưa đọc`
                      : 'Tất cả đã đọc'}
                </span>
              </div>
              <button
                type="button"
                className="popover-close"
                aria-label="Đóng thông báo"
                onClick={() => {
                  onClose()
                  triggerRef.current?.focus()
                }}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {entries.length > 0 && (
              <div className="notification-actions">
                <button
                  type="button"
                  className="notification-action-btn"
                  disabled={unreadCount === 0}
                  onClick={handleMarkAllRead}
                >
                  <CheckCheck size={14} aria-hidden="true" />
                  <span>Đánh dấu đã đọc</span>
                </button>
                <button
                  type="button"
                  className="notification-action-btn notification-action-btn--danger"
                  disabled={activities.length === 0}
                  title={
                    activities.length === 0 && revisionItems.length > 0
                      ? 'Yêu cầu sửa từ giáo viên sẽ tự ẩn sau khi bạn nộp lại bài.'
                      : undefined
                  }
                  onClick={handleClearAll}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>Xóa tất cả</span>
                </button>
              </div>
            )}

            {entries.length === 0 ? (
              <div className="notification-empty">
                <Bell size={22} strokeWidth={1.6} aria-hidden="true" />
                <p>Chưa có thông báo</p>
                <span>
                  Các yêu cầu sửa bài từ giáo viên và hoạt động học tập sẽ hiển
                  thị tại đây.
                </span>
              </div>
            ) : (
              <ul className="notification-list">
                {entries.map((entry) => {
                  const isUnread = !readIds.has(entry.id)
                  const timeLabel = formatRelativeTime(entry.createdAt)
                  const isRevision = entry.kind === 'revision'
                  const title = isRevision
                    ? `Yêu cầu sửa · ${entry.revision.exerciseCode}`
                    : entry.activity.title
                  const detail = isRevision
                    ? summarizeRevisionFeedback(entry.revision)
                    : entry.activity.detail
                  const sourceLabel = isRevision
                    ? 'Giáo viên nhận xét'
                    : toolLabels[entry.activity.tool]

                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        className={`notification-row${isUnread ? ' notification-row--unread' : ''}`}
                        onClick={() => handleEntryClick(entry)}
                      >
                        <span
                          className={
                            isRevision
                              ? 'notification-mark notification-mark--error'
                              : getMarkClassName(entry.activity)
                          }
                        >
                          {isRevision ? (
                            <AlertTriangle
                              size={15}
                              strokeWidth={1.9}
                              aria-hidden="true"
                            />
                          ) : (
                            renderActivityIcon(entry.activity)
                          )}
                        </span>
                        <span className="notification-body">
                          <span className="notification-title-row">
                            <span className="notification-title">{title}</span>
                            {isUnread && (
                              <>
                                <span
                                  className="notification-unread-dot"
                                  aria-hidden="true"
                                />
                                <span className="sr-only">Chưa đọc</span>
                              </>
                            )}
                          </span>
                          <span className="notification-detail">{detail}</span>
                          <span className="notification-meta">
                            <span>{sourceLabel}</span>
                            {timeLabel && (
                              <>
                                <span aria-hidden="true">·</span>
                                <time dateTime={entry.createdAt}>{timeLabel}</time>
                              </>
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  )
}
