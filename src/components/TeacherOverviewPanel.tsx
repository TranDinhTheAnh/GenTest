import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  LogIn,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { GlassOptic } from './GlassOptic'
import { StudentLearningProfileModal } from './StudentLearningProfileModal'
import type { TeacherClassOverview } from '../services/exerciseService'

export interface TeacherOverviewPanelProps {
  theme: 'dark' | 'light'
  classOverview: TeacherClassOverview
  totalExercises: number
  switchingAccount?: boolean
  onImpersonateStudent?: (userId: string) => void
  onOpenPendingDocs: () => void
}

function AnimatedNumber({
  value,
  suffix = '',
  decimals = 0,
}: {
  value: number
  suffix?: string
  decimals?: number
}) {
  const prefersReducedMotion = useReducedMotion()
  const [display, setDisplay] = useState(value)
  const previousRef = useRef(value)

  useEffect(() => {
    const target = Number.isFinite(value) ? value : 0
    const start = previousRef.current
    if (prefersReducedMotion || start === target) {
      previousRef.current = target
      setDisplay(target)
      return
    }

    let rafId = 0
    const duration = 620
    const startTime = performance.now()

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      const next = start + (target - start) * eased
      setDisplay(next)
      if (progress < 1) {
        rafId = requestAnimationFrame(tick)
      } else {
        previousRef.current = target
        setDisplay(target)
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
      previousRef.current = target
    }
  }, [value, prefersReducedMotion])

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString('vi-VN')

  return (
    <span style={{ fontVariantNumeric: 'tabular-nums' }}>
      {formatted}
      {suffix}
    </span>
  )
}

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'HS'
  )
}

function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  }).format(date)
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
}

function shortStudentName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length <= 2) return name.trim()
  return parts.slice(-2).join(' ')
}

