// App state for GlanceIDR: currency, view, paper holdings, price alerts.
// Holdings are PAPER amounts (read-only demo portfolio) — the app never holds
// funds, places orders, or asks for keys. State persists via the EvenHub
// bridge localStorage when a bridge exists, else window.localStorage.

import type { CoinQuote } from './prices.ts'

export interface Holding {
  symbol: string
  amount: number
}

export interface AlertRule {
  id: string
  symbol: string
  dir: 'above' | 'below'
  thresholdIdr: number
  triggered: boolean
  seen: boolean
}

export type Currency = 'IDR' | 'USD'

export interface AppState {
  currency: Currency
  view: number // index into VIEW_NAMES
  holdings: Holding[]
  alerts: AlertRule[]
}

export const VIEW_NAMES = ['PRICES', 'PORTFOLIO', 'ALERTS'] as const

export const STORE_KEY = 'glanceidr.state.v1'

export function defaultState(): AppState {
  return {
    currency: 'IDR',
    view: 0,
    holdings: [
      { symbol: 'BTC', amount: 0.0025 },
      { symbol: 'ETH', amount: 0.05 },
      { symbol: 'SOL', amount: 2.5 },
      { symbol: 'USDT', amount: 100 },
    ],
    alerts: [
      { id: 'a1', symbol: 'BTC', dir: 'above', thresholdIdr: 1200000000, triggered: false, seen: false },
      { id: 'a2', symbol: 'BTC', dir: 'below', thresholdIdr: 1000000000, triggered: false, seen: false },
      { id: 'a3', symbol: 'ETH', dir: 'above', thresholdIdr: 33000000, triggered: false, seen: false },
      { id: 'a4', symbol: 'SOL', dir: 'above', thresholdIdr: 1500000, triggered: false, seen: false },
    ],
  }
}

export interface StorageAdapter {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
}

export function windowStorage(): StorageAdapter {
  return {
    async get(key: string) {
      try {
        return window.localStorage.getItem(key)
      } catch {
        return null
      }
    },
    async set(key: string, value: string) {
      try {
        window.localStorage.setItem(key, value)
      } catch {
        /* storage unavailable — state just won't persist */
      }
    },
  }
}

function isAlertRule(v: unknown): v is AlertRule {
  if (typeof v !== 'object' || v === null) return false
  const r = v as Record<string, unknown>
  return (
    typeof r.id === 'string' &&
    typeof r.symbol === 'string' &&
    (r.dir === 'above' || r.dir === 'below') &&
    typeof r.thresholdIdr === 'number'
  )
}

export async function loadState(storage: StorageAdapter): Promise<AppState> {
  const raw = await storage.get(STORE_KEY)
  if (!raw) return defaultState()
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const base = defaultState()
    const currency = parsed.currency === 'USD' ? 'USD' : 'IDR'
    const view = typeof parsed.view === 'number' ? parsed.view % VIEW_NAMES.length : 0
    const holdings = Array.isArray(parsed.holdings)
      ? (parsed.holdings as unknown[]).filter(
          (h): h is Holding =>
            typeof h === 'object' && h !== null && typeof (h as Holding).symbol === 'string' && typeof (h as Holding).amount === 'number',
        )
      : base.holdings
    const alerts = Array.isArray(parsed.alerts) ? (parsed.alerts as unknown[]).filter(isAlertRule) : base.alerts
    return {
      currency,
      view,
      holdings: holdings.length > 0 ? holdings : base.holdings,
      alerts: alerts.map((a) => ({ ...a, triggered: false, seen: false })),
    }
  } catch {
    return defaultState()
  }
}

export async function saveState(storage: StorageAdapter, state: AppState): Promise<void> {
  await storage.set(STORE_KEY, JSON.stringify(state))
}

/** Evaluate alerts against fresh quotes. Returns true if any alert newly fired. */
export function evaluateAlerts(state: AppState, quotes: CoinQuote[]): boolean {
  let fired = false
  for (const alert of state.alerts) {
    const quote = quotes.find((q) => q.symbol === alert.symbol)
    if (!quote) continue
    const hit = alert.dir === 'above' ? quote.idr >= alert.thresholdIdr : quote.idr <= alert.thresholdIdr
    if (hit && !alert.triggered) {
      alert.triggered = true
      alert.seen = false
      fired = true
    } else if (!hit && alert.triggered) {
      // Price moved back across the line: re-arm.
      alert.triggered = false
      alert.seen = false
    }
  }
  return fired
}

/** Unacknowledged triggered alerts, if any. */
export function pendingAlerts(state: AppState): AlertRule[] {
  return state.alerts.filter((a) => a.triggered && !a.seen)
}

/** Mark all triggered alerts as seen (one-tap dismiss on the glasses). */
export function dismissAlerts(state: AppState): void {
  for (const alert of state.alerts) {
    if (alert.triggered) alert.seen = true
  }
}

export interface PortfolioLine {
  symbol: string
  amount: number
  value: number // in the active currency
}

export function portfolioLines(state: AppState, quotes: CoinQuote[]): { lines: PortfolioLine[]; total: number } {
  const lines: PortfolioLine[] = []
  let total = 0
  for (const holding of state.holdings) {
    const quote = quotes.find((q) => q.symbol === holding.symbol)
    if (!quote) continue
    const price = state.currency === 'IDR' ? quote.idr : quote.usd
    const value = holding.amount * price
    total += value
    lines.push({ symbol: holding.symbol, amount: holding.amount, value })
  }
  return { lines, total }
}
