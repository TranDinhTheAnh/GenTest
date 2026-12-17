import type {
  SolverHint,
  SolverVideoScene,
  SolverVideoVisualization,
} from '../../../shared/src/solver.js'

/**
 * Lớp phục hồi cho phản hồi của AI giải bài.
 * Mục tiêu: mọi đề bài đều nhận được kết quả, dù AI trả sai định dạng.
 *
 * Thứ tự: parse khoan dung -> chuẩn hoá -> retry sửa lỗi -> fallback văn bản.
 * Các lỗi hạ tầng (thiếu key, timeout, client huỷ) KHÔNG bị nuốt ở đây.
 */

export type CodeByLanguage = { cpp17: string; python: string; pascal: string }

export type SolverResult = {
  /** Lời chào mở đầu gần gũi (xưng hô mình – bạn) trước khi mở các bước gợi ý. */
  coachIntro: string
  /** Danh sách 3–5 gợi ý nối tiếp nhau; người học mở hết mới xem lời giải đầy đủ. */
  hints: SolverHint[]
  /** Lời giải đầy đủ dạng HTML; ý tưởng và chứng minh nằm trong đây. */
  html: string
  problemStatement: string
  summary: string
  constraints: { label: string; value: string }[]
  targetComplexity: string
  complexity: { time: string; memory: string }
  code: CodeByLanguage
  bruteForceCode: CodeByLanguage
  examples: { input: string; expected: string }[]
  videoScenes: SolverVideoScene[]
  /** true nếu kết quả được dựng từ văn bản thô vì AI không trả đúng JSON */
  degraded?: boolean
  rawText?: string
}

export type SolverPayload =
  | { kind: 'clarification'; questions: string[] }
  | { kind: 'result'; result: SolverResult }

export type ModelReply = { content: string; finishReason?: string | null }
export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: unknown }

/* ------------------------------------------------------------------ */
/* 1. Parse khoan dung                                                  */
/* ------------------------------------------------------------------ */

/** Chuẩn hóa công thức toán sang LaTeX nằm trong $...$ hoặc $$...$$.
 * Không đổi nội dung trong code fence, inline code hoặc math đã có delimiter.
 */
export function normalizeSolverMath(text: string): string {
  const superscripts: Record<string, string> = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5',
    '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  }

  const protectedSegments =
    /(```[\s\S]*?```|`[^`\n]*`|\$\$[\s\S]*?\$\$|\$(?:\\.|[^$\n])+?\$)/g

  return text
    .split(protectedSegments)
    .map((segment) => {
      if (
        segment.startsWith('`') ||
        segment.startsWith('$')
      ) return segment

      let normalized = segment
        .replace(/\\\[([\s\S]*?)\\\]/g, (_m, expression: string) => `$$${expression}$$`)
        .replace(/\\\(([\s\S]*?)\\\)/g, (_m, expression: string) => `$${expression}$`)

      const inequalityPlaceholders: string[] = []
      normalized = normalized.replace(
        /(?<![$\w])([A-Za-z0-9_{}^]+)\s*(?:<=|≤|>=|≥|<|>)\s*([A-Za-z0-9_{}^]+(?:\s*(?:<=|≤|>=|≥|<|>)\s*[A-Za-z0-9_{}^]+)*)/g,
        (_m: string) => {
          const latex = _m
            .replace(/<=/g, ' \\le ')
            .replace(/≤/g, ' \\le ')
            .replace(/>=/g, ' \\ge ')
            .replace(/≥/g, ' \\ge ')
            .replace(/</g, ' < ')
            .replace(/>/g, ' > ')
            .replace(/\s+/g, ' ')
            .trim()
          const placeholder = `\uE000${inequalityPlaceholders.length}\uE001`
          inequalityPlaceholders.push(`$${latex.trim()}$`)
          return placeholder
        },
      )

      normalized = normalized.replace(
        /(?<![$\w])(?:O|Ω|Theta|Θ)\s*\([^()\n]+\)(?![$\w])/g,
        (expression) => `$${expression.trim().replace(/<=/g, '\\le ').replace(/>=/g, '\\ge ')}$`,
      )

      normalized = normalized.replace(/([0-9A-Za-z]+)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)(?!\))/g,
        (_m, base: string, exponent: string) => {
          const power = Array.from(exponent)
            .map((char) => superscripts[char] ?? '')
            .join('')
          return `$${base}${power.length === 1 ? `^${power}` : `^{${power}}`}$`
        })

      normalized = normalized.replace(
        /(?<![$\w])([A-Za-z][A-Za-z0-9]*|\d+(?:\.\d+)?)\^(\{[^{}]+\}|[A-Za-z0-9]+)(?!\))/g,
        (_m, base: string, exponent: string) =>
          `$${base}^{${exponent.replace(/^\{|\}$/g, '')}}$`,
      )

      normalized = normalized
        .replace(/≤/g, '\\le ')
        .replace(/≥/g, '\\ge ')
        .replace(/×/g, '\\times ')
        .replace(/−/g, '-')
        .replace(/([0-9A-Za-z]+)\s*<=\s*([0-9A-Za-z]+(?:\^\\?\{?[0-9A-Za-z]+\}?)?)/g,
          '$1 \\le $2')
        .replace(/([0-9A-Za-z]+)\s*>=\s*([0-9A-Za-z]+)/g,
          '$1 \\ge $2')

      inequalityPlaceholders.forEach((value, index) => {
        normalized = normalized.replace(`\uE000${index}\uE001`, value)
      })

      return normalized
    })
    .join('')
}

