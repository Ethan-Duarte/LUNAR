import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {generationChartData} from './generationChartData';
import {studyTimeGrid} from './studyTime';
const report=(n=24)=>{const start=Date.parse('2027-05-14T00:00:00Z'),days=n/24;return {schema:'lunar-engineering-1',model:'1.7-preview',start,settings:{days,stepMinutes:60,loadKW:1},timeGrid:studyTimeGrid(start,days,60),result:{generation:Array(n).fill(2),loadKW:3}};};
it('uses total recorded facility demand, exact interval endpoints and zero values',()=>{
 const r=report();r.result.generation[0]=0;const before=JSON.stringify(r),d=generationChartData(r);
 expect(d.status).toBe('computed');if(d.status!=='computed')return;
 expect(d.loadKW).toBe(3);expect(d.bins[0]).toEqual({startIndex:0,endExclusiveIndex:1,minKW:0,maxKW:0});expect(d.bins.at(-1)?.endExclusiveIndex).toBe(24);
 expect(d.endExclusiveUtc).toBe('2027-05-15T00:00:00.000Z');expect(d.aggregated).toBe(false);expect(JSON.stringify(r)).toBe(before);
 r.result.generation.fill(0);r.result.loadKW=0;expect(generationChartData(r)).toMatchObject({status:'computed',maximumKW:0});
});
it('preserves every interval in contiguous extrema bins, with exact selected cuts',()=>{
 const r=report(1440);r.result.generation=Array.from({length:1440},(_,i)=>i%7);r.result.generation[5]=99;
 const d=generationChartData(r,{startStateIndex:5,endStateIndex:17});expect(d.status).toBe('computed');if(d.status!=='computed')return;
 expect(d.bins.length).toBeLessThanOrEqual(402);expect(d.maximumKW).toBe(99);expect(d.aggregated).toBe(true);
 let at=0;for(const b of d.bins){expect(b.startIndex).toBe(at);const slice=r.result.generation.slice(b.startIndex,b.endExclusiveIndex);expect(b.minKW).toBe(Math.min(...slice));expect(b.maxKW).toBe(Math.max(...slice));expect(b.startIndex<5&&b.endExclusiveIndex>5).toBe(false);expect(b.startIndex<17&&b.endExclusiveIndex>17).toBe(false);at=b.endExclusiveIndex;}
 expect(at).toBe(1440);expect(d.selected).toEqual({startIndex:5,endExclusiveIndex:17});
});
it('rejects missing, nonfinite, negative, wrong-schema or conflicting recorded inputs without fallback',()=>{
 const valid=report();for(const mutate of [(r:any)=>delete r.result.loadKW,(r:any)=>r.result.loadKW=NaN,(r:any)=>r.result.generation[0]=-1,(r:any)=>r.result.generation[0]=Infinity,(r:any)=>r.result.generation.pop(),(r:any)=>delete r.result.generation[0],(r:any)=>r.timeGrid.stepMs=1,(r:any)=>r.schema='legacy',(r:any)=>r.model='future',(r:any)=>r.start=Infinity]){const r=structuredClone(valid);mutate(r);expect(generationChartData(r).status).toBe('unavailable');}
});
it('ignores invalid selection without hiding valid recorded power',()=>{
 for(const selection of [{startStateIndex:-1,endStateIndex:3},{startStateIndex:2,endStateIndex:25},{startStateIndex:2,endStateIndex:2},{startStateIndex:1.5,endStateIndex:4}])expect(generationChartData(report(),selection)).toMatchObject({status:'computed',selected:null});
});
it('checks all saved May 5min interval extrema and exact first episode boundaries',()=>{
 const r=JSON.parse(readFileSync('../development/evidence/run14/alternate-window/report-5min.json','utf8')),d=generationChartData(r,{startStateIndex:0,endStateIndex:2519});
 expect(d.status).toBe('computed');if(d.status!=='computed')return;
 expect(d.grid.intervalCount).toBe(8640);expect(d.bins.some(b=>b.endExclusiveIndex===2519)).toBe(true);expect(d.loadKW).toBe(r.result.loadKW);
 for(const b of d.bins){const a=r.result.generation.slice(b.startIndex,b.endExclusiveIndex);expect(b.minKW).toBe(Math.min(...a));expect(b.maxKW).toBe(Math.max(...a));}
 if(process.env.LUNAR_GENERATION_CHART_EXPORT)writeFileSync(process.env.LUNAR_GENERATION_CHART_EXPORT,JSON.stringify({scope:'Recorded model chart adapter, not scientific or visual validation',...d},null,2)+'\n');
});
