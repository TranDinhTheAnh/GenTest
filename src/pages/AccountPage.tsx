import { useEffect, useState, type FormEvent } from 'react'
import {
  CheckCircle2,
  KeyRound,
  LogIn,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
} from 'lucide-react'
import { GlassOptic } from '../components/GlassOptic'
import { LearningProfileContent } from '../components/LearningProfileContent'
import {
  authService,
  isTeacher,
  roleLabel,
  type AuthUser,
  type LearningProfile,
  type UserRole,
} from '../services/authService'

type AccountTab = 'profile' | 'security' | 'members'

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'U'
  )
}

export default function AccountPage({
  user,
  theme,
  onUserChange,
  onOpenAuthModal,
}: {
  user: AuthUser | null
  theme: 'dark' | 'light'
  onUserChange: (user: AuthUser) => void
  onOpenAuthModal: () => void
}) {
  const [activeTab, setActiveTab] = useState<AccountTab>('profile')
  const [name, setName] = useState(user?.name ?? '')
  const [organization, setOrganization] = useState(user?.organization ?? '')
  const [profileMessage, setProfileMessage] = useState<string | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [savingProfile, setSavingProfile] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [securityMessage, setSecurityMessage] = useState<string | null>(null)
  const [securityError, setSecurityError] = useState<string | null>(null)
  const [savingPassword, setSavingPassword] = useState(false)

  const [members, setMembers] = useState<AuthUser[]>([])
  const [loadingMembers, setLoadingMembers] = useState(false)
  const [membersError, setMembersError] = useState<string | null>(null)
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null)

  const [learningProfile, setLearningProfile] =
    useState<LearningProfile | null>(null)
  const [loadingLearningProfile, setLoadingLearningProfile] = useState(false)
  const [learningProfileError, setLearningProfileError] = useState<
    string | null
  >(null)

  const teacher = isTeacher(user)
  const userId = user?.id ?? null
  const userKey = `${userId ?? ''}\0${user?.name ?? ''}\0${user?.organization ?? ''}`
  const [prevUserKey, setPrevUserKey] = useState(userKey)
  if (userKey !== prevUserKey) {
    setPrevUserKey(userKey)
    setName(user?.name ?? '')
    setOrganization(user?.organization ?? '')
  }

  const learningProfileKey =
    userId && !teacher && activeTab === 'profile' ? userId : null
  const [prevLearningProfileKey, setPrevLearningProfileKey] = useState<string | null>(null)
  if (learningProfileKey !== prevLearningProfileKey) {
    setPrevLearningProfileKey(learningProfileKey)
    if (learningProfileKey) {
      setLoadingLearningProfile(true)
      setLearningProfileError(null)
    }
  }

  useEffect(() => {
    if (!learningProfileKey) return
    let active = true
    authService
      .getMyLearningProfile()
      .then((profile) => {
        if (active) setLearningProfile(profile)
      })
      .catch((err) => {
        if (active) {
          setLearningProfileError(
            err instanceof Error
              ? err.message
              : 'Không thể tải phân tích học tập.',
          )
        }
      })
      .finally(() => {
        if (active) setLoadingLearningProfile(false)
      })
    return () => {
      active = false
    }
  }, [learningProfileKey])

  const membersKey = userId && teacher && activeTab === 'members' ? userId : null
  const [prevMembersKey, setPrevMembersKey] = useState<string | null>(null)
  if (membersKey !== prevMembersKey) {
    setPrevMembersKey(membersKey)
    if (membersKey) {
      setLoadingMembers(true)
      setMembersError(null)
    }
  }

  useEffect(() => {
    if (!membersKey) return
    let active = true
    authService
      .listUsers()
      .then((list) => {
        if (active) setMembers(list)
      })
      .catch((err) => {
        if (active) {
          setMembersError(
            err instanceof Error ? err.message : 'Không thể tải danh sách thành viên.',
          )
        }
      })
      .finally(() => {
        if (active) setLoadingMembers(false)
      })
    return () => {
      active = false
    }
  }, [membersKey])

  if (!user) {
    return (
      <section className="account-glass-page">
        <div className="account-glass-card account-glass-empty">
          <GlassOptic tone={theme} blur={20} liquid />
          <UserRound size={28} aria-hidden="true" />
          <h1>Bạn chưa đăng nhập</h1>
          <p>
            Khách vẫn có thể sử dụng đầy đủ các công cụ Giải bài, Tìm lỗi và Mô phỏng 3D.
            Đăng nhập để quản lý hồ sơ và vai trò của bạn.
          </p>
          <button
            type="button"
            className="button button--primary"
            onClick={onOpenAuthModal}
          >
            <LogIn size={16} aria-hidden="true" />
            <span>Đăng nhập / Đăng ký</span>
          </button>
        </div>
      </section>
    )
  }

  const profileDirty =
    name.trim() !== user.name || organization.trim() !== user.organization

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault()
    setProfileError(null)
    setProfileMessage(null)
    setSavingProfile(true)
    try {
      const updated = await authService.updateProfile({ name, organization })
      onUserChange(updated)
      setProfileMessage('Đã lưu thông tin hồ sơ.')
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Không thể lưu hồ sơ.',
      )
    } finally {
      setSavingProfile(false)
    }
  }

  const handleChangePassword = async (event: FormEvent) => {
    event.preventDefault()
    setSecurityError(null)
    setSecurityMessage(null)
    if (newPassword !== confirmPassword) {
      setSecurityError('Mật khẩu xác nhận không khớp.')
      return
    }
    setSavingPassword(true)
    try {
      await authService.changePassword({ currentPassword, newPassword })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setSecurityMessage('Đã đổi mật khẩu thành công.')
    } catch (err) {
      setSecurityError(
        err instanceof Error ? err.message : 'Không thể đổi mật khẩu.',
      )
    } finally {
      setSavingPassword(false)
    }
  }

  const handleToggleRole = async (member: AuthUser) => {
    const nextRole: UserRole = member.role === 'teacher' ? 'student' : 'teacher'
    setUpdatingRoleId(member.id)
    setMembersError(null)
    try {
      const updated = await authService.updateUserRole(member.id, nextRole)
      setMembers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
    } catch (err) {
      setMembersError(
        err instanceof Error ? err.message : 'Không thể cập nhật vai trò.',
      )
    } finally {
      setUpdatingRoleId(null)
    }
  }

  return (
    <section className="account-glass-page" aria-labelledby="account-page-title">
      <header className="page-heading">
        <div>
          <h1 id="account-page-title">Tài khoản</h1>
          <p className="page-description">
            Quản lý hồ sơ cá nhân, mật khẩu và phân quyền trong không gian làm việc.
          </p>
        </div>
        <span className={`role-badge role-badge--${user.role}`}>
          <ShieldCheck size={14} aria-hidden="true" />
          <span>{roleLabel(user.role)}</span>
        </span>
      </header>

      <div className="account-glass-layout">
        <nav className="account-glass-tabs" aria-label="Mục tài khoản">
          <button
            type="button"
            className={
              activeTab === 'profile'
                ? 'account-glass-tab account-glass-tab--active'
                : 'account-glass-tab'
            }
            onClick={() => setActiveTab('profile')}
          >
            <UserRound size={17} aria-hidden="true" />
            <span>Hồ sơ</span>
          </button>
          <button
            type="button"
            className={
              activeTab === 'security'
                ? 'account-glass-tab account-glass-tab--active'
                : 'account-glass-tab'
            }
            onClick={() => setActiveTab('security')}
          >
            <KeyRound size={17} aria-hidden="true" />
            <span>Bảo mật</span>
          </button>
          {teacher && (
            <button
              type="button"
              className={
                activeTab === 'members'
                  ? 'account-glass-tab account-glass-tab--active'
                  : 'account-glass-tab'
              }
              onClick={() => setActiveTab('members')}
            >
              <Users size={17} aria-hidden="true" />
              <span>Thành viên</span>
            </button>
          )}
        </nav>

        <div className="account-glass-content">
          {activeTab === 'profile' && (
            <>
              <form className="account-glass-card" onSubmit={handleSaveProfile}>
              <GlassOptic tone={theme} blur={20} />
              <div className="account-glass-identity">
                <span className="account-glass-avatar" aria-hidden="true">
                  {getInitials(user.name)}
                </span>
                <div>
                  <h2>{user.name}</h2>
                  <p>{user.email}</p>
                </div>
              </div>

              <div className="account-glass-grid">
                <label className="auth-field">
                  <span>Họ và tên</span>
                  <div className="auth-input-wrap">
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={name}
                      onChange={(event) => {
                        setName(event.target.value)
                        setProfileMessage(null)
                      }}
                    />
                  </div>
                </label>

                <label className="auth-field">
                  <span>Email (chỉ đọc)</span>
                  <div className="auth-input-wrap">
                    <input type="email" value={user.email} disabled />
                  </div>
                </label>

                <label className="auth-field account-glass-field--wide">
                  <span>Lớp / Trường / Tổ chức</span>
                  <div className="auth-input-wrap">
                    <input
                      type="text"
                      maxLength={160}
                      placeholder="Ví dụ: Lớp 11 Chuyên Tin"
                      value={organization}
                      onChange={(event) => {
                        setOrganization(event.target.value)
                        setProfileMessage(null)
                      }}
                    />
                  </div>
                </label>
              </div>

              <div className="account-glass-permission-note">
                <ShieldCheck size={16} aria-hidden="true" />
                <span>
                  {teacher
                    ? 'Quyền Giáo viên: toàn quyền sử dụng công cụ, quản lý vai trò thành viên và thêm/xóa mục Bài tập.'
                    : 'Quyền Học sinh: toàn quyền sử dụng các công cụ. Riêng mục Bài tập (sắp ra mắt) chỉ Giáo viên được thêm hoặc xóa.'}
                </span>
              </div>

              {profileError && (
                <p className="auth-error" role="alert">
                  {profileError}
                </p>
              )}
              {profileMessage && (
                <p className="auth-success" role="status">
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>{profileMessage}</span>
                </p>
              )}

              <footer className="account-glass-actions">
                <button
                  type="button"
                  className="button button--secondary"
                  disabled={!profileDirty || savingProfile}
                  onClick={() => {
                    setName(user.name)
                    setOrganization(user.organization)
                    setProfileError(null)
                    setProfileMessage(null)
                  }}
                >
                  Hủy thay đổi
                </button>
                <button
                  type="submit"
                  className="button button--primary"
                  disabled={!profileDirty || savingProfile}
                >
                  {savingProfile ? 'Đang lưu…' : 'Lưu thay đổi'}
                </button>
              </footer>
              </form>

              {!teacher && (
                <section
                  className="account-glass-card lp-account-card"
                  aria-labelledby="lp-account-title"
                >
                  <GlassOptic tone={theme} blur={20} />
                  <div className="account-glass-section-head">
                    <h2 id="lp-account-title" className="lp-account-heading">
                      <Sparkles size={18} aria-hidden="true" />
                      <span>Hồ sơ học tập (AI)</span>
                    </h2>
                    <p>
                      AI tự động tổng hợp điểm yếu và lộ trình khắc phục sau mỗi
                      lần bạn bấm Tìm lỗi.
                    </p>
                  </div>
                  <LearningProfileContent
                    profile={learningProfile}
                    loading={loadingLearningProfile}
                    error={learningProfileError}
                    emptyHint='Chưa có dữ liệu phân tích. Hãy thử bấm "Tìm lỗi" ở trang Tìm lỗi để AI tự động xây dựng lộ trình khắc phục cho bạn.'
                  />
                </section>
              )}
            </>
          )}

          {activeTab === 'security' && (
            <form className="account-glass-card" onSubmit={handleChangePassword}>
              <GlassOptic tone={theme} blur={20} />
              <div className="account-glass-section-head">
                <h2>Đổi mật khẩu</h2>
                <p>Sử dụng mật khẩu tối thiểu 8 ký tự để bảo vệ tài khoản.</p>
              </div>

              <div className="account-glass-grid">
                <label className="auth-field account-glass-field--wide">
                  <span>Mật khẩu hiện tại</span>
                  <div className="auth-input-wrap">
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(event) => setCurrentPassword(event.target.value)}
                    />
                  </div>
                </label>
                <label className="auth-field">
                  <span>Mật khẩu mới</span>
                  <div className="auth-input-wrap">
                    <input
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                    />
                  </div>
                </label>
                <label className="auth-field">
                  <span>Xác nhận mật khẩu mới</span>
                  <div className="auth-input-wrap">
                    <input
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                    />
                  </div>
                </label>
              </div>

              {securityError && (
                <p className="auth-error" role="alert">
                  {securityError}
                </p>
              )}
              {securityMessage && (
                <p className="auth-success" role="status">
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>{securityMessage}</span>
                </p>
              )}

              <footer className="account-glass-actions">
                <button
                  type="submit"
                  className="button button--primary"
                  disabled={savingPassword}
                >
                  {savingPassword ? 'Đang cập nhật…' : 'Cập nhật mật khẩu'}
                </button>
              </footer>
            </form>
          )}

          {teacher && activeTab === 'members' && (
            <section className="account-glass-card">
              <GlassOptic tone={theme} blur={20} />
              <div className="account-glass-section-head">
                <h2>Quản lý thành viên</h2>
                <p>Chỉ Giáo viên mới có thể cấp hoặc thu hồi quyền Giáo viên.</p>
              </div>

              {membersError && (
                <p className="auth-error" role="alert">
                  {membersError}
                </p>
              )}

              {loadingMembers ? (
                <p className="account-glass-muted">Đang tải danh sách thành viên…</p>
              ) : (
                <ul className="account-members-list">
                  {members.map((member) => {
                    const isSelf = member.id === user.id
                    return (
                      <li key={member.id} className="account-member-row">
                        <span className="account-member-avatar" aria-hidden="true">
                          {getInitials(member.name)}
                        </span>
                        <div className="account-member-info">
                          <strong>
                            {member.name}
                            {isSelf && <span className="account-member-self"> (Bạn)</span>}
                          </strong>
                          <span>{member.email}</span>
                        </div>
                        <span className={`role-badge role-badge--${member.role}`}>
                          {roleLabel(member.role)}
                        </span>
                        <button
                          type="button"
                          className="button button--secondary account-role-btn"
                          disabled={isSelf || updatingRoleId === member.id}
                          onClick={() => handleToggleRole(member)}
                        >
                          {updatingRoleId === member.id
                            ? 'Đang cập nhật…'
                            : member.role === 'teacher'
                              ? 'Chuyển về Học sinh'
                              : 'Cấp quyền Giáo viên'}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </section>
  )
}
