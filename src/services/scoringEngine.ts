export type InvestmentHorizon = 'under-1-year' | '1-3-years' | '3-7-years' | 'over-7-years'
export type RiskTolerance = 'low' | 'moderate' | 'high'
export type InvestmentGoal = 'inflation-protection' | 'balanced' | 'maximum-growth'

export type InvestorProfile = {
  horizon: InvestmentHorizon
  riskTolerance: RiskTolerance
  goal: InvestmentGoal
}

export type ScoringMetric = {
  id: string
  value: number
  change: number
}

export type AssetAllocation = {
  id: 'equities' | 'bonds' | 'moneyMarket' | 'commodities'
  label: string
  percentage: number
  explanation: string
}

export type PortfolioHoldings = Record<AssetAllocation['id'], number>

export type RebalanceAction = 'buy' | 'sell' | 'hold'

export type RebalanceItem = {
  id: AssetAllocation['id']
  label: string
  currentAmount: number
  currentPercentage: number
  targetPercentage: number
  targetAmount: number
  adjustmentAmount: number
  adjustmentPercentagePoints: number
  action: RebalanceAction
}

export type RebalanceResult = {
  totalValue: number
  items: RebalanceItem[]
}

export type ScoringReport = {
  generatedAt: string
  marketScore: number
  profile: InvestorProfile
  allocations: AssetAllocation[]
  disclaimer: string
}

export const portfolioGrowthScenarios = [
  { id: 'pessimistic', label: 'Пессимистичный', annualReturn: 0.02 },
  { id: 'base', label: 'Базовый', annualReturn: 0.06 },
  { id: 'optimistic', label: 'Оптимистичный', annualReturn: 0.1 },
] as const

export type ProjectionScenarioId = typeof portfolioGrowthScenarios[number]['id']

export type ProjectionValue = {
  nominal: number
  real: number
}

export type ProjectionPoint = {
  year: number
} & Record<ProjectionScenarioId, ProjectionValue>

type Weights = Partial<Record<ScoringMetric['id'], number>>

const scoringWeights: Weights = {
  inflation: 30,
  vix: 30,
  rate: 20,
  yield: 20,
}

const assetLabels: Record<AssetAllocation['id'], string> = {
  equities: 'Акции',
  bonds: 'Облигации',
  moneyMarket: 'Фонды денежного рынка',
  commodities: 'Золото и сырьё',
}

const assetRisks: Record<AssetAllocation['id'], string> = {
  equities: 'Риск: высокая волатильность и возможное снижение стоимости акций.',
  bonds: 'Риск: рост ставок может снизить рыночную стоимость облигаций; есть кредитный риск.',
  moneyMarket: 'Риск: доходность может снизиться вслед за ставками и не всегда покрывает инфляцию.',
  commodities: 'Риск: сырьевые цены изменчивы, а золото не приносит процентного дохода.',
}

const profileAllocation: Record<RiskTolerance, Record<AssetAllocation['id'], number>> = {
  low: { equities: 25, bonds: 40, moneyMarket: 25, commodities: 10 },
  moderate: { equities: 50, bonds: 25, moneyMarket: 15, commodities: 10 },
  high: { equities: 70, bonds: 15, moneyMarket: 8, commodities: 7 },
}

const disclaimer = 'Аналитический инструмент, а не финансовая консультация. Расчёты основаны на демонстрационных данных и не учитывают индивидуальные обстоятельства.'

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function metricScore(id: string, value: number) {
  switch (id) {
    case 'inflation':
      return clamp(100 - Math.abs(value - 2) * 12, 0, 100)
    case 'vix':
      return clamp(100 - Math.max(0, value - 12) * 3.2, 0, 100)
    case 'rate':
      return clamp(100 - Math.abs(value - 3) * 9, 0, 100)
    case 'yield':
      return clamp(100 - Math.abs(value - 3.5) * 12, 0, 100)
    default:
      return 50
  }
}

function adverseTrendPenalty(id: string, change: number) {
  const worseningChange = id === 'inflation' || id === 'vix' || id === 'rate' || id === 'yield'
    ? Math.max(0, change)
    : 0
  const sensitivity: Record<string, number> = { inflation: 5, vix: 2, rate: 4, yield: 3 }
  return worseningChange * (sensitivity[id] ?? 0)
}

