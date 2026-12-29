import assert from 'node:assert/strict'
import test from 'node:test'
import { createApp } from '../src/app.js'
import type { ProjectRepository } from '../src/models/project-repository.js'
import { createInMemoryUserRepository } from '../src/services/auth-service.js'
import { createInMemoryExerciseRepository } from '../src/services/exercise-service.js'
import {
  createExerciseSheetLoader,
  normalizeDifficulty,
  parseCsv,
  parseExerciseSheetCsv,
} from '../src/services/exercise-sheet.js'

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

const SAMPLE_CSV = `\uFEFFSTT,Mã bài,Chủ đề,Tên bài,Nguồn,Độ khó,PDF_ID,Link đề bài,Link PDF lời giải (GV),Tên file PDF,Ý tưởng chính
1,DP01,"Quy hoạch động, Cơ bản","Dãy con ""tăng"" dài nhất",CSES,Dễ,pdf-1,https://cses.fi/problemset/task/1140,https://drive.google.com/file/d/sol1/view,DP01_loi_giai.pdf,"Dùng mảng dp[i], tối ưu O(n log n) bằng chặt nhị phân"

2,GR02,Đồ thị,"Đường đi ngắn nhất, ""Dijkstra""",VNOJ,Khó,pdf-2,https://oj.vnoi.info/problem/dijkstra,https://drive.google.com/file/d/sol2/view,GR02_loi_giai.pdf,"Dùng hàng đợi ưu tiên min-heap
Độ phức tạp O((V + E) log V)"
   ,   ,   ,   ,   ,   ,   ,   ,   ,   ,
3,BS03,Tìm kiếm nhị phân,Chặt nhị phân kết quả,Codeforces,Trung bình,pdf-3,https://codeforces.com/problemset/problem/1/A,https://drive.google.com/file/d/sol3/view,BS03_loi_giai.pdf,Kiểm tra tính đơn điệu rồi tìm kiếm trên [L, R]
4,DP01,Trùng mã,Bài trùng lặp sẽ bị bỏ qua,Other,Dễ,pdf-4,https://example.com/dup,https://example.com/dup.pdf,dup.pdf,Dup idea
`

test('RFC-4180 CSV parser handles BOM, quoted commas, escaped quotes, multiline, empty lines, and Vietnamese', () => {
  const rows = parseCsv(SAMPLE_CSV)
  assert.equal(rows.length, 5) // header + 4 non-empty data rows (empty lines stripped)
  assert.equal(rows[0][0], 'STT')
  assert.equal(rows[0][1], 'Mã bài')
  assert.equal(rows[1][2], 'Quy hoạch động, Cơ bản')
  assert.equal(rows[1][3], 'Dãy con "tăng" dài nhất')
  assert.equal(
    rows[2][10],
    'Dùng hàng đợi ưu tiên min-heap\nĐộ phức tạp O((V + E) log V)',
  )

  const exercises = parseExerciseSheetCsv(SAMPLE_CSV)
  assert.equal(exercises.length, 3) // duplicate DP01 skipped

  assert.deepEqual(exercises[0], {
    code: 'DP01',
    order: 1,
    topic: 'Quy hoạch động, Cơ bản',
    title: 'Dãy con "tăng" dài nhất',
    source: 'CSES',
    difficulty: 'Dễ',
    problemUrl: 'https://cses.fi/problemset/task/1140',
    pdfSolutionUrl: 'https://drive.google.com/file/d/sol1/view',
    pdfFileName: 'DP01_loi_giai.pdf',
    mainIdea: 'Dùng mảng dp[i], tối ưu O(n log n) bằng chặt nhị phân',
    origin: 'sheet',
  })

  assert.equal(exercises[1].code, 'GR02')
  assert.equal(exercises[1].difficulty, 'Khó')
  assert.equal(exercises[1].title, 'Đường đi ngắn nhất, "Dijkstra"')
  assert.equal(
    exercises[1].mainIdea,
    'Dùng hàng đợi ưu tiên min-heap\nĐộ phức tạp O((V + E) log V)',
  )

  assert.equal(exercises[2].code, 'BS03')
  assert.equal(exercises[2].difficulty, 'Trung bình')

  assert.equal(normalizeDifficulty('Dễ'), 'Dễ')
  assert.equal(normalizeDifficulty('easy'), 'Dễ')
  assert.equal(normalizeDifficulty('Khó'), 'Khó')
  assert.equal(normalizeDifficulty('Hard'), 'Khó')
  assert.equal(normalizeDifficulty('Trung bình'), 'Trung bình')
  assert.equal(normalizeDifficulty('unknown'), 'Trung bình')
})

test('parseExerciseSheetCsv supports reordered header columns', () => {
  const csv = [
    'Mã bài,Tên bài,Độ khó,Chủ đề,Nguồn,Link đề bài,Link PDF lời giải (GV),Tên file PDF,Ý tưởng chính,STT',
    'MATH01,Số nguyên tố,Dễ,Số học,CSES,https://example.com/m1,https://example.com/m1.pdf,m1.pdf,Sàng Eratosthenes,9',
  ].join('\n')

  const [item] = parseExerciseSheetCsv(csv)
  assert.equal(item.code, 'MATH01')
  assert.equal(item.order, 9)
  assert.equal(item.title, 'Số nguyên tố')
  assert.equal(item.topic, 'Số học')
  assert.equal(item.source, 'CSES')
  assert.equal(item.difficulty, 'Dễ')
  assert.equal(item.problemUrl, 'https://example.com/m1')
  assert.equal(item.pdfSolutionUrl, 'https://example.com/m1.pdf')
  assert.equal(item.pdfFileName, 'm1.pdf')
  assert.equal(item.mainIdea, 'Sàng Eratosthenes')
})

