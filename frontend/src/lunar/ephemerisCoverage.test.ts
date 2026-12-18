import {it,expect} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {ephemerisCoverage} from './ephemerisCoverage';
const DAY=86400000;
function computed(value:unknown){const r=ephemerisCoverage(value);if(r.status!=='computed-from-metadata')throw Error(r.reason);return r}
it('uses count minus one for inclusive raw endpoints and keeps existing viewer margins',()=>{
 const t={t0Ms:0,stepS:86400,count:101};const r=computed(t);
 expect(r.rawTable).toMatchObject({startMs:0,endMs:100*DAY,endpoints:'inclusive'});
 expect(r.viewerClock.interval).toMatchObject({startMs:3*DAY,endMs:39*DAY});
 expect(r.viewerMarginsMs).toEqual({afterRawStart:3*DAY,beforeRawEnd:61*DAY});
 expect(JSON.parse(JSON.stringify(r))).toEqual(r);expect(t).toEqual({t0Ms:0,stepS:86400,count:101});
});
it('reports empty viewer coverage for a valid short table rather than reversing its dates',()=>{
 for(const count of [2,64]){const r=computed({t0Ms:0,stepS:86400,count});expect(r.viewerClock.status).toBe('empty');expect(r.viewerClock.interval).toBeNull();expect(r.rawTable.endMs).toBe((count-1)*DAY)}
 const point=computed({t0Ms:0,stepS:86400,count:65});expect(point.viewerClock.interval).toMatchObject({startMs:3*DAY,endMs:3*DAY});
});
it('keeps absent, nonnumeric, nonfinite and nonintegral timing metadata unavailable',()=>{
 for(const t of [null,undefined,[],{}, {t0Ms:'0',stepS:1,count:2},{t0Ms:0,stepS:0,count:2},{t0Ms:0,stepS:Infinity,count:2},{t0Ms:NaN,stepS:1,count:2},{t0Ms:0,stepS:1,count:1},{t0Ms:0,stepS:1,count:2.5},{t0Ms:0,stepS:1,count:2**53}])expect(ephemerisCoverage(t).status).toBe('unavailable');
});
it('rejects overflow and spans below floating-point representability without throwing',()=>{
 for(const t of [{t0Ms:8.64e15,stepS:1,count:2},{t0Ms:0,stepS:Number.MAX_VALUE,count:2},{t0Ms:1e15,stepS:1e-20,count:2}])expect(ephemerisCoverage(t).status).toBe('unavailable');
});
it('does not turn a timing receipt into vector or kernel validation',()=>{
 const r=computed({t0Ms:0,stepS:86400,count:101,data:[],kernels:[]});
 expect(r.scope).toContain('no vector, kernel coverage or scientific validation');
 expect(r.limits).toContain('Neither interval establishes availability of the original SPICE kernels');
});
it('records the shipped metadata dates separately from the conservative viewer dates',()=>{
 const m=JSON.parse(readFileSync('public/data/ephem/ephem.json','utf8'));
 const r=computed({t0Ms:Date.parse(m.t0_utc),stepS:m.step_s,count:m.count});
 expect(r.rawTable.startUtc).toBe('2024-01-01T00:00:00.000Z');expect(r.rawTable.endUtc).toBe('2036-01-01T00:00:00.000Z');
 expect(r.viewerClock.interval?.startUtc).toBe('2024-01-04T00:00:00.000Z');expect(r.viewerClock.interval?.endUtc).toBe('2035-11-01T00:00:00.000Z');
 if(process.env.LUNAR_COVERAGE_EXPORT)writeFileSync(process.env.LUNAR_COVERAGE_EXPORT,JSON.stringify(r,null,2)+'\n');
});
