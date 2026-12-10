# MacroPulse

Frontend-only market dashboard built with React, TypeScript, Vite, Tailwind CSS, and Recharts.

## Run locally

```bash
npm install
npm run dev
```

Create a production build with `npm run build`.

## Market data and preferences

The browser-only service in `src/services/marketApi.ts` fetches the Bitcoin/USD quote from CoinGecko's public API; no API key or backend is required. Successful quotes are cached in `localStorage` for six hours. The header's **Обновить** button forces a fresh request. Network, timeout, and CORS errors fall back to the bundled sample data and show **Демо-режим (офлайн)**.

The macro metrics and historical chart series in `src/data/marketData.ts` remain demonstration data; only the current Bitcoin quote is live. Investor profile, portfolio value, currency, and selected chart assets are persisted in browser `localStorage` through `src/hooks/useLocalStorage.ts`.

## Portfolio simulator

The **Симулятор портфеля** tab compares user-entered holdings with the recommendations from `src/services/scoringEngine.ts`. It calculates rebalance amounts locally and plots 1–15-year pessimistic, base, and optimistic projections in today's money after inflation. Projection returns are illustrative assumptions, not forecasts.

Run the unit tests for scoring, rebalancing, and projection calculations with `npm test`.