test('exercise sheet loader caches within TTL and refreshes on forceRefresh', async () => {
  let fetchCount = 0
  let currentTime = 1_000_000
  const loader = createExerciseSheetLoader({
    url: 'https://example.com/sheet.csv',
    ttlMs: 180_000,
    now: () => currentTime,
    fetchImpl: async () => {
      fetchCount += 1
      return new Response(SAMPLE_CSV, { status: 200 })
    },
  })

  const first = await loader.load()
  assert.equal(fetchCount, 1)
  assert.equal(first.rows.length, 3)

  currentTime += 60_000
  const second = await loader.load()
  assert.equal(fetchCount, 1)
  assert.equal(second.syncedAt, first.syncedAt)

  currentTime += 10_000
  const forced = await loader.load({ forceRefresh: true })
  assert.equal(fetchCount, 2)
  assert.notEqual(forced.syncedAt, first.syncedAt)

  currentTime += 200_000
  await loader.load()
  assert.equal(fetchCount, 3)
})

test('exercises API: guest privacy, student done & unlock isolation, RBAC, teacher CRUD & unlock logs', async () => {
  const sheetLoader = createExerciseSheetLoader({
    url: 'https://example.com/exercises.csv',
    fetchImpl: async () => new Response(SAMPLE_CSV, { status: 200 }),
  })

  const app = await createApp({
    projectRepository: createStubProjectRepository(),
    userRepository: createInMemoryUserRepository(),
    exerciseRepository: createInMemoryExerciseRepository(),
    exerciseSheetLoader: sheetLoader,
    logger: false,
  })

  try {
    // 1. Guest GET /api/exercises: sees exercises, solution fields strictly hidden
    const guestRes = await app.inject({ method: 'GET', url: '/api/exercises' })
    assert.equal(guestRes.statusCode, 200)
    const guestData = guestRes.json().data
    assert.equal(guestData.total, 3)
    assert.equal(guestData.doneCount, 0)
    assert.equal(guestData.isTeacher, false)
    for (const ex of guestData.exercises) {
      assert.equal(ex.pdfSolutionUrl, undefined)
      assert.equal(ex.pdfFileName, undefined)
      assert.equal(ex.mainIdea, undefined)
      assert.equal(ex.canViewSolution, false)
      assert.equal(ex.solutionUnlocked, false)
      assert.equal(ex.done, false)
    }

    // 2. Guest gets 401 on protected endpoints
    const guestDone = await app.inject({
      method: 'POST',
      url: '/api/exercises/DP01/done',
      payload: { done: true },
    })
    assert.equal(guestDone.statusCode, 401)

    const guestUnlock = await app.inject({
      method: 'POST',
      url: '/api/exercises/DP01/unlock-solution',
    })
    assert.equal(guestUnlock.statusCode, 401)

    const guestCreate = await app.inject({
      method: 'POST',
      url: '/api/exercises',
      payload: { code: 'X1', topic: 'T', title: 'T', difficulty: 'Dễ' },
    })
    assert.equal(guestCreate.statusCode, 401)

    const guestDelete = await app.inject({
      method: 'DELETE',
      url: '/api/exercises/DP01',
    })
    assert.equal(guestDelete.statusCode, 401)

    const guestLogs = await app.inject({
      method: 'GET',
      url: '/api/exercises/unlock-logs',
    })
    assert.equal(guestLogs.statusCode, 401)

    // Register two students
    const s1Reg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Học sinh Một',
        email: 'student1@testgen.local',
        password: 'Password123!',
      },
    })
    assert.equal(s1Reg.statusCode, 201)
    const s1Cookie = extractCookie(s1Reg.headers['set-cookie'])

    const s2Reg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Học sinh Hai',
        email: 'student2@testgen.local',
        password: 'Password123!',
      },
    })
    assert.equal(s2Reg.statusCode, 201)
    const s2Cookie = extractCookie(s2Reg.headers['set-cookie'])

    // 3. Student1 before unlock: solution fields strictly hidden
    const s1Before = await app.inject({
      method: 'GET',
      url: '/api/exercises',
      headers: { cookie: s1Cookie },
    })
    assert.equal(s1Before.statusCode, 200)
    for (const ex of s1Before.json().data.exercises) {
      assert.equal(ex.pdfSolutionUrl, undefined)
      assert.equal(ex.pdfFileName, undefined)
      assert.equal(ex.mainIdea, undefined)
      assert.equal(ex.canViewSolution, false)
      assert.equal(ex.solutionUnlocked, false)
    }

    // 4. Student1 toggles done & persists
    const doneOn = await app.inject({
      method: 'POST',
      url: '/api/exercises/DP01/done',
      headers: { cookie: s1Cookie },
      payload: { done: true },
    })
    assert.equal(doneOn.statusCode, 200)
    assert.deepEqual(doneOn.json().data, { code: 'DP01', done: true })

    const s1AfterDone = await app.inject({
      method: 'GET',
      url: '/api/exercises',
      headers: { cookie: s1Cookie },
    })
    const s1AfterDoneData = s1AfterDone.json().data
    assert.equal(s1AfterDoneData.doneCount, 1)
    const dp01Done = s1AfterDoneData.exercises.find((e: { code: string }) => e.code === 'DP01')
    assert.equal(dp01Done.done, true)

    const doneOff = await app.inject({
      method: 'POST',
      url: '/api/exercises/DP01/done',
      headers: { cookie: s1Cookie },
      payload: { done: false },
    })
    assert.equal(doneOff.statusCode, 200)
    assert.deepEqual(doneOff.json().data, { code: 'DP01', done: false })

    const s1AfterUndo = await app.inject({
      method: 'GET',
      url: '/api/exercises',
      headers: { cookie: s1Cookie },
    })
    assert.equal(s1AfterUndo.json().data.doneCount, 0)

    // 5. Student1 unlocks DP01 solution immediately (and idempotently)
    const unlock1 = await app.inject({
      method: 'POST',
      url: '/api/exercises/DP01/unlock-solution',
      headers: { cookie: s1Cookie },
    })
    assert.equal(unlock1.statusCode, 200)
    const unlockBody = unlock1.json().data
    assert.equal(unlockBody.code, 'DP01')
    assert.equal(unlockBody.pdfSolutionUrl, 'https://drive.google.com/file/d/sol1/view')
    assert.equal(unlockBody.pdfFileName, 'DP01_loi_giai.pdf')
    assert.equal(
      unlockBody.mainIdea,
      'Dùng mảng dp[i], tối ưu O(n log n) bằng chặt nhị phân',
    )
    assert.ok(unlockBody.unlockedAt)

    // Second unlock is idempotent
    const unlock2 = await app.inject({
      method: 'POST',
      url: '/api/exercises/DP01/unlock-solution',
      headers: { cookie: s1Cookie },
    })
    assert.equal(unlock2.statusCode, 200)
    assert.equal(unlock2.json().data.unlockedAt, unlockBody.unlockedAt)

    // Subsequent GET for Student1 reveals DP01 ONLY
    const s1AfterUnlock = await app.inject({
      method: 'GET',
      url: '/api/exercises',
      headers: { cookie: s1Cookie },
    })
    const s1Exercises = s1AfterUnlock.json().data.exercises
    const s1Dp01 = s1Exercises.find((e: { code: string }) => e.code === 'DP01')
    const s1Gr02 = s1Exercises.find((e: { code: string }) => e.code === 'GR02')
    assert.equal(s1Dp01.solutionUnlocked, true)
    assert.equal(s1Dp01.canViewSolution, true)
    assert.equal(s1Dp01.pdfSolutionUrl, 'https://drive.google.com/file/d/sol1/view')
    assert.equal(s1Dp01.pdfFileName, 'DP01_loi_giai.pdf')
    assert.ok(s1Dp01.mainIdea)

    assert.equal(s1Gr02.solutionUnlocked, false)
    assert.equal(s1Gr02.canViewSolution, false)
    assert.equal(s1Gr02.pdfSolutionUrl, undefined)
    assert.equal(s1Gr02.pdfFileName, undefined)
    assert.equal(s1Gr02.mainIdea, undefined)

    // Student2 STILL cannot see DP01 solution
    const s2Check = await app.inject({
      method: 'GET',
      url: '/api/exercises',
      headers: { cookie: s2Cookie },
    })
    const s2Dp01 = s2Check.json().data.exercises.find((e: { code: string }) => e.code === 'DP01')
    assert.equal(s2Dp01.solutionUnlocked, false)
    assert.equal(s2Dp01.canViewSolution, false)
    assert.equal(s2Dp01.pdfSolutionUrl, undefined)
    assert.equal(s2Dp01.pdfFileName, undefined)
    assert.equal(s2Dp01.mainIdea, undefined)

    // 6. RBAC: student gets 403 TEACHER_REQUIRED on teacher routes
    const sCreate = await app.inject({
      method: 'POST',
      url: '/api/exercises',
      headers: { cookie: s1Cookie },
      payload: {
        code: 'NEW01',
        topic: 'Số học',
        title: 'Bài mới',
        source: 'Tự tạo',
        difficulty: 'Dễ',
        problemUrl: 'https://example.com/new01',
      },
    })
    assert.equal(sCreate.statusCode, 403)
    assert.equal(sCreate.json().error.code, 'TEACHER_REQUIRED')

    const sDelete = await app.inject({
      method: 'DELETE',
      url: '/api/exercises/BS03',
      headers: { cookie: s1Cookie },
    })
    assert.equal(sDelete.statusCode, 403)
    assert.equal(sDelete.json().error.code, 'TEACHER_REQUIRED')

    const sLogs = await app.inject({
      method: 'GET',
      url: '/api/exercises/unlock-logs',
      headers: { cookie: s1Cookie },
    })
    assert.equal(sLogs.statusCode, 403)
    assert.equal(sLogs.json().error.code, 'TEACHER_REQUIRED')

    // 7. Teacher login: sees all solution fields without unlocking
    const teacherLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'teacher@testgen.local', password: 'Teacher@123456' },
    })
    assert.equal(teacherLogin.statusCode, 200)
    const teacherCookie = extractCookie(teacherLogin.headers['set-cookie'])

    const teacherList = await app.inject({
      method: 'GET',
      url: '/api/exercises',
      headers: { cookie: teacherCookie },
    })
    assert.equal(teacherList.statusCode, 200)
    const teacherData = teacherList.json().data
    assert.equal(teacherData.isTeacher, true)
    assert.equal(teacherData.total, 3)
    for (const ex of teacherData.exercises) {
      assert.equal(ex.canViewSolution, true)
      assert.ok(ex.pdfSolutionUrl)
      assert.ok(ex.pdfFileName)
      assert.ok(ex.mainIdea)
    }

    // 8. Teacher adds custom exercise (201) & deletes a sheet exercise
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/exercises',
      headers: { cookie: teacherCookie },
      payload: {
        code: 'CUSTOM01',
        topic: 'Cấu trúc dữ liệu',
        title: 'Segment Tree cơ bản',
        source: 'Tự biên soạn',
        difficulty: 'Khó',
        problemUrl: 'https://example.com/custom01',
        pdfSolutionUrl: 'https://drive.google.com/file/d/custom01/view',
        pdfFileName: 'CUSTOM01.pdf',
        mainIdea: 'Lazy propagation cho cập nhật đoạn',
      },
    })
    assert.equal(createRes.statusCode, 201)
    assert.equal(createRes.json().data.exercise.code, 'CUSTOM01')
    assert.equal(createRes.json().data.exercise.origin, 'custom')

    const deleteSheetRes = await app.inject({
      method: 'DELETE',
      url: '/api/exercises/BS03',
      headers: { cookie: teacherCookie },
    })
    assert.equal(deleteSheetRes.statusCode, 200)
    assert.deepEqual(deleteSheetRes.json().data, { code: 'BS03', deleted: true })

    // Re-verify GET /api/exercises reflects both changes
    const afterCrud = await app.inject({
      method: 'GET',
      url: '/api/exercises',
      headers: { cookie: teacherCookie },
    })
    const afterCrudData = afterCrud.json().data
    assert.equal(afterCrudData.total, 3) // 3 sheet - 1 deleted + 1 custom
    assert.ok(
      afterCrudData.exercises.some(
        (e: { code: string; origin: string }) => e.code === 'CUSTOM01' && e.origin === 'custom',
      ),
    )
    assert.equal(
      afterCrudData.exercises.some((e: { code: string }) => e.code === 'BS03'),
      false,
    )

    // 9. Teacher checks unlock logs: sees Student1's single idempotent entry
    const logsRes = await app.inject({
      method: 'GET',
      url: '/api/exercises/unlock-logs',
      headers: { cookie: teacherCookie },
    })
    assert.equal(logsRes.statusCode, 200)
    const logs = logsRes.json().data.logs
    assert.equal(logs.length, 1)
    assert.equal(logs[0].userName, 'Học sinh Một')
    assert.equal(logs[0].userEmail, 'student1@testgen.local')
    assert.equal(logs[0].exerciseCode, 'DP01')
    assert.equal(logs[0].exerciseTitle, 'Dãy con "tăng" dài nhất')
    assert.ok(logs[0].unlockedAt)
  } finally {
    await app.close()
  }
})