/** Đóng chuỗi/ngoặc còn dở và bỏ dấu phẩy thừa (JSON bị cắt hoặc hơi sai). */
export function repairJson(text: string): string {
  let out = ''
  const stack: string[] = []
  let inString = false
  let escaped = false

  for (const ch of text) {
    if (inString) {
      out += ch
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') {
      inString = true
      out += ch
    } else if (ch === '{' || ch === '[') {
      stack.push(ch === '{' ? '}' : ']')
      out += ch
    } else if (ch === '}' || ch === ']') {
      out = out.replace(/,\s*$/, '')
      if (stack[stack.length - 1] === ch) stack.pop()
      out += ch
    } else {
      out += ch
    }
  }

  if (inString) out += escaped ? '\\"' : '"'
  // Cắt cụt giữa "key": hoặc sau dấu phẩy -> làm gọn trước khi đóng ngoặc.
  out = out.replace(/,\s*$/, '').replace(/"[^"\\]*"\s*:\s*$/, '').replace(/,\s*$/, '')
  while (stack.length) out += stack.pop()
  // Dấu phẩy thừa trước ngoặc đóng (ngoài chuỗi, xấp xỉ an toàn vì đã qua bước trên)
  return out
}

/** Lấy object JSON đầu tiên trong văn bản bất kỳ (có rào ```json, lời dẫn, v.v.). */
export function extractJson(text: string): unknown {
  const cleaned = text.replace(/^\uFEFF/, '')
  const start = cleaned.indexOf('{')
  if (start === -1) throw new Error('Không tìm thấy JSON trong phản hồi.')

  // Quét cân bằng ngoặc, có nhận biết chuỗi.
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '{') depth++
    else if (ch === '}' && --depth === 0) {
      const slice = cleaned.slice(start, i + 1)
      try {
        return JSON.parse(slice)
      } catch {
        return JSON.parse(repairJson(slice))
      }
    }
  }
  // Không cân bằng => thường là bị cắt.
  return JSON.parse(repairJson(cleaned.slice(start)))
}

/* ------------------------------------------------------------------ */
/* 2. Chuẩn hoá thay vì từ chối                                         */
/* ------------------------------------------------------------------ */

const rawString = (v: unknown, fallback = ''): string =>
  typeof v === 'string' ? v : v == null ? fallback : Array.isArray(v) ? v.join('\n') : String(v)

const asString = (v: unknown, fallback = ''): string =>
  normalizeSolverMath(rawString(v, fallback))

