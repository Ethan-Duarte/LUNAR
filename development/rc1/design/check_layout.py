"""Exercise LUNAR's responsive controls with Python Playwright and a local browser.
Run against Vite or an extracted standalone HTML file. GPU-independent layout test.
"""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("page", help="Path to the extracted HTML or local Vite URL")
parser.add_argument("--chromium", help="Chromium executable (defaults to Playwright's browser)")
args = parser.parse_args()
address = args.page if args.page.startswith(("http://127.0.0.1:", "http://localhost:")) else Path(args.page).resolve(strict=True).as_uri()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=args.chromium, args=["--disable-webgl"])
    page = browser.new_page(viewport={"width": 1366, "height": 810})
    page.goto(address, wait_until="domcontentloaded", timeout=90000)
    page.locator(".observing-sites button").first.click(timeout=90000)
    page.get_by_text("Inspect horizon and mast height", exact=True).click()
    page.locator(".observer-horizon select").select_option(value="100")
    page.locator(".ridge-range").nth(1).wait_for(timeout=60000)
    page.evaluate("document.fonts.ready")

    for width, height in [(1366,810), (390,844), (320,660), (652,520), (740,740), (851,520), (990,695), (1280,700), (1600,900)]:
        page.set_viewport_size({"width":width, "height":height})
        page.locator(".observer-horizon").evaluate("el => el.scrollIntoView({block: 'start'})")
        page.locator(".track-toggle").click()
        controls = page.evaluate("""() => {
          const rect = s => document.querySelector(s).getBoundingClientRect()
          const panes = '.observer-horizon,.horizon-readings,.ridge-range,.v1-time,.track-panel,.v1-header,.v1-display,.v1-scene-tools,.v1-scroll'
          const items = '.track-panel input,.track-panel button,.timeline-calendar button,.utc-stamp input,.v1-time>select,.v1-time>button,.v1-time>input'
          return [rect('.v1-header').top, rect('.v1-time').bottom,
            [...document.querySelectorAll(panes)].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.className),
            [...document.querySelectorAll(items)].filter(e => {
              const r = e.getBoundingClientRect()
              const top = document.elementFromPoint(r.left+r.width/2, r.top+r.height/2)
              return !e.contains(top)
            }).map(e=>e.getAttribute('aria-label')||e.tagName)]
        }""")
        assert controls == [0, height, [], []], (width, height, controls)
        page.locator(".timeline-calendar>button").click()
        popup = page.locator(".timeline-range").evaluate("""el => {
          const r = el.getBoundingClientRect()
          return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight
              && el.contains(document.elementFromPoint(r.left+10, r.bottom-10))
        }""")
        assert popup, (width, height, "scrub range")
        page.locator(".timeline-calendar>button").click()
        if page.locator(".track-toggle").get_attribute("aria-expanded") == "true":
            page.locator(".track-toggle").click()
        print(f"{width} x {height} passed")
    print("Chromium", browser.version)
    browser.close()
