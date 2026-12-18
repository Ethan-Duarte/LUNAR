// @vitest-environment happy-dom
import {it,expect,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {readFileSync,writeFileSync} from 'node:fs';
import {RechargePowerView} from './RechargePowerView';
import {PowerChart,powerChartSamples,type EpisodeHighlight} from './PowerChart';
import {DEFAULT_ENGINEERING,simulatePower} from './engineering';
import {studyTimeGrid} from './studyTime';
import {useStore} from '../store';
function report(two=false,initialSoc=1){
 const settings={...DEFAULT_ENGINEERING,days:1,stepMinutes:60,batteryKWh:2,initialSoc,chargeEfficiency:1,dischargeEfficiency:1};
 const generation=initialSoc<1?Array(24).fill(0):[...(two?[0,2,0,2]:[0,1.5,0,2.5]),...Array(20).fill(1)],start=Date.parse('2027-05-14T00:00:00Z');
 return {schema:'lunar-engineering-1',model:'1.7-preview',start,settings,timeGrid:studyTimeGrid(start,1,60),result:{generation,loadKW:1,power:simulatePower(generation,1,1,settings),eclipseEvents:[]}};
}
afterEach(cleanup);
it('highlights a partial-recovery episode from exact state boundaries without moving the clock or mutating evidence',()=>{
 const r=report(),before=JSON.stringify(r),state=useStore.getState();render(<RechargePowerView report={r}/>);
 expect(screen.queryByTestId('recharge-episode-highlight')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}));
 const band=screen.getByTestId('recharge-episode-highlight');expect(Number(band.getAttribute('x'))).toBe(0);expect(Number(band.getAttribute('width'))).toBe(100);
 expect(screen.getByText(/Selected episode 1: recorded boundaries/).textContent).toContain('2027-05-14T04:00:00.000Z');
 expect(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}).getAttribute('aria-pressed')).toBe('true');
 expect(JSON.stringify(r)).toBe(before);expect(useStore.getState()).toBe(state);
 fireEvent.click(screen.getByText('Clear recharge highlight'));expect(screen.queryByTestId('recharge-episode-highlight')).toBeNull();
});
it('selects the second of two separate full-recharge cycles at its original chart position',()=>{
 render(<RechargePowerView report={report(true)}/>);fireEvent.click(screen.getByRole('button',{name:'Highlight episode 2 on battery chart'}));
 const band=screen.getByTestId('recharge-episode-highlight');expect(Number(band.getAttribute('x'))).toBe(50);expect(Number(band.getAttribute('width'))).toBe(50);
 expect(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}).getAttribute('aria-pressed')).toBe('false');
});
it('uses final battery state N and preserves both censored labels',()=>{
 render(<RechargePowerView report={report(false,.5)}/>);fireEvent.click(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}));
 expect(Number(screen.getByTestId('recharge-episode-highlight').getAttribute('width'))).toBe(600);
 expect(screen.getByText(/Selected episode 1: recorded boundaries/).textContent).toContain('2027-05-15T00:00:00.000Z');
 expect(screen.getByText(/Selected episode 1: recorded boundaries/).textContent).toContain('Start censored. End censored.');
 expect(screen.getByTestId('battery-trace').getAttribute('points')!.split(' ').at(-1)!.split(',')[0]).toBe('600');
});
it('retains selected boundaries and minimum during downsampling with a nondivisible last index',()=>{
 const soc=Array(1004).fill(1);soc[23]=.25;
 const h:EpisodeHighlight={index:0,startStateIndex:17,endStateIndex:35,startUtc:'',endUtc:'',leftCensored:false,rightCensored:false};
 const samples=powerChartSamples(soc,1003,h);expect(samples.filter(p=>[17,23,35,1003].includes(p.index))).toEqual([{index:17,value:1},{index:23,value:.25},{index:35,value:1},{index:1003,value:1}]);
 expect(samples.at(-1)?.index).toBe(1003);expect(new Set(samples.map(p=>p.index)).size).toBe(samples.length);
});
it('keeps selection unavailable for old metadata or chart/grid conflicts',()=>{
 const r=report();const v=render(<RechargePowerView report={{...r,timeGrid:null}}/>);expect(screen.queryByRole('button',{name:/Highlight episode/})).toBeNull();
 v.rerender(<RechargePowerView report={{...r,result:{...r.result,generation:[1]}}}/>);expect(screen.queryByRole('button',{name:/Highlight episode/})).toBeNull();expect(screen.getByText(/chart intervals conflict/)).toBeTruthy();
});
it('clears selection immediately when the evaluated report object changes',()=>{
 const r=report(),v=render(<RechargePowerView report={r}/>);fireEvent.click(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}));
 v.rerender(<RechargePowerView report={report(true)}/>);expect(screen.queryByTestId('recharge-episode-highlight')).toBeNull();expect(screen.queryByText('Clear recharge highlight')).toBeNull();
});
it('places the actual May episode at index 2519 of 8640 and retains its minimum state',()=>{
 const r=JSON.parse(readFileSync('../development/evidence/run14/alternate-window/report-5min.json','utf8'));render(<RechargePowerView report={r}/>);
 fireEvent.click(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}));
 expect(Number(screen.getByTestId('recharge-episode-highlight').getAttribute('width'))).toBeCloseTo(2519/8640*600,10);
 expect(screen.getByText(/Selected episode 1: recorded boundaries/).textContent).toContain('2027-05-22T17:55:00.000Z');
 if(process.env.LUNAR_RECHARGE_CHART_EXPORT)writeFileSync(process.env.LUNAR_RECHARGE_CHART_EXPORT,JSON.stringify({schema:'lunar-recharge-chart-check-1',source:'Saved actual May5min worker report; DOM-rendered SVG attributes, no browser visual inspection',intervalCount:8640,selectedStateIndices:[0,2519],x:Number(screen.getByTestId('recharge-episode-highlight').getAttribute('x')),width:Number(screen.getByTestId('recharge-episode-highlight').getAttribute('width')),caption:screen.getByText(/Selected episode 1: recorded boundaries/).textContent,displayedTracePoints:screen.getByTestId('battery-trace').getAttribute('points')!.split(' ').length},null,2)+'\n');

});
it('uses the same kWh scale for the reserve line on sub-kWh capacity',()=>{
 const r=report();r.settings.batteryKWh=.5;r.settings.reserveSoc=.2;r.result.power=simulatePower(r.result.generation,1,1,r.settings);render(<PowerChart report={r}/>);
 expect(Number(screen.getByTestId('battery-reserve').getAttribute('y1'))).toBe(100.5);
});
