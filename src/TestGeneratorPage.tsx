import { useEffect, useRef, useState } from 'react'
import MonacoEditor from './editor/MonacoEditor'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Circle,
  CircleHelp,
  ClipboardCheck,
  Code2,
  Download,
  FileCode2,
  FileText,
  FlaskConical,
  LoaderCircle,
  ListChecks,
  Paperclip,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import ConstraintInput from './components/ConstraintInput'
import { api, type GeneratedTest } from './lib/api'
import {
  acceptedProblemAttachmentTypes,
  getProblemAttachmentKind,
  type ProblemAttachment,
  type ProblemAttachmentInput,
} from './lib/problemAttachment'
import {
  acceptedCodeFileTypes,
  getCodeFileExtension,
  getCodeLanguageLabel,
  readCodeFile,
  type CodeLanguage,
} from './lib/codeFile'

type Step = 1 | 2 | 3
type Language = CodeLanguage
type Subtask = {
  id: number
  name: string
  constraints: string
  points: number
}
type Constraint = {
  id: number
  name: string
  value: string
}
type ExportFormat = 'themis' | 'domjudge' | 'polygon'
type CodeTab = 'generator' | 'validator'

const stepLabels = ['Nhập đề bài', 'Xác nhận ràng buộc', 'Kết quả']
const stages = ['Phân tích', 'Sinh test', 'Validate', 'Chạy code mẫu', 'Đóng gói']

const generatorCode = `#include <bits/stdc++.h>
using namespace std;

int main(int argc, char** argv) {
    int seed = argc > 1 ? atoi(argv[1]) : 1;
    mt19937 rng(seed);
    int n = uniform_int_distribution<int>(1, 200000)(rng);

    cout << n << '\\n';
    for (int i = 0; i < n; ++i) {
        cout << uniform_int_distribution<int>(-1000000000, 1000000000)(rng)
             << (i + 1 == n ? '\\n' : ' ');
    }
}`

const validatorCode = `#include <bits/stdc++.h>
using namespace std;

int main() {
    int n;
    if (!(cin >> n)) return 1;
    if (n < 1 || n > 200000) return 1;

    long long value;
    for (int i = 0; i < n; ++i) {
        if (!(cin >> value)) return 1;
        if (value < -1000000000LL || value > 1000000000LL) {
            return 1;
        }
    }
    return 0;
}`

const editorOptions = {
  automaticLayout: true,
  minimap: { enabled: false },
  fontFamily: '"IBM Plex Mono", monospace',
  fontSize: 13,
  lineHeight: 21,
  padding: { top: 12, bottom: 12 },
  scrollBeyondLastLine: false,
  tabSize: 4,
  wordWrap: 'on' as const,
  renderLineHighlight: 'line' as const,
  smoothScrolling: true,
}

function CodeEditor({
  value,
  language,
  theme,
  onChange,
  readOnly = false,
  height = '322px',
  label,
}: {
  value: string
  language: Language
  theme: 'dark' | 'light'
  onChange?: (value: string) => void
  readOnly?: boolean
  height?: string
  label: string
}) {
  return (
    <div className={`code-editor${readOnly ? ' code-editor--readonly' : ''}`}>
      <div className="code-editor-bar">
        <span className="editor-file">
          <FileCode2 size={14} aria-hidden="true" />
          {label}
        </span>
        <span className="editor-language">
          {getCodeLanguageLabel(language)}
        </span>
      </div>
      <MonacoEditor
        height={height}
        language={language}
        theme={theme === 'light' ? 'test-generator-light' : 'test-generator'}
        value={value}
        onChange={(nextValue) => onChange?.(nextValue ?? '')}
        options={{ ...editorOptions, readOnly }}
        loading={<div className="editor-loading">Đang mở trình soạn thảo…</div>}
      />
    </div>
  )
}

