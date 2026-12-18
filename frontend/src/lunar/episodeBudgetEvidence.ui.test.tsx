// @vitest-environment happy-dom
import {it,expect,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup,within} from '@testing-library/react';
import {readFileSync,writeFileSync} from 'node:fs';
import {RechargePowerView} from './RechargePowerView';
import {EpisodeBudgetEvidence,budgetEnergy} from './EpisodeBudgetEvidence';
import {rechargeEpisodeBudget} from './rechargeEpisodeBudget';
import {DEFAULT_ENGINEERING,simulatePower} from './engineering';
import {studyTimeGrid} from './studyTime';
import {useStore} from '../store';
const may=()=>JSON.parse(readFileSync('../development/evidence/run14/alternate-window/report-5min.json','utf8'));
afterEach(cleanup);
it('shows the real May budget only after selection, including unmet demand despite full final charge',()=>{
 const r=may(),before=JSON.stringify(r),state=useStore.getState();render(<RechargePowerView report={r} advanced/>);
 expect(screen.queryByRole('region',{name:'Selected episode energy budget'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}));
 const region=screen.getByRole('region',{name:'Selected episode energy budget'});
 expect(within(region).getByText('44.08 kWh')).toBeTruthy();expect(within(region).getByText('100.00 kWh → 100.00 kWh')).toBeTruthy();
 expect(within(region).getByText('177.75 kWh')).toBeTruthy();expect(within(region).getByText('209.92 kWh')).toBeTruthy();expect(within(region).getByText(/Ending recharged does not remove/)).toBeTruthy();
 expect(within(region).getByText('11.91 kWh')).toBeTruthy();expect(within(region).getByText(/individual components are not apportioned/)).toBeTruthy();
 expect(JSON.stringify(r)).toBe(before);expect(useStore.getState()).toBe(state);
 if(process.env.LUNAR_BUDGET_UI_EXPORT)writeFileSync(process.env.LUNAR_BUDGET_UI_EXPORT,JSON.stringify({schema:'lunar-episode-budget-ui-check-1',scope:'Actual May report; DOM text, not visual/GPU acceptance',text:region.textContent,budget:rechargeEpisodeBudget(r,0)},null,2)+'\n');
 fireEvent.click(screen.getByText('Clear recharge highlight'));expect(screen.queryByRole('region',{name:'Selected episode energy budget'})).toBeNull();
});
it('shows explicit unavailable accounting while preserving the selected chart span',()=>{
 const r=may();delete r.result.loadKW;render(<RechargePowerView report={r}/>);
 fireEvent.click(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}));
 expect(screen.getByText(/budget unavailable:/)).toBeTruthy();expect(screen.getByTestId('recharge-episode-highlight')).toBeTruthy();expect(screen.queryByText('44.08 kWh')).toBeNull();
});
it('shows Basic accounting without Advanced residual detail and preserves it through mode changes',()=>{
 const r=may(),v=render(<RechargePowerView report={r}/>);fireEvent.click(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}));
 expect(screen.queryByText('Episode accounting details')).toBeNull();v.rerender(<RechargePowerView report={r} advanced/>);
 expect(screen.getByText('Episode accounting details')).toBeTruthy();expect(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}).getAttribute('aria-pressed')).toBe('true');
 v.rerender(<RechargePowerView report={r}/>);expect(screen.queryByText('Episode accounting details')).toBeNull();expect(screen.getByTestId('recharge-episode-highlight')).toBeTruthy();
});
it('updates across episodes and clears budget on a replacement report',()=>{
 const r=may(),v=render(<RechargePowerView report={r}/>);fireEvent.click(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}));
 const first=screen.getByRole('region',{name:'Selected episode energy budget'}).textContent;
 fireEvent.click(screen.getByRole('button',{name:'Highlight episode 2 on battery chart'}));expect(screen.getByRole('region',{name:'Selected episode energy budget'}).textContent).not.toBe(first);
 v.rerender(<RechargePowerView report={may()}/>);expect(screen.queryByRole('region',{name:'Selected episode energy budget'})).toBeNull();
});
it('keeps censored history and zero-unmet caveats explicit on a synthetic trace',()=>{
 const start=Date.parse('2027-05-14T00:00:00Z'),settings={...DEFAULT_ENGINEERING,days:1,stepMinutes:60,batteryKWh:2,initialSoc:.5,chargeEfficiency:1,dischargeEfficiency:1};
 const generation=Array(24).fill(1),report={schema:'lunar-engineering-1',model:'1.7-preview',start,settings,timeGrid:studyTimeGrid(start,1,60),result:{generation,loadKW:1,power:simulatePower(generation,1,1,settings)}};
 render(<EpisodeBudgetEvidence budget={rechargeEpisodeBudget(report,0)} episodeIndex={0}/>);
 expect(screen.getByText(/earlier charge history is unknown/)).toBeTruthy();expect(screen.getByText(/later recharge history is unknown/)).toBeTruthy();expect(screen.getByText(/does not establish mission feasibility/)).toBeTruthy();
});
it('does not round tiny nonzero energy or signed residual values to zero',()=>{
 expect(budgetEnergy(.000001)).toBe('1.000e-6 kWh');expect(budgetEnergy(-1e-12)).toBe('-1.000e-12 kWh');expect(budgetEnergy(0)).toBe('0.00 kWh');
});
