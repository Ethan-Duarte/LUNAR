// @vitest-environment happy-dom
import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {readFileSync} from 'node:fs';
import {RechargePowerView} from './RechargePowerView';
import {episodeBudgetReceipt} from './episodeBudgetReceipt';
import * as science from './science';
import {useStore} from '../store';
const may=()=>JSON.parse(readFileSync('../development/evidence/run14/alternate-window/report-5min.json','utf8'));
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();vi.useRealTimers();});
it('downloads actual JSON Blob and correct filename for each selection, without viewing-state changes',async()=>{
 vi.useFakeTimers();const blobs:Blob[]=[],anchors:{name:string;href:string}[]=[];
 vi.spyOn(URL,'createObjectURL').mockImplementation(blob=>{blobs.push(blob as Blob);return 'blob:lunar-test';});
 const revoke=vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>{});
 vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(this:HTMLAnchorElement){anchors.push({name:this.download,href:this.href});});
 const r=may(),before=JSON.stringify(r),state=useStore.getState(),v=render(<RechargePowerView report={r}/>);
 expect(screen.queryByText('Download selected episode accounting ↓')).toBeNull();
 for(const index of [0,1]){
  fireEvent.click(screen.getByRole('button',{name:`Highlight episode ${index+1} on battery chart`}));
  fireEvent.click(screen.getByText('Download selected episode accounting ↓'));
  expect(blobs[index].type).toBe('application/json');expect(JSON.parse(await blobs[index].text())).toEqual(episodeBudgetReceipt(r,index));
  expect(anchors[index]).toEqual({name:`lunar-episode-${index+1}-accounting.json`,href:'blob:lunar-test'});
 }
 expect(useStore.getState()).toBe(state);expect(JSON.stringify(r)).toBe(before);
 expect(revoke).not.toHaveBeenCalled();vi.advanceTimersByTime(1000);expect(revoke).toHaveBeenCalledTimes(2);
 fireEvent.click(screen.getByText('Clear recharge highlight'));expect(screen.queryByText('Download selected episode accounting ↓')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}));
 v.rerender(<RechargePowerView report={may()}/>);expect(screen.queryByText('Download selected episode accounting ↓')).toBeNull();
});
it('exports explicit unavailable accounting in Basic and Advanced with no fabricated values',()=>{
 const r=may();delete r.result.loadKW;const save=vi.spyOn(science,'exportFile').mockImplementation(()=>{}),v=render(<RechargePowerView report={r}/>);
 fireEvent.click(screen.getByRole('button',{name:'Highlight episode 1 on battery chart'}));
 fireEvent.click(screen.getByText('Download selected episode accounting ↓'));const first=JSON.parse(save.mock.calls[0][1]);
 expect(first.budget.status).toBe('unavailable');expect(first.budget.reason).toContain('total load');expect(first.budget).not.toHaveProperty('energy');expect(screen.getByTestId('recharge-episode-highlight')).toBeTruthy();
 v.rerender(<RechargePowerView report={r} advanced/>);fireEvent.click(screen.getByText('Download selected episode accounting ↓'));
 expect(JSON.parse(save.mock.calls[1][1])).toEqual(first);
});
