import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {skylineView} from './skylineView';
import {prepareSkylineEvidence} from './skylineEvidence';
const load=()=>JSON.parse(readFileSync('../development/evidence/run42/partial-worker-report.json','utf8'));
it('binds a saved production receipt to the exact array/site/mast/grid',()=>{
 const r=load(),before=JSON.stringify(r),d=skylineView(r,'solar');expect(d.status).toBe('ready');if(d.status!=='ready')throw Error(d.reason);
 for(const i of [0,64,287])expect(d.view.sample(i).terrainVisibleDiscFraction).toBeCloseTo(d.profile.terrainSun[i],7);
 expect(JSON.stringify(r)).toBe(before);
});
it('rejects missing/legacy, mismatched site/height/time and malformed illumination',()=>{
 for(const mutate of [(r:any)=>delete r.profiles[1].skylineEvidence,(r:any)=>r.facilities[1].mast=3,(r:any)=>r.facilities[1].lon+=1,(r:any)=>r.start+=600000,(r:any)=>r.azimuthStepDeg=1,(r:any)=>r.timeGrid.lastSampleMs+=1,(r:any)=>r.profiles[1].sun.pop(),(r:any)=>r.profiles[1].terrainSun[0]=NaN]){
  const r=load();mutate(r);expect(skylineView(r,'solar').status).toBe('unavailable');
 }
 expect(skylineView(load(),'missing').status).toBe('unavailable');
});
it('copies external arrays once and retains exact sample bounds and azimuth wrapping',()=>{
 const r=load().profiles[1].skylineEvidence,d=prepareSkylineEvidence(r),s=d.sample(64);r.sunElevationDeg[64]=50;r.elevationDeg.fill(80);
 expect(d.sample(64)).toEqual(s);expect(d.horizonAt(-.1)).toBeCloseTo(d.horizonAt(359.9),10);
 for(const i of [-1,288,.1,NaN])expect(()=>d.sample(i)).toThrow();
});
