"""Browser test for GlanceIDR (preview mode, no glasses).
Loads the Vite dev server in Chromium via the local forward proxy, checks
that live prices render, and exercises views, currency toggle, alert add +
trigger, and tap-to-refresh. Screenshots land in the glanceidr/ dir.
"""
import asyncio
import sys

from playwright.async_api import async_playwright

URL = 'http://localhost:5173/glanceidr/'
CHROME = '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome'


async def screen_text(page):
    return (await page.text_content('#g2screen')) or ''


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(
            executable_path=CHROME,
            args=[
                '--proxy-server=http://127.0.0.1:18080',
                '--ignore-certificate-errors',
                '--no-sandbox',
            ],
        )
        page = await browser.new_page(viewport={'width': 1280, 'height': 1000})
        errors: list[str] = []
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append(str(e)))

        await page.goto(URL, wait_until='networkidle')
        await page.wait_for_timeout(7000)  # bridge timeout 2.5s + first live fetch
        print('=== PRICES view ===')
        print(await screen_text(page))
        await page.screenshot(path='shot-prices.png', full_page=True)

        # Portfolio view
        await page.click('#viewRow button >> nth=1')
        await page.wait_for_timeout(800)
        print('=== PORTFOLIO view ===')
        print(await screen_text(page))
        await page.screenshot(path='shot-portfolio.png', full_page=True)

        # Alerts view (none triggered yet)
        await page.click('#viewRow button >> nth=2')
        await page.wait_for_timeout(800)
        print('=== ALERTS view (armed) ===')
        print(await screen_text(page))
        await page.screenshot(path='shot-alerts.png', full_page=True)

        # Add an alert that fires immediately: BTC above Rp1.000.000.000
        await page.fill('#newAlertThreshold', '1000000000')
        await page.click('#addAlertBtn')
        await page.wait_for_timeout(500)
        # Tap the glasses preview = refresh -> evaluates alerts
        await page.click('#g2screen')
        await page.wait_for_timeout(4000)
        print('=== ALERTS view (after trigger) ===')
        print(await screen_text(page))
        await page.screenshot(path='shot-alert-triggered.png', full_page=True)

        # Dismiss the fired alert via the Dismiss button, then toggle currency
        await page.click('#dismissBtn')
        await page.wait_for_timeout(500)
        await page.click('#curBtn')
        await page.wait_for_timeout(800)
        await page.click('#viewRow button >> nth=0')
        await page.wait_for_timeout(800)
        print('=== PRICES view (USD) ===')
        print(await screen_text(page))
        await page.screenshot(path='shot-prices-usd.png', full_page=True)

        # Status line
        print('=== STATUS ===')
        print(await page.text_content('#statusLine'))
        print('=== CONSOLE ERRORS ===')
        print('\n'.join(errors) if errors else '(none)')
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
