"""Offline two-origin rehearsal. No credentials, no live deployment. Use the cross-origin
build with VITE_LUNAR_TERRAIN=http://127.0.0.1:8911, or --same for the combined site."""
import argparse
from pathlib import Path
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright

p=argparse.ArgumentParser()
p.add_argument('site',type=Path)
p.add_argument('public',type=Path)
p.add_argument('out',type=Path)
p.add_argument('--browser')
p.add_argument('--same',action='store_true')
p.add_argument('--fault',action='store_true',help='Exercise index corruption and retry before normal tests')
p.add_argument('--gpu',action='store_true')
a=p.parse_args()
a.out.mkdir(parents=True,exist_ok=True)
base=Path(__file__).resolve().parents[2]
class Host(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        if args and args[0].startswith('code'):print(args)
    def end_headers(self):
        if self.path.startswith('/ldem256-v1/'):
            self.send_header('Access-Control-Allow-Origin','*')
            self.send_header('Cache-Control','public, max-age=31536000, immutable')
        super().end_headers()
def start(port,path):
    http=ThreadingHTTPServer(('127.0.0.1',port),partial(Host,directory=str(path)))
    Thread(target=http.serve_forever,daemon=True).start()
    return http
if not a.same:start(8911,a.public)
root=start(0,a.site)
url=f'http://127.0.0.1:{root.server_port}/'
errors=[]
stats={'mode':'combined' if a.same else 'cross-origin','errors':errors}
with sync_playwright() as pw:
    args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'] if a.gpu else ['--disable-webgl']
    b=pw.chromium.launch(executable_path=a.browser,args=args)
    stats['browser']=b.version
    page=b.new_page(reduced_motion='reduce',viewport={'width':1350,'height':900})
    calls=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:calls.append(r.url))
    page.set_default_timeout(60000)
    page.add_init_script("localStorage.setItem('lunar-v1.quality','low')")
    click=lambda name:page.get_by_role('button',name=name,exact=True).first.click()
    def pin():
        page.get_by_label('Latitude',exact=True).fill('15')
        page.get_by_label('Longitude',exact=True).fill('180')
        click('Place an observer')
        page.locator('.v1-pin-list button').nth(1).wait_for()
        if a.gpu:click('Surface')
    def save(name):
        page.screenshot(path=a.out/(name+'.png'))
    try:
        if a.fault:
            damaged=bytearray((a.public/'ldem256-v1/index.bin').read_bytes())
            damaged[0]^=1
            page.context.route('**/ldem256-v1/index.bin',lambda route:route.fulfill(body=bytes(damaged),headers={'Access-Control-Allow-Origin':'*'}))
        page.goto(url,wait_until='domcontentloaded')
        page.locator('.observing-sites button').first.click()
        page.get_by_role('region',name='Sampled observation summary').wait_for()
        if a.gpu:page.locator('canvas[data-engine]').first.wait_for()
        click('Advanced')
        pin()
        if a.fault:
            if a.gpu:page.locator('[data-lola="fallback"]').wait_for()
            page.locator('.grid-compare summary').click()
            click('Trace 720 horizons')
            page.locator('.grid-compare').get_by_text('LOLA integrity check failed',exact=False).wait_for()
            assert not page.locator('.grid-compare table').count()
            stats['fault']='damaged index rejected without a native table'
            page.context.unroute('**/ldem256-v1/index.bin')
            page.locator('.grid-compare summary').click()
        if a.gpu and not a.fault:
            click('Find daylight')
            page.locator('[data-ppd="256"]').wait_for()
            stats['display']=page.locator('[data-lola]').inner_text()
            save('terrain')
        page.locator('.grid-compare summary').click()
        click('Trace 720 horizons')
        page.locator('.grid-compare table').wait_for()
        click('View highest clear Sun')
        stats['table']=page.locator('.grid-compare table').inner_text()
        assert '2375.5' in stats['table']
        with page.expect_download() as event:click('Save profiles and results')
        data=json.loads(event.value.path().read_bytes())
        assert data['grid']['hM']==2375.5 and len(data['grid']['elevDeg'])==720
        stats['grid']=data['grid']['source']
        stats['firstRequests']=len(set(c for c in calls if '/ldem256-v1/' in c))
        print(stats,flush=True)
        save('trace')
        click('Base')
        j=json.loads((base/'examples/clearance-5m.json').read_bytes())
        for i,f in enumerate(j['facilities']):
            f.update({'lat':15+0.005*i,'lon':180})
        page.get_by_label('Open base project',exact=True).set_input_files({'name':'export.json','mimeType':'application/json','buffer':json.dumps(j).encode()})
        page.get_by_role('button',name='Solar array · 5 m').first.wait_for()
        native=page.get_by_label('Use global LOLA for this design')
        native.check()
        click('Evaluate design')
        page.get_by_text('Calculated with global LDEM_256',exact=False).wait_for()
        with page.expect_download() as event:page.get_by_role('button',name='Save complete base project').click()
        snapshot=event.value.path().read_bytes()
        imported=json.loads(snapshot)
        assert imported['useGlobalLola'] is True
        report=imported['report']
        assert report['terrainInputIdentity']['sha256']==data['grid']['source']['indexSha256']
        assert all(s['terrain']=='LDEM_256 V4.0' for s in report['profiles'])
        assert len(report['links'])==1 and report['links'][0]['samples']>0
        assert len(report['profiles'][0]['sun'])==720
        stats['link']=report['links'][0]
        stats['powerKWh']=report['result']['power']['generatedKWh']
        stats['profile']=report['profiles'][0]['skylineEvidence']['site']
        print(stats['link'],stats['profile'],flush=True)
        page.get_by_text('Calculated with global LDEM_256',exact=False).scroll_into_view_if_needed()
        save('design')
        native.uncheck()
        assert not page.get_by_text('Calculated with global LDEM_256',exact=False).is_visible()
        click('Evaluate design')
        page.get_by_text('Geometric connections',exact=True).wait_for()
        with page.expect_download() as event:page.get_by_role('button',name='Save complete base project').click()
        atlas=json.loads(event.value.path().read_bytes())['report']
        assert atlas['terrainInputIdentity']['schema']=='lunar-runtime-height-source-1'
        stats['atlasProfile']=atlas['profiles'][0]['skylineEvidence']['site']
        page.get_by_label('Open base project',exact=True).set_input_files({'name':'restored.json','mimeType':'application/json','buffer':snapshot})
        page.wait_for_function("() => Array.from(document.querySelectorAll('label')).some(x=>x.textContent.includes('Use global LOLA') && x.querySelector('input')?.checked)")
        assert not any('horizon.json' in c or 'lat=' in c for c in calls)
        assert not errors,errors
        print('Rehearsal passed.',flush=True)
    except Exception:
        print(page.locator('body').inner_text()[-2200:],errors)
        save('failure')
        raise
    finally:
        (a.out/'results.json').write_text(json.dumps(stats,indent=2))
        b.close()
