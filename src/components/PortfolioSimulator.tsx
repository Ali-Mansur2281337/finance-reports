import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useLocalStorage } from '../hooks/useLocalStorage'
import {
  calculatePortfolioProjection,
  calculateRebalance,
  portfolioGrowthScenarios,
  type AssetAllocation,
  type PortfolioHoldings,
  type ProjectionScenarioId,
} from '../services/scoringEngine'

type Currency = 'USD' | 'EUR' | 'GBP'

type PortfolioSimulatorProps = {
  recommendations: readonly AssetAllocation[]
  currency: Currency
  initialInflationRate: number
}

const zeroHoldings: PortfolioHoldings = {
  equities: 0,
  bonds: 0,
  moneyMarket: 0,
  commodities: 0,
}

const scenarioColors: Record<ProjectionScenarioId, string> = {
  pessimistic: '#cf7864',
  base: '#7886ba',
  optimistic: '#32765c',
}

function formatCurrency(value: number, currency: Currency, compact = false) {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency,
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: compact ? 1 : 0,
  }).format(value)
}

function formatNumber(value: number) {
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value)
}

function formatPercentage(value: number) {
  return `${formatNumber(value)}%`
}

function ProjectionTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean
  payload?: Array<{ dataKey: string; value: number; color: string }>
  label?: number
  currency: Currency
}) {
  if (!active || !payload?.length) return null

  return (
    <div className="min-w-40 rounded-xl border border-line bg-white p-3 shadow-lg">
      <p className="mb-2 text-xs font-medium text-muted">Год {label}</p>
      {payload.map((item) => (
        <div key={item.dataKey} className="flex items-center justify-between gap-4 py-0.5 text-xs">
          <span className="flex items-center gap-1.5 text-ink">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
            {portfolioGrowthScenarios.find((scenario) => scenario.id === item.dataKey)?.label ?? item.dataKey}
          </span>
          <span className="font-semibold">{formatCurrency(item.value, currency)}</span>
        </div>
      ))}
      <p className="mt-2 text-[10px] text-muted">В сегодняшних деньгах</p>
    </div>
  )
}

