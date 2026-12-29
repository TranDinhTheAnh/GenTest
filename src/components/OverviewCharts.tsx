import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  ArrowUpRight,
  FileCheck2,
  Flame,
  Layers,
  PieChart as PieChartIcon,
  TrendingUp,
} from 'lucide-react'
import { GlassOptic } from './GlassOptic'
import { parseTeacherFeedback } from '../lib/exerciseDocCodec'
import type {
  DailyActivityPoint,
  DocBreakdownSummary,
  ExerciseDifficulty,
  ExerciseItem,
  StreakSummary,
} from '../services/exerciseService'

type Theme = 'dark' | 'light'

export interface AnimatedNumberProps {
  value: number
  suffix?: string
  decimals?: number
  className?: string
}

export function AnimatedNumber({
  value,
  suffix = '',
  decimals = 0,
  className,
}: AnimatedNumberProps) {
  const isReducedMotion = useReducedMotion()
  const [display, setDisplay] = useState(value)
  const prevRef = useRef(value)

  useEffect(() => {
    const startValue = prevRef.current
    prevRef.current = value

    if (isReducedMotion || startValue === value) {
      const id = window.requestAnimationFrame(() => setDisplay(value))
      return () => window.cancelAnimationFrame(id)
    }

    const duration = 560
    const startTime = performance.now()
    let rafId = 0

    const step = (now: number) => {
      const elapsed = now - startTime
      const t = Math.min(1, elapsed / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      const next = startValue + (value - startValue) * eased
      setDisplay(next)
      if (t < 1) {
        rafId = window.requestAnimationFrame(step)
      } else {
        setDisplay(value)
      }
    }

    rafId = window.requestAnimationFrame(step)
    return () => window.cancelAnimationFrame(rafId)
  }, [value, isReducedMotion])

  const formatted =
    decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString('vi-VN')

  return (
    <span className={className} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {formatted}
      {suffix}
    </span>
  )
}

export interface LiquidProgressOrbProps {
  percent: number
  done: number
  total: number
}

const ORB_BUBBLES = Array.from({ length: 10 }, (_, i) => ({
  left: `${8 + ((i * 31.7) % 84)}%`,
  width: `${3 + (i % 4) * 1.4}%`,
  animationDelay: `${(-i * 0.53).toFixed(2)}s`,
}))

export function LiquidProgressOrb({
  percent,
  done,
  total,
}: LiquidProgressOrbProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)))

  return (
    <div className="ov-orb-wrap">
      <div
        className="ov-orb"
        style={{ '--level': `${clamped}%` } as CSSProperties}
        role="img"
        aria-label={`Tiến độ hoàn thành ${clamped}% (${done}/${total} bài)`}
        data-empty={clamped === 0 ? 'true' : undefined}
        data-full={clamped === 100 ? 'true' : undefined}
      >
        <div className="ov-orb-sea" aria-hidden="true">
          <svg
            className="ov-orb-wave"
            viewBox="0 0 400 40"
            preserveAspectRatio="none"
          >
            <path d="M0 20 Q50 0 100 20 T200 20 T300 20 T400 20 V42 H0 Z" />
          </svg>
          <svg
            className="ov-orb-wave"
            viewBox="0 0 400 40"
            preserveAspectRatio="none"
          >
            <path d="M0 20 Q50 0 100 20 T200 20 T300 20 T400 20 V42 H0 Z" />
          </svg>
          <div className="ov-orb-bubbles">
            {ORB_BUBBLES.map((style, idx) => (
              <i key={idx} className="ov-orb-bubble" style={style} />
            ))}
          </div>
        </div>
        <div className="ov-orb-label">
          <strong>
            <AnimatedNumber value={clamped} />
            <small>%</small>
          </strong>
          <span>
            {done}/{total} bài
          </span>
        </div>
      </div>
    </div>
  )
}

export interface DifficultyDonutCardProps {
  theme: Theme
  exercises: ExerciseItem[]
  isDone: (item: ExerciseItem) => boolean
}

const DIFFICULTY_CONFIG: Array<{
  key: ExerciseDifficulty
  label: string
  color: string
  trackDark: string
  trackLight: string
}> = [
  {
    key: 'Dễ',
    label: 'Dễ',
    color: '#10b981',
    trackDark: 'rgb(16 185 129 / 22%)',
    trackLight: 'rgb(16 185 129 / 16%)',
  },
  {
    key: 'Trung bình',
    label: 'Trung bình',
    color: '#f59e0b',
    trackDark: 'rgb(245 158 11 / 22%)',
    trackLight: 'rgb(245 158 11 / 18%)',
  },
  {
    key: 'Khó',
    label: 'Khó',
    color: '#f43f5e',
    trackDark: 'rgb(244 63 94 / 22%)',
    trackLight: 'rgb(244 63 94 / 16%)',
  },
]

