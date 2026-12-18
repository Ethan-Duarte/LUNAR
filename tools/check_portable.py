"""Exercise an extracted ZIP under file: with the browser set offline.
Usage: python tools/check_portable.py --output CHECK_DIR [--browser firefox]
Requires Python Playwright and browser, not needed to use LUNAR.
"""
import argparse
from pathlib import Path
import tempfile
import json
import re
import zipfile
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--browser", choices=("chromium","firefox","webkit"), default="chromium")
parser.add_argument("--executable")
parser.add_argument("--output", type=Path, required=True)
parser.add_argument("--software-gl", action="store_true")
parser.add_argument("--require-3d", action="store_true")
args = parser.parse_args()
out = args.output.resolve()
out.mkdir(parents=True, exist_ok=True)
archive = Path(__file__).resolve().parents[1] / "LUNAR-Portable.zip"

with tempfile.TemporaryDirectory(prefix="LUNAR extracted ") as tmp, sync_playwright() as pw:
    with zipfile.ZipFile(archive) as z:
        z.extractall(tmp)
    opts = {"executable_path": args.executable} if args.executable else {}
    if args.software_gl and args.browser == "chromium":
        opts["args"] = ["--no-sandbox","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"]
    browser = getattr(pw,args.browser).launch(**opts)
    page = browser.new_page(viewport={"width":1366,"height":815}, accept_downloads=True,
                            timezone_id="America/New_York")
    if args.software_gl:
        page.add_init_script("localStorage.setItem('lunar-v1.quality','low')")
        page.set_viewport_size({"width":1100,"height":730})
    if args.browser == "webkit":
        # Playwright WebKit offline mode also blocks file:/// navigation itself,
        # even a single local <p> element. Block external requests separately.
        page.context.route(re.compile("^https?://"), lambda route: route.abort())
        print("WebKit: HTTP and HTTPS blocked by request interception.", flush=True)
    else:
        page.context.set_offline(True)
    page.set_default_timeout(40000)
    failures = []
    def fail(error):
        failures.append(str(error)[:300])
        print("Error:", failures[-1],flush=True)
    page.on("pageerror",fail)
    page.on("console", lambda m:fail(m.text) if m.type=="error" else None)
    page.on("requestfailed",lambda r:fail(r.url[:130]+" "+str(r.failure)))
    page.on("request",lambda r:fail("Network: "+r.url) if r.url.startswith(("http:","https:")) else None)
    def shot(name):
        print(name,flush=True)
        page.screenshot(path=out/(name+".png"))
    def button(name):
        return page.get_by_role("button",name=name,exact=True)
    def save(name,pattern):
        with page.expect_download() as d:
            page.get_by_role("button",name=pattern).first.click()
        dest=out/(name+".json")
        d.value.save_as(dest)
        return json.loads(dest.read_text(encoding="utf-8"))
    try:
        page.goto((Path(tmp)/"LUNAR/index.html").as_uri(),wait_until="domcontentloaded")
        page.get_by_text("Measured terrain · JPL ephemerides",exact=True).wait_for(state="attached")
        page.locator(".observing-sites button").nth(2).wait_for()
        page.wait_for_timeout(1400)
        has_gl=bool(page.locator(".v1-canvas canvas").count())
        print(args.browser,browser.version,"WebGL canvas",has_gl,flush=True)
        if args.require_3d:
            assert has_gl
        shot("observer")
        page.locator(".observing-sites button").first.click()
        page.get_by_text("Inspect horizon and mast height",exact=True).click()
        page.wait_for_function("document.body.innerText.includes('crest terrain chain')")
        page.get_by_label("Compare observer height",exact=True).select_option("10")
        page.locator(".observer-horizon .ridge-range").nth(1).wait_for()
        button("Earth").first.click()
        print(page.locator(".observer-horizon").inner_text()[:700],flush=True)
        page.wait_for_timeout(800)
        button("Tracks").click()
        page.locator(".track-row output").nth(2).wait_for()
        utc=page.get_by_label("Simulation UTC",exact=True)
        initial=utc.input_value()
        page.get_by_label("Sun visible time",exact=True).press("Home")
        page.wait_for_function("old=>document.querySelector('[aria-label=\"Simulation UTC\"]').value !== old",arg=initial)
        print(page.locator(".track-panel").inner_text(),flush=True)
        shot("tracks")
        button("Close tracks").click()
        obs=save("pin","Save project")
        print("Observer export",list(obs.keys()),obs["pins"][0]["hM"],flush=True)
        assert abs(obs["pins"][0]["hM"]-1958.60428433)<0.1
        assert obs["activeIndex"]==0 and isinstance(obs["windowStart"],(int,float))
        page.get_by_label("Open project", exact=True).set_input_files(out/"pin.json")
        page.evaluate("document.activeElement.blur()")
        page.keyboard.press("h")
        button("Show controls · H").wait_for()
        page.keyboard.press("Escape")
        button("Advanced").click()
        page.get_by_role("button",name="LUNAR science").first.click()
        page.locator(".lunar-select select option").first.wait_for(state="attached")
        page.locator(".lunar-body h3").first.wait_for()
        print("Saved study",page.locator(".lunar-body").inner_text()[:250],flush=True)
        button("Close LUNAR science").click()
        button("Find").click()
        page.get_by_text("shortlisted locations.",exact=False).first.wait_for()
        print("Finder loaded",flush=True)
        button("Base").click()
        button("Load 30-day power case").click()
        page.wait_for_timeout(1200)
        button("Evaluate design").click()
        page.get_by_text("Analysis complete.",exact=False).first.wait_for(timeout=90000)
        button("Tracks").click()
        page.locator(".track-row output").nth(5).wait_for()
        print(page.locator(".track-panel").inner_text(),flush=True)
        shot("base")
        button("Close tracks").click()
        base=save("base","Save complete base project")
        r=base["report"]["result"]
        assert len(r["generation"])==len(r["contact"])==720
        assert len(r["power"]["socKWh"])==721
        assert len(base["facilities"])==2
        print("Export",base["schema"],len(r["generation"]),"intervals",flush=True)
        page.get_by_label("Open base project",exact=True).set_input_files(out/"base.json")
        page.get_by_text("Analysis complete.",exact=False).first.wait_for(state="hidden")
        button("Tracks").click()
        assert not page.get_by_label("Generation time",exact=True).count()
        button("Close tracks").click()
        button("Sites").click()
        page.get_by_text("Historical landings",exact=True).click()
        page.locator("article.v1-site").filter(has_text="Apollo 11").get_by_role("button",name="Study this location").click()
        if has_gl:
            page.locator(".mission-scene").first.wait_for()
        else:
            page.get_by_role("complementary",name="Mission information").wait_for()
            page.locator(".flat-atlas image").wait_for(state="attached")
        page.wait_for_timeout(1500)
        shot("mission")
        assert not failures, failures
        print("PASS. External requests: 0. Errors: 0.",flush=True)
    except Exception:
        try:
            print(page.locator("body").inner_text()[:1400],flush=True)
            shot("failure")
        except Exception:
            pass
        raise
    finally:
        browser.close()