export function calculateMarketScore(metrics: readonly ScoringMetric[]): number {
  let weightedScore = 0
  let totalWeight = 0

  for (const metric of metrics) {
    const weight = scoringWeights[metric.id]
    if (weight === undefined || !Number.isFinite(metric.value)) continue

    const change = Number.isFinite(metric.change) ? metric.change : 0
    weightedScore += clamp(metricScore(metric.id, metric.value) - adverseTrendPenalty(metric.id, change), 0, 100) * weight
    totalWeight += weight
  }

  if (totalWeight === 0) return 50
  return Math.round(clamp(weightedScore / totalWeight, 0, 100))
}

function getProfileAllocation(profile: InvestorProfile): Record<AssetAllocation['id'], number> {
  const allocation = { ...profileAllocation[profile.riskTolerance] }

  switch (profile.horizon) {
    case 'under-1-year':
      allocation.equities -= 15
      allocation.bonds += 5
      allocation.moneyMarket += 10
      break
    case '1-3-years':
      allocation.equities -= 7
      allocation.bonds += 3
      allocation.moneyMarket += 4
      break
    case 'over-7-years':
      allocation.equities += 8
      allocation.bonds -= 5
      allocation.moneyMarket -= 3
      break
  }

  switch (profile.goal) {
    case 'inflation-protection':
      allocation.equities += 3
      allocation.bonds -= 5
      allocation.moneyMarket -= 2
      allocation.commodities += 4
      break
    case 'maximum-growth':
      allocation.equities += 8
      allocation.bonds -= 5
      allocation.moneyMarket -= 5
      allocation.commodities += 2
      break
  }

  return allocation
}

function normalizePercentages(values: Record<AssetAllocation['id'], number>) {
  const ids = Object.keys(assetLabels) as AssetAllocation['id'][]
  const safeValues = ids.map((id) => Math.max(0, values[id]))
  const total = safeValues.reduce((sum, value) => sum + value, 0)
  const exact = safeValues.map((value) => (total > 0 ? (value / total) * 100 : 25))
  const rounded = exact.map(Math.floor)
  let remainder = 100 - rounded.reduce((sum, value) => sum + value, 0)
  const fractionalOrder = exact
    .map((value, index) => ({ index, fraction: value - rounded[index] }))
    .sort((a, b) => b.fraction - a.fraction)

  for (let index = 0; index < remainder; index += 1) {
    rounded[fractionalOrder[index % fractionalOrder.length].index] += 1
  }

  return Object.fromEntries(ids.map((id, index) => [id, rounded[index]])) as Record<AssetAllocation['id'], number>
}

function profileReason(profile: InvestorProfile, id: AssetAllocation['id']) {
  if (id === 'equities') {
    if (profile.horizon === 'under-1-year') return 'короткий горизонт ограничивает долю волатильных активов'
    if (profile.horizon === 'over-7-years' || profile.goal === 'maximum-growth') return 'длинный горизонт или цель роста допускают большую долю акций'
    if (profile.riskTolerance === 'low') return 'низкая толерантность к риску ограничивает долю акций'
    return 'доля акций соответствует выбранному риску и цели'
  }
  if (id === 'bonds') {
    if (profile.horizon === 'under-1-year' || profile.riskTolerance === 'low') return 'короткий горизонт или низкий риск повышают роль облигаций'
    if (profile.goal === 'maximum-growth' || profile.goal === 'inflation-protection') return 'выбранная цель предполагает меньшую долю облигаций'
    return 'облигации смягчают колебания портфеля'
  }
  if (id === 'moneyMarket') {
    if (profile.horizon === 'under-1-year' || profile.riskTolerance === 'low') return 'короткий горизонт или низкий риск повышают долю ликвидных инструментов'
    if (profile.goal === 'maximum-growth') return 'цель роста уменьшает долю денежных инструментов'
    return 'денежный рынок добавляет ликвидность портфелю'
  }
  if (profile.goal === 'inflation-protection') return 'цель защиты от инфляции повышает роль золота и сырья'
  if (profile.goal === 'maximum-growth') return 'диверсификация сохраняется при приоритете роста'
  return 'золото и сырьё добавляют диверсификацию'
}

