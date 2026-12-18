"""Development-only browser check. The offline viewer does not need Python."""
import argparse
import json
import math
from pathlib import Path
import subprocess
import time
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3]
INSTRUMENT = """async () => {
  // Inspect the same instances that Vite loaded. Never expose dev hooks in a build.
  const urls = performance.getEntriesByType('resource').map(s=>s.name);
  const source = needle => urls.find(s=>s.includes(needle));
  window.lunarTest = (await import(source('src/store.ts'))).useStore;
  const fiber = await import(source('@react-three_fiber.js'));
  window.sceneTest = fiber._roots.get(document.querySelector('.v1-scene canvas')).store;
}"""
SNAPSHOT = """() => {
  const {view, arrivedSeq, pins} = window.lunarTest.getState()
  const {controls, camera, scene} = window.sceneTest.getState()
  return {goal: view.kind, sequence: view.seq, arrived: arrivedSeq, manual: controls.enabled,
    eyeKm: camera.position.toArray(), targetKm: controls.target.toArray(), pins: pins.length,
    reticles: scene.children.filter(o=>o.userData.marker).length}
}"""


def check(page, base_url, output):
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.add_init_script("localStorage.setItem('lunar-v1.quality','low')")
    page.goto(base_url)
    canvas = page.locator('.v1-scene canvas').first
    canvas.wait_for()
    page.wait_for_function("document.querySelector('#lunar-bearing-sun')?.dataset.show==='true'")
    page.evaluate(INSTRUMENT)
    result = {}

    def sample(name, expected):
        page.wait_for_function("""kind => {
          const s = window.lunarTest.getState()
          return s.view.kind === kind && s.view.seq === s.arrivedSeq
        }""", arg=expected)
        page.wait_for_timeout(550)
        result[name] = page.evaluate(SNAPSHOT)
        assert result[name]['manual']
        page.screenshot(path=output / (name + '.png'))

    def button(name):
        page.get_by_role('button', name=name, exact=True).first.click()

    sample('initial', 'pole')
    button('Globe')
    sample('globe', 'globe')
    page.get_by_role('button', name='Connecting Ridge').first.click()
    sample('ridge', 'site')
    button('Surface')
    sample('surface', 'approach')
    box = canvas.bounding_box()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    page.emulate_media(reduced_motion='no-preference')
    button('Globe')
    page.wait_for_function('!window.sceneTest.getState().controls.enabled')
    page.wait_for_timeout(150)
    page.mouse.move(x, y)
    page.mouse.wheel(0, -80)
    page.wait_for_function('window.sceneTest.getState().controls.enabled')
    stopped = result['interrupted'] = page.evaluate(SNAPSHOT)
    assert stopped['sequence'] != stopped['arrived']
    assert abs(math.hypot(*stopped['targetKm']) - 1737.4) < 12
    page.emulate_media(reduced_motion='reduce')
    button('Surface')
    sample('restored', 'approach')
    assert result['restored']['reticles'] == result['restored']['pins'] == 1
    page.mouse.click(x, y)
    page.wait_for_timeout(500)
    clicked = result['selected'] = page.evaluate(SNAPSHOT)
    assert clicked['pins'] == 1 and clicked['sequence'] == result['restored']['sequence']
    result['browserErrors'] = errors
    (output / 'scene.json').write_text(json.dumps(result, indent=2) + '\n')
    assert not errors, errors


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--chromium', help='Optional installed Chromium executable')
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--port', type=int, default=5197)
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    url = f'http://127.0.0.1:{args.port}/'
    server = subprocess.Popen(['node', 'node_modules/vite/bin/vite.js', '--host',
                               '127.0.0.1', '--port', str(args.port), '--strictPort'],
                              cwd=ROOT / 'frontend', stdout=subprocess.DEVNULL)
    try:
        for _ in range(100):
            if server.poll() is not None:
                raise RuntimeError('Vite exited early. Check dependencies and --port.')
            try:
                urlopen(url, timeout=1).close()
                break
            except OSError:
                time.sleep(.1)
        else:
            raise RuntimeError('Vite did not respond.')
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=args.chromium, args=[
                '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
            page = browser.new_page(viewport={'width': 1160, 'height': 760}, reduced_motion='reduce')
            check(page, url, args.output)
            print(f'Scene checks passed using Chromium {browser.version}')
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=10)


if __name__ == '__main__':
    main()
