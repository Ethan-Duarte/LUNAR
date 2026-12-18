import {it,expect} from 'vitest';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {nearFieldDiagnosticHorizon} from './nearFieldAudit';
import {computeHorizon} from '../lib/horizon';
import {computeSeries} from '../lib/windows';
import {sourceHeight} from '../lib/terrain';
import {upVector} from '../lib/geo';
import {readEphem,readPolarTerrain,readCurrentGlobalDem,readPatch,readPatchIndex} from '../lib/testData';
import {illuminationMetrics} from './illuminationMetrics';
import {terrainInputIdentity} from './terrainIdentity';
const enabled=process.env.LUNAR_NEAR_FIELD==='1';
it.skipIf(!enabled)('isolates near-field sampling with fixed current prepared terrain and same May window',async()=>{
 const index=readPatchIndex()!,crest=index.patches.find(p=>p.kind==='crest20')!;
 const source={terrains:[readPatch(index,crest.id),readPolarTerrain()],global:readCurrentGlobalDem()},ephem=readEphem();
 const lat=-89.4399,lon=222.8524,ground=sourceHeight(source,...upVector(lat,lon));
 const start=Date.parse('2027-05-14T00:00:00Z'),step=10*60000,count=4320,end=start+(count-1)*step;
 const out=resolve(process.env.LUNAR_NEAR_FIELD_OUT??'../development/evidence/run39');mkdirSync(out,{recursive:true});
 const identity=await terrainInputIdentity(source);const rows:any[]=[];
 const prior=JSON.parse(readFileSync(resolve('../development/evidence/run38/height-summary.json'),'utf8'));
 expect(identity).toEqual(prior.terrainInputIdentity);
 for(const heightM of [0,.5,1,2]){
  const native=computeHorizon(source,lat,lon,{observerHeightM:heightM,azStepDeg:.5,maxRangeKm:300});
  for(const minimumDistanceM of [5,10,20,40]){
   const h=nearFieldDiagnosticHorizon(source,lat,lon,{observerHeightM:heightM,azStepDeg:.5,maxRangeKm:300,minimumDistanceM});
   if(minimumDistanceM===20)expect(h).toEqual(native);
   for(let i=0;i<h.elevDeg.length;i++)if(minimumDistanceM<20)expect(h.elevDeg[i]).toBeGreaterThanOrEqual(native.elevDeg[i]);else if(minimumDistanceM>20)expect(h.elevDeg[i]).toBeLessThanOrEqual(native.elevDeg[i]);
   const s=computeSeries(ephem,h,ground,start,end,step);expect(s.count).toBe(count);
   const terrain=illuminationMetrics(s.terrainSunFrac!,new Float64Array(count).fill(step));
   if(minimumDistanceM===20&&(heightM===0||heightM===2))expect(terrain).toEqual(prior.rows.find((r:any)=>r.heightM===heightM).terrain);
   const atNearest=Array.from(h.distKm).filter(v=>Math.abs(v*1000-minimumDistanceM)<.001).length;
   rows.push({heightM,minimumDistanceM,terrain,horizonMinDeg:Math.min(...h.elevDeg),horizonMaxDeg:Math.max(...h.elevDeg),bearingsBlockedAtNearestRay:atNearest,bearings:h.elevDeg.length});
   writeFileSync(resolve(out,`h${heightM}-ray${minimumDistanceM}.json`),JSON.stringify({heightM,minimumDistanceM,elevDeg:Array.from(h.elevDeg),distanceKm:Array.from(h.distKm),terrainSun:Array.from(s.terrainSunFrac!)},null,2)+'\n');
  }
 }
 const summary={schema:'lunar-near-field-audit-1',site:{lat,lon,groundHeightM:ground},startUtc:new Date(start).toISOString(),endExclusiveUtc:new Date(end+step).toISOString(),stepMinutes:10,intervalCount:count,terrainInputIdentity:identity,rows,
 controls:'Only observer height and diagnostic nearest-ray policy varied.20m exactly production;5/10m add subpixel rays;40m omits first20m ray. Farther native distances unchanged.',
 limitations:['Diagnostic module is not independently validated terrain geometry.','Extra samples interpolate the same20m grid and do not create new topographic detail.','Prepared terrain native source/frame and uncertainty remain unresolved.','Single site/window/cadence; no phase or solar-disc quadrature convergence proof.','No power or communications rerun. No production physical model changed.']};
 writeFileSync(resolve(out,'near-field-summary.json'),JSON.stringify(summary,null,2)+'\n');
 console.log('NEAR_FIELD',JSON.stringify(rows));
},180000);
