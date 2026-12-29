import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Compass,
  Sparkles,
  TrendingDown,
} from 'lucide-react'
import type {
  LearningProfile,
  LearningSeverity,
} from '../../test-generator/shared/src/learning-profile'

const severityMeta: Record<
  LearningSeverity,
  { label: string; className: string }
> = {
  low: { label: 'Cần theo dõi', className: 'lp-severity--low' },
  medium: { label: 'Lặp lại', className: 'lp-severity--medium' },
  high: { label: 'Trọng tâm', className: 'lp-severity--high' },
}

function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

export function LearningProfileContent({
  profile,
  loading,
  error,
  emptyHint = 'Chưa có dữ liệu phân tích. Khi học sinh bấm "Tìm lỗi", AI sẽ tự động ghi nhận điểm yếu và lộ trình khắc phục tại đây.',
  headingTag = 'h4',
}: {
  profile: LearningProfile | null
  loading: boolean
  error: string | null
  emptyHint?: string
  headingTag?: 'h3' | 'h4'
}) {
  const SectionHeading = headingTag
  if (loading) {
    return (
      <div className="lp-state" role="status">
        <Sparkles size={18} aria-hidden="true" />
        <span>Đang tải phân tích học tập…</span>
      </div>
    )
  }

  if (error) {
    return (
      <p className="auth-error" role="alert">
        {error}
      </p>
    )
  }

  if (!profile || profile.analysisCount === 0) {
    return (
      <div className="lp-empty">
        <Sparkles size={22} aria-hidden="true" />
        <p>{emptyHint}</p>
      </div>
    )
  }

  return (
    <div className="lp-body">
      <div className="lp-meta">
        <span>
          <Sparkles size={13} aria-hidden="true" />
          <strong>{profile.analysisCount}</strong> lượt đã phân tích
        </span>
        <span>
          <Clock size={13} aria-hidden="true" />
          Cập nhật {formatDateTime(profile.updatedAt)}
        </span>
      </div>

      <section className="lp-section">
        <SectionHeading className="lp-section-title">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>Điểm yếu AI ghi nhận</span>
        </SectionHeading>
        {profile.weaknesses.length === 0 ? (
          <div className="lp-all-clear">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>
              Chưa ghi nhận điểm yếu nổi bật nào sau {profile.analysisCount} lượt
              phân tích.
            </span>
          </div>
        ) : (
          <ul className="lp-weakness-list">
            {profile.weaknesses.map((item, index) => {
              const sev = severityMeta[item.severity] ?? severityMeta.low
              return (
                <li
                  key={`${item.kind}-${index}`}
                  className="lp-weakness-item"
                >
                  <div className="lp-weakness-head">
                    <span className="lp-kind-badge">{item.kind}</span>
                    <div className="lp-weakness-tags">
                      {item.improving && (
                        <span className="lp-improving-badge">
                          <TrendingDown size={12} aria-hidden="true" />
                          Đang cải thiện
                        </span>
                      )}
                      <span className={`lp-severity-badge ${sev.className}`}>
                        {sev.label}
                      </span>
                      <span className="lp-count-badge">{item.count} lần</span>
                    </div>
                  </div>
                  <p className="lp-weakness-desc">{item.description}</p>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {profile.improvementPlan.length > 0 && (
        <section className="lp-section">
          <SectionHeading className="lp-section-title">
            <Compass size={15} aria-hidden="true" />
            <span>Lộ trình khắc phục</span>
          </SectionHeading>
          <ol className="lp-plan-list">
            {profile.improvementPlan.map((step, index) => (
              <li key={`${step.title}-${index}`} className="lp-plan-item">
                <span className="lp-plan-index" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="lp-plan-copy">
                  <div className="lp-plan-head">
                    <strong>{step.title}</strong>
                    <span className="lp-kind-badge lp-kind-badge--subtle">
                      {step.relatedKind}
                    </span>
                  </div>
                  <p>{step.action}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}
