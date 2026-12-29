import { strToU8, zipSync } from 'fflate'
import type {
  CreateProjectInput,
  Project,
  ProjectDifficulty,
  ProjectStatus,
  UpdateProjectInput,
} from '../../test-generator/shared/src/project'
import type { CodeLanguage } from './codeFile'
import { activityStore } from '../services/activityStore'
import { projectStore } from '../services/projectStore'
import type {
  SolverInput,
  SolverExplainerInput,
  SolverLanguage,
  SolverResponse,
} from '../../test-generator/shared/src/solver'

export type {
  CreateProjectInput,
  Project,
  ProjectDifficulty,
  ProjectStatus,
  UpdateProjectInput,
}
export type {
  SolverConfidence,
  SolverClarification,
  SolverExampleCheck,
  SolverExampleStatus,
  SolverHint,
  SolverLanguage,
  SolverResult,
  SolverResponse,
} from '../../test-generator/shared/src/solver'

export type DebuggerConfidence = 'high' | 'medium' | 'low'
export type DebuggerIssueKind =
  | 'Sai thuật toán'
  | 'Sai cài đặt'
  | 'Tràn số'
  | 'Chỉ số mảng'
  | 'Chưa khởi tạo'
  | 'Quá thời gian (TLE)'
  | 'Quá bộ nhớ (MLE)'
  | 'Sai định dạng vào/ra'

export type DebuggerIssue = {
  id: string
  kind: DebuggerIssueKind
  line: number
  anchor: string
  confidence: DebuggerConfidence
  explanation: string
  reproduction: string
  fix: { before: string; after: string }
}

export type DebuggerTestCase = {
  input: string
  expected: string
  actual: string
}

export type DebuggerSample = {
  language: CodeLanguage
  code: string
  statement: string
  failedTests: DebuggerTestCase[]
  issues: DebuggerIssue[]
  notes: string[]
}

export type DebuggerAnalysis =
  | {
      kind: 'findings'
      conclusion: string
      issues: DebuggerIssue[]
      notes: string[]
      basis: 'provided-test-and-code' | 'code-only'
      isMock: boolean
    }
  | {
      kind: 'no-clear-findings'
      conclusion: string
      notes: string[]
    }
  | { kind: 'unavailable'; message: string }

export type AIChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  html?: string | null
  previewId?: string
}

export type AIChatReply = {
  html: string
  previewId: string
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '')
  .trim()
  .replace(/\/+$/, '')

function apiUrl(path: string): string {
  return API_BASE_URL ? `${API_BASE_URL}${path}` : path
}

const AI_REQUEST_TIMEOUT_MS = 135_000
const AI_DEBUGGER_TIMEOUT_MS = 135_000
const AI_CHAT_TIMEOUT_MS = 195_000
const AI_SOLVER_TIMEOUT_MS = 195_000
const AI_EXPLAINER_TIMEOUT_MS = 195_000

function getAIHttpErrorMessage(status: number, serverMessage?: string): string {
  if (status === 401) {
    return 'Bạn cần đăng nhập để sử dụng tính năng AI. Vui lòng đăng nhập lại rồi thử lại.'
  }
  if (status === 413) {
    return (
      serverMessage ||
      'Dữ liệu hoặc tệp đính kèm quá lớn (vượt giới hạn máy chủ). Vui lòng rút gọn rồi thử lại.'
    )
  }
  if (status === 429) {
    return (
      serverMessage ||
      'Bạn đang gửi quá nhiều yêu cầu. Vui lòng chờ một lát rồi thử lại.'
    )
  }
  if (status === 502) {
    return 'Máy chủ AI tạm thời gặp lỗi kết nối (502). Vui lòng thử lại sau.'
  }
  if (status === 503) {
    return (
      serverMessage ||
      'Dịch vụ AI tạm thời không khả dụng (503). Vui lòng thử lại sau.'
    )
  }
  if (status === 504) {
    return 'Máy chủ AI phản hồi quá thời gian (504). Vui lòng thử lại.'
  }
  return serverMessage || 'Yêu cầu AI thất bại.'
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  if (!text.trim()) return null
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
    return null
  } catch {
    return null
  }
}