function marketReason(id: AssetAllocation['id'], score: number, inflation: number | undefined) {
  if (id === 'equities') {
    return score >= 60
      ? 'оценка среды поддерживает рискованные активы'
      : 'слабая оценка среды уменьшает экспозицию к риску'
  }
  if (id === 'bonds') {
    return score < 60
      ? 'сдержанный рыночный фон повышает защитную роль облигаций'
      : 'более благоприятный рыночный фон допускает меньшую защитную долю'
  }
  if (id === 'moneyMarket') {
    return score < 60
      ? 'неопределённость повышает ценность ликвидного резерва'
      : 'более благоприятная среда позволяет сократить долю резерва'
  }
  if (inflation !== undefined && inflation >= 3) {
    return score >= 60
      ? 'повышенная инфляция частично компенсирует снижение защитной доли сырьевых активов'
      : 'повышенная инфляция усиливает защитную роль сырьевых активов'
  }
  return score < 60
    ? 'защитная диверсификация помогает при неопределённости'
    : 'доля ограничена ради баланса с другими классами активов'
}

export function recommendPortfolio(
  metrics: readonly ScoringMetric[],
  profile: InvestorProfile,
): AssetAllocation[] {
  const score = calculateMarketScore(metrics)
  const baseline = getProfileAllocation(profile)
  const marketTilt = clamp((score - 60) / 4, -10, 10)
  const inflation = metrics.find((metric) => metric.id === 'inflation' && Number.isFinite(metric.value))?.value
  const inflationTilt = inflation === undefined ? 0 : clamp((inflation - 2.5) * 1.5, 0, 5)
  const adjusted = {
    equities: baseline.equities + marketTilt,
    bonds: baseline.bonds - marketTilt * 0.35 - inflationTilt * 0.2,
    moneyMarket: baseline.moneyMarket - marketTilt * 0.45 - inflationTilt * 0.2,
    commodities: baseline.commodities - marketTilt * 0.2 + inflationTilt * 0.4,
  }
  const percentages = normalizePercentages(adjusted)

  return (Object.keys(assetLabels) as AssetAllocation['id'][]).map((id) => {
    const difference = percentages[id] - baseline[id]
    const adjustment = difference > 0
      ? `Доля увеличена на ${difference} п.п.`
      : difference < 0
        ? `Доля снижена на ${Math.abs(difference)} п.п.`
        : 'Доля сохранена на базовом уровне.'

    return {
      id,
      label: assetLabels[id],
      percentage: percentages[id],
      explanation: `${adjustment} относительно профиля: ${profileReason(profile, id)}; ${marketReason(id, score, inflation)}. ${assetRisks[id]}`,
    }
  })
}

export function createScoringReport(
  metrics: readonly ScoringMetric[],
  profile: InvestorProfile,
  generatedAt: string,
): ScoringReport {
  return {
    generatedAt,
    marketScore: calculateMarketScore(metrics),
    profile: { ...profile },
    allocations: recommendPortfolio(metrics, profile),
    disclaimer,
  }
}

