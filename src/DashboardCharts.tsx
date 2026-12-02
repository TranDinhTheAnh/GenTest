import { Activity } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type {
  DashboardOverview,
  DashboardRange,
  WeeklyPoint,
} from './services/dashboardService'

const numberFormat = new Intl.NumberFormat('vi-VN')
const rangeOptions: { value: DashboardRange; label: string }[] = [
  { value: '7d', label: '7 ngày' },
  { value: '30d', label: '30 ngày' },
  { value: '90d', label: '90 ngày' },
]

function ChartEmpty({ message }: { message: string }) {
  return (
    <div className="chart-empty">
      <span className="chart-empty-mark">
        <Activity size={17} aria-hidden="true" />
      </span>
      <p>{message}</p>
    </div>
  )
}

function WeeklyChart({
  data,
  range,
  onRangeChange,
  loading,
}: {
  data?: WeeklyPoint[]
  range: DashboardRange
  onRangeChange: (range: DashboardRange) => void
  loading: boolean
}) {
  const peakIndex =
    data?.reduce(
      (peak, point, index, points) =>
        point.generated > points[peak].generated ? index : peak,
      0,
    ) ?? -1

  return (
    <section className="chart-section" aria-labelledby="weekly-title">
      <div className="chart-heading">
        <div>
          <h2 id="weekly-title">Test sinh theo tuần</h2>
          <p className="chart-subtitle">Số test được tạo trong từng khoảng</p>
        </div>
        <div className="range-switch" role="group" aria-label="Khoảng thời gian">
          {rangeOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              className={
                range === option.value
                  ? 'range-button range-button--active'
                  : 'range-button'
              }
              aria-pressed={range === option.value}
              onClick={() => onRangeChange(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="skeleton chart-skeleton" aria-hidden="true" />
      ) : data && data.length > 0 ? (
        <>
          <div
            className="chart-plot"
            role="img"
            aria-label={`Biểu đồ cột số test sinh, khoảng ${range === '7d' ? '7 ngày' : range === '30d' ? '30 ngày' : '90 ngày'}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                margin={{ top: 8, right: 4, bottom: 0, left: -18 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--chart-grid)"
                  strokeDasharray="3 5"
                />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: 'var(--chart-label)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--type-caption-size)',
                  }}
                  interval={range === '90d' ? 1 : 0}
                  dy={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{
                    fill: 'var(--chart-label)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 'var(--type-caption-size)',
                  }}
                  allowDecimals={false}
                  width={38}
                />
                <Tooltip
                  cursor={{ fill: 'var(--chart-cursor)' }}
                  contentStyle={{
                    background: 'var(--tooltip-bg)',
                    border: '1px solid var(--panel-border)',
                    borderRadius: 8,
                    color: 'var(--text-primary)',
                    boxShadow: '0 4px 12px var(--app-shadow)',
                    fontSize: 'var(--type-secondary-size)',
                  }}
                  labelStyle={{ color: 'var(--text-muted)', marginBottom: 4 }}
                  formatter={(value) => [
                    numberFormat.format(Number(value)),
                    'Test sinh',
                  ]}
                />
                <Bar
                  dataKey="generated"
                  name="Test sinh"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={30}
                >
                  {data.map((point, index) => (
                    <Cell
                      key={point.label}
                      fill={
                        index === peakIndex
                          ? 'var(--chart-bar-current)'
                          : 'var(--chart-bar-muted)'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <details className="chart-data-details">
            <summary>Xem dữ liệu dạng bảng</summary>
            <div className="mini-table-wrap">
              <table className="mini-table">
                <thead>
                  <tr>
                    <th scope="col">Khoảng</th>
                    <th scope="col">Số test sinh</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((point) => (
                    <tr key={point.label}>
                      <td>{point.label}</td>
                      <td>{numberFormat.format(point.generated)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : (
        <ChartEmpty message="Chưa có dữ liệu tạo test trong khoảng này." />
      )}
    </section>
  )
}

function TestDistribution({
  groups,
  loading,
}: {
  groups?: DashboardOverview['testGroups']
  loading: boolean
}) {
  const total = groups?.reduce((sum, group) => sum + group.count, 0) ?? 0

  return (
    <section
      className="chart-section distribution-section"
      aria-labelledby="distribution-title"
    >
      <div className="chart-heading">
        <div>
          <h2 id="distribution-title">Phân bố nhóm test</h2>
        </div>
        {!loading && total > 0 && (
          <span className="distribution-total">
            {numberFormat.format(total)} <span>test</span>
          </span>
        )}
      </div>
      {loading ? (
        <div className="skeleton distribution-skeleton" aria-hidden="true" />
      ) : groups && groups.length > 0 ? (
        <div className="distribution-layout">
          <div
            className="donut-plot"
            role="img"
            aria-label={`Phân bố ${groups.length} nhóm test, tổng ${numberFormat.format(total)} test`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={groups}
                  dataKey="count"
                  nameKey="label"
                  innerRadius={51}
                  outerRadius={72}
                  paddingAngle={3}
                  stroke="none"
                >
                  {groups.map((group) => (
                    <Cell key={group.id} fill={group.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: 'var(--tooltip-bg)',
                    border: '1px solid var(--panel-border)',
                    borderRadius: 8,
                    color: 'var(--text-primary)',
                    boxShadow: '0 4px 12px var(--app-shadow)',
                    fontSize: 'var(--type-secondary-size)',
                  }}
                  formatter={(value, name) => [
                    `${numberFormat.format(Number(value))} test`,
                    name,
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="donut-center" aria-hidden="true">
              <strong>{groups.length}</strong>
              <span>nhóm test</span>
            </div>
          </div>
          <ul className="distribution-legend" aria-label="Chú giải nhóm test">
            {groups.map((group) => {
              const share = total ? Math.round((group.count / total) * 100) : 0
              return (
                <li key={group.id}>
                  <span
                    className="legend-dot"
                    style={{ backgroundColor: group.color }}
                    aria-hidden="true"
                  />
                  <span className="legend-name" title={group.label}>
                    {group.label}
                  </span>
                  <span className="legend-value">{share}%</span>
                </li>
              )
            })}
          </ul>
        </div>
      ) : (
        <ChartEmpty message="Chưa có dữ liệu phân bố nhóm test." />
      )}
    </section>
  )
}

function DashboardCharts({
  overview,
  range,
  onRangeChange,
  loading,
}: {
  overview?: DashboardOverview
  range: DashboardRange
  onRangeChange: (range: DashboardRange) => void
  loading: boolean
}) {
  return (
    <>
      <WeeklyChart
        data={overview?.weeklyGenerated[range]}
        range={range}
        onRangeChange={onRangeChange}
        loading={loading}
      />
      <TestDistribution groups={overview?.testGroups} loading={loading} />
    </>
  )
}

export default DashboardCharts