const asStringArray = (v: unknown): string[] => {
  if (Array.isArray(v)) return v.map((x) => asString(x)).filter((s) => s.trim() !== '')
  const s = asString(v)
  return s.trim() ? [s] : []
}

const pick = (obj: Record<string, unknown>, ...keys: string[]): unknown => {
  for (const k of keys) if (obj[k] !== undefined && obj[k] !== null) return obj[k]
  return undefined
}

function normalizeCode(v: unknown): CodeByLanguage {
  if (typeof v === 'string') return { cpp17: v, python: '', pascal: '' }
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return {
    cpp17: rawString(pick(o, 'cpp17', 'cpp', 'c++', 'cpp14', 'cpp20')),
    python: rawString(pick(o, 'python', 'py', 'python3')),
    pascal: rawString(pick(o, 'pascal', 'pas')),
  }
}

export function normalizeVideoScenes(value: unknown): SolverVideoScene[] {
  if (!Array.isArray(value)) return []

  const isVisualizationKind = (
    value: unknown,
  ): value is SolverVideoVisualization['kind'] =>
    value === 'sequence' ||
    value === 'steps' ||
    value === 'formula' ||
    value === 'text'
  return value.slice(0, 7).flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return []
    const scene = entry as Record<string, unknown>
    const rawVisual =
      scene.visualization && typeof scene.visualization === 'object'
        ? (scene.visualization as Record<string, unknown>)
        : {}
    const title = asString(scene.title).trim()
    const narration = asString(scene.narration).trim()
    const label = asString(rawVisual.label).trim()
    if (!title || !narration || !label) return []

    const items = asStringArray(rawVisual.items).slice(0, 10)
    const kind = isVisualizationKind(rawVisual.kind) ? rawVisual.kind : 'text'
    const formula = asString(rawVisual.formula).trim()
    const effectiveKind =
      (kind === 'sequence' || kind === 'steps') && items.length === 0
        ? 'text'
        : kind === 'formula' && !formula
          ? 'text'
          : kind
    const validIndex = (index: unknown): index is number =>
      typeof index === 'number' &&
      Number.isInteger(index) &&
      index >= 0 &&
      index < items.length
    const highlights = Array.isArray(rawVisual.highlights)
      ? rawVisual.highlights.filter(validIndex).slice(0, 10)
      : []
    const pointers = Array.isArray(rawVisual.pointers)
      ? rawVisual.pointers.flatMap((pointer) => {
          if (!pointer || typeof pointer !== 'object' || Array.isArray(pointer)) return []
          const record = pointer as Record<string, unknown>
          const pointerLabel = asString(record.label).trim()
          return pointerLabel && validIndex(record.index)
            ? [{ label: pointerLabel.slice(0, 20), index: record.index }]
            : []
        }).slice(0, 4)
      : []

    return [{
      title,
      narration,
      visualization: {
        kind: effectiveKind,
        label,
        items,
        highlights,
        pointers,
        formula,
      },
    }]
  })
}

const DEFAULT_COACH_INTRO =
  'Mình đã đọc xong đề rồi. Bài này rất đáng để bạn tự nghĩ từng bước — mình sẽ đưa lần lượt từng gợi ý nhỏ, mở hết là mình gửi trọn bài giải đầy đủ cho bạn đối chiếu nhé.'

export function normalizeHints(value: unknown): SolverHint[] {
  if (!Array.isArray(value)) return []
  const hints: SolverHint[] = []
  for (const entry of value.slice(0, 6)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
    const record = entry as Record<string, unknown>
    const title = asString(pick(record, 'title', 'heading', 'label')).trim()
    const content = asString(pick(record, 'content', 'body', 'text', 'hint')).trim()
    const question = asString(pick(record, 'question', 'prompt', 'nudge')).trim()
    if (!content) continue
    const step = hints.length + 1
    hints.push({
      step,
      title: title || `Gợi ý bước ${step}`,
      content,
      question,
    })
  }
  return hints
}

