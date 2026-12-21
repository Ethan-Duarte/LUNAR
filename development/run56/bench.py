"""Instrument WebGL directly. Use this on an extracted local public-site."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from functools import partial
import argparse,json
class Host(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
a=argparse.ArgumentParser()
a.add_argument("site",type=Path)
a.add_argument("out",type=Path)
a.add_argument("--browser")
a.add_argument("--visual",action="store_true")
a=a.parse_args()
a.out.mkdir(parents=True,exist_ok=True)
http=ThreadingHTTPServer(("127.0.0.1",0),partial(Host,directory=str(a.site)))
Thread(target=http.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=a.browser,args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
    page=b.new_page(viewport={"width":854,"height":612},reduced_motion='reduce')
    page.clock.set_fixed_time("2026-05-30T18:00:00Z")
    page.set_default_timeout(180000)
    page.add_init_script("""localStorage.setItem('lunar-v1.quality','medium')
    window.uploads={terrain:0,wac:0,arrays:0,geometry:0,jobs:0}
    const p=WebGL2RenderingContext.prototype
    for (const k of ['texSubImage3D','texStorage3D','bufferData']){
      const fn=p[k]
      p[k]=function(...a){
       if(k==='texSubImage3D' && a[5]===514)uploads.terrain+=a[7]
       if(k==='texSubImage3D' && a[5]===1856)uploads.wac+=a[7]
       if(k==='texStorage3D')uploads.arrays++
       if(k==='bufferData' && a[1]?.byteLength>250000)uploads.geometry+=a[1].byteLength
       return fn.apply(this,a)
      }
    }
    const post=Worker.prototype.postMessage
    Worker.prototype.postMessage=function(...a){if(a[0]?.view)uploads.jobs++;return post.apply(this,a)}
    """)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda m:print(m.text[:350]) if m.type=="error" else None)
    requests=[]
    page.on("request",lambda r:requests.append(r.url.split('/')[-1]) if r.url.endswith((".bin",".webp")) else None)
    page.goto(f'http://127.0.0.1:{http.server_port}/?tileAudit=1')
    page.locator('.observing-sites button').first.wait_for()
    page.get_by_role('button',name='Hide analysis',exact=True).click()
    page.get_by_role('button',name='Globe',exact=True).click()
    version=page.locator('meta[name=lunar-release]').get_attribute('content')
    def wait():
        page.wait_for_timeout(550)
        page.wait_for_function("!!window.lunarCoverage&&!!window.lunarOrbit&&!lunarOrbit().flight&&document.querySelector('[data-lola=ready]')")
        if version=='56':
            page.wait_for_function("window.lunarImagery && !lunarImagery().pending")
        page.wait_for_timeout(360)
    wait()
    data=[]
    def reset():
        page.evaluate("Object.keys(uploads).forEach(k=>uploads[k]=0)")
        requests.clear()
    def record(name):
        wait()
        c=page.evaluate("lunarCoverage()")
        assert c['active'] and all(b['missing']==0 and b['sky']==0 for b in c['bins'])
        status=page.evaluate("window.lunarImagery?.()||null")
        result=dict(name=name,epoch=page.evaluate('lunarOrbit()'),pages=c['pages'],ppd=c['ppd'],gpu=page.evaluate('uploads'),requests=requests.copy(),imagery=status)
        if version=='56':
            bins=page.evaluate("lunarCoverage(true).bins")
            result['texture_pixels']=sum(q['level'] for q in bins)
            assert result['texture_pixels']==c['width']*c['height']
        data.append(result)
        print(name,c['ppd'],c['pages'],result['gpu'],len(requests),status,flush=True)
        if version=='56' and name.startswith("drag"):
            assert result['gpu']['terrain']==result['gpu']['wac']==result['gpu']['geometry']==result['gpu']['jobs']==0
        if version=='56' and name=='start':assert status['active']
        if a.visual:page.screenshot(path=a.out/(name+'.png'),timeout=180000)
        (a.out/'audit.json').write_text(json.dumps(data,indent=2)+'\n')
        reset()
    reset()
    page.evaluate('lunarOrbit([8.5,31.4,58])')
    record('start')
    for i in range(3):
        page.mouse.move(420,300)
        page.mouse.down()
        page.mouse.move(432,300)
        page.mouse.up()
        record('drag'+str(i+1))
    for name,lon in [('next',33.35),('across',36.28),('back',31.4)]:
        page.evaluate('x=>lunarOrbit([8.5,x,58])',lon)
        record(name)
    if version=='56':
        assert data[-1]['gpu']['terrain']==data[-1]['gpu']['wac']==0
        assert data[-1]['gpu']['geometry']==0 and data[-1]['gpu']['jobs']==0
        assert all(d['imagery']['active'] for d in data)
    assert not errors,errors
    b.close()
