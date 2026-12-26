import assert from 'node:assert/strict'
import { request as httpRequest } from 'node:http'
import test from 'node:test'
import type { ProjectRepository } from '../src/models/project-repository.js'
import {
  AIServiceError,
  createDeepSeekAIService,
} from '../src/services/ai-service.js'
import { createApp } from '../src/app.js'

const emptyProjectRepository: ProjectRepository = {
  async list() {
    return []
  },
  async findById() {
    return null
  },
  async create() {
    throw new Error('Not used in AI route tests.')
  },
  async update() {
    return null
  },
  async delete() {
    return false
  },
}

function createChatService(reply: unknown) {
  return createDeepSeekAIService({
    apiKey: 'chat-secret',
    fetcher: async () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(reply) } }],
        }),
        { status: 200 },
      ),
  })
}

const solverModelResult = {
  kind: 'result',
  result: {
    coachIntro:
      'Mình đã đọc xong đề rồi. Cùng đi từng gợi ý nhỏ trước khi mở lời giải đầy đủ nhé.',
    hints: [
      {
        step: 1,
        title: 'Hiểu đề với đồ thị nhỏ',
        content: 'Đề cần tìm đường đi ngắn nhất từ $s$ đến $t$ với trọng số không âm.',
        question: 'Nếu thử mọi đường đi đơn giản thì chuyện gì xảy ra khi $n$ lớn?',
      },
      {
        step: 2,
        title: 'Chọn đỉnh gần nhất trước',
        content: 'Vì mọi cạnh đều không âm, đỉnh chưa chốt có khoảng cách nhỏ nhất chắc chắn đã tối ưu.',
        question: 'Cấu trúc dữ liệu nào giúp lấy đỉnh có khoảng cách nhỏ nhất nhanh nhất?',
      },
      {
        step: 3,
        title: 'Chốt thuật toán và kiểm tra biên',
        content: 'Dùng hàng đợi ưu tiên (Dijkstra) với kiểu 64-bit và in $-1$ nếu không tới được $t$.',
        question: 'Bạn đã đi hết các gợi ý rồi — bấm mở lời giải đầy đủ để đối chiếu nhé!',
      },
    ],
    html: '<!doctype html><html><head></head><body><main><h1>Lời giải</h1></main></body></html>',
    problemStatement:
      '# Đường đi ngắn nhất\n\n## Mô tả\nTìm đường đi ngắn nhất.\n\n## Input\n```text\n1 0\n1 1\n```',
    summary: 'Tìm đường đi ngắn nhất trong đồ thị có trọng số không âm.',
    constraints: [{ label: 'Số đỉnh', value: '1 <= n <= 10' }],
    targetComplexity: 'O((n + m) log n)',
    complexity: { time: 'O((n + m) log n)', memory: 'O(n + m)' },
    code: {
      cpp17: 'int main() {}',
      python: 'print(0)',
      pascal: 'begin\n  WriteLn(0);\nend.',
    },
    bruteForceCode: {
      cpp17: 'int main() {} // brute force',
      python: 'print(0) # brute force',
      pascal: 'begin\n  WriteLn(0);\nend. { brute force }',
    },
    examples: [{ input: '1 0\n1 1', expected: '0' }],
    videoScenes: [
      {
        title: 'Xét các cạnh',
        narration: 'Ta lần lượt xét cạnh đi ra từ mỗi đỉnh.',
        visualization: {
          kind: 'steps' as const,
          label: 'Duyệt đồ thị',
          items: ['Đỉnh nguồn', 'Cạnh kề', 'Khoảng cách'],
          highlights: [0],
          pointers: [],
          formula: '',
        },
      },
    ],
  },
}

test('AI service reports missing DeepSeek key without making a network request', async () => {
  const service = createDeepSeekAIService({ apiKey: '' })
  await assert.rejects(
    service.chat({
      variant: 'solver',
      context: 'Context',
      messages: [{ role: 'user', content: 'Question' }],
    }),
    (error: unknown) =>
      error instanceof AIServiceError &&
      error.code === 'AI_NOT_CONFIGURED' &&
      error.statusCode === 503,
  )
})

test('solver service reports a missing dedicated key without making a network request', async () => {
  let requests = 0
  const service = createDeepSeekAIService({
    apiKey: 'legacy-secret',
    solverBaseUrl: 'https://solver.example/v1',
    fetcher: async () => {
      requests += 1
      throw new Error('Unexpected request.')
    },
  })

  await assert.rejects(
    service.solveProblem({
      statement: 'Tìm đường đi ngắn nhất.',
      language: 'cpp17',
      timeLimit: 1,
      memoryLimit: 256,
    }),
    (error: unknown) =>
      error instanceof AIServiceError &&
      error.code === 'AI_NOT_CONFIGURED' &&
      error.statusCode === 503 &&
      /SOLVER_AI_API_KEY/.test(error.message),
  )
  assert.equal(requests, 0)
})