export function TeacherOverviewPanel({
  theme,
  classOverview,
  totalExercises,
  switchingAccount = false,
  onImpersonateStudent,
  onOpenPendingDocs,
}: TeacherOverviewPanelProps) {
  const gradientId = `ov-class-area-${useId().replace(/[^a-z0-9]/gi, '')}`
  const isDark = theme === 'dark'
  const [studentQuery, setStudentQuery] = useState('')
  const [selectedProfileStudent, setSelectedProfileStudent] = useState<{
    userId: string
    name: string
  } | null>(null)
  const canImpersonate = Boolean(onImpersonateStudent)

  const gridStroke = isDark ? 'rgb(148 163 184 / 16%)' : 'rgb(15 23 42 / 10%)'
  const axisTickColor = isDark ? '#94a3b8' : '#475569'
  const doneBarColor = isDark ? '#38bdf8' : '#0284c7'
  const approvedBarColor = isDark ? '#34d399' : '#059669'
  const areaStrokeColor = isDark ? '#60a5fa' : '#2563eb'

  const studentChartData = useMemo(
    () =>
      classOverview.students.slice(0, 12).map((s) => ({
        userId: s.userId,
        name: shortStudentName(s.name),
        fullName: s.name,
        doneCount: s.doneCount,
        approvedDocs: s.approvedDocs,
      })),
    [classOverview.students],
  )

  const filteredStudents = useMemo(() => {
    const query = normalizeSearchText(studentQuery.trim())
    if (!query) return classOverview.students
    return classOverview.students.filter((student) =>
      normalizeSearchText(student.name).includes(query),
    )
  }, [classOverview.students, studentQuery])

  const handleBarClick = (barData: unknown) => {
    if (!onImpersonateStudent || switchingAccount) return
    const payload = (
      barData as { payload?: { userId?: string; fullName?: string } } | null
    )?.payload
    const targetId = payload?.userId
    if (typeof targetId === 'string' && targetId.trim()) {
      const label = payload?.fullName?.trim() || 'học sinh này'
      if (
        !window.confirm(
          `Đăng nhập vào tài khoản học sinh "${label}" để xem tổng quan?`,
        )
      ) {
        return
      }
      onImpersonateStudent(targetId)
    }
  }

  const dailyData = useMemo(
    () => classOverview.classDailyActivity.slice(-14),
    [classOverview.classDailyActivity],
  )

  const avgDecimals = Number.isInteger(classOverview.avgDoneCount) ? 0 : 1

  return (
    <div className="ov-teacher-section">
      <div className="ov-kpi-grid">
        <div className="ov-kpi-card">
          <GlassOptic tone={theme} blur={20} />
          <span className="ov-kpi-icon" aria-hidden="true">
            <Users size={18} />
          </span>
          <div className="ov-kpi-copy">
            <div className="ov-kpi-value">
              <AnimatedNumber value={classOverview.totalStudents} />
            </div>
            <div className="ov-kpi-label">Học sinh</div>
          </div>
        </div>

        <div className="ov-kpi-card">
          <GlassOptic tone={theme} blur={20} />
          <span className="ov-kpi-icon" aria-hidden="true">
            <Target size={18} />
          </span>
          <div className="ov-kpi-copy">
            <div className="ov-kpi-value">
              <AnimatedNumber
                value={classOverview.avgDoneCount}
                decimals={avgDecimals}
              />
              {totalExercises > 0 && (
                <span className="ov-kpi-sub"> / {totalExercises}</span>
              )}
            </div>
            <div className="ov-kpi-label">TB hoàn thành</div>
          </div>
        </div>

        <button
          type="button"
          className="ov-kpi-card ov-kpi-card--interactive"
          onClick={onOpenPendingDocs}
          aria-label={`Mở danh sách ${classOverview.pendingReviewCount} bài nộp chờ duyệt`}
        >
          <GlassOptic tone={theme} blur={20} />
          <span className="ov-kpi-icon" aria-hidden="true">
            <ClipboardCheck size={18} />
          </span>
          <div className="ov-kpi-copy">
            <div className="ov-kpi-value">
              <AnimatedNumber value={classOverview.pendingReviewCount} />
            </div>
            <div className="ov-kpi-label">Chờ duyệt</div>
          </div>
        </button>

        <div className="ov-kpi-card">
          <GlassOptic tone={theme} blur={20} />
          <span className="ov-kpi-icon" aria-hidden="true">
            <Activity size={18} />
          </span>
          <div className="ov-kpi-copy">
            <div className="ov-kpi-value">
              <AnimatedNumber value={classOverview.activeLast7Days} />
            </div>
            <div className="ov-kpi-label">Hoạt động 7 ngày</div>
          </div>
        </div>
      </div>

      <div className="ov-teacher-grid">
        <div className="ov-card">
          <GlassOptic tone={theme} blur={20} />
          <div className="ov-card-head">
            <div>
              <h3>So sánh tiến độ học sinh</h3>
              <p>
                {classOverview.students.length > 12 ? 'Top 12 học sinh · ' : ''}
                {canImpersonate
                  ? 'Bài đã làm và lời giải đã duyệt · bấm vào cột để đăng nhập nhanh'
                  : 'Bài đã làm và lời giải đã duyệt'}
              </p>
            </div>
            <BarChart3 size={18} aria-hidden="true" />
          </div>

          {studentChartData.length === 0 ? (
            <div className="ov-empty-state">
              <Users size={22} aria-hidden="true" />
              <p>Chưa có dữ liệu học sinh để hiển thị.</p>
            </div>
          ) : (
            <div className="ov-chart-box" style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart
                  data={studentChartData}
                  margin={{ top: 8, right: 8, left: -16, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={gridStroke}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: axisTickColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: axisTickColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{
                      fill: isDark
                        ? 'rgb(148 163 184 / 8%)'
                        : 'rgb(15 23 42 / 5%)',
                    }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null
                      const row = payload[0]?.payload as {
                        fullName: string
                        doneCount: number
                        approvedDocs: number
                      }
                      return (
                        <div className="ov-tooltip">
                          <strong>{row.fullName}</strong>
                          <div>Bài đã làm: {row.doneCount}</div>
                          <div>Lời giải đã duyệt: {row.approvedDocs}</div>
                          {canImpersonate && (
                            <div className="ov-tooltip-hint">
                              Bấm vào cột để đăng nhập nhanh
                            </div>
                          )}
                        </div>
                      )
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: 12, color: axisTickColor }}
                  />
                  <Bar
                    dataKey="doneCount"
                    name="Bài đã làm"
                    fill={doneBarColor}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                    cursor={canImpersonate ? 'pointer' : undefined}
                    onClick={handleBarClick}
                  />
                  <Bar
                    dataKey="approvedDocs"
                    name="Lời giải đã duyệt"
                    fill={approvedBarColor}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                    cursor={canImpersonate ? 'pointer' : undefined}
                    onClick={handleBarClick}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="ov-card">
          <GlassOptic tone={theme} blur={20} />
          <div className="ov-card-head">
            <div>
              <h3>Nhịp học cả lớp (14 ngày)</h3>
              <p>Tổng lượt hoàn thành và cập nhật lời giải</p>
            </div>
            <TrendingUp size={18} aria-hidden="true" />
          </div>

          {dailyData.length === 0 ? (
            <div className="ov-empty-state" role="status">
              <TrendingUp size={22} aria-hidden="true" />
              <p>Chưa có dữ liệu nhịp học cả lớp trong 14 ngày gần nhất.</p>
            </div>
          ) : (
            <div className="ov-chart-box" style={{ width: '100%', height: 260 }}>
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart
                  data={dailyData}
                  margin={{ top: 8, right: 8, left: -16, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor={areaStrokeColor}
                        stopOpacity={isDark ? 0.42 : 0.32}
                      />
                      <stop
                        offset="100%"
                        stopColor={areaStrokeColor}
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={gridStroke}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisTickColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: axisTickColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null
                      const point = payload[0]?.payload as {
                        date: string
                        label: string
                        doneCount: number
                        docCount: number
                        total: number
                      }
                      return (
                        <div className="ov-tooltip">
                          <strong>Ngày {point.label}</strong>
                          <div>Tổng hoạt động: {point.total}</div>
                          <div>Bài đã làm: {point.doneCount}</div>
                          <div>Cập nhật lời giải: {point.docCount}</div>
                        </div>
                      )
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    name="Tổng hoạt động"
                    stroke={areaStrokeColor}
                    strokeWidth={2.2}
                    fill={`url(#${gradientId})`}
                    activeDot={{ r: 5, strokeWidth: 0 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="ov-card">
        <GlassOptic tone={theme} blur={20} />
        <div className="ov-card-head ov-card-head--wrap">
          <div>
            <h3>Học sinh trong lớp</h3>
            <p>
              {classOverview.students.length > 0
                ? `${classOverview.students.length} học sinh · bấm "Đăng nhập" để xem tổng quan dưới tài khoản học sinh.`
                : 'Chưa có học sinh nào trong lớp.'}
            </p>
          </div>
          {classOverview.students.length > 0 && (
            <label className="ov-student-search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                value={studentQuery}
                onChange={(event) => setStudentQuery(event.target.value)}
                placeholder="Tìm tên học sinh…"
                aria-label="Tìm kiếm học sinh trong lớp"
              />
            </label>
          )}
        </div>

        {filteredStudents.length === 0 ? (
          <div className="ov-empty-state">
            <Users size={22} aria-hidden="true" />
            <p>
              {classOverview.students.length === 0
                ? 'Chưa có dữ liệu học sinh để hiển thị.'
                : 'Không tìm thấy học sinh phù hợp.'}
            </p>
          </div>
        ) : (
          <div className="ov-student-list">
            {filteredStudents.map((student) => (
              <div key={student.userId} className="ov-student-row">
                <div className="ov-lb-avatar" aria-hidden="true">
                  {getInitials(student.name)}
                </div>
                <div className="ov-lb-info">
                  <strong>{student.name}</strong>
                  <span>
                    Đã làm {student.doneCount}
                    {totalExercises > 0 ? `/${totalExercises}` : ''} bài ·{' '}
                    {student.approvedDocs} lời giải đã duyệt
                    {student.submittedDocs > 0
                      ? ` · ${student.submittedDocs} chờ duyệt`
                      : ''}
                    {student.needsRevisionDocs > 0
                      ? ` · ${student.needsRevisionDocs} cần sửa`
                      : ''}
                  </span>
                </div>
                <div className="ov-student-actions">
                  <span className="ov-student-score">{student.score} điểm</span>
                  <button
                    type="button"
                    className="button button--secondary ov-student-login-btn"
                    onClick={() =>
                      setSelectedProfileStudent({
                        userId: student.userId,
                        name: student.name,
                      })
                    }
                    aria-label={`Xem hồ sơ cá nhân của học sinh ${student.name}`}
                  >
                    <Sparkles size={14} aria-hidden="true" />
                    <span>Hồ sơ cá nhân</span>
                  </button>
                  {onImpersonateStudent && (
                    <button
                      type="button"
                      className="button button--secondary ov-student-login-btn"
                      onClick={() => onImpersonateStudent(student.userId)}
                      disabled={switchingAccount}
                      aria-label={`Đăng nhập tài khoản học sinh ${student.name}`}
                    >
                      <LogIn size={14} aria-hidden="true" />
                      <span>Đăng nhập</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="ov-card">
        <GlassOptic tone={theme} blur={20} />
        <div className="ov-card-head">
          <div>
            <h3>Bài nộp chờ duyệt mới nhất</h3>
            <p>
              {classOverview.pendingReviewCount > 0
                ? `Hiện có ${classOverview.pendingReviewCount} bài làm đang chờ Giáo viên nhận xét.`
                : 'Tất cả bài nộp đã được xử lý.'}
            </p>
          </div>
          {classOverview.pendingReviewCount > 0 && (
            <button
              type="button"
              className="button button--secondary"
              onClick={onOpenPendingDocs}
            >
              <span>Xem tất cả</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
        </div>

        {classOverview.recentPendingDocs.length === 0 ? (
          <div className="ov-empty-state">
            <CheckCircle2 size={22} aria-hidden="true" />
            <p>Không có bài làm nào đang chờ duyệt.</p>
          </div>
        ) : (
          <div className="ov-pending-list">
            {classOverview.recentPendingDocs.map((item) => (
              <div key={item.id} className="ov-pending-item">
                <div className="ov-lb-avatar" aria-hidden="true">
                  {getInitials(item.userName)}
                </div>
                <div className="ov-lb-info">
                  <strong>{item.exerciseTitle}</strong>
                  <span>
                    {item.userName} · <Clock size={12} aria-hidden="true" />{' '}
                    {formatDateTime(item.updatedAt)}
                  </span>
                </div>
                <button
                  type="button"
                  className="button button--primary"
                  onClick={onOpenPendingDocs}
                >
                  <span>Chấm ngay</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedProfileStudent && (
        <StudentLearningProfileModal
          theme={theme}
          student={selectedProfileStudent}
          onClose={() => setSelectedProfileStudent(null)}
        />
      )}
    </div>
  )
}

export default TeacherOverviewPanel
