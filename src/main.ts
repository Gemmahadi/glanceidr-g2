// GlanceIDR — bootstrap.
// Tries to connect to the EvenHub bridge (real glasses / simulator). If no
// bridge appears within 2.5s, runs in browser preview mode: the same glasses
// text is rendered into the green 576x288 box on this page, and the box
// accepts click / double-click / wheel as the ring would.
//
// Ring gestures on the glasses:
//   scroll up/down  — cycle PRICES / PORTFOLIO / ALERTS
//   tap (click)     — refresh now (or dismiss a fired alert on the ALERTS view)
//   double-tap      — toggle currency Rp / $
//   long-press      — exit (confirm dialog)

import {
  CreateStartUpPageContainer,
  OsEventTypeList,
  RebuildPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
  waitForEvenAppBridge,
} from '@evenrealities/even_hub_sdk'
import { fetchPrices, type PriceData } from './prices.ts'
import {
  VIEW_NAMES,
  defaultState,
  dismissAlerts,
  evaluateAlerts,
  loadState,
  pendingAlerts,
  saveState,
  windowStorage,
  type AppState,
  type Holding,
  type StorageAdapter,
} from './state.ts'
import { renderGlassesText, type ScreenStatus } from './glasses.ts'
import { initPhone, updatePhone } from './phone.ts'

type Bridge = Awaited<ReturnType<typeof waitForEvenAppBridge>>

const POLL_MS = 60000
const BRIDGE_TIMEOUT_MS = 2500

const appElRaw = document.getElementById('app')
if (!appElRaw) throw new Error('missing #app')
const appEl: HTMLElement = appElRaw

let bridge: Bridge | null = null
let storage: StorageAdapter = windowStorage()
let state: AppState = defaultState()
let data: PriceData | null = null
let status: ScreenStatus = 'loading'
let pageCreated = false
let glassesLive = false
let refreshing = false
let unsubscribe: (() => void) | null = null

function mainContainer(text: string): TextContainerProperty {
  return new TextContainerProperty({
    xPosition: 0,
    yPosition: 0,
    width: 576,
    height: 288,
    borderWidth: 0,
    borderColor: 5,
    paddingLength: 4,
    containerID: 1,
    containerName: 'main',
    content: text,
    isEventCapture: 1,
  })
}

async function pushToGlasses(full: boolean): Promise<void> {
  if (!bridge || !pageCreated) return
  const text = renderGlassesText(state, data, status, new Date())
  if (!full) {
    try {
      const ok = await bridge.textContainerUpgrade(
        new TextContainerUpgrade({ containerID: 1, containerName: 'main', content: text }),
      )
      if (ok) return
    } catch {
      /* fall through to a full rebuild */
    }
  }
  try {
    await bridge.rebuildPageContainer(
      new RebuildPageContainer({ containerTotalNum: 1, textObject: [mainContainer(text)] }),
    )
  } catch {
    /* glasses unreachable for now; the phone UI still shows the data */
  }
}

function syncPhone(): void {
  updatePhone(state, data, status, glassesLive)
}

async function refresh(): Promise<void> {
  if (refreshing) return
  refreshing = true
  try {
    const fresh = await fetchPrices()
    data = fresh
    status = 'live'
    evaluateAlerts(state, data.quotes)
    await saveState(storage, state)
  } catch {
    status = 'offline'
  } finally {
    refreshing = false
    await pushToGlasses(false)
    syncPhone()
  }
}

async function setView(index: number): Promise<void> {
  state.view = ((index % VIEW_NAMES.length) + VIEW_NAMES.length) % VIEW_NAMES.length
  await saveState(storage, state)
  await pushToGlasses(true)
  syncPhone()
}

async function toggleCurrency(): Promise<void> {
  state.currency = state.currency === 'IDR' ? 'USD' : 'IDR'
  await saveState(storage, state)
  await pushToGlasses(false)
  syncPhone()
}

async function handleTap(): Promise<void> {
  if (state.view === VIEW_NAMES.indexOf('ALERTS') && pendingAlerts(state).length > 0) {
    dismissAlerts(state)
    await saveState(storage, state)
    await pushToGlasses(false)
    syncPhone()
    return
  }
  await refresh()
}

// Reads the event type out of one envelope. CLICK_EVENT is 0 and protobuf
// omits zero-value fields on the wire, so a single tap arrives with
// `eventType` undefined — resolve the default INSIDE the envelope check.
function eventTypeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

