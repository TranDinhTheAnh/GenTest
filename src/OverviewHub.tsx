import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  AlertCircle,
  Award,
  Calendar,
  CheckCircle2,
  Flame,
  GraduationCap,
  LogIn,
  RefreshCw,
  Sparkles,
  UserRound,
} from 'lucide-react'
import { GlassOptic } from './components/GlassOptic'
import {
  ActivityRhythmCard,
  AnimatedNumber,
  DifficultyDonutCard,
  LiquidProgressOrb,
} from './components/OverviewCharts'
import { LeaderboardPodium } from './components/LeaderboardPodium'
import { TeacherOverviewPanel } from './components/TeacherOverviewPanel'
import { isTeacher, type AuthUser } from './services/authService'
import type { ExercisesStatusFilter } from './lib/router'
import {
  exerciseService,
  getGuestDoneCodes,
  type DocBreakdownSummary,
  type ExerciseItem,
  type ExerciseOverviewStats,
} from './services/exerciseService'

type OverviewTargetPage = 'exercises' | 'solver' | 'review' | 'visualizer'
type TeacherViewMode = 'class' | 'student'

export interface OverviewHubProps {
  theme: 'dark' | 'light'
  today: string
  user: AuthUser | null
  isActive?: boolean
  switchingAccount?: boolean
  onImpersonateStudent?: (userId: string) => void
  onNavigate: (page: OverviewTargetPage) => void
  onOpenAuthModal: () => void
  onOpenExercisesWithFilter: (opts: {
    topic?: string
    tab?: 'list' | 'docs'
    status?: ExercisesStatusFilter
  }) => void
  onExerciseCountChange?: (count: number) => void
}

const EMPTY_DOC_BREAKDOWN: DocBreakdownSummary = {
  draft: 0,
  submitted: 0,
  approved: 0,
  needsRevision: 0,
  needsRevisionItems: [],
}

const EMPTY_STATS: ExerciseOverviewStats = {
  dailyActivity: [],
  streak: { current: 0, longest: 0, activeToday: false },
  docBreakdown: EMPTY_DOC_BREAKDOWN,
  leaderboard: [],
}

function getLevelInfo(doneCount: number): {
  label: string
  nextMin: number | null
  progressPct: number
  xp: number
} {
  if (doneCount < 5) {
    return {
      label: 'Khởi động',
      nextMin: 5,
      progressPct: Math.min(100, Math.round((doneCount / 5) * 100)),
      xp: doneCount * 10,
    }
  }
  if (doneCount < 20) {
    return {
      label: 'Luyện công',
      nextMin: 20,
      progressPct: Math.min(100, Math.round(((doneCount - 5) / 15) * 100)),
      xp: doneCount * 10,
    }
  }
  if (doneCount < 50) {
    return {
      label: 'Bứt tốc',
      nextMin: 50,
      progressPct: Math.min(100, Math.round(((doneCount - 20) / 30) * 100)),
      xp: doneCount * 10,
    }
  }
  if (doneCount < 100) {
    return {
      label: 'Cao thủ',
      nextMin: 100,
      progressPct: Math.min(100, Math.round(((doneCount - 50) / 50) * 100)),
      xp: doneCount * 10,
    }
  }
  return {
    label: 'Chinh phục',
    nextMin: null,
    progressPct: 100,
    xp: doneCount * 10,
  }
}

