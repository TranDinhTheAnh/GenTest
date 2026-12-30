import {
  AlertTriangle,
  Info,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import { GRAPH_ALGO_META } from '../../lib/graphEditor/algorithms'
import {
  NODE_COLORS,
  type AlgoRunResult,
  type AlgoStep,
  type GraphAlgoId,
  type GraphAnalysis,
  type GraphEdge,
  type GraphNode,
  type GraphState,
} from '../../lib/graphEditor/types'
import type { SelectedItem } from './GraphCanvas2D'

export type InspectorTab = 'properties' | 'algorithms' | 'style'

interface GraphInspectorPanelProps {
  tab: InspectorTab
  onTabChange: (tab: InspectorTab) => void
  state: GraphState
  analysis: GraphAnalysis
  selected: SelectedItem | null
  // Algorithm state
  algoId: GraphAlgoId
  onAlgoChange: (id: GraphAlgoId) => void
  startNode: string
  onStartNodeChange: (id: string) => void
  algoResult: AlgoRunResult | null
  stepIndex: number
  playing: boolean
  speed: number
  onRunAlgo: () => void
  onStepChange: (idx: number) => void
  onTogglePlay: () => void
  onResetAlgo: () => void
  onSpeedChange: (speed: number) => void
  // Styling mutations
  onUpdateNode: (id: string, patch: Partial<Pick<GraphNode, 'label' | 'color' | 'note'>>) => void
  onUpdateEdge: (id: string, patch: Partial<Pick<GraphEdge, 'weight' | 'color' | 'label'>>) => void
  onDeleteSelected: () => void
}

function BoolChip({ value, trueText = 'Có', falseText = 'Không' }: { value: boolean; trueText?: string; falseText?: string }) {
  return (
    <span className={`ge-chip ${value ? 'ge-chip--ok' : 'ge-chip--muted'}`}>
      {value ? trueText : falseText}
    </span>
  )
}

export default function GraphInspectorPanel({
  tab,
  onTabChange,
  state,
  analysis,
  selected,
  algoId,
  onAlgoChange,
  startNode,
  onStartNodeChange,
  algoResult,
  stepIndex,
  playing,
  speed,
  onRunAlgo,
  onStepChange,
  onTogglePlay,
  onResetAlgo,
  onSpeedChange,
  onUpdateNode,
  onUpdateEdge,
  onDeleteSelected,
}: GraphInspectorPanelProps) {
  const activeStep: AlgoStep | null = algoResult?.steps[stepIndex] ?? null
  const algoMeta = GRAPH_ALGO_META[algoId]
  const selectedNode =
    selected?.kind === 'node' ? state.nodes.find((n) => n.id === selected.id) : undefined
  const selectedEdge =
    selected?.kind === 'edge' ? state.edges.find((e) => e.id === selected.id) : undefined

  return (
    <aside className="ge-inspector" aria-label="Bảng phân tích và điều khiển đồ thị">
      <div className="ge-tabs" role="tablist" aria-label="Chế độ bảng bên phải">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'properties'}
          className={`ge-tab${tab === 'properties' ? ' ge-tab--active' : ''}`}
          onClick={() => onTabChange('properties')}
        >
          <Info size={14} aria-hidden="true" />
          <span>Thuộc tính</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'algorithms'}
          className={`ge-tab${tab === 'algorithms' ? ' ge-tab--active' : ''}`}
          onClick={() => onTabChange('algorithms')}
        >
          <Play size={14} aria-hidden="true" />
          <span>Thuật toán</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'style'}
          className={`ge-tab${tab === 'style' ? ' ge-tab--active' : ''}`}
          onClick={() => onTabChange('style')}
        >
          <SlidersHorizontal size={14} aria-hidden="true" />
          <span>Kiểu dáng</span>
        </button>
      </div>

      <div className="ge-inspector-body">
        {tab === 'properties' && (
          <div className="ge-section-stack">
            <div className="ge-kpi-row">
              <div className="ge-kpi">
                <span className="ge-kpi-label">Đỉnh |V|</span>
                <strong className="ge-mono">{analysis.nodeCount}</strong>
              </div>
              <div className="ge-kpi">
                <span className="ge-kpi-label">Cạnh |E|</span>
                <strong className="ge-mono">{analysis.edgeCount}</strong>
              </div>
              <div className="ge-kpi">
                <span className="ge-kpi-label">TPLT</span>
                <strong className="ge-mono">{analysis.componentCount}</strong>
              </div>
            </div>

            <dl className="ge-prop-list">
              <div>
                <dt>Mật độ</dt>
                <dd className="ge-mono">{(analysis.density * 100).toFixed(1)}%</dd>
              </div>
              <div>
                <dt>Liên thông{state.config.directed ? ' yếu' : ''}</dt>
                <dd><BoolChip value={analysis.isConnected} /></dd>
              </div>
              <div>
                <dt>Đồ thị hai phía</dt>
                <dd><BoolChip value={Boolean(analysis.isBipartite)} /></dd>
              </div>
              <div>
                <dt>Có chu trình</dt>
                <dd><BoolChip value={analysis.hasCycle} /></dd>
              </div>
              <div>
                <dt>{state.config.directed ? 'Là DAG' : 'Là Cây / Rừng'}</dt>
                <dd>
                  {state.config.directed ? (
                    <BoolChip value={analysis.isDAG} />
                  ) : (
                    <span className={`ge-chip ${analysis.isTree || analysis.isForest ? 'ge-chip--ok' : 'ge-chip--muted'}`}>
                      {analysis.isTree ? 'Cây' : analysis.isForest ? 'Rừng' : 'Không'}
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt>Đa cạnh / Khuyên</dt>
                <dd className="ge-mono">
                  {analysis.hasMultiEdge ? 'Đa cạnh' : 'Đơn'} · {analysis.hasSelfLoop ? 'Có khuyên' : 'Không khuyên'}
                </dd>
              </div>
              <div>
                <dt>Đường kính</dt>
                <dd className="ge-mono">{analysis.diameter ?? '—'}</dd>
              </div>
            </dl>

            <div className="ge-subhead">
              <h3>Bậc các đỉnh</h3>
            </div>
            {analysis.degrees.length === 0 ? (
              <p className="ge-empty-note">Chưa có đỉnh nào trong đồ thị.</p>
            ) : (
              <div className="ge-table-wrap">
                <table className="ge-table">
                  <thead>
                    <tr>
                      <th>Đỉnh</th>
                      {state.config.directed ? (
                        <>
                          <th>Vào</th>
                          <th>Ra</th>
                        </>
                      ) : (
                        <th>Bậc</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.degrees.map((d) => (
                      <tr key={d.id}>
                        <td className="ge-mono">{d.label}</td>
                        {state.config.directed ? (
                          <>
                            <td className="ge-mono">{d.inDegree}</td>
                            <td className="ge-mono">{d.outDegree}</td>
                          </>
                        ) : (
                          <td className="ge-mono">{d.degree}</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'algorithms' && (
          <div className="ge-section-stack">
            <label className="ge-field">
              <span>Thuật toán</span>
              <select
                value={algoId}
                onChange={(e) => onAlgoChange(e.target.value as GraphAlgoId)}
              >
                {(Object.keys(GRAPH_ALGO_META) as GraphAlgoId[]).map((id) => (
                  <option key={id} value={id}>
                    {GRAPH_ALGO_META[id].name}
                  </option>
                ))}
              </select>
            </label>
            <p className="ge-hint">{algoMeta.hint}</p>

            {algoMeta.needsStart && state.nodes.length > 0 && (
              <label className="ge-field">
                <span>Đỉnh nguồn (s)</span>
                <select
                  value={startNode}
                  onChange={(e) => onStartNodeChange(e.target.value)}
                >
                  {state.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              type="button"
              className="ge-btn ge-btn--primary"
              onClick={onRunAlgo}
              disabled={state.nodes.length === 0}
            >
              <Play size={15} aria-hidden="true" />
              <span>Chạy mô phỏng</span>
            </button>

            {(algoResult?.warning || activeStep?.warning) && (
              <div className="ge-warning">
                <AlertTriangle size={15} aria-hidden="true" />
                <span>{activeStep?.warning ?? algoResult?.warning}</span>
              </div>
            )}

            {algoResult && activeStep && (
              <>
                <div className="ge-playback">
                  <button
                    type="button"
                    className="ge-icon-btn"
                    onClick={() => onStepChange(Math.max(0, stepIndex - 1))}
                    disabled={stepIndex <= 0}
                    aria-label="Bước trước"
                  >
                    <SkipBack size={15} />
                  </button>
                  <button
                    type="button"
                    className="ge-icon-btn ge-icon-btn--accent"
                    onClick={onTogglePlay}
                    aria-label={playing ? 'Tạm dừng' : 'Phát'}
                  >
                    {playing ? <Pause size={15} /> : <Play size={15} />}
                  </button>
                  <button
                    type="button"
                    className="ge-icon-btn"
                    onClick={() => onStepChange(Math.min(algoResult.steps.length - 1, stepIndex + 1))}
                    disabled={stepIndex >= algoResult.steps.length - 1}
                    aria-label="Bước tiếp"
                  >
                    <SkipForward size={15} />
                  </button>
                  <button
                    type="button"
                    className="ge-icon-btn"
                    onClick={onResetAlgo}
                    aria-label="Xóa mô phỏng"
                  >
                    <RotateCcw size={15} />
                  </button>
                  <select
                    className="ge-speed-select"
                    value={speed}
                    onChange={(e) => onSpeedChange(Number(e.target.value))}
                    aria-label="Tốc độ phát"
                  >
                    <option value={0.5}>0.5×</option>
                    <option value={1}>1×</option>
                    <option value={1.5}>1.5×</option>
                    <option value={2}>2×</option>
                  </select>
                </div>

                <div className="ge-step-card">
                  <div className="ge-step-meta">
                    <strong>{activeStep.title}</strong>
                    <span className="ge-mono">
                      {stepIndex + 1}/{algoResult.steps.length}
                    </span>
                  </div>
                  <p>{activeStep.log}</p>
                </div>

                {activeStep.queueOrStack && activeStep.queueOrStackLabel && (
                  <div className="ge-state-box">
                    <span className="ge-state-label">{activeStep.queueOrStackLabel}</span>
                    <div className="ge-mono ge-state-items">
                      {activeStep.queueOrStack.length > 0
                        ? activeStep.queueOrStack.join(' · ')
                        : '(rỗng)'}
                    </div>
                  </div>
                )}

                {activeStep.topoOrder && activeStep.topoOrder.length > 0 && (
                  <div className="ge-state-box">
                    <span className="ge-state-label">Thứ tự duyệt</span>
                    <div className="ge-mono ge-state-items">
                      {activeStep.topoOrder.join(' → ')}
                    </div>
                  </div>
                )}

                {activeStep.mstWeight !== undefined && (
                  <div className="ge-state-box">
                    <span className="ge-state-label">Tổng trọng số MST</span>
                    <div className="ge-mono ge-state-items">{activeStep.mstWeight}</div>
                  </div>
                )}

                {activeStep.distances && (
                  <div className="ge-table-wrap">
                    <table className="ge-table">
                      <thead>
                        <tr>
                          <th>Đỉnh</th>
                          <th>dist</th>
                          <th>cha</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(activeStep.distances).map(([id, d]) => (
                          <tr key={id}>
                            <td className="ge-mono">{id}</td>
                            <td className="ge-mono">{String(d)}</td>
                            <td className="ge-mono">{activeStep.parents?.[id] ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {activeStep.inDegree && (
                  <div className="ge-table-wrap">
                    <table className="ge-table">
                      <thead>
                        <tr>
                          <th>Đỉnh</th>
                          <th>in-degree</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(activeStep.inDegree).map(([id, deg]) => (
                          <tr key={id}>
                            <td className="ge-mono">{id}</td>
                            <td className="ge-mono">{deg}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'style' && (
          <div className="ge-section-stack">
            {!selectedNode && !selectedEdge && (
              <p className="ge-empty-note">
                Nhấp chọn một <strong>đỉnh</strong> hoặc <strong>cạnh</strong> trên khung vẽ để chỉnh nhãn, trọng số, màu sắc hoặc ghi chú.
              </p>
            )}

            {selectedNode && (
              <>
                <div className="ge-subhead">
                  <h3>Đỉnh <span className="ge-mono">{selectedNode.id}</span></h3>
                </div>
                <label className="ge-field">
                  <span>Nhãn hiển thị</span>
                  <input
                    type="text"
                    value={selectedNode.label}
                    onChange={(e) => onUpdateNode(selectedNode.id, { label: e.target.value })}
                  />
                </label>
                <div className="ge-field">
                  <span>Màu đỉnh</span>
                  <div className="ge-swatches">
                    {NODE_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className={`ge-swatch${(selectedNode.color ?? '') === c.value ? ' ge-swatch--active' : ''}`}
                        style={{ background: c.value || 'var(--app-surface-raised)' }}
                        title={c.label}
                        aria-label={c.label}
                        onClick={() => onUpdateNode(selectedNode.id, { color: c.value || undefined })}
                      />
                    ))}
                  </div>
                </div>
                <label className="ge-field">
                  <span>Ghi chú</span>
                  <textarea
                    rows={3}
                    value={selectedNode.note ?? ''}
                    placeholder="Ví dụ: đỉnh nguồn, đỉnh đích..."
                    onChange={(e) => onUpdateNode(selectedNode.id, { note: e.target.value })}
                  />
                </label>
                <button
                  type="button"
                  className="ge-btn ge-btn--danger"
                  onClick={onDeleteSelected}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span>Xóa đỉnh</span>
                </button>
              </>
            )}

            {selectedEdge && (
              <>
                <div className="ge-subhead">
                  <h3>
                    Cạnh <span className="ge-mono">{selectedEdge.source} {state.config.directed ? '→' : '—'} {selectedEdge.target}</span>
                  </h3>
                </div>
                <label className="ge-field">
                  <span>Trọng số</span>
                  <input
                    type="number"
                    value={selectedEdge.weight ?? ''}
                    placeholder="(không có)"
                    onChange={(e) => {
                      const raw = e.target.value
                      onUpdateEdge(selectedEdge.id, {
                        weight: raw === '' ? undefined : Number(raw),
                      })
                    }}
                  />
                </label>
                <label className="ge-field">
                  <span>Nhãn cạnh tùy chỉnh</span>
                  <input
                    type="text"
                    value={selectedEdge.label ?? ''}
                    placeholder="Ghi đè nhãn trọng số nếu nhập"
                    onChange={(e) =>
                      onUpdateEdge(selectedEdge.id, { label: e.target.value || undefined })
                    }
                  />
                </label>
                <div className="ge-field">
                  <span>Màu cạnh</span>
                  <div className="ge-swatches">
                    {NODE_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className={`ge-swatch${(selectedEdge.color ?? '') === c.value ? ' ge-swatch--active' : ''}`}
                        style={{ background: c.value || 'var(--app-border)' }}
                        title={c.label}
                        aria-label={c.label}
                        onClick={() => onUpdateEdge(selectedEdge.id, { color: c.value || undefined })}
                      />
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  className="ge-btn ge-btn--danger"
                  onClick={onDeleteSelected}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span>Xóa cạnh</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  )
}
