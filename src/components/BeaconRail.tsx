import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Check,
  ListChecks,
  Plus,
  SlidersHorizontal,
  Star,
  type LucideIcon,
} from 'lucide-react'
import { GlassOptic } from './GlassOptic'
import './BeaconRail.css'

export type BeaconRailPage =
  | 'overview'
  | 'exercises'
  | 'solver'
  | 'review'
  | 'visualizer'
  | 'account'

export interface BeaconRailProps {
  theme?: 'dark' | 'light'
  activePage?: BeaconRailPage
  bend?: number
  floating?: boolean
  onNavigate: (page: BeaconRailPage) => void
  onOpenExercisesWithFilter?: (opts: {
    topic?: string
    tab?: 'list' | 'docs'
  }) => void
  onToggleTheme?: () => void
}

interface ShortcutItem {
  id: string
  label: string
  group: 'study' | 'tools' | 'utils'
  active?: boolean
  action: () => void
}

interface RailGroup {
  id: 'study' | 'tools' | 'utils' | 'favorites'
  label: string
  Icon: LucideIcon
}

const PINS_STORAGE_KEY = 'testgen:beacon-rail-pins'
const DEFAULT_PINS = ['exercises', 'solver']

const RAIL_GROUPS: RailGroup[] = [
  { id: 'study', label: 'Học tập', Icon: ListChecks },
  { id: 'tools', label: 'Công cụ', Icon: BookOpen },
  { id: 'utils', label: 'Tiện ích', Icon: SlidersHorizontal },
  { id: 'favorites', label: 'Yêu thích', Icon: Star },
]

function loadPins(): string[] {
  try {
    const raw = window.localStorage.getItem(PINS_STORAGE_KEY)
    if (!raw) return DEFAULT_PINS
    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === 'string')
    }
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_PINS
}

