import { ArrowRight, Trophy } from 'lucide-react'
import { GlassOptic } from './GlassOptic'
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

export function LeaderboardPodium({
  theme,
  entries,
  signedIn,
  onOpenAuthModal,
}: LeaderboardPodiumProps) {
  return (
    <section className="ov-card ov-lb-card" aria-label="Bảng xếp hạng lớp">
      <GlassOptic tone={theme} blur={22} />

      <header className="ov-card-head ov-lb-head">
        <h2>
          <Trophy size={18} className="ov-lb-trophy" aria-hidden="true" /> Bảng xếp hạng lớp
        </h2>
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
        <div className="ov-lb-table-wrap">
          <table className="ov-lb-table">
            <thead>
              <tr>
                <th scope="col" className="ov-lb-th-rank">
                  Hạng
                </th>
                <th scope="col" className="ov-lb-th-student">
                  Học sinh
                </th>
                <th scope="col" className="ov-lb-th-score">
                  Tổng điểm
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const rankClass =
                  entry.rank >= 1 && entry.rank <= 3
                    ? `ov-lb-rank ov-lb-medal--${entry.rank}`
                    : 'ov-lb-rank ov-lb-rank--plain'
                return (
                  <tr
                    key={`${entry.rank}-${entry.name}`}
                    className={`ov-lb-tr${entry.isCurrentUser ? ' ov-lb-tr--me' : ''}`}
                  >
                    <td className="ov-lb-td-rank">
                      <span className={rankClass}>{entry.rank}</span>
                    </td>
                    <td className="ov-lb-td-student">
                      <div className="ov-lb-student">
                        <span className="ov-lb-avatar ov-lb-avatar--table" aria-hidden="true">
                          {initials(entry.name)}
                        </span>
                        <strong className="ov-lb-name" title={entry.name}>
                          {entry.name}
                        </strong>
                        {entry.isCurrentUser && (
                          <span className="ov-lb-me-badge">Bạn</span>
                        )}
                      </div>
                    </td>
                    <td className="ov-lb-td-score">
                      <span className="ov-lb-table-score">{entry.score}đ</span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
