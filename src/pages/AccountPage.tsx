import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  CheckCircle2,
  KeyRound,
  LogIn,
  RefreshCw,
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
  isActive = true,
  impersonator = null,
  onUserChange,
  onOpenAuthModal,
}: {
  user: AuthUser | null
  theme: 'dark' | 'light'
  isActive?: boolean
  impersonator?: { id?: string; name?: string; email?: string } | null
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
  const [updatingRoleIds, setUpdatingRoleIds] = useState<Set<string>>(() => new Set())

  const [learningProfile, setLearningProfile] =
    useState<LearningProfile | null>(null)
  const [loadingLearningProfile, setLoadingLearningProfile] = useState(false)
  const [learningProfileError, setLearningProfileError] = useState<
    string | null
  >(null)

  const teacher = isTeacher(user)
  const userId = user?.id ?? null
  const currentUserIdRef = useRef<string | null>(userId)
  const learningReqIdRef = useRef(0)
  const membersReqIdRef = useRef(0)
  const prevIsActiveRef = useRef(isActive)

  useEffect(() => {
    currentUserIdRef.current = userId
  }, [userId])

  const [prevUserId, setPrevUserId] = useState<string | null>(userId)
  if (userId !== prevUserId) {
    setPrevUserId(userId)
    setActiveTab('profile')
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setProfileMessage(null)
    setProfileError(null)
    setSavingProfile(false)
    setSecurityMessage(null)
    setSecurityError(null)
    setSavingPassword(false)
    setMembers([])
    setLoadingMembers(false)
    setMembersError(null)
    setUpdatingRoleIds(new Set())
    setLearningProfile(null)
    setLoadingLearningProfile(false)
    setLearningProfileError(null)
  }

  if (!teacher && activeTab === 'members') {
    setActiveTab('profile')
  }

  const userKey = `${userId ?? ''}\0${user?.name ?? ''}\0${user?.organization ?? ''}`
  const [prevUserKey, setPrevUserKey] = useState(userKey)
  if (userKey !== prevUserKey) {
    setPrevUserKey(userKey)
    setName(user?.name ?? '')
    setOrganization(user?.organization ?? '')
  }

  const fetchLearningProfile = useCallback(async () => {
    const reqId = ++learningReqIdRef.current
    setLoadingLearningProfile(true)
    setLearningProfileError(null)
    try {
      const profile = await authService.getMyLearningProfile()
      if (reqId !== learningReqIdRef.current) return
      setLearningProfile(profile)
    } catch (err) {
      if (reqId !== learningReqIdRef.current) return
      setLearningProfileError(
        err instanceof Error
          ? err.message
          : 'Không thể tải phân tích học tập.',
      )
    } finally {
      if (reqId === learningReqIdRef.current) {
        setLoadingLearningProfile(false)
      }
    }
  }, [])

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
    const reqId = ++learningReqIdRef.current
    authService
      .getMyLearningProfile()
      .then((profile) => {
        if (reqId === learningReqIdRef.current) setLearningProfile(profile)
      })
      .catch((err) => {
        if (reqId === learningReqIdRef.current) {
          setLearningProfileError(
            err instanceof Error
              ? err.message
              : 'Không thể tải phân tích học tập.',
          )
        }
      })
      .finally(() => {
        if (reqId === learningReqIdRef.current) setLoadingLearningProfile(false)
      })
    return () => {
      if (learningReqIdRef.current === reqId) learningReqIdRef.current += 1
    }
  }, [learningProfileKey])

  useEffect(() => {
    const wasActive = prevIsActiveRef.current
    prevIsActiveRef.current = isActive
    if (!wasActive && isActive && learningProfileKey) {
      void fetchLearningProfile()
    }
  }, [isActive, learningProfileKey, fetchLearningProfile])

  const fetchMembers = useCallback(async () => {
    const reqId = ++membersReqIdRef.current
    setLoadingMembers(true)
    setMembersError(null)
    try {
      const list = await authService.listUsers()
      if (reqId !== membersReqIdRef.current) return
      setMembers(list)
    } catch (err) {
      if (reqId !== membersReqIdRef.current) return
      setMembersError(
        err instanceof Error ? err.message : 'Không thể tải danh sách thành viên.',
      )
    } finally {
      if (reqId === membersReqIdRef.current) setLoadingMembers(false)
    }
  }, [])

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
    const reqId = ++membersReqIdRef.current
    authService
      .listUsers()
      .then((list) => {
        if (reqId === membersReqIdRef.current) setMembers(list)
      })
      .catch((err) => {
        if (reqId === membersReqIdRef.current) {
          setMembersError(
            err instanceof Error ? err.message : 'Không thể tải danh sách thành viên.',
          )
        }
      })
      .finally(() => {
        if (reqId === membersReqIdRef.current) setLoadingMembers(false)
      })
    return () => {
      if (membersReqIdRef.current === reqId) membersReqIdRef.current += 1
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
    const trimmedName = name.trim()
    if (trimmedName.length < 2) {
      setProfileError('Họ và tên phải có ít nhất 2 ký tự.')
      return
    }
    const saveUserId = user.id
    setSavingProfile(true)
    try {
      const updated = await authService.updateProfile({
        name: trimmedName,
        organization: organization.trim(),
      })
      if (currentUserIdRef.current !== saveUserId) return
      onUserChange(updated)
      setProfileMessage('Đã lưu thông tin hồ sơ.')
    } catch (err) {
      if (currentUserIdRef.current !== saveUserId) return
      setProfileError(
        err instanceof Error ? err.message : 'Không thể lưu hồ sơ.',
      )
    } finally {
      if (currentUserIdRef.current === saveUserId) {
        setSavingProfile(false)
      }
    }
  }

  const handleChangePassword = async (event: FormEvent) => {
    event.preventDefault()
    if (impersonator) return
    setSecurityError(null)
    setSecurityMessage(null)
    if (newPassword !== confirmPassword) {
      setSecurityError('Mật khẩu xác nhận không khớp.')
      return
    }
    const saveUserId = user.id
    setSavingPassword(true)
    try {
      await authService.changePassword({ currentPassword, newPassword })
      if (currentUserIdRef.current !== saveUserId) return
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setSecurityMessage('Đã đổi mật khẩu thành công.')
    } catch (err) {
      if (currentUserIdRef.current !== saveUserId) return
      setSecurityError(
        err instanceof Error ? err.message : 'Không thể đổi mật khẩu.',
      )
    } finally {
      if (currentUserIdRef.current === saveUserId) {
        setSavingPassword(false)
      }
    }
  }

  const handleToggleRole = async (member: AuthUser) => {
    const nextRole: UserRole = member.role === 'teacher' ? 'student' : 'teacher'
    const actionLabel =
      nextRole === 'teacher'
        ? `Cấp quyền Giáo viên cho "${member.name}"?`
        : `Chuyển "${member.name}" về vai trò Học sinh?`
    if (!window.confirm(actionLabel)) return

    const requestUserId = user.id
    setUpdatingRoleIds((prev) => {
      const next = new Set(prev)
      next.add(member.id)
      return next
    })
    setMembersError(null)
    try {
      const updated = await authService.updateUserRole(member.id, nextRole)
      if (currentUserIdRef.current !== requestUserId) return
      setMembers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
    } catch (err) {
      if (currentUserIdRef.current !== requestUserId) return
      setMembersError(
        err instanceof Error ? err.message : 'Không thể cập nhật vai trò.',
      )
    } finally {
      if (currentUserIdRef.current === requestUserId) {
        setUpdatingRoleIds((prev) => {
          const next = new Set(prev)
          next.delete(member.id)
          return next
        })
      }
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
        <nav className="account-glass-tabs" role="tablist" aria-label="Mục tài khoản">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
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
            role="tab"
            aria-selected={activeTab === 'security'}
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
              role="tab"
              aria-selected={activeTab === 'members'}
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
                        setProfileError(null)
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
                        setProfileError(null)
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
                    : 'Quyền Học sinh: toàn quyền sử dụng các công cụ. Riêng mục Bài tập chỉ Giáo viên được thêm hoặc xóa.'}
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
                    headingTag="h3"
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

              {impersonator && (
                <div className="account-glass-permission-note" role="alert">
                  <ShieldCheck size={16} aria-hidden="true" />
                  <span>
                    Bạn đang đăng nhập dưới quyền học sinh
                    {impersonator.name ? ` (từ tài khoản Giáo viên ${impersonator.name})` : ''}.
                    Tính năng đổi mật khẩu tạm khóa trong phiên xem hộ.
                  </span>
                </div>
              )}

              <div className="account-glass-grid">
                <label className="auth-field account-glass-field--wide">
                  <span>Mật khẩu hiện tại</span>
                  <div className="auth-input-wrap">
                    <input
                      type="password"
                      required
                      maxLength={128}
                      disabled={Boolean(impersonator) || savingPassword}
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(event) => {
                        setCurrentPassword(event.target.value)
                        setSecurityError(null)
                        setSecurityMessage(null)
                      }}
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
                      maxLength={128}
                      disabled={Boolean(impersonator) || savingPassword}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(event) => {
                        setNewPassword(event.target.value)
                        setSecurityError(null)
                        setSecurityMessage(null)
                      }}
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
                      maxLength={128}
                      disabled={Boolean(impersonator) || savingPassword}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => {
                        setConfirmPassword(event.target.value)
                        setSecurityError(null)
                        setSecurityMessage(null)
                      }}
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
                  disabled={Boolean(impersonator) || savingPassword}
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
                <div className="auth-error" role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <span>{membersError}</span>
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={() => void fetchMembers()}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    <span>Thử lại</span>
                  </button>
                </div>
              )}

              {loadingMembers ? (
                <p className="account-glass-muted">Đang tải danh sách thành viên…</p>
              ) : members.length === 0 ? (
                <p className="account-glass-muted">
                  {membersError ? 'Không thể hiển thị danh sách thành viên.' : 'Chưa có thành viên nào.'}
                </p>
              ) : (
                <ul className="account-members-list">
                  {members.map((member) => {
                    const isSelf = member.id === user.id
                    const isUpdating = updatingRoleIds.has(member.id)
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
                          disabled={isSelf || isUpdating}
                          onClick={() => void handleToggleRole(member)}
                        >
                          {isUpdating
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
