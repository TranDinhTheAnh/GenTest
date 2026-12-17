import assert from 'node:assert/strict'
import test from 'node:test'
import {
  extractJson,
  normalizeSolverMath,
  parseSolverContent,
  solveWithRecovery,
  type ChatMessage,
  type ModelReply,
} from '../src/services/solver-response.js'

const good = {
  kind: 'result',
  result: {
    html: '<!doctype html><html><head></head><body><main>Lời giải</main></body></html>',
    problemStatement: '# Đề',
    summary: 'Tóm tắt',
    constraints: [{ label: 'n', value: '1 <= n <= 10' }],
    targetComplexity: 'O(n)',
    complexity: { time: 'O(n)', memory: 'O(1)' },
    code: { cpp17: 'int main(){}', python: 'print(0)', pascal: 'begin end.' },
    bruteForceCode: { cpp17: '', python: '', pascal: '' },
    examples: [{ input: '1', expected: '0' }],
    videoScenes: [
      {
        title: 'Mở rộng đối xứng',
        narration: 'Hai ký tự quanh tâm giống nhau.',
        visualization: {
          kind: 'sequence',
          label: 'Chuỗi mẫu',
          items: ['A', 'B', 'A'],
          highlights: [0, 2, 8, -1],
          pointers: [
            { label: 'i', index: 0 },
            { label: 'j', index: 8 },
          ],
          formula: '',
        },
      },
    ],
  },
}

test('extractJson: lời dẫn + rào ```json + lời kết', () => {
  const text = `Đây:\n\`\`\`json\n${JSON.stringify(good)}\n\`\`\`\nXong.`
  assert.deepEqual(extractJson(text), good)
})

test('extractJson: JSON bị cắt giữa chuỗi vẫn cứu được', () => {
  const cut = '{"kind":"result","result":{"summary":"abc","constraints":["một","hai'
  const parsed = extractJson(cut) as any
  assert.equal(parsed.result.summary, 'abc')
  assert.deepEqual(parsed.result.constraints, ['một', 'hai'])
})

test('extractJson: dấu phẩy thừa và cắt sau dấu phẩy', () => {
  assert.deepEqual(extractJson('{"a":[1,2,],"b":3,'), { a: [1, 2], b: 3 })
  assert.deepEqual(extractJson('{"a":1,"b":'), { a: 1 })
})

test('normalizeSolverMath: công thức thuần được đóng gói LaTeX chuẩn', () => {
  assert.equal(normalizeSolverMath('n <= 10^5'), '$n \\le 10^5$')
  assert.equal(normalizeSolverMath('Độ phức tạp O(n^2), giới hạn 10⁵.'), 'Độ phức tạp $O(n^2)$, giới hạn $10^5$.')
  assert.equal(normalizeSolverMath('```cpp\nint n = 100000;\n```'), '```cpp\nint n = 100000;\n```')
})

test('normalize: thiếu kind, alias tên trường', () => {
  const r = parseSolverContent(
    JSON.stringify({
      html: '<!doctype html><html><head></head><body>Lời giải</body></html>',
      summary: 's',
      solution: { cpp: 'x' },
    }),
  )
  assert.equal(r.kind, 'result')
  if (r.kind === 'result') {
    assert.equal(r.result.code.cpp17, 'x')
    assert.deepEqual(r.result.bruteForceCode, { cpp17: '', python: '', pascal: '' })
  }
})

test('normalize: preserves returned solution HTML without rewriting it', () => {
  const html =
    '<!doctype html><html><head></head><body><script>const x = 1 < 2;</script><p>A & B</p></body></html>'
  const response = parseSolverContent(
    JSON.stringify({
      result: { ...good.result, html },
    }),
  )

  assert.equal(response.kind, 'result')
  if (response.kind === 'result') {
    assert.equal(response.result.html, html)
  }
})

test('normalize: preserves prefixed idea paragraphs in the HTML schema', () => {
  const html =
    '<!doctype html><html><head></head><body><h2>Ý tưởng</h2>' +
    '<p>[HỎI] Cần tính tổ hợp nào?</p>' +
    '<p>[ĐOÁN] Từ nhận xét này suy ra công thức.</p>' +
    '<div class="formula-block">C(n, k) = n! / (k! × (n − k)!)</div>' +
    '<p>[KIỂM TRA] Bảng chạy tay khớp với vét cạn.</p></body></html>'
  const response = parseSolverContent(
    JSON.stringify({ result: { ...good.result, html } }),
  )

  assert.equal(response.kind, 'result')
  if (response.kind === 'result') {
    assert.equal(response.result.html, html)
  }
})

test('normalize: rejects a result without a complete HTML document', () => {
  assert.throws(
    () => parseSolverContent(JSON.stringify({ result: { ...good.result, html: '<p>cũ</p>' } })),
    /html/,
  )
})

