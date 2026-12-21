from playwright.sync_api import sync_playwright
from pathlib import Path
import argparse,json,math
parser=argparse.ArgumentParser()
parser.add_argument("url")
parser.add_argument("out",type=Path)
parser.add_argument("--browser",default=None)
parser.add_argument("--gestures",action="store_true")
parser.add_argument("--quality",default="high")
parser.add_argument("--width",type=int,default=1484)
parser.add_argument("--height",type=int,default=943)
a=parser.parse_args()
if a.gestures:a.width,a.height,a.quality=930,580,"low"
a.out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=a.browser,args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
    page=b.new_page(viewport={"width":a.width,"height":a.height},reduced_motion='reduce')
    page.clock.set_fixed_time("2026-05-30T18:00:00Z")
    page.set_default_timeout(240000)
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
        assert c['active'] and c['ppd']==int(page.locator('[data-lola]').get_attribute('data-ppd'))
        assert d['coreError']<1e-10 and d['target']==[0,0,0]
        assert all(b['missing']==0 and b['sky']==0 for b in c['bins'])
        assert all(b['finer' if c['survey']<0 else 'level']==0 for b in c['bins'])
        assert sum(b['level']+b['finer'] for b in c['bins'])==c['width']*c['height']
        stats.append([name,d,c])
        if not a.gestures:page.screenshot(path=a.out/(name+'.png'),timeout=180000)
        (a.out/"log.json").write_text(json.dumps(stats,indent=2))
    page.goto(a.url.rstrip("/")+"/?run=55&tileAudit=1&terrain=legacy")
    page.locator("canvas[data-engine]").first.wait_for()
    page.locator('.observing-sites button').first.wait_for()
    click("Hide analysis")
    click("Globe")
    wait()
    print(get(),flush=True)
    if a.gestures:
        def gesture(dx,dy,button):
            box=page.locator("canvas[data-engine]").first.bounding_box()
            x=box['x']+box['width']*.5
            y=box['y']+box['height']*.5
            page.mouse.move(x,y)
            page.mouse.down(button=button)
            page.mouse.move(x+dx,y+dy)
            page.mouse.up(button=button)
        def zoom(n):
            page.locator("canvas[data-engine]").first.evaluate("""(c,n)=>{for(let i=0;i<Math.abs(n);i++)c.dispatchEvent(new WheelEvent("wheel",{deltaY:Math.sign(n)*100,bubbles:true,cancelable:true,clientX:345,clientY:320}))}""",n)
        def check(d):
            assert d["kind"]=="globe" and d["coreError"]<1e-10 and d["target"]==[0,0,0], d
            assert d['clearance']>=.75-1e-6, d
        results=[]
        for alt,button in [(480,"left"),(48,"right"),(5,"left")]:
            page.evaluate("alt=>lunarOrbit([15,180,alt])",alt)
            wait()
            d=get()
            height=page.locator('canvas[data-engine]').first.bounding_box()['height']
            gesture(64,0,button)
            wait()
            e=get()
            arc=math.acos(max(-1,min(1,sum(x*y for x,y in zip(d['eye'],e['eye']))/math.hypot(*d['eye'])/math.hypot(*e['eye']))))
            distance=arc*(math.hypot(*d['eye'])-d['clearance'])
            px=distance*height/(2*math.tan(math.radians(d['fov']/2))*d['clearance'])
            print("Pan",button,alt,distance,px,e['coreError'],flush=True)
            check(d);check(e)
            assert abs(px-64)<.15,(d,e,px)
            results.append(dict(event=button,before=d,after=e,arcKm=distance,screenPixels=px))
        for lat,lon in [(15,180),(-20,30),(90,0),(-90,0),(5.4,-158.7)]:
            page.evaluate("p=>lunarOrbit(p)",[lat,lon,24])
            wait()
            zoom(-110)
            snap(f'floor{lat}')
            d=get()
            check(d)
            assert stats[-1][-1]['bins'][12]['sky']==0
            results.append(dict(event="overscroll",after=d))
            zoom(10)
            wait()
            check(get())
            assert get()['clearance']>d['clearance']
        # An actual flight out of a nonzero local target. Interrupt in its first few frames.
        click("South pole")
        wait()
        assert math.hypot(*get()['target'])>1700
        page.emulate_media(reduced_motion="no-preference")
        page.evaluate("""async()=>{document.querySelectorAll('button').forEach(b=>{if(b.textContent.trim()==='Globe')b.click()})
          for(let i=0;i<20;i++){await new Promise(requestAnimationFrame);if(lunarOrbit().kind==='globe'&&lunarOrbit().flight)break}
          if(!lunarOrbit().flight)throw Error('Flight not running')
          window.inFlight=lunarOrbit()
          document.querySelector('canvas[data-engine]').dispatchEvent(new WheelEvent("wheel",{deltaY:-100,bubbles:true,cancelable:true}))
        }""")
        wait()
        print('interrupt',get(),flush=True)
        check(get())
        assert not get()['flight']
        results.append(dict(event='interrupt',before=page.evaluate('window.inFlight'),after=get()))
        assert not errors, errors
        (a.out/'gestures.json').write_text(json.dumps(results,indent=2))
        b.close()
    else:
        assert page.locator('meta[name="lunar-release"]').get_attribute('content')=='55'
        assert "R55" in page.locator('[data-lola]').inner_text()
        # The old query string must no longer turn the square patch back on.
        assert "Following camera" not in page.locator('body').inner_text()
        snap('wide',[84.65,0,85])
        assert stats[0][2]['width']==1484 and stats[0][2]['height']==833
        assert stats[0][2]['ppd']==256
        page.mouse.move(680,460)
        page.mouse.down(button="right")
        page.mouse.move(840,500)
        page.mouse.up(button="right")
        snap('panned')
        assert abs(stats[1][1]['lon']-stats[0][1]['lon'])>1.
        page.set_viewport_size({'width':1107,'height':809})
        snap('north',[90,0,95])
        assert stats[-1][2]['northSide']==3072
        page.get_by_label("Map layer").select_option("slope")
        page.get_by_label("Rendering detail").select_option("medium")
        page.set_viewport_size({'width':932,'height':650})
        snap("close-north",[90,0,22])
        snap('wrap',[65,0,86])
        page.get_by_label("Rendering detail").select_option("low")
        page.set_viewport_size({'width':540,'height':920})
        snap('portrait',[35.26,45,92])
        assert not errors,errors
        b.close()