export function BeaconRail({
  theme = 'light',
  activePage,
  bend = 32,
  floating = true,
  onNavigate,
  onOpenExercisesWithFilter,
  onToggleTheme,
}: BeaconRailProps) {
  const [tab, setTab] = useState<number>(floating ? -1 : 0)
  const [pins, setPins] = useState<string[]>(loadPins)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonsRef = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    try {
      window.localStorage.setItem(PINS_STORAGE_KEY, JSON.stringify(pins))
    } catch {
      // Ignore storage access errors
    }
  }, [pins])

  useEffect(() => {
    if (!floating || tab < 0) return
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current) return
      if (!rootRef.current.contains(event.target as Node)) {
        setTab(-1)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [floating, tab])

  const allShortcuts = useMemo<ShortcutItem[]>(
    () => [
      {
        id: 'overview',
        label: 'Tổng quan',
        group: 'study',
        active: activePage === 'overview',
        action: () => onNavigate('overview'),
      },
      {
        id: 'exercises',
        label: 'Kho Bài tập',
        group: 'study',
        active: activePage === 'exercises',
        action: () => onNavigate('exercises'),
      },
      {
        id: 'topic-basic',
        label: '01. Cơ bản',
        group: 'study',
        action: () => {
          if (onOpenExercisesWithFilter) {
            onOpenExercisesWithFilter({ topic: '01. Cơ bản', tab: 'list' })
          } else {
            onNavigate('exercises')
          }
        },
      },
      {
        id: 'solver',
        label: 'Giải bài AI',
        group: 'tools',
        active: activePage === 'solver',
        action: () => onNavigate('solver'),
      },
      {
        id: 'review',
        label: 'Tìm lỗi Code',
        group: 'tools',
        active: activePage === 'review',
        action: () => onNavigate('review'),
      },
      {
        id: 'visualizer',
        label: 'Mô phỏng 3D',
        group: 'tools',
        active: activePage === 'visualizer',
        action: () => onNavigate('visualizer'),
      },
      {
        id: 'theme-toggle',
        label: theme === 'dark' ? 'Giao diện Sáng' : 'Giao diện Tối',
        group: 'utils',
        action: () => onToggleTheme?.(),
      },
      {
        id: 'account',
        label: 'Hồ sơ tài khoản',
        group: 'utils',
        active: activePage === 'account',
        action: () => onNavigate('account'),
      },
    ],
    [activePage, onNavigate, onOpenExercisesWithFilter, onToggleTheme, theme],
  )

  const togglePin = (id: string) => {
    setPins((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    )
  }

  const activeGroup = tab >= 0 ? RAIL_GROUPS[tab] : null
  const trayItems = useMemo<ShortcutItem[]>(() => {
    if (!activeGroup) return []
    if (activeGroup.id === 'favorites') {
      return pins
        .map((id) => allShortcuts.find((item) => item.id === id))
        .filter((item): item is ShortcutItem => Boolean(item))
    }
    return allShortcuts.filter((item) => item.group === activeGroup.id)
  }, [activeGroup, allShortcuts, pins])

  const trayElement = activeGroup ? (
    <aside
      key={activeGroup.id}
      id={`beacon-rail-tray-${activeGroup.id}`}
      className="fg-beaconrail-tray"
      aria-label={activeGroup.label}
    >
      <GlassOptic
        tone={theme}
        blur={16}
        power={0}
        tint={
          theme === 'dark' ? 'rgb(18 28 52 / 72%)' : 'rgb(255 255 255 / 78%)'
        }
      />
      <b className="fg-beaconrail-title">{activeGroup.label}</b>
      {trayItems.length === 0 ? (
        <small className="fg-beaconrail-empty">
          Ghim một lối tắt trước
        </small>
      ) : (
        <ul className="fg-beaconrail-list">
          {trayItems.map((item) => {
            const isPinned = pins.includes(item.id)
            return (
              <li key={item.id} className="fg-beaconrail-row">
                <button
                  type="button"
                  className={`fg-beaconrail-item${item.active ? ' fg-beaconrail-item--active' : ''}`}
                  onClick={() => {
                    item.action()
                    if (floating) setTab(-1)
                  }}
                >
                  <span className="fg-beaconrail-item-label">{item.label}</span>
                </button>
                <button
                  type="button"
                  className="fg-beaconrail-pin"
                  aria-pressed={isPinned}
                  aria-label={
                    isPinned
                      ? `Bỏ ghim ${item.label} khỏi Yêu thích`
                      : `Ghim ${item.label} vào Yêu thích`
                  }
                  title={isPinned ? 'Bỏ ghim khỏi Yêu thích' : 'Ghim vào Yêu thích'}
                  onClick={() => togglePin(item.id)}
                >
                  {isPinned ? (
                    <Check size={15} aria-hidden="true" />
                  ) : (
                    <Plus size={15} aria-hidden="true" />
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </aside>
  ) : null

  const railNav = (
    <nav
      className="fg-beaconrail-nav"
      aria-label="Thanh công cụ nhanh"
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return
        const items = Array.from(
          e.currentTarget.querySelectorAll<HTMLButtonElement>(
            'button:not(:disabled)',
          ),
        )
        const i = items.indexOf(e.target as HTMLButtonElement)
        if (i < 0) return
        const next =
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? items.length - 1
              : e.key === 'ArrowDown'
                ? (i + 1) % items.length
                : e.key === 'ArrowUp'
                  ? (i + items.length - 1) % items.length
                  : -1
        if (next < 0) return
        e.preventDefault()
        items[next]?.focus()
      }}
    >
      <GlassOptic
        tone={theme}
        power={bend}
        blur={16}
        liquid
        tint={
          theme === 'dark' ? 'rgb(20 32 60 / 62%)' : 'rgb(255 255 255 / 66%)'
        }
      />
      {RAIL_GROUPS.map((group, i) => {
        const Icon = group.Icon
        const expanded = tab === i
        return (
          <button
            key={group.id}
            ref={(el) => {
              buttonsRef.current[i] = el
            }}
            type="button"
            className="fg-beaconrail-trigger"
            aria-expanded={expanded}
            aria-controls={expanded ? `beacon-rail-tray-${group.id}` : undefined}
            aria-label={group.label}
            title={group.label}
            onClick={() => setTab(expanded ? -1 : i)}
          >
            <Icon aria-hidden="true" />
          </button>
        )
      })}
    </nav>
  )

  return (
    <div
      ref={rootRef}
      className={`fg-beaconrail${floating ? ' fg-beaconrail--floating' : ''}`}
      data-theme={theme}
    >
      <section
        className="fg-beaconrail-section"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && tab >= 0) {
            e.preventDefault()
            e.stopPropagation()
            buttonsRef.current[tab]?.focus()
            setTab(-1)
          }
        }}
      >
        {floating ? (
          <>
            {trayElement}
            {railNav}
          </>
        ) : (
          <>
            {railNav}
            {trayElement}
          </>
        )}
      </section>
    </div>
  )
}

export default BeaconRail