export default function OverviewHub({
  theme,
  today,
  user,
  isActive = true,
  switchingAccount = false,
  onImpersonateStudent,
  onNavigate,
  onOpenAuthModal,
  onOpenExercisesWithFilter,
  onExerciseCountChange,
}: OverviewHubProps) {
  const teacher = isTeacher(user)
  const isReducedMotion = useReducedMotion()
  const userId = user?.id ?? null

  const [exercises, setExercises] = useState<ExerciseItem[]>([])
  const [stats, setStats] = useState<ExerciseOverviewStats>(EMPTY_STATS)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [teacherView, setTeacherView] = useState<TeacherViewMode>('class')
  const [guestDoneCodes, setGuestDoneCodes] = useState<string[]>(() =>
    getGuestDoneCodes(),
  )
  const [highlightActivity, setHighlightActivity] = useState(false)
  const highlightTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current)
      }
    }
  }, [])

  const handleScrollToActivity = useCallback(() => {
    const el = document.getElementById('ov-activity-rhythm')
    if (el) {
      el.scrollIntoView({
        behavior: isReducedMotion ? 'auto' : 'smooth',
        block: 'center',
      })
    }
    setHighlightActivity(true)
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current)
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightActivity(false)
      highlightTimerRef.current = null
    }, 1400)
  }, [isReducedMotion])

  const requestIdRef = useRef(0)
  const prevIsActiveRef = useRef(isActive)

  const [prevUserId, setPrevUserId] = useState<string | null>(userId)
  if (userId !== prevUserId) {
    setPrevUserId(userId)
    setExercises([])
    setStats(EMPTY_STATS)
    setLoading(true)
    setError(null)
    setTeacherView('class')
    setGuestDoneCodes(userId ? [] : getGuestDoneCodes())
  }

  const loadData = useCallback(async () => {
    const reqId = ++requestIdRef.current
    setLoading(true)
    setError(null)
    try {
      const [listRes, statsRes] = await Promise.all([
        exerciseService.list(),
        exerciseService.getOverviewStats(),
      ])
      if (reqId !== requestIdRef.current) return
      setExercises(listRes.exercises)
      setStats(user ? statsRes : EMPTY_STATS)
      onExerciseCountChange?.(listRes.total)
      if (!user) {
        setGuestDoneCodes(getGuestDoneCodes())
      }
    } catch (err) {
      if (reqId !== requestIdRef.current) return
      setError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể tải dữ liệu tổng quan.',
      )
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false)
      }
    }
  }, [user, onExerciseCountChange])

  useEffect(() => {
    const reqId = ++requestIdRef.current
    const run = async () => {
      try {
        const [listRes, statsRes] = await Promise.all([
          exerciseService.list(),
          exerciseService.getOverviewStats(),
        ])
        if (reqId !== requestIdRef.current) return
        setExercises(listRes.exercises)
        setStats(user ? statsRes : EMPTY_STATS)
        setError(null)
        onExerciseCountChange?.(listRes.total)
        if (!user) {
          setGuestDoneCodes(getGuestDoneCodes())
        }
      } catch (err) {
        if (reqId !== requestIdRef.current) return
        setError(
          err instanceof Error && err.message.trim()
            ? err.message
            : 'Không thể tải dữ liệu tổng quan.',
        )
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false)
        }
      }
    }
    void run()
    return () => {
      if (requestIdRef.current === reqId) {
        requestIdRef.current += 1
      }
    }
  }, [user, onExerciseCountChange])

  useEffect(() => {
    const wasActive = prevIsActiveRef.current
    prevIsActiveRef.current = isActive
    if (!wasActive && isActive) {
      void loadData()
    }
  }, [isActive, loadData])

  const visibleStats = user ? stats : EMPTY_STATS

  const guestDoneSet = useMemo(() => new Set(guestDoneCodes), [guestDoneCodes])

  const isDone = useCallback(
    (item: ExerciseItem) => (user ? item.done : guestDoneSet.has(item.code)),
    [user, guestDoneSet],
  )

  const totalExercises = exercises.length
  const doneCount = useMemo(
    () => exercises.reduce((acc, item) => acc + (isDone(item) ? 1 : 0), 0),
    [exercises, isDone],
  )
  const overallPercent =
    totalExercises > 0 ? Math.round((doneCount / totalExercises) * 100) : 0

  const levelInfo = useMemo(() => getLevelInfo(doneCount), [doneCount])

  const pendingOrRevisionCount =
    visibleStats.docBreakdown.submitted + visibleStats.docBreakdown.needsRevision

  const effectiveMode: TeacherViewMode =
    teacher && teacherView === 'class' ? 'class' : 'student'

  const greetingName = user ? user.name : 'bạn'

  return (
    <section className="ov-page" aria-label="Tổng quan học tập">
      {/* Hero Banner */}
      <header className="ov-hero">
        <GlassOptic tone={theme} blur={22} liquid />
        <div className="ov-hero-main">
          <div className="ov-hero-eyebrow">
            <span className="ov-hero-date">
              <Calendar size={13} aria-hidden="true" />
              <span>{today}</span>
            </span>
            {user && (
              <span
                className={`ov-hero-role${teacher ? ' ov-hero-role--teacher' : ' ov-hero-role--student'}`}
              >
                {teacher ? (
                  <GraduationCap size={13} aria-hidden="true" />
                ) : (
                  <UserRound size={13} aria-hidden="true" />
                )}
                <span>{teacher ? 'Giáo viên' : 'Học sinh'}</span>
              </span>
            )}
          </div>
          <h1 className="ov-hero-greeting">Chào {greetingName}</h1>
          <p className="ov-hero-sub">
            {effectiveMode === 'class'
              ? 'Theo dõi tiến độ cả lớp, nhịp học 14 ngày và bài nộp cần chấm ngay hôm nay.'
              : 'Theo dõi nhịp học mỗi ngày, giữ chuỗi Streak và chinh phục các chủ đề luyện thi.'}
          </p>
        </div>

        <div className="ov-hero-right">
          {teacher && (
            <div className="ov-role-switch" role="tablist" aria-label="Góc nhìn tổng quan">
              <button
                type="button"
                role="tab"
                aria-selected={teacherView === 'class'}
                className={`ov-role-btn${teacherView === 'class' ? ' ov-role-btn--active' : ''}`}
                onClick={() => setTeacherView('class')}
              >
                <GraduationCap size={15} aria-hidden="true" />
                <span>Tổng quan lớp</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={teacherView === 'student'}
                className={`ov-role-btn${teacherView === 'student' ? ' ov-role-btn--active' : ''}`}
                onClick={() => setTeacherView('student')}
              >
                <UserRound size={15} aria-hidden="true" />
                <span>Góc nhìn Học sinh</span>
              </button>
            </div>
          )}

          {effectiveMode === 'student' && (
            <>
              <div
                className={`ov-streak-badge${visibleStats.streak.current > 0 ? ' ov-streak-badge--active' : ''}`}
                title={`Chuỗi dài nhất: ${visibleStats.streak.longest} ngày`}
              >
                <Flame size={16} aria-hidden="true" />
                <span>
                  <AnimatedNumber value={visibleStats.streak.current} /> ngày streak
                </span>
              </div>
              {!user && (
                <p
                  className="ov-guest-note"
                  style={{ margin: 0, fontSize: 12, opacity: 0.78 }}
                >
                  Đăng nhập để kích hoạt theo dõi nhịp học hằng ngày &amp; chuỗi Streak.
                </p>
              )}

              <div className="ov-level-card">
                <div className="ov-level-head">
                  <span className="ov-level-label">
                    <Sparkles size={13} aria-hidden="true" />
                    <span>{levelInfo.label}</span>
                  </span>
                  <span className="ov-level-xp">{levelInfo.xp} XP</span>
                </div>
                <div
                  className="ov-xp-bar"
                  role="progressbar"
                  aria-valuenow={levelInfo.progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <motion.div
                    className="ov-xp-fill"
                    initial={false}
                    animate={{ width: `${levelInfo.progressPct}%` }}
                    transition={{ duration: isReducedMotion ? 0.1 : 0.6, ease: 'easeOut' }}
                  />
                </div>
                <span className="ov-level-next">
                  {levelInfo.nextMin !== null
                    ? `Còn ${levelInfo.nextMin - doneCount} bài để lên cấp tiếp`
                    : 'Đã đạt cấp độ tối đa!'}
                </span>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Guest Sync Banner */}
      {!user && (
        <div className="ov-guest-banner">
          <GlassOptic tone={theme} blur={16} />
          <div className="ov-guest-copy">
            <strong>Đăng nhập để đồng bộ tiến độ, giữ Streak &amp; lên Bảng xếp hạng</strong>
            <span>Hiện tại các bài đánh dấu được lưu tạm trên trình duyệt này.</span>
          </div>
          <button
            type="button"
            className="button button--primary"
            onClick={onOpenAuthModal}
          >
            <LogIn size={15} aria-hidden="true" />
            <span>Đăng nhập</span>
          </button>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="exercises-alert exercises-alert--error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="exercises-alert-dismiss"
            onClick={() => void loadData()}
          >
            Thử lại
          </button>
        </div>
      )}

      {loading && exercises.length === 0 ? (
        <div className="ov-card ov-empty-card">
          <GlassOptic tone={theme} blur={18} />
          <RefreshCw size={22} className="exercises-spin" aria-hidden="true" />
          <p>Đang tải dữ liệu tổng quan…</p>
        </div>
      ) : effectiveMode === 'class' ? (
        visibleStats.classOverview ? (
          <TeacherOverviewPanel
            theme={theme}
            classOverview={visibleStats.classOverview}
            totalExercises={totalExercises}
            switchingAccount={switchingAccount}
            onImpersonateStudent={onImpersonateStudent}
            onOpenPendingDocs={() => onOpenExercisesWithFilter({ tab: 'docs' })}
          />
        ) : (
          <div className="ov-card ov-empty-card" role="status">
            <GlassOptic tone={theme} blur={18} />
            <AlertCircle size={22} aria-hidden="true" />
            <p>
              {error
                ? 'Không thể tải dữ liệu tổng quan lớp. Vui lòng thử lại.'
                : 'Chưa có dữ liệu tổng quan lớp để hiển thị.'}
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="button button--primary"
                onClick={() => void loadData()}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Thử lại</span>
              </button>
              <button
                type="button"
                className="button button--secondary"
                onClick={() => setTeacherView('student')}
              >
                <span>Xem góc nhìn Học sinh</span>
              </button>
            </div>
          </div>
        )
      ) : (
        <>
          <LeaderboardPodium
            theme={theme}
            entries={visibleStats.leaderboard}
            signedIn={Boolean(user)}
            onOpenAuthModal={onOpenAuthModal}
          />

          {/* 4 KPI Cards */}
          <div className="ov-kpi-grid">
            <button
              type="button"
              className="ov-kpi-card ov-kpi-card--interactive"
              onClick={() => onOpenExercisesWithFilter({ tab: 'list', status: 'done' })}
              aria-label={`Xem ${doneCount} bài đã hoàn thành`}
            >
              <GlassOptic tone={theme} blur={18} />
              <span className="ov-kpi-icon ov-kpi-icon--blue" aria-hidden="true">
                <CheckCircle2 size={18} />
              </span>
              <strong className="ov-kpi-value">
                <AnimatedNumber value={doneCount} />
              </strong>
              <span className="ov-kpi-label">Đã hoàn thành / {totalExercises} bài</span>
            </button>

            <button
              type="button"
              className="ov-kpi-card ov-kpi-card--interactive"
              onClick={() =>
                onOpenExercisesWithFilter({ tab: 'list', status: 'doc_approved' })
              }
              aria-label={`Xem ${visibleStats.docBreakdown.approved} lời giải đã duyệt`}
            >
              <GlassOptic tone={theme} blur={18} />
              <span className="ov-kpi-icon ov-kpi-icon--green" aria-hidden="true">
                <Award size={18} />
              </span>
              <strong className="ov-kpi-value">
                <AnimatedNumber value={visibleStats.docBreakdown.approved} />
              </strong>
              <span className="ov-kpi-label">Lời giải đã duyệt</span>
            </button>

            <button
              type="button"
              className="ov-kpi-card ov-kpi-card--interactive"
              onClick={() =>
                onOpenExercisesWithFilter({ tab: 'list', status: 'doc_pending' })
              }
              aria-label={`Xem ${pendingOrRevisionCount} lời giải chờ duyệt hoặc cần sửa`}
            >
              <GlassOptic tone={theme} blur={18} />
              <span className="ov-kpi-icon ov-kpi-icon--amber" aria-hidden="true">
                <AlertCircle size={18} />
              </span>
              <strong className="ov-kpi-value">
                <AnimatedNumber value={pendingOrRevisionCount} />
              </strong>
              <span className="ov-kpi-label">Chờ duyệt / Cần sửa</span>
            </button>

            <button
              type="button"
              className="ov-kpi-card ov-kpi-card--interactive"
              onClick={handleScrollToActivity}
              aria-label={`Xem nhịp học tập 14 ngày (chuỗi ${visibleStats.streak.current} ngày, kỷ lục ${visibleStats.streak.longest})`}
            >
              <GlassOptic tone={theme} blur={18} />
              <span className="ov-kpi-icon ov-kpi-icon--rose" aria-hidden="true">
                <Flame size={18} />
              </span>
              <strong className="ov-kpi-value">
                <AnimatedNumber value={visibleStats.streak.current} />
              </strong>
              <span className="ov-kpi-label">
                Chuỗi ngày học (kỷ lục {visibleStats.streak.longest})
              </span>
            </button>
          </div>

          {/* Charts Grid */}
          <div className="ov-charts-grid">
            <article className="ov-card">
              <GlassOptic tone={theme} blur={20} liquid />
              <div className="ov-card-head">
                <div>
                  <h2>Tiến độ tổng thể</h2>
                  <p>Tỷ lệ bài đã hoàn thành trong kho luyện thi</p>
                </div>
                <button
                  type="button"
                  className="exercises-inline-link"
                  onClick={() => onNavigate('exercises')}
                >
                  Xem tất cả
                </button>
              </div>
              <LiquidProgressOrb
                percent={overallPercent}
                done={doneCount}
                total={totalExercises}
              />
            </article>

            <DifficultyDonutCard
              theme={theme}
              exercises={exercises}
              isDone={isDone}
            />

            <ActivityRhythmCard
              id="ov-activity-rhythm"
              highlighted={highlightActivity}
              theme={theme}
              dailyActivity={visibleStats.dailyActivity}
              streak={visibleStats.streak}
            />

          </div>

        </>
      )}
    </section>
  )
}
