import type { Asset } from '@/domain/schemas'

/** Common crypto symbols → CoinGecko ids; anything else is tried as an id as typed. */
const COINGECKO: Record<string, string> = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
  USDT: 'tether',
  USDC: 'usd-coin',
  BNB: 'binancecoin',
  XRP: 'ripple',
  ADA: 'cardano',
  DOGE: 'dogecoin',
  LTC: 'litecoin',
}

/** Unit price in the asset currency as minor ×1e4 (`price_micros`), e.g. R$ 38,52 → 38_520_000. */
const toPriceMicros = (price: number) => Math.round(price * 1_000_000)

export const supportsApi = (a: Pick<Asset, 'asset_class' | 'ticker'>) =>
  !!a.ticker && ['stock', 'reit', 'etf', 'bdr', 'crypto'].includes(a.asset_class)

/**
 * Fetches current prices (RF-27). B3 assets need a brapi token (free at brapi.dev); crypto uses CoinGecko's
 * public endpoint. Only tickers are sent. Returns prices found and the tickers that failed, so the screen can
 * ask for a manual price.
 */
export async function fetchPrices(assets: readonly Asset[], brapiToken: string) {
  const found = new Map<string, number>()
  const failed: string[] = []

  const crypto = assets.filter((a) => a.asset_class === 'crypto' && a.ticker)
  if (crypto.length) {
    const ids = crypto.map((a) => COINGECKO[a.ticker.toUpperCase()] ?? a.ticker.toLowerCase())
    const vs = [...new Set(crypto.map((a) => a.currency.toLowerCase()))].join(',')
    try {
      const res = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids.join(','))}&vs_currencies=${vs}`)
      const body = res.ok ? ((await res.json()) as Record<string, Record<string, number>>) : {}
      crypto.forEach((a, i) => {
        const price = body[ids[i]]?.[a.currency.toLowerCase()]
        if (price) found.set(a.id, toPriceMicros(price))
        else failed.push(a.ticker)
      })
    } catch {
      failed.push(...crypto.map((a) => a.ticker))
    }
  }

  const b3 = assets.filter((a) => ['stock', 'reit', 'etf', 'bdr'].includes(a.asset_class) && a.ticker)
  if (b3.length && !brapiToken) failed.push(...b3.map((a) => a.ticker))
  else
    for (const a of b3) {
      try {
        const res = await fetch(`https://brapi.dev/api/quote/${encodeURIComponent(a.ticker.toUpperCase())}?token=${encodeURIComponent(brapiToken)}`)
        const body = res.ok ? ((await res.json()) as { results?: { regularMarketPrice?: number }[] }) : {}
        const price = body.results?.[0]?.regularMarketPrice
        if (price) found.set(a.id, toPriceMicros(price))
        else failed.push(a.ticker)
      } catch {
        failed.push(a.ticker)
      }
    }
  return { found, failed }
}

/** Ibovespa change from `since` to now (RF-30), or null without a token or history for the period. */
export async function fetchIbovespaChange(since: string, brapiToken: string): Promise<{ rate: number; from: string } | null> {
  if (!brapiToken) return null
  for (const range of ['5y', '1y', '3mo']) {
    try {
      const res = await fetch(`https://brapi.dev/api/quote/%5EBVSP?range=${range}&interval=1d&token=${encodeURIComponent(brapiToken)}`)
      if (!res.ok) continue
      const body = (await res.json()) as { results?: { regularMarketPrice?: number; historicalDataPrice?: { date: number; close: number }[] }[] }
      const r = body.results?.[0]
      const history = (r?.historicalDataPrice ?? []).filter((h) => h.close).sort((a, b) => a.date - b.date)
      if (!r?.regularMarketPrice || !history.length) continue
      const sinceTs = new Date(`${since}T12:00:00`).getTime() / 1000
      const start = history.find((h) => h.date >= sinceTs) ?? history[0]
      return { rate: r.regularMarketPrice / start.close - 1, from: new Date(start.date * 1000).toISOString().slice(0, 10) }
    } catch {
      /* try a shorter range */
    }
  }
  return null
}
