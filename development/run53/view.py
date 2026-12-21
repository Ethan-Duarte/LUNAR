"""Real Chromium gestures against the prepared site. Does not load scientific data services."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from functools import partial
import argparse,json

class Host(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

parser=argparse.ArgumentParser()
parser.add_argument("site",type=Path)
parser.add_argument("out",type=Path)
parser.add_argument("--browser")
parser.add_argument("--baseline",action="store_true")
parser.add_argument("--control",action="store_true")
parser.add_argument("--quality",default="low")
parser.add_argument("--width",type=int,default=1230)
parser.add_argument("--inside",action="store_true")
parser.add_argument("--polar",action="store_true")
a=parser.parse_args()
a.out.mkdir(exist_ok=True,parents=True)
http=ThreadingHTTPServer(("127.0.0.1",0),partial(Host,directory=str(a.site)))
Thread(target=http.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=a.browser,args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
    page=b.new_page(viewport={"width":a.width,"height":780},reduced_motion='reduce')
    page.clock.set_fixed_time("2026-12-18T09:58:00Z")
    page.set_default_timeout(100000)
    page.add_init_script("localStorage.setItem('lunar-v1.quality','"+a.quality+"')")
    errors=[]
    stats=[]
    requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda e:print(e.text[:1100]) if e.type=="error" else None)
    page.on('request',lambda r:requests.append(r.url) if '/ldem256-v1/' in r.url or '/display-v1/' in r.url else None)
    def snap(name):
        if not a.control and not a.baseline:
            ready()
            if name in ('panned','orbital'):
                page.evaluate("""async()=>{let prev='',n=0; for(let i=0;i<200&&n<10;i++){
                    await new Promise(requestAnimationFrame);
                    const s=document.querySelector('[data-lola]')?.dataset;
                    const k=JSON.stringify(s);
                    n=s?.lola==='ready'&&prev===k?n+1:0;prev=k;
                }if(n<10)throw Error('Camera did not settle')}""")
            ready()
        info=page.locator('[data-lola]').evaluate_all("els=>els.map(e=>({...e.dataset,text:e.textContent}))")
        item=dict(name=name,terrain=info,unique=len(set(requests)),pins=page.locator('.v1-pin-list button').count())
        print(item,flush=True)
        if not a.control and not a.baseline:
            item["coverage"]=page.evaluate('window.lunarCoverage()')
            c=item["coverage"]
            print(name, c["ppd"],c["pages"],c["leaves"],{k:sum(b[k] for b in c["bins"]) for k in c["bins"][0]},flush=True)
            assert c["ppd"]==int(page.locator("[data-lola]").first.get_attribute("data-ppd"))
            assert sum(b["missing"] for b in c["bins"])==0
            assert sum(b["level"]+b["finer"] for b in c["bins"])>0
            assert sum(b["level" if c["survey"]>=0 else "finer"] for b in c["bins"])==0
        stats.append(item)
        page.screenshot(path=a.out/(name+'.png'),timeout=180000)
        return item
    def click(name):
        page.get_by_role('button',name=name,exact=True).first.click()
    def drag(x,y,dx,dy,button="right"):
        page.mouse.move(x,y)
        page.mouse.down(button=button)
        page.mouse.move(x+dx,y+dy,steps=4)
        page.mouse.up(button=button)
    def ready():
        page.locator('[data-lola="ready"]').wait_for(timeout=100000)
        page.wait_for_function("!!window.lunarCoverage")
        page.wait_for_timeout(400)
    try:
        page.goto(f"http://127.0.0.1:{http.server_port}/"+("?lola=0" if a.control else "?tileAudit=1"))
        page.locator("canvas[data-engine]").first.wait_for()
        page.locator('.observing-sites button').first.wait_for()
        page.wait_for_timeout(1900)
        if not a.control and not a.baseline:ready()
        if a.inside:
            def zoom(steps):
                page.locator('canvas[data-engine]').first.evaluate("""(c,steps)=>{for(let i=0;i<steps;i++)c.dispatchEvent(new WheelEvent("wheel",{deltaY:-100,bubbles:true,cancelable:true,clientX:650,clientY:390}))}""",steps)
            zoom(21)
            page.wait_for_timeout(2500)
            outer=snap("middle-pole")
            assert outer["coverage"]["survey"]==-1
            zoom(69)
            page.wait_for_timeout(2500)
            inside=snap("inner-pole")
            assert inside["coverage"]["survey"]==1
        elif a.polar:
            click("Advanced")
            page.get_by_label('Latitude',exact=True).fill('-84.3')
            page.get_by_label('Longitude',exact=True).fill('0')
            click("Place an observer")
            page.get_by_role('region',name='Sampled observation summary').wait_for()
            click('Find daylight')
            page.wait_for_timeout(2800)
            if not a.control and not a.baseline:ready()
            if a.baseline:page.locator('[data-lola="ready"][data-ppd="256"]').wait_for()
            snap('polar-site')
            page.mouse.move(805,390)
            for _ in range(5):
                page.mouse.wheel(0,100)
            page.wait_for_timeout(2600)
            if not a.control and not a.baseline:ready()
            if a.baseline:page.locator('[data-lola="ready"][data-ppd="256"]').wait_for()
            snap('edge')
        else:
            snap('initial')
            click('Globe')
            page.wait_for_timeout(2000)
            drag(800,390,-85,170,'left')
            page.wait_for_timeout(2300)
            orbital=snap('orbital')
            page.locator('canvas[data-engine]').first.evaluate("""c=>{for(let i=0;i<30;i++)c.dispatchEvent(new WheelEvent("wheel",{deltaY:-100,bubbles:true,cancelable:true,clientX:800,clientY:390}))}""")
            page.wait_for_timeout(2000)
            if not a.control and not a.baseline:ready()
            unpinned=snap('no-marker')
            assert unpinned['pins']==0
            if not a.control and not a.baseline:assert unpinned['unique']>orbital['unique']
            click("Advanced")
            page.get_by_label('Latitude',exact=True).fill('15')
            page.get_by_label('Longitude',exact=True).fill('180')
            click("Place an observer")
            page.get_by_role('region',name='Sampled observation summary').wait_for()
            click('Find daylight')
            page.wait_for_timeout(2800)
            if not a.control and not a.baseline:ready()
            before=snap('at-site')
            drag(1020,375,-495,80)
            page.wait_for_timeout(3600)
            if not a.control and not a.baseline:ready()
            after=snap('panned')
            assert before['pins']==after['pins']==1
            if not a.control and not a.baseline:
                assert abs(float(before['terrain'][0]['cameraLon']))>179.9
                assert before['terrain'][0]['cameraLon']!=after['terrain'][0]['cameraLon']
                assert page.get_by_label('Latitude',exact=True).input_value()=='15'
                assert abs(float(page.get_by_label('Longitude',exact=True).input_value()))==180
            click('Base')
            page.wait_for_timeout(1200)
            base=snap('base')
            if not a.control and not a.baseline:
                assert base['terrain'][0]['cameraLon']==after['terrain'][0]['cameraLon']
                assert base["coverage"]["view"]==after["coverage"]["view"]
            click('South pole')
            page.wait_for_timeout(2000)
            polar=snap('pole')
            if not a.control and not a.baseline:assert polar['terrain'][0]['lola']=='ready'
        assert not errors,errors
        print("Passed")
    except Exception:
        page.screenshot(path=a.out/"failure.png")
        print(errors)
        raise
    finally:
        (a.out/"results.json").write_text(json.dumps(dict(events=stats,errors=errors,version=b.version),indent=2)+'\n')
        b.close()