interface DonutDatum {
  name: string
  total: number
  done: number
  color: string
  percent: number
}

interface CustomTooltipProps {
  active?: boolean
  payload?: Array<{
    name?: string
    value?: number
    payload?: DonutDatum
  }>
}

function DonutTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload?.length) return null
  const datum = payload[0]?.payload
  if (!datum) return null
  return (
    <div className="ov-tooltip">
      <strong>{datum.name}</strong>
      <div>
        Đã làm: <b>{datum.done}</b> / {datum.total} ({datum.percent}%)
      </div>
    </div>
  )
}

export function DifficultyDonutCard({
  theme,
  exercises,
  isDone,
}: DifficultyDonutCardProps) {
  const stats = useMemo<DonutDatum[]>(() => {
    return DIFFICULTY_CONFIG.map((cfg) => {
      const items = exercises.filter((ex) => ex.difficulty === cfg.key)
      const done = items.filter((ex) => isDone(ex)).length
      const total = items.length
      return {
        name: cfg.label,
        total,
        done,
        color: cfg.color,
        percent: total > 0 ? Math.round((done / total) * 100) : 0,
      }
    })
  }, [exercises, isDone])

  const chartData = useMemo(() => {
    const hasDone = stats.some((s) => s.done > 0)
    if (hasDone) {
      return stats.filter((s) => s.done > 0).map((s) => ({ ...s, value: s.done }))
    }
    return stats
      .filter((s) => s.total > 0)
      .map((s) => ({
        ...s,
        value: s.total,
        color: theme === 'dark' ? 'rgb(148 163 184 / 24%)' : 'rgb(100 116 139 / 20%)',
      }))
  }, [stats, theme])

  const totalDone = stats.reduce((acc, s) => acc + s.done, 0)
  const totalAll = stats.reduce((acc, s) => acc + s.total, 0)

  return (
    <section className="ov-card" aria-label="Phân bổ theo độ khó">
      <GlassOptic tone={theme} blur={20} />
      <header className="ov-card-head">
        <div>
          <h3>
            <PieChartIcon size={16} aria-hidden="true" />
            <span>Theo độ khó</span>
          </h3>
          <p>
            Đã hoàn thành {totalDone}/{totalAll} bài
          </p>
        </div>
      </header>

      {exercises.length === 0 ? (
        <div className="ov-empty-state" role="status">
          <PieChartIcon size={22} aria-hidden="true" />
          <p>Chưa có bài tập nào để phân bổ theo độ khó.</p>
        </div>
      ) : (
        <div className="ov-donut-layout">
          <div className="ov-chart-box" style={{ height: 176 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={44}
                  outerRadius={66}
                  paddingAngle={chartData.length > 1 ? 3 : 0}
                  stroke="none"
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip content={<DonutTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <ul className="ov-donut-legend">
            {stats.map((item) => (
              <li key={item.name}>
                <span
                  aria-hidden="true"
                  style={{
                    display: 'inline-block',
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: item.color,
                    flexShrink: 0,
                  }}
                />
                <span>{item.name}</span>
                <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {item.done}/{item.total}
                </strong>
                <small style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {item.percent}%
                </small>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

export interface ActivityRhythmCardProps {
  theme: Theme
  dailyActivity: DailyActivityPoint[]
  streak: StreakSummary
  id?: string
  highlighted?: boolean
}

interface ActivityTooltipProps {
  active?: boolean
  payload?: Array<{
    payload?: DailyActivityPoint
  }>
}

function ActivityTooltip({ active, payload }: ActivityTooltipProps) {
  if (!active || !payload?.length) return null
  const pt = payload[0]?.payload
  if (!pt) return null
  return (
    <div className="ov-tooltip">
      <strong>Ngày {pt.label}</strong>
      <div>
        Bài đã làm: <b>{pt.doneCount}</b>
      </div>
      <div>
        Lời giải: <b>{pt.docCount}</b>
      </div>
    </div>
  )
}

function heatLevel(total: number): 0 | 1 | 2 | 3 | 4 {
  if (total <= 0) return 0
  if (total === 1) return 1
  if (total <= 3) return 2
  if (total <= 5) return 3
  return 4
}

export function ActivityRhythmCard({
  theme,
  dailyActivity,
  streak,
  id,
  highlighted = false,
}: ActivityRhythmCardProps) {
  const gradId = useId().replace(/[^a-z0-9]/gi, '')
  const recent14 = useMemo(() => dailyActivity.slice(-14), [dailyActivity])
  const last28 = useMemo(() => dailyActivity.slice(-28), [dailyActivity])
  const activeColor = theme === 'dark' ? '#38bdf8' : '#0284c7'
  const gridStroke =
    theme === 'dark' ? 'rgb(148 163 184 / 14%)' : 'rgb(15 23 42 / 9%)'
  const tickColor =
    theme === 'dark' ? 'rgb(203 213 225 / 72%)' : 'rgb(51 65 85 / 78%)'

  return (
    <section
      id={id}
      className={`ov-card ov-card--wide${highlighted ? ' ov-card--highlight' : ''}`}
      aria-label="Nhịp học tập 14 và 28 ngày"
    >
      <GlassOptic tone={theme} blur={20} />
      <header className="ov-card-head">
        <div>
          <h3>
            <TrendingUp size={16} aria-hidden="true" />
            <span>Nhịp học tập 14 ngày gần nhất</span>
          </h3>
          <p>
            Tổng hợp bài hoàn thành và lời giải đã lưu mỗi ngày
          </p>
        </div>
        <div
          className={`ov-streak-badge${streak.current > 0 ? ' ov-streak-badge--active' : ''}`}
          title={`Chuỗi dài nhất: ${streak.longest} ngày`}
        >
          <Flame size={14} aria-hidden="true" />
          <span>{streak.current} ngày</span>
        </div>
      </header>

      {dailyActivity.length === 0 ? (
        <div className="ov-empty-state" role="status">
          <TrendingUp size={22} aria-hidden="true" />
          <p>Chưa có dữ liệu hoạt động trong 14 ngày gần nhất.</p>
        </div>
      ) : (
        <>
          <div className="ov-chart-box" style={{ height: 150 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={recent14}
                margin={{ top: 10, right: 12, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient id={`ovArea-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={activeColor} stopOpacity={0.38} />
                    <stop offset="100%" stopColor={activeColor} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ActivityTooltip />} />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Hoạt động"
                  stroke={activeColor}
                  strokeWidth={2.2}
                  fill={`url(#ovArea-${gradId})`}
                  activeDot={{ r: 5, strokeWidth: 0, fill: activeColor }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <details style={{ marginTop: 10, fontSize: 12 }}>
            <summary style={{ cursor: 'pointer', opacity: 0.8 }}>
              Xem bảng số liệu 14 ngày
            </summary>
            <div style={{ overflowX: 'auto', marginTop: 8 }}>
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <thead>
                  <tr style={{ textAlign: 'left', opacity: 0.78 }}>
                    <th style={{ padding: '4px 8px' }}>Ngày</th>
                    <th style={{ padding: '4px 8px' }}>Bài đã làm</th>
                    <th style={{ padding: '4px 8px' }}>Lời giải</th>
                    <th style={{ padding: '4px 8px' }}>Tổng</th>
                  </tr>
                </thead>
                <tbody>
                  {recent14.map((day) => (
                    <tr key={day.date} style={{ borderTop: `1px solid ${gridStroke}` }}>
                      <td style={{ padding: '4px 8px' }}>{day.label}</td>
                      <td style={{ padding: '4px 8px' }}>{day.doneCount}</td>
                      <td style={{ padding: '4px 8px' }}>{day.docCount}</td>
                      <td style={{ padding: '4px 8px', fontWeight: 600 }}>{day.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>

          <div className="ov-heatmap-wrap">
            <span className="ov-heatmap-label">28 ngày gần nhất</span>
            <div className="ov-heatmap" role="list" aria-label="Bản đồ nhiệt 28 ngày">
              {last28.map((day) => {
                const level = heatLevel(day.total)
                return (
                  <span
                    key={day.date}
                    role="listitem"
                    className={`ov-heat-cell ov-heat-cell--${level}`}
                    title={`${day.label} (${day.date}): ${day.doneCount} bài làm, ${day.docCount} lời giải`}
                    aria-label={`${day.label}: ${day.total} hoạt động`}
                  />
                )
              })}
            </div>
            <div
              className="ov-heatmap-legend"
              aria-label="Chú thích mức độ hoạt động"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                opacity: 0.76,
                marginTop: 6,
              }}
            >
              <span>Ít</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span
                  key={lvl}
                  className={`ov-heat-cell ov-heat-cell--${lvl}`}
                  style={{ width: 10, height: 10, display: 'inline-block' }}
                  aria-hidden="true"
                />
              ))}
              <span>Nhiều</span>
            </div>
          </div>
        </>
      )}
    </section>
  )
}

export interface TopicProgressCardProps {
  theme: Theme
  exercises: ExerciseItem[]
  isDone: (item: ExerciseItem) => boolean
  onSelectTopic: (topic: string) => void
}

export function TopicProgressCard({
  theme,
  exercises,
  isDone,
  onSelectTopic,
}: TopicProgressCardProps) {
  const isReducedMotion = useReducedMotion()

  const topics = useMemo(() => {
    const map = new Map<string, { topic: string; done: number; total: number }>()
    for (const ex of exercises) {
      const key = ex.topic.trim() || 'Khác'
      const current = map.get(key) ?? { topic: key, done: 0, total: 0 }
      current.total += 1
      if (isDone(ex)) current.done += 1
      map.set(key, current)
    }
    return Array.from(map.values()).sort((a, b) =>
      a.topic.localeCompare(b.topic, 'vi', { numeric: true }),
    )
  }, [exercises, isDone])

  return (
    <section className="ov-card" aria-label="Tiến độ theo chủ đề">
      <GlassOptic tone={theme} blur={20} />
      <header className="ov-card-head">
        <div>
          <h3>
            <Layers size={16} aria-hidden="true" />
            <span>Tiến độ theo chủ đề</span>
          </h3>
          <p>{topics.length} chủ đề · bấm để lọc danh sách bài tập</p>
        </div>
      </header>

      <div className="ov-topic-list">
        {topics.map((item) => {
          const percent =
            item.total > 0 ? Math.round((item.done / item.total) * 100) : 0
          return (
            <button
              key={item.topic}
              type="button"
              className="ov-topic-row"
              onClick={() => onSelectTopic(item.topic)}
            >
              <div className="ov-topic-head">
                <span>{item.topic}</span>
                <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {item.done}/{item.total}
                </strong>
              </div>
              <div className="ov-topic-bar">
                <motion.span
                  className="ov-topic-fill"
                  initial={isReducedMotion ? { width: `${percent}%` } : { width: 0 }}
                  animate={{ width: `${percent}%` }}
                  transition={{
                    duration: isReducedMotion ? 0 : 0.65,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}

export interface DocStatusCardProps {
  theme: Theme
  docBreakdown: DocBreakdownSummary
  onOpenDocByCode: (code: string) => void
}

export function DocStatusCard({
  theme,
  docBreakdown,
  onOpenDocByCode,
}: DocStatusCardProps) {
  const isReducedMotion = useReducedMotion()
  const totalDocs =
    docBreakdown.draft +
    docBreakdown.submitted +
    docBreakdown.approved +
    docBreakdown.needsRevision

  const rows = [
    { label: 'Đã duyệt', count: docBreakdown.approved, color: '#10b981' },
    { label: 'Chờ duyệt', count: docBreakdown.submitted, color: '#38bdf8' },
    { label: 'Cần sửa', count: docBreakdown.needsRevision, color: '#f43f5e' },
    { label: 'Nháp', count: docBreakdown.draft, color: '#94a3b8' },
  ]

  return (
    <section className="ov-card" aria-label="Trạng thái lời giải">
      <GlassOptic tone={theme} blur={20} />
      <header className="ov-card-head">
        <div>
          <h3>
            <FileCheck2 size={16} aria-hidden="true" />
            <span>Trạng thái lời giải</span>
          </h3>
          <p>{totalDocs} tài liệu đã ghi</p>
        </div>
      </header>

      <div className="ov-doc-bars">
        {rows.map((row) => {
          const pct = totalDocs > 0 ? Math.round((row.count / totalDocs) * 100) : 0
          return (
            <div key={row.label} className="ov-doc-bar-row">
              <span>{row.label}</span>
              <div className="ov-doc-track">
                <motion.span
                  className="ov-doc-fill"
                  style={{ background: row.color }}
                  initial={isReducedMotion ? { width: `${pct}%` } : { width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{
                    duration: isReducedMotion ? 0 : 0.6,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              </div>
              <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                {row.count}
              </strong>
            </div>
          )
        })}
      </div>

      {docBreakdown.needsRevisionItems.length > 0 && (
        <div className="ov-revision-list">
          {docBreakdown.needsRevisionItems.map((item) => {
            const parsed = parseTeacherFeedback(item.teacherFeedback)
            const summary = parsed.general.trim()
              ? parsed.general.trim()
              : parsed.comments.length > 0
                ? `Có ${parsed.comments.length} nhận xét theo đoạn cần xem lại.`
                : ''
            return (
              <div key={item.id} className="ov-revision-alert" role="note">
                <div className="ov-revision-alert-head">
                  <AlertTriangle size={14} aria-hidden="true" />
                  <strong>
                    {item.exerciseCode} · {item.exerciseTitle}
                  </strong>
                </div>
                {summary && <p>{summary}</p>}
                <button
                  type="button"
                  className="button button--secondary"
                  onClick={() => onOpenDocByCode(item.exerciseCode)}
                >
                  <span>Sửa ngay</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
