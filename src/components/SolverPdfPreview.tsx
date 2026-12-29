import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Printer } from 'lucide-react'
import type { SolverLanguage, SolverResult } from '../lib/api'
import { solverHtmlIdeaToStaticHtml } from '../lib/solverHtml'
import './SolverPdfPreview.css'

type SharedProps = {
  problemStatement: string
  language: SolverLanguage
  timeLimit: number
  memoryLimit: number
  onClose: () => void
  renderMarkdown: (value: string) => ReactNode
  renderInlineMarkdown: (value: string) => ReactNode
}

type Props = SharedProps & (
  | { mode: 'result'; result: SolverResult }
  | { mode: 'sample'; result: null }
)

const sampleResult: Omit<SolverResult, 'bruteForceCode' | 'bruteForceStatus'> = {
  coachIntro:
    'Mình đã đọc xong đề rồi. Cùng đi qua từng gợi ý nhỏ trước khi mở lời giải đầy đủ nhé.',
  hints: [],
  problemStatement:
    '# Dãy con liên tiếp có tổng lớn nhất\n\n## Mô tả\nCho một dãy số nguyên, hãy tìm đoạn con liên tiếp không rỗng có tổng lớn nhất.\n\n## Input\n```text\n8\n-2 1 -3 4 -1 2 1 -5\n```\n\n## Output\n```text\n6\n```',
  summary:
    'Cho một dãy số nguyên, hãy tìm đoạn con liên tiếp không rỗng có tổng lớn nhất và in ra tổng đó.',
  constraints: [
    { label: 'Số phần tử', value: '1 ≤ n ≤ 2 × 10⁵' },
    { label: 'Giá trị mỗi phần tử', value: '−10⁹ ≤ aᵢ ≤ 10⁹' },
  ],
  targetComplexity: 'O(n) thời gian, O(1) bộ nhớ phụ',
  html:
    '<h2>Ý tưởng</h2><p>Duyệt dãy từ trái sang phải, đồng thời duy trì tổng lớn nhất của một đoạn kết thúc tại vị trí hiện tại. Nếu tổng trước đó âm, bắt đầu một đoạn mới tại phần tử hiện tại; ngược lại, nối phần tử vào đoạn đang xét. Cập nhật đáp án toàn cục sau mỗi bước.</p><h3>Vì sao đúng (chứng minh gọn)</h3><p>Xét đoạn con tối ưu kết thúc tại vị trí i. Đoạn này bắt đầu tại i hoặc nối tiếp đoạn con có tổng lớn nhất kết thúc tại i − 1. Nếu tổng của đoạn trước âm, nối nó chỉ làm giảm kết quả; nếu không âm, việc nối tạo ra tổng lớn nhất có thể. Lấy giá trị lớn nhất trong các vị trí cho đáp án toàn cục.</p>',
  complexity: { time: 'O(n)', memory: 'O(1)' },
  code: {
    cpp17: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    cin >> n;

    long long current, answer;
    cin >> current;
    answer = current;

    for (int i = 1; i < n; ++i) {
        long long value;
        cin >> value;
        current = max(value, current + value);
        answer = max(answer, current);
    }

    cout << answer << '\\n';
    return 0;
}`,
    python: `n = int(input())
values = list(map(int, input().split()))

current = answer = values[0]
for value in values[1:]:
    current = max(value, current + value)
    answer = max(answer, current)

print(answer)`,
    pascal: `program MaximumSubarray;
var
  n, i: LongInt;
  value, current, answer: Int64;
begin
  Read(n);
  Read(current);
  answer := current;

  for i := 2 to n do
  begin
    Read(value);
    if current < 0 then
      current := value
    else
      current := current + value;
    if current > answer then
      answer := current;
  end;

  WriteLn(answer);
end.`,
  },
  examples: [
    {
      id: 'sample-1',
      input: '8\n-2 1 -3 4 -1 2 1 -5',
      expected: '6',
      actual: '6',
      status: 'passed',
    },
    {
      id: 'sample-2',
      input: '5\n-8 -3 -6 -2 -5',
      expected: '-2',
      actual: '-2',
      status: 'passed',
    },
  ],
  confidence: 'high',
  confidenceReasons: [
    'Lập luận quy hoạch động tuyến tính bao phủ mọi vị trí kết thúc.',
    'Các ví dụ đầu vào/đầu ra đều khớp với lời giải.',
  ],
}

type CodeTokens = { main: { offset: number; type: string }[][] }

function getTokenClass(type: string) {
  const token = type.toLowerCase().split('.')[0]
  if (
    token === 'comment' ||
    token === 'keyword' ||
    token === 'string' ||
    token === 'number' ||
    token === 'type' ||
    token === 'identifier' ||
    token === 'delimiter' ||
    token === 'operator'
  ) {
    return `solver-pdf-code__token--${token}`
  }
  return ''
}

function SyntaxCode({
  code,
  tokens,
  label,
}: {
  code: string
  tokens: { offset: number; type: string }[][]
  label: string
}) {
  const lines = code.split('\n')
  return (
    <pre className="solver-pdf-code__pre" aria-label={label}>
      <code>
        {lines.map((line, lineIndex) => {
          const lineTokens = tokens[lineIndex] ?? []
          return (
            <span className="solver-pdf-code__line" key={lineIndex}>
              <span className="solver-pdf-code__line-number" aria-hidden="true">
                {lineIndex + 1}
              </span>
              <span className="solver-pdf-code__line-content">
                {lineTokens.length === 0 ? (
                  line || '\u00a0'
                ) : (
                  lineTokens.map((token, tokenIndex) => {
                    const end = lineTokens[tokenIndex + 1]?.offset ?? line.length
                    const text = line.slice(token.offset, end)
                    return (
                      <span className={getTokenClass(token.type)} key={tokenIndex}>
                        {text}
                      </span>
                    )
                  })
                )}
              </span>
            </span>
          )
        })}
      </code>
    </pre>
  )
}

function getDocumentTitle(statement: string) {
  return statement.match(/^\s*#\s+(.+)$/m)?.[1]?.trim() || 'Lời giải bài toán'
}

export default function SolverPdfPreview({
  mode,
  result,
  problemStatement,
  language,
  timeLimit,
  memoryLimit,
  onClose,
  renderMarkdown,
  renderInlineMarkdown,
}: Props) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const [codeTokens, setCodeTokens] = useState<CodeTokens>({ main: [] })
  const [tokenError, setTokenError] = useState('')
  const [isTokenizing, setIsTokenizing] = useState(true)
  const exampleResult = mode === 'sample' ? sampleResult : result
  const documentStatement =
    mode === 'sample'
      ? '# Dãy con liên tiếp có tổng lớn nhất\n\nCho một dãy số nguyên, hãy tìm đoạn con liên tiếp không rỗng có tổng lớn nhất.'
      : problemStatement.trim()
  const statementBody = documentStatement
    .replace(/^\s*#\s+[^\r\n]*(?:\r?\n|$)/, '')
    .trim()
  const title = getDocumentTitle(documentStatement)
  const selectedResult = exampleResult
  const languageLabel =
    language === 'cpp17' ? 'C++17' : language === 'python' ? 'Python 3' : 'Pascal'
  const mainCode = selectedResult.code[language]
  const tokenKey = `${language}\0${mainCode}`
  const [prevTokenKey, setPrevTokenKey] = useState(tokenKey)

  if (tokenKey !== prevTokenKey) {
    setPrevTokenKey(tokenKey)
    setIsTokenizing(true)
    setTokenError('')
    setCodeTokens({ main: [] })
  }

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.querySelector<HTMLButtonElement>('.solver-pdf-back')?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  useEffect(() => {
    const previousTitle = document.title
    document.title = `${title} - Lời giải`
    return () => {
      document.title = previousTitle
    }
  }, [title])

  useEffect(() => {
    let active = true
    void import('../editor/monacoSetup')
      .then(async ({ tokenizeSolverCode }) => {
        const main = await tokenizeSolverCode(mainCode, language === 'cpp17' ? 'cpp' : language)
        if (active) {
          setCodeTokens({ main })
          setIsTokenizing(false)
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setTokenError(
            error instanceof Error ? error.message : 'Không thể tô màu cú pháp cho mã nguồn.',
          )
          setIsTokenizing(false)
        }
      })
    return () => {
      active = false
    }
  }, [language, mainCode])

  const handlePrint = () => {
    if (!isTokenizing) window.print()
  }

  return createPortal(
    <div
      className="solver-pdf-dialog"
      role="dialog"
      aria-modal="true"
      ref={dialogRef}
      aria-labelledby="solver-pdf-preview-title"
      tabIndex={-1}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="solver-pdf-preview">
        <header className="solver-pdf-toolbar">
          <div className="solver-pdf-toolbar__heading">
            <h2 id="solver-pdf-preview-title">Xem trước tài liệu</h2>
            <p>
              Chọn “Lưu dưới dạng PDF” rồi tắt “Đầu trang và chân trang” để bỏ URL khỏi bản in.
            </p>
          </div>
          <div className="solver-pdf-toolbar__actions">
            <button type="button" className="solver-pdf-back" onClick={onClose}>
              <ArrowLeft size={17} aria-hidden="true" />
              Quay lại lời giải
            </button>
            <button
              type="button"
              className="solver-pdf-print"
              onClick={handlePrint}
              disabled={isTokenizing}
            >
              <Printer size={17} aria-hidden="true" />
              {isTokenizing ? 'Đang chuẩn bị…' : 'Tải PDF'}
            </button>
          </div>
        </header>

        <main className="solver-pdf-sheet">
          {mode === 'sample' && (
            <p className="solver-pdf-sample-notice">
              Bản mẫu minh họa — nội dung giả lập, không phải kết quả lời giải thực tế.
            </p>
          )}
          {tokenError && (
            <p className="solver-pdf-code-error" role="alert">
              Không thể tô màu cú pháp: {tokenError}. Mã nguồn vẫn có thể được in dưới dạng văn bản.
            </p>
          )}
          <header className="solver-pdf-document-heading">
            <p className="solver-pdf-document-heading__eyebrow">BÀI GIẢI</p>
            <h1>{title}</h1>
            <p>
              Ngôn ngữ: <strong>{languageLabel}</strong>
              <span aria-hidden="true"> · </span>
              Thời gian: <strong>{timeLimit} giây</strong>
              <span aria-hidden="true"> · </span>
              Bộ nhớ: <strong>{memoryLimit} MB</strong>
            </p>
          </header>

          <section className="solver-pdf-section">
            <h2><span>1.</span> Đề bài và tóm tắt</h2>
            {statementBody ? (
              <div className="solver-pdf-problem-statement">
                {renderMarkdown(statementBody)}
              </div>
            ) : !documentStatement ? (
              <p className="solver-pdf-source-note">
                Đề bài được cung cấp qua tệp đính kèm; nội dung tóm tắt được trình bày bên dưới.
              </p>
            ) : null}
            <div className="solver-pdf-summary">
              <h3>Tóm tắt</h3>
              {renderMarkdown(selectedResult.summary)}
            </div>
          </section>

          <section className="solver-pdf-section">
            <h2><span>2.</span> Phân tích ràng buộc</h2>
            <table className="solver-pdf-table solver-pdf-constraints">
              <thead>
                <tr><th>Đại lượng</th><th>Giới hạn</th></tr>
              </thead>
              <tbody>
                {selectedResult.constraints.map((constraint, index) => (
                  <tr key={`${constraint.label}-${index}`}>
                    <th scope="row">{renderInlineMarkdown(constraint.label)}</th>
                    <td>{renderInlineMarkdown(constraint.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="solver-pdf-resource-limits">
              Giới hạn chạy: {timeLimit} giây, {memoryLimit} MB.
              {' '}Độ phức tạp mục tiêu: {renderInlineMarkdown(selectedResult.targetComplexity)}.
            </p>
          </section>

          <section className="solver-pdf-section">
            <h2><span>3.</span> Ý tưởng</h2>
            <div
              className="solver-pdf-idea-html"
              dangerouslySetInnerHTML={{
                __html: solverHtmlIdeaToStaticHtml(selectedResult.html),
              }}
            />
          </section>

          <section className="solver-pdf-section">
            <h2><span>4.</span> Độ phức tạp</h2>
            <table className="solver-pdf-table solver-pdf-complexity">
              <thead>
                <tr><th>Thời gian</th><th>Bộ nhớ</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td>{renderInlineMarkdown(selectedResult.complexity.time)}</td>
                  <td>{renderInlineMarkdown(selectedResult.complexity.memory)}</td>
                </tr>
              </tbody>
            </table>
          </section>

          <section className="solver-pdf-section solver-pdf-code-section solver-pdf-code-section--main">
            <h2><span>5.</span> Code chính</h2>
            <p className="solver-pdf-code-caption">{languageLabel}</p>
            <SyntaxCode code={mainCode} tokens={codeTokens.main} label="Code lời giải chính" />
          </section>
        </main>
      </div>
    </div>,
    document.body,
  )
}