test('exercise docs API: guest 401, draft/submitted lifecycle, student privacy, teacher review & auto-done on approve', async () => {
  const sheetLoader = createExerciseSheetLoader({
    url: 'https://example.com/exercises.csv',
    fetchImpl: async () => new Response(SAMPLE_CSV, { status: 200 }),
  })

  const app = await createApp({
    projectRepository: createStubProjectRepository(),
    userRepository: createInMemoryUserRepository(),
    exerciseRepository: createInMemoryExerciseRepository(),
    exerciseSheetLoader: sheetLoader,
    logger: false,
  })

  try {
    // 1. Guest gets 401 on all doc endpoints
    const guestGetDoc = await app.inject({ method: 'GET', url: '/api/exercises/DP01/doc' })
    assert.equal(guestGetDoc.statusCode, 401)

    const guestPutDoc = await app.inject({
      method: 'PUT',
      url: '/api/exercises/DP01/doc',
      payload: { content: 'nháp', status: 'draft' },
    })
    assert.equal(guestPutDoc.statusCode, 401)

    const guestListDocs = await app.inject({ method: 'GET', url: '/api/exercises/docs' })
    assert.equal(guestListDocs.statusCode, 401)

    const guestReviewDoc = await app.inject({
      method: 'PATCH',
      url: '/api/exercises/docs/fake-id/review',
      payload: { status: 'approved', teacherFeedback: 'ok' },
    })
    assert.equal(guestReviewDoc.statusCode, 401)

    // Register Student A and Student B
    const sAReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Học sinh A',
        email: 'studenta@testgen.local',
        password: 'Password123!',
      },
    })
    assert.equal(sAReg.statusCode, 201)
    const sACookie = extractCookie(sAReg.headers['set-cookie'])

    const sBReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Học sinh B',
        email: 'studentb@testgen.local',
        password: 'Password123!',
      },
    })
    assert.equal(sBReg.statusCode, 201)
    const sBCookie = extractCookie(sBReg.headers['set-cookie'])

    // 2. Student A saves a draft doc
    const draftRes = await app.inject({
      method: 'PUT',
      url: '/api/exercises/DP01/doc',
      headers: { cookie: sACookie },
      payload: {
        content: '## Ý tưởng\nDùng quy hoạch động $O(n \\log n)$',
        status: 'draft',
      },
    })
    assert.equal(draftRes.statusCode, 200)
    const draftDoc = draftRes.json().data.doc
    assert.equal(draftDoc.exerciseCode, 'DP01')
    assert.equal(draftDoc.status, 'draft')
    assert.equal(draftDoc.content, '## Ý tưởng\nDùng quy hoạch động $O(n \\log n)$')
    assert.equal(draftDoc.teacherFeedback, '')

    const getDraftRes = await app.inject({
      method: 'GET',
      url: '/api/exercises/DP01/doc',
      headers: { cookie: sACookie },
    })
    assert.equal(getDraftRes.statusCode, 200)
    assert.equal(getDraftRes.json().data.doc.id, draftDoc.id)
    assert.equal(getDraftRes.json().data.doc.status, 'draft')

    const sAListDraft = await app.inject({
      method: 'GET',
      url: '/api/exercises',
      headers: { cookie: sACookie },
    })
    const sADp01Draft = sAListDraft.json().data.exercises.find((e: { code: string }) => e.code === 'DP01')
    assert.equal(sADp01Draft.docStatus, 'draft')
    assert.equal(sADp01Draft.done, false)

    // Student cannot self-approve
    const badStatusRes = await app.inject({
      method: 'PUT',
      url: '/api/exercises/DP01/doc',
      headers: { cookie: sACookie },
      payload: { content: 'hack', status: 'approved' },
    })
    assert.equal(badStatusRes.statusCode, 400)

    // 3. Student A submits doc
    const submitRes = await app.inject({
      method: 'PUT',
      url: '/api/exercises/DP01/doc',
      headers: { cookie: sACookie },
      payload: {
        content: '## Ý tưởng\nDùng DP + chặt nhị phân $O(n \\log n)$\n\n```cpp\nint main() {}\n```',
        status: 'submitted',
      },
    })
    assert.equal(submitRes.statusCode, 200)
    const submittedDoc = submitRes.json().data.doc
    assert.equal(submittedDoc.id, draftDoc.id)
    assert.equal(submittedDoc.status, 'submitted')

    const sAListSubmitted = await app.inject({
      method: 'GET',
      url: '/api/exercises',
      headers: { cookie: sACookie },
    })
    const sADp01Submitted = sAListSubmitted
      .json()
      .data.exercises.find((e: { code: string }) => e.code === 'DP01')
    assert.equal(sADp01Submitted.docStatus, 'submitted')

    // 4. Privacy & RBAC: Student B cannot read Student A's doc; students get 403 on teacher endpoints
    const sBGetDoc = await app.inject({
      method: 'GET',
      url: '/api/exercises/DP01/doc',
      headers: { cookie: sBCookie },
    })
    assert.equal(sBGetDoc.statusCode, 200)
    assert.equal(sBGetDoc.json().data.doc, null)

    for (const cookie of [sACookie, sBCookie]) {
      const sListDocs = await app.inject({
        method: 'GET',
        url: '/api/exercises/docs',
        headers: { cookie },
      })
      assert.equal(sListDocs.statusCode, 403)
      assert.equal(sListDocs.json().error.code, 'TEACHER_REQUIRED')

      const sReviewDoc = await app.inject({
        method: 'PATCH',
        url: `/api/exercises/docs/${submittedDoc.id}/review`,
        headers: { cookie },
        payload: { status: 'approved', teacherFeedback: 'self' },
      })
      assert.equal(sReviewDoc.statusCode, 403)
      assert.equal(sReviewDoc.json().error.code, 'TEACHER_REQUIRED')
    }

    // 5. Teacher lists submitted docs and requests revision with feedback
    const teacherLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'teacher@testgen.local', password: 'Teacher@123456' },
    })
    assert.equal(teacherLogin.statusCode, 200)
    const teacherCookie = extractCookie(teacherLogin.headers['set-cookie'])

    const listSubmittedRes = await app.inject({
      method: 'GET',
      url: '/api/exercises/docs?status=submitted',
      headers: { cookie: teacherCookie },
    })
    assert.equal(listSubmittedRes.statusCode, 200)
    const submittedDocs = listSubmittedRes.json().data.docs
    assert.equal(submittedDocs.length, 1)
    assert.equal(submittedDocs[0].id, submittedDoc.id)
    assert.equal(submittedDocs[0].userEmail, 'studenta@testgen.local')
    assert.equal(
      submittedDocs[0].problemUrl,
      'https://cses.fi/problemset/task/1140',
    )

    const reviseRes = await app.inject({
      method: 'PATCH',
      url: `/api/exercises/docs/${submittedDoc.id}/review`,
      headers: { cookie: teacherCookie },
      payload: {
        status: 'needs_revision',
        teacherFeedback: 'Em bổ sung thêm phân tích độ phức tạp bộ nhớ nhé.',
      },
    })
    assert.equal(reviseRes.statusCode, 200)
    const revisedDoc = reviseRes.json().data.doc
    assert.equal(revisedDoc.status, 'needs_revision')
    assert.equal(
      revisedDoc.teacherFeedback,
      'Em bổ sung thêm phân tích độ phức tạp bộ nhớ nhé.',
    )
    assert.ok(revisedDoc.reviewedBy)
    assert.ok(revisedDoc.reviewedAt)

    const sAGetRevised = await app.inject({
      method: 'GET',
      url: '/api/exercises/DP01/doc',
      headers: { cookie: sACookie },
    })
    assert.equal(sAGetRevised.statusCode, 200)
    assert.equal(sAGetRevised.json().data.doc.status, 'needs_revision')
    assert.equal(
      sAGetRevised.json().data.doc.teacherFeedback,
      'Em bổ sung thêm phân tích độ phức tạp bộ nhớ nhé.',
    )

    const sAListRevised = await app.inject({
      method: 'GET',
      url: '/api/exercises',
      headers: { cookie: sACookie },
    })
    const sADp01Revised = sAListRevised
      .json()
      .data.exercises.find((e: { code: string }) => e.code === 'DP01')
    assert.equal(sADp01Revised.docStatus, 'needs_revision')
    assert.equal(sADp01Revised.done, false)

    // 6. Teacher approves -> student's exercise is automatically marked done: true & docStatus: 'approved'
    const approveRes = await app.inject({
      method: 'PATCH',
      url: `/api/exercises/docs/${submittedDoc.id}/review`,
      headers: { cookie: teacherCookie },
      payload: {
        status: 'approved',
        teacherFeedback: 'Lời giải rất tốt, trình bày rõ ràng!',
      },
    })
    assert.equal(approveRes.statusCode, 200)
    assert.equal(approveRes.json().data.doc.status, 'approved')
    assert.equal(
      approveRes.json().data.doc.teacherFeedback,
      'Lời giải rất tốt, trình bày rõ ràng!',
    )

    const sAListApproved = await app.inject({
      method: 'GET',
      url: '/api/exercises',
      headers: { cookie: sACookie },
    })
    const sAApprovedData = sAListApproved.json().data
    assert.equal(sAApprovedData.doneCount, 1)
    const sADp01Approved = sAApprovedData.exercises.find((e: { code: string }) => e.code === 'DP01')
    assert.equal(sADp01Approved.docStatus, 'approved')
    assert.equal(sADp01Approved.done, true)

    // Student B still unaffected
    const sBList = await app.inject({
      method: 'GET',
      url: '/api/exercises',
      headers: { cookie: sBCookie },
    })
    const sBDp01 = sBList.json().data.exercises.find((e: { code: string }) => e.code === 'DP01')
    assert.equal(sBDp01.done, false)
    assert.equal(sBDp01.docStatus, undefined)
  } finally {
    await app.close()
  }
})

