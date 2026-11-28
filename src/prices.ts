// Market-data layer for GlanceIDR — read-only public APIs, no keys.
// Primary USD prices come from Hyperliquid (a Track 02 app: "check a live
// price at a glance"). CoinGecko supplies IDR prices + 24h changes.
// ER-API supplies the USD->IDR rate when CoinGecko is unavailable.
// Binance is NOT used: it returns HTTP 451 (restricted location) from here.

export interface CoinQuote {
  id: string
  symbol: string
  name: string
  usd: number
  idr: number
  change24h: number // percent; 0 when unknown
}

export interface PriceData {
  quotes: CoinQuote[]
  usdIdr: number
  source: string
  fetchedAt: Date
}

export const COINS = [
  { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin' },
  { id: 'ethereum', symbol: 'ETH', name: 'Ethereum' },
  { id: 'solana', symbol: 'SOL', name: 'Solana' },
  { id: 'tether', symbol: 'USDT', name: 'Tether' },
] as const

const GECKO_URL =
  'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,tether&vs_currencies=idr,usd&include_24hr_change=true'
const HYPERLIQUID_URL = 'https://api.hyperliquid.xyz/info'
const ER_API_URL = 'https://open.er-api.com/v6/latest/USD'

/** Last known USD->IDR rate; seeded from a verified quote, updated on fetch. */
let lastUsdIdr = 18350

async function fetchJson(url: string, init: RequestInit | undefined, timeoutMs: number): Promise<unknown> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return (await res.json()) as unknown
  } finally {
    clearTimeout(timer)
  }
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : null
}

function asNumber(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string') {
    const n = Number(v)
    if (Number.isFinite(n)) return n
  }
  return undefined
}

/** Fetch live prices. Throws only when no usable quote could be built. */
export async function fetchPrices(): Promise<PriceData> {
  const [gecko, hl, rate] = await Promise.all([
    fetchJson(GECKO_URL, undefined, 10000).catch(() => null),
    fetchJson(
      HYPERLIQUID_URL,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"type":"allMids"}' },
      10000,
    ).catch(() => null),
    fetchJson(ER_API_URL, undefined, 10000).catch(() => null),
  ])

  const geckoRec = asRecord(gecko)
  const hlRec = asRecord(hl)
  const rateRec = asRecord(rate)

  // USD->IDR rate: prefer ER-API, else the CoinGecko BTC cross-rate.
  let usdIdr = lastUsdIdr
  const erRate = rateRec ? asRecord(rateRec.rates) : null
  const erIdr = erRate ? asNumber(erRate.IDR) : undefined
  if (erIdr && erIdr > 1000 && erIdr < 100000) usdIdr = erIdr

  const quotes: CoinQuote[] = []
  for (const coin of COINS) {
    const row = geckoRec ? asRecord(geckoRec[coin.id]) : null
    const geckoUsd = row ? asNumber(row.usd) : undefined
    const geckoIdr = row ? asNumber(row.idr) : undefined
    const change = row ? asNumber(row.usd_24h_change) : undefined
    // Hyperliquid mid (USD) for the perps it lists; USDT has no perp mid.
    const hlUsd = hlRec ? asNumber(hlRec[coin.symbol]) : undefined
    const usd = hlUsd ?? geckoUsd ?? (coin.symbol === 'USDT' ? 1 : undefined)
    if (usd === undefined) continue
    const idr = geckoIdr ?? usd * usdIdr
    quotes.push({
      id: coin.id,
      symbol: coin.symbol,
      name: coin.name,
      usd,
      idr,
      change24h: change ?? 0,
    })
    if (geckoUsd && geckoIdr && geckoUsd > 0) {
      const cross = geckoIdr / geckoUsd
      if (cross > 1000 && cross < 100000) usdIdr = cross
    }
  }

  if (quotes.length === 0) throw new Error('No price source responded')
  lastUsdIdr = usdIdr

  const parts: string[] = []
  if (hlRec) parts.push('Hyperliquid')
  if (geckoRec) parts.push('CoinGecko')
  if (erRate) parts.push('ER-API')
  return { quotes, usdIdr, source: parts.join(' + ') || 'cache', fetchedAt: new Date() }
}