async function postAI<T>(
  path: string,
  body: unknown,
  signal?: AbortSignal,
  timeoutMs = AI_REQUEST_TIMEOUT_MS,
): Promise<T> {
  const controller = new AbortController()
  let timedOut = false
  let timeoutId: ReturnType<typeof globalThis.setTimeout> | undefined

  const handleCallerAbort = () => {
    controller.abort(signal?.reason)
  }

  if (signal?.aborted) {
    controller.abort(signal.reason)
  } else {
    if (signal) {
      signal.addEventListener('abort', handleCallerAbort, { once: true })
    }
    timeoutId = globalThis.setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)
  }

  let response: Response
  let rawText: string
  try {
    try {
      const isFormData = body instanceof FormData
      response = await fetch(apiUrl(path), {
        method: 'POST',
        headers: isFormData ? undefined : { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: isFormData ? body : JSON.stringify(body),
        signal: controller.signal,
      })
    } catch (error) {
      if (timedOut) {
        throw new Error('Yêu cầu AI quá thời gian chờ. Vui lòng thử lại.')
      }
      if (
        (error instanceof Error && error.name === 'AbortError') ||
        signal?.aborted
      ) {
        throw error
      }
      throw new Error('Không kết nối được backend AI. Hãy kiểm tra server rồi thử lại.')
    }

    try {
      rawText = await response.text()
    } catch (error) {
      if (timedOut) {
        throw new Error('Yêu cầu AI quá thời gian chờ. Vui lòng thử lại.')
      }
      if (
        (error instanceof Error && error.name === 'AbortError') ||
        signal?.aborted
      ) {
        throw error
      }
      throw new Error('Backend AI trả về phản hồi không hợp lệ.')
    }
  } finally {
    if (timeoutId !== undefined) {
      globalThis.clearTimeout(timeoutId)
    }
    if (signal) {
      signal.removeEventListener('abort', handleCallerAbort)
    }
  }

  const parsed = parseJsonObject(rawText)
  const errorObject =
    parsed && parsed.error && typeof parsed.error === 'object'
      ? (parsed.error as Record<string, unknown>)
      : null
  const serverMessage =
    errorObject && typeof errorObject.message === 'string'
      ? errorObject.message.trim()
      : undefined

  if (!response.ok) {
    throw new Error(getAIHttpErrorMessage(response.status, serverMessage))
  }
  if (!parsed) {
    throw new Error('Backend AI trả về phản hồi không hợp lệ.')
  }
  if (!('data' in parsed) || parsed.data === undefined || parsed.data === null) {
    throw new Error('Backend AI không trả về dữ liệu.')
  }
  return parsed.data as T
}

const shortestPathSample = `# Đường đi ngắn nhất

Cho đồ thị có hướng gồm n đỉnh và m cạnh có trọng số không âm. Hãy tìm
độ dài đường đi ngắn nhất từ đỉnh s đến đỉnh t. Nếu không tồn tại đường đi,
in ra -1.

## Input
- Dòng đầu gồm n, m.
- m dòng tiếp theo gồm u, v, w, mô tả cạnh có hướng u -> v trọng số w.
- Dòng cuối gồm s, t.

## Output
In độ dài đường đi ngắn nhất, hoặc -1 nếu không thể tới t.

## Ràng buộc
1 ≤ n ≤ 100 000; 0 ≤ m ≤ 200 000; 0 ≤ w ≤ 10⁹.

Ví dụ:
\`\`\`text
5 7
1 2 4
1 3 1
3 2 2
2 5 1
3 4 5
4 5 1
2 4 1
1 5
\`\`\`

Kết quả: 4`

const debuggerCppSample = `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    cin >> n;
    vector<int> values(n);
    for (int i = 1; i <= n; ++i) {
        cin >> values[i];
    }

    int total = 0;
    for (int value : values) total += value;

    int risingPairs = 0;
    for (int i = 0; i < n - 2; ++i) {
        if (values[i] < values[i + 1]) ++risingPairs;
    }

    cout << total << ' ' << risingPairs << '\\n';
    return 0;
}`