test('solver service uses its dedicated model and credentials and marks examples unverified', async () => {
  const requests: {
    url: string
    body: Record<string, unknown>
    authorization: string
  }[] = []
  const fetcher: typeof fetch = async (input, init) => {
    requests.push({
      url: String(input),
      body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      authorization: new Headers(init?.headers).get('authorization') ?? '',
    })
    const content =
      requests.length === 1
        ? JSON.stringify(solverModelResult)
        : JSON.stringify({
            html: '<!doctype html><html><head></head><body><p>Phản hồi DeepSeek.</p></body></html>',
          })
    return new Response(
      JSON.stringify({
        choices: [{ message: { content } }],
      }),
      { status: 200 },
    )
  }
  const service = createDeepSeekAIService({
    apiKey: 'legacy-secret',
    model: 'deepseek-chat',
    baseUrl: 'https://legacy.example/v1/',
    solverApiKey: 'solver-secret',
    solverModel: 'occ/claude-sonnet-5-5',
    solverBaseUrl: 'https://solver.example/v1/',
    fetcher,
  })

  const result = await service.solveProblem({
    statement: 'Tìm đường đi ngắn nhất. 1 <= n <= 10.',
    language: 'cpp17',
    timeLimit: 2,
    memoryLimit: 128,
    clarifications: [
      { question: 'Giới hạn lớn nhất của n là bao nhiêu?', answer: 'n <= 10^5.' },
    ],
    attachment: {
      kind: 'image',
      name: 'problem.png',
      mimeType: 'image/png',
      dataUrl: 'data:image/png;base64,aGVsbG8=',
    },
  })

  assert.equal(requests[0].url, 'https://solver.example/v1/chat/completions')
  assert.equal(requests[0].authorization, 'Bearer solver-secret')
  assert.equal(requests[0].body.model, 'occ/claude-sonnet-5-5')
  assert.equal(
    (requests[0].body.response_format as { type?: string }).type,
    'json_schema',
  )
  assert.equal(
    (
      requests[0].body.response_format as {
        json_schema?: { name?: string; strict?: boolean }
      }
    ).json_schema?.name,
    'solver_response',
  )
  const sentSchema = (
    requests[0].body.response_format as {
      json_schema: {
        schema: {
          additionalProperties?: boolean
          oneOf: {
            additionalProperties?: boolean
            properties?: {
              result?: {
                required?: string[]
                properties?: Record<string, unknown>
              }
            }
          }[]
        }
      }
    }
  ).json_schema.schema
  assert.equal(sentSchema.additionalProperties, undefined)
  assert.ok(sentSchema.oneOf.every((variant) => variant.additionalProperties === false))
  const resultSchema = sentSchema.oneOf.find((variant) => variant.properties?.result)
    ?.properties?.result
  assert.ok(resultSchema?.required?.includes('coachIntro'))
  assert.ok(resultSchema?.required?.includes('hints'))
  assert.ok(resultSchema?.required?.includes('html'))
  assert.deepEqual(resultSchema?.properties?.html, { type: 'string', minLength: 1 })
  const messages = requests[0].body.messages as { role: string; content: unknown }[]
  assert.equal(messages[0].role, 'system')
  assert.equal(typeof messages[0].content, 'string')
  assert.match(messages[0].content as string, /"mình"[\s\S]*"bạn"/)
  assert.match(messages[0].content as string, /MỘT thuật toán duy nhất/i)
  assert.match(messages[0].content as string, /RÀ SOÁT CODE/i)
  assert.match(messages[0].content as string, /Ít nhất 3 test nhỏ/i)
  assert.match(messages[0].content as string, /không thêm hay đổi tên trường/)
  assert.match(messages[0].content as string, /problemStatement/)
  assert.match(messages[0].content as string, /HTML LỜI GIẢI \(bắt buộc\)/)
  assert.match(messages[0].content as string, /THIẾT KẾ ĐỌC/)
  assert.match(messages[0].content as string, /main rộng 100%, max-width:none/)
  assert.match(messages[0].content as string, /chữ thường tối thiểu 18px/)
  assert.match(messages[0].content as string, /mục lục bên trái từ các tiêu đề <h2>\/<h3>/)
  assert.match(messages[0].content as string, /Chốt ý tưởng &amp; Công thức/)
  assert.match(messages[0].content as string, /Chạy tay trên ví dụ &amp; Vì sao đúng/)
  assert.match(messages[0].content as string, /Lưu ý khi cài đặt &amp; Độ phức tạp/)
  assert.match(messages[0].content as string, /KHÔNG dùng nhãn \[HỎI\], \[ĐOÁN\], \[KIỂM TRA\]/)
  assert.match(messages[0].content as string, /## Input/)
  assert.match(messages[0].content as string, /<div class="formula-block">/)
  assert.match(messages[0].content as string, /các cột "Bước", "Phép tính", "Kết quả"/)
  assert.match(messages[0].content as string, /KHÔNG thêm trường JSON idea hoặc đổi schema/)
  assert.match(messages[0].content as string, /#include <bits\/stdc\+\+\.h>/)
  assert.match(messages[0].content as string, /dễ đọc với người mới học/)
  assert.match(messages[0].content as string, /dùng cin để nhập và cout để xuất/)
  assert.match(messages[0].content as string, /không dùng scanf\/printf/)
  const userContent = messages[1].content as {
    type: string
    text?: string
    image_url?: { url: string }
  }[]
  assert.equal(userContent[1].type, 'image_url')
  assert.equal(userContent[1].image_url?.url, 'data:image/png;base64,aGVsbG8=')
  assert.doesNotMatch(userContent[0].text ?? '', /base64/)
  const userPayload = JSON.parse(userContent[0].text ?? '{}') as {
    clarifications?: { question: string; answer: string }[]
  }
  assert.deepEqual(userPayload.clarifications, [
    { question: 'Giới hạn lớn nhất của n là bao nhiêu?', answer: 'n <= 10^5.' },
  ])
  assert.equal(result.kind, 'result')
  if (result.kind === 'result') {
    assert.equal(result.result.problemStatement, solverModelResult.result.problemStatement)
    assert.equal(result.result.html, solverModelResult.result.html)
    assert.equal(result.result.confidence, 'low')
    assert.equal(result.result.bruteForceStatus, 'not-run')
    assert.equal(result.result.examples[0].status, 'unverified')
    assert.match(result.result.examples[0].actual, /Chưa chạy/)
    assert.equal(result.result.videoScenes[0].visualization.kind, 'steps')
  }

  const chat = await service.chat({
    variant: 'solver',
    context: 'Bài toán',
    messages: [{ role: 'user', content: 'Giải thích thêm.' }],
  })
  assert.match(chat.html, /<p>Phản hồi DeepSeek\.<\/p>/)
  assert.equal(requests[1].url, 'https://legacy.example/v1/chat/completions')
  assert.equal(requests[1].authorization, 'Bearer legacy-secret')
  assert.equal(requests[1].body.model, 'deepseek-chat')
  assert.deepEqual(requests[1].body.response_format, { type: 'json_object' })
  const chatMessages = requests[1].body.messages as { role: string; content: string }[]
  assert.match(chatMessages[0].content, /Mọi phản hồi đều phải là một tài liệu HTML/)
  assert.match(chatMessages[0].content, /Được dùng <style> và <script> nội tuyến/)
  assert.match(chatMessages[0].content, /Tối đa 60000 ký tự HTML/)
  assert.equal(requests[1].body.max_tokens, 16000)
})

test('AI chat accepts a 30000-character HTML document with an inline script unchanged', async () => {
  const prefix = '<!doctype html><html><head></head><body>'
  const suffix = '</body></html>  '
  const scriptStart = "const note = '"
  const scriptEnd = "';"
  const script = `${scriptStart}${'x'.repeat(30000 - prefix.length - suffix.length - '<script></script>'.length - scriptStart.length - scriptEnd.length)}${scriptEnd}`
  const html = `${prefix}<script>${script}</script>${suffix}`
  assert.equal(html.length, 30000)

  assert.deepEqual(
    await createChatService({ html }).chat({
      variant: 'solver',
      context: 'Bài toán',
      messages: [{ role: 'user', content: 'Tạo trang minh họa.' }],
    }),
    { html },
  )
})

test('AI chat rejects HTML responses longer than 60000 characters', async () => {
  const prefix = '<!doctype html><html><head></head><body>'
  const suffix = '</body></html>'
  const html = `${prefix}${'x'.repeat(60001 - prefix.length - suffix.length)}${suffix}`

  await assert.rejects(
    createChatService({ html }).chat({
      variant: 'solver',
      context: 'Bài toán',
      messages: [{ role: 'user', content: 'Tạo trang minh họa.' }],
    }),
    (error: unknown) =>
      error instanceof AIServiceError &&
      error.code === 'AI_INVALID_RESPONSE' &&
      error.statusCode === 502,
  )
})

test('AI chat rejects executable content and externally loaded resources', async (context) => {
  const safeHtml = '<!doctype html><html><head></head><body></body></html>'
  const forbiddenSnippets = [
    'fetch("https://example.test")',
    '<iframe src="about:blank"></iframe>',
    '<img src="https://example.test/image.svg">',
    '<style>@import url("https://example.test/style.css");</style>',
    '<script>import("https://example.test/module.js")</script>',
  ]

  for (const snippet of forbiddenSnippets) {
    await context.test(snippet, async () => {
      const html = safeHtml.replace('</body>', `${snippet}</body>`)
      await assert.rejects(
        createChatService({ html }).chat({
          variant: 'solver',
          context: 'Bài toán',
          messages: [{ role: 'user', content: 'Tạo trang minh họa.' }],
        }),
        (error: unknown) =>
          error instanceof AIServiceError &&
          error.code === 'AI_INVALID_RESPONSE' &&
          error.statusCode === 502,
      )
    })
  }
})

test('AI chat rejects responses with additional JSON fields', async () => {
  const html = '<!doctype html><html><head></head><body></body></html>'

  await assert.rejects(
    createChatService({ html, explanation: 'extra' }).chat({
      variant: 'solver',
      context: 'Bài toán',
      messages: [{ role: 'user', content: 'Tạo trang minh họa.' }],
    }),
    (error: unknown) =>
      error instanceof AIServiceError &&
      error.code === 'AI_INVALID_RESPONSE' &&
      error.statusCode === 502,
  )
})

test('AI chat rejects HTML that does not begin with a doctype', async () => {
  const html = '<html><head></head><body></body></html>'

  await assert.rejects(
    createChatService({ html }).chat({
      variant: 'solver',
      context: 'Bài toán',
      messages: [{ role: 'user', content: 'Tạo trang minh họa.' }],
    }),
    (error: unknown) =>
      error instanceof AIServiceError &&
      error.code === 'AI_INVALID_RESPONSE' &&
      error.statusCode === 502,
  )
})

test('video storyboard generation uses the dedicated Opus model', async () => {
  const requests: { body: Record<string, unknown>; authorization: string }[] = []
  const service = createDeepSeekAIService({
    solverApiKey: 'solver-secret',
    solverModel: 'occ/claude-sonnet-5-5',
    solverBaseUrl: 'https://solver.example/v1',
    solverVideoApiKey: 'video-secret',
    fetcher: async (_input, init) => {
      requests.push({
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
        authorization: new Headers(init?.headers).get('authorization') ?? '',
      })
      return new Response(
        JSON.stringify({
          choices: [{
            message: {
              content: JSON.stringify({
                scenes: solverModelResult.result.videoScenes,
              }),
            },
          }],
        }),
        { status: 200 },
      )
    },
  })

  const scenes = await service.generateVideoScenes({
    statement: 'Cho dãy số trong ví dụ.',
    html: '<!doctype html><html><head><style>p{color:red}</style></head><body><h2>Ý tưởng</h2><p>Duyệt lần lượt từng phần tử.</p><script>var x = 1;</script></body></html>',
    code: 'for (int i = 0; i < n; ++i) {}',
    examples: [{ input: '3\\n1 2 3', expected: '3' }],
  })

  assert.equal(requests[0].body.model, 'occ/claude-opus-5-5')
  assert.equal(requests[0].authorization, 'Bearer video-secret')
  assert.equal(
    (requests[0].body.messages as { role: string }[])[0].role,
    'system',
  )
  const videoPrompt = String(
    (requests[0].body.messages as { content: unknown }[])[1].content,
  )
  assert.match(videoPrompt, /Duyệt lần lượt từng phần tử/)
  assert.doesNotMatch(videoPrompt, /var x = 1|color:red|<p>/)
  assert.equal(scenes.length, 1)
  assert.equal(scenes[0].visualization.kind, 'steps')
})

test('video storyboard generation requires its dedicated API key', async () => {
  const service = createDeepSeekAIService({
    solverApiKey: 'solver-secret',
    solverBaseUrl: 'https://solver.example/v1',
    fetcher: async () => {
      throw new Error('Video request should not reach the provider without its key.')
    },
  })

  await assert.rejects(
    service.generateVideoScenes({
      statement: 'Đề bài',
      html: '<!doctype html><html><head></head><body><p>Duyệt dãy.</p></body></html>',
      code: 'for (int i = 0; i < n; ++i) {}',
      examples: [],
    }),
    (error: unknown) =>
      error instanceof AIServiceError &&
      error.code === 'AI_NOT_CONFIGURED' &&
      /SOLVER_VIDEO_API_KEY/.test(error.message),
  )
})

test('explainer HTML generation uses the dedicated model and shared HTML validation', async () => {
  const html =
    '<!doctype html><html><head><meta charset="utf-8"></head><body><h1>Mô phỏng</h1></body></html>'
  const requests: { body: Record<string, unknown>; authorization: string }[] = []
  const service = createDeepSeekAIService({
    solverApiKey: 'solver-secret',
    solverModel: 'occ/claude-sonnet-5-5',
    solverBaseUrl: 'https://solver.example/v1',
    solverVideoApiKey: 'video-secret',
    fetcher: async (_input, init) => {
      requests.push({
        body: JSON.parse(String(init?.body)) as Record<string, unknown>,
        authorization: new Headers(init?.headers).get('authorization') ?? '',
      })
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ html }) } }],
        }),
        { status: 200 },
      )
    },
  })

  const result = await service.generateExplainerHtml({
    problemStatement: 'Tính C(n, k) mod p.',
    idea: '[ĐOÁN] Dùng quy hoạch động.',
    code: 'dp[i][j] = dp[i - 1][j - 1] + dp[i - 1][j]',
    examples: [{ input: '5 2 7', expected: '3' }],
    constraints: [{ label: 'n', value: 'n <= 8' }],
  })

  assert.deepEqual(result, { html })
  assert.equal(requests[0].body.model, 'occ/claude-opus-5-5')
  assert.equal(requests[0].authorization, 'Bearer video-secret')
  const messages = requests[0].body.messages as { role: string; content: string }[]
  assert.equal(messages[0].role, 'system')
  assert.match(messages[0].content, /iframe sandbox/)
  assert.match(messages[0].content, /"Bước"/)
  assert.match(messages[0].content, /Chạy tự động/)
  assert.match(messages[0].content, /"Làm lại"/)
  assert.match(messages[0].content, /Bạn đoán/)
  assert.match(messages[0].content, /vét cạn viết riêng bằng JavaScript/)
  assert.match(messages[0].content, /Mọi số liệu do JavaScript tính/)
  assert.match(messages[0].content, /ít nhất 17px/)
  assert.match(messages[0].content, /prefers-reduced-motion/)
  assert.match(messages[0].content, /không quá 60\.000 ký tự/)
  assert.match(messages[0].content, /không CDN, không KaTeX/)
  assert.match(messages[0].content, /<!doctype html>/)
  assert.match(messages[0].content, /KHÔNG chép nội dung/)
  assert.match(messages[1].content, /Tính C\(n, k\) mod p/)
})