function StepProgress({
  activeStep,
  onStepChange,
}: {
  activeStep: Step
  onStepChange: (step: Step) => void
}) {
  return (
    <nav className="generator-steps" aria-label="Các bước tạo bộ test">
      {stepLabels.map((label, index) => {
        const step = (index + 1) as Step
        const isCurrent = step === activeStep
        const isComplete = step < activeStep
        return (
          <button
            type="button"
            className={`generator-step${isCurrent ? ' is-current' : ''}${isComplete ? ' is-complete' : ''}`}
            key={label}
            aria-current={isCurrent ? 'step' : undefined}
            onClick={() => onStepChange(step)}
          >
            <span className="step-marker">
              {isComplete ? <Check size={14} aria-hidden="true" /> : step}
            </span>
            <span className="step-copy">
              <span className="step-number">Bước {step}</span>
              <span className="step-label">{label}</span>
            </span>
          </button>
        )
      })}
      <div className="step-progress-track" aria-hidden="true">
        <span style={{ transform: `scaleX(${(activeStep - 1) / 2})` }} />
      </div>
    </nav>
  )
}

function StageStatus() {
  return (
    <section className="stage-status" aria-label="Trạng thái xử lý">
      <div className="stage-status-heading">
        <h2>Tiến trình xử lý</h2>
        <span className="stage-status-note">
          <span className="status-dot status-dot--neutral" aria-hidden="true" />
          Chưa bắt đầu
        </span>
      </div>
      <ol className="stage-list">
        {stages.map((stage, index) => (
          <li className="stage-item" key={stage}>
            <span className="stage-index" aria-hidden="true">
              <Circle size={7} />
            </span>
            <span className="stage-copy">
              <span className="stage-name">{stage}</span>
              <span className="stage-state">Chưa chạy</span>
            </span>
            {index < stages.length - 1 && (
              <span className="stage-connector" aria-hidden="true" />
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}

function SubtaskEditor({
  subtasks,
  onChange,
  onAdd,
  onRemove,
}: {
  subtasks: Subtask[]
  onChange: (id: number, field: keyof Subtask, value: string | number) => void
  onAdd: () => void
  onRemove: (id: number) => void
}) {
  const totalPoints = subtasks.reduce((sum, subtask) => sum + subtask.points, 0)

  return (
    <section className="work-section subtask-section" aria-labelledby="subtasks-title">
      <div className="section-heading">
        <div>
          <h2 id="subtasks-title">Subtask</h2>
          <p>Chia bộ test theo giới hạn và điểm số.</p>
        </div>
        <button type="button" className="button button--secondary button--compact" onClick={onAdd}>
          <Plus size={15} aria-hidden="true" />
          Thêm subtask
        </button>
      </div>

      <div className="subtask-table-scroll">
        <table className="subtask-table">
          <thead>
            <tr>
              <th scope="col">Tên</th>
              <th scope="col">Ràng buộc</th>
              <th scope="col">Điểm</th>
              <th scope="col">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {subtasks.length === 0 ? (
              <tr>
                <td className="subtask-empty" colSpan={4}>
                  Chưa có subtask nào cho nội dung này.
                </td>
              </tr>
            ) : subtasks.map((subtask) => (
              <tr key={subtask.id}>
                <td>
                  <input
                    aria-label={`Tên subtask ${subtask.id}`}
                    value={subtask.name}
                    onChange={(event) => onChange(subtask.id, 'name', event.target.value)}
                  />
                </td>
                <td>
                  <ConstraintInput
                    value={subtask.constraints}
                    onChange={(value) => onChange(subtask.id, 'constraints', value)}
                  />
                </td>
                <td>
                  <input
                    aria-label={`Điểm subtask ${subtask.id}`}
                    type="number"
                    min="0"
                    max="100"
                    value={subtask.points}
                    onChange={(event) =>
                      onChange(subtask.id, 'points', Number(event.target.value))
                    }
                  />
                </td>
                <td>
                  <button
                    type="button"
                    className="icon-button row-delete"
                    aria-label={`Xóa ${subtask.name || `subtask ${subtask.id}`}`}
                    onClick={() => onRemove(subtask.id)}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={2}>Tổng điểm</th>
              <td className={totalPoints === 100 ? 'points-total points-total--valid' : 'points-total'}>
                {totalPoints} / 100
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="subtask-hint">
        <CircleHelp size={14} aria-hidden="true" />
        Bấm vào ràng buộc để sửa; dùng $...$ cho công thức hoặc chọn mẫu có sẵn.
      </p>
    </section>
  )
}

function StepOne({
  statement,
  onStatementChange,
  isContextSpecific,
  contextMessage,
  problemAttachment,
  onProblemAttachmentChange,
  theme,
  language,
  onLanguageChange,
  solution,
  onSolutionChange,
  subtasks,
  onSubtaskChange,
  onAddSubtask,
  onRemoveSubtask,
  isAnalyzing,
  analysisError,
  onAnalyze,
  onNext,
}: {
  statement: string
  onStatementChange: (value: string) => void
  isContextSpecific: boolean
  contextMessage?: string
  problemAttachment: ProblemAttachment | null
  onProblemAttachmentChange: (attachment: ProblemAttachmentInput | null) => void
  theme: 'dark' | 'light'
  language: Language
  onLanguageChange: (language: Language) => void
  solution: string
  onSolutionChange: (value: string) => void
  subtasks: Subtask[]
  onSubtaskChange: (id: number, field: keyof Subtask, value: string | number) => void
  onAddSubtask: () => void
  onRemoveSubtask: (id: number) => void
  isAnalyzing: boolean
  analysisError: string
  onAnalyze: () => void
  onNext: () => void
}) {
  const [attachmentError, setAttachmentError] = useState('')
  const [codeUploadError, setCodeUploadError] = useState('')
  const [uploadedCodeName, setUploadedCodeName] = useState('')

  const handleAttachmentFile = (file: File | null) => {
    if (!file) return
    const kind = getProblemAttachmentKind(file)
    if (!kind) {
      setAttachmentError('Chỉ nhận ảnh PNG/JPG/WEBP/GIF, PDF hoặc Word (DOC/DOCX).')
      return
    }

    setAttachmentError('')
    onProblemAttachmentChange({ file, kind })
  }

  return (
    <>
      <div className="generator-grid">
        <div className="generator-main-column">
          <section className="work-section statement-section" aria-labelledby="statement-title">
            <div className="section-heading">
              <div>
                <h2 id="statement-title">Đề bài</h2>
                <p>Nhập hoặc dán nội dung đề bài bằng văn bản thuần.</p>
              </div>
              <span className="format-tag">Văn bản</span>
            </div>
            {contextMessage && (
              <p className="generator-empty-note" role="status">{contextMessage}</p>
            )}
            <div className="statement-attachment-row">
              <label className="button button--secondary statement-attachment-upload" htmlFor="problem-attachment-input">
                <Paperclip size={16} aria-hidden="true" />
                {problemAttachment ? 'Đổi tệp đề bài' : 'Đính kèm tệp đề bài'}
                <input
                  id="problem-attachment-input"
                  className="statement-file-input"
                  type="file"
                  accept={acceptedProblemAttachmentTypes.join(',')}
                  aria-label="Chọn tệp đề bài"
                  onChange={(event) => {
                    handleAttachmentFile(event.currentTarget.files?.[0] ?? null)
                    event.currentTarget.value = ''
                  }}
                />
              </label>
              <p className="statement-attachment-hint">
                Ảnh PNG/JPG/WEBP/GIF · PDF · Word (DOC/DOCX). Có thể dán ảnh chụp vào ô văn bản.
              </p>
            </div>
            {problemAttachment && (
              <div className="statement-attachment-preview">
                <div className="statement-attachment-info">
                  {problemAttachment.kind === 'image' && problemAttachment.previewUrl ? (
                    <img
                      src={problemAttachment.previewUrl}
                      alt={`Ảnh đề bài: ${problemAttachment.file.name}`}
                    />
                  ) : (
                    <div className="statement-attachment-icon" aria-hidden="true">
                      <FileText size={20} />
                      <span>{problemAttachment.kind === 'pdf' ? 'PDF' : 'Word'}</span>
                    </div>
                  )}
                  <div className="statement-attachment-meta">
                    <span className="statement-attachment-name">{problemAttachment.file.name}</span>
                    <span className="statement-attachment-status">
                      Đã đính kèm · AI chưa xử lý tệp trong bản xem trước
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="button button--secondary statement-attachment-remove"
                  aria-label={`Xóa tệp ${problemAttachment.file.name}`}
                  onClick={() => {
                    onProblemAttachmentChange(null)
                    setAttachmentError('')
                  }}
                >
                  <X size={15} aria-hidden="true" />
                  Xóa tệp
                </button>
              </div>
            )}
            {attachmentError && (
              <p className="statement-attachment-error" role="alert">{attachmentError}</p>
            )}
            <textarea
              className="statement-input"
              aria-label="Nội dung đề bài"
              placeholder={
                isContextSpecific
                  ? 'Nhập đề bài để tiếp tục với nội dung của dự án này.'
                  : undefined
              }
              value={statement}
              onChange={(event) => onStatementChange(event.target.value)}
              onPaste={(event) => {
                const imageItem = Array.from(event.clipboardData.items).find((item) =>
                  item.type.startsWith('image/'),
                )
                const imageFile = imageItem?.getAsFile()
                if (imageFile) {
                  event.preventDefault()
                  handleAttachmentFile(imageFile)
                }
              }}
            />
            <div className="field-footer">
              <span><FileText size={14} aria-hidden="true" /> Nhập hoặc dán văn bản thuần</span>
              <span>{statement.length.toLocaleString('vi-VN')} ký tự</span>
            </div>
          </section>

          <section className="work-section solution-section" aria-labelledby="solution-title">
            <div className="section-heading">
              <div>
                <h2 id="solution-title">Code mẫu</h2>
                <p>
                  {isContextSpecific
                    ? solution
                      ? 'Code mẫu được chuyển cùng nội dung hiện tại.'
                      : 'Chưa có code mẫu được lưu cho nội dung này.'
                    : 'Lời giải tham chiếu để đối chiếu kết quả.'}
                </p>
              </div>
              <div className="code-upload-controls">
                <label className="button button--secondary button--compact statement-attachment-upload">
                  <FileCode2 size={15} aria-hidden="true" />
                  Tải code
                  <input
                    className="statement-file-input"
                    type="file"
                    accept={acceptedCodeFileTypes.join(',')}
                    aria-label="Tải tệp code mẫu"
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0]
                      event.currentTarget.value = ''
                      if (!file) return
                      void readCodeFile(file)
                        .then(({ language: fileLanguage, code }) => {
                          onLanguageChange(fileLanguage)
                          onSolutionChange(code)
                          setUploadedCodeName(file.name)
                          setCodeUploadError('')
                        })
                        .catch((error: unknown) => {
                          setCodeUploadError(
                            error instanceof Error
                              ? error.message
                              : 'Không thể đọc tệp code.',
                          )
                        })
                    }}
                  />
                </label>
                <label className="language-select">
                  <span className="sr-only">Ngôn ngữ code mẫu</span>
                  <Code2 size={15} aria-hidden="true" />
                  <select
                    value={language}
                    onChange={(event) => onLanguageChange(event.target.value as Language)}
                  >
                    <option value="cpp">C++</option>
                    <option value="python">Python</option>
                    <option value="pascal">Pascal</option>
                  </select>
                </label>
              </div>
            </div>
            {(codeUploadError || uploadedCodeName) && (
              <p
                className={codeUploadError ? 'code-upload-message is-error' : 'code-upload-message'}
                role={codeUploadError ? 'alert' : 'status'}
              >
                {codeUploadError || `Đã tải ${uploadedCodeName}`}
              </p>
            )}
            <CodeEditor
              label={`solution.${getCodeFileExtension(language)}`}
              language={language}
              theme={theme}
              value={solution}
              onChange={(value) => {
                onSolutionChange(value)
                setUploadedCodeName('')
                setCodeUploadError('')
              }}
            />
          </section>
        </div>

        <aside className="generator-side-column">
          <SubtaskEditor
            subtasks={subtasks}
            onChange={onSubtaskChange}
            onAdd={onAddSubtask}
            onRemove={onRemoveSubtask}
          />
          <section className="source-note" aria-label="Thông tin bản xem trước">
            <span className="source-note-icon">
              <FlaskConical size={17} aria-hidden="true" />
            </span>
            <p>
              <strong>Bản xem trước</strong>
              <span>
                {isContextSpecific
                  ? 'Nội dung đề bài và code chỉ được giữ trong phiên này.'
                  : 'Dữ liệu đang hiển thị chỉ để minh họa giao diện.'}
              </span>
            </p>
          </section>
        </aside>
      </div>
      <div className="step-actions">
        <div>
          <button
            type="button"
            className="button button--secondary"
            onClick={onAnalyze}
            disabled={isAnalyzing || !statement.trim()}
          >
            {isAnalyzing ? (
              <LoaderCircle size={16} className="debugger-spinner" aria-hidden="true" />
            ) : (
              <Sparkles size={16} aria-hidden="true" />
            )}
            {isAnalyzing ? 'Đang phân tích…' : 'Phân tích đề bằng AI'}
          </button>
          {analysisError && <p className="generator-empty-note" role="alert">{analysisError}</p>}
        </div>
        <div>
          <span className="step-actions-note">Bạn có thể chỉnh sửa ràng buộc ở bước tiếp theo.</span>
          <button type="button" className="button button--primary" onClick={onNext}>
            Xác nhận ràng buộc
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </>
  )
}

function StepTwo({
  constraints,
  questions,
  isContextSpecific,
  onConstraintChange,
  clarified,
  onClarifiedChange,
  onBack,
  onNext,
}: {
  constraints: Constraint[]
  questions: string[]
  isContextSpecific: boolean
  onConstraintChange: (id: number, value: string) => void
  clarified: boolean[]
  onClarifiedChange: (index: number) => void
  onBack: () => void
  onNext: () => void
}) {
  return (
    <>
      <div className="review-layout">
        <section className="work-section constraint-section" aria-labelledby="constraints-title">
          <div className="section-heading">
            <div>
              <h2 id="constraints-title">Ràng buộc cần xác nhận</h2>
              <p>Kiểm tra nội dung trước khi chuyển sang bộ test.</p>
            </div>
            <span className="sample-tag">
              {isContextSpecific ? 'Chưa có dữ liệu' : 'Trích xuất minh họa'}
            </span>
          </div>
          {constraints.length > 0 ? (
            <div className="constraint-table-wrap">
              <table className="constraint-table">
                <thead>
                  <tr>
                    <th scope="col">Thông số</th>
                    <th scope="col">Giá trị ràng buộc</th>
                    <th scope="col">Nguồn</th>
                  </tr>
                </thead>
                <tbody>
                  {constraints.map((constraint) => (
                    <tr key={constraint.id}>
                      <th scope="row">{constraint.name}</th>
                      <td>
                        <input
                          aria-label={`Ràng buộc ${constraint.name}`}
                          value={constraint.value}
                          onChange={(event) =>
                            onConstraintChange(constraint.id, event.target.value)
                          }
                        />
                      </td>
                      <td><span className="source-label">Phân tích AI</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="generator-empty-note" role="status">
              Chưa có ràng buộc được lưu cho nội dung này. Ràng buộc minh họa của bài toán khác không được áp dụng.
            </p>
          )}
          <p className="inline-hint">
            <AlertCircle size={15} aria-hidden="true" />
            AI chỉ trích xuất đề xuất; hãy kiểm tra và xác nhận ràng buộc trước khi dùng.
          </p>
        </section>

        <section className="work-section questions-section" aria-labelledby="questions-title">
          <div className="section-heading">
            <div>
              <h2 id="questions-title">Câu hỏi cần làm rõ</h2>
              <p>Đánh dấu câu hỏi đã được xác nhận với đề bài.</p>
            </div>
            <span className="question-count">{questions.length - clarified.filter(Boolean).length} câu</span>
          </div>
          {questions.length > 0 ? (
            <ul className="question-list">
              {questions.map((question, index) => (
                <li key={question}>
                  <label className="question-row">
                    <input
                      type="checkbox"
                      checked={clarified[index]}
                      onChange={() => onClarifiedChange(index)}
                    />
                    <span>{question}</span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="generator-empty-note" role="status">
              Chưa có câu hỏi làm rõ cho nội dung này.
            </p>
          )}
          {questions.length > 0 && (
            <div className="question-footnote">
              <CircleHelp size={15} aria-hidden="true" />
              <span>Những điểm chưa rõ được giữ lại để người ra đề quyết định.</span>
            </div>
          )}
        </section>
      </div>
      <div className="step-actions">
        <button type="button" className="button button--secondary" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          Quay lại đề bài
        </button>
        <button type="button" className="button button--primary" onClick={onNext}>
          Xem kết quả và sinh test
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </>
  )
}

function StepThree({
  onBack,
  theme,
  tests,
  isGenerating,
  generationError,
  onGenerate,
}: {
  onBack: () => void
  theme: 'dark' | 'light'
  tests: GeneratedTest[]
  isGenerating: boolean
  generationError: string
  onGenerate: () => void
}) {
  const [exportFormat, setExportFormat] = useState<ExportFormat>('themis')
  const [codeTab, setCodeTab] = useState<CodeTab>('generator')
  const code = codeTab === 'generator' ? generatorCode : validatorCode

  return (
    <>
      <section className="work-section results-section" aria-labelledby="results-title">
        <div className="section-heading results-heading">
          <div>
            <h2 id="results-title">Danh sách test</h2>
            <p>DeepSeek đề xuất bộ dữ liệu đầu vào để bạn rà soát.</p>
          </div>
          <button
            type="button"
            className="button button--secondary"
            onClick={onGenerate}
            disabled={isGenerating}
          >
            {isGenerating ? (
              <LoaderCircle size={16} className="debugger-spinner" aria-hidden="true" />
            ) : (
              <Sparkles size={16} aria-hidden="true" />
            )}
            {isGenerating ? 'Đang sinh test…' : tests.length ? 'Sinh lại test bằng AI' : 'Sinh test bằng AI'}
          </button>
        </div>
        <div className="results-table-scroll">
          <table className="results-table">
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Subtask</th>
                <th scope="col">Mục đích</th>
                <th scope="col">Bắt lỗi</th>
                <th scope="col">Đầu vào</th>
                <th scope="col">Kiểm chứng</th>
              </tr>
            </thead>
            <tbody>
              {tests.map((test) => (
                <tr key={test.id}>
                  <td className="mono-cell">{test.id}</td>
                  <td>{test.subtask}</td>
                  <td>{test.purpose}</td>
                  <td>{test.catches}</td>
                  <td>
                    <details>
                      <summary>Xem dữ liệu</summary>
                      <pre>{test.input}</pre>
                    </details>
                  </td>
                  <td>
                    <span className="validator-state">
                      <span className="status-dot status-dot--neutral" aria-hidden="true" />
                      Chưa chạy
                    </span>
                  </td>
                </tr>
              ))}
              {tests.length === 0 && (
                <tr>
                  <td colSpan={6}>Chưa có test. Nhấn “Sinh test bằng AI” để tạo dữ liệu đề xuất.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="table-footnote">
          <span className="status-dot status-dot--neutral" aria-hidden="true" />
          AI chỉ tạo dữ liệu đầu vào; test chưa được chạy hoặc xác nhận hợp lệ.
        </p>
        {generationError && <p className="generator-empty-note" role="alert">{generationError}</p>}
      </section>

      <div className="result-lower-grid">
        <section className="work-section result-code-section" aria-labelledby="result-code-title">
          <div className="section-heading">
            <div>
              <h2 id="result-code-title">Mã sinh và kiểm tra</h2>
              <p>Mã mẫu chỉ đọc để xem trước cấu trúc.</p>
            </div>
            <div className="code-tabs" role="tablist" aria-label="Chọn mã xem trước">
              <button
                type="button"
                role="tab"
                aria-selected={codeTab === 'generator'}
                className={codeTab === 'generator' ? 'code-tab is-active' : 'code-tab'}
                onClick={() => setCodeTab('generator')}
              >
                Generator
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={codeTab === 'validator'}
                className={codeTab === 'validator' ? 'code-tab is-active' : 'code-tab'}
                onClick={() => setCodeTab('validator')}
              >
                Validator
              </button>
            </div>
          </div>
          <CodeEditor
            label={codeTab === 'generator' ? 'generator.cpp' : 'validator.cpp'}
            language="cpp"
            theme={theme}
            value={code}
            readOnly
            height="300px"
          />
        </section>

        <section className="work-section export-section" aria-labelledby="export-title">
          <div className="section-heading">
            <div>
              <h2 id="export-title">Đóng gói bộ test</h2>
              <p>Chọn định dạng tương thích với hệ thống chấm.</p>
            </div>
            <Download size={18} aria-hidden="true" />
          </div>
          <label className="export-format-label" htmlFor="export-format">Định dạng ZIP</label>
          <select
            id="export-format"
            className="export-format-select"
            value={exportFormat}
            onChange={(event) => setExportFormat(event.target.value as ExportFormat)}
          >
            <option value="themis">Themis</option>
            <option value="domjudge">DOMjudge</option>
            <option value="polygon">Polygon</option>
          </select>
          <div className="export-contents">
            <span><Check size={14} aria-hidden="true" /> Test đầu vào</span>
            <span><Check size={14} aria-hidden="true" /> Generator và validator</span>
            <span><Check size={14} aria-hidden="true" /> Cấu hình {exportFormat}</span>
          </div>
          <button
            type="button"
            className="button button--primary export-button"
            aria-describedby="export-note"
            disabled
          >
            <Download size={16} aria-hidden="true" />
            Tải ZIP
          </button>
          <p className="export-note" id="export-note">
            <AlertCircle size={14} aria-hidden="true" />
            Đóng gói ZIP chưa hỗ trợ; các test AI hiện chỉ là dữ liệu đầu vào đề xuất.
          </p>
        </section>
      </div>
      <div className="step-actions">
        <button type="button" className="button button--secondary" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          Quay lại ràng buộc
        </button>
        <span className="step-actions-note">Test AI đề xuất chưa được validate hoặc chạy bằng code mẫu.</span>
      </div>
    </>
  )
}

function TestGeneratorPage({
  theme,
  initialProjectTitle,
  initialProblem,
}: {
  theme: 'dark' | 'light'
  initialProjectTitle?: string
  initialProblem?: { statement: string; language: Language; code: string }
}) {
  const isContextSpecific = Boolean(initialProjectTitle || initialProblem)
  const contextMessage = initialProjectTitle
    ? 'Chưa có đề bài được lưu cho dự án này. Nhập nội dung bên dưới; các thay đổi chỉ được giữ trong phiên hiện tại.'
    : initialProblem
      ? 'Đề bài và lời giải được chuyển từ Trình giải bài. Nội dung chỉ được giữ trong phiên hiện tại.'
      : undefined
  const [activeStep, setActiveStep] = useState<Step>(1)
  const [statement, setStatement] = useState(
    initialProblem?.statement ?? '',
  )
  const [problemAttachment, setProblemAttachment] = useState<ProblemAttachment | null>(null)
  const attachmentPreviewUrlRef = useRef<string | null>(null)
  const [language, setLanguage] = useState<Language>(
    initialProblem?.language ?? 'cpp',
  )
  const [solutions, setSolutions] = useState<Record<Language, string>>(() => ({
    cpp:
      initialProblem?.language === 'cpp'
        ? initialProblem.code
        : '',
    python:
      initialProblem?.language === 'python'
        ? initialProblem.code
        : '',
    pascal:
      initialProblem?.language === 'pascal'
        ? initialProblem.code
        : '',
  }))
  const [subtasks, setSubtasks] = useState<Subtask[]>([])
  const [nextSubtaskId, setNextSubtaskId] = useState(4)
  const [constraints, setConstraints] = useState<Constraint[]>([])
  const [questions, setQuestions] = useState<string[]>([])
  const [clarified, setClarified] = useState<boolean[]>([])
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const [generatedTests, setGeneratedTests] = useState<GeneratedTest[]>([])
  const [isGenerating, setIsGenerating] = useState(false)
  const [generationError, setGenerationError] = useState('')

  useEffect(() => () => {
    if (attachmentPreviewUrlRef.current) {
      URL.revokeObjectURL(attachmentPreviewUrlRef.current)
    }
  }, [])

  const changeProblemAttachment = (attachment: ProblemAttachmentInput | null) => {
    if (attachmentPreviewUrlRef.current) {
      URL.revokeObjectURL(attachmentPreviewUrlRef.current)
    }
    const previewUrl =
      attachment?.kind === 'image' ? URL.createObjectURL(attachment.file) : null
    attachmentPreviewUrlRef.current = previewUrl
    setProblemAttachment(attachment ? { ...attachment, previewUrl } : null)
  }

  const changeLanguage = (nextLanguage: Language) => {
    setLanguage(nextLanguage)
  }

  const changeSubtask = (
    id: number,
    field: keyof Subtask,
    value: string | number,
  ) => {
    setSubtasks((current) =>
      current.map((subtask) =>
        subtask.id === id ? { ...subtask, [field]: value } : subtask,
      ),
    )
  }

  const addSubtask = () => {
    setSubtasks((current) => [
      ...current,
      {
        id: nextSubtaskId,
        name: `Subtask ${nextSubtaskId}`,
        constraints: '',
        points: 0,
      },
    ])
    setNextSubtaskId((current) => current + 1)
  }

  const changeConstraint = (id: number, value: string) => {
    setConstraints((current) =>
      current.map((constraint) =>
        constraint.id === id ? { ...constraint, value } : constraint,
      ),
    )
  }

  const analyzeProblem = async () => {
    if (!statement.trim()) {
      setAnalysisError('Hãy nhập đề bài trước khi phân tích.')
      return
    }
    setIsAnalyzing(true)
    setAnalysisError('')
    try {
      const result = await api.analyzeProblem(statement)
      setConstraints(
        result.constraints.map((constraint, index) => ({
          id: index + 1,
          ...constraint,
        })),
      )
      setQuestions(result.questions)
      setClarified(result.questions.map(() => false))
    } catch (error) {
      setAnalysisError(
        error instanceof Error ? error.message : 'Không thể phân tích đề bài.',
      )
    } finally {
      setIsAnalyzing(false)
    }
  }

  const generateTests = async () => {
    if (!statement.trim()) {
      setGenerationError('Hãy nhập đề bài trước khi sinh test.')
      return
    }
    setIsGenerating(true)
    setGenerationError('')
    try {
      const result = await api.generateTests({
        statement,
        constraints: constraints.map(({ name, value }) => ({ name, value })),
      })
      setGeneratedTests(result.tests)
    } catch (error) {
      setGenerationError(
        error instanceof Error ? error.message : 'Không thể sinh test.',
      )
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div className="generator-content">
      <header className="generator-heading">
        <div>
          <h1>Trình sinh test</h1>
          <p>Chuẩn bị đề bài, rà soát ràng buộc và kiểm tra bộ test trong một quy trình.</p>
          {initialProjectTitle && (
            <p className="generator-project-context">
              Đang mở dự án: <strong>{initialProjectTitle}</strong>
            </p>
          )}
          {!initialProjectTitle && initialProblem && (
            <p className="generator-project-context">Đề bài được chuyển từ Trình giải bài.</p>
          )}
        </div>
        <span className="generator-preview-badge">
          <span className="status-dot status-dot--neutral" aria-hidden="true" />
          AI DeepSeek
        </span>
      </header>

      <StepProgress activeStep={activeStep} onStepChange={setActiveStep} />
      <StageStatus />

      <section className="generator-step-content" aria-labelledby="active-step-heading">
        <h2 className="sr-only" id="active-step-heading">{stepLabels[activeStep - 1]}</h2>
        {activeStep === 1 && (
          <StepOne
            statement={statement}
            onStatementChange={setStatement}
            isContextSpecific={isContextSpecific}
            contextMessage={contextMessage}
            problemAttachment={problemAttachment}
            onProblemAttachmentChange={changeProblemAttachment}
            theme={theme}
            language={language}
            onLanguageChange={changeLanguage}
            solution={solutions[language]}
            onSolutionChange={(value) =>
              setSolutions((current) => ({ ...current, [language]: value }))
            }
            subtasks={subtasks}
            onSubtaskChange={changeSubtask}
            onAddSubtask={addSubtask}
            onRemoveSubtask={(id) =>
              setSubtasks((current) => current.filter((subtask) => subtask.id !== id))
            }
            isAnalyzing={isAnalyzing}
            analysisError={analysisError}
            onAnalyze={() => void analyzeProblem()}
            onNext={() => setActiveStep(2)}
          />
        )}
        {activeStep === 2 && (
          <StepTwo
            constraints={constraints}
            questions={questions}
            isContextSpecific={isContextSpecific}
            onConstraintChange={changeConstraint}
            clarified={clarified}
            onClarifiedChange={(index) =>
              setClarified((current) =>
                current.map((value, currentIndex) =>
                  currentIndex === index ? !value : value,
                ),
              )
            }
            onBack={() => setActiveStep(1)}
            onNext={() => setActiveStep(3)}
          />
        )}
        {activeStep === 3 && (
          <StepThree
            onBack={() => setActiveStep(2)}
            theme={theme}
            tests={generatedTests}
            isGenerating={isGenerating}
            generationError={generationError}
            onGenerate={() => void generateTests()}
          />
        )}
      </section>

      <footer className="generator-footer">
        <span><ShieldCheck size={15} aria-hidden="true" /> Test AI chưa được chạy validator</span>
        <span><ClipboardCheck size={15} aria-hidden="true" /> Các chỉnh sửa chỉ lưu trong phiên này</span>
        <span className="generator-footer-icon" aria-hidden="true"><ListChecks size={16} /></span>
      </footer>
    </div>
  )
}

export default TestGeneratorPage
