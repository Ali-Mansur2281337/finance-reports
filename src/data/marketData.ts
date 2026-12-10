export type MarketPhase = 'risk-on' | 'cautious' | 'risk-off'

export type MacroMetric = {
  id: string
  label: string
  value: number
  unit: string
  change: number
  changeLabel: string
  description: string
  color: string
  history: number[]
}

export type AssetPoint = {
  date: string
  [assetId: string]: number | string
}

export type MarketAsset = {
  id: string
  name: string
  ticker: string
  color: string
  latestPrice: number
  basePrice: number
}

export type MarketData = {
  asOf: string
  phase: MarketPhase
  phaseScore: number
  phaseSummary: string
  metrics: MacroMetric[]
  assets: MarketAsset[]
  performance: AssetPoint[]
}

const dates = Array.from({ length: 12 }, (_, index) => {
  const date = new Date()
  date.setDate(1)
  date.setMonth(date.getMonth() - (11 - index))
  const month = new Intl.DateTimeFormat('ru-RU', { month: 'short' }).format(date).replace('.', '')
  return index === 0 ? `${month} ${date.getFullYear().toString().slice(-2)}` : month
})

const assetSeries = {
  sp500: [100, 101.2, 102.5, 101.8, 104.1, 105.3, 104.8, 107.2, 108.4, 107.6, 110.2, 112.6],
  nasdaq: [100, 102.4, 104.6, 103.2, 106.8, 109.5, 108.3, 112.2, 113.1, 111.8, 116.7, 120.4],
  bitcoin: [100, 103.6, 108.8, 105.2, 111.4, 115.1, 109.3, 117.6, 121.8, 116.5, 124.3, 127.9],
  gold: [100, 100.8, 102.2, 104.1, 103.5, 105.7, 107.6, 106.9, 109.3, 111.8, 113.2, 115.1],
}

export const initialMarketData: MarketData = {
  asOf: 'Демо-набор',
  phase: 'cautious',
  phaseScore: 62,
  phaseSummary: 'Рынок сохраняет позитивный настрой, но участники внимательно следят за инфляцией и ставками.',
  metrics: [
    {
      id: 'inflation',
      label: 'Инфляция США',
      value: 3.2,
      unit: '%',
      change: -0.2,
      changeLabel: 'за месяц',
      description: 'CPI · год к году',
      color: '#598b71',
      history: [4.1, 3.9, 3.8, 3.6, 3.7, 3.4, 3.5, 3.3, 3.2, 3.4, 3.1, 3.2],
    },
    {
      id: 'rate',
      label: 'Ключевая ставка',
      value: 4.5,
      unit: '%',
      change: -0.25,
      changeLabel: 'последнее решение',
      description: 'ФРС · верхняя граница',
      color: '#d49a53',
      history: [5.5, 5.5, 5.5, 5.5, 5.25, 5.25, 5.25, 5, 5, 4.75, 4.75, 4.5],
    },
    {
      id: 'yield',
      label: 'Доходность 10Y',
      value: 4.18,
      unit: '%',
      change: 0.08,
      changeLabel: 'за неделю',
      description: 'Гособлигации США',
      color: '#7886ba',
      history: [3.9, 4.05, 4.12, 4.25, 4.1, 4.22, 4.31, 4.19, 4.27, 4.14, 4.1, 4.18],
    },
    {
      id: 'vix',
      label: 'Индекс страха',
      value: 18.6,
      unit: '',
      change: -2.4,
      changeLabel: 'за неделю',
      description: 'VIX · волатильность',
      color: '#cf7864',
      history: [23, 21, 19, 22, 20, 17, 18, 16, 19, 21, 18, 18.6],
    },
  ],
  assets: [
    { id: 'sp500', name: 'S&P 500', ticker: 'SPX', color: '#286c56', latestPrice: 5942.47, basePrice: 5942.47 },
    { id: 'nasdaq', name: 'Nasdaq 100', ticker: 'NDX', color: '#7085c2', latestPrice: 21168.5, basePrice: 21168.5 },
    { id: 'bitcoin', name: 'Bitcoin', ticker: 'BTC', color: '#dc9853', latestPrice: 97240, basePrice: 76000 },
    { id: 'gold', name: 'Золото', ticker: 'XAU', color: '#9a7c43', latestPrice: 2658.2, basePrice: 2658.2 },
  ],
  performance: dates.map((date, index) => ({
    date,
    sp500: assetSeries.sp500[index],
    nasdaq: assetSeries.nasdaq[index],
    bitcoin: assetSeries.bitcoin[index],
    gold: assetSeries.gold[index],
  })),
}