test('explainer HTML generation rejects content blocked by the shared preview validator', async () => {
  const service = createDeepSeekAIService({
    solverApiKey: 'solver-secret',
    solverBaseUrl: 'https://solver.example/v1',
    solverVideoApiKey: 'video-secret',
    fetcher: async () =>
      new Response(
        JSON.stringify({
          choices: [{
            message: {
              content: JSON.stringify({
                html: '<!doctype html><html><head></head><body><script>fetch("https://example.test")</script></body></html>',
              }),
            },
          }],
        }),
        { status: 200 },
      ),
  })

  await assert.rejects(
    service.generateExplainerHtml({
      problemStatement: 'Đề bài',
      idea: '[HỎI] Cần tính kết quả.',
      code: 'return 1;',
      examples: [],
      constraints: [],
    }),
    (error: unknown) =>
      error instanceof AIServiceError &&
      error.code === 'AI_INVALID_RESPONSE' &&
      /HTML có nội dung không được phép/.test(error.message),
  )
})

test('solver retries without response_format when the provider rejects it', async () => {
  const requests: Record<string, unknown>[] = []
  const service = createDeepSeekAIService({
    solverApiKey: 'test-secret',
    solverBaseUrl: 'https://solver.example/v1',
    fetcher: async (_input, init) => {
      requests.push(JSON.parse(String(init?.body)) as Record<string, unknown>)
      if (requests.length === 1) {
        return new Response(
          JSON.stringify({ error: { message: 'response_format is not supported' } }),
          { status: 400 },
        )
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(solverModelResult) } }],
        }),
        { status: 200 },
      )
    },
  })

  const response = await service.solveProblem({
    statement: 'Tìm đường đi ngắn nhất.',
    language: 'cpp17',
    timeLimit: 1,
    memoryLimit: 256,
  })

  assert.equal(requests.length, 2)
  assert.ok('response_format' in requests[0])
  assert.ok(!('response_format' in requests[1]))
  assert.equal(response.kind, 'result')
})

