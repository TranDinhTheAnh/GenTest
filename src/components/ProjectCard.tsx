import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  Clock3,
  Ellipsis,
  ExternalLink,
  Copy,
  Download,
  Trash2,
  RotateCcw,
} from 'lucide-react'
import type { Project } from '../lib/api'
import './ProjectCard.css'

const statusDetails = {
  draft: { label: 'Nháp', className: 'draft' },
  running: { label: 'Đang sinh', className: 'running' },
  verified: { label: 'Đã kiểm chứng', className: 'verified' },
  error: { label: 'Lỗi', className: 'error' },
} as const

type ProjectCardProps = {
  project: Project
  layout: 'grid' | 'list'
  retrying: boolean
  onOpen: () => void
  onDuplicate: () => void
  onExport: () => void
  onDelete: () => void
  onRetry: () => void
}

export function ProjectCard({
  project,
  layout,
  retrying,
  onOpen,
  onDuplicate,
  onExport,
  onDelete,
  onRetry,
}: ProjectCardProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const cardRef = useRef<HTMLElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const status = statusDetails[project.status]

  useEffect(() => {
    if (!menuOpen) return

    const handleOutsidePointer = (event: PointerEvent) => {
      if (!cardRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    const firstItem = menuRef.current?.querySelector<HTMLButtonElement>(
      '[role="menuitem"]',
    )
    firstItem?.focus()
    document.addEventListener('pointerdown', handleOutsidePointer)
    return () => document.removeEventListener('pointerdown', handleOutsidePointer)
  }, [menuOpen])

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)',
      ) ?? [],
    )
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'Escape') {
      event.preventDefault()
      setMenuOpen(false)
      menuButtonRef.current?.focus()
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const direction = event.key === 'ArrowDown' ? 1 : -1
      items[(currentIndex + direction + items.length) % items.length]?.focus()
    }
    if (event.key === 'Home') {
      event.preventDefault()
      items[0]?.focus()
    }
    if (event.key === 'End') {
      event.preventDefault()
      items[items.length - 1]?.focus()
    }
  }

  const runMenuAction = (action: () => void) => {
    setMenuOpen(false)
    action()
  }

  return (
    <article
      className={`project-card project-card--${layout}`}
      aria-labelledby={`project-${project.id}`}
      ref={cardRef}
    >
      <a
        className="project-card__open"
        href="#projects"
        aria-label={`Mở dự án ${project.name}`}
        title={project.name}
        onClick={(event) => {
          event.preventDefault()
          onOpen()
        }}
      />
      <div className="project-card__topline">
        <span className={`project-card__status project-card__status--${status.className}`}>
          {status.label}
        </span>
      </div>

      <div className="project-card__identity">
        <h3
          className="project-card__title"
          id={`project-${project.id}`}
          title={project.name}
        >
          {project.name}
        </h3>

        <ul className="project-card__tags" aria-label="Thẻ chủ đề">
          {project.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      </div>

      <div className="project-card__metadata">
        {project.subtaskCount} subtask · {project.testCount} test
      </div>

      <div className="project-card__footer">
        <Clock3 size={15} aria-hidden="true" />
        <span>Cập nhật {project.updatedAt}</span>
      </div>

      <div className="project-card__menu-wrap">
        <button
          ref={menuButtonRef}
          className="project-card__menu"
          type="button"
          aria-label={`Tùy chọn ${project.name}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls={`project-menu-${project.id}`}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Ellipsis size={19} aria-hidden="true" />
        </button>
        {menuOpen && (
          <div
            className="project-card__menu-popover"
            id={`project-menu-${project.id}`}
            role="menu"
            aria-label={`Thao tác với ${project.name}`}
            ref={menuRef}
            onKeyDown={handleMenuKeyDown}
          >
            <button type="button" role="menuitem" onClick={() => runMenuAction(onOpen)}>
              <ExternalLink size={16} aria-hidden="true" />
              Mở
            </button>
            {project.status === 'error' && (
              <button
                type="button"
                role="menuitem"
                disabled={retrying}
                aria-label={`Thử lại ${project.name}`}
                onClick={() => runMenuAction(onRetry)}
              >
                <RotateCcw size={16} aria-hidden="true" />
                {retrying ? 'Đang thử…' : 'Thử lại'}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => runMenuAction(onDuplicate)}
            >
              <Copy size={16} aria-hidden="true" />
              Nhân bản
            </button>
            <button type="button" role="menuitem" onClick={() => runMenuAction(onExport)}>
              <Download size={16} aria-hidden="true" />
              Xuất ZIP
            </button>
            <button
              type="button"
              role="menuitem"
              className="project-card__menu-delete"
              onClick={() => runMenuAction(onDelete)}
            >
              <Trash2 size={16} aria-hidden="true" />
              Xóa
            </button>
          </div>
        )}
      </div>
    </article>
  )
}
