export type SolverLanguage = 'cpp17' | 'python' | 'pascal'
export type SolverConfidence = 'high' | 'medium' | 'low'
export type SolverExampleStatus = 'passed' | 'failed' | 'unverified'

export type SolverVideoVisualization = {
  kind: 'sequence' | 'steps' | 'formula' | 'text'
  label: string
  items: string[]
  highlights: number[]
  pointers: { label: string; index: number }[]
  formula: string
}

export type SolverVideoScene = {
  title: string
  narration: string
  visualization: SolverVideoVisualization
}

export type SolverVideoInput = {
  statement: string
  /** Trang HTML lời giải (nguồn duy nhất của ý tưởng và chứng minh). */
  html: string
  code: string
  examples: { input: string; expected: string }[]
}

export type SolverExplainerInput = {
  problemStatement: string
  idea: string
  code: string
  examples: { input: string; expected: string }[]
  constraints: { label: string; value: string }[]
}

export type SolverExampleCheck = {
  id: string
  input: string
  expected: string
  actual: string
  status: SolverExampleStatus
}

export type SolverAttachment =
  | {
      kind: 'text'
      name: string
      mimeType: string
      text: string
    }
  | {
      kind: 'image'
      name: string
      mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'
      dataUrl: string
    }

export type SolverClarification = {
  question: string
  answer: string
}

export type SolverHint = {
  step: number
  title: string
  content: string
  question: string
}

export type SolverResult = {
  /** Lời chào mở đầu ngắn gọn, gần gũi (xưng hô mình – bạn) trước khi mở các bước gợi ý. */
  coachIntro: string
  /** Chuỗi gợi ý theo từng bước; người học mở hết mới xem được lời giải đầy đủ. */
  hints: SolverHint[]
  /** Lời giải đầy đủ dạng một tài liệu HTML; ý tưởng và chứng minh nằm trong đây. */
  html: string
  problemStatement: string
  summary: string
  constraints: { label: string; value: string }[]
  targetComplexity: string
  complexity: { time: string; memory: string }
  code: Record<SolverLanguage, string>
  bruteForceCode: Record<SolverLanguage, string>
  examples: SolverExampleCheck[]
  videoScenes: SolverVideoScene[]
  confidence: SolverConfidence
  confidenceReasons: string[]
  bruteForceStatus: 'passed' | 'not-run'
  degraded?: boolean
  rawText?: string
}

export type SolverInput = {
  statement: string
  language: SolverLanguage
  timeLimit: number
  memoryLimit: number
  clarifications?: SolverClarification[]
}

export type SolverAIInput = SolverInput & {
  attachment?: SolverAttachment
}

export type SolverResponse =
  | { kind: 'result'; result: SolverResult }
  | { kind: 'clarification'; questions: string[] }
