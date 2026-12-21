"""Playwright release test. Accepts an extracted portable index or a localhost URL."""
import argparse
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

p = argparse.ArgumentParser()
p.add_argument('viewer')
p.add_argument('--chromium')
p.add_argument('--shots', type=Path)
p.add_argument('--gpu', action='store_true')
p.add_argument('--mode', choices=['app','grid','checks'],default='app')
a=p.parse_args()
local=a.viewer.startswith('http')
url=a.viewer if local else Path(a.viewer).resolve().as_uri()
if a.shots:a.shots.mkdir(exist_ok=True,parents=True)

report={'offline':not local,'gpu':a.gpu,'errors':[],'mode':a.mode}
with sync_playwright() as pw:
    args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'] if a.gpu else ['--disable-webgl']
    b=pw.chromium.launch(executable_path=a.chromium,args=args)
    page=b.new_page(offline=not local,reduced_motion='reduce',viewport={'width':1240,'height':850})
    report['chromium']=b.version
    page.set_default_timeout(35000)
    page.add_init_script("localStorage.setItem('lunar-v1.quality','low')")
    page.on("console",lambda m: print(m.type,m.text[:200],flush=True) if m.type in ("error","warning") else None)
    page.on('pageerror',lambda e:report['errors'].append(str(e)))
    page.on('request',lambda r:report['errors'].append(r.url[:120]) if r.url.startswith('http') and not r.url.startswith('http://127.0.0.1:') else None)
    page.on('console',lambda m: report['errors'].append(m.text[:320]) if m.type=='error' and ('shader' in m.text.lower() or 'THREE' in m.text) else None)
    def button(label):return page.get_by_role('button',name=label,exact=True).first
    def click(s):button(s).click()
    def toggle(s):page.get_by_text(s,exact=True).first.click()
    def shot(name,element=None):
        if a.shots:(element or page).screenshot(path=a.shots/(name+'.png'))
    def record(k,v):
        print(k,str(v)[:100],flush=True)
        report[k]=v
    try:
        page.goto(url,wait_until='domcontentloaded')
        page.locator('.observing-sites button').first.click()
        page.get_by_role('region',name='Sampled observation summary').wait_for()
        if a.gpu:page.locator('canvas[data-engine]').first.wait_for()
        click('Advanced')
        if a.mode=='grid':
            if local:
                page.get_by_label('Latitude',exact=True).fill('10')
                page.get_by_label('Longitude',exact=True).fill('180')
                click('Place an observer')
            else:
                toggle('Global terrain examples')
                click('Far side · 180°')
            page.locator('.v1-pin-list button').nth(1).wait_for()
            click('Surface')
            if a.gpu:
                click('Find daylight')
                page.wait_for_timeout(2800)
                record("tileState",page.locator("[data-lola]").all_inner_texts())
                print(report['errors'],flush=True)
                shot("loading")
                status=page.locator('[data-ppd="256"]')
                status.wait_for(timeout=90000)
                record('display',status.inner_text())
                page.wait_for_timeout(1300)
                shot('global')
            toggle('Compare native global terrain')
            click('Trace 720 horizons' if local else 'Load 720 saved bearings')
            panel=page.locator('.grid-compare')
            panel.locator('table').wait_for()
            panel.scroll_into_view_if_needed()
            click('View highest clear Sun')
            record('grid',panel.inner_text())
            if a.gpu:
                page.wait_for_timeout(500)
                shot('noon')
            shot('profile')
            with page.expect_download() as out:click('Save profiles and results')
            profile=json.loads(out.value.path().read_text())
            assert profile['summary']['intervalCount']==4320 and len(profile['grid']['elevDeg'])==720
            record('native',profile['grid']['hM'])
            assert profile['grid']['hM']==3926.875 and profile['visibleDiscs']['sun']>.999
            record('maxDist',max(profile['grid']['distKm']))
            assert profile['grid']['lat']==10 and abs(profile['grid']['lon'])==180
            if not local:
                click('Near side · 0°')
                if a.gpu:
                    page.locator('[data-ppd="256"]').wait_for(timeout=60000)
                toggle('Compare native global terrain')
                click('Load 720 saved bearings')
                click('View highest clear Sun')
                record('near',panel.inner_text())
                if a.gpu:shot('near')
            else:
                page.get_by_label('Latitude',exact=True).fill('15')
                page.get_by_label('Longitude',exact=True).fill('180')
                click('Place an observer')
                click('Surface')
                if a.gpu:
                    page.locator('[data-ppd="256"]').wait_for(timeout=60000)
                toggle('Compare native global terrain')
                click('Trace 720 horizons')
                click('View highest clear Sun')
                record('liveOnly',panel.inner_text())
                if a.gpu:shot('liveOnly')
        else:
            click('LUNAR science ↗')
            click('Validation & sources')
            panel=page.locator('.checks')
            assert panel.locator('table tbody tr').count()==3
            frame=panel.locator('select')
            assert frame.locator('option').count()==19
            cells=panel.locator('.vc-patch button')
            assert cells.count()==50
            for i in (1,4,5,7,18):
                frame.select_option(str(i))
                cells.nth(13).click()
                assert cells.nth(38).get_attribute('aria-pressed')=='true'
                cells.nth(12).click()
                record('frame'+str(i),panel.locator('[aria-live]').inner_text())
            frame.select_option('4')
            panel.locator('select').scroll_into_view_if_needed()
            shot('validation')
            for width in (390,1240):
                page.set_viewport_size({'width':width,'height':850})
                page.wait_for_timeout(200)
                assert panel.evaluate('e=>e.scrollWidth <= e.clientWidth+1')
                panel.locator('.vc-fields').scroll_into_view_if_needed()
                if width==390:shot('phone')
            if a.mode=='checks':
                click('Locate Shackleton 2 at viewer time')
                page.locator('.v1-pin-list button').nth(1).wait_for()
                assert 'Shackleton 2' in page.locator('.v1-pin-list').inner_text()
            else:
                click('Close LUNAR science')
                toggle('Check nearby terrain')
                click('Compare Earth at 60 m')
                result=page.get_by_test_id('earth60-result')
                result.wait_for(timeout=85000)
                result.scroll_into_view_if_needed()
                record('earth60',result.inner_text())
                shot('earth60')
                click('Base')
                click('Load spatial demo · after')
                page.wait_for_timeout(450)
                click('Evaluate design')
                page.get_by_text('Preview a powered task',exact=True).first.click(timeout=100000)
                page.get_by_label('Extra power (W)').fill('20000')
                watts=page.get_by_label('Extra power (W)').locator('xpath=ancestor::details[1]')
                watts.scroll_into_view_if_needed()
                record('power',watts.inner_text())
                shot('power')
                page.get_by_label('Extra power (W)').fill('300')
                click('Find next start')
                record('next',watts.inner_text())
                shot('next')
                click('Use proposed start')
                assert '2026-11-14 01:00 UTC' in watts.inner_text()
                page.get_by_label('Require continuous Earth contact').check()
                click('Find next start')
                record('withEarth',watts.inner_text())
                assert 'No extra below-reserve' in report['next']
                assert 'First extra below-reserve' in report['power']
        assert not report['errors'],report['errors']
        print(json.dumps(report,indent=2))
        if a.shots:(a.shots/(a.mode+'.json')).write_text(json.dumps(report,indent=2)+'\n')
    except Exception:
        print(report['errors'],page.locator('body').inner_text()[-1100:],flush=True)
        shot('failure')
        raise
    finally:
        b.close()