test('normalize: chuẩn hóa coachIntro và chuỗi hints tuần tự cùng LaTeX', () => {
  const parsed = parseSolverContent(
    JSON.stringify({
      kind: 'result',
      result: {
        ...good.result,
        coachIntro: 'Chào bạn, mình cùng giải bài với n <= 10^5 nhé.',
        hints: [
          {
            step: 9,
            title: 'Bước mở đầu',
            content: 'Thử cách O(n^2) trước.',
            question: 'Với n <= 10^5 có kịp không?',
          },
          {
            step: 10,
            title: 'Chốt hướng',
            content: 'Giữ lại giá trị tốt nhất ở bước trước.',
            question: 'Bạn mở lời giải đầy đủ để đối chiếu nhé!',
          },
        ],
      },
    }),
  )
  assert.equal(parsed.kind, 'result')
  if (parsed.kind === 'result') {
    assert.equal(parsed.result.coachIntro, 'Chào bạn, mình cùng giải bài với $n \\le 10^5$ nhé.')
    assert.equal(parsed.result.hints.length, 2)
    assert.equal(parsed.result.hints[0].step, 1)
    assert.equal(parsed.result.hints[0].content, 'Thử cách $O(n^2)$ trước.')
    assert.equal(parsed.result.hints[0].question, 'Với $n \\le 10^5$ có kịp không?')
    assert.equal(parsed.result.hints[1].step, 2)
  }
})

test('normalize: tự tạo fallback hints khi JSON thiếu hints', () => {
  const parsed = parseSolverContent(JSON.stringify(good))
  assert.equal(parsed.kind, 'result')
  if (parsed.kind === 'result') {
    assert.ok(parsed.result.coachIntro.length > 0)
    assert.ok(parsed.result.hints.length >= 3)
    assert.equal(parsed.result.hints[0].step, 1)
  }
})

test('normalize: storyboard chỉ giữ chỉ số và con trỏ hợp lệ', () => {
  const parsed = parseSolverContent(JSON.stringify(good))
  assert.equal(parsed.kind, 'result')
  if (parsed.kind === 'result') {
    assert.deepEqual(parsed.result.videoScenes[0].visualization.highlights, [0, 2])
    assert.deepEqual(parsed.result.videoScenes[0].visualization.pointers, [
      { label: 'i', index: 0 },
    ])
  }
})

test('normalize: hơn 3 câu hỏi làm rõ thì cắt còn 3, không reject', () => {
  const r = parseSolverContent(
    JSON.stringify({ kind: 'clarification', questions: ['1?', '2?', '3?', '4?'] }),
  )
  assert.deepEqual(r, { kind: 'clarification', questions: ['1?', '2?', '3?'] })
})

function scripted(replies: (string | Error)[]) {
  const calls: { messages: ChatMessage[]; jsonMode: boolean }[] = []
  const callModel = async (messages: ChatMessage[], opts: { jsonMode: boolean }): Promise<ModelReply> => {
    calls.push({ messages, jsonMode: opts.jsonMode })
    const next = replies[calls.length - 1]
    if (next instanceof Error) throw next
    return { content: next }
  }
  return { calls, callModel }
}

test('recovery: output hỏng được gửi lại kèm lý do và sửa thành công', async () => {
  const s = scripted(['Xin lỗi, đây là lời giải: không có JSON', JSON.stringify(good)])
  const r = await solveWithRecovery({ messages: [{ role: 'user', content: 'đề' }], callModel: s.callModel })
  assert.equal(r.kind, 'result')
  assert.equal(s.calls.length, 2)
  const repair = s.calls[1].messages
  assert.equal(repair[repair.length - 2].role, 'assistant')
  assert.match(String(repair[repair.length - 1].content), /JSON không hợp lệ/)
})

test('recovery: hết lượt sửa thì trả kết quả degraded, không ném lỗi', async () => {
  const s = scripted(['rác 1', 'rác 2', 'rác 3', '## Lời giải\nDuyệt một lần.'])
  const r = await solveWithRecovery({ messages: [{ role: 'user', content: 'đề' }], callModel: s.callModel })
  assert.equal(r.kind, 'result')
  if (r.kind === 'result') {
    assert.equal(r.result.degraded, true)
    assert.match(r.result.html, /Duyệt một lần/)
    assert.match(r.result.html, /^<!doctype html>/i)
  }
  assert.equal(s.calls[3].jsonMode, false)
})

test('recovery: lỗi provider ở fallback không bị chuyển thành degraded', async () => {
  const providerError = Object.assign(new Error('timeout'), {
    code: 'AI_PROVIDER_TIMEOUT',
    statusCode: 504,
  })
  const replies = ['rác 1', 'rác 2', 'rác 3', providerError]
  const s = scripted(replies)
  await assert.rejects(
    solveWithRecovery({ messages: [], callModel: s.callModel }),
    (e: unknown) =>
      e instanceof Error &&
      (e as Error & { code?: string }).code === 'AI_PROVIDER_TIMEOUT',
  )
})

test('recovery: lỗi hạ tầng (AbortError) vẫn được ném ra', async () => {
  const abort = new DOMException('Client disconnected.', 'AbortError')
  const s = scripted([abort])
  await assert.rejects(
    solveWithRecovery({ messages: [], callModel: s.callModel }),
    (e: unknown) => e instanceof Error && e.name === 'AbortError',
  )
})
