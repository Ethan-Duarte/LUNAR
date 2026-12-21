"""Exercise incomplete data, recovery, cache choice and resize, using the real index."""
from pathlib import Path
from functools import partial
from threading import Thread
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
import argparse,json
p=argparse.ArgumentParser()
p.add_argument('site',type=Path)
p.add_argument('out',type=Path)
p.add_argument('--browser')
a=p.parse_args()
a.out.mkdir(exist_ok=True,parents=True)
class Host(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
http=ThreadingHTTPServer(('127.0.0.1',0),partial(Host,directory=str(a.site)))
Thread(target=http.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=a.browser,args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
    page=b.new_page(viewport={'width':1050,'height':635},reduced_motion='reduce')
    page.set_default_timeout(120000)
    page.clock.set_fixed_time("2026-12-18T09:58:00Z")
    page.add_init_script("localStorage.setItem('lunar-v1.quality','low')")
    errors=[]
    damaged=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def corrupt(route):
        name=route.request.url.rsplit('/',1)[1]
        if not damaged:
            import zlib
            raw=bytearray(zlib.decompress((a.site/'display-v1'/name).read_bytes()))
            raw[100]^=1
            damaged.append(name)
            route.fulfill(body=zlib.compress(raw))
        else: route.continue_()
    page.context.route("**/display-v1/*.bin",corrupt)
    page.goto(f'http://127.0.0.1:{http.server_port}/?tileAudit=1')
    status=page.locator('[data-lola="fallback"]')
    status.wait_for()
    reason=status.get_attribute("title")
    assert 'integrity check failed' in reason and status.get_attribute('data-ppd')=='16'
    print(reason,damaged,flush=True)
    page.context.unroute("**/display-v1/*.bin")
    page.get_by_role('button',name='Normal cache',exact=True).click()
    def read():
        page.locator('[data-lola="ready"]').wait_for()
        page.wait_for_function("!!window.lunarCoverage")
        page.wait_for_timeout(800)
        c=page.evaluate('window.lunarCoverage()')
        assert c["ppd"]>16 and c["view"]["cache"] and not sum(b['missing']+b['finer'] for b in c['bins'])
        assert sum(b['level'] for b in c['bins'])>0
        return c
    first=read()
    page.set_viewport_size({"width":1530,"height":630})
    page.get_by_label('Rendering detail').select_option('medium')
    page.wait_for_timeout(1600)
    second=read()
    assert second["view"]["quality"]=="medium" and second["width"]>first["width"]
    assert not errors,errors
    (a.out/'results.json').write_text(json.dumps(dict(corrupt=damaged,reason=reason,cache=first,resize=second,errors=errors),indent=2)+'\n')
    print('Passed',flush=True)
    b.close()
