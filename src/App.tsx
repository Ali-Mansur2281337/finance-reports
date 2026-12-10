import { useEffect, useState } from 'react'
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  CircleHelp,
  Command,
  Download,
  LayoutDashboard,
  LineChart,
  Menu,
  RefreshCw,
  Search,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from 'lucide-react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  initialMarketData,
  type MacroMetric,
  type MarketData,
  type MarketPhase,
} from './data/marketData'
import { useLocalStorage } from './hooks/useLocalStorage'
import {
  calculateMarketScore,
  createScoringReport,
  formatReportAsCsv,
  recommendPortfolio,
  type InvestmentGoal,
  type InvestmentHorizon,
  type InvestorProfile,
  type RiskTolerance,
} from './services/scoringEngine'
import { loadMarketData, type MarketDataSource } from './services/marketApi'
import { PortfolioSimulator } from './components/PortfolioSimulator'

type Currency = 'USD' | 'EUR' | 'GBP'
type Period = '1M' | '3M' | '6M' | '1Y'

const currencies: Currency[] = ['USD', 'EUR', 'GBP']
const currencyRates: Record<Currency, number> = { USD: 1, EUR: 0.92, GBP: 0.79 }
const currencyLocales: Record<Currency, string> = { USD: 'en-US', EUR: 'de-DE', GBP: 'en-GB' }
const horizonOptions: { value: InvestmentHorizon; label: string }[] = [
  { value: 'under-1-year', label: 'До 1 года' },
  { value: '1-3-years', label: '1–3 года' },
  { value: '3-7-years', label: '3–7 лет' },
  { value: 'over-7-years', label: '7+ лет' },
]
const riskOptions: { value: RiskTolerance; label: string }[] = [
  { value: 'low', label: 'Низкий' },
  { value: 'moderate', label: 'Умеренный' },
  { value: 'high', label: 'Высокий' },
]
const goalOptions: { value: InvestmentGoal; label: string }[] = [
  { value: 'inflation-protection', label: 'Защита от инфляции' },
  { value: 'balanced', label: 'Баланс' },
  { value: 'maximum-growth', label: 'Максимальный рост' },
]

const navItems = [
  { id: 'overview', label: 'Обзор', icon: LayoutDashboard },
  { id: 'markets', label: 'Рынки', icon: LineChart },
  { id: 'portfolio', label: 'Портфель', icon: BriefcaseBusiness },
  { id: 'simulator', label: 'Симулятор портфеля', icon: SlidersHorizontal },
]

function formatCurrency(value: number, currency: Currency, compact = false) {
  return new Intl.NumberFormat(currencyLocales[currency], {
    style: 'currency',
    currency,
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: compact ? 1 : 0,
  }).format(value * currencyRates[currency])
}

function phaseCopy(phase: MarketPhase) {
  if (phase === 'risk-on') return { title: 'Рост · Risk-On', color: 'bg-green-50 text-forest', signal: 'Риск приветствуется' }
  if (phase === 'risk-off') return { title: 'Снижение · Risk-Off', color: 'bg-red-50 text-red-700', signal: 'Защита капитала' }
  return { title: 'Осторожность', color: 'bg-amber-50 text-amber-700', signal: 'Смешанные сигналы' }
}

