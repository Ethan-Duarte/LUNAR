// @vitest-environment happy-dom
import {it,expect,afterEach,vi} from 'vitest';
import {render,screen,cleanup,fireEvent} from '@testing-library/react';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {RechargeEvidence} from './RechargeEvidence';
import {rechargeReport} from './rechargeReport';
import {studyTimeGrid} from './studyTime';
const load=(path:string)=>JSON.parse(readFileSync(resolve(process.cwd(),'../development/'+path),'utf8'));
const may=()=>load('evidence/run14/alternate-window/report-5min.json');
function small(){const r=may();r.settings.days=1;r.settings.stepMinutes=60;r.timeGrid=studyTimeGrid(r.start,1,60);r.result.power.socKWh=Array(25).fill(100);r.result.power.unmetKW=Array(24).fill(0);return r}
afterEach(cleanup);
it('shows the real May trace read-only, initially collapsed, with matching diagnostic export',()=>{
 const r=may(),before=JSON.stringify(r),{container}=render(<RechargeEvidence report={r}/>);
 expect(container.querySelector('details')!.open).toBe(false);expect(screen.getByText('209 h 55 min')).toBeTruthy();
 expect(screen.getByText(/3 partial recovery segments/)).toBeTruthy();expect(screen.getByText(/not darkness duration or battery endurance/)).toBeTruthy();
 const e=rechargeReport(r)!;if(e.status==='unavailable')throw Error(e.reason);
 const prior=load('evidence/run17/recharge-summary.json').rows.find((x:any)=>x.stepMinutes===5&&x.window.startsWith('May'));
 if(process.env.LUNAR_RECHARGE_REPORT_EXPORT)writeFileSync(process.env.LUNAR_RECHARGE_REPORT_EXPORT,JSON.stringify({schema:'lunar-recharge-export-example-1',source:'Saved actual May5min worker report; additive project-export field only',rechargeEvidence:{current:e,baseline:null}},null,2)+'\n');
 expect(e.diagnostic).toEqual(prior.diagnostic);expect(JSON.parse(JSON.stringify(e))).toEqual(e);expect(JSON.stringify(r)).toBe(before);
});
it('keeps legacy or missing data unavailable without guessing from current controls',()=>{
 for(const input of [{}, {...may(),schema:'legacy'}, {...may(),timeGrid:null}]){
  const v=render(<RechargeEvidence report={input}/>);expect(screen.getByText(/Recharge evidence unavailable/)).toBeTruthy();expect(screen.queryByText('209 h 55 min')).toBeNull();v.unmount();
 }
 expect(rechargeReport(null)).toBeNull();
});
it('rejects conflicting grids, lengths, capacity and unsupported timestamps without breaking the view',()=>{
 for(const change of [(r:any)=>r.timeGrid.intervalCount++, (r:any)=>r.timeGrid.lastSampleMs++, (r:any)=>r.settings.stepMinutes=60, (r:any)=>r.result.power.socKWh.pop(), (r:any)=>r.settings.batteryKWh=-1, (r:any)=>r.start=Infinity]){
  const r=may();change(r);expect(rechargeReport(r)?.status).toBe('unavailable');
 }
});
it('displays both censored boundaries for an initially partial unfinished episode',()=>{
 const r=small();r.result.power.socKWh=[50,...Array(24).fill(40)];render(<RechargeEvidence report={r}/>);
 expect(screen.getByText('24 h 0 min')).toBeTruthy();expect(screen.getByText(/Start censored: earlier charge history is unknown/)).toBeTruthy();expect(screen.getByText(/End censored: full recharge was not recorded/)).toBeTruthy();
});
it('does not turn zero capacity or a full trace into a mission pass',()=>{
 const r=small();r.settings.batteryKWh=0;r.result.power.socKWh=Array(25).fill(0);r.result.power.unmetKW=Array(24).fill(1);
 const v=render(<RechargeEvidence report={r}/>);expect(screen.getByText(/undefined for zero capacity/)).toBeTruthy();expect(screen.getByText(/Unmet demand: 24.00 kWh/)).toBeTruthy();v.unmount();
 render(<RechargeEvidence report={small()}/>);expect(screen.getByText(/does not establish mission feasibility/)).toBeTruthy();
});
it('replaces evidence when report props change and never retains stale recharge numbers',()=>{
 const v=render(<RechargeEvidence report={may()}/>);expect(screen.getByText('209 h 55 min')).toBeTruthy();v.rerender(<RechargeEvidence report={{}}/>);expect(screen.queryByText('209 h 55 min')).toBeNull();expect(screen.getByText(/Recharge evidence unavailable/)).toBeTruthy();
});
it('limits visible rows while retaining every episode in the exported summary',()=>{
 const r=small();r.settings.stepMinutes=5;r.timeGrid=studyTimeGrid(r.start,1,5);r.result.power.socKWh=Array.from({length:289},(_,i)=>i%2?99:100);r.result.power.unmetKW=Array(288).fill(0);
 const {container}=render(<RechargeEvidence report={r}/>);expect(container.querySelectorAll('section')).toHaveLength(12);expect(screen.getByText(/First 12 episodes shown/)).toBeTruthy();
 const e=rechargeReport(r)!;if(e.status==='unavailable')throw Error(e.reason);expect(e.diagnostic.episodes).toHaveLength(144);
});

it('maps censored start and final state boundary exactly from recorded UTC metadata',()=>{
 const r=small();r.result.power.socKWh=[50,...Array(24).fill(40)];const inspect=vi.fn();
 const view=render(<RechargeEvidence report={r} onInspect={inspect}/>);
 fireEvent.click(screen.getByRole('button',{name:'Inspect episode 1 recorded start'}));
 fireEvent.click(screen.getByRole('button',{name:'Inspect episode 1 recorded end'}));
 expect(inspect.mock.calls).toEqual([[r.start],[r.timeGrid.endExclusiveMs]]);
 expect(screen.getByText(/not refined event times/)).toBeTruthy();
 view.rerender(<RechargeEvidence report={{}} onInspect={inspect}/>);
 expect(screen.queryByRole('button',{name:/Inspect episode/})).toBeNull();
});
