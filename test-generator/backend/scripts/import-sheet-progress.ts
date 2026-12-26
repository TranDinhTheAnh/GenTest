/**
 * Nhập tiến độ "Đã làm" từ Sheet riêng của từng học sinh (tab Bai_tap, cột "Trạng thái làm bài")
 * vào bảng exercise_progress. Chỉ BẬT done (không bao giờ tắt tiến độ đã có).
 *
 * Dùng: tsx scripts/import-sheet-progress.ts scripts/_tmp/sheet-progress.json [--dry]
 */
import '../src/config/load-env.js'
import { readFileSync } from 'node:fs'
import { createD1ClientFromEnv } from '../src/db/d1-client.js'
import { createD1ExerciseRepository } from '../src/db/d1-exercise-repository.js'
import { createD1UserRepository } from '../src/db/d1-user-repository.js'

type SheetProgress = Record<string, { sheetId: string; total: number; done: string[]; unlocked: string[] }>

const file = process.argv[2]
const dry = process.argv.includes('--dry')
if (!file) throw new Error('Thiếu đường dẫn file JSON tiến độ.')

const data = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) as SheetProgress
const client = createD1ClientFromEnv(process.env)
const users = await createD1UserRepository(client).listAll()
const exercises = createD1ExerciseRepository(client)
const norm = (s: string) => s.normalize('NFC').trim().toLowerCase()

for (const [studentName, info] of Object.entries(data)) {
  const user = users.find((u) => u.role === 'student' && norm(u.name) === norm(studentName))
  if (!user) {
    console.log(`- ${studentName}: chưa có tài khoản trên web -> bỏ qua (${info.done.length} bài làm trong sheet)`)
    continue
  }
  const existing = new Set(await exercises.listDoneCodes(user.id))
  const toAdd = [...new Set(info.done)].filter((code) => !existing.has(code))
  console.log(`- ${studentName} (${user.email}): sheet=${info.done.length}, đã có=${existing.size}, thêm mới=${toAdd.length}`)
  if (!dry) {
    for (const code of toAdd) await exercises.setDone(user.id, code, true)
  }
}
console.log(dry ? 'DRY RUN: chưa ghi gì.' : 'Hoàn tất đồng bộ.')
