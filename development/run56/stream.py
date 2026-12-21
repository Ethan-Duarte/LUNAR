from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread,Event
from functools import partial
import argparse,json
released,seen=Event(),Event()
released.set()
requests=[]
class Host(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith(('/ldem256-v1/g/','/display-v1/')) and not released.is_set():
            requests.append(self.path)
            seen.set()
            released.wait(23)
        super().do_GET()
    def log_message(self,*args): pass
parser=argparse.ArgumentParser()
parser.add_argument("site",type=Path)
parser.add_argument("out",type=Path)
parser.add_argument("--browser",default=None)
parser.add_argument("--quality",default="low")
parser.add_argument("--width",type=int,default=800)
parser.add_argument("--height",type=int,default=560)
a=parser.parse_args()
a.out.mkdir(exist_ok=True,parents=True)
http=ThreadingHTTPServer(("127.0.0.1",0),partial(Host,directory=str(a.site)))
Thread(target=http.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=a.browser,args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
    page=b.new_page(viewport={"width":a.width,"height":a.height},reduced_motion='reduce')
    page.clock.set_fixed_time("2026-12-18T09:58:00Z")
    page.set_default_timeout(100000)
    page.add_init_script("localStorage.setItem('lunar-v1.quality','"+a.quality+"')")
    errors=[]
    stats=[]
    page.on('pageerror',lambda e:print("Error",str(e)) or errors.append(str(e)))
    page.on('console',lambda e:print(e.text[:700]) if e.type=="error" else None)
    def wait():
        page.wait_for_timeout(600)
        page.wait_for_function("!!window.lunarCoverage&&!!window.lunarOrbit&&!lunarOrbit().flight&&document.querySelector('[data-lola=ready]')")
        page.wait_for_timeout(500)
    def get():return page.evaluate("lunarOrbit()")
    def click(name):
        page.get_by_role('button',name=name,exact=True).first.click()
    def snap(name,pose=None):
        if pose:page.evaluate("v=>lunarOrbit(v)",pose)
        wait()
        c=page.evaluate("lunarCoverage()")
        d=get()
        print(name,d['lat'],d['lon'], d['altitude'],d['clearance'], c["ppd"],c["pages"],c["leaves"],{k:sum(b[k] for b in c["bins"]) for k in c["bins"][0]},flush=True)
        stats.append([name,d,c])
        page.screenshot(path=a.out/(name+'.png'),timeout=180000)
        (a.out/"log.json").write_text(json.dumps(stats,indent=2))
    page.goto(f"http://127.0.0.1:{http.server_port}/?tileAudit=1")
    page.locator("canvas[data-engine]").first.wait_for()
    page.locator('.observing-sites button').first.wait_for()
    click("Hide analysis")
    click("Globe")
    wait()
    print(get())
    page.get_by_label('Map layer').select_option('slope')
    snap("loaded",[10,10,65])
    # Hold a new region's data, then move across the seam while waiting.
    released.clear()
    page.evaluate('lunarOrbit([16,0,45])')
    page.wait_for_function("document.querySelector('[data-lola=loading]')")
    assert seen.wait(35), "No data requested"
    during=page.evaluate("lunarCoverage()")
    print('During load',during['ppd'],during['active'],len(requests),flush=True)
    assert not during['active'] and during['ppd']==16
    assert all(b['level']>0 and b['sky']==b['missing']==b['finer']==0 for b in during['bins'])
    released.set()
    snap('recovered')
    assert stats[-1][2]['ppd']==256
    # Reject a bad payload on entry to north, then recover without a reload.
    def corrupt(route):route.fulfill(body=b'bad')
    page.context.route('**/globe/north-256.bin',corrupt)
    page.evaluate("lunarOrbit([90,0,24])")
    page.wait_for_function("document.querySelector('[data-lola=fallback]')")
    fallback=page.locator('[data-lola]').first.get_attribute('title')
    print('Rejected',fallback,flush=True)
    page.context.unroute('**/globe/north-256.bin')
    click("Normal cache")
    snap("north-recovered")
    assert stats[-1][2]['northSide']==3072
    # Native touch events from Chromium exercise orbit, capture and pinch.
    cdp=page.context.new_cdp_session(page)
    cdp.send('Emulation.setTouchEmulationEnabled',dict(enabled=True,maxTouchPoints=5))
    def touch(kind,points):
        cdp.send("Input.dispatchTouchEvent",dict(type=kind,touchPoints=[dict(id=i,x=x,y=y) for i,(x,y) in enumerate(points)]))
    before=get()
    touch("touchStart",[(335,238),(450,238)])
    touch("touchMove",[(309,248),(486,248)])
    touch("touchEnd",[])
    wait()
    after=get()
    assert .45<after['clearance']/before['clearance']<.95 and after['coreError']<1e-10 and after['target']==[0,0,0],(before,after)
    print('Touch',before['clearance'],after['clearance'],flush=True)
    # Check that a real wheel interrupt preserves core-lock and that overscroll
    # also remains above ground in the default South pole view.
    click('South pole')
    wait()
    page.locator("canvas[data-engine]").first.evaluate("""c=>{for(let i=0;i<270;i++)c.dispatchEvent(new WheelEvent("wheel",{deltaY:-100,bubbles:true,cancelable:true,clientX:420,clientY:295}))}""")
    wait()
    pole=get()
    assert pole['clearance']>.024999 and pole['kind']=='pole',pole
    print('South pole',pole['clearance'])
    assert not errors,errors
    (a.out/'stream.json').write_text(json.dumps(dict(during=during,held=len(requests),fallback=fallback,pinch=[before,after],south=pole),indent=2)+'\n')
    b.close()
