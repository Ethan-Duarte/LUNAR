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
parser.add_argument("--control",action="store_true")
parser.add_argument("--polar",action="store_true")
a=parser.parse_args()
a.out.mkdir(exist_ok=True,parents=True)
http=ThreadingHTTPServer(("127.0.0.1",0),partial(Host,directory=str(a.site)))
Thread(target=http.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=a.browser,args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
    page=b.new_page(viewport={"width":1230,"height":780},reduced_motion='reduce')
    page.add_init_script("localStorage.setItem('lunar-v1.quality','low')")
    errors=[]
    stats=[]
    requests=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda e:print(e.text[:500]) if e.type=="error" else None)
    page.on('request',lambda r:requests.append(r.url) if '/ldem256-v1/' in r.url else None)
    def snap(name):
        info=page.locator('[data-lola]').evaluate_all("els=>els.map(e=>({...e.dataset,text:e.textContent}))")
        item=dict(name=name,terrain=info,unique=len(set(requests)),pins=page.locator('.v1-pin-list button').count())
        print(item,flush=True)
        stats.append(item)
        page.screenshot(path=a.out/(name+'.png'))
        return item
    def click(name):
        page.get_by_role('button',name=name,exact=True).first.click()
    def drag(x,y,dx,dy,button="right"):
        page.mouse.move(x,y)
        page.mouse.down(button=button)
        page.mouse.move(x+dx,y+dy,steps=4)
        page.mouse.up(button=button)
    def ready():
        page.locator('[data-lola="ready"][data-ppd="256"]').wait_for(timeout=50000)
        page.wait_for_timeout(900)
    try:
        page.goto(f"http://127.0.0.1:{http.server_port}/"+("?lola=0" if a.control else ""))
        page.locator("canvas[data-engine]").first.wait_for()
        page.locator('.observing-sites button').first.wait_for()
        page.wait_for_timeout(1900)
        if a.polar:
            click("Advanced")
            page.get_by_label('Latitude',exact=True).fill('-84.3')
            page.get_by_label('Longitude',exact=True).fill('0')
            click("Place an observer")
            page.get_by_role('region',name='Sampled observation summary').wait_for()
            click('Find daylight')
            page.wait_for_timeout(2800)
            if not a.control:ready()
            snap('polar-site')
            for _ in range(5):
                page.mouse.wheel(0,100)
            page.wait_for_timeout(2600)
            if not a.control:ready()
            snap('edge')
        else:
            snap('initial')
            click('Globe')
            page.wait_for_timeout(2000)
            drag(800,390,-85,170,'left')
            page.wait_for_timeout(2300)
            orbital=snap('orbital')
            for _ in range(28):
                page.mouse.wheel(0,-100)
            page.wait_for_timeout(2000)
            if not a.control:ready()
            unpinned=snap('no-marker')
            assert unpinned['pins']==0
            if not a.control:assert unpinned['unique']>orbital['unique']
            click("Advanced")
            page.get_by_label('Latitude',exact=True).fill('15')
            page.get_by_label('Longitude',exact=True).fill('180')
            click("Place an observer")
            page.get_by_role('region',name='Sampled observation summary').wait_for()
            click('Find daylight')
            page.wait_for_timeout(2800)
            if not a.control:ready()
            before=snap('at-site')
            drag(1020,375,-495,80)
            page.wait_for_timeout(3600)
            if not a.control:ready()
            after=snap('panned')
            assert before['pins']==after['pins']==1
            if not a.control:
                assert abs(float(before['terrain'][0]['cameraLon']))>179.9
                assert before['terrain'][0]['cameraLon']!=after['terrain'][0]['cameraLon']
                assert page.get_by_label('Latitude',exact=True).input_value()=='15'
                assert abs(float(page.get_by_label('Longitude',exact=True).input_value()))==180
            click('Base')
            page.wait_for_timeout(1200)
            base=snap('base')
            if not a.control:assert base['terrain'][0]['cameraLon']==after['terrain'][0]['cameraLon']
            click('South pole')
            page.wait_for_timeout(2000)
            polar=snap('pole')
            if not a.control:assert polar['terrain'][0]['lola']=='regional'
        assert not errors,errors
        print("Passed")
    except Exception:
        snap("failure")
        print(errors)
        raise
    finally:
        (a.out/"results.json").write_text(json.dumps(dict(events=stats,errors=errors,version=b.version),indent=2)+'\n')
        b.close()
