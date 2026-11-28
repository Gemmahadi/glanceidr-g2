"""Record the GlanceIDR demo video (browser preview mode).
Plays a fixed timeline and prints the timestamp of every action so captions
can be timed exactly. Output: demo/glanceidr-raw.webm (1280x900).
"""
import asyncio
import time

from playwright.async_api import async_playwright

URL = 'http://localhost:5173/glanceidr/'
CHROME = '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome'

T0 = time.monotonic()


def mark(label):
    print(f'{time.monotonic() - T0:6.2f}s  {label}')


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
        ctx = await browser.new_context(
            viewport={'width': 1280, 'height': 900},
            record_video_dir='demo',
            record_video_size={'width': 1280, 'height': 900},
        )
        page = await ctx.new_page()
        mark('goto')
        await page.goto(URL, wait_until='networkidle')
        await page.wait_for_timeout(7000)  # bridge timeout + first live fetch
        mark('prices live')
        await page.wait_for_timeout(5000)

        await page.click('#viewRow button >> nth=1')
        mark('portfolio view')
        await page.wait_for_timeout(4000)

        await page.click('#viewRow button >> nth=2')
        mark('alerts view')
        await page.wait_for_timeout(4000)

        await page.fill('#newAlertThreshold', '1000000000')
        await page.click('#addAlertBtn')
        await page.wait_for_timeout(500)
        await page.click('#g2screen')  # tap = refresh -> alert fires
        mark('alert triggered')
        await page.wait_for_timeout(4000)

        await page.click('#dismissBtn')
        mark('alert dismissed')
        await page.wait_for_timeout(2500)

        await page.click('#curBtn')
        await page.click('#viewRow button >> nth=0')
        mark('usd prices')
        await page.wait_for_timeout(4500)

        await page.click('#curBtn')  # back to IDR
        mark('back to idr, end')
        await page.wait_for_timeout(3000)

        await ctx.close()
        await browser.close()
        mark('done')


if __name__ == '__main__':
    asyncio.run(main())
