import {it,expect} from 'vitest';
import {recordSkyline,inspectSkylineSample} from './skylineEvidence';
import {studyTimeGrid} from './studyTime';
import {discVisibleFraction,type Horizon} from '../lib/horizon';
const grid=()=>studyTimeGrid(Date.parse('2027-05-14T00:00:00Z'),1,60);
const horizon=():Horizon=>({lat:-89,lon:20,observerHeightM:2,azStepDeg:90,elevDeg:new Float32Array(4),distKm:new Float32Array([.02,.02,.02,0])});
const sun=(el=0)=>({az:new Array(24).fill(0),el:new Array(24).fill(el),radius:new Array(24).fill(.25)});
it('replays fully visible, hidden and half-disc flat-skyline samples',()=>{
 for(const [el,target] of [[1,1],[-1,0],[0,.5]])expect(inspectSkylineSample(recordSkyline(horizon(),100,grid(),sun(el)),0).terrainVisibleDiscFraction).toBeCloseTo(target,12);
});
it('keeps azimuth seam interpolation and whole-disc ridge geometry',()=>{
 const h=horizon();h.azStepDeg=.1;h.elevDeg=new Float32Array(3600);h.distKm=new Float32Array(3600).fill(.02);h.elevDeg[1]=2;
 const receipt=recordSkyline(h,0,grid(),sun(.1)),result=inspectSkylineSample(receipt,0);
 expect(result.centreSkylineElevationDeg).toBe(0);expect(result.terrainVisibleDiscFraction).toBe(discVisibleFraction(h,0,.1,.25));const flat=horizon();expect(result.terrainVisibleDiscFraction).toBeLessThan(discVisibleFraction(flat,0,.1,.25));
 const wrapped=sun(.1);wrapped.az.fill(360);expect(inspectSkylineSample(recordSkyline(h,0,grid(),wrapped),0).terrainVisibleDiscFraction).toBeCloseTo(result.terrainVisibleDiscFraction,12);
});
it('serializes finite arrays with site, mast, ground, exact sample UTC and fallback meaning',()=>{
 const r=JSON.parse(JSON.stringify(recordSkyline(horizon(),123,grid(),sun())));expect(r.site).toEqual({lat:-89,lon:20,observerHeightM:2,groundHeightM:123});expect(r.rangeKm[3]).toBe(0);expect(r.angleConvention).toContain('east=90');expect(r.rangeZeroMeaning).toContain('fallback');expect(inspectSkylineSample(r,23).timeMs).toBe(grid().endExclusiveMs-3600000);
});
it('snapshots arrays rather than retaining mutable source references',()=>{
 const h=horizon(),s=sun(),g=grid(),r=recordSkyline(h,0,g,s);h.elevDeg[0]=80;s.el[0]=80;g.startMs=0;expect(r.elevationDeg[0]).toBe(0);expect(r.sunElevationDeg[0]).toBe(0);expect(r.timeGrid.startMs).not.toBe(0);
});
it('rejects nonfinite, incomplete, negative-range and mismatched recordings',()=>{
 for(const change of [(h:Horizon)=>h.elevDeg[0]=NaN,(h:Horizon)=>h.distKm[0]=-1,(h:Horizon)=>h.azStepDeg=80]){const h=horizon();change(h);expect(()=>recordSkyline(h,0,grid(),sun())).toThrow()}
 expect(()=>recordSkyline(horizon(),0,{...grid(),batteryStateCount:0},sun())).toThrow();
 const s=sun();s.radius.pop();expect(()=>recordSkyline(horizon(),0,grid(),s)).toThrow();
});
it('rejects out-of-grid inspection and unsupported receipts',()=>{
 const r=recordSkyline(horizon(),0,grid(),sun());expect(()=>inspectSkylineSample({...r,elevationDeg:[null,0,0,0]} as any,0)).toThrow();for(const i of [-1,24,.1,NaN])expect(()=>inspectSkylineSample(r,i)).toThrow();expect(()=>inspectSkylineSample({...r,schema:'future'} as any,0)).toThrow();
});
