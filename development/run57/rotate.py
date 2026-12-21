"""Replay the same ordinary left drags and observe each indexed WebGL terrain draw."""
import argparse, json, time
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
p=argparse.ArgumentParser()
p.add_argument('site',type=Path)
p.add_argument('out',type=Path)
p.add_argument('--browser')
p.add_argument('--delay',type=int,default=180)
p.add_argument('--height',type=float,default=58)
p.add_argument('--lon',type=float,default=31.4)
p.add_argument('--lat',type=float,default=8.5)
p.add_argument('--quality',default='medium')
p.add_argument('--inspect',action='store_true')
p.add_argument('--pole',action='store_true')
p.add_argument('--wheel',type=int,default=0)
p.add_argument('--far',action='store_true')
p.add_argument('--freeze',action='store_true',help='Hold every new terrain and image request across the drag out and back')
a=p.parse_args()
class Host(SimpleHTTPRequestHandler):
    def do_GET(self):
        if delay and self.path.endswith(('.bin','.webp')):time.sleep(a.delay/1000)
        try:super().do_GET()
        except (ConnectionError, BrokenPipeError):pass
    def log_message(self,*args):pass
delay=False
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Host,directory=str(a.site)))
Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=a.browser,args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
    page=b.new_page(viewport={'width':760,'height':570},reduced_motion='reduce')
    page.set_default_timeout(180000)
    page.clock.set_fixed_time("2026-05-30T18:00:00Z")
    page.add_init_script("localStorage.setItem('lunar-v1.quality',"+json.dumps(a.quality)+")")
    page.add_init_script("""{
      window.reset=()=>{window.stats={draws:[],terrain:0,photo:0,bigBuffers:0,jobs:0}};reset()
      const p=WebGL2RenderingContext.prototype, state=new WeakMap(),labels=new WeakMap()
      let active
      for(const k of ['getUniformLocation','useProgram','uniform1f','drawElements','texSubImage3D','bufferData']){
       const orig=p[k]
       p[k]=function(...a){
        const val=orig.apply(this,a)
        if(k==='getUniformLocation'&&val)labels.set(val,a[1])
        if(k==='useProgram'&&a[0]){if(!state.has(a[0]))state.set(a[0],{});active=state.get(a[0])}
        if(k==='uniform1f'&&active)active[labels.get(a[0])]=a[1]
        if(k==='drawElements'&&active?.ppd&&'amount' in active)stats.draws.push([active.ppd,+active.amount.toFixed(3)])
        if(k==='texSubImage3D' && [514,3072].includes(a[5]))stats.terrain+=a[7]
        if(k==='texSubImage3D' && a[5]===1856)stats.photo+=a[7]
        if(k==='bufferData' && a[1]?.byteLength>250000)stats.bigBuffers+=a[1].byteLength
        return val
       }
      }
      const post=Worker.prototype.postMessage
      Worker.prototype.postMessage=function(...a){if(a[0]?.view)stats.jobs++;return post.apply(this,a)}
    }""")
    errors=[];files=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:files.append(r.url.split('/')[-1]) if r.url.endswith(('.bin','.webp')) else None)
    page.goto('http://127.0.0.1:%s/?tileAudit=1'%srv.server_port)
    page.locator('.observing-sites button').first.wait_for()
    if page.locator('.edition-dialog[open]').count(): page.locator('.edition-actions button').click()
    for name in ['Hide analysis','South pole' if a.pole else 'Globe']:page.get_by_role('button',name=name,exact=True).click()
    ready="!!window.lunarOrbit&&!lunarOrbit().flight&&window.lunarImagery&&!lunarImagery().pending&&document.querySelector('[data-lola=ready]')"
    def wait():
        page.wait_for_timeout(600)
        page.wait_for_function(ready)
        page.wait_for_timeout(350)
    wait()
    if a.inspect:
        page.get_by_role('button',name='Deep shadows',exact=True).click()
    if not a.pole:page.evaluate("v=>lunarOrbit(v)",[a.lat,a.lon,a.height])
    if a.wheel:
        page.mouse.move(380,285)
        for _ in range(a.wheel):page.mouse.wheel(0,-100)
        page.wait_for_timeout(1100)
    wait()
    version=page.locator('meta[name=lunar-release]').get_attribute('content')
    initial=page.evaluate('lunarCoverage()')
    print(version,'initial',initial['ppd'],initial['pages'],page.evaluate('lunarImagery().active'),flush=True)
    page.evaluate('reset()')
    files.clear();delay=True
    path=[(460,0),(460,0),(-460,0),(-460,0),(0,270),(0,-270)]
    if a.far:path=[(460,0)]*5+[(-460,0)]*5
    if a.pole:path=[(210,0),(-210,0),(0,68),(0,-68)]
    held=[]
    if a.freeze:
        path=[(640,0),(-640,0)] if not a.far else [(460,0),(460,0),(-460,0),(-460,0)]
        def pause(route):
            if route.request.url.endswith(('.bin','.webp')):
                held.append(route)
            else:route.continue_()
        page.route('**/*',pause)
    trace=[]
    for dx,dy in path:
        x,y=380-dx/2,285-dy/2
        page.mouse.move(x,y)
        page.mouse.down()
        for i in range(1,9):
            page.mouse.move(x+i*dx/8,y+i*dy/8)
            page.wait_for_timeout(40)
        page.mouse.up()
        if a.freeze:page.wait_for_timeout(500)
        else:wait()
        stat=page.evaluate("({...stats,pose:lunarOrbit(),imagery:lunarImagery()})")
        page.evaluate('reset()')
        stat.update(files=files.copy(),drag=[dx,dy]);files.clear()
        if a.freeze:
            sample=page.evaluate('lunarCoverage()')
            stat.update(held=len(held),coverage=sample)
            assert all(b['missing']==b['sky']==0 for b in sample['bins'])
        trace.append(stat)
        d=stat['draws']
        print(dx,dy,round(stat['pose']['lon'],3),stat['jobs'],stat['terrain'],stat['bigBuffers'],len(d),sum(r[0]==16 for r in d),sum(r[1]==0 for r in d),flush=True)
        a.out.write_text(json.dumps(dict(version=version,initial=initial,trace=trace,errors=errors),indent=1)+'\n')
    if a.pole and version=='57':
        assert initial['south'] and initial['survey']>=0
        assert not any(t['jobs'] or t['terrain'] or t['bigBuffers'] or t['files'] or any(d[0]==16 for d in t['draws']) for t in trace)
        page.screenshot(path=a.out.with_suffix('.png'))
    end=page.evaluate('lunarCoverage()')
    result=dict(version=version,inspect=a.inspect,delay_ms=a.delay,initial=initial,end=end,trace=trace,errors=errors,freeze=a.freeze)
    a.out.parent.mkdir(exist_ok=True,parents=True)
    a.out.write_text(json.dumps(result,indent=1)+'\n')
    assert not errors and all(s['draws'] for s in trace)
    assert all(q['missing']==0 for q in end['bins'])
    if a.pole and version=='57':
        assert all(q['missing']==0 for q in initial['bins']) and end['survey']==initial['survey']
    if a.freeze:
        for request in held:
            try:request.continue_()
            except Exception:pass
        if version=='57':
            if a.far:assert len(held)>0
            assert all(d[0]==initial['ppd'] and d[1]>0 for t in trace for d in t['draws'])
    b.close()
