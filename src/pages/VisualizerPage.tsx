import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, Pause, Pencil, Play, RotateCcw, SkipBack, SkipForward, Wand2 } from 'lucide-react'
import { algorithms, defaultParams, type Step } from '../lib/visualizer/algorithms'
import { sampleCode, traceProgram, type TraceResult } from '../lib/visualizer/interpreter'
import './VisualizerPage.css'

const Scene3D = lazy(() => import('../components/visualizer/Scene3D'))

type Mode = 'sample' | 'custom'

export default function VisualizerPage({ theme }: { theme: 'dark' | 'light' }) {
  const [mode, setMode] = useState<Mode>('custom')
  const [algoId, setAlgoId] = useState(algorithms[0].id)
  const algorithm = algorithms.find((a) => a.id === algoId) ?? algorithms[0]
  const [params, setParams] = useState<Record<string, string>>(() => defaultParams(algorithm))

  const [code, setCode] = useState(sampleCode)
  const [input, setInput] = useState('')
  const [editing, setEditing] = useState(true)
  const [trace, setTrace] = useState<TraceResult | undefined>(() => traceProgram(sampleCode))
  const [tracedCode, setTracedCode] = useState(sampleCode)
  const codeRef = useRef<HTMLTextAreaElement>(null)

  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)

  const presetSteps = useMemo(() => algorithm.run(params), [algorithm, params])
  const presetCallNodes = useMemo(() => algorithm.callTree?.(params), [algorithm, params])

  const custom = mode === 'custom'
  const customSteps = trace?.steps
  const steps: Step[] = useMemo(() => (custom ? (customSteps ?? []) : presetSteps), [custom, customSteps, presetSteps])
  const callNodes = custom ? trace?.callNodes : presetCallNodes
  const codeLines = custom ? tracedCode.replace(/\r\n/g, '\n').split('\n') : algorithm.code
  const hasSteps = steps.length > 0
  const safeIndex = hasSteps ? Math.min(index, steps.length - 1) : 0
  const step: Step | undefined = steps[safeIndex]
  const visited = useMemo(
    () => new Set(steps.slice(0, safeIndex + 1).flatMap((s) => (s.node ? [s.node] : []))),
    [steps, safeIndex],
  )
  const atEnd = !hasSteps || safeIndex >= steps.length - 1
  const running = playing && !atEnd

  useEffect(() => {
    if (!running) return
    const timer = window.setTimeout(() => setIndex((i) => i + 1), 1300 / speed)
    return () => window.clearTimeout(timer)
  }, [running, safeIndex, speed])

  const resetPlayback = () => {
    setIndex(0)
    setPlaying(false)
  }

  const chooseAlgorithm = (id: string) => {
    const next = algorithms.find((a) => a.id === id) ?? algorithms[0]
    setMode('sample')
    setAlgoId(next.id)
    setParams(defaultParams(next))
    resetPlayback()
  }

  const changeParam = (key: string, value: string) => {
    setParams((current) => ({ ...current, [key]: value }))
    resetPlayback()
  }

  const runCode = (source: string) => {
    const result = traceProgram(source, input)
    setTrace(result)
    setTracedCode(source)
    resetPlayback()
    setEditing(result.steps.length === 0)
  }

  const groups = ['Cấu trúc điều khiển', 'Giải thuật'] as const
  const errorLine = custom && trace?.error ? trace.error.line : undefined

  return (
    <section className="viz-page" aria-labelledby="viz-title">
      <header className="viz-heading">
        <h1 id="viz-title">Mô phỏng 3D</h1>
        <p>Dán code C++ của bạn hoặc chọn bài mẫu, rồi xem từng bước chạy trong không gian 3D. Kéo chuột để xoay, cuộn để phóng to.</p>
      </header>

      <div className="viz-layout">
        <aside className="viz-side">
          <div className="viz-tabs" role="tablist" aria-label="Nguồn mô phỏng">
            <button type="button" role="tab" aria-selected={custom} className={`viz-tab${custom ? ' viz-tab--active' : ''}`} onClick={() => { setMode('custom'); resetPlayback() }}>
              Dán code của tôi
            </button>
            <button type="button" role="tab" aria-selected={!custom} className={`viz-tab${!custom ? ' viz-tab--active' : ''}`} onClick={() => { setMode('sample'); resetPlayback() }}>
              Bài mẫu
            </button>
          </div>

          {!custom && (
            <>
              <nav className="viz-algos" aria-label="Chọn bài mẫu">
                {groups.map((group) => (
                  <div key={group} className="viz-algo-group">
                    <h2>{group}</h2>
                    {algorithms
                      .filter((a) => a.group === group)
                      .map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          className={`viz-algo${a.id === algorithm.id ? ' viz-algo--active' : ''}`}
                          aria-current={a.id === algorithm.id ? 'true' : undefined}
                          onClick={() => chooseAlgorithm(a.id)}
                        >
                          {a.title}
                        </button>
                      ))}
                  </div>
                ))}
              </nav>

              <div className="viz-panel">
                <h2>Dữ liệu đầu vào</h2>
                {algorithm.params.map((param) => (
                  <label key={param.key} className="viz-field">
                    <span>{param.label}</span>
                    <input
                      type={param.kind === 'number' ? 'number' : 'text'}
                      value={params[param.key] ?? ''}
                      min={param.min}
                      max={param.max}
                      onChange={(event) => changeParam(param.key, event.target.value)}
                    />
                    {param.hint && <small>{param.hint}</small>}
                  </label>
                ))}
              </div>
            </>
          )}

          {custom && editing && (
            <div className="viz-panel">
              <h2>Code C++</h2>
              <textarea
                ref={codeRef}
                className="viz-editor"
                value={code}
                spellCheck={false}
                wrap="off"
                rows={16}
                aria-label="Dán code C++ vào đây"
                placeholder="Dán code C++ vào đây, mô phỏng sẽ tự tạo."
                onChange={(event) => setCode(event.target.value)}
                onPaste={() => window.setTimeout(() => runCode(codeRef.current?.value ?? ''), 0)}
              />
              <label className="viz-field viz-field--input">
                <span>Dữ liệu nhập (cho cin, cách nhau bằng dấu cách)</span>
                <input type="text" value={input} placeholder="Ví dụ: 5 3 8" onChange={(event) => setInput(event.target.value)} />
              </label>
              <button type="button" className="viz-btn viz-btn--primary viz-btn--wide" onClick={() => runCode(code)}>
                <Wand2 size={16} aria-hidden="true" />
                Tạo mô phỏng 3D
              </button>
              <p className="viz-hint">Hỗ trợ: biến, mảng/vector 1 chiều, string, if/else, switch, for/while/do-while, hàm, đệ quy, cin/cout/printf/scanf, và các hàm STL/toán phổ biến (sort, lower_bound, upper_bound, reverse, min/max, gcd/lcm, memset, sqrt, pow…). Chưa hỗ trợ: struct, con trỏ, mảng 2 chiều.</p>
            </div>
          )}

          {custom && trace?.error && (
            <div className="viz-error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <p>
                <strong>Dòng {trace.error.line}:</strong> {trace.error.message}
              </p>
            </div>
          )}

          {(!custom || (!editing && hasSteps)) && (
            <div className="viz-panel">
              <div className="viz-panel-head">
                <h2>Mã nguồn</h2>
                {custom && (
                  <button type="button" className="viz-link" onClick={() => setEditing(true)}>
                    <Pencil size={13} aria-hidden="true" /> Sửa code
                  </button>
                )}
              </div>
              <pre className="viz-code" aria-label="Mã nguồn">
                {codeLines.map((line, i) => (
                  <code
                    key={i}
                    className={`viz-code-line${step && i === step.line ? ' viz-code-line--active' : ''}${errorLine === i + 1 ? ' viz-code-line--error' : ''}`}
                  >
                    <span className="viz-code-no">{i + 1}</span>
                    {line || ' '}
                  </code>
                ))}
              </pre>
            </div>
          )}
        </aside>

        <div className="viz-main">
          <p className="viz-summary">
            {custom ? 'Mỗi lệnh trong code của bạn được chạy thật và hiện thành biến (khối), mảng (cột) và các lời gọi hàm (cây đệ quy).' : algorithm.summary}
          </p>
          <div className="viz-stage" role="img" aria-label={step ? `Mô hình 3D. ${step.note}` : 'Chưa có mô hình 3D'}>
            {step ? (
              <Suspense fallback={<div className="viz-stage-loading">Đang dựng mô hình 3D…</div>}>
                <Scene3D
                  sceneKey={custom ? `custom-${tracedCode.length}-${steps.length}` : algorithm.id}
                  flow={custom ? undefined : algorithm.flow}
                  callNodes={callNodes}
                  steps={steps}
                  step={step}
                  visited={visited}
                  theme={theme}
                />
              </Suspense>
            ) : (
              <div className="viz-stage-loading">Dán code C++ vào ô bên trái để tạo mô phỏng.</div>
            )}
          </div>

          <div className="viz-controls">
            <div className="viz-buttons">
              <button type="button" className="viz-btn" disabled={!hasSteps} onClick={resetPlayback} aria-label="Về bước đầu">
                <RotateCcw size={16} aria-hidden="true" />
              </button>
              <button type="button" className="viz-btn" disabled={safeIndex === 0} onClick={() => { setIndex(safeIndex - 1); setPlaying(false) }} aria-label="Bước trước">
                <SkipBack size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="viz-btn viz-btn--primary"
                disabled={!hasSteps}
                onClick={() => {
                  if (atEnd) {
                    setIndex(0)
                    setPlaying(true)
                  } else {
                    setPlaying(!running)
                  }
                }}
              >
                {running ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                {running ? 'Tạm dừng' : atEnd ? 'Chạy lại' : 'Tự chạy'}
              </button>
              <button type="button" className="viz-btn" disabled={atEnd} onClick={() => { setIndex(safeIndex + 1); setPlaying(false) }} aria-label="Bước sau">
                <SkipForward size={16} aria-hidden="true" />
              </button>
            </div>
            <label className="viz-slider">
              <span>Bước {hasSteps ? safeIndex + 1 : 0}/{steps.length}</span>
              <input type="range" min={0} max={Math.max(0, steps.length - 1)} value={safeIndex} disabled={!hasSteps} onChange={(event) => { setIndex(Number(event.target.value)); setPlaying(false) }} />
            </label>
            <label className="viz-slider viz-slider--speed">
              <span>Tốc độ {speed}x</span>
              <input type="range" min={0.5} max={3} step={0.5} value={speed} onChange={(event) => setSpeed(Number(event.target.value))} />
            </label>
          </div>

          {step && (
            <div className="viz-info">
              <div className="viz-note" aria-live="polite">
                <h2>Điều đang xảy ra</h2>
                <p>{step.note}</p>
              </div>
              <div className="viz-vars">
                <h2>Biến</h2>
                <dl>
                  {Object.entries(step.vars).map(([name, value]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                  {Object.keys(step.vars).length === 0 && <p className="viz-empty">Chưa có biến nào.</p>}
                </dl>
              </div>
              {step.output !== undefined && (
                <div className="viz-output">
                  <h2>Kết quả in ra</h2>
                  <pre>{step.output}</pre>
                </div>
              )}
            </div>
          )}

          <ul className="viz-legend" aria-label="Chú giải màu">
            <li><i className="viz-dot viz-dot--active" /> Đang xử lý / vừa thay đổi</li>
            <li><i className="viz-dot viz-dot--done" /> Đã qua / hoàn tất</li>
            <li><i className="viz-dot viz-dot--wait" /> Đang chờ kết quả</li>
            <li><i className="viz-dot viz-dot--idle" /> Chưa tới / bị loại</li>
          </ul>
        </div>
      </div>
    </section>
  )
}