test('solver recovery retries invalid text and sends it back as repair context', async () => {
  const requests: Record<string, unknown>[] = []
  let calls = 0
  const service = createDeepSeekAIService({
    solverApiKey: 'test-secret',
    solverBaseUrl: 'https://solver.example/v1',
    fetcher: async (_input, init) => {
      calls += 1
      requests.push(JSON.parse(String(init?.body)) as Record<string, unknown>)
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content:
                  calls === 1
                    ? 'Xin lỗi, không có JSON'
                    : JSON.stringify(solverModelResult),
              },
            },
          ],
        }),
        { status: 200 },
      )
    },
  })

  const response = await service.solveProblem({
    statement: 'Tìm đường đi ngắn nhất.',
    language: 'cpp17',
    timeLimit: 1,
    memoryLimit: 256,
  })

  assert.equal(response.kind, 'result')
  assert.equal(calls, 2)
  const repairMessages = requests[1].messages as { role: string; content: unknown }[]
  assert.equal(repairMessages[repairMessages.length - 2].role, 'assistant')
  assert.equal(repairMessages[repairMessages.length - 2].content, 'Xin lỗi, không có JSON')
  assert.match(String(repairMessages[repairMessages.length - 1].content), /JSON không hợp lệ/)
})

test('solver recovery returns markdown degraded text after all repair calls fail', async () => {
  let calls = 0
  const service = createDeepSeekAIService({
    solverApiKey: 'test-secret',
    solverBaseUrl: 'https://solver.example/v1',
    fetcher: async (_input, init) => {
      calls += 1
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>
      const content =
        calls < 4
          ? `rác ${calls}`
          : '## Lời giải\n\nDuyệt từng trường hợp.'
      return new Response(
        JSON.stringify({ choices: [{ message: { content } }] }),
        { status: 200 },
      )
    },
  })

  const response = await service.solveProblem({
    statement: 'Tìm đường đi ngắn nhất.',
    language: 'cpp17',
    timeLimit: 1,
    memoryLimit: 256,
  })

  assert.equal(response.kind, 'result')
  if (response.kind === 'result') {
    assert.equal(response.result.degraded, true)
    assert.match(response.result.html, /Duyệt từng trường hợp/)
  }
})

test('solver recovery normalizes missing kind and code aliases', async () => {
  const service = createDeepSeekAIService({
    solverApiKey: 'test-secret',
    solverBaseUrl: 'https://solver.example/v1',
    fetcher: async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  html: '<!doctype html><html><head></head><body>Lời giải</body></html>',
                  summary: 'Tóm tắt',
                  code: { cpp: 'int main() {}' },
                }),
              },
            },
          ],
        }),
        { status: 200 },
      ),
  })

  const response = await service.solveProblem({
    statement: 'Tìm giá trị.',
    language: 'cpp17',
    timeLimit: 1,
    memoryLimit: 256,
  })
  assert.equal(response.kind, 'result')
  if (response.kind === 'result') {
    assert.equal(response.result.code.cpp17, 'int main() {}')
  }
})

test('solver service accepts a direct result object and fenced JSON', async () => {
  const directResult = {
    ...solverModelResult.result,
    targetComplexity: 'Độ phức tạp được mô tả dài hơn 200 ký tự để xác nhận backend không còn giới hạn độ dài ký tự. '.repeat(4),
  }
  const service = createDeepSeekAIService({
    apiKey: 'test-secret',
    solverApiKey: 'test-secret',
    solverBaseUrl: 'https://solver.example/v1',
    fetcher: async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: `Phản hồi:\n\`\`\`json\n${JSON.stringify(directResult)}\n\`\`\`\nĐã hoàn tất.`,
              },
            },
          ],
        }),
        { status: 200 },
      ),
  })

  const response = await service.solveProblem({
    statement: 'Tìm đường đi ngắn nhất.',
    language: 'cpp17',
    timeLimit: 1,
    memoryLimit: 256,
  })

  assert.equal(response.kind, 'result')
  if (response.kind === 'result') {
    assert.equal(
      response.result.summary,
      'Tìm đường đi ngắn nhất trong đồ thị có trọng số không âm.',
    )
  }
})