function buildFallbackHints(input: {
  summary: string
  targetComplexity: string
  complexity: { time: string; memory: string }
}): SolverHint[] {
  const summaryText = input.summary.trim()
  const targetText = input.targetComplexity.trim() || input.complexity.time.trim()
  return [
    {
      step: 1,
      title: 'Hiểu đề và thử với một ví dụ nhỏ',
      content: summaryText
        ? `Trước hết mình cùng tóm gọn lại bài nhé: ${summaryText} Bạn thử lấy ngay một bộ số thật nhỏ từ đề, nháp bằng tay để chắc chắn mình đã hiểu đúng dữ liệu vào và yêu cầu đầu ra.`
        : 'Trước hết bạn thử đọc lại yêu cầu chính của đề và tự chạy tay trên một ví dụ thật nhỏ để nắm chắc đầu vào, đầu ra và điều kiện đặc biệt của bài nhé.',
      question: 'Nếu chưa cần tối ưu ngay, cách đơn giản nhất để bạn tìm ra đáp án cho ví dụ nhỏ là gì?',
    },
    {
      step: 2,
      title: 'Nhìn lại giới hạn để tìm điểm nghẽn',
      content: targetText
        ? `Cách làm đơn giản thường giúp mình hiểu cấu trúc bài, nhưng khi thay giới hạn lớn nhất của đề vào thì rất dễ quá thời gian. Với bài này, mình cần hướng tới độ phức tạp khoảng ${targetText}.`
        : 'Cách thử hết mọi phương án chạy rất tốt trên ví dụ nhỏ, nhưng với giới hạn lớn của đề thì số phép tính sẽ phình lên rất nhanh. Mình cần tìm cách bỏ bớt phần tính toán lặp lại không cần thiết.',
      question: 'Theo bạn, thao tác nào trong cách làm đơn giản đang bị lặp đi lặp lại nhiều nhất?',
    },
    {
      step: 3,
      title: 'Chốt hướng tối ưu và kiểm tra trường hợp biên',
      content:
        'Khi đã thấy rõ phần lặp thừa, bạn thử giữ lại đúng thông tin tối thiểu cần dùng ở bước kế tiếp và kiểm tra kỹ các trường hợp biên như dữ liệu nhỏ nhất, số lớn gây tràn kiểu dữ liệu hoặc trường hợp không có nghiệm.',
      question: 'Bạn đã đi hết các gợi ý rồi — thử tự phác khung lời giải của riêng bạn, rồi bấm mở lời giải đầy đủ để đối chiếu cùng mình nhé!',
    },
  ]
}

function normalizeResult(o: Record<string, unknown>): SolverResult {
  const complexity = (pick(o, 'complexity') ?? {}) as Record<string, unknown>
  const complexityObj =
    typeof complexity === 'string' ? { time: complexity, memory: '' } : complexity

  const summary = asString(pick(o, 'summary', 'overview'))
  const targetComplexity = asString(pick(o, 'targetComplexity', 'target'))
  const normalizedComplexity = {
    time: asString((complexityObj as Record<string, unknown>).time),
    memory: asString((complexityObj as Record<string, unknown>).memory),
  }
  const parsedHints = normalizeHints(pick(o, 'hints', 'hintSteps', 'steps'))
  const coachIntro =
    asString(pick(o, 'coachIntro', 'intro', 'greeting')).trim() || DEFAULT_COACH_INTRO

  return {
    coachIntro,
    hints:
      parsedHints.length > 0
        ? parsedHints
        : buildFallbackHints({
            summary,
            targetComplexity,
            complexity: normalizedComplexity,
          }),
    html: rawString(o.html),
    problemStatement: asString(pick(o, 'problemStatement', 'statement', 'problem')),
    summary,
    constraints: (Array.isArray(o.constraints) ? o.constraints : []).flatMap((c) => {
      if (!c || typeof c !== 'object') return []
      const r = c as Record<string, unknown>
      return [{ label: asString(pick(r, 'label', 'name')), value: asString(r.value) }]
    }),
    targetComplexity,
    complexity: normalizedComplexity,
    code: normalizeCode(pick(o, 'code', 'solution')),
    bruteForceCode: normalizeCode(pick(o, 'bruteForceCode', 'brute', 'bruteForce')),
    examples: (Array.isArray(o.examples) ? o.examples : []).flatMap((e) => {
      if (!e || typeof e !== 'object') return []
      const r = e as Record<string, unknown>
      return [{ input: asString(r.input), expected: asString(pick(r, 'expected', 'output')) }]
    }),
    videoScenes: normalizeVideoScenes(o.videoScenes),
  }
}

