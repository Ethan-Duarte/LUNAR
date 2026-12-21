"""Live ruler, camera and observer arbitration. Provide a prepared public-site."""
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
    page=b.new_page(viewport={"width":890,"height":630},reduced_motion='reduce',has_touch=True)
    page.clock.set_fixed_time("2026-05-30T18:00:00Z")
    page.set_default_timeout(60000)
    page.add_init_script("localStorage.setItem('lunar-v1.quality','low')")
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda m:print(m.text[:250]) if m.type=="error" else None)
    page.goto(f'http://127.0.0.1:{server.server_port}/?tileAudit=1')
    page.locator('.observing-sites button').first.wait_for()
    if page.locator('.edition-dialog[open]').count(): page.locator('.edition-actions button').click()
    for label in ['Hide analysis','Globe']:
        page.get_by_role('button',name=label,exact=True).click()
    def wait():
        page.wait_for_timeout(600)
        page.wait_for_function("!!window.lunarCoverage&&!!window.lunarOrbit&&!lunarOrbit().flight&&document.querySelector('[data-lola=ready]')&&!lunarImagery().pending")
        page.wait_for_timeout(450)
    wait()
    page.evaluate('lunarOrbit([8.5,31.4,58])')
    wait()
    c=page.locator('canvas[data-engine]').first
    ruler=page.locator('.lunar-ruler')
    toggle=page.get_by_role('button',name='Measure distance',exact=True)
    xy=c.bounding_box()
    x=xy['x']+xy['width']/2
    y=xy['y']+xy['height']/2
    stats={}
    get=lambda:page.evaluate('lunarOrbit()')
    def record(name):
        page.wait_for_timeout(480)
        row=page.evaluate("""()=>{const r=document.querySelector('.lunar-ruler')
        return {area:+r.dataset.area||null,km:+r.dataset.km,text:r.querySelector('output').textContent,visible:!r.hidden,
        dots:[...r.querySelectorAll('circle')].map(q=>[+q.getAttribute('cx'),+q.getAttribute('cy')]),position:lunarOrbit()}}""")
        stats[name]=row
        print(name,row['text'],row['dots'],row['position']['lon'],errors)
        (a.out/'measure.json').write_text(json.dumps(stats,indent=2)+'\n')
        return row
    before=get()
    page.mouse.move(x-135,y+45)
    page.mouse.down(button='right')
    page.mouse.move(x,y)
    live=record('midway')
    page.mouse.move(x+125,y-50)
    page.mouse.up(button='right')
    m=record('release')
    page.screenshot(path=a.out/'ruler.png')
    assert live['visible'] and m['visible'] and 10<live['km']<m['km']<30
    assert math.dist(before['eye'],m['position']['eye'])<1e-6
    for dot,offset in zip(m['dots'],[(-135,45),(125,-50)]):
        assert math.dist(dot,[xy['width']/2+offset[0],xy['height']/2+offset[1]])<.1
    page.mouse.move(x,y)
    page.mouse.down()
    page.mouse.move(x+60,y)
    page.mouse.up()
    wait()
    after=record('rotated')
    assert abs(after['km']-m['km'])<1e-8 and abs(after['dots'][0][0]-m['dots'][0][0])>40
    page.keyboard.press('Escape')
    assert ruler.is_hidden()
    page.mouse.click(x,y,button='right')
    page.mouse.click(x+90,y,button='left')
    assert record('click_pair')['km']>1
    page.mouse.click(x+90,y+95)
    page.mouse.click(x,y+95)
    assert len(record("open")["dots"])==4
    page.mouse.click(x,y)
    loop=record("closed")
    assert loop["area"]>1
    page.screenshot(path=a.out/'loop.png')
    page.keyboard.press('Backspace')
    assert not record("reopen")["area"]
    page.get_by_role('button',name="Undo last point").click()
    page.mouse.click(x,y)
    assert record("triangle")["area"]<loop["area"]
    page.get_by_role('button',name="Clear measurement",exact=True).click()
    assert ruler.is_hidden()
    toggle.click()
    page.touchscreen.tap(x-50,y)
    page.touchscreen.tap(x+50,y)
    assert record('touch')['km']>1
    page.keyboard.press('Escape')
    assert ruler.is_hidden()
    assert 'Choose a point' in page.locator('.v1-scene-bottom').inner_text()
    page.evaluate('lunarOrbit([0,179.9,60])')
    wait()
    page.mouse.move(x-100,y)
    page.mouse.down(button='right')
    page.mouse.move(x+100,y)
    page.mouse.up(button='right')
    assert 10<record('date_line')['km']<25
    page.keyboard.press('Escape')
    page.get_by_role('button',name="Globe",exact=True).click()
    wait()
    page.mouse.click(x-300,y-120,button='right')
    assert ruler.is_hidden()
    page.get_by_role('button',name='South pole',exact=True).click()
    wait()
    initial=get()
    page.mouse.move(x-45,y)
    page.mouse.down(button='right')
    page.mouse.move(x+45,y+10)
    page.mouse.up(button='right')
    pole=record('pole')
    assert pole['km']>1 and math.dist(pole['position']['eye'],initial['eye'])<.0001
    page.keyboard.press('Escape')
    page.set_viewport_size({'width':400,'height':760})
    wait()
    toggle.click()
    page.screenshot(path=a.out/'portrait.png')
    assert ruler.is_visible()
    assert not errors,errors
    b.close()