function handleBridgeEvent(event: Parameters<Parameters<Bridge['onEvenHubEvent']>[0]>[0]): void {
  const sysType = eventTypeOf(event.sysEvent)
  const textType = eventTypeOf(event.textEvent)
  const listType = eventTypeOf(event.listEvent)

  // Long-press (numeric 9; not in the 0.0.10 enum) exits with a confirm.
  const longPress = 9 as OsEventTypeList
  if (sysType === longPress || textType === longPress || listType === longPress) {
    void bridge?.shutDownPageContainer(1)
    return
  }

  if (
    sysType === OsEventTypeList.DOUBLE_CLICK_EVENT ||
    textType === OsEventTypeList.DOUBLE_CLICK_EVENT ||
    listType === OsEventTypeList.DOUBLE_CLICK_EVENT
  ) {
    void toggleCurrency()
    return
  }

  if (
    sysType === OsEventTypeList.SCROLL_TOP_EVENT ||
    textType === OsEventTypeList.SCROLL_TOP_EVENT ||
    listType === OsEventTypeList.SCROLL_TOP_EVENT
  ) {
    void setView(state.view - 1)
    return
  }
  if (
    sysType === OsEventTypeList.SCROLL_BOTTOM_EVENT ||
    textType === OsEventTypeList.SCROLL_BOTTOM_EVENT ||
    listType === OsEventTypeList.SCROLL_BOTTOM_EVENT
  ) {
    void setView(state.view + 1)
    return
  }

  if (
    sysType === OsEventTypeList.CLICK_EVENT ||
    textType === OsEventTypeList.CLICK_EVENT ||
    listType === OsEventTypeList.CLICK_EVENT
  ) {
    void handleTap()
    return
  }

  if (sysType === OsEventTypeList.SYSTEM_EXIT_EVENT || sysType === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
    unsubscribe?.()
    unsubscribe = null
  }
}

async function getBridge(timeoutMs: number): Promise<Bridge | null> {
  try {
    const winner = await Promise.race([
      waitForEvenAppBridge(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ])
    return winner
  } catch {
    return null
  }
}

async function boot(): Promise<void> {
  bridge = await getBridge(BRIDGE_TIMEOUT_MS)
  if (bridge) {
    const b = bridge
    storage = {
      async get(key: string) {
        try {
          const v = await b.getLocalStorage(key)
          return v === '' ? null : v
        } catch {
          return null
        }
      },
      async set(key: string, value: string) {
        try {
          await b.setLocalStorage(key, value)
        } catch {
          /* ignore */
        }
      },
    }
  }

  state = await loadState(storage)

  initPhone(appEl, {
    onView: (index) => void setView(index),
    onCurrencyToggle: () => void toggleCurrency(),
    onRefresh: () => void refresh(),
    onPreviewTap: () => void handleTap(),
    onPreviewDblClick: () => void toggleCurrency(),
    onPreviewWheel: (dir) => void setView(state.view + dir),
    onDismissAlerts: () => {
      dismissAlerts(state)
      void saveState(storage, state)
      void pushToGlasses(false)
      syncPhone()
    },
    onHoldingsChange: (holdings: Holding[]) => {
      state.holdings = holdings
      void saveState(storage, state)
      void pushToGlasses(false)
      syncPhone()
    },
    onAlertAdd: (symbol, dir, thresholdIdr) => {
      state.alerts.push({
        id: `a${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`,
        symbol,
        dir,
        thresholdIdr,
        triggered: false,
        seen: false,
      })
      void saveState(storage, state)
      void pushToGlasses(false)
      syncPhone()
    },
    onAlertDelete: (id) => {
      state.alerts = state.alerts.filter((a) => a.id !== id)
      void saveState(storage, state)
      void pushToGlasses(false)
      syncPhone()
    },
  })
  syncPhone()

  if (bridge) {
    try {
      const result = await bridge.createStartUpPageContainer(
        new CreateStartUpPageContainer({
          containerTotalNum: 1,
          textObject: [mainContainer(renderGlassesText(state, null, 'loading', new Date()))],
        }),
      )
      pageCreated = result === 0
      glassesLive = pageCreated
      console.log('GlanceIDR page created:', pageCreated ? 'success' : `failed (${result})`)
    } catch (err) {
      console.log('GlanceIDR page creation failed:', err)
    }
    unsubscribe = bridge.onEvenHubEvent(handleBridgeEvent)
  } else {
    console.log('GlanceIDR running in browser preview mode (no bridge)')
  }
  syncPhone()

  await refresh()
  setInterval(() => void refresh(), POLL_MS)
}

void boot()