test('solver retries once with concise output after the provider truncates a response', async () => {
  const requests: Record<string, unknown>[] = []
  let calls = 0
  const service = createDeepSeekAIService({
    solverApiKey: 'test-secret',
    solverBaseUrl: 'https://solver.example/v1',
    fetcher: async (_input, init) => {
      calls += 1
      requests.push(JSON.parse(String(init?.body)) as Record<string, unknown>)
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content:
                  calls === 1
                    ? '{"kind":"result","result":{"summary":"truncated'
                    : JSON.stringify(solverModelResult),
              },
              finish_reason: calls === 1 ? 'length' : 'stop',
            },
          ],
        }),
        { status: 200 },
      )
    },
  })

  const response = await service.solveProblem({
    statement: 'Tìm đường đi ngắn nhất.',
    language: 'cpp17',
    timeLimit: 1,
    memoryLimit: 256,
  })

  assert.equal(calls, 2)
  assert.equal(requests[0].max_tokens, 16000)
  const retryMessages = requests[1].messages as { role: string; content: string }[]
  assert.match(retryMessages[0].content, /Tạo lại lời giải từ đầu/)
  assert.equal(response.kind, 'result')
})

test('solver reports a truncated response if the concise retry is also cut off', async () => {
  const service = createDeepSeekAIService({
    solverApiKey: 'test-secret',
    solverBaseUrl: 'https://solver.example/v1',
    fetcher: async (_input, _init) =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: { content: '{"kind":"result"' },
              finish_reason: 'length',
            },
          ],
        }),
        { status: 200 },
      ),
  })

  const response = await service.solveProblem({
    statement: 'Tìm đường đi ngắn nhất.',
    language: 'cpp17',
    timeLimit: 1,
    memoryLimit: 256,
  })
  assert.equal(response.kind, 'result')
  if (response.kind === 'result') {
    assert.equal(response.result.degraded, true)
  }
})

test('solver distinguishes upstream timeout from client cancellation', async () => {
  const timeoutService = createDeepSeekAIService({
    solverApiKey: 'test-secret',
    solverBaseUrl: 'https://solver.example/v1',
    solverTimeoutMs: 10,
    fetcher: async (_input, init) =>
      new Promise((_resolve, reject) => {
        const signal = init?.signal
        if (signal?.aborted) {
          reject(signal.reason)
          return
        }
        signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
      }),
  })
  const input = {
    statement: 'Tìm đường đi ngắn nhất.',
    language: 'cpp17' as const,
    timeLimit: 1,
    memoryLimit: 256,
  }

  await assert.rejects(
    timeoutService.solveProblem(input),
    (error: unknown) =>
      error instanceof AIServiceError &&
      error.code === 'AI_PROVIDER_TIMEOUT' &&
      error.statusCode === 504,
  )

  const controller = new AbortController()
  let upstreamSignal: AbortSignal | undefined
  const cancellationService = createDeepSeekAIService({
    solverApiKey: 'test-secret',
    solverBaseUrl: 'https://solver.example/v1',
    solverTimeoutMs: 0,
    fetcher: async (_input, init) =>
      new Promise((_resolve, reject) => {
        upstreamSignal = init?.signal ?? undefined
        const signal = init?.signal
        if (signal?.aborted) {
          reject(signal.reason)
          return
        }
        signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
      }),
  })
  const pending = cancellationService.solveProblem(input, controller.signal)
  await new Promise((resolve) => setTimeout(resolve, 0))
  controller.abort(new DOMException('Client disconnected.', 'AbortError'))

  await assert.rejects(
    pending,
    (error: unknown) => error instanceof Error && error.name === 'AbortError',
  )
  assert.equal(upstreamSignal?.aborted, true)
})

test('solver timeout zero disables the backend timeout', async () => {
  const service = createDeepSeekAIService({
    solverApiKey: 'test-secret',
    solverBaseUrl: 'https://solver.example/v1',
    solverTimeoutMs: 0,
    fetcher: async (_input, init) => {
      assert.equal(init?.signal, undefined)
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(solverModelResult) } }],
        }),
        { status: 200 },
      )
    },
  })

  const response = await service.solveProblem({
    statement: 'Tìm đường đi ngắn nhất.',
    language: 'cpp17',
    timeLimit: 1,
    memoryLimit: 256,
  })
  assert.equal(response.kind, 'result')
})

test('solver service returns clarification questions without inventing a solution', async () => {
  const service = createDeepSeekAIService({
    apiKey: 'test-secret',
    solverApiKey: 'test-secret',
    solverBaseUrl: 'https://solver.example/v1',
    fetcher: async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  kind: 'clarification',
                  questions: ['Giới hạn tối đa của n là bao nhiêu?'],
                }),
              },
            },
          ],
        }),
        { status: 200 },
      ),
  })

  assert.deepEqual(
    await service.solveProblem({
      statement: 'Cho dãy số, hãy tìm kết quả.',
      language: 'python',
      timeLimit: 1,
      memoryLimit: 256,
    }),
    {
      kind: 'clarification',
      questions: ['Giới hạn tối đa của n là bao nhiêu?'],
    },
  )
})

test('solver service truncates more than three clarification questions', async () => {
  const service = createDeepSeekAIService({
    apiKey: 'test-secret',
    solverApiKey: 'test-secret',
    solverBaseUrl: 'https://solver.example/v1',
    fetcher: async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  kind: 'clarification',
                  questions: ['Câu 1?', 'Câu 2?', 'Câu 3?', 'Câu 4?'],
                }),
              },
            },
          ],
        }),
        { status: 200 },
      ),
  })

  const response = await service.solveProblem({
      statement: 'Cho dãy số, hãy tìm kết quả.',
      language: 'python',
      timeLimit: 1,
      memoryLimit: 256,
  })
  assert.deepEqual(response, {
    kind: 'clarification',
    questions: ['Câu 1?', 'Câu 2?', 'Câu 3?'],
  })
})

test('AI service sends requests to DeepSeek with Bearer auth and default model', async () => {
  let requestUrl = ''
  let requestBody: Record<string, unknown> = {}
  let authorization = ''
  const fetcher: typeof fetch = async (input, init) => {
    requestUrl = String(input)
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>
    authorization = new Headers(init?.headers).get('authorization') ?? ''
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                html: '<!doctype html><html><head></head><body><p>Giải thích ngắn.</p></body></html>',
              }),
            },
          },
        ],
      }),
      { status: 200 },
    )
  }
  const service = createDeepSeekAIService({
    apiKey: 'test-secret',
    fetcher,
  })

  const result = await service.chat({
    variant: 'solver',
    context: 'Cho n, hãy xử lý dãy.',
    messages: [{ role: 'user', content: 'Giải thích bước đầu.' }],
  })

  assert.equal(requestUrl, 'https://api.deepseek.com/chat/completions')
  assert.equal(authorization, 'Bearer test-secret')
  assert.equal(requestBody.model, 'deepseek-chat')
  assert.match(result.html, /Giải thích ngắn/)
})

