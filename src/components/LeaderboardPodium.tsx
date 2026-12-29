import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, CheckCircle2, Crown, Sparkles, Trophy } from 'lucide-react'
import { GlassOptic } from './GlassOptic'
import { AnimatedNumber } from './OverviewCharts'
import type { LeaderboardEntry } from '../services/exerciseService'

type LeaderboardPodiumProps = {
  theme: 'dark' | 'light'
  entries: LeaderboardEntry[]
  signedIn: boolean
  onOpenAuthModal: () => void
}

function initials(name: string): string {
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

const PODIUM_ORDER = [2, 1, 3] as const
const PODIUM_HEIGHT: Record<number, number> = { 1: 86, 2: 64, 3: 48 }

export function LeaderboardPodium({
  theme,
  entries,
  signedIn,
  onOpenAuthModal,
}: LeaderboardPodiumProps) {
  const reduced = useReducedMotion()
  const top = PODIUM_ORDER.map((rank) => entries.find((e) => e.rank === rank))
  const rest = entries.filter((e) => e.rank > 3)
  const maxScore = Math.max(1, ...entries.map((e) => e.score))

  return (
    <section className="ov-card ov-lb-card" aria-label="Bảng xếp hạng lớp">
      <GlassOptic tone={theme} blur={22} liquid />
      <span className="ov-lb-spark ov-lb-spark--a" aria-hidden="true" />
      <span className="ov-lb-spark ov-lb-spark--b" aria-hidden="true" />
      <span className="ov-lb-spark ov-lb-spark--c" aria-hidden="true" />

      <header className="ov-card-head">
        <div>
          <h2>
            <Trophy size={17} className="ov-lb-trophy" aria-hidden="true" /> Bảng xếp hạng lớp
          </h2>
          <p>Điểm = bài đã làm × 10 + lời giải đã duyệt × 15</p>
        </div>
        <span className="ov-lb-live">
          <Sparkles size={12} aria-hidden="true" /> Cập nhật trực tiếp
        </span>
      </header>

      {!signedIn ? (
        <div className="ov-lb-guest">
          <p>Đăng nhập để xem thứ hạng của bạn trong lớp.</p>
          <button type="button" className="button button--primary" onClick={onOpenAuthModal}>
            <span>Đăng nhập ngay</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      ) : entries.length === 0 ? (
        <p className="ov-empty-text">Chưa có dữ liệu xếp hạng.</p>
      ) : (
        <div className={`ov-lb-layout${rest.length === 0 ? ' ov-lb-layout--solo' : ''}`}>
          <div className="ov-podium" role="list">
            {top.map((entry, idx) => {
              const rank = PODIUM_ORDER[idx]
              if (!entry) {
                return <div key={rank} className="ov-podium-slot ov-podium-slot--empty" />
              }
              return (
                <div
                  key={rank}
                  role="listitem"
                  className={`ov-podium-slot ov-podium-slot--${rank}${entry.isCurrentUser ? ' ov-podium-slot--me' : ''}`}
                >
                  {rank === 1 && (
                    <Crown size={20} className="ov-podium-crown" aria-hidden="true" />
                  )}
                  <span className="ov-podium-avatar" aria-hidden="true">
                    {initials(entry.name)}
                  </span>
                  <strong className="ov-podium-name" title={entry.name}>
                    {entry.name}
                    {entry.isCurrentUser ? ' (Bạn)' : ''}
                  </strong>
                  <span className="ov-podium-level">{entry.level}</span>
                  <motion.div
                    className="ov-podium-block"
                    initial={reduced ? false : { height: 0 }}
                    animate={{ height: PODIUM_HEIGHT[rank] }}
                    transition={{
                      duration: reduced ? 0.1 : 0.7,
                      delay: reduced ? 0 : (4 - rank) * 0.12,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  >
                    <span className="ov-podium-rank">{rank}</span>
                    <span className="ov-podium-score">
                      <AnimatedNumber value={entry.score} />đ
                    </span>
                  </motion.div>
                </div>
              )
            })}
          </div>

          {rest.length > 0 && (
            <ol className="ov-lb-list ov-lb-list--compact" start={4}>
              {rest.map((entry, i) => (
                <motion.li
                  key={`${entry.rank}-${entry.name}`}
                  className={`ov-lb-row${entry.isCurrentUser ? ' ov-lb-row--me' : ''}`}
                  initial={reduced ? false : { opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3, delay: reduced ? 0 : 0.35 + i * 0.06 }}
                >
                  <span className="ov-lb-rank">{entry.rank}</span>
                  <span className="ov-lb-avatar" aria-hidden="true">
                    {initials(entry.name)}
                  </span>
                  <div className="ov-lb-info">
                    <strong>
                      {entry.name}
                      {entry.isCurrentUser ? ' (Bạn)' : ''}
                    </strong>
                    <span className="ov-lb-meter" aria-hidden="true">
                      <i style={{ width: `${Math.round((entry.score / maxScore) * 100)}%` }} />
                    </span>
                  </div>
                  <span className="ov-lb-score">
                    <CheckCircle2 size={12} aria-hidden="true" /> {entry.doneCount} bài · {entry.score}đ
                  </span>
                </motion.li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  )
}