/** Trả về payload hợp lệ, hoặc ném Error mô tả CHÍNH XÁC thiếu gì (để đưa vào retry). */
export function normalizeSolverPayload(raw: unknown): SolverPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Phản hồi không phải một object JSON.')
  }
  const o = raw as Record<string, unknown>

  // Bóc vỏ {kind, result} hoặc {result: {...}}; chấp nhận kết quả "trần".
  const inner =
    o.result && typeof o.result === 'object' ? (o.result as Record<string, unknown>) : o

  const looksLikeClarification =
    o.kind === 'clarification' || (o.kind === undefined && Array.isArray(o.questions) && !o.html && !o.code)

  if (looksLikeClarification) {
    const questions = asStringArray(o.questions).slice(0, 3) // quá 3 câu thì cắt, không reject
    if (questions.length === 0) throw new Error('Thiếu danh sách câu hỏi làm rõ.')
    return { kind: 'clarification', questions }
  }

  const result = normalizeResult(inner)
  const missing: string[] = []
  if (!result.code.cpp17 && !result.code.python && !result.code.pascal) missing.push('code')
  if (
    !result.html ||
    !/^<!doctype html(?:\s|>)/i.test(result.html) ||
    !/<html(?:\s|>)/i.test(result.html) ||
    !/<head(?:\s|>)/i.test(result.html) ||
    !/<\/html\s*>/i.test(result.html)
  ) {
    missing.push('html')
  }
  if (missing.length) {
    throw new Error(`Thiếu trường bắt buộc: ${missing.join(', ')}.`)
  }
  return { kind: 'result', result }
}

export function parseSolverContent(content: string): SolverPayload {
  return normalizeSolverPayload(extractJson(content))
}

/* ------------------------------------------------------------------ */
/* 3 + 5. Retry sửa lỗi và fallback cuối                                */
/* ------------------------------------------------------------------ */

const MAX_REPAIR_ATTEMPTS = 2

export type RecoveryOptions = {
  messages: ChatMessage[]
  /** Gọi model. Lỗi hạ tầng (timeout, abort, 503...) cứ để ném ra. */
  callModel: (messages: ChatMessage[], opts: { jsonMode: boolean }) => Promise<ModelReply>
  /** Prompt ngắn gọn dùng khi bị cắt, ví dụ nội dung "Tạo lại lời giải từ đầu...". */
  conciseRetryMessage?: string
  onFailure?: (info: { stage: string; error: string; raw: string }) => void
}

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Dựng trang HTML tối thiểu từ văn bản thô khi AI không trả đúng JSON. */
function degradedHtml(rawText: string): string {
  const text = rawText.trim() || 'AI không trả về nội dung.'
  return (
    '<!doctype html><html lang="vi"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Lời giải</title><style>' +
    ':root{--bg:#fff;--fg:#1f2430;--mut:#667085;--line:#d5d9e2;--card:#f4f5f9}' +
    '@media(prefers-color-scheme:dark){:root{--bg:#14171f;--fg:#e8eaf0;--mut:#9aa3b5;--line:#343a49;--card:#1e222d}}' +
    'body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,"Segoe UI",sans-serif}' +
    'main{max-width:760px;margin:0 auto;padding:20px 16px 48px}' +
    'pre{white-space:pre-wrap;overflow-wrap:anywhere;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px;font:14px/1.6 ui-monospace,Consolas,monospace}' +
    '</style></head><body><main><h2>Ý tưởng</h2>' +
    `<p>AI trả lời không đúng định dạng nên hiển thị nội dung gốc.</p><pre>${escapeHtml(text)}</pre>` +
    '</main></body></html>'
  )
}

