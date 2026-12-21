"""Playwright check of local interactive validation report and export."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

errors=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=sys.argv[1] if len(sys.argv)>1 else None)
    p=b.new_page(offline=True,viewport={"width":1240,"height":960})
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto((Path(__file__).resolve().parents[2]/'docs/LUNAR-Validation-Run50.html').as_uri())
    assert p.locator('circle').count()==185 and '2.274' in p.locator('#stats').inner_text()
    if len(sys.argv)>2:p.screenshot(path=sys.argv[2])
    p.locator('circle[data-id="10"]').click()
    assert '5.568%' in p.locator('#readout').inner_text()
    p.select_option('#sample',index=1)
    assert p.locator('circle').count()==192 and 'Outside' in p.locator('#stats').inner_text()
    p.select_option('#surface',index=2)
    assert '1.898' in p.locator('#stats').inner_text() and 'Within' in p.locator('#stats').inner_text()
    with p.expect_download() as f:p.click('#save')
    assert len(f.value.path().read_text().splitlines())==378
    p.set_viewport_size({"width":390,"height":800})
    p.select_option('#date',index=1)
    assert 'Ambiguous' in p.locator('#pixel').inner_text()
    p.locator('#sun button').nth(13).click()
    assert p.locator('#camera button').nth(13).get_attribute('aria-pressed')=='true'
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not errors,errors
    b.close()
    print("Pass · both samples, 2 m and surface, 377-row CSV, paired pixels, 390 and 1240 widths offline.")
