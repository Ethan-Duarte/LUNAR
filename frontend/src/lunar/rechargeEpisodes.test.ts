import {it,expect} from 'vitest';
import {simulatePower} from './engineering';
import {rechargeEpisodes} from './rechargeEpisodes';
const settings={batteryKWh:2,initialSoc:1,chargeEfficiency:1,dischargeEfficiency:1};
function analyze(g:number[],s=settings){const p=simulatePower(g,1,1,s);return {p,d:rechargeEpisodes({socKWh:p.socKWh,unmetKW:p.unmetKW,capacityKWh:s.batteryKWh,stepHours:1})}}
it('distinguishes equal total generation and equal dark runs with different recharge ordering',()=>{
 const a=analyze([0,1.5,0,2.5]),b=analyze([0,2,0,2]);
 expect(a.p.generatedKWh).toBe(4);expect(b.p.generatedKWh).toBe(4);
 expect(a.p.socKWh).toEqual([2,1,1.5,.5,2]);expect(b.p.socKWh).toEqual([2,1,2,1,2]);
 expect(a.d.episodes).toHaveLength(1);expect(b.d.episodes).toHaveLength(2);
 expect(a.d.episodes[0]).toMatchObject({observedSpanHours:4,maxObservedDeficitKWh:1.5,partialRecoverySegmentCount:1,unmetKWh:0,leftCensored:false,rightCensored:false});
 expect(b.d.episodes.every(e=>e.observedSpanHours===2&&e.maxObservedDeficitKWh===1)).toBe(true);
});
it('records energy not served separately from a deficit capped at capacity',()=>{
 const {p,d}=analyze([0,1.5,0,2.5],{...settings,batteryKWh:1});
 expect(p.unmetKWh).toBe(.5);expect(d.totalUnmetKWh).toBe(.5);expect(d.episodes[0]).toMatchObject({maxObservedDeficitKWh:1,unmetKWh:.5});
});
it('uses actual lossy SOC and marks recharge still incomplete at the boundary',()=>{
 const s={batteryKWh:4,initialSoc:1,chargeEfficiency:.8,dischargeEfficiency:.5}, {p,d}=analyze([0,3],s);
 expect(p.socKWh).toEqual([4,2,3.6]);expect(d.episodes[0]).toMatchObject({maxObservedDeficitKWh:2,minimumStoredKWh:2,rightCensored:true,partialRecoverySegmentCount:1});
 expect(p.generatedKWh+p.initialKWh).toBeCloseTo(p.loadKWh-p.unmetKWh+p.finalKWh+p.chargeLossKWh+p.dischargeLossKWh+p.curtailedKWh,12);
});
it('keeps initially partial and final open episodes explicitly censored',()=>{
 const d=rechargeEpisodes({socKWh:[1,.5,1.5],unmetKW:[0,0],capacityKWh:2,stepHours:.5});
 expect(d.episodes[0]).toMatchObject({startStateIndex:0,endStateIndex:2,observedSpanHours:1,leftCensored:true,rightCensored:true});
 expect(rechargeEpisodes({socKWh:[1,2],unmetKW:[0],capacityKWh:2,stepHours:1}).episodes[0]).toMatchObject({leftCensored:true,rightCensored:false});
 expect(rechargeEpisodes({socKWh:[1],unmetKW:[],capacityKWh:2,stepHours:1}).episodes[0]).toMatchObject({observedSpanHours:0,leftCensored:true,rightCensored:true});
});
it('handles full, empty and zero-capacity traces without implying feasibility',()=>{
 expect(rechargeEpisodes({socKWh:[2,2,2],unmetKW:[0,0],capacityKWh:2,stepHours:1}).episodes).toEqual([]);
 const z=rechargeEpisodes({socKWh:[0,0],unmetKW:[1],capacityKWh:0,stepHours:1});expect(z.status).toBe('not-applicable');expect(z.totalUnmetKWh).toBe(1);
 expect(rechargeEpisodes({socKWh:[0,0],unmetKW:[1],capacityKWh:2,stepHours:1}).episodes[0]).toMatchObject({maxObservedDeficitKWh:2,unmetKWh:1});
});
it('exports tolerance explicitly, preserves input and rejects invalid traces',()=>{
 const input={socKWh:[2,2-1e-10],unmetKW:[0],capacityKWh:2,stepHours:1},before=JSON.stringify(input);
 expect(rechargeEpisodes(input).episodes).toEqual([]);expect(rechargeEpisodes({...input,fullToleranceKWh:0}).episodes).toHaveLength(1);expect(JSON.stringify(input)).toBe(before);
 for(const bad of [{socKWh:[]},{socKWh:[2,NaN]},{socKWh:[2,3]},{unmetKW:[-1]},{stepHours:0},{capacityKWh:-1},{fullToleranceKWh:2},{unmetKW:[Number.MAX_VALUE],stepHours:2}])expect(()=>rechargeEpisodes({...input,...bad})).toThrow();
});
