import type { MarketData } from '../data/marketData'

export type MarketDataSource = 'current' | 'demo'

export type MarketDataResult = {
  market: MarketData
  source: MarketDataSource
  message?: string
}

type CoinGeckoResponse = {
  bitcoin?: { usd?: number }
}

type CachedQuote = {
  price: number
  fetchedAt: number
}

type CacheReadResult = {
  quote: CachedQuote | null
  message?: string
}

const cacheKey = 'macropulse.market-api.bitcoin'
export const marketDataCacheTtlMs = 6 * 60 * 60 * 1000
const requestTimeoutMs = 8_000
let inFlightRequest: Promise<CachedQuote> | null = null

function isCachedQuote(value: unknown): value is CachedQuote {
  if (typeof value !== 'object' || value === null) return false
  const entry = value as Partial<CachedQuote>
  return Number.isFinite(entry.price) && Number.isFinite(entry.fetchedAt)
}

function readCachedQuote(now: number): CacheReadResult {
  try {
    const stored = window.localStorage.getItem(cacheKey)
    if (stored === null) return { quote: null }

    const entry: unknown = JSON.parse(stored)
    if (!isCachedQuote(entry) || entry.fetchedAt > now || now - entry.fetchedAt >= marketDataCacheTtlMs) {
      return { quote: null }
    }

    return { quote: entry }
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'неизвестная ошибка'
    return { quote: null, message: `Не удалось прочитать локальный кэш: ${detail}` }
  }
}

function writeCachedQuote(quote: CachedQuote) {
  try {
    window.localStorage.setItem(cacheKey, JSON.stringify(quote))
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'неизвестная ошибка'
    return `Не удалось сохранить кэш в localStorage: ${detail}`
  }
  return undefined
}

async function requestQuote(): Promise<CachedQuote> {
  if (inFlightRequest) return inFlightRequest

  inFlightRequest = (async () => {
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), requestTimeoutMs)

    try {
      const response = await fetch(
        'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd',
        { headers: { Accept: 'application/json' }, signal: controller.signal },
      )

      if (!response.ok) {
        throw new Error(`Источник данных ответил с кодом ${response.status}.`)
      }

      const payload = (await response.json()) as CoinGeckoResponse
      const price = payload.bitcoin?.usd
      if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
        throw new Error('В ответе источника отсутствует корректная цена Bitcoin.')
      }

      return { price, fetchedAt: Date.now() }
    } catch (error) {
      if (controller.signal.aborted) {
        throw new Error('Истёк таймаут ожидания ответа рыночного источника.')
      }
      if (error instanceof TypeError) {
        throw new Error('Источник данных недоступен: проверьте сеть или разрешение CORS.')
      }
      throw error
    } finally {
      window.clearTimeout(timeout)
    }
  })().finally(() => {
    inFlightRequest = null
  })

  return inFlightRequest
}

function applyQuote(fallback: MarketData, quote: CachedQuote): MarketData {
  const bitcoin = fallback.assets.find((asset) => asset.id === 'bitcoin')
  if (!bitcoin || bitcoin.basePrice <= 0) {
    throw new Error('В резервных данных отсутствует Bitcoin или его базовая цена.')
  }

  return {
    ...fallback,
    asOf: `Обновлено: ${new Date(quote.fetchedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`,
    assets: fallback.assets.map((asset) =>
      asset.id === 'bitcoin' ? { ...asset, latestPrice: quote.price } : asset,
    ),
    performance: fallback.performance.map((point, index) =>
      index === fallback.performance.length - 1
        ? { ...point, bitcoin: (quote.price / bitcoin.basePrice) * 100 }
        : point,
    ),
  }
}

export async function loadMarketData(
  fallback: MarketData,
  forceRefresh = false,
): Promise<MarketDataResult> {
  let cacheMessage: string | undefined

  if (!forceRefresh) {
    const cached = readCachedQuote(Date.now())
    cacheMessage = cached.message
    if (cached.quote) {
      try {
        return {
          market: applyQuote(fallback, cached.quote),
          source: 'current',
          ...(cacheMessage ? { message: cacheMessage } : {}),
        }
      } catch (error) {
        return {
          market: fallback,
          source: 'demo',
          message: error instanceof Error ? error.message : 'Не удалось применить кэшированную котировку.',
        }
      }
    }
  }

  try {
    const quote = await requestQuote()
    const cacheWriteMessage = writeCachedQuote(quote)
    const messages = [cacheMessage, cacheWriteMessage].filter((message): message is string => Boolean(message))
    return {
      market: applyQuote(fallback, quote),
      source: 'current',
      ...(messages.length ? { message: messages.join(' ') } : {}),
    }
  } catch (error) {
    const requestMessage = error instanceof Error ? error.message : 'Не удалось загрузить рыночные данные.'
    return {
      market: fallback,
      source: 'demo',
      message: [requestMessage, cacheMessage].filter(Boolean).join(' '),
    }
  }
}
