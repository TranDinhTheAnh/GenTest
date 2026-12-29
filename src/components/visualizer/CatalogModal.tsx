import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, ChevronRight, Search, X } from 'lucide-react'
import {
  normalizeSearchText,
  type Algorithm,
  type AlgorithmGroup,
  type CatalogCategory,
} from '../../lib/visualizer/algorithms'

export type CatalogModalProps = {
  categories: CatalogCategory[]
  activeAlgorithm: Algorithm
  totalCount: number
  onSelect: (algorithmId: string) => void
  onClose: () => void
}

export default function CatalogModal({
  categories,
  activeAlgorithm,
  totalCount,
  onSelect,
  onClose,
}: CatalogModalProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedGroup, setSelectedGroup] = useState<AlgorithmGroup>(activeAlgorithm.group)
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null)
  const [expandedGroups, setExpandedGroups] = useState<Set<AlgorithmGroup>>(
    () => new Set([activeAlgorithm.group]),
  )

  const normQuery = useMemo(() => normalizeSearchText(searchQuery), [searchQuery])
  const isSearching = normQuery.length > 0

  const filteredCategories = useMemo(() => {
    if (!normQuery) return categories
    return categories.map((cat) => {
      const topics = cat.topics.map((t) => {
        const items = t.items.filter((algo) => {
          const haystack = normalizeSearchText(
            [
              algo.group,
              algo.topic ?? '',
              algo.title,
              algo.summary,
              algo.problem ?? '',
              algo.level ?? '',
              ...(algo.tags ?? []),
            ].join(' '),
          )
          return haystack.includes(normQuery)
        })
        return { ...t, items }
      })
      const count = topics.reduce((sum, t) => sum + t.items.length, 0)
      return { ...cat, topics, count }
    })
  }, [categories, normQuery])

  const totalMatches = useMemo(
    () => filteredCategories.reduce((sum, cat) => sum + cat.count, 0),
    [filteredCategories],
  )

  const visibleSections = useMemo(() => {
    const sections: { key: string; heading: string; items: Algorithm[] }[] = []
    if (isSearching) {
      for (const cat of filteredCategories) {
        for (const topic of cat.topics) {
          if (topic.items.length > 0) {
            sections.push({
              key: topic.id,
              heading: `${cat.group} / ${topic.name}`,
              items: topic.items,
            })
          }
        }
      }
      return sections
    }

    const activeCat =
      filteredCategories.find((c) => c.group === selectedGroup) ?? filteredCategories[0]
    if (!activeCat) return sections

    const targetTopics = selectedTopicId
      ? activeCat.topics.filter((t) => t.id === selectedTopicId)
      : activeCat.topics

    for (const topic of targetTopics) {
      if (topic.items.length > 0) {
        sections.push({
          key: topic.id,
          heading: topic.name,
          items: topic.items,
        })
      }
    }
    return sections
  }, [filteredCategories, isSearching, selectedGroup, selectedTopicId])

  const handleSelectGroup = (group: AlgorithmGroup, hasSubtopics: boolean) => {
    if (!isSearching && selectedGroup === group && selectedTopicId === null && hasSubtopics) {
      setExpandedGroups((prev) => {
        const next = new Set(prev)
        if (next.has(group)) next.delete(group)
        else next.add(group)
        return next
      })
      return
    }
    setSelectedGroup(group)
    setSelectedTopicId(null)
    if (hasSubtopics) {
      setExpandedGroups((prev) => new Set(prev).add(group))
    }
    if (searchQuery) setSearchQuery('')
  }

  const handleSelectTopic = (group: AlgorithmGroup, topicId: string) => {
    setSelectedGroup(group)
    setSelectedTopicId(topicId)
    setExpandedGroups((prev) => new Set(prev).add(group))
    if (searchQuery) setSearchQuery('')
  }

  return createPortal(
    <div
      className="viz-catalog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="viz-catalog-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Mục lục bài mẫu thuật toán"
      >
        {/* Minimal Single-Row Search Header */}
        <header className="viz-cat-head">
          <div className="viz-cat-search-bar">
            <Search size={17} className="viz-cat-search-icon" aria-hidden="true" />
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={`Tìm trong ${totalCount} bài mẫu (VD: đệ quy, deque, bfs…)`}
              aria-label="Tìm bài mẫu thuật toán"
            />
            <span className="viz-cat-count">
              {isSearching ? `${totalMatches}/${totalCount}` : `${totalCount} bài`}
            </span>
            <button
              type="button"
              className="viz-icon-btn"
              aria-label="Đóng mục lục"
              onClick={onClose}
            >
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Mobile Category Strip */}
        <div className="viz-cat-mobile-strip" role="tablist" aria-label="Chủ đề thuật toán">
          {filteredCategories.map((cat) => {
            const active = !isSearching && selectedGroup === cat.group
            return (
              <button
                key={cat.group}
                type="button"
                role="tab"
                aria-selected={active}
                className={`viz-cat-mobile-chip${active ? ' viz-cat-mobile-chip--active' : ''}`}
                onClick={() => handleSelectGroup(cat.group, cat.topics.length > 1)}
              >
                <span>{cat.group}</span>
                <em>{cat.count}</em>
              </button>
            )
          })}
        </div>

        {/* Quiet 2-Column Body */}
        <div className="viz-cat-body">
          {/* Left Tree: Categories & Multi-Topic Branches */}
          <nav className="viz-cat-tree" aria-label="Danh mục chủ đề">
            {filteredCategories.map((cat) => {
              const hasSubtopics = cat.topics.length > 1
              const isSelectedCat = !isSearching && selectedGroup === cat.group
              const isExpanded = hasSubtopics && expandedGroups.has(cat.group)

              return (
                <div key={cat.group} className="viz-cat-group">
                  <button
                    type="button"
                    className={`viz-cat-group-btn${isSelectedCat && selectedTopicId === null ? ' viz-cat-group-btn--active' : ''}`}
                    aria-expanded={hasSubtopics ? isExpanded : undefined}
                    onClick={() => handleSelectGroup(cat.group, hasSubtopics)}
                  >
                    <span className="viz-cat-group-title">
                      {hasSubtopics ? (
                        isExpanded ? (
                          <ChevronDown size={15} aria-hidden="true" />
                        ) : (
                          <ChevronRight size={15} aria-hidden="true" />
                        )
                      ) : (
                        <span className="viz-cat-chevron-spacer" aria-hidden="true" />
                      )}
                      <span>{cat.group}</span>
                    </span>
                    <em className="viz-cat-num">{cat.count}</em>
                  </button>

                  {isExpanded && (
                    <div className="viz-cat-topics">
                      {cat.topics.map((topic) => {
                        const isTopicActive = isSelectedCat && selectedTopicId === topic.id
                        return (
                          <button
                            key={topic.id}
                            type="button"
                            className={`viz-cat-topic-btn${isTopicActive ? ' viz-cat-topic-btn--active' : ''}`}
                            onClick={() => handleSelectTopic(cat.group, topic.id)}
                          >
                            <span>{topic.name}</span>
                            <em>{topic.items.length}</em>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </nav>

          {/* Right List: Clean Compact Rows Grouped by Topic */}
          <div className="viz-cat-detail">
            {visibleSections.length === 0 ? (
              <div className="viz-cat-empty">
                <p>Không tìm thấy bài mẫu nào cho “{searchQuery}”.</p>
                <button
                  type="button"
                  className="viz-link-btn"
                  onClick={() => setSearchQuery('')}
                >
                  Xóa tìm kiếm
                </button>
              </div>
            ) : (
              visibleSections.map((section) => (
                <section key={section.key} className="viz-cat-section">
                  <h3 className="viz-cat-section-title">{section.heading}</h3>
                  <div className="viz-cat-rows">
                    {section.items.map((item) => {
                      const isActive = item.id === activeAlgorithm.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          className={`viz-cat-row${isActive ? ' viz-cat-row--active' : ''}`}
                          aria-current={isActive ? 'true' : undefined}
                          onClick={() => onSelect(item.id)}
                        >
                          <div className="viz-cat-row-main">
                            <span className="viz-cat-row-title">{item.title}</span>
                            <span className="viz-cat-row-sub">{item.summary}</span>
                          </div>
                          <div className="viz-cat-row-meta">
                            <code>{item.complexity.time}</code>
                            {isActive && (
                              <Check size={16} className="viz-cat-row-check" aria-hidden="true" />
                            )}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </section>
              ))
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
