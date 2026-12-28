import assert from 'node:assert/strict'
import test from 'node:test'
import { createApp } from '../src/app.js'
import type { ProjectRepository } from '../src/models/project-repository.js'
import type { AIService, DebuggerResult } from '../src/services/ai-service.js'
import {
  createInMemoryUserRepository,
  hashPassword,
} from '../src/services/auth-service.js'
import { createInMemoryLearningProfileRepository } from '../src/services/learning-profile-service.js'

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
  return first.split(';')[0]
}

async function flushBackground(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 40))
}

test('learning profile: auto-records for student, skips noise/teacher/impersonation, teacher views & resets', async () => {
  const userRepo = createInMemoryUserRepository()
  const profileRepo = createInMemoryLearningProfileRepository()

  let synthesizeCalls = 0
  let nextDebugResult: DebuggerResult = {
    kind: 'findings',
    conclusion: 'Có nguy cơ tràn số int khi tính tổng.',
    issues: [
      {
        id: '1',
        kind: 'Tràn số',
        line: 1,
        anchor: 'int sum = 0;',
        confidence: 'high',
        explanation: 'Dùng long long cho biến sum.',
        reproduction: 'Input: 2 1000000000 1000000000 | Ra: tràn | Đúng: 2000000000',
        fix: { before: 'int sum = 0;', after: 'long long sum = 0;' },
      },
      {
        id: '2',
        kind: 'Sai cài đặt',
        line: 1,
        anchor: 'int sum = 0;',
        confidence: 'low',
        explanation: 'Cảnh báo độ tin cậy thấp cần bị lọc.',
        reproduction: 'Input: 1 | Ra: 1 | Đúng: 1',
        fix: { before: 'int sum = 0;', after: 'int sum = 0;' },
      },
    ],
    notes: [],
    basis: 'code-only',
    isMock: false,
  }

  const aiService: AIService = {
    async solveProblem() {
      throw new Error('not used')
    },
    async generateVideoScenes() {
      throw new Error('not used')
    },
    async generateExplainerHtml() {
      throw new Error('not used')
    },
    async chat() {
      throw new Error('not used')
    },
    async analyzeDebugger() {
      return nextDebugResult
    },
    async synthesizeLearningProfile(input) {
      synthesizeCalls += 1
      assert.equal(input.issues.length, 1)
      assert.equal(input.issues[0].kind, 'Tràn số')
      return {
        weaknesses: [
          {
            kind: 'Tràn số',
            description: 'Quên dùng long long khi tính tổng lớn.',
            severity: 'medium',
            count: (input.previousProfile?.weaknesses[0]?.count ?? 0) + 1,
          },
        ],
        improvementPlan: [
          {
            title: 'Kiểm tra giới hạn kiểu dữ liệu',
            action: 'Luôn kiểm tra max sum trước khi chọn int hay long long.',
            relatedKind: 'Tràn số',
          },
        ],
      }
    },
  }

  const app = await createApp({
    projectRepository: createStubProjectRepository(),
    userRepository: userRepo,
    learningProfileRepository: profileRepo,
    aiService,
    logger: false,
  })

  try {
    // Seed teacher
    const teacherUser = await userRepo.create({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Cô An',
      email: 'teacher@example.com',
      passwordHash: hashPassword('TeacherPass123!'),
      role: 'teacher',
      organization: 'THPT Chuyên',
    })

    // Register student
    const studentReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Minh',
        email: 'minh@example.com',
        password: 'StudentPass123!',
      },
    })
    assert.equal(studentReg.statusCode, 201)
    const studentCookie = extractCookie(studentReg.headers['set-cookie'])
    const studentId = studentReg.json().data.user.id as string

    // Login teacher
    const teacherLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: teacherUser.email,
        password: 'TeacherPass123!',
      },
    })
    assert.equal(teacherLogin.statusCode, 200)
    const teacherCookie = extractCookie(teacherLogin.headers['set-cookie'])

    // 1. Guest debug -> no profile update
    const guestDebug = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/debugger/analyze',
      payload: { code: 'int sum = 0;', language: 'cpp', statement: '', failedTests: [] },
    })
    assert.equal(guestDebug.statusCode, 200)
    await flushBackground()
    assert.equal(synthesizeCalls, 0)

    // 2. Teacher debug -> no profile update
    const teacherDebug = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/debugger/analyze',
      headers: { cookie: teacherCookie },
      payload: { code: 'int sum = 0;', language: 'cpp', statement: '', failedTests: [] },
    })
    assert.equal(teacherDebug.statusCode, 200)
    await flushBackground()
    assert.equal(synthesizeCalls, 0)

    // 3. Impersonating teacher debug -> no profile update
    const impStart = await app.inject({
      method: 'POST',
      url: '/api/auth/impersonate',
      headers: { cookie: teacherCookie },
      payload: { userId: studentId },
    })
    assert.equal(impStart.statusCode, 200)
    const impCookie = extractCookie(impStart.headers['set-cookie'])
    const impDebug = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/debugger/analyze',
      headers: { cookie: impCookie },
      payload: { code: 'int sum = 0;', language: 'cpp', statement: '', failedTests: [] },
    })
    assert.equal(impDebug.statusCode, 200)
    await flushBackground()
    assert.equal(synthesizeCalls, 0)
    assert.equal(await profileRepo.getByUserId(studentId), null)

    // 4. Student debug -> synthesizes & saves profile (filters out low confidence)
    const studentDebug = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/debugger/analyze',
      headers: { cookie: studentCookie },
      payload: { code: 'int sum = 0;', language: 'cpp', statement: '', failedTests: [] },
    })
    assert.equal(studentDebug.statusCode, 200)
    await flushBackground()
    assert.equal(synthesizeCalls, 1)

    const myProfile = await app.inject({
      method: 'GET',
      url: '/api/auth/learning-profile',
      headers: { cookie: studentCookie },
    })
    assert.equal(myProfile.statusCode, 200)
    const p1 = myProfile.json().data.profile
    assert.equal(p1.analysisCount, 1)
    assert.equal(p1.weaknesses.length, 1)
    assert.equal(p1.weaknesses[0].kind, 'Tràn số')
    assert.equal(p1.improvementPlan.length, 1)

    // 5. No clear findings -> increments analysisCount without calling synthesize
    nextDebugResult = {
      kind: 'no-clear-findings',
      conclusion: 'Không thấy lỗi rõ ràng.',
      notes: [],
    }
    const cleanDebug = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/debugger/analyze',
      headers: { cookie: studentCookie },
      payload: { code: 'long long sum = 0;', language: 'cpp', statement: '', failedTests: [] },
    })
    assert.equal(cleanDebug.statusCode, 200)
    await flushBackground()
    assert.equal(synthesizeCalls, 1)
    const afterClean = await profileRepo.getByUserId(studentId)
    assert.equal(afterClean?.analysisCount, 2)
    assert.equal(afterClean?.weaknesses.length, 1)

    // 6. Student cannot view another student's profile via teacher endpoint
    const studentForbidden = await app.inject({
      method: 'GET',
      url: `/api/auth/users/${studentId}/learning-profile`,
      headers: { cookie: studentCookie },
    })
    assert.equal(studentForbidden.statusCode, 403)

    // 7. Teacher can view and reset student profile
    const teacherView = await app.inject({
      method: 'GET',
      url: `/api/auth/users/${studentId}/learning-profile`,
      headers: { cookie: teacherCookie },
    })
    assert.equal(teacherView.statusCode, 200)
    assert.equal(teacherView.json().data.profile.analysisCount, 2)

    const teacherReset = await app.inject({
      method: 'DELETE',
      url: `/api/auth/users/${studentId}/learning-profile`,
      headers: { cookie: teacherCookie },
    })
    assert.equal(teacherReset.statusCode, 200)
    assert.equal(await profileRepo.getByUserId(studentId), null)
  } finally {
    await app.close()
  }
})
