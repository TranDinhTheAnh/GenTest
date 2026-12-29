export type ExerciseDifficulty = 'Dễ' | 'Trung bình' | 'Khó'

export type ExerciseOrigin = 'sheet' | 'custom'

export interface ExerciseRecord {
  code: string
  order: number
  topic: string
  title: string
  source: string
  difficulty: ExerciseDifficulty
  problemUrl: string
  pdfSolutionUrl: string
  pdfFileName: string
  mainIdea: string
  origin: ExerciseOrigin
  createdBy?: string
  createdAt?: string
}

export interface CreateExerciseRecordInput {
  code: string
  topic: string
  title: string
  source: string
  difficulty: ExerciseDifficulty
  problemUrl: string
  pdfSolutionUrl: string
  pdfFileName: string
  mainIdea: string
  createdBy: string
}

export interface SolutionUnlockLogRecord {
  id: string
  userId: string
  userName: string
  userEmail: string
  exerciseCode: string
  exerciseTitle: string
  unlockedAt: string
}

export interface RecordSolutionUnlockInput {
  id: string
  userId: string
  userName: string
  userEmail: string
  exerciseCode: string
  exerciseTitle: string
}

export type ExerciseDocStatus = 'draft' | 'submitted' | 'approved' | 'needs_revision'

export interface ExerciseDocRecord {
  id: string
  userId: string
  userName: string
  userEmail: string
  exerciseCode: string
  exerciseTitle: string
  content: string
  status: ExerciseDocStatus
  teacherFeedback: string
  reviewedBy: string | null
  reviewedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface ExerciseDocMeta {
  id: string
  userId: string
  userName: string
  userEmail: string
  exerciseCode: string
  exerciseTitle: string
  status: ExerciseDocStatus
  teacherFeedback: string
  reviewedBy: string | null
  reviewedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface UpsertExerciseDocInput {
  id: string
  userId: string
  userName: string
  userEmail: string
  exerciseCode: string
  exerciseTitle: string
  content: string
  status: 'draft' | 'submitted'
}

export interface ReviewExerciseDocInput {
  status: 'approved' | 'needs_revision'
  teacherFeedback: string
  reviewedBy: string
}

export interface ListExerciseDocsFilter {
  status?: ExerciseDocStatus
  userId?: string
  limit?: number
  offset?: number
}

export interface ExerciseRepository {
  ensureSchema(): Promise<void>
  listAdditions(): Promise<ExerciseRecord[]>
  addExercise(input: CreateExerciseRecordInput): Promise<ExerciseRecord>
  removeAddition(code: string): Promise<boolean>
  listDeletedCodes(): Promise<string[]>
  markDeleted(code: string, deletedBy: string): Promise<void>
  unmarkDeleted(code: string): Promise<void>
  listDoneCodes(userId: string): Promise<string[]>
  setDone(userId: string, exerciseCode: string, done: boolean): Promise<void>
  listUnlockedCodes(userId: string): Promise<string[]>
  recordUnlock(input: RecordSolutionUnlockInput): Promise<SolutionUnlockLogRecord>
  listUnlockLogs(limit?: number): Promise<SolutionUnlockLogRecord[]>
  getDoc(userId: string, exerciseCode: string): Promise<ExerciseDocRecord | null>
  listUserDocStatuses(userId: string): Promise<Record<string, ExerciseDocStatus>>
  upsertDoc(input: UpsertExerciseDocInput): Promise<ExerciseDocRecord>
  listAllDocs(filter?: ListExerciseDocsFilter): Promise<ExerciseDocRecord[]>
  listAllDocMetas?(filter?: ListExerciseDocsFilter): Promise<ExerciseDocMeta[]>
  countApprovedDocsByUser?(): Promise<Array<{ userId: string; count: number }>>
  findDocById(id: string): Promise<ExerciseDocRecord | null>
  reviewDoc(id: string, input: ReviewExerciseDocInput): Promise<ExerciseDocRecord | null>
  listUserDoneProgress(userId: string): Promise<Array<{ exerciseCode: string; updatedAt: string }>>
  listUserDocs(userId: string): Promise<ExerciseDocRecord[]>
  listAllDoneProgress(): Promise<Array<{ userId: string; exerciseCode: string; updatedAt: string }>>
  listStudents(): Promise<Array<{ id: string; name: string }>>
  listTopicOrders(): Promise<Record<string, Record<string, number>>>
  setTopicOrder(topic: string, codes: string[], updatedBy: string): Promise<void>
  clearTopicOrder(topic: string): Promise<void>
}
