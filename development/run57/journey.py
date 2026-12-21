"""Apollo scans, station interpolation and Globe tilt. Provide a prepared public-site."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from functools import partial
import argparse,json,math
class Host(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
p=argparse.ArgumentParser()
p.add_argument("site",type=Path)
p.add_argument("out",type=Path)
p.add_argument("--browser")
a=p.parse_args()
a.out.mkdir(exist_ok=True,parents=True)
server=ThreadingHTTPServer(("127.0.0.1",0),partial(Host,directory=str(a.site)))
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=a.browser,args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
    page=b.new_page(viewport={"width":975,"height":674},reduced_motion='reduce',has_touch=True)
    page.clock.set_fixed_time("2026-05-30T18:00:00Z")
    page.set_default_timeout(180000)
    page.add_init_script("localStorage.setItem('lunar-v1.quality','low')")
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda m:print(m.text[:250]) if m.type=="error" else None)
    page.goto(f'http://127.0.0.1:{server.server_port}/?tileAudit=1')
    page.locator('.observing-sites button').first.wait_for()
    if page.locator('.edition-dialog[open]').count(): page.locator('.edition-actions button').click()

    btn=lambda name:page.get_by_role('button',name=name,exact=True)
    page.locator('button',has_text='Sites').first.click()
    print('sites')
    page.get_by_text("Apollo 11 · Match photographs",exact=True).click()
    page.get_by_text("Hide analysis",exact=True).count()
    page.wait_for_function("document.querySelector('.a11-info')?.innerText.includes('RMS')")
    page.wait_for_function("document.querySelector('.a11 img').naturalWidth===3900")
    canvas=page.locator("canvas[data-engine]").first.element_handle()
    info={}
    def shot(name,ms=650):
        page.wait_for_timeout(ms)
        page.screenshot(path=a.out/(name+'.png'))
        print(name,errors)
    for frame in ['5961','5962']:
        btn(frame).click()
        page.wait_for_function("document.querySelector('.a11 img').naturalWidth===3900")
        info[frame]=page.locator('.a11-info').inner_text()
        shot('blend'+frame,1800)
        btn('Terrain').click()
        shot('ground'+frame)
        btn('Photo').click()
        shot('scan'+frame)
        page.get_by_label('Photograph opacity').press('Home')
        for _ in range(5):page.get_by_label('Photograph opacity').press('PageUp')
    slider=page.get_by_label('Move between camera stations')
    for _ in range(5):slider.press('PageDown')
    assert 'Between stations' in page.locator('.a11-info').inner_text()
    assert page.get_by_label('Photograph opacity').is_disabled()
    shot('between')
    btn('5961').click()
    assert not page.get_by_label('Photograph opacity').is_disabled()
    page.keyboard.press('Escape')
    assert page.locator('.a11').count()==0
    assert canvas.evaluate("c=>c===document.querySelector('canvas[data-engine]')")
    btn('Hide analysis').click()
    btn('Globe').click()
    def wait():
        page.wait_for_timeout(450)
        page.wait_for_function("!!window.lunarOrbit&&!lunarOrbit().flight&&document.querySelector('[data-lola=ready]')")
        page.wait_for_timeout(550)
    wait()
    page.evaluate('lunarOrbit([8.5,31.4,35])')
    wait()
    def pose(k):
        info[k]=page.evaluate('lunarOrbit()')
        return info[k]
    start=pose('overhead')
    btn('Horizon').click()
    wait()
    tilt=pose('horizon')
    assert tilt['lean']==1 and math.dist(start['eye'],tilt['eye'])<.1
    shot('horizon')
    page.mouse.move(460,300)
    page.mouse.down()
    page.mouse.move(570,310,steps=3)
    page.mouse.up()
    page.mouse.wheel(0,-90)
    wait()
    moved=pose('moved')
    assert moved['lean']==1 and moved['clearance']<start['clearance'] and abs(moved['lon']-start['lon'])>.001
    btn('Overhead').click()
    wait()
    assert pose('reset')['coreError']<1e-7
    page.keyboard.down('Shift')
    page.mouse.move(400,300)
    page.mouse.down()
    page.mouse.move(400,224,steps=3)
    page.mouse.up()
    page.keyboard.up('Shift')
    wait()
    assert 0<pose('drag')['lean']<1
    assert 'Choose a point' in page.locator('.v1-scene-bottom').inner_text()
    page.set_viewport_size({'width':400,'height':760})
    shot('small')
    assert not errors,errors
    (a.out/'journey.json').write_text(json.dumps(info,indent=2)+'\n')
    b.close()
