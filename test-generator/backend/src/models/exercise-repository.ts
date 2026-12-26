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
}
