// Renders the 576x288 glasses screen as plain text.
// The G2 firmware shows one text container: no fonts, no alignment, no CSS.
// Keep every line short (<= ~34 chars) so it fits one screen without scroll.

import { arrow, fmtAmount, fmtIDR, fmtPct, fmtTime, fmtUSD } from './format.ts'
import type { PriceData } from './prices.ts'
import { VIEW_NAMES, pendingAlerts, portfolioLines, type AppState } from './state.ts'

export type ScreenStatus = 'loading' | 'live' | 'offline'

function priceString(quote: { usd: number; idr: number }, currency: 'IDR' | 'USD'): string {
  return currency === 'IDR' ? fmtIDR(quote.idr) : fmtUSD(quote.usd)
}

function header(state: AppState, now: Date): string {
  const alertMark = pendingAlerts(state).length > 0 ? ' ! ALERT' : ''
  return `GLANCEIDR  ${fmtTime(now)}  ${state.currency}${alertMark}`
}

function footer(): string {
  return 'scroll: views · tap: refresh'
}

export function renderGlassesText(state: AppState, data: PriceData | null, status: ScreenStatus, now: Date): string {
  const head = header(state, now)

  if (status === 'loading' && !data) {
    return `${head}\n\nLoading prices...\nHyperliquid + CoinGecko`
  }
  if (!data) {
    return `${head}\n\nNo prices yet.\nCheck connection,\ntap to retry.`
  }

  const view = VIEW_NAMES[state.view % VIEW_NAMES.length]
  const lines: string[] = [head, `— ${view} —`]

  if (view === 'PRICES') {
    for (const q of data.quotes) {
      lines.push(`${q.symbol.padEnd(4)} ${priceString(q, state.currency)}  ${arrow(q.change24h)}${fmtPct(q.change24h)}`)
    }
  } else if (view === 'PORTFOLIO') {
    const { lines: plines, total } = portfolioLines(state, data.quotes)
    const totalStr = state.currency === 'IDR' ? fmtIDR(total) : fmtUSD(total)
    lines.push(`TOTAL  ${totalStr}`)
    for (const line of plines) {
      const valueStr = state.currency === 'IDR' ? fmtIDR(line.value) : fmtUSD(line.value)
      lines.push(`${line.symbol.padEnd(4)} ${fmtAmount(line.amount)}  ${valueStr}`)
    }
  } else {
    // ALERTS
    if (state.alerts.length === 0) {
      lines.push('No alerts yet.')
      lines.push('Add some on the phone.')
    } else {
      for (const alert of state.alerts) {
        const op = alert.dir === 'above' ? '>' : '<'
        const mark = alert.triggered ? (alert.seen ? 'SEEN' : 'TRIGGERED') : 'ARMED'
        lines.push(`${alert.symbol} ${op} ${fmtIDR(alert.thresholdIdr)}  ${mark}`)
      }
    }
  }

  if (status === 'offline') lines.push(`OFFLINE — last ${fmtTime(data.fetchedAt)}`)
  if (view === 'ALERTS' && pendingAlerts(state).length > 0) {
    lines.push('tap: dismiss alert')
  } else {
    lines.push(footer())
  }
  return lines.join('\n')
}
