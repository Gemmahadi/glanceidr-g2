// Phone companion UI for GlanceIDR.
// The same page runs inside the Even App WebView (real glasses) and in any
// browser (preview mode). It shows a pixel-faithful preview of the 576x288
// glasses screen plus the settings the glasses cannot show: paper holdings
// and price alerts. In preview mode the green screen is clickable:
// click = tap (refresh), double-click = toggle Rp/$, wheel = change view.

import { fmtIDRFull, fmtTime, fmtUSD } from './format.ts'
import type { PriceData } from './prices.ts'
import { VIEW_NAMES, type AlertRule, type AppState, type Holding } from './state.ts'
import { renderGlassesText, type ScreenStatus } from './glasses.ts'

export interface PhoneCallbacks {
  onView(index: number): void
  onCurrencyToggle(): void
  onRefresh(): void
  onPreviewTap(): void
  onPreviewDblClick(): void
  onPreviewWheel(dir: 1 | -1): void
  onDismissAlerts(): void
  onHoldingsChange(holdings: Holding[]): void
  onAlertAdd(symbol: string, dir: 'above' | 'below', thresholdIdr: number): void
  onAlertDelete(id: string): void
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id)
  if (!node) throw new Error(`missing element #${id}`)
  return node as T
}

let rootEl: HTMLElement | null = null
let cb: PhoneCallbacks | null = null
let lastState: AppState | null = null

export function initPhone(root: HTMLElement, callbacks: PhoneCallbacks): void {
  rootEl = root
  cb = callbacks

  root.innerHTML = `
    <h1>GlanceIDR</h1>
    <p class="sub">Crypto prices in IDR at a glance — Even G2 companion app</p>
    <div class="g2frame"><div class="g2screen" id="g2screen" title="Glasses preview"></div></div>
    <p class="hint" id="screenHint">Glasses preview — click: refresh · double-click: Rp/$ · scroll over it: change view</p>
    <div class="row" id="viewRow"></div>
    <div class="card" id="holdCard">
      <h2>Paper portfolio</h2>
      <p class="status">Demo holdings only — no real funds, nothing is traded. Edit the amounts, they save automatically.</p>
      <div id="holdRows"></div>
    </div>
    <div class="card" id="alertCard">
      <h2>Price alerts</h2>
      <div id="alertList"></div>
      <label for="newAlertSymbol">Coin</label>
      <select id="newAlertSymbol">
        <option>BTC</option><option>ETH</option><option>SOL</option><option>USDT</option>
      </select>
      <label for="newAlertDir">When price goes</label>
      <select id="newAlertDir">
        <option value="above">above</option><option value="below">below</option>
      </select>
      <label for="newAlertThreshold">Threshold (IDR)</label>
      <input id="newAlertThreshold" type="number" min="1" step="any" placeholder="e.g. 1200000000" />
      <div class="row"><button id="addAlertBtn" type="button">+ Add alert</button></div>
    </div>
    <p class="status" id="statusLine"></p>
    <div class="footer">
      GlanceIDR 1.0.0 · Built for Heads Up: Even Realities Hackathon (Crypto &amp; DeFi).
      Read-only market data from Hyperliquid + CoinGecko. No funds held, no keys,
      no financial advice. <a href="https://github.com/Gemmahadi/glanceidr-g2">github.com/Gemmahadi/glanceidr-g2</a>
    </div>
  `

  const screen = el<HTMLDivElement>('g2screen')
  screen.addEventListener('click', () => cb?.onPreviewTap())
  screen.addEventListener('dblclick', () => cb?.onPreviewDblClick())
  screen.addEventListener('wheel', (ev) => {
    ev.preventDefault()
    cb?.onPreviewWheel(ev.deltaY > 0 ? 1 : -1)
  })

  const viewRow = el<HTMLDivElement>('viewRow')
  for (let i = 0; i < VIEW_NAMES.length; i++) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.textContent = VIEW_NAMES[i]
    btn.dataset.view = String(i)
    btn.addEventListener('click', () => cb?.onView(i))
    viewRow.appendChild(btn)
  }
  const curBtn = document.createElement('button')
  curBtn.type = 'button'
  curBtn.id = 'curBtn'
  curBtn.addEventListener('click', () => cb?.onCurrencyToggle())
  viewRow.appendChild(curBtn)
  const refBtn = document.createElement('button')
  refBtn.type = 'button'
  refBtn.textContent = '↻ Refresh'
  refBtn.addEventListener('click', () => cb?.onRefresh())
  viewRow.appendChild(refBtn)
  const disBtn = document.createElement('button')
  disBtn.type = 'button'
  disBtn.id = 'dismissBtn'
  disBtn.textContent = 'Dismiss alerts'
  disBtn.addEventListener('click', () => cb?.onDismissAlerts())
  viewRow.appendChild(disBtn)

  el<HTMLButtonElement>('addAlertBtn').addEventListener('click', () => {
    const symbol = el<HTMLSelectElement>('newAlertSymbol').value
    const dir = el<HTMLSelectElement>('newAlertDir').value as 'above' | 'below'
    const threshold = Number(el<HTMLInputElement>('newAlertThreshold').value)
    if (!Number.isFinite(threshold) || threshold <= 0) return
    cb?.onAlertAdd(symbol, dir, threshold)
    el<HTMLInputElement>('newAlertThreshold').value = ''
  })

  el<HTMLDivElement>('alertList').addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement
    const btn = target.closest('[data-del-alert]') as HTMLElement | null
    if (btn?.dataset.delAlert) cb?.onAlertDelete(btn.dataset.delAlert)
  })
}