export function formatReportAsCsv(report: ScoringReport): string {
  const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`
  const rows = [
    ['Оценка рынка', report.marketScore],
    ['Дата отчёта', report.generatedAt],
    ['Горизонт', report.profile.horizon],
    ['Отношение к риску', report.profile.riskTolerance],
    ['Цель', report.profile.goal],
    [],
    ['Класс активов', 'Доля, %', 'Объяснение'],
    ...report.allocations.map((asset) => [asset.label, asset.percentage, asset.explanation]),
    [],
    ['Дисклеймер', report.disclaimer],
  ]

  return `\uFEFF${rows.map((row) => row.map(escape).join(',')).join('\r\n')}`
}

function roundToTwoDecimals(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function calculateRebalance(
  holdings: PortfolioHoldings,
  recommendedAllocations: readonly AssetAllocation[],
): RebalanceResult {
  const assetIds = Object.keys(assetLabels) as AssetAllocation['id'][]
  const allocationIds = new Set(recommendedAllocations.map((allocation) => allocation.id))

  if (recommendedAllocations.length !== assetIds.length || allocationIds.size !== assetIds.length) {
    throw new RangeError('Для ребалансировки требуется ровно одна рекомендация на каждый класс активов.')
  }

  for (const id of assetIds) {
    if (!Number.isFinite(holdings[id]) || holdings[id] < 0) {
      throw new RangeError(`Сумма актива «${assetLabels[id]}» должна быть неотрицательным числом.`)
    }
  }

  const targetTotal = recommendedAllocations.reduce((sum, allocation) => {
    if (!Number.isFinite(allocation.percentage) || allocation.percentage < 0) {
      throw new RangeError('Рекомендуемые доли должны быть неотрицательными числами.')
    }
    return sum + allocation.percentage
  }, 0)

  if (Math.abs(targetTotal - 100) > 0.01) {
    throw new RangeError('Сумма рекомендуемых долей должна составлять 100%.')
  }

  const totalValue = roundToTwoDecimals(assetIds.reduce((sum, id) => sum + holdings[id], 0))
  const items = assetIds.map((id) => {
    const allocation = recommendedAllocations.find((item) => item.id === id)
    if (!allocation) {
      throw new RangeError(`Для класса активов «${assetLabels[id]}» нет целевой доли.`)
    }

    const currentAmount = holdings[id]
    const currentPercentage = totalValue > 0 ? (currentAmount / totalValue) * 100 : 0
    const targetAmount = roundToTwoDecimals((totalValue * allocation.percentage) / 100)
    const difference = roundToTwoDecimals(targetAmount - currentAmount)

    return {
      id,
      label: allocation.label,
      currentAmount,
      currentPercentage,
      targetPercentage: allocation.percentage,
      targetAmount,
      adjustmentAmount: Math.abs(difference),
      adjustmentPercentagePoints: allocation.percentage - currentPercentage,
      action: difference > 0 ? 'buy' : difference < 0 ? 'sell' : 'hold',
    } satisfies RebalanceItem
  })

  return { totalValue, items }
}

export function calculatePortfolioProjection(
  initialCapital: number,
  monthlyContribution: number,
  years: number,
  annualInflationRate: number,
): ProjectionPoint[] {
  if (!Number.isFinite(initialCapital) || initialCapital < 0) {
    throw new RangeError('Начальный капитал должен быть неотрицательным числом.')
  }
  if (!Number.isFinite(monthlyContribution) || monthlyContribution < 0) {
    throw new RangeError('Ежемесячное пополнение должно быть неотрицательным числом.')
  }
  if (!Number.isInteger(years) || years < 1 || years > 15) {
    throw new RangeError('Срок симуляции должен быть целым числом от 1 до 15 лет.')
  }
  if (!Number.isFinite(annualInflationRate) || annualInflationRate < 0) {
    throw new RangeError('Инфляция должна быть неотрицательным числом.')
  }

  const balances: Record<ProjectionScenarioId, number> = {
    pessimistic: initialCapital,
    base: initialCapital,
    optimistic: initialCapital,
  }
  const points: ProjectionPoint[] = [{
    year: 0,
    pessimistic: { nominal: initialCapital, real: initialCapital },
    base: { nominal: initialCapital, real: initialCapital },
    optimistic: { nominal: initialCapital, real: initialCapital },
  }]

  for (let year = 1; year <= years; year += 1) {
    for (const scenario of portfolioGrowthScenarios) {
      const monthlyGrowth = Math.pow(1 + scenario.annualReturn, 1 / 12)
      for (let month = 0; month < 12; month += 1) {
        balances[scenario.id] = balances[scenario.id] * monthlyGrowth + monthlyContribution
      }
    }

    const inflationFactor = Math.pow(1 + annualInflationRate, year)
    points.push({
      year,
      pessimistic: { nominal: balances.pessimistic, real: balances.pessimistic / inflationFactor },
      base: { nominal: balances.base, real: balances.base / inflationFactor },
      optimistic: { nominal: balances.optimistic, real: balances.optimistic / inflationFactor },
    })
  }

  return points
}