test('overview-stats API: guest zeros, student streak/docs/leaderboard without email, teacher classOverview', async () => {
  const sheetLoader = createExerciseSheetLoader({
    url: 'https://example.com/exercises.csv',
    fetchImpl: async () => new Response(SAMPLE_CSV, { status: 200 }),
  })

  const exerciseRepository = createInMemoryExerciseRepository({
    seedStudents: [],
  })

  const app = await createApp({
    projectRepository: createStubProjectRepository(),
    userRepository: createInMemoryUserRepository(),
    exerciseRepository,
    exerciseSheetLoader: sheetLoader,
    logger: false,
  })

  try {
    // 1. Guest: HTTP 200, 28 zero days, zero streak/docs, empty leaderboard, no classOverview
    const guestRes = await app.inject({
      method: 'GET',
      url: '/api/exercises/overview-stats',
    })
    assert.equal(guestRes.statusCode, 200)
    const guestStats = guestRes.json().data
    assert.equal(guestStats.dailyActivity.length, 28)
    for (const point of guestStats.dailyActivity) {
      assert.equal(point.doneCount, 0)
      assert.equal(point.docCount, 0)
      assert.equal(point.total, 0)
    }
    assert.deepEqual(guestStats.streak, {
      current: 0,
      longest: 0,
      activeToday: false,
    })
    assert.deepEqual(guestStats.docBreakdown, {
      draft: 0,
      submitted: 0,
      approved: 0,
      needsRevision: 0,
      needsRevisionItems: [],
    })
    assert.deepEqual(guestStats.leaderboard, [])
    assert.equal('classOverview' in guestStats, false)

    // Register two students
    const s1Reg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Bảo Nam',
        email: 'baonam@testgen.local',
        password: 'Password123!',
      },
    })
    assert.equal(s1Reg.statusCode, 201)
    const s1User = s1Reg.json().data.user
    const s1Cookie = extractCookie(s1Reg.headers['set-cookie'])

    const s2Reg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Minh Anh',
        email: 'minhanh@testgen.local',
        password: 'Password123!',
      },
    })
    assert.equal(s2Reg.statusCode, 201)
    const s2User = s2Reg.json().data.user
    const s2Cookie = extractCookie(s2Reg.headers['set-cookie'])

    // Student 1 marks DP01 done, submits GR02 (will be marked needs_revision), submits BS03 (will be approved)
    await app.inject({
      method: 'POST',
      url: '/api/exercises/DP01/done',
      headers: { cookie: s1Cookie },
      payload: { done: true },
    })

    const s1Gr02DocRes = await app.inject({
      method: 'PUT',
      url: '/api/exercises/GR02/doc',
      headers: { cookie: s1Cookie },
      payload: { content: 'Bài GR02 cần sửa', status: 'submitted' },
    })
    const s1Gr02DocId = s1Gr02DocRes.json().data.doc.id

    const s1Bs03DocRes = await app.inject({
      method: 'PUT',
      url: '/api/exercises/BS03/doc',
      headers: { cookie: s1Cookie },
      payload: { content: 'Bài BS03 rất tốt', status: 'submitted' },
    })
    const s1Bs03DocId = s1Bs03DocRes.json().data.doc.id

    // Student 2 submits DP01 (stays pending for Teacher classOverview)
    const s2Dp01DocRes = await app.inject({
      method: 'PUT',
      url: '/api/exercises/DP01/doc',
      headers: { cookie: s2Cookie },
      payload: { content: 'Bài DP01 chờ duyệt', status: 'submitted' },
    })
    const s2Dp01DocId = s2Dp01DocRes.json().data.doc.id

    // Teacher logs in and reviews Student 1's docs
    const teacherLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'teacher@testgen.local', password: 'Teacher@123456' },
    })
    assert.equal(teacherLogin.statusCode, 200)
    const teacherCookie = extractCookie(teacherLogin.headers['set-cookie'])

    await app.inject({
      method: 'PATCH',
      url: `/api/exercises/docs/${s1Gr02DocId}/review`,
      headers: { cookie: teacherCookie },
      payload: {
        status: 'needs_revision',
        teacherFeedback: 'Kiểm tra lại điều kiện biên của Dijkstra.',
      },
    })

    await app.inject({
      method: 'PATCH',
      url: `/api/exercises/docs/${s1Bs03DocId}/review`,
      headers: { cookie: teacherCookie },
      payload: {
        status: 'approved',
        teacherFeedback: 'Đạt yêu cầu!',
      },
    })

    // 2. Student 1 overview stats: 28 days, streak >= 1, docBreakdown accurate, no email in leaderboard, no classOverview
    const s1StatsRes = await app.inject({
      method: 'GET',
      url: '/api/exercises/overview-stats',
      headers: { cookie: s1Cookie },
    })
    assert.equal(s1StatsRes.statusCode, 200)
    const s1Stats = s1StatsRes.json().data
    assert.equal(s1Stats.dailyActivity.length, 28)
    assert.ok(s1Stats.streak.current >= 1)
    assert.equal(s1Stats.streak.activeToday, true)
    assert.equal(s1Stats.docBreakdown.needsRevision, 1)
    assert.equal(s1Stats.docBreakdown.approved, 1)
    assert.equal(s1Stats.docBreakdown.submitted, 0)
    assert.equal(s1Stats.docBreakdown.draft, 0)
    assert.equal(s1Stats.docBreakdown.needsRevisionItems.length, 1)
    assert.equal(s1Stats.docBreakdown.needsRevisionItems[0].exerciseCode, 'GR02')
    assert.equal(
      s1Stats.docBreakdown.needsRevisionItems[0].teacherFeedback,
      'Kiểm tra lại điều kiện biên của Dijkstra.',
    )

    assert.ok(s1Stats.leaderboard.length >= 1)
    for (const entry of s1Stats.leaderboard) {
      assert.equal('email' in entry, false)
    }
    const s1LbEntry = s1Stats.leaderboard.find((e: { isCurrentUser: boolean }) => e.isCurrentUser)
    assert.ok(s1LbEntry)
    assert.equal(s1LbEntry.doneCount, 2) // DP01 manual + BS03 auto-done on approve
    assert.equal(s1LbEntry.approvedDocs, 1)
    assert.equal(s1LbEntry.score, 2 * 10 + 1 * 15)
    assert.equal('classOverview' in s1Stats, false)

    // Verify in-memory repository also has no email leakage when seeded explicitly
    const seededRepo = createInMemoryExerciseRepository({
      seedStudents: [
        { id: s1User.id, name: s1User.name },
        { id: s2User.id, name: s2User.name },
      ],
    })
    await seededRepo.setDone(s1User.id, 'DP01', true)
    await seededRepo.setDone(s1User.id, 'BS03', true)
    const s1Gr02 = await seededRepo.upsertDoc({
      id: s1Gr02DocId,
      userId: s1User.id,
      userName: s1User.name,
      userEmail: s1User.email,
      exerciseCode: 'GR02',
      exerciseTitle: 'Đường đi ngắn nhất, "Dijkstra"',
      content: 'Bài GR02 cần sửa',
      status: 'submitted',
    })
    await seededRepo.reviewDoc(s1Gr02.id, {
      status: 'needs_revision',
      teacherFeedback: 'Sửa lại',
      reviewedBy: 'Teacher',
    })
    const s1Bs03 = await seededRepo.upsertDoc({
      id: s1Bs03DocId,
      userId: s1User.id,
      userName: s1User.name,
      userEmail: s1User.email,
      exerciseCode: 'BS03',
      exerciseTitle: 'Chặt nhị phân kết quả',
      content: 'Bài BS03 rất tốt',
      status: 'submitted',
    })
    await seededRepo.reviewDoc(s1Bs03.id, {
      status: 'approved',
      teacherFeedback: 'Tốt',
      reviewedBy: 'Teacher',
    })
    await seededRepo.upsertDoc({
      id: s2Dp01DocId,
      userId: s2User.id,
      userName: s2User.name,
      userEmail: s2User.email,
      exerciseCode: 'DP01',
      exerciseTitle: 'Dãy con "tăng" dài nhất',
      content: 'Bài DP01 chờ duyệt',
      status: 'submitted',
    })

    const teacherApp = await createApp({
      projectRepository: createStubProjectRepository(),
      userRepository: createInMemoryUserRepository(),
      exerciseRepository: seededRepo,
      exerciseSheetLoader: sheetLoader,
      logger: false,
    })

    try {
      const tLogin = await teacherApp.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: 'teacher@testgen.local', password: 'Teacher@123456' },
      })
      const tCookie = extractCookie(tLogin.headers['set-cookie'])

      // 3. Teacher overview stats: includes classOverview with accurate counts, 14-day activity, no emails
      const teacherStatsRes = await teacherApp.inject({
        method: 'GET',
        url: '/api/exercises/overview-stats',
        headers: { cookie: tCookie },
      })
      assert.equal(teacherStatsRes.statusCode, 200)
      const teacherStats = teacherStatsRes.json().data
      assert.ok(teacherStats.classOverview)
      const co = teacherStats.classOverview
      assert.equal(co.totalStudents, 2)
      assert.equal(co.pendingReviewCount, 1)
      assert.equal(co.students.length, 2)
      for (const st of co.students) {
        assert.equal('email' in st, false)
      }
      assert.equal(co.classDailyActivity.length, 14)
      assert.equal(co.recentPendingDocs.length, 1)
      assert.equal(co.recentPendingDocs[0].exerciseCode, 'DP01')
      assert.equal(co.recentPendingDocs[0].userName, 'Minh Anh')
      assert.equal('email' in co.recentPendingDocs[0], false)
    } finally {
      await teacherApp.close()
    }
  } finally {
    await app.close()
  }
})

