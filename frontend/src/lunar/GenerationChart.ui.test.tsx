// @vitest-environment happy-dom
import {it,expect,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {readFileSync} from 'node:fs';
import {GenerationChart} from './GenerationChart';
import {RechargePowerView} from './RechargePowerView';
import {studyTimeGrid} from './studyTime';
import {useStore} from '../store';
const may=()=>JSON.parse(readFileSync('../development/evidence/run14/alternate-window/report-5min.json','utf8'));
afterEach(cleanup);
it('aligns the actual May selection across kW and kWh charts without changing report or viewing state',()=>{
 const r=may(),before=JSON.stringify(r),state=useStore.getState(),v=render(<RechargePowerView report={r}/>);
 expect(screen.getByRole('img',{name:'Delivered solar generation and total demand in kW over recorded intervals'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}));
 const g=screen.getByTestId('generation-episode-highlight'),b=screen.getByTestId('recharge-episode-highlight');for(const key of ['x','width'])expect(g.getAttribute(key)).toBe(b.getAttribute(key));
 expect(screen.getByText(/ordering and duration of values inside each bin are not shown/)).toBeTruthy();
 expect(JSON.stringify(r)).toBe(before);expect(useStore.getState()).toBe(state);
 v.rerender(<RechargePowerView report={r} advanced/>);expect(screen.getByTestId('generation-episode-highlight').getAttribute('width')).toBe(g.getAttribute('width'));
 fireEvent.click(screen.getByText('Clear recharge highlight'));expect(screen.queryByTestId('generation-episode-highlight')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}));v.rerender(<RechargePowerView report={may()}/>);expect(screen.queryByTestId('generation-episode-highlight')).toBeNull();
});
it('keeps missing recorded total demand explicitly unavailable',()=>{
 const r=may();delete r.result.loadKW;render(<GenerationChart report={r}/>);
 expect(screen.getByText(/Generation\/demand chart unavailable:/)).toBeTruthy();expect(screen.queryByTestId('generation-demand')).toBeNull();
});
it('draws constant and zero intervals as horizontal lines, and demand at the common kW scale',()=>{
 const start=Date.parse('2027-05-14T00:00:00Z'),r={schema:'lunar-engineering-1',model:'1.7-preview',start,settings:{days:1,stepMinutes:60,loadKW:999},timeGrid:studyTimeGrid(start,1,60),result:{generation:Array(24).fill(2),loadKW:4}};
 r.result.generation[0]=0;render(<GenerationChart report={r}/>);
 const bins=screen.getAllByTestId('generation-range');expect(bins).toHaveLength(24);expect(bins[0].querySelector('line')!.getAttribute('y1')).toBe('110');expect(bins[1].querySelector('line')!.getAttribute('y1')).toBe('67.5');
 expect(screen.getByTestId('generation-demand').getAttribute('y1')).toBe('25');expect(screen.getByText(/Each horizontal span represents one recorded power interval/)).toBeTruthy();
});