const debuggerSample: DebuggerSample = {
  language: 'cpp',
  code: debuggerCppSample,
  statement:
    'Cho n số nguyên với 1 ≤ n ≤ 200 000 và |aᵢ| ≤ 10⁹. In tổng dãy và số cặp liền kề tăng nghiêm ngặt.',
  failedTests: [
    {
      input: '3\n1 2 3',
      expected: '6 2',
      actual: 'Không xác định (truy cập ngoài mảng)',
    },
  ],
  issues: [
    {
      id: 'array-index',
      kind: 'Chỉ số mảng',
      line: 12,
      anchor: '        cin >> values[i];',
      confidence: 'high',
      explanation:
        'Mảng có n phần tử nhưng vòng lặp chạy từ 1 đến n. Khi i = n, chương trình ghi vào values[n], nằm ngoài chỉ số hợp lệ 0 đến n - 1.',
      reproduction: '1\n7',
      fix: {
        before: '    for (int i = 1; i <= n; ++i) {\n        cin >> values[i];\n    }',
        after: '    for (int i = 0; i < n; ++i) {\n        cin >> values[i];\n    }',
      },
    },
    {
      id: 'integer-overflow',
      kind: 'Tràn số',
      line: 16,
      anchor: '    for (int value : values) total += value;',
      confidence: 'medium',
      explanation:
        'Với tối đa 200 000 phần tử, tổng có thể lớn hơn giới hạn của int 32-bit. Dùng long long cho biến tổng để giữ đủ miền giá trị.',
      reproduction: '3\n1000000000 1000000000 1000000000',
      fix: {
        before: '    int total = 0;',
        after: '    long long total = 0;',
      },
    },
    {
      id: 'boundary-condition',
      kind: 'Sai thuật toán',
      line: 19,
      anchor: '    for (int i = 0; i < n - 2; ++i) {',
      confidence: 'low',
      explanation:
        'Điều kiện hiện tại bỏ qua cặp cuối cùng. Nếu mục tiêu là đếm mọi cặp liền kề tăng, vòng lặp phải chạy đến i = n - 2.',
      reproduction: '3\n1 2 3',
      fix: {
        before: '    for (int i = 0; i < n - 2; ++i) {',
        after: '    for (int i = 0; i < n - 1; ++i) {',
      },
    },
  ],
  notes: [
    'Kết quả và các lỗi trên là dữ liệu minh họa, không phải kết quả chạy compiler thật.',
  ],
}

const savedSolverSolutions: {
  id: string
  projectId: string
  statement: string
  language: SolverLanguage
  code: string
}[] = []

const wait = (duration: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, duration))

