import { describe, expect, it } from 'vitest'
import {
  calculateMarketScore,
  calculatePortfolioProjection,
  calculateRebalance,
  createScoringReport,
  formatReportAsCsv,
  portfolioGrowthScenarios,
  recommendPortfolio,
  type AssetAllocation,
  type InvestorProfile,
} from './scoringEngine'

const metrics = [
  { id: 'inflation', value: 3.2, change: -0.2 },
  { id: 'rate', value: 4.5, change: -0.25 },
  { id: 'yield', value: 4.18, change: 0.08 },
  { id: 'vix', value: 18.6, change: -2.4 },
]

const profile: InvestorProfile = {
  horizon: '3-7-years',
  riskTolerance: 'moderate',
  goal: 'balanced',
}

const targetAllocations: AssetAllocation[] = [
  { id: 'equities', label: 'Акции', percentage: 50, explanation: '' },
  { id: 'bonds', label: 'Облигации', percentage: 25, explanation: '' },
  { id: 'moneyMarket', label: 'Фонды денежного рынка', percentage: 15, explanation: '' },
  { id: 'commodities', label: 'Золото и сырьё', percentage: 10, explanation: '' },
]

describe('market scoring', () => {
  it('returns a neutral score when no supported metrics are available', () => {
    expect(calculateMarketScore([])).toBe(50)
    expect(calculateMarketScore([{ id: 'unknown', value: 10, change: 0 }])).toBe(50)
  })

  it('keeps the score between 0 and 100 and penalizes high volatility', () => {
    const calm = calculateMarketScore([{ id: 'vix', value: 12, change: 0 }])
    const volatile = calculateMarketScore([{ id: 'vix', value: 40, change: 0 }])

    expect(calm).toBeGreaterThan(volatile)
    expect(volatile).toBeGreaterThanOrEqual(0)
    expect(calm).toBeLessThanOrEqual(100)
  })

  it('returns complete, normalized recommendations with risk explanations', () => {
    const allocations = recommendPortfolio(metrics, profile)

    expect(allocations).toHaveLength(4)
    expect(allocations.reduce((sum, item) => sum + item.percentage, 0)).toBe(100)
    expect(allocations.every((item) => item.explanation.includes('Риск:'))).toBe(true)
  })

  it('creates JSON-ready reports and escaped CSV output', () => {
    const report = createScoringReport(metrics, profile, '2026-12-10T00:00:00.000Z')
    const csv = formatReportAsCsv(report)

    expect(report.marketScore).toBe(calculateMarketScore(metrics))
    expect(report.allocations).toHaveLength(4)
    expect(csv).toContain('\uFEFF')
    expect(csv).toContain('"Класс активов","Доля, %","Объяснение"')
    expect(csv).toContain('"Дисклеймер"')
  })
})

describe('portfolio rebalancing', () => {
  it('calculates current shares and amounts to buy or sell against target weights', () => {
    const result = calculateRebalance(
      { equities: 60, bonds: 20, moneyMarket: 10, commodities: 10 },
      targetAllocations,
    )

    expect(result.totalValue).toBe(100)
    expect(result.items.map((item) => item.currentPercentage)).toEqual([60, 20, 10, 10])
    expect(result.items.map((item) => item.action)).toEqual(['sell', 'buy', 'buy', 'hold'])
    expect(result.items.map((item) => item.adjustmentAmount)).toEqual([10, 5, 5, 0])
    expect(result.items[0].adjustmentPercentagePoints).toBe(-10)
  })

  it('handles an empty portfolio without producing invalid amounts', () => {
    const result = calculateRebalance(
      { equities: 0, bonds: 0, moneyMarket: 0, commodities: 0 },
      targetAllocations,
    )

    expect(result.totalValue).toBe(0)
    expect(result.items.every((item) => item.action === 'hold' && item.adjustmentAmount === 0)).toBe(true)
  })

  it('rejects negative holdings and target allocations that do not total 100%', () => {
    expect(() => calculateRebalance(
      { equities: -1, bonds: 20, moneyMarket: 10, commodities: 10 },
      targetAllocations,
    )).toThrow(RangeError)
    expect(() => calculateRebalance(
      { equities: 60, bonds: 20, moneyMarket: 10, commodities: 10 },
      targetAllocations.slice(1),
    )).toThrow(RangeError)
  })
})

describe('portfolio projection', () => {
  it('projects monthly contributions into nominal and inflation-adjusted scenarios', () => {
    const projection = calculatePortfolioProjection(12_000, 500, 5, 0.03)
    const finalYear = projection[projection.length - 1]

    expect(projection).toHaveLength(6)
    expect(projection[0].base.nominal).toBe(12_000)
    expect(finalYear.pessimistic.nominal).toBeGreaterThan(12_000 + 5 * 12 * 500)
    expect(finalYear.pessimistic.nominal).toBeLessThan(finalYear.base.nominal)
    expect(finalYear.base.nominal).toBeLessThan(finalYear.optimistic.nominal)
    expect(finalYear.base.real).toBeLessThan(finalYear.base.nominal)
    expect(portfolioGrowthScenarios).toHaveLength(3)
  })

  it('rejects horizons outside 1–15 years', () => {
    expect(() => calculatePortfolioProjection(0, 0, 0, 0.03)).toThrow(RangeError)
    expect(() => calculatePortfolioProjection(0, 0, 16, 0.03)).toThrow(RangeError)
  })
})
