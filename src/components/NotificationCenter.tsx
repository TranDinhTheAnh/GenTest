import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertCircle,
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
import type { Page } from '../lib/router'
import './NotificationCenter.css'

const READ_IDS_STORAGE_KEY = 'testgen:notifications-read-ids'
const ACTIVITIES_STORAGE_KEY = 'testgen-activities'
const MAX_READ_IDS = 120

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
  open: boolean
  onToggle: () => void
  onClose: () => void
  onNavigate: (page: Page) => void
}

export function NotificationCenter({
  open,
  onToggle,
  onClose,
  onNavigate,
}: NotificationCenterProps) {
  const [activities, setActivities] = useState<LocalActivity[]>(() => activityStore.list())
  const [readIds, setReadIds] = useState<Set<string>>(() => readPersistedReadIds())
  const anchorRef = useRef<HTMLDivElement>(null)
  const isReducedMotion = useReducedMotion()

  useEffect(() => {
    const syncActivities = () => {
      setActivities(activityStore.list())
    }
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === ACTIVITIES_STORAGE_KEY) {
        setActivities(activityStore.list())
      }
      if (event.key === null || event.key === READ_IDS_STORAGE_KEY) {
        setReadIds(readPersistedReadIds())
      }
    }

    window.addEventListener(WORKSPACE_UPDATED_EVENT, syncActivities)
    window.addEventListener('storage', handleStorage)
    return () => {
      window.removeEventListener(WORKSPACE_UPDATED_EVENT, syncActivities)
      window.removeEventListener('storage', handleStorage)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (anchorRef.current && target && !anchorRef.current.contains(target)) {
        onClose()
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [open, onClose])

  const unreadCount = useMemo(
    () => activities.reduce((count, item) => (readIds.has(item.id) ? count : count + 1), 0),
    [activities, readIds],
  )

  const badgeLabel = unreadCount > 9 ? '9+' : String(unreadCount)

  const handleMarkAllRead = () => {
    if (activities.length === 0) return
    const next = new Set(readIds)
    for (const item of activities) {
      next.add(item.id)
    }
    setReadIds(next)
    persistReadIds(next)
  }

  const handleClearAll = () => {
    activityStore.clear()
    const empty = new Set<string>()
    setReadIds(empty)
    persistReadIds(empty)
  }

  const handleItemClick = (item: LocalActivity) => {
    if (!readIds.has(item.id)) {
      const next = new Set(readIds)
      next.add(item.id)
      setReadIds(next)
      persistReadIds(next)
    }
    onClose()
    onNavigate(toolToPage[item.tool])
  }

  return (
    <div className="popover-anchor" ref={anchorRef}>
      <button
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
                  {activities.length === 0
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
                onClick={onClose}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {activities.length > 0 && (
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
                  onClick={handleClearAll}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>Xóa tất cả</span>
                </button>
              </div>
            )}

            {activities.length === 0 ? (
              <div className="notification-empty">
                <Bell size={22} strokeWidth={1.6} aria-hidden="true" />
                <p>Chưa có thông báo</p>
                <span>
                  Các hoạt động từ Bài tập, Giải bài, Tìm lỗi và Mô phỏng 3D sẽ
                  hiển thị tại đây.
                </span>
              </div>
            ) : (
              <ul className="notification-list">
                {activities.map((item) => {
                  const isUnread = !readIds.has(item.id)
                  const timeLabel = formatRelativeTime(item.createdAt)
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`notification-row${isUnread ? ' notification-row--unread' : ''}`}
                        onClick={() => handleItemClick(item)}
                      >
                        <span className={getMarkClassName(item)}>
                          {renderActivityIcon(item)}
                        </span>
                        <span className="notification-body">
                          <span className="notification-title-row">
                            <span className="notification-title">{item.title}</span>
                            {isUnread && (
                              <span
                                className="notification-unread-dot"
                                aria-label="Chưa đọc"
                              />
                            )}
                          </span>
                          <span className="notification-detail">{item.detail}</span>
                          <span className="notification-meta">
                            <span>{toolLabels[item.tool]}</span>
                            {timeLabel && (
                              <>
                                <span aria-hidden="true">·</span>
                                <time dateTime={item.createdAt}>{timeLabel}</time>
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
