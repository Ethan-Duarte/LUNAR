"""Exercise the static Pages build under a project subpath with Playwright."""
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

parser=ArgumentParser()
parser.add_argument('root',type=Path)
parser.add_argument('out',type=Path)
parser.add_argument('--browser')
parser.add_argument('--preview',action='store_true')
parser.add_argument('--link',default='',help='Expected HTTPS origin, if configured in the build')
a=parser.parse_args()
a.out.mkdir(exist_ok=True,parents=True)

class Host(SimpleHTTPRequestHandler):
    def do_GET(self):
        if not self.path.startswith('/LUNAR/'):
            return self.send_error(404)
        self.path=self.path[len('/LUNAR'):]
        super().do_GET()
    def log_message(self,*args): pass

server=ThreadingHTTPServer(('127.0.0.1',0),partial(Host,directory=str(a.root)))
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=a.browser,args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
    p=b.new_page(viewport={'width':1150,'height':750},reduced_motion='reduce')
    p.clock.set_fixed_time('2026-05-30T18:00:00Z')
    p.set_default_timeout(120000)
    p.add_init_script("localStorage.setItem('lunar-v1.quality','low')")
    errors=[]
    urls=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('response', lambda r: errors.append([r.status,r.url]) if r.status>=400 else urls.append(r.url))
    def btn(name):
        return p.get_by_role('button',name=name,exact=True)
    def shot(n):
        p.screenshot(path=a.out/(n+'.png'))
    try:
        root=f'http://127.0.0.1:{server.server_port}/LUNAR/'
        p.goto(root+('preview/' if a.preview else '')+'?tileAudit=1')
        p.wait_for_selector('.edition-dialog[open]')
        p.wait_for_selector('.observing-sites button',state='attached')
        links=p.locator('.edition-dialog a').evaluate_all('(a)=>a.map(el=>el.href)')
        assert links==([a.link.rstrip('/')+'/']*2 if a.link else []),links
        if a.link:
            from urllib.parse import urlsplit
            host = urlsplit(a.link).netloc
            assert p.locator('#edition-copy').get_by_role('link', name=host, exact=True).is_visible()
            assert p.get_by_role('link',name='Open full resolution',exact=True).is_visible()
        shot('desktop')
        p.set_viewport_size({'width':375,'height':730})
        shot('mobile')
        p.keyboard.press('Escape')
        assert not p.locator('dialog[open]').count()
        p.locator('.edition-trigger').click()
        p.locator('.edition-actions button').click()
        p.set_viewport_size({'width':1140,'height':758})
        p.reload()
        p.wait_for_selector('[data-lola=ready]')
        assert not p.locator('dialog[open]').count()
        btn('Advanced').click()
        p.get_by_label('Latitude',exact=True).fill('15')
        p.get_by_label('Longitude',exact=True).fill('180')
        btn('Place an observer').click()
        p.locator('.grid-compare summary').click()
        btn('Trace 720 horizons').click()
        btn('Save profiles and results').wait_for()
        assert 'Verified LDEM_64 V3.1' in p.locator('.grid-compare').inner_text()
        with p.expect_download() as dl:
            btn('Save profiles and results').click()
        dl.value.save_as(a.out/'export.json')
        g=json.loads((a.out/'export.json').read_bytes())['grid']
        assert g['hM']==2370.375 and len(g['elevDeg'])==720 and g['product']=='LDEM_64'
        print('Native trace',g['source']['product'],g['hM'])
        btn('Base').click()
        btn('Load example design').click()
        p.get_by_label('Use global LOLA for this design').check()
        btn('Evaluate design').click()
        btn('Keep current result as comparison baseline').wait_for(timeout=180000)
        assert 'Global LOLA evaluation complete · 64 px/°' in p.locator('.v1-aside').inner_text()
        assert any(u.startswith(root+'ldem64-v1/g/') for u in urls)
        assert not any('ldem256-v1/' in u for u in urls)
        assert not errors,errors[:3]
        print('Popup, session, base, subpath OK',len(urls),'responses')
    finally:
        print('errors',errors[:5])
        shot('last')
        b.close()