test('AI debugger result anchors each issue to one exact source line', async () => {
  let prompt: Record<string, unknown> = {}
  const fetcher: typeof fetch = async (_input, init) => {
    prompt = JSON.parse(String(init?.body)) as Record<string, unknown>
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                conclusion: 'Có thể truy cập ngoài phạm vi mảng.',
                issues: [
                  {
                    kind: 'Chỉ số mảng',
                    line: 2,
                    anchor: 'return values[i];',
                    confidence: 'high',
                    explanation: 'i bắt đầu từ 1 nhưng mảng bắt đầu từ 0.',
                    reproduction: 'Dùng mảng có một phần tử.',
                    fix: {
                      before: 'return values[i];',
                      after: 'return values[i - 1];',
                    },
                  },
                ],
                notes: [],
              }),
            },
          },
        ],
      }),
      { status: 200 },
    )
  }
  const service = createDeepSeekAIService({ apiKey: 'test-secret', fetcher })
  const result = await service.analyzeDebugger({
    code: 'int get(int i) {\n  return values[i];\n}',
    language: 'cpp',
    statement: '',
    failedTests: [],
  })

  assert.deepEqual(prompt.response_format, { type: 'json_object' })
  assert.equal(result.kind, 'findings')
  if (result.kind === 'findings') {
    assert.equal(result.issues[0].line, 2)
    assert.equal(result.issues[0].anchor, 'return values[i];')
    assert.equal(result.isMock, false)
  }
})

test('solver route cancels provider work when the HTTP client disconnects', async (context) => {
  let markProviderStarted: () => void = () => {}
  let markProviderAborted: () => void = () => {}
  const providerStarted = new Promise<void>((resolve) => {
    markProviderStarted = resolve
  })
  const providerAborted = new Promise<void>((resolve) => {
    markProviderAborted = resolve
  })
  const service = createDeepSeekAIService({
    solverApiKey: 'test-secret',
    solverBaseUrl: 'https://solver.example/v1',
    solverTimeoutMs: 2000,
    fetcher: async (_input, init) =>
      new Promise((_resolve, reject) => {
        markProviderStarted()
        const signal = init?.signal
        if (!signal) {
          reject(new Error('Expected an abort signal.'))
          return
        }
        const onAbort = () => {
          markProviderAborted()
          reject(signal.reason)
        }
        if (signal.aborted) onAbort()
        else signal.addEventListener('abort', onAbort, { once: true })
      }),
  })
  const app = await createApp({
    projectRepository: emptyProjectRepository,
    aiService: service,
    logger: false,
  })
  context.after(() => app.close())

  const address = new URL(await app.listen({ host: '127.0.0.1', port: 0 }))
  const clientRequest = httpRequest({
    hostname: address.hostname,
    port: Number(address.port),
    path: '/api/v1/ai/solver/solve',
    method: 'POST',
    headers: { 'content-type': 'application/json' },
  })
  clientRequest.on('error', () => {})
  clientRequest.end(
    JSON.stringify({
      statement: 'Tìm đường đi ngắn nhất.',
      language: 'cpp17',
      timeLimit: 1,
      memoryLimit: 256,
    }),
  )

  await providerStarted
  clientRequest.destroy()
  const aborted = await Promise.race([
    providerAborted.then(() => true),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 500)),
  ])
  assert.equal(aborted, true)
})

