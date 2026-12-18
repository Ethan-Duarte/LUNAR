"""Run with Python Playwright and Firefox against an extracted LUNAR/index.html."""
from pathlib import Path
import json
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.firefox.launch()
    page=browser.new_page(viewport={"width":1366,"height":810})
    page.context.set_offline(True)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)[:120]))
    page.goto(Path(sys.argv[1]).resolve().as_uri()+'?map=1')
    page.locator('.flat-atlas image').wait_for(state="attached")
    svg=page.locator(".flat-atlas svg")
    box=svg.bounding_box()
    page.mouse.click(box['x']+0.75*box['width'],box['y']+0.25*box['height'])
    page.locator('.v1-pin-list button').first.wait_for()
    with page.expect_download() as dl:
        page.get_by_role("button",name="Save project").first.click()
    obs=json.loads(dl.value.path().read_text())
    pt=obs["pins"][0]
    print("Picked point",pt["lat"],pt["lon"])
    assert abs(pt["lat"]-45)<0.5 and abs(pt["lon"]-90)<0.5
    assert not errors, errors
    browser.close()
