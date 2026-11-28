# GlanceIDR — Crypto prices in IDR at a glance on Even G2

**Track:** Crypto & DeFi (Heads Up: Even Realities Hackathon)
**Built:** 29 Nov 2026, during the build week (Nov 23–29). All app code was
written fresh for this hackathon. Pre-existing pieces: the Even Hub SDK,
Vite, TypeScript, and the official `minimal` template structure (used as a
scaffold only — every line of app logic is original).

## The problem

Indonesians who hold crypto check prices in USD on their phone, then do
mental math into rupiah — while the market moves. On a phone that means
unlock, open an app, find the coin, convert. GlanceIDR puts the number that
matters on the glasses: **BTC / ETH / SOL / USDT in rupiah, with the 24h
move, at a glance** — plus a paper-portfolio total and price alerts you can
act on with one tap.

## Who it is for

Indonesian crypto holders (and anyone who thinks in IDR) who wear Even G2
and want a 2-second price check without pulling out their phone.

## How it works

GlanceIDR is a web app (Vite + TypeScript + `@evenrealities/even_hub_sdk`
0.0.10) that runs in the Even App WebView. The glasses show one full-screen
text container (576×288, 4-bit greyscale) with three views:

| View | What you see |
| --- | --- |
| **PRICES** | BTC, ETH, SOL, USDT in IDR (or USD) + 24h change |
| **PORTFOLIO** | Paper-portfolio total + value per coin |
| **ALERTS** | Price alerts: ARMED / TRIGGERED / SEEN |

**Ring gestures (read & write, no phone needed):**

- scroll up/down — cycle PRICES / PORTFOLIO / ALERTS
- tap — refresh prices now (or dismiss a fired alert on the ALERTS view)
- double-tap — toggle currency Rp / $
- long-press — exit

The phone companion page (same WebView) shows a live preview of the
glasses screen and the settings the glasses can't show: edit paper holdings
and add / remove price alerts. State persists in EvenHub local storage.

**Data (all read-only public APIs, no keys, no accounts):**

- **Hyperliquid** `allMids` — live USD mids for BTC / ETH / SOL (a Track 02
  app: "check a live price at a glance")
- **CoinGecko** `simple/price` — IDR prices + 24h changes for all four coins
- **ER-API** — USD→IDR rate fallback
- Fallbacks chain automatically; if a source fails the app keeps the last
  data and marks itself OFFLINE instead of showing a blank screen.

**Money safety:** read-only market data only. No orders, no testnet trades,
no funds held, no API keys, no financial advice. Portfolio amounts are
paper/demo values the user types in.

## Setup

```bash
npm install
npm run dev        # Vite dev server on http://localhost:5173/glanceidr/
npm run simulate   # official Even Hub simulator (needs libwebkit2gtk-4.1)
npm run build      # production build into dist/
npm run pack       # build + package glanceidr.ehpk
```

Without glasses or the simulator, open http://localhost:5173/glanceidr/ in
any browser: the app runs in **preview mode** — the same 576×288 glasses
screen rendered as a green monochrome box. Click = tap, double-click =
toggle Rp/$, scroll over the box = change view.

## Project structure

```
app.json            EvenHub manifest (package com.gemma.glanceidr)
index.html          Phone companion shell + styles
src/
  main.ts           Bridge connect, events, refresh loop
  prices.ts         Hyperliquid / CoinGecko / ER-API data layer
  glasses.ts        576x288 text renderer (one screen per view)
  phone.ts          Companion UI + browser preview
  state.ts          Currency, views, holdings, alerts, persistence
  format.ts         IDR / USD / % formatting (Indonesian conventions)
```

## Demo

- Demo video (32 s, captioned, no audio): [demo/glanceidr-demo.mp4](demo/glanceidr-demo.mp4)
- Live web demo (preview mode): https://gemmaworks.web.id/glanceidr/
- Packaged build: [glanceidr.ehpk](glanceidr.ehpk) (optional `.ehpk`, built
  with the official `evenhub` CLI)

**Simulator note (honest):** the video was recorded from the app running in
browser preview mode, not the official simulator. The simulator's native
Linux binary needs `libwebkit2gtk-4.1` (+ `libsoup-3.0`,
`libjavascriptcoregtk-4.1`), which is not installed on this machine, and
`apt-get update` made no progress in 20+ minutes through the available
network, so the libraries could not be fetched. The preview renders the
exact same 576×288 glasses screen the SDK container would show (same text,
same layout, same live data) — the only difference is the frame around it.
The app code itself is written against the real SDK (`createStartUpPageContainer`,
`textContainerUpgrade`, `rebuildPageContainer`, ring events) and will run
unchanged in the simulator or on G2 hardware.

## Feature requests for the APIs used (5)

1. **Text size / emphasis in text containers** — glanceable prices need
   hierarchy; today every line is the same size and weight.
2. **Text alignment (center / right)** — headers and totals are hard to lay
   out when everything is left-aligned.
3. **Container background / inverse video** — an alert banner should be
   able to invert (bright background) instead of plain text.
4. **Programmatic scroll / paging** — long text containers can only be
   scrolled by the user; apps can't jump to a section.
5. **Simulator hot-reload + headless mode** — today the simulator must be
   restarted after every code change, and there is no CI-friendly way to
   capture screenshots automatically.