function renderHoldRows(state: AppState): void {
  const rows = el<HTMLDivElement>('holdRows')
  rows.innerHTML = ''
  for (const holding of state.holdings) {
    const row = document.createElement('div')
    row.className = 'holdrow'
    const label = document.createElement('span')
    label.textContent = holding.symbol
    const input = document.createElement('input')
    input.type = 'number'
    input.min = '0'
    input.step = 'any'
    input.value = String(holding.amount)
    input.dataset.symbol = holding.symbol
    input.setAttribute('aria-label', `${holding.symbol} amount`)
    input.addEventListener('change', () => {
      if (!lastState || !cb) return
      const amount = Number(input.value)
      if (!Number.isFinite(amount) || amount < 0) return
      const next = lastState.holdings.map((h) => (h.symbol === holding.symbol ? { ...h, amount } : h))
      cb.onHoldingsChange(next)
    })
    const hint = document.createElement('span')
    hint.className = 'status'
    hint.textContent = 'coins'
    row.appendChild(label)
    row.appendChild(input)
    row.appendChild(hint)
    rows.appendChild(row)
  }
}

function renderAlertList(alerts: AlertRule[]): void {
  const list = el<HTMLDivElement>('alertList')
  if (alerts.length === 0) {
    list.innerHTML = '<p class="status">No alerts yet.</p>'
    return
  }
  list.innerHTML = alerts
    .map((a) => {
      const op = a.dir === 'above' ? '>' : '<'
      const badge = a.triggered ? (a.seen ? 'SEEN' : 'TRIGGERED') : 'ARMED'
      const cls = a.triggered && !a.seen ? 'badge trig' : 'badge'
      return `<div class="alertline"><span>${a.symbol} ${op} ${fmtIDRFull(a.thresholdIdr)}</span><span><span class="${cls}">${badge}</span> <button type="button" class="danger" data-del-alert="${a.id}">✕</button></span></div>`
    })
    .join('')
}

export function updatePhone(state: AppState, data: PriceData | null, status: ScreenStatus, bridgeMode: boolean): void {
  if (!rootEl) return
  const prevHoldings = lastState?.holdings
  lastState = state
  const now = new Date()

  el<HTMLDivElement>('g2screen').textContent = renderGlassesText(state, data, status, now)

  const viewRow = el<HTMLDivElement>('viewRow')
  for (const btn of Array.from(viewRow.querySelectorAll('[data-view]'))) {
    const b = btn as HTMLButtonElement
    b.classList.toggle('active', Number(b.dataset.view) === state.view % VIEW_NAMES.length)
  }
  el<HTMLButtonElement>('curBtn').textContent = state.currency === 'IDR' ? 'Currency: Rp' : 'Currency: $'
  el<HTMLButtonElement>('dismissBtn').style.display = state.alerts.some((a) => a.triggered && !a.seen) ? '' : 'none'

  // Holdings inputs: rebuild only when the set of coins changed; otherwise
  // just refresh values unless the user is typing in one.
  const holdRows = el<HTMLDivElement>('holdRows')
  const coinsKey = state.holdings.map((h) => h.symbol).join(',')
  const prevKey = prevHoldings?.map((h) => h.symbol).join(',')
  if (holdRows.childElementCount === 0 || coinsKey !== prevKey) {
    renderHoldRows(state)
  } else {
    const active = document.activeElement
    const editing = active instanceof HTMLInputElement && holdRows.contains(active)
    if (!editing) {
      for (const input of Array.from(holdRows.querySelectorAll('input[data-symbol]'))) {
        const inp = input as HTMLInputElement
        const h = state.holdings.find((x) => x.symbol === inp.dataset.symbol)
        if (h && inp.value !== String(h.amount)) inp.value = String(h.amount)
      }
    }
  }

  renderAlertList(state.alerts)

  const statusLine = el<HTMLParagraphElement>('statusLine')
  if (!data) {
    statusLine.innerHTML = `Status: <b>${status === 'loading' ? 'connecting…' : 'offline — no data yet'}</b> · Bridge: <b>${bridgeMode ? 'connected (G2)' : 'preview mode (no glasses)'}</b>`
  } else {
    const total =
      state.currency === 'IDR'
        ? fmtIDRFull(state.holdings.reduce((sum, h) => sum + h.amount * (data.quotes.find((q) => q.symbol === h.symbol)?.idr ?? 0), 0))
        : fmtUSD(state.holdings.reduce((sum, h) => sum + h.amount * (data.quotes.find((q) => q.symbol === h.symbol)?.usd ?? 0), 0))
    statusLine.innerHTML =
      `Status: <b>${status === 'live' ? 'live' : 'offline — showing last data'}</b> · ` +
      `Source: <b>${data.source}</b> · Updated: <b>${fmtTime(data.fetchedAt)}</b> · ` +
      `Portfolio: <b>${total}</b> · Bridge: <b>${bridgeMode ? 'connected (G2)' : 'preview mode (no glasses)'}</b>`
  }
}