test('AI routes validate inputs and return the configured service result', async (context) => {
  let uploadedAttachmentKind = ''
  let uploadedImageUrl = ''
  let uploadedStatement = 'not-uploaded'
  let videoStatement = ''
  let explainerIdea = ''
  let receivedClarifications: { question: string; answer: string }[] = []
  const app = await createApp({
    projectRepository: emptyProjectRepository,
    aiService: {
      async solveProblem(input) {
        uploadedStatement = input.statement
        receivedClarifications = input.clarifications ?? []
        uploadedAttachmentKind = input.attachment?.kind ?? ''
        if (input.attachment?.kind === 'image') {
          uploadedImageUrl = input.attachment.dataUrl
        }
        return {
          kind: 'clarification',
          questions: ['Hãy cung cấp giới hạn của n.'],
        }
      },
      async generateVideoScenes(input) {
        videoStatement = input.statement
        return solverModelResult.result.videoScenes
      },
      async generateExplainerHtml(input) {
        explainerIdea = input.idea
        return {
          html: '<!doctype html><html><head><meta charset="utf-8"></head><body><h1>Mô phỏng</h1></body></html>',
        }
      },
      async chat() {
        return {
          html: '<!doctype html><html><head></head><body><p>Phản hồi DeepSeek.</p></body></html>',
        }
      },
      async analyzeDebugger() {
        return {
          kind: 'no-clear-findings',
          conclusion: 'Chưa thấy lỗi rõ ràng.',
          notes: ['Cần kiểm tra thêm bằng test.'],
        }
      },
    },
    logger: false,
  })
  context.after(() => app.close())

  const solver = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/solver/solve',
    payload: {
      statement: 'Cho dãy số, hãy tìm kết quả.',
      language: 'cpp17',
      timeLimit: 1,
      memoryLimit: 256,
      clarifications: [
        { question: 'Giới hạn của n?', answer: 'n không quá 10^5.' },
      ],
    },
  })
  assert.equal(solver.statusCode, 200)
  assert.deepEqual(solver.json().data, {
    kind: 'clarification',
    questions: ['Hãy cung cấp giới hạn của n.'],
  })
  assert.deepEqual(receivedClarifications, [
    { question: 'Giới hạn của n?', answer: 'n không quá 10^5.' },
  ])

  const videoScenes = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/solver/video-scenes',
    payload: {
      statement: 'Đề bài',
      html: '<!doctype html><html><head></head><body><p>Duyệt dãy.</p></body></html>',
      code: 'for (int i = 0; i < n; ++i) {}',
      examples: [{ input: '1', expected: '1' }],
    },
  })
  assert.equal(videoScenes.statusCode, 200)
  assert.equal(videoStatement, 'Đề bài')
  assert.deepEqual(videoScenes.json().data, solverModelResult.result.videoScenes)

  const explainer = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/solver/explainer',
    payload: {
      problemStatement: 'Tính C(n, k) mod p.',
      idea: '[ĐOÁN] Dùng quy hoạch động.',
      code: 'dp[i][j] = dp[i - 1][j - 1] + dp[i - 1][j]',
      examples: [{ input: '5 2 7', expected: '3' }],
      constraints: [{ label: 'n', value: 'n <= 8' }],
    },
  })
  assert.equal(explainer.statusCode, 200)
  assert.match(explainerIdea, /\[ĐOÁN\]/)
  const explainerData = explainer.json().data as { previewId: string }
  assert.match(explainerData.previewId, /^[0-9a-f]{32}$/)
  const explainerCookie = explainer.headers['set-cookie']
  assert.ok(explainerCookie)
  const explainerCookieHeader = Array.isArray(explainerCookie)
    ? explainerCookie[0]
    : explainerCookie
  const explainerPreview = await app.inject({
    method: 'GET',
    url: `/api/v1/ai/chat-html/${explainerData.previewId}`,
    headers: { cookie: explainerCookieHeader.split(';')[0] },
  })
  assert.equal(explainerPreview.statusCode, 200)
  assert.equal(explainerPreview.headers['content-security-policy'], "default-src 'none'; connect-src 'none'; navigate-to 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'")

  const invalidVideoScenes = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/solver/video-scenes',
    payload: { statement: 'Đề bài', unexpected: true },
  })
  assert.equal(invalidVideoScenes.statusCode, 400)

  const invalidSolver = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/solver/solve',
    payload: {
      statement: 'Đề bài',
      language: 'unknown',
      timeLimit: 1,
      memoryLimit: 256,
      clarifications: [{ question: 'Giới hạn?', answer: '   ' }],
    },
  })
  assert.equal(invalidSolver.statusCode, 400)
  assert.equal(invalidSolver.json().error.code, 'VALIDATION_ERROR')

  const boundary = 'gentest-upload-boundary'
  const image = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const clarificationsJson = JSON.stringify([
    { question: 'Giới hạn của n?', answer: 'n không quá 10^5.' },
  ])
  const upload = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="statement"\r\n\r\n\r\n` +
        `--${boundary}\r\nContent-Disposition: form-data; name="language"\r\n\r\ncpp17\r\n` +
        `--${boundary}\r\nContent-Disposition: form-data; name="timeLimit"\r\n\r\n1\r\n` +
        `--${boundary}\r\nContent-Disposition: form-data; name="memoryLimit"\r\n\r\n256\r\n` +
        `--${boundary}\r\nContent-Disposition: form-data; name="clarifications"\r\n\r\n${clarificationsJson}\r\n` +
        `--${boundary}\r\nContent-Disposition: form-data; name="attachment"; filename="problem.png"\r\nContent-Type: image/png\r\n\r\n`,
    ),
    image,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ])
  const uploaded = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/solver/solve-with-attachment',
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    payload: upload,
  })
  assert.equal(uploaded.statusCode, 200)
  assert.equal(uploadedStatement, '')
  assert.equal(uploadedAttachmentKind, 'image')
  assert.match(uploadedImageUrl, /^data:image\/png;base64,/)
  assert.deepEqual(receivedClarifications, [
    { question: 'Giới hạn của n?', answer: 'n không quá 10^5.' },
  ])

  const chat = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/chat',
    payload: {
      variant: 'solver',
      context: 'Đề bài',
      messages: [{ role: 'user', content: 'Giải thích.' }],
    },
  })
  assert.equal(chat.statusCode, 200)
  const chatData = chat.json().data as { html: string; previewId: string }
  assert.equal(chatData.html, '<!doctype html><html><head></head><body><p>Phản hồi DeepSeek.</p></body></html>')
  assert.match(chatData.previewId, /^[0-9a-f]{32}$/)
  const sessionCookie = chat.headers['set-cookie']
  assert.ok(sessionCookie)
  const sessionCookieHeader = Array.isArray(sessionCookie) ? sessionCookie[0] : sessionCookie
  assert.match(sessionCookieHeader, /; HttpOnly/i)
  assert.match(sessionCookieHeader, /; SameSite=Lax/i)
  assert.match(sessionCookieHeader, /; Path=\/api\/v1\/ai/i)
  assert.match(sessionCookieHeader, /; Max-Age=3600/i)
  const chatSessionCookie = sessionCookieHeader.split(';')[0]
  const previewResponse = await app.inject({
    method: 'GET',
    url: `/api/v1/ai/chat-html/${chatData.previewId}`,
    headers: { cookie: chatSessionCookie },
  })
  assert.equal(previewResponse.statusCode, 200)
  assert.equal(previewResponse.body, chatData.html)
  assert.equal(previewResponse.headers['content-type'], 'text/html; charset=utf-8')
  assert.equal(previewResponse.headers['x-content-type-options'], 'nosniff')
  assert.equal(previewResponse.headers['referrer-policy'], 'no-referrer')
  assert.equal(previewResponse.headers['cache-control'], 'no-store')
  assert.match(
    previewResponse.headers['content-security-policy'] ?? '',
    /default-src 'none'.*form-action 'none'.*frame-ancestors 'self'/,
  )
  const previewHeadResponse = await app.inject({
    method: 'HEAD',
    url: `/api/v1/ai/chat-html/${chatData.previewId}`,
    headers: { cookie: chatSessionCookie },
  })
  assert.equal(previewHeadResponse.statusCode, 200)
  assert.equal(previewHeadResponse.body, '')
  assert.equal(previewHeadResponse.headers['content-type'], 'text/html; charset=utf-8')
  assert.equal(
    previewHeadResponse.headers['content-security-policy'],
    previewResponse.headers['content-security-policy'],
  )

  const chatHtmlApp = await createApp({
    projectRepository: emptyProjectRepository,
    aiService: createChatService({ html: '<!doctype html><html><head></head><body><script>window.ready=true</script></body></html>' }),
    logger: false,
  })
  context.after(() => chatHtmlApp.close())

  const chatWithPreview = await chatHtmlApp.inject({
    method: 'POST',
    url: '/api/v1/ai/chat',
    payload: {
      variant: 'solver',
      context: 'Bài toán',
      messages: [{ role: 'user', content: 'Tạo trang.' }],
    },
  })
  assert.equal(chatWithPreview.statusCode, 200)
  const previewReply = chatWithPreview.json().data as { html: string; previewId: string }
  assert.ok(previewReply.previewId)
  const cookie = chatWithPreview.headers['set-cookie']
  assert.ok(cookie)
  const previewCookieHeader = Array.isArray(cookie) ? cookie[0] : cookie
  const previewSessionCookie = previewCookieHeader.split(';')[0]
  const previewHtmlResponse = await chatHtmlApp.inject({
    method: 'GET',
    url: `/api/v1/ai/chat-html/${previewReply.previewId}`,
    headers: { cookie: previewSessionCookie },
  })
  assert.equal(previewHtmlResponse.statusCode, 200)
  assert.equal(previewHtmlResponse.body, previewReply.html)
  assert.equal(previewHtmlResponse.headers['content-type'], 'text/html; charset=utf-8')
  assert.match(previewHtmlResponse.headers['content-security-policy'] ?? '', /default-src 'none'/)
  assert.equal(previewHtmlResponse.headers['x-content-type-options'], 'nosniff')
  assert.equal(previewHtmlResponse.headers['referrer-policy'], 'no-referrer')

  const crossSessionPreview = await chatHtmlApp.inject({
    method: 'GET',
    url: `/api/v1/ai/chat-html/${previewReply.previewId}`,
  })
  assert.equal(crossSessionPreview.statusCode, 404)

  const previewIds = [previewReply.previewId]
  for (let index = 0; index < 20; index += 1) {
    const added = await chatHtmlApp.inject({
      method: 'POST',
      url: '/api/v1/ai/chat',
      headers: { cookie: previewSessionCookie },
      payload: {
        variant: 'solver',
        context: 'Bài toán',
        messages: [{ role: 'user', content: `Tạo trang ${index}.` }],
      },
    })
    assert.equal(added.statusCode, 200)
    previewIds.push((added.json().data as { previewId: string }).previewId)
  }
  assert.equal(previewIds.length, 21)
  const oldestPreview = await chatHtmlApp.inject({
    method: 'GET',
    url: `/api/v1/ai/chat-html/${previewIds[0]}`,
    headers: { cookie: previewSessionCookie },
  })
  assert.equal(oldestPreview.statusCode, 404)
  const newestPreview = await chatHtmlApp.inject({
    method: 'GET',
    url: `/api/v1/ai/chat-html/${previewIds[20]}`,
    headers: { cookie: previewSessionCookie },
  })
  assert.equal(newestPreview.statusCode, 200)

  const realDateNow = Date.now
  Date.now = () => realDateNow() + 60 * 60 * 1000 + 1
  try {
    const expiredPreview = await chatHtmlApp.inject({
      method: 'GET',
      url: `/api/v1/ai/chat-html/${previewIds[20]}`,
      headers: { cookie: previewSessionCookie },
    })
    assert.equal(expiredPreview.statusCode, 404)
  } finally {
    Date.now = realDateNow
  }

  const anonymousPreview = await app.inject({
    method: 'GET',
    url: `/api/v1/ai/chat-html/${chatData.previewId}`,
  })
  assert.equal(anonymousPreview.statusCode, 404)

  const htmlPrefix = '<!doctype html><html><head></head><body>'
  const htmlSuffix = '</body></html>'
  const largeHtml = `${htmlPrefix}${'x'.repeat(65000 - htmlPrefix.length - htmlSuffix.length)}${htmlSuffix}`
  const chatWithLargeHtmlHistory = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/chat',
    payload: {
      variant: 'solver',
      context: 'Đề bài',
      messages: [
        {
          role: 'assistant',
          content: 'Phản hồi HTML.',
          html: largeHtml,
        },
        { role: 'user', content: 'Chỉnh sửa trang.' },
      ],
    },
  })
  assert.equal(chatWithLargeHtmlHistory.statusCode, 200)

  const invalidChat = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/chat',
    payload: {
      variant: 'invalid',
      context: 'Đề bài',
      messages: [{ role: 'user', content: 'Giải thích.' }],
    },
  })
  assert.equal(invalidChat.statusCode, 400)
  assert.equal(invalidChat.json().error.code, 'VALIDATION_ERROR')
})

test('AI route returns an actionable error when the DeepSeek key is missing', async (context) => {
  const app = await createApp({
    projectRepository: emptyProjectRepository,
    aiService: createDeepSeekAIService({ apiKey: '' }),
    logger: false,
  })
  context.after(() => app.close())

  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/chat',
    payload: {
      variant: 'solver',
      context: 'Bài toán',
      messages: [{ role: 'user', content: 'Giải thích.' }],
    },
  })

  assert.equal(response.statusCode, 503)
  assert.equal(response.json().error.code, 'AI_NOT_CONFIGURED')
  assert.match(response.json().error.message, /DEEPSEEK_API_KEY/)
})

test('AI debugger resolves duplicate lines and small line offsets without returning 502', async () => {
  const fetcher: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                conclusion: 'Có 2 lỗi tiềm ẩn.',
                issues: [
                  {
                    kind: 'Tràn số',
                    line: 2,
                    anchor: 'int sum = 0;',
                    confidence: 'high',
                    explanation: 'Có thể tràn int khi cộng nhiều phần tử.',
                    reproduction: 'n = 100000, a[i] = 100000',
                    fix: { before: 'int sum = 0;', after: 'long long sum = 0;' },
                  },
                  {
                    kind: 'Chỉ số mảng',
                    line: 4,
                    anchor: 'return a[n];',
                    confidence: 'high',
                    explanation: 'AI lệch dòng nhưng vẫn khớp anchor.',
                    reproduction: 'n = 3',
                    fix: { before: 'return a[n];', after: 'return a[n - 1];' },
                  },
                ],
                notes: ['Đã rà soát theo mã nguồn.'],
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )

  const service = createDeepSeekAIService({ apiKey: 'test-secret', fetcher })
  const result = await service.analyzeDebugger({
    code: [
      'int f(int n, int a[]) {',
      '  int sum = 0;',
      '  {',
      '    int sum = 0;',
      '  }',
      '  return a[n];',
      '}',
    ].join('\n'),
    language: 'cpp',
    statement: 'Tính tổng mảng.',
    failedTests: [],
  })

  assert.equal(result.kind, 'findings')
  assert.equal(result.issues.length, 2)
  assert.equal(result.issues[0].line, 2)
  assert.equal(result.issues[0].anchor, 'int sum = 0;')
  assert.equal(result.issues[1].line, 6)
  assert.equal(result.issues[1].anchor, 'return a[n];')
})

test('AI debugger attachment route parses multipart upload and forwards attachment', async (context) => {
  let receivedAttachmentName = ''
  let receivedLanguage = ''
  let receivedTestsCount = 0
  const app = await createApp({
    projectRepository: emptyProjectRepository,
    aiService: {
      async solveProblem() {
        return { kind: 'clarification', questions: [] }
      },
      async generateVideoScenes() {
        return []
      },
      async generateExplainerHtml() {
        return { html: '<!doctype html><html><head></head><body></body></html>' }
      },
      async chat() {
        return { html: '<!doctype html><html><head></head><body></body></html>' }
      },
      async analyzeDebugger(input) {
        receivedAttachmentName = input.attachment?.name ?? ''
        receivedLanguage = input.language
        receivedTestsCount = input.failedTests.length
        return {
          kind: 'no-clear-findings',
          conclusion: 'Đã nhận tệp đính kèm.',
          notes: [],
        }
      },
    },
    logger: false,
  })
  context.after(() => app.close())

  const pngBytes = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00,
    0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
    0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d, 0xb0, 0x00, 0x00, 0x00,
    0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
  ])
  const form = new FormData()
  form.append('code', 'int main() { return 0; }')
  form.append('language', 'cpp')
  form.append('statement', 'Đề trong ảnh')
  form.append(
    'failedTests',
    JSON.stringify([{ input: '1', expected: '2', actual: '0' }]),
  )
  form.append(
    'attachment',
    new Blob([pngBytes], { type: 'image/png' }),
    'problem.png',
  )
  const payload = new Response(form)
  const body = Buffer.from(await payload.arrayBuffer())

  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/ai/debugger/analyze-with-attachment',
    headers: { 'content-type': payload.headers.get('content-type') ?? '' },
    payload: body,
  })

  assert.equal(response.statusCode, 200)
  assert.equal(receivedAttachmentName, 'problem.png')
  assert.equal(receivedLanguage, 'cpp')
  assert.equal(receivedTestsCount, 1)
  assert.equal(response.json().data.kind, 'no-clear-findings')
})