function summarizeStatement(statement: string, fallback: string): string {
  const firstLine = statement
    .split(/\r?\n/)
    .map((line) => line.replace(/^#+\s*/, '').trim())
    .find(Boolean)
  if (!firstLine) return fallback
  return firstLine.length > 64 ? `${firstLine.slice(0, 61)}…` : firstLine
}

export const api = {
  async getProjects(): Promise<Project[]> {
    return projectStore.list()
  },

  async getProject(id: string): Promise<Project> {
    return projectStore.get(id)
  },

  async createProject(input: CreateProjectInput): Promise<Project> {
    const project = projectStore.create(input)
    activityStore.record({
      tool: 'projects',
      kind: 'created',
      title: 'Tạo dự án mới',
      detail: project.name,
      projectName: project.name,
    })
    return project
  },

  async updateProject(
    id: string,
    input: UpdateProjectInput,
  ): Promise<Project> {
    return projectStore.update(id, input)
  },

  async duplicateProject(id: string): Promise<Project> {
    const duplicate = projectStore.duplicate(id)
    activityStore.record({
      tool: 'projects',
      kind: 'created',
      title: 'Nhân bản dự án',
      detail: duplicate.name,
      projectName: duplicate.name,
    })
    return duplicate
  },

  async deleteProject(id: string): Promise<void> {
    projectStore.delete(id)
  },

  async exportProject(id: string): Promise<Blob> {
    const project = await this.getProject(id)
    const archive = zipSync({
      'project.json': strToU8(JSON.stringify(project, null, 2)),
    })
    return new Blob([archive], { type: 'application/zip' })
  },

  async getSolverSample(): Promise<string> {
    return shortestPathSample
  },

  async getDebuggerSample(): Promise<DebuggerSample> {
    await wait(160)
    return {
      ...debuggerSample,
      failedTests: debuggerSample.failedTests.map((test) => ({ ...test })),
      issues: debuggerSample.issues.map((issue) => ({
        ...issue,
        fix: { ...issue.fix },
      })),
      notes: [...debuggerSample.notes],
    }
  },

  async analyzeDebuggerCode(
    input: {
      code: string
      language: CodeLanguage
      statement: string
      failedTests: DebuggerTestCase[]
    },
    signal: AbortSignal,
    attachment?: File | null,
  ): Promise<DebuggerAnalysis> {
    if (!input.code.trim()) throw new Error('Hãy nhập code trước khi tìm lỗi.')
    let result: DebuggerAnalysis
    if (!attachment) {
      const payload = {
        code: input.code,
        language: input.language,
        statement: input.statement,
        failedTests: input.failedTests,
      }
      result = await postAI<DebuggerAnalysis>(
        '/api/v1/ai/debugger/analyze',
        payload,
        signal,
        AI_DEBUGGER_TIMEOUT_MS,
      )
    } else {
      if (attachment.size > 8 * 1024 * 1024) {
        throw new Error('Tệp đính kèm vượt quá giới hạn 8 MB.')
      }
      const body = new FormData()
      body.append('code', input.code)
      body.append('language', input.language)
      body.append('statement', input.statement)
      body.append('failedTests', JSON.stringify(input.failedTests))
      body.append('attachment', attachment, attachment.name)
      result = await postAI<DebuggerAnalysis>(
        '/api/v1/ai/debugger/analyze-with-attachment',
        body,
        signal,
        AI_DEBUGGER_TIMEOUT_MS,
      )
    }
    if (result.kind === 'findings') {
      activityStore.record({
        tool: 'review',
        kind: result.issues.length > 0 ? 'issue' : 'completed',
        title: 'Phân tích lỗi mã nguồn',
        detail: `${result.issues.length} lỗi phát hiện · ${input.language.toUpperCase()}`,
      })
    } else if (result.kind === 'no-clear-findings') {
      activityStore.record({
        tool: 'review',
        kind: 'completed',
        title: 'Rà soát mã nguồn',
        detail: `Chưa thấy lỗi rõ ràng · ${input.language.toUpperCase()}`,
      })
    }
    return result
  },

  async chatWithAI(
    input: {
      variant: 'solver' | 'debugger'
      context: string
      messages: {
        role: 'user' | 'assistant'
        content: string
        html?: string
      }[]
    },
    signal?: AbortSignal,
  ): Promise<AIChatReply> {
    return postAI('/api/v1/ai/chat', input, signal, AI_CHAT_TIMEOUT_MS)
  },

  chatHtmlUrl(previewId: string): string {
    return apiUrl(`/api/v1/ai/chat-html/${encodeURIComponent(previewId)}`)
  },

  async checkChatHtmlPreview(previewId: string, signal?: AbortSignal): Promise<boolean> {
    try {
      const response = await fetch(this.chatHtmlUrl(previewId), {
        method: 'HEAD',
        credentials: 'include',
        cache: 'no-store',
        signal,
      })
      return response.ok
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') throw error
      throw new Error('Không thể kết nối để tải bản xem trước HTML.')
    }
  },

  async solveProblem(
    input: SolverInput,
    signal: AbortSignal,
    attachment?: File | null,
  ): Promise<SolverResponse> {
    const statement = input.statement.trim()
    if (!statement && !attachment) {
      throw new Error('Hãy nhập đề bài hoặc đính kèm một tệp trước khi bắt đầu.')
    }
    if (statement.length > 12000) {
      throw new Error('Đề bài quá dài. Hãy rút gọn còn tối đa 12.000 ký tự.')
    }
    let response: SolverResponse
    if (!attachment) {
      response = await postAI(
        '/api/v1/ai/solver/solve',
        { ...input, statement },
        signal,
        AI_SOLVER_TIMEOUT_MS,
      )
    } else {
      if (attachment.size > 8 * 1024 * 1024) {
        throw new Error('Tệp đính kèm vượt quá giới hạn 8 MB.')
      }
      const body = new FormData()
      body.append('statement', statement)
      body.append('language', input.language)
      body.append('timeLimit', String(input.timeLimit))
      body.append('memoryLimit', String(input.memoryLimit))
      if (input.clarifications?.length) {
        body.append('clarifications', JSON.stringify(input.clarifications))
      }
      body.append('attachment', attachment, attachment.name)
      response = await postAI(
        '/api/v1/ai/solver/solve-with-attachment',
        body,
        signal,
        AI_SOLVER_TIMEOUT_MS,
      )
    }
    activityStore.record({
      tool: 'solver',
      kind: 'completed',
      title: 'Giải bài toán bằng AI',
      detail: summarizeStatement(
        statement,
        attachment?.name ?? 'Bài toán mới',
      ),
    })
    return response
  },

  async generateSolverExplainer(
    input: SolverExplainerInput,
    signal: AbortSignal,
  ): Promise<{ previewId: string }> {
    const result = await postAI<{ previewId: string }>(
      '/api/v1/ai/solver/explainer',
      input,
      signal,
      AI_EXPLAINER_TIMEOUT_MS,
    )
    activityStore.record({
      tool: 'solver',
      kind: 'completed',
      title: 'Tạo giải thích trực quan HTML',
      detail: summarizeStatement(input.problemStatement, 'Bài toán hiện tại'),
    })
    return result
  },

  async saveSolverSolution(input: {
    projectId: string
    statement: string
    language: SolverLanguage
    code: string
  }): Promise<{ id: string; projectName: string }> {
    const project = await this.getProject(input.projectId)
    const saved = {
      id: crypto.randomUUID(),
      projectId: input.projectId,
      statement: input.statement,
      language: input.language,
      code: input.code,
    }
    savedSolverSolutions.push(saved)
    activityStore.record({
      tool: 'projects',
      kind: 'completed',
      title: 'Lưu lời giải vào dự án',
      detail: project.name,
      projectName: project.name,
    })
    return { id: saved.id, projectName: project.name }
  },
}
