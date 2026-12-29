import assert from 'node:assert/strict'
import test from 'node:test'
import { createApp } from '../src/app.js'
import type { ProjectRepository } from '../src/models/project-repository.js'
import { createInMemoryUserRepository } from '../src/services/auth-service.js'

function createStubProjectRepository(): ProjectRepository {
  return {
    async list() {
      return []
    },
    async findById() {
      return null
    },
    async create() {
      throw new Error('not implemented')
    },
    async update() {
      return null
    },
    async delete() {
      return false
    },
  }
}

function extractCookie(setCookie: string | string[] | undefined): string {
  const first = Array.isArray(setCookie) ? setCookie[0] : setCookie
  assert.ok(first, 'expected Set-Cookie header')
  assert.match(first, /HttpOnly/i)
  return first.split(';')[0]
}

test('auth flow: register creates student, login/me/logout, profile & password, teacher RBAC', async () => {
  const app = await createApp({
    projectRepository: createStubProjectRepository(),
    userRepository: createInMemoryUserRepository(),
    logger: false,
  })

  try {
    // 1. Register public user -> always student
    const regRes = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Nguyễn Văn A',
        email: 'student1@testgen.local',
        password: 'Password123!',
        role: 'teacher', // must be ignored!
      },
    })
    assert.equal(regRes.statusCode, 201)
    const regBody = regRes.json()
    assert.equal(regBody.data.user.role, 'student')
    assert.equal(regBody.data.user.email, 'student1@testgen.local')
    assert.equal('passwordHash' in regBody.data.user, false)
    const studentCookie = extractCookie(regRes.headers['set-cookie'])

    // 2. GET /api/auth/me with student cookie
    const meRes = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: studentCookie },
    })
    assert.equal(meRes.statusCode, 200)
    assert.equal(meRes.json().data.user.role, 'student')

    // 3. Student is forbidden from /api/auth/users
    const forbiddenList = await app.inject({
      method: 'GET',
      url: '/api/auth/users',
      headers: { cookie: studentCookie },
    })
    assert.equal(forbiddenList.statusCode, 403)
    assert.equal(forbiddenList.json().error.code, 'TEACHER_REQUIRED')

    // 4. Student cannot change roles
    const forbiddenRole = await app.inject({
      method: 'PATCH',
      url: `/api/auth/users/${regBody.data.user.id}/role`,
      headers: { cookie: studentCookie },
      payload: { role: 'teacher' },
    })
    assert.equal(forbiddenRole.statusCode, 403)

    // 5. Update profile
    const profileRes = await app.inject({
      method: 'PATCH',
      url: '/api/auth/profile',
      headers: { cookie: studentCookie },
      payload: { name: 'Nguyễn Văn A (Đã sửa)', organization: 'Lớp 11A1' },
    })
    assert.equal(profileRes.statusCode, 200)
    assert.equal(profileRes.json().data.user.name, 'Nguyễn Văn A (Đã sửa)')
    assert.equal(profileRes.json().data.user.organization, 'Lớp 11A1')

    // 6. Change password
    const chgRes = await app.inject({
      method: 'POST',
      url: '/api/auth/change-password',
      headers: { cookie: studentCookie },
      payload: {
        currentPassword: 'Password123!',
        newPassword: 'NewPassword456!',
      },
    })
    assert.equal(chgRes.statusCode, 200)

    const oldLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'student1@testgen.local', password: 'Password123!' },
    })
    assert.equal(oldLogin.statusCode, 401)

    const newLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'student1@testgen.local', password: 'NewPassword456!' },
    })
    assert.equal(newLogin.statusCode, 200)
    const freshStudentCookie = extractCookie(newLogin.headers['set-cookie'])

    // 7. Logout clears cookie
    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
    })
    assert.equal(logoutRes.statusCode, 200)
    assert.match(String(logoutRes.headers['set-cookie']), /Max-Age=0/i)

    // 8. Seeded teacher login & list users
    const teacherLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'teacher@testgen.local', password: 'Teacher@123456' },
    })
    assert.equal(teacherLogin.statusCode, 200)
    const teacherUser = teacherLogin.json().data.user
    assert.equal(teacherUser.role, 'teacher')
    const teacherCookie = extractCookie(teacherLogin.headers['set-cookie'])

    const listRes = await app.inject({
      method: 'GET',
      url: '/api/auth/users',
      headers: { cookie: teacherCookie },
    })
    assert.equal(listRes.statusCode, 200)
    assert.equal(listRes.json().data.users.length, 2)

    // 9. Teacher promotes student -> teacher, then demotes back -> student
    const promoteRes = await app.inject({
      method: 'PATCH',
      url: `/api/auth/users/${regBody.data.user.id}/role`,
      headers: { cookie: teacherCookie },
      payload: { role: 'teacher' },
    })
    assert.equal(promoteRes.statusCode, 200)
    assert.equal(promoteRes.json().data.user.role, 'teacher')

    const demoteRes = await app.inject({
      method: 'PATCH',
      url: `/api/auth/users/${regBody.data.user.id}/role`,
      headers: { cookie: teacherCookie },
      payload: { role: 'student' },
    })
    assert.equal(demoteRes.statusCode, 200)
    assert.equal(demoteRes.json().data.user.role, 'student')

    // 10. Teacher cannot demote self
    const selfDemote = await app.inject({
      method: 'PATCH',
      url: `/api/auth/users/${teacherUser.id}/role`,
      headers: { cookie: teacherCookie },
      payload: { role: 'student' },
    })
    assert.equal(selfDemote.statusCode, 400)
    assert.equal(selfDemote.json().error.code, 'SELF_DEMOTION_FORBIDDEN')

    // 11. Old student cookie issued before password change is revoked (401)
    const revokedImpersonate = await app.inject({
      method: 'POST',
      url: '/api/auth/impersonate',
      headers: { cookie: studentCookie },
      payload: { userId: teacherUser.id },
    })
    assert.equal(revokedImpersonate.statusCode, 401)
    assert.equal(revokedImpersonate.json().error.code, 'AUTH_REQUIRED')

    // Student with fresh cookie still cannot impersonate (403)
    const studentImpersonate = await app.inject({
      method: 'POST',
      url: '/api/auth/impersonate',
      headers: { cookie: freshStudentCookie },
      payload: { userId: teacherUser.id },
    })
    assert.equal(studentImpersonate.statusCode, 403)
    assert.equal(studentImpersonate.json().error.code, 'TEACHER_REQUIRED')

    // 12. Teacher cannot impersonate self / non-student
    const selfImpersonate = await app.inject({
      method: 'POST',
      url: '/api/auth/impersonate',
      headers: { cookie: teacherCookie },
      payload: { userId: teacherUser.id },
    })
    assert.equal(selfImpersonate.statusCode, 400)
    assert.equal(selfImpersonate.json().error.code, 'VALIDATION_ERROR')

    // 13. Teacher impersonates student
    const impStartRes = await app.inject({
      method: 'POST',
      url: '/api/auth/impersonate',
      headers: { cookie: teacherCookie },
      payload: { userId: regBody.data.user.id },
    })
    assert.equal(impStartRes.statusCode, 200)
    const impStartBody = impStartRes.json()
    assert.equal(impStartBody.data.user.id, regBody.data.user.id)
    assert.equal(impStartBody.data.user.role, 'student')
    assert.equal(impStartBody.data.impersonator.id, teacherUser.id)
    const impersonatedCookie = extractCookie(impStartRes.headers['set-cookie'])

    // 14. /api/auth/me exposes both student and impersonator
    const impMeRes = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: impersonatedCookie },
    })
    assert.equal(impMeRes.statusCode, 200)
    assert.equal(impMeRes.json().data.user.id, regBody.data.user.id)
    assert.equal(impMeRes.json().data.impersonator.id, teacherUser.id)

    // 15. While impersonating, teacher routes, nested impersonation, and change-password are blocked
    const impUsersRes = await app.inject({
      method: 'GET',
      url: '/api/auth/users',
      headers: { cookie: impersonatedCookie },
    })
    assert.equal(impUsersRes.statusCode, 403)
    assert.equal(impUsersRes.json().error.code, 'TEACHER_REQUIRED')

    const nestedImpRes = await app.inject({
      method: 'POST',
      url: '/api/auth/impersonate',
      headers: { cookie: impersonatedCookie },
      payload: { userId: regBody.data.user.id },
    })
    assert.equal(nestedImpRes.statusCode, 403)
    assert.equal(nestedImpRes.json().error.code, 'IMPERSONATION_FORBIDDEN')

    const impChangePwRes = await app.inject({
      method: 'POST',
      url: '/api/auth/change-password',
      headers: { cookie: impersonatedCookie },
      payload: {
        currentPassword: 'NewPassword456!',
        newPassword: 'AnotherPassword789!',
      },
    })
    assert.equal(impChangePwRes.statusCode, 403)
    assert.equal(impChangePwRes.json().error.code, 'IMPERSONATION_FORBIDDEN')

    // 16. Stopping impersonation restores teacher session
    const impStopRes = await app.inject({
      method: 'POST',
      url: '/api/auth/impersonate/stop',
      headers: { cookie: impersonatedCookie },
    })
    assert.equal(impStopRes.statusCode, 200)
    assert.equal(impStopRes.json().data.user.id, teacherUser.id)
    assert.equal(impStopRes.json().data.impersonator, null)
    const restoredTeacherCookie = extractCookie(
      impStopRes.headers['set-cookie'],
    )

    const restoredMeRes = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: restoredTeacherCookie },
    })
    assert.equal(restoredMeRes.statusCode, 200)
    assert.equal(restoredMeRes.json().data.user.id, teacherUser.id)
    assert.equal(restoredMeRes.json().data.impersonator, null)

    // 17. Stopping impersonation when not impersonating returns 400
    const stopInactiveRes = await app.inject({
      method: 'POST',
      url: '/api/auth/impersonate/stop',
      headers: { cookie: restoredTeacherCookie },
    })
    assert.equal(stopInactiveRes.statusCode, 400)
    assert.equal(
      stopInactiveRes.json().error.code,
      'IMPERSONATION_NOT_ACTIVE',
    )
  } finally {
    await app.close()
  }
})
