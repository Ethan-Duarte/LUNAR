"""Browser tests for failure isolation, wrap, refresh and bounded reuse."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse,json
p=argparse.ArgumentParser()
p.add_argument('url')
p.add_argument('out',type=Path)
p.add_argument('--browser')
args=p.parse_args()
args.out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=args.browser,args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
    page=b.new_page(viewport={'width':690,'height':540},reduced_motion='reduce')
    page.clock.set_fixed_time('2026-05-30T18:00:00Z')
    page.set_default_timeout(150000)
    page.add_init_script("localStorage.setItem('lunar-v1.quality','low')")
    issues=[]
    page.on('pageerror',lambda e:issues.append(str(e)))
    page.goto(args.url.rstrip('/')+'/?run=56&tileAudit=1')
    page.locator('.observing-sites button').first.wait_for()
    for text in ['Hide analysis','Globe']:
        page.get_by_role('button',name=text,exact=True).click()
    def wait():
        page.wait_for_timeout(600)
        page.wait_for_function("!!window.lunarImagery && !lunarImagery().pending && !!window.lunarOrbit && !lunarOrbit().flight && document.querySelector('[data-lola=ready]')")
        page.wait_for_timeout(380)
    wait()
    evidence={}
    def record(name,expect=True):
        wait()
        img=page.evaluate('lunarImagery()')
        c=page.evaluate('lunarCoverage()')
        assert c['active'] and all(q['missing']==q['sky']==0 for q in c['bins'])
        assert img['resident']<=img['capacity']
        label=page.locator('[data-lola]').inner_text()
        assert img['active']==expect and ('WAC 100 m' in label)==expect,(name,img,label)
        am=sum(q['level'] for q in page.evaluate('lunarCoverage(true).bins'))
        assert am==(c['width']*c['height'] if expect else 0)
        evidence[name]=dict(photography=img,terrain=c['ppd'],photo_pixels=am,label=label)
        print(name,am,img['uploaded'],img['resident'],label,flush=True)
        (args.out/'images.json').write_text(json.dumps(evidence,indent=2)+'\n')
        if name in ('fallback','mare','cross','returned'):page.screenshot(path=args.out/(name+'.png'))
    page.context.route('**/wac-v1/485.webp',lambda route:route.fulfill(body=b'bad'))
    page.evaluate('lunarOrbit([8.5,31.4,45])')
    record('fallback',False)
    assert evidence['fallback']['photography']['error'] and 'Base color' in evidence['fallback']['label']
    page.context.unroute('**/wac-v1/485.webp')
    page.get_by_role('button',name='Normal cache',exact=True).click()
    record('mare')
    assert evidence['mare']['photography']['capacity']==20
    page.get_by_label('Map layer').select_option('slope')
    record('slope',False)
    page.get_by_label('Map layer').select_option('natural')
    record('again')
    assert evidence['again']['photography']['uploaded']==evidence['mare']['photography']['uploaded']
    page.evaluate('lunarOrbit([0,0,45])')
    record('cross')
    # New overlapping and disjoint footprints force LRU recycling.
    for lat,lon in [(25,89.97),(-35,178),(40,275),(8.5,31.4)]:
        page.evaluate('p=>lunarOrbit(p)',[lat,lon,45])
        record('returned' if lat==8.5 else str(lon))
    assert evidence['returned']['photography']['uploaded']>20
    page.evaluate('lunarOrbit([90,0,45])')
    record('polar',False)
    assert not issues,issues
    b.close()
