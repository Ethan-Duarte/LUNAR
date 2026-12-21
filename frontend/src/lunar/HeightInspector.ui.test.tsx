// @vitest-environment happy-dom
import {afterEach,it,expect} from 'vitest';
import {cleanup,render,screen,fireEvent} from '@testing-library/react';
import {readFileSync} from 'node:fs';
import {HeightInspector} from './HeightInspector.tsx';
const load=(h:number)=>JSON.parse(readFileSync(`../development/evidence/run38/height-${h}m-report.json`,'utf8'));
afterEach(cleanup);
it('renders current real-report metrics, source/time identity and cautions without mutating reports',()=>{
 const current=load(2),base=load(0),before=JSON.stringify([current,base]);
 const {container}=render(<HeightInspector report={current} baseline={base}/>);
 expect(container.querySelector('details')!.open).toBe(false);fireEvent.click(screen.getByText('Array height and obstruction inspector'));
 expect(screen.getByRole('status').textContent).toContain('only the selected array height differs');
 expect(screen.getByText(current.terrainInputIdentity.sha256)).toBeTruthy();expect(screen.getByText(/2027-05-14T00:00:00.000Z/)).toBeTruthy();
 expect(screen.getByText('Mean visible solar disc')).toBeTruthy();expect(screen.getByText('Time with any terrain Sun')).toBeTruthy();expect(screen.getByText(/window boundary/)).toBeTruthy();
 expect(screen.getByText(/horizon obstruction candidate:/)).toBeTruthy();expect(screen.getByText(/not a terrain uncertainty estimate/)).toBeTruthy();expect(JSON.stringify([current,base])).toBe(before);
});
it('shows mismatches and legacy illumination as unavailable without synthesizing results',()=>{
 const current=load(2),base=load(0);current.facilities[0].mast=0;delete current.profiles[1].illumination;
 const {rerender}=render(<HeightInspector report={current} baseline={base}/>);expect(screen.getByRole('status').textContent).toContain('Scenario comparison only');expect(screen.getByText(/reevaluate this legacy result/)).toBeTruthy();
 rerender(<HeightInspector report={load(2)} baseline={null}/>);expect(screen.getByRole('status').textContent).toContain('Keep a comparison baseline');
});
it('changes selected arrays and explains exact local geometry',()=>{
 const current=load(2);current.facilities.push({...current.facilities[1],id:'extra',name:'Second array',mast:4});current.profiles.push({...current.profiles[1],id:'extra'});current.links=[{a:'hab',b:'extra',km:0,status:'clear',pathKind:'coincident',minClearanceM:null}];
 render(<HeightInspector report={current} baseline={null}/>);fireEvent.change(screen.getByLabelText('Inspect solar array'),{target:{value:'extra'}});expect(screen.getByText('4 m')).toBeTruthy();expect(screen.getByText(/Local connection; no interior clearance samples/)).toBeTruthy();
});