export function PortfolioSimulator({
  recommendations,
  currency,
  initialInflationRate,
}: PortfolioSimulatorProps) {
  const [holdings, setHoldings] = useLocalStorage<PortfolioHoldings>(
    'macropulse.simulator.holdings',
    zeroHoldings,
  )
  const [monthlyContribution, setMonthlyContribution] = useLocalStorage<number>(
    'macropulse.simulator.monthly-contribution',
    0,
  )
  const [years, setYears] = useLocalStorage<number>('macropulse.simulator.years', 10)
  const [inflationRate, setInflationRate] = useLocalStorage<number>(
    'macropulse.simulator.inflation-rate',
    initialInflationRate,
  )

  const rebalance = calculateRebalance(holdings, recommendations)
  const projection = calculatePortfolioProjection(
    rebalance.totalValue,
    monthlyContribution,
    years,
    inflationRate / 100,
  )
  const chartData = projection.map((point) => ({
    year: point.year,
    pessimistic: point.pessimistic.real,
    base: point.base.real,
    optimistic: point.optimistic.real,
  }))
  const finalProjection = projection[projection.length - 1]

  const updateHolding = (id: AssetAllocation['id'], value: string) => {
    const amount = value === '' ? 0 : Number(value)
    setHoldings({
      ...holdings,
      [id]: Number.isFinite(amount) && amount >= 0 ? amount : 0,
    })
  }

  const updateNonNegativeValue = (value: string, update: (nextValue: number) => void) => {
    const amount = value === '' ? 0 : Number(value)
    update(Number.isFinite(amount) && amount >= 0 ? amount : 0)
  }

  const adjustmentLabel = (action: 'buy' | 'sell' | 'hold') => {
    if (action === 'buy') return 'Докупить'
    if (action === 'sell') return 'Сократить'
    return 'Без изменений'
  }

  return (
    <section id="simulator" className="space-y-6">
      <div>
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Инструмент планирования</p>
        <h1 className="mt-1 text-[27px] font-semibold tracking-[-0.045em] sm:text-[32px]">Симулятор портфеля</h1>
        <p className="mt-1 text-sm text-muted">Проверьте текущие доли, план ребалансировки и сценарии капитала.</p>
      </div>

      <section className="rounded-2xl border border-line bg-white p-5 shadow-soft sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.025em]">Текущие активы</h2>
            <p className="mt-1 text-xs text-muted">Введите суммы в валюте портфеля; доли и цель пересчитываются автоматически.</p>
          </div>
          <p className="text-sm text-muted">
            Всего: <span className="font-semibold text-ink">{formatCurrency(rebalance.totalValue, currency)}</span>
          </p>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {rebalance.items.map((item) => (
            <label key={item.id} className="rounded-xl border border-line p-3">
              <span className="text-xs font-medium text-muted">{item.label}</span>
              <span className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={holdings[item.id] || ''}
                  placeholder="0"
                  aria-label={`Текущая сумма: ${item.label}`}
                  onChange={(event) => updateHolding(item.id, event.target.value)}
                  className="w-full min-w-0 bg-transparent text-lg font-semibold text-ink outline-none"
                />
                <span className="text-xs text-muted">{currency}</span>
              </span>
              <span className="mt-1 block text-[11px] text-muted">Текущая доля: {formatPercentage(item.currentPercentage)}</span>
            </label>
          ))}
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line text-muted">
                <th className="px-3 py-2 font-medium">Класс актива</th>
                <th className="px-3 py-2 font-medium">Сейчас</th>
                <th className="px-3 py-2 font-medium">Цель</th>
                <th className="px-3 py-2 font-medium">Разница</th>
                <th className="px-3 py-2 font-medium">Ребалансировка</th>
              </tr>
            </thead>
            <tbody>
              {rebalance.items.map((item) => (
                <tr key={item.id} className="border-b border-line last:border-0">
                  <th scope="row" className="px-3 py-3 font-semibold text-ink">{item.label}</th>
                  <td className="px-3 py-3 text-muted">
                    {formatCurrency(item.currentAmount, currency)} · {formatPercentage(item.currentPercentage)}
                  </td>
                  <td className="px-3 py-3 text-muted">
                    {formatCurrency(item.targetAmount, currency)} · {formatPercentage(item.targetPercentage)}
                  </td>
                  <td className={`px-3 py-3 font-medium ${item.adjustmentPercentagePoints > 0 ? 'text-forest' : item.adjustmentPercentagePoints < 0 ? 'text-red-600' : 'text-muted'}`}>
                    {item.adjustmentPercentagePoints > 0 ? '+' : ''}
                    {formatNumber(item.adjustmentPercentagePoints)} п.п.
                  </td>
                  <td className={`px-3 py-3 font-semibold ${item.action === 'buy' ? 'text-forest' : item.action === 'sell' ? 'text-red-600' : 'text-muted'}`}>
                    {adjustmentLabel(item.action)} {formatCurrency(item.adjustmentAmount, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          Расчёт показывает отклонение от рекомендуемых долей, а не учитывает налоги, комиссии и ограничения ликвидности.
        </p>
      </section>

      <section className="rounded-2xl border border-line bg-white p-5 shadow-soft sm:p-6">
        <div>
          <h2 className="text-lg font-semibold tracking-[-0.025em]">Рост капитала</h2>
          <p className="mt-1 text-xs text-muted">Сценарии показывают покупательную способность с учётом инфляции.</p>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <label className="text-xs font-medium text-muted">
            Пополнение в месяц
            <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-line px-3 py-2.5">
              <input
                type="number"
                min="0"
                step="0.01"
                value={monthlyContribution || ''}
                placeholder="0"
                aria-label="Пополнение в месяц"
                onChange={(event) => updateNonNegativeValue(event.target.value, setMonthlyContribution)}
                className="w-full min-w-0 bg-transparent text-sm font-semibold text-ink outline-none"
              />
              <span>{currency}</span>
            </div>
          </label>
          <label className="text-xs font-medium text-muted">
            Инфляция в год
            <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-line px-3 py-2.5">
              <input
                type="number"
                min="0"
                max="50"
                step="0.1"
                value={inflationRate}
                aria-label="Инфляция в год"
                onChange={(event) => updateNonNegativeValue(event.target.value, setInflationRate)}
                className="w-full min-w-0 bg-transparent text-sm font-semibold text-ink outline-none"
              />
              <span>%</span>
            </div>
          </label>
          <label className="text-xs font-medium text-muted">
            Срок симуляции
            <div className="mt-1.5 flex items-center gap-3 rounded-lg border border-line px-3 py-2.5">
              <input
                type="range"
                min="1"
                max="15"
                step="1"
                value={years}
                aria-label="Срок симуляции в годах"
                onChange={(event) => setYears(Number(event.target.value))}
                className="w-full accent-[#1e7657]"
              />
              <span className="min-w-12 text-right font-semibold text-ink">{years} лет</span>
            </div>
          </label>
        </div>

        <div className="mt-5 h-[290px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: 8 }}>
              <CartesianGrid vertical={false} stroke="#edf0ed" strokeDasharray="3 5" />
              <XAxis dataKey="year" axisLine={false} tickLine={false} tick={{ fill: '#8a938e', fontSize: 11 }} tickFormatter={(year: number) => `${year} лет`} />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#8a938e', fontSize: 11 }}
                tickFormatter={(value: number) => formatCurrency(value, currency, true)}
                width={70}
              />
              <Tooltip content={<ProjectionTooltip currency={currency} />} />
              {portfolioGrowthScenarios.map((scenario) => (
                <Line
                  key={scenario.id}
                  type="monotone"
                  dataKey={scenario.id}
                  name={scenario.label}
                  stroke={scenarioColors[scenario.id]}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                  isAnimationActive={false}
                />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          {portfolioGrowthScenarios.map((scenario) => {
            const result = finalProjection[scenario.id]
            return (
              <article key={scenario.id} className="rounded-xl bg-[#f5f7f5] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-xs font-semibold text-ink">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: scenarioColors[scenario.id] }} />
                    {scenario.label}
                  </span>
                  <span className="text-[11px] text-muted">{formatPercentage(scenario.annualReturn * 100)} годовых</span>
                </div>
                <p className="mt-2 text-sm font-semibold">{formatCurrency(result.nominal, currency)}</p>
                <p className="mt-0.5 text-[11px] text-muted">В сегодняшних деньгах: {formatCurrency(result.real, currency)}</p>
              </article>
            )
          })}
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-muted">
          Пополнения вносятся в конце каждого месяца и считаются фиксированными в номинальном выражении. Доходность сценариев — условное допущение, не прогноз.
        </p>
      </section>
      <p className="text-[11px] leading-relaxed text-muted">
        Симулятор — аналитический инструмент, а не финансовая консультация или инвестиционная рекомендация.
      </p>
    </section>
  )
}