function degradedResult(rawText: string): SolverPayload {
  return {
    kind: 'result',
    result: {
      coachIntro:
        'Phản hồi vừa rồi từ AI chưa đúng định dạng từng bước, nên mình giữ nguyên nội dung gốc để bạn vẫn xem được nhé.',
      hints: [
        {
          step: 1,
          title: 'Phản hồi chưa đúng định dạng chuẩn',
          content:
            'AI chưa tách được chuỗi gợi ý riêng cho lượt này. Bạn có thể mở thẳng phần nội dung gốc bên dưới hoặc bấm thử chạy lại để nhận đủ các bước gợi ý nhé.',
          question: 'Bạn bấm mở lời giải bên dưới để xem toàn bộ nội dung AI trả về nhé.',
        },
      ],
      html: degradedHtml(rawText),
      problemStatement: '',
      summary: 'AI trả lời không đúng định dạng nên hiển thị nội dung gốc đã chuẩn hóa.',
      constraints: [],
      targetComplexity: '',
      complexity: { time: '', memory: '' },
      code: { cpp17: '', python: '', pascal: '' },
      bruteForceCode: { cpp17: '', python: '', pascal: '' },
      examples: [],
      videoScenes: [],
      degraded: true,
      rawText: normalizeSolverMath(rawText),
    },
  }
}

export async function solveWithRecovery(options: RecoveryOptions): Promise<SolverPayload> {
  const { callModel, onFailure } = options
  let messages = [...options.messages]

  let reply = await callModel(messages, { jsonMode: true })

  // Bị cắt: yêu cầu bản ngắn gọn một lần (giữ hành vi cũ), nhưng thử cứu bản cắt trước.
  if (reply.finishReason === 'length') {
    try {
      return parseSolverContent(reply.content)
    } catch (error) {
      onFailure?.({ stage: 'truncated', error: String(error), raw: reply.content })
      if (options.conciseRetryMessage) {
        messages = [
          { role: 'system', content: options.conciseRetryMessage },
          ...messages,
        ]
        reply = await callModel(messages, { jsonMode: true })
      }
    }
  }

  let lastError = ''
  for (let attempt = 0; ; attempt++) {
    try {
      return parseSolverContent(reply.content)
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error)
      onFailure?.({ stage: `parse-${attempt}`, error: lastError, raw: reply.content })
    }
    if (attempt >= MAX_REPAIR_ATTEMPTS) break

    // Retry sửa lỗi: đưa lại chính output hỏng, chỉ yêu cầu sửa định dạng.
    reply = await callModel(
      [
        ...messages,
        { role: 'assistant', content: reply.content },
        {
          role: 'user',
          content:
            `JSON không hợp lệ: ${lastError} ` +
            'Chỉ trả về JSON đã sửa theo đúng schema, giữ nguyên nội dung giải, ' +
            'không thêm lời giải thích, không dùng rào ```.',
        },
      ],
      { jsonMode: true },
    )
  }

  // Fallback cuối: hỏi lại dạng văn bản tự do; nếu vẫn lỗi thì dùng chính output đã có.
  let raw = reply.content
  try {
    const free = await callModel(
      [
        ...messages,
        {
          role: 'user',
          content:
            'Hãy trình bày lời giải bằng markdown thường (ý tưởng, chứng minh, độ phức tạp, code), không cần JSON.',
        },
      ],
      { jsonMode: false },
    )
    if (free.content.trim()) raw = free.content
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    if (error && typeof error === 'object') {
      const record = error as { code?: string; statusCode?: number }
      if (
        record.code === 'AI_NOT_CONFIGURED' ||
        record.code === 'AI_PROVIDER_TIMEOUT' ||
        record.code === 'AI_PROVIDER_UNAVAILABLE' ||
        record.code === 'AI_PROVIDER_ERROR' ||
        record.code === 'AI_RATE_LIMITED' ||
        record.statusCode === 503 ||
        record.statusCode === 504 ||
        record.statusCode === 429 ||
        record.statusCode === 502
      ) {
        throw error
      }
    }
    onFailure?.({ stage: 'fallback-call', error: String(error), raw })
  }
  return degradedResult(raw)
}