function Sparkline({ metric }: { metric: MacroMetric }) {
  const points = metric.history.map((value, index) => ({ index, value }))
  const first = metric.history[0]
  const last = metric.history[metric.history.length - 1]
  const rising = last >= first
  const stroke = metric.color

  return (
    <div className="h-10 w-24 shrink-0" aria-label={`Динамика: ${metric.label}`}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={points} margin={{ top: 3, right: 1, bottom: 1, left: 1 }}>
          <Area
            type="monotone"
            dataKey="value"
            stroke={stroke}
            fill={stroke}
            fillOpacity={0.1}
            strokeWidth={1.8}
            dot={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <span className="sr-only">{rising ? 'Рост' : 'Снижение'}</span>
    </div>
  )
}

function MetricCard({ metric }: { metric: MacroMetric }) {
  const positiveIsGood = metric.id === 'inflation' || metric.id === 'vix'
  const isPositive = positiveIsGood ? metric.change < 0 : metric.change > 0
  const ChangeIcon = metric.change < 0 ? ArrowDownRight : ArrowUpRight
  const value = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(metric.value)

  return (
    <article className="rounded-2xl border border-line bg-white p-5 shadow-soft">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-muted">{metric.label}</p>
          <p className="mt-3 text-[26px] font-semibold tracking-[-0.04em] text-ink">
            {value}<span className="ml-1 text-base font-medium text-muted">{metric.unit}</span>
          </p>
        </div>
        <Sparkline metric={metric} />
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1 text-xs font-semibold ${isPositive ? 'text-forest' : 'text-red-600'}`}>
          <ChangeIcon size={14} strokeWidth={2.2} />
          {Math.abs(metric.change)}{metric.unit}
          <span className="font-normal text-muted">{metric.changeLabel}</span>
        </span>
        <span className="truncate text-[11px] text-muted">{metric.description}</span>
      </div>
    </article>
  )
}

function ChartTooltip({ active, payload, label }: {
  active?: boolean
  payload?: Array<{ name: string; value: number; color: string }>
  label?: string
}) {
  if (!active || !payload?.length) return null

  return (
    <div className="min-w-36 rounded-xl border border-line bg-white p-3 shadow-lg">
      <p className="mb-2 text-xs font-medium text-muted">{label}</p>
      {payload.map((item) => (
        <div key={item.name} className="flex items-center justify-between gap-4 py-0.5 text-xs">
          <span className="flex items-center gap-1.5 text-ink">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
            {item.name}
          </span>
          <span className="font-semibold">{item.value.toFixed(1)}</span>
        </div>
      ))}
    </div>
  )
}

function PortfolioChart({
  market,
  marketSource,
  visibleAssets,
  setVisibleAssets,
  period,
  setPeriod,
}: {
  market: MarketData
  marketSource: MarketDataSource
  visibleAssets: string[]
  setVisibleAssets: (assets: string[]) => void
  period: Period
  setPeriod: (period: Period) => void
}) {
  const pointCount: Record<Period, number> = { '1M': 2, '3M': 4, '6M': 7, '1Y': 12 }
  const chartData = market.performance.slice(-pointCount[period])

  const toggleAsset = (assetId: string) => {
    setVisibleAssets(
      visibleAssets.includes(assetId)
        ? visibleAssets.filter((id) => id !== assetId)
        : [...visibleAssets, assetId],
    )
  }

  return (
    <section id="markets" className="rounded-2xl border border-line bg-white p-5 shadow-soft sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold tracking-[-0.025em]">Сравнение активов</h2>
            <span className="rounded-md bg-[#f2f5f2] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted">Индексировано</span>
          </div>
          <p className="mt-1 text-sm text-muted">Индекс доходности · начальная точка = 100</p>
        </div>
        <div className="flex w-fit rounded-lg bg-[#f4f6f4] p-1">
          {(['1M', '3M', '6M', '1Y'] as Period[]).map((range) => (
            <button
              key={range}
              onClick={() => setPeriod(range)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                period === range ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              {range}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 h-[250px] w-full sm:h-[286px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
            <CartesianGrid vertical={false} stroke="#edf0ed" strokeDasharray="3 5" />
            <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#8a938e', fontSize: 11 }} dy={10} />
            <YAxis
              domain={['dataMin - 5', 'dataMax + 5']}
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#8a938e', fontSize: 11 }}
              tickFormatter={(value: number) => value.toFixed(0)}
              width={42}
            />
            <Tooltip content={<ChartTooltip />} />
            {market.assets.filter((asset) => visibleAssets.includes(asset.id)).map((asset) => (
              <Line
                key={asset.id}
                type="monotone"
                dataKey={asset.id}
                name={asset.name}
                stroke={asset.color}
                strokeWidth={asset.id === 'sp500' ? 2.8 : 2}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0 }}
                isAnimationActive={false}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line pt-4">
        {market.assets.map((asset) => {
          const selected = visibleAssets.includes(asset.id)
          return (
            <button
              key={asset.id}
              onClick={() => toggleAsset(asset.id)}
              className={`inline-flex items-center gap-2 text-xs font-medium transition ${selected ? 'text-ink' : 'text-muted/60'}`}
              aria-pressed={selected}
            >
              <span className={`flex h-4 w-4 items-center justify-center rounded border ${selected ? 'border-transparent' : 'border-gray-300 bg-white'}`}
                style={selected ? { backgroundColor: asset.color } : undefined}>
                {selected && <Check size={11} className="text-white" />}
              </span>
              {asset.name}
            </button>
          )
        })}
        <span className="ml-auto hidden text-[11px] text-muted sm:inline-flex sm:items-center sm:gap-1">
          <Activity size={13} /> {marketSource === 'current' ? 'Bitcoin · CoinGecko · история условная' : 'Данные для примера'}
        </span>
      </div>
    </section>
  )
}

function App() {
  const [investorProfile, setInvestorProfile] = useLocalStorage<InvestorProfile>(
    'macropulse.investor-profile',
    { horizon: '3-7-years', riskTolerance: 'moderate', goal: 'balanced' },
  )
  const [portfolioValue, setPortfolioValue] = useLocalStorage<number>('macropulse.portfolio-value', 124580)
  const [currency, setCurrency] = useLocalStorage<Currency>('macropulse.currency', 'USD')
  const [visibleAssets, setVisibleAssets] = useLocalStorage<string[]>(
    'macropulse.visible-assets',
    initialMarketData.assets.map((asset) => asset.id),
  )
  const [market, setMarket] = useState(initialMarketData)
  const [marketSource, setMarketSource] = useState<MarketDataSource>('demo')
  const [marketStatusMessage, setMarketStatusMessage] = useState('')
  const [period, setPeriod] = useState<Period>('1Y')
  const [isRefreshing, setIsRefreshing] = useState(true)
  const [activeNav, setActiveNav] = useState('overview')
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const phase = phaseCopy(market.phase)
  const marketScore = calculateMarketScore(market.metrics)
  const recommendations = recommendPortfolio(market.metrics, investorProfile)
  const dateLabel = new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date()).toLocaleUpperCase('ru-RU')

  const totalAssets = market.assets.length
  const changeAmount = portfolioValue * 0.046
  const portfolioReturn = portfolioValue > 0 ? (changeAmount / portfolioValue) * 100 : 0

  const applyMarketResult = (result: Awaited<ReturnType<typeof loadMarketData>>) => {
    setMarket(result.market)
    setMarketSource(result.source)
    setMarketStatusMessage(result.message ?? '')
  }

  useEffect(() => {
    let active = true

    void loadMarketData(initialMarketData).then((result) => {
      if (!active) return
      applyMarketResult(result)
      setIsRefreshing(false)
    })

    return () => {
      active = false
    }
  }, [])

  const downloadReport = (format: 'json' | 'csv') => {
    const report = createScoringReport(market.metrics, investorProfile, new Date().toISOString())
    const content = format === 'json' ? JSON.stringify(report, null, 2) : formatReportAsCsv(report)
    const mimeType = format === 'json' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8'
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }))
    const link = document.createElement('a')
    link.href = url
    link.download = `macropulse-report.${format}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const handleRefresh = async () => {
    setIsRefreshing(true)
    applyMarketResult(await loadMarketData(initialMarketData, true))
    setIsRefreshing(false)
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[238px] flex-col border-r border-[#e9ede9] bg-[#fbfcfa] px-4 py-5 lg:flex">
        <a href="#overview" className="flex items-center gap-3 px-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1e7657] text-white shadow-sm">
            <Activity size={19} strokeWidth={2.5} />
          </span>
          <span className="text-[17px] font-bold tracking-[-0.04em]">Macro<span className="text-forest">Pulse</span></span>
        </a>

        <div className="mt-10 px-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#a2aaa4]">Рабочее пространство</div>
        <nav className="mt-3 space-y-1">
          {navItems.map(({ id, label, icon: Icon }) => (
            <a
              key={id}
              href={id === 'overview' ? '#overview' : `#${id}`}
              onClick={() => setActiveNav(id)}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition ${
                activeNav === id ? 'bg-[#eaf2ed] text-[#226b50]' : 'text-[#69736d] hover:bg-[#f1f4f1] hover:text-ink'
              }`}
            >
              <Icon size={17} strokeWidth={1.8} />{label}
              {id === 'markets' && <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-[10px] text-muted">4</span>}
            </a>
          ))}
        </nav>

        <div className="mt-8 rounded-2xl border border-[#e6ebe6] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Сводка рынка</span>
            <span className="h-2 w-2 rounded-full bg-[#57a67d]" />
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted">Обзор макроданных обновлён сегодня утром.</p>
          <a href="#markets" className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-forest">
            К рынкам <ArrowRight size={12} />
          </a>
        </div>

        <div className="mt-auto space-y-1 border-t border-line pt-4">
          <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] text-[#69736d] hover:bg-[#f1f4f1]">
            <CircleHelp size={17} strokeWidth={1.8} /> Помощь
          </button>
          <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] text-[#69736d] hover:bg-[#f1f4f1]">
            <Settings2 size={17} strokeWidth={1.8} /> Настройки
          </button>
          <div className="mt-3 flex items-center gap-3 rounded-xl px-2 py-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e6ede8] text-xs font-bold text-forest">AK</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">Alex Kim</p>
              <p className="truncate text-[10px] text-muted">Личный аккаунт</p>
            </div>
            <ChevronDown size={15} className="text-muted" />
          </div>
        </div>
      </aside>

      <div className="lg:pl-[238px]">
        <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-[#e9ede9] bg-[#f6f7f5]/90 px-5 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="rounded-lg p-2 text-muted hover:bg-white lg:hidden"
              aria-label={isMobileMenuOpen ? 'Закрыть меню' : 'Открыть меню'}
              aria-expanded={isMobileMenuOpen}
            >
              <Menu size={19} />
            </button>
            <span className="hidden text-xs text-muted sm:inline">Рабочее пространство</span>
            <span className="hidden text-xs text-[#c2c8c3] sm:inline">/</span>
            <span className="text-xs font-semibold">{activeNav === 'simulator' ? 'Симулятор портфеля' : 'Обзор рынка'}</span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <span
              role="status"
              aria-live="polite"
              title={marketStatusMessage || (marketSource === 'current' ? 'Котировка Bitcoin получена из CoinGecko. Макроиндикаторы — демонстрационные.' : 'Используются встроенные демонстрационные данные.')}
              className={`inline-flex max-w-[130px] items-center gap-1.5 truncate rounded-full px-2.5 py-2 text-[10px] font-semibold sm:max-w-none sm:px-3 sm:text-xs ${
                marketSource === 'current' ? 'bg-[#eaf5ee] text-forest' : 'bg-amber-50 text-amber-800'
              }`}
            >
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${marketSource === 'current' ? 'bg-[#57a67d]' : 'bg-amber-500'}`} />
              {marketSource === 'current' ? 'Данные актуальны' : 'Демо-режим (офлайн)'}
            </span>
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              aria-label="Обновить"
              title="Обновить рыночные данные"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-2.5 text-xs font-semibold text-ink transition hover:bg-canvas disabled:cursor-wait disabled:opacity-70 sm:px-3"
            >
              <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">{isRefreshing ? 'Обновление…' : 'Обновить'}</span>
            </button>
            <button className="hidden h-9 items-center gap-2 rounded-lg border border-line bg-white px-3 text-xs text-muted sm:flex">
              <Search size={14} /> Поиск <kbd className="ml-6 rounded border border-line px-1.5 py-0.5 text-[10px]">⌘ K</kbd>
            </button>
            <button aria-label="Уведомления" className="relative rounded-lg border border-line bg-white p-2 text-muted hover:text-ink">
              <Bell size={16} />
              <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#e99465]" />
            </button>
            <div className="h-8 w-8 rounded-full bg-[#e6ede8] text-center text-[11px] font-semibold leading-8 text-forest lg:hidden">AK</div>
          </div>
          {isMobileMenuOpen && (
            <nav className="absolute left-0 right-0 top-full border-b border-line bg-white p-3 shadow-lg lg:hidden">
              {navItems.map(({ id, label, icon: Icon }) => (
                <a
                  key={id}
                  href={id === 'overview' ? '#overview' : `#${id}`}
                  onClick={() => {
                    setActiveNav(id)
                    setIsMobileMenuOpen(false)
                  }}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    activeNav === id ? 'bg-[#eaf2ed] text-[#226b50]' : 'text-[#69736d] hover:bg-[#f1f4f1]'
                  }`}
                >
                  <Icon size={17} />{label}
                </a>
              ))}
            </nav>
          )}
        </header>

        <main id="overview" className="mx-auto max-w-[1440px] px-5 pb-12 pt-7 sm:px-8 sm:pt-9">
          {activeNav === 'simulator' ? (
            <PortfolioSimulator
              recommendations={recommendations}
              currency={currency}
              initialInflationRate={market.metrics.find((metric) => metric.id === 'inflation')?.value ?? 3.2}
            />
          ) : (
            <>
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <div className="flex items-center gap-2 text-[11px] font-medium text-muted">
                <span>{dateLabel}</span>
                <span className="h-1 w-1 rounded-full bg-[#aab2ac]" />
                <span className="inline-flex items-center gap-1 text-forest"><span className="h-1.5 w-1.5 rounded-full bg-[#57a67d]" /> Рынок открыт</span>
              </div>
              <h1 className="mt-2 text-[27px] font-semibold tracking-[-0.045em] sm:text-[32px]">Обзор рынка</h1>
              <p className="mt-1 text-sm text-muted">Макроэкономический пульс и состояние вашего портфеля.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex h-10 items-center gap-2 rounded-xl border border-line bg-white px-3 text-xs text-muted">
                <span className="hidden sm:inline">Валюта</span>
                <select
                  aria-label="Валюта портфеля"
                  value={currency}
                  onChange={(event) => setCurrency(event.target.value as Currency)}
                  className="cursor-pointer bg-transparent font-semibold text-ink outline-none"
                >
                  {currencies.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
            </div>
          </div>

          <section className="mt-7 grid gap-4 xl:grid-cols-[1.3fr_0.7fr]">
            <article className="relative overflow-hidden rounded-2xl bg-[#1f332b] p-5 text-white shadow-soft sm:p-6">
              <div className="dashboard-grid pointer-events-none absolute inset-0 opacity-[0.12]" />
              <div className="relative flex h-full flex-col justify-between gap-6 sm:flex-row sm:items-center">
                <div className="max-w-[470px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55">Фаза рынка</span>
                    <span className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-[10px] text-white/70">ДАННЫЕ · {market.asOf}</span>
                  </div>
                  <h2 className="mt-4 text-[24px] font-semibold tracking-[-0.04em] sm:text-[28px]">{phase.title}</h2>
                  <p className="mt-2 max-w-md text-[13px] leading-relaxed text-white/65">{market.phaseSummary}</p>
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <span className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${phase.color}`}>{phase.signal}</span>
                    <span className="text-[11px] text-white/55">на основе 12 макросигналов</span>
                  </div>
                </div>
                <div className="mx-auto flex h-36 w-36 shrink-0 items-center justify-center sm:mx-2">
                  <div
                    className="relative flex h-[126px] w-[126px] items-center justify-center rounded-full"
                    style={{ background: `conic-gradient(#84c69f ${market.phaseScore * 3.6}deg, rgba(255,255,255,.13) 0deg)` }}
                  >
                    <div className="flex h-[106px] w-[106px] flex-col items-center justify-center rounded-full bg-[#1f332b]">
                      <span className="text-[34px] font-semibold tracking-[-0.06em]">{market.phaseScore}</span>
                      <span className="mt-0.5 text-[9px] uppercase tracking-[0.15em] text-white/50">индекс настроения</span>
                    </div>
                  </div>
                </div>
              </div>
            </article>

            <article id="portfolio" className="rounded-2xl border border-line bg-white p-5 shadow-soft sm:p-6">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-muted">Стоимость портфеля</p>
                  <div className="mt-2 flex items-center gap-2">
                    <label className="sr-only" htmlFor="portfolio-value">Стоимость портфеля</label>
                    <input
                      id="portfolio-value"
                      type="number"
                      min="0"
                      value={portfolioValue}
                      onChange={(event) => setPortfolioValue(Math.max(0, Number(event.target.value)))}
                      className="w-full min-w-0 bg-transparent text-[26px] font-semibold tracking-[-0.05em] outline-none sm:text-[30px]"
                    />
                    <button aria-label="Параметры портфеля" className="rounded-lg p-2 text-muted hover:bg-canvas"><SlidersHorizontal size={16} /></button>
                  </div>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#edf5f0] text-forest"><Wallet size={17} /></span>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#eaf5ee] px-2 py-1 text-[11px] font-semibold text-forest">
                  <ArrowUpRight size={13} /> +{portfolioReturn.toFixed(1)}%
                </span>
                <span className="text-xs text-muted">{formatCurrency(changeAmount, currency)} за год</span>
              </div>
            </article>
          </section>

          <section className="mt-8">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold tracking-[-0.03em]">Макроиндикаторы</h2>
                <p className="mt-1 text-xs text-muted">Ключевые сигналы, влияющие на динамику рынка</p>
              </div>
              <button className="hidden items-center gap-1 text-xs font-semibold text-forest sm:flex">
                Все индикаторы <ArrowRight size={14} />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {market.metrics.map((metric) => <MetricCard key={metric.id} metric={metric} />)}
            </div>
          </section>

          <section id="investor-profile" className="mt-8 rounded-2xl border border-line bg-white p-5 shadow-soft sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-semibold tracking-[-0.025em]">Профиль инвестора</h2>
                <p className="mt-1 text-xs text-muted">Настройки сохраняются в браузере и используются для расчёта структуры портфеля.</p>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-[#f2f6f3] px-4 py-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">Оценка рынка</span>
                <span className="text-2xl font-semibold tracking-[-0.05em] text-forest">{marketScore}</span>
                <span className="text-xs text-muted">/ 100</span>
              </div>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <label className="text-xs font-medium text-muted">
                Инвестиционный горизонт
                <select
                  aria-label="Инвестиционный горизонт"
                  value={investorProfile.horizon}
                  onChange={(event) => setInvestorProfile({ ...investorProfile, horizon: event.target.value as InvestmentHorizon })}
                  className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm font-semibold text-ink outline-none focus:border-forest"
                >
                  {horizonOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <label className="text-xs font-medium text-muted">
                Отношение к риску
                <select
                  aria-label="Отношение к риску"
                  value={investorProfile.riskTolerance}
                  onChange={(event) => setInvestorProfile({ ...investorProfile, riskTolerance: event.target.value as RiskTolerance })}
                  className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm font-semibold text-ink outline-none focus:border-forest"
                >
                  {riskOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <label className="text-xs font-medium text-muted">
                Инвестиционная цель
                <select
                  aria-label="Инвестиционная цель"
                  value={investorProfile.goal}
                  onChange={(event) => setInvestorProfile({ ...investorProfile, goal: event.target.value as InvestmentGoal })}
                  className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm font-semibold text-ink outline-none focus:border-forest"
                >
                  {goalOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
            </div>
            <div className="mt-5 flex flex-col justify-between gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
              <p className="text-[11px] leading-relaxed text-muted">Аналитический инструмент, а не финансовая консультация. Оценка не гарантирует будущую доходность.</p>
              <div className="flex gap-2">
                <button
                  onClick={() => downloadReport('json')}
                  className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-[#4c5b53] transition hover:bg-canvas"
                >
                  <Download size={14} /> JSON
                </button>
                <button
                  onClick={() => downloadReport('csv')}
                  className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-[#4c5b53] transition hover:bg-canvas"
                >
                  <Download size={14} /> CSV
                </button>
              </div>
            </div>
          </section>

          <section className="mt-4">
            <PortfolioChart
              market={market}
              marketSource={marketSource}
              visibleAssets={visibleAssets}
              setVisibleAssets={setVisibleAssets}
              period={period}
              setPeriod={setPeriod}
            />
          </section>

          <section className="mt-8">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-semibold tracking-[-0.03em]">Рекомендуемая структура портфеля</h2>
                <p className="mt-1 text-xs text-muted">Доли нормированы до 100%; объяснение учитывает профиль и рыночную оценку.</p>
              </div>
              <Sparkles size={18} className="shrink-0 text-[#c4914c]" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {recommendations.map((asset) => (
                <article key={asset.id} className="rounded-2xl border border-line bg-white p-4 shadow-soft">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold">{asset.label}</h3>
                    <span className="text-xl font-semibold tracking-[-0.04em] text-forest">{asset.percentage}%</span>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">{asset.explanation}</p>
                </article>
              ))}
            </div>
          </section>

          <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-5 text-[10px] text-muted">
            <span>MacroPulse · Инструмент для аналитических целей, не является инвестиционной рекомендацией.</span>
            <span className="inline-flex items-center gap-1.5">
              <Command size={12} />
              {marketSource === 'current'
                ? 'Bitcoin: CoinGecko · макрометрики и история демонстрационные'
                : `Демонстрационные данные · ${totalAssets} актива`}
            </span>
          </footer>
            </>
          )}
        </main>
      </div>
    </div>
  )
}

export default App
