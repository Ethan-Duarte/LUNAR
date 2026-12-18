// Optional paired-height experiment through the actual production planner.
import {it,expect,vi} from 'vitest';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {readEphem,readPolarTerrain,readCurrentGlobalDem,readPatch,readPatchIndex} from '../lib/testData';
import {DEFAULT_ENGINEERING} from './engineering';
import type {PlannerRequest} from './planner.worker';
const enabled=process.env.LUNAR_HEIGHT_AUDIT==='1';
async function execute(request:PlannerRequest){
 let result:any;
 const target={onmessage:null as ((e:any)=>Promise<void>)|null,postMessage:(j:any)=>{if(j.done||j.error)result=j}};
 vi.stubGlobal('self',target);vi.resetModules();
 try {await import('./planner.worker');await target.onmessage!({data:request});return result}
 finally {vi.unstubAllGlobals()}
}
it.skipIf(!enabled)('compares 0m and 2m with a common terrain, epoch, cadence and power model',async()=>{
 const idx=readPatchIndex()!,crest=idx.patches.find(p=>p.kind==='crest20')!;
 const source={terrains:[readPatch(idx,crest.id),readPolarTerrain()],global:readCurrentGlobalDem()},ephem=readEphem();
 const request:PlannerRequest={kind:'evaluate',facilities:[
  {id:'hab',name:'Habitat',role:'habitat',lat:-89.4399,lon:222.8524,mast:2,fixed:true},
  {id:'solar',name:'Solar',role:'power',lat:-89.4399,lon:222.8524,mast:0,areaM2:20,fixed:false}],
  source,ephem,start:Date.parse('2027-05-14T00:00:00Z'),settings:{...DEFAULT_ENGINEERING,days:30,stepMinutes:10,requireEarth:false,maxSlopeDeg:90},radiusKm:.2,earthMaskDeg:0,maxTowerM:20};
 const out=resolve(process.env.LUNAR_HEIGHT_OUT??'../development/evidence/run38');mkdirSync(out,{recursive:true});
 const reports:any[]=[],rows:any[]=[];
 for(const heightM of [0,2]){
  const q={...request,facilities:request.facilities.map(f=>f.role==='power'?{...f,mast:heightM}:f)};
  const answer=await execute(q);expect(answer.error).toBeUndefined();const r=answer.report;
  expect(r.profiles).toHaveLength(2);expect(r.timeGrid.intervalCount).toBe(4320);
  expect(r.facilities.find((f:any)=>f.role==='power').mast).toBe(heightM);
  expect(r.facilities.find((f:any)=>f.role==='habitat').mast).toBe(2);
  expect(r.result.electricalConnected).toBe(true);
  const p=r.profiles.find((p:any)=>p.id==='solar'),m=p.illumination;
  expect(m.terrain.durationHours).toBe(720);expect(m.effective.sampleCount).toBe(4320);
  expect(m.terrain.anySunTimeFraction).toBeGreaterThanOrEqual(m.terrain.meanVisibleDiscFraction);
  // Check exported summaries independently from the raw worker profile.
  const mean=p.terrainSun.reduce((a:number,b:number)=>a+b,0)/p.terrainSun.length;
  const count=p.terrainSun.filter((v:number)=>v>1e-12).length/p.terrainSun.length;
  expect(m.terrain.meanVisibleDiscFraction).toBeCloseTo(mean,12);
  expect(m.terrain.anySunTimeFraction).toBeCloseTo(count,12);
  reports.push(r);rows.push({heightM,terrain:m.terrain,effective:m.effective,
   generatedKWh:r.result.power.generatedKWh,unmetKWh:r.result.power.unmetKWh,
   minSoc:r.result.power.minSoc,contactShare:r.result.contactShare});
  writeFileSync(resolve(out,`height-${heightM}m-report.json`),JSON.stringify(r,null,2)+'\n');
 }
 expect(reports[0].terrainInputIdentity).toEqual(reports[1].terrainInputIdentity);
 expect(reports[0].timeGrid).toEqual(reports[1].timeGrid);expect(reports[0].settings).toEqual(reports[1].settings);
 expect(reports[0].modelAssumptions).toEqual(reports[1].modelAssumptions);
 expect(reports[0].ephemerisCoverage).toEqual(reports[1].ephemerisCoverage);
 const a=rows[0],b=rows[1];
 const summary={schema:'lunar-paired-height-1',site:{lat:-89.4399,lon:222.8524},
  startUtc:new Date(request.start).toISOString(),endExclusiveUtc:new Date(request.start+30*864e5).toISOString(),
  onlyControlChange:'Solar-array mast height only, 0m to 2m. Co-located habitat remains at2m; both electrical links must be clear.',
  stepMinutes:10,controlsMatch:true,terrainInputIdentity:reports[0].terrainInputIdentity,rows,
  delta:{meanTerrainDiscPercentagePoints:100*(b.terrain.meanVisibleDiscFraction-a.terrain.meanVisibleDiscFraction),
   anyTerrainSunTimePercentagePoints:100*(b.terrain.anySunTimeFraction-a.terrain.anySunTimeFraction),
   longestSampledTerrainDarkHours:b.terrain.longestSampledDarkHours-a.terrain.longestSampledDarkHours,
   generatedKWh:b.generatedKWh-a.generatedKWh},
  limitations:['One site/window and current shipped prepared inputs, not independent scientific validation.',
   'Left-constant 10min samples with 1e-12 numerical visibility epsilon, no event refinement.',
   'Recorded sky vectors use height in parallax; height changes cannot be claimed strictly monotonic for all effective/eclipse geometry.',
   'Mean visible disc and any-Sun duration are separate from electrical generation and useful energy.',
   'Longest boundary-touching darkness is observed and censored, not a complete physical event duration.',
   'Unresolved Earth-map agreement, terrain provenance, strict projection and observer-frame uncertainties retained.',
   'No claim of reproducing published Connecting Ridge values or study window.']};
 writeFileSync(resolve(out,'height-summary.json'),JSON.stringify(summary,null,2)+'\n');
 console.log('HEIGHT_SUMMARY',JSON.stringify(summary));
},180000);