test('topic-order API: auth/RBAC, validation, persistence in GET /api/exercises, and reset', async () => {
  const MULTI_TOPIC_CSV = `\uFEFFSTT,Mã bài,Chủ đề,Tên bài,Nguồn,Độ khó,PDF_ID,Link đề bài,Link PDF lời giải (GV),Tên file PDF,Ý tưởng chính
1,DP01,Quy hoạch động,Bài 1,CSES,Dễ,,https://example.com/1,,,
2,DP02,Quy hoạch động,Bài 2,CSES,Trung bình,,https://example.com/2,,,
3,DP03,Quy hoạch động,Bài 3,CSES,Khó,,https://example.com/3,,,
4,GR01,Đồ thị,Bài đồ thị 1,VNOJ,Dễ,,https://example.com/4,,,
`

  const sheetLoader = createExerciseSheetLoader({
    url: 'https://example.com/topic-order.csv',
    fetchImpl: async () => new Response(MULTI_TOPIC_CSV, { status: 200 }),
  })

  const app = await createApp({
    projectRepository: createStubProjectRepository(),
    userRepository: createInMemoryUserRepository(),
    exerciseRepository: createInMemoryExerciseRepository(),
    exerciseSheetLoader: sheetLoader,
    logger: false,
  })

  try {
    // 1. Guest gets 401
    const guestPut = await app.inject({
      method: 'PUT',
      url: '/api/exercises/topic-order',
      payload: { topic: 'Quy hoạch động', codes: ['DP03', 'DP01', 'DP02'] },
    })
    assert.equal(guestPut.statusCode, 401)

    const guestDel = await app.inject({
      method: 'DELETE',
      url: `/api/exercises/topic-order?topic=${encodeURIComponent('Quy hoạch động')}`,
    })
    assert.equal(guestDel.statusCode, 401)

    // 2. Student gets 403 TEACHER_REQUIRED
    const sReg = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        name: 'Học sinh Test',
        email: 'order-student@testgen.local',
        password: 'Password123!',
      },
    })
    assert.equal(sReg.statusCode, 201)
    const sCookie = extractCookie(sReg.headers['set-cookie'])

    const sPut = await app.inject({
      method: 'PUT',
      url: '/api/exercises/topic-order',
      headers: { cookie: sCookie },
      payload: { topic: 'Quy hoạch động', codes: ['DP03', 'DP01', 'DP02'] },
    })
    assert.equal(sPut.statusCode, 403)
    assert.equal(sPut.json().error.code, 'TEACHER_REQUIRED')

    const sDel = await app.inject({
      method: 'DELETE',
      url: `/api/exercises/topic-order?topic=${encodeURIComponent('Quy hoạch động')}`,
      headers: { cookie: sCookie },
    })
    assert.equal(sDel.statusCode, 403)
    assert.equal(sDel.json().error.code, 'TEACHER_REQUIRED')

    // 3. Teacher login
    const tLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'teacher@testgen.local', password: 'Teacher@123456' },
    })
    assert.equal(tLogin.statusCode, 200)
    const tCookie = extractCookie(tLogin.headers['set-cookie'])

    // Validation errors
    const emptyRes = await app.inject({
      method: 'PUT',
      url: '/api/exercises/topic-order',
      headers: { cookie: tCookie },
      payload: { topic: 'Quy hoạch động', codes: [] },
    })
    assert.equal(emptyRes.statusCode, 400)

    const dupRes = await app.inject({
      method: 'PUT',
      url: '/api/exercises/topic-order',
      headers: { cookie: tCookie },
      payload: { topic: 'Quy hoạch động', codes: ['DP01', 'DP01'] },
    })
    assert.equal(dupRes.statusCode, 400)

    const wrongTopicRes = await app.inject({
      method: 'PUT',
      url: '/api/exercises/topic-order',
      headers: { cookie: tCookie },
      payload: { topic: 'Quy hoạch động', codes: ['DP01', 'GR01'] },
    })
    assert.equal(wrongTopicRes.statusCode, 400)

    // 4. Teacher saves custom order (Khó -> Dễ -> Trung bình)
    const saveRes = await app.inject({
      method: 'PUT',
      url: '/api/exercises/topic-order',
      headers: { cookie: tCookie },
      payload: { topic: 'Quy hoạch động', codes: ['DP03', 'DP01', 'DP02'] },
    })
    assert.equal(saveRes.statusCode, 200)
    assert.deepEqual(saveRes.json().data, {
      topic: 'Quy hoạch động',
      codes: ['DP03', 'DP01', 'DP02'],
    })

    // Guest, student, and teacher all see topicOrder reflected in GET /api/exercises
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/exercises',
      headers: { cookie: sCookie },
    })
    assert.equal(listRes.statusCode, 200)
    const list = listRes.json().data.exercises as Array<{ code: string; topicOrder?: number }>
    assert.equal(list.find((e) => e.code === 'DP03')?.topicOrder, 1)
    assert.equal(list.find((e) => e.code === 'DP01')?.topicOrder, 2)
    assert.equal(list.find((e) => e.code === 'DP02')?.topicOrder, 3)
    assert.equal(list.find((e) => e.code === 'GR01')?.topicOrder, undefined)

    // 5. Teacher resets custom order
    const resetRes = await app.inject({
      method: 'DELETE',
      url: `/api/exercises/topic-order?topic=${encodeURIComponent('Quy hoạch động')}`,
      headers: { cookie: tCookie },
    })
    assert.equal(resetRes.statusCode, 200)
    assert.deepEqual(resetRes.json().data, {
      topic: 'Quy hoạch động',
      reset: true,
    })

    const afterResetRes = await app.inject({
      method: 'GET',
      url: '/api/exercises',
    })
    const afterReset = afterResetRes.json().data.exercises as Array<{
      code: string
      topicOrder?: number
    }>
    for (const ex of afterReset) {
      assert.equal(ex.topicOrder, undefined)
    }
  } finally {
    await app.close()
  }
})
