import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {heightComparison,clearanceLabel,type HeightReport} from './heightInspector';
const load=(h:number)=>JSON.parse(readFileSync(`../development/evidence/run38/height-${h}m-report.json`,'utf8')) as HeightReport;
it('recognizes the actual recorded solar-only height experiment without changing its inputs',()=>{
 const a=load(0),b=load(2),before=JSON.stringify([a,b]);expect(heightComparison(a,b,'solar')).toEqual({heightOnly:true,reasons:[]});expect(JSON.stringify([a,b])).toBe(before);
});
it.each(['timeGrid','modelAssumptions','ephemerisCoverage','provenance','terrainInputIdentity'] as const)('keeps missing %s evidence unknown rather than matching two missing declarations',key=>{
 const a=load(0),b=load(2);delete a[key];delete b[key];expect(heightComparison(a,b,'solar').heightOnly).toBe(false);
});
it('rejects coupled facility, electrical, cadence and terrain changes',()=>{
 const base=load(0);
 for(const mutate of [(r:HeightReport)=>r.facilities[0].mast++, (r:HeightReport)=>r.settings.efficiency/=2,(r:HeightReport)=>r.start+=60000,(r:HeightReport)=>(r.terrainInputIdentity as any).sha256='0'.repeat(64),(r:HeightReport)=>r.facilities[1].lat+=.001]){
  const current=load(2);mutate(current);expect(heightComparison(base,current,'solar').heightOnly).toBe(false);
 }
});
it('accepts metadata key reordering and rejects unchanged or missing arrays',()=>{
 const a=load(0),b=load(2);b.settings=Object.fromEntries(Object.entries(b.settings).reverse()) as any;expect(heightComparison(a,b,'solar').heightOnly).toBe(true);
 expect(heightComparison(a,a,'solar').heightOnly).toBe(false);expect(heightComparison(a,b,'unknown').heightOnly).toBe(false);
});
it('does not turn local or unknown geometry into measured zero clearance',()=>{
 const edge={a:'a',b:'b',km:0,status:'clear' as const,minClearanceM:null,pathKind:'coincident' as const};
 expect(clearanceLabel(edge)).toBe('Local connection; no interior clearance samples');expect(clearanceLabel({...edge,pathKind:undefined,status:'unknown'})).toBe('Clearance unavailable');
 expect(clearanceLabel({...edge,pathKind:undefined,status:'blocked',minClearanceM:-6e-11})).toContain('-6.00e-11');
});
