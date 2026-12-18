import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {DEFAULT_ENGINEERING,simulatePower} from './engineering';
import {studyTimeGrid} from './studyTime';
import {rechargeEpisodeBudget} from './rechargeEpisodeBudget';
import {rechargeReport} from './rechargeReport';
function report(g=[0,1.5,0,2.5],settings={},load=1){
 const s={...DEFAULT_ENGINEERING,days:1,stepMinutes:60,batteryKWh:2,initialSoc:1,chargeEfficiency:1,dischargeEfficiency:1,...settings};
 const generation=[...g,...Array(24-g.length).fill(load)],start=Date.parse('2027-05-14T00:00:00Z');
 return {schema:'lunar-engineering-1',model:'1.7-preview',start,settings:s,timeGrid:studyTimeGrid(start,1,60),result:{generation,loadKW:load,power:simulatePower(generation,load,1,s)}};
}
function computed(r:unknown,i=0){const e=rechargeEpisodeBudget(r,i);if(e.status!=='computed')throw Error(e.reason);return e}
it('accounts for the analytical partial-recovery cycle with intervals [0,4) and SOC boundaries [0,4]',()=>{
 const r=report(),before=JSON.stringify(r),b=computed(r);
 expect(b.interval).toMatchObject({startIndex:0,endExclusiveIndex:4,count:4,stepHours:1});expect(b.states).toEqual({initialIndex:0,finalIndex:4});
 expect(b.energy).toEqual({deliveredSolarKWh:4,demandKWh:4,unmetKWh:0,servedDemandKWh:4,initialStoredKWh:2,finalStoredKWh:2,storageChangeKWh:0,solarMinusServedAndStorageKWh:0});
 expect(b.endUtc).toBe('2027-05-14T04:00:00.000Z');expect(JSON.stringify(r)).toBe(before);expect(JSON.parse(JSON.stringify(b))).toEqual(b);
});
it('keeps separate cycles separate and does not include the next interval endpoint',()=>{
 const r=report([0,2,0,2]);for(const i of [0,1]){const b=computed(r,i);expect(b.energy.deliveredSolarKWh).toBe(2);expect(b.energy.demandKWh).toBe(2);expect(b.interval).toMatchObject({startIndex:i*2,endExclusiveIndex:i*2+2});}
});
it('retains lossy storage change and combined residual without assigning global loss components',()=>{
 const r=report([0,3],{batteryKWh:4,chargeEfficiency:.8,dischargeEfficiency:.5}),b=computed(r);
 expect(b.rightCensored).toBe(true);expect(b.energy.storageChangeKWh).toBeCloseTo(-.4,12);expect(b.energy.solarMinusServedAndStorageKWh).toBeCloseTo(1.4,12);
 expect(b.energy.solarMinusServedAndStorageKWh).toBeCloseTo(r.result.power.chargeLossKWh+r.result.power.dischargeLossKWh+r.result.power.curtailedKWh,12);
 expect(b.energy).not.toHaveProperty('chargeLossKWh');
});
it('separates curtailed excess and unmet demand from boundary storage change',()=>{
 const curtailed=computed(report([0,1.5,0,10]));expect(curtailed.energy.solarMinusServedAndStorageKWh).toBe(7.5);
 const b=computed(report(Array(24).fill(0),{initialSoc:.5}));expect(b.leftCensored&&b.rightCensored).toBe(true);
 expect(b.energy).toMatchObject({deliveredSolarKWh:0,demandKWh:24,unmetKWh:23,servedDemandKWh:1,storageChangeKWh:-1});
 expect(b.states.finalIndex).toBe(24);
});
it('uses recorded total load including facility additions, not the base-demand setting',()=>{
 const b=computed(report(Array(24).fill(0),{initialSoc:.5,loadKW:1},2));expect(b.totalRecordedLoadKW).toBe(2);expect(b.energy.demandKWh).toBe(48);expect(b.energy.unmetKWh).toBe(47);
});
it('rejects legacy inputs, invalid episode indices and missing or conflicting electrical declarations',()=>{
 for(const i of [-1,.5,NaN,99])expect(rechargeEpisodeBudget(report(),i).status).toBe('unavailable');
 for(const input of [null,{}, {...report(),model:'future'}, {...report(),timeGrid:null}])expect(rechargeEpisodeBudget(input,0).status).toBe('unavailable');
 for(const change of [(r:any)=>delete r.result.loadKW,(r:any)=>r.result.generation.pop(),(r:any)=>r.result.generation[0]=-1,(r:any)=>delete r.settings.chargeEfficiency,(r:any)=>r.settings.dischargeEfficiency=.8,(r:any)=>r.result.power.socKWh[1]+=.1,(r:any)=>r.result.power.unmetKW[1]=.1]){
  const r=report();change(r);expect(rechargeEpisodeBudget(r,0).status).toBe('unavailable');
 }
});
it('does not produce Infinity from finite but overflowing episode power totals',()=>{
 const r=report(Array(24).fill(1e308),{batteryKWh:1,initialSoc:.5},1e308);expect(rechargeEpisodeBudget(r,0)).toMatchObject({status:'unavailable',reason:'Derived episode energy overflows finite numerical representation'});
});
it('replays every retained cadence/window and accounts for every recorded recharge episode',()=>{
 const rows=[];
 for(const prefix of ['', 'alternate-window/'])for(const step of [5,10,20,60]){
  const r=JSON.parse(readFileSync(`../development/evidence/run14/${prefix}report-${step}min.json`,'utf8')),before=JSON.stringify(r),e=rechargeReport(r)!;
  if(e.status==='unavailable'||e.diagnostic.status!=='computed')throw Error('Fixture incompatible');
  const full=simulatePower(r.result.generation,r.result.loadKW,e.study.stepMs/3600000,r.settings);expect(full.socKWh).toEqual(r.result.power.socKWh);expect(full.unmetKW).toEqual(r.result.power.unmetKW);
  const budgets=e.diagnostic.episodes.map((_,i)=>computed(r,i));
  for(const [i,b] of budgets.entries()){
   expect(b.replay.status).toBe('exact-match');expect(b.energy.unmetKWh).toBeCloseTo(e.diagnostic.episodes[i].unmetKWh,9);
   const slice=simulatePower(r.result.generation.slice(b.interval.startIndex,b.interval.endExclusiveIndex),r.result.loadKW,b.interval.stepHours,{...r.settings,initialSoc:b.energy.initialStoredKWh/r.settings.batteryKWh});
   expect(slice.finalKWh).toBeCloseTo(b.energy.finalStoredKWh,9);expect(slice.unmetKWh).toBeCloseTo(b.energy.unmetKWh,9);
   expect(slice.chargeLossKWh+slice.dischargeLossKWh+slice.curtailedKWh).toBeCloseTo(b.energy.solarMinusServedAndStorageKWh,9);
  }
  expect(JSON.stringify(r)).toBe(before);rows.push({window:prefix||'original',stepMinutes:step,fullTraceReplay:'exact-match',budgets});
 }
 const may=rows.find(r=>r.window==='alternate-window/'&&r.stepMinutes===5)!.budgets[0];expect(may.interval.endExclusiveIndex).toBe(2519);expect(may.energy.unmetKWh).toBeCloseTo(44.084503498351296,9);
 if(process.env.LUNAR_EPISODE_BUDGET_EXPORT)writeFileSync(process.env.LUNAR_EPISODE_BUDGET_EXPORT,JSON.stringify({schema:'lunar-episode-budget-audit-1',source:'Eight retained actual Run14 worker reports; internal replay/accounting only',rows},null,2)+'\n');
});
