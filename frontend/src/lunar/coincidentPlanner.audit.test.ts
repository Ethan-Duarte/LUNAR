// Optional exact replay of the previously retained co-located pilot.
import {it,expect,vi} from 'vitest';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {readEphem,readPatchIndex,readPatch,readPolarTerrain,readCurrentGlobalDem} from '../lib/testData';
import type {PlannerRequest} from './planner.worker';
const enabled=process.env.LUNAR_COINCIDENT_AUDIT==='1';
async function execute(request:PlannerRequest){
 let result:any;
 const target={onmessage:null as ((e:any)=>Promise<void>)|null,postMessage:(j:any)=>{if(j.done||j.error)result=j}};
 vi.stubGlobal('self',target);vi.resetModules();
 try{await import('./planner.worker');await target.onmessage!({data:request});return result}
 finally{vi.unstubAllGlobals()}
}
it.skipIf(!enabled)('replays the shipped-data 0m/0m and 2m/2m pilot without changing sky/illumination profiles',async()=>{
 const idx=readPatchIndex()!,crest=idx.patches.find(p=>p.kind==='crest20')!;
 const source={terrains:[readPatch(idx,crest.id),readPolarTerrain()],global:readCurrentGlobalDem()},ephem=readEphem();
 const previous=resolve('../development/evidence/run38/pilot-both-heights'),out=resolve('../development/evidence/run40');mkdirSync(out,{recursive:true});
 const rows=[];
 for(const heightM of [0,2]){
  const old=JSON.parse(readFileSync(resolve(previous,`height-${heightM}m-report.json`),'utf8'));
  const request:PlannerRequest={kind:'evaluate',facilities:old.facilities,settings:old.settings,start:old.start,source,ephem,radiusKm:.2,earthMaskDeg:old.criteria.earthMaskDeg,maxTowerM:20};
  const answer=await execute(request);expect(answer.error).toBeUndefined();const r=answer.report;
  expect(r.terrainInputIdentity).toEqual(old.terrainInputIdentity);expect(r.timeGrid).toEqual(old.timeGrid);expect(r.settings).toEqual(old.settings);expect(r.facilities).toEqual(old.facilities);
  expect(r.modelAssumptions).toEqual(old.modelAssumptions);
  expect(r.profiles.map(({skylineEvidence,...profile}:any)=>profile)).toEqual(old.profiles);
  expect(r.result.electricalConnected).toBe(true);expect(r.links[0]).toMatchObject({status:'clear',pathKind:'coincident',samples:0,minClearanceM:null,km:0});
  const power=r.result.power,dt=r.settings.stepMinutes/60;
  const array=r.facilities.find((f:any)=>f.role==='power'),profile=r.profiles.find((p:any)=>p.id===array.id);
  const independentlyGenerated=profile.sun.reduce((sum:number,fraction:number,i:number)=>sum+fraction*(array.areaM2??r.settings.areaM2)*r.settings.solarFlux*r.settings.efficiency*r.settings.derate/1000*(r.settings.panelMode==='horizontal'?Math.max(0,Math.sin(profile.sunEl[i]*Math.PI/180)):1)/(profile.sunDistanceAU?.[i]??1)**2*dt,0);
  expect(power.generatedKWh).toBeCloseTo(independentlyGenerated,7);
  expect(power.generatedKWh+power.initialKWh).toBeCloseTo(power.loadKWh-power.unmetKWh+power.finalKWh+power.chargeLossKWh+power.dischargeLossKWh+power.curtailedKWh,7);
  expect(power.generatedKWh).toBeGreaterThan(0);
  if(heightM===0){expect(old.links[0].status).toBe('blocked');expect(old.result.power.generatedKWh).toBe(0)}
  else expect(power).toEqual(old.result.power);
  rows.push({heightM,terrainHash:r.terrainInputIdentity.sha256,profileEquality:true,oldLink:old.links[0],newLink:r.links[0],oldPower:old.result.power,newPower:power,independentlyGeneratedKWh:independentlyGenerated});
  writeFileSync(resolve(out,`coincident-${heightM}m-report.json`),JSON.stringify(r,null,2)+'\n');
 }
 writeFileSync(resolve(out,'coincident-replay.json'),JSON.stringify({schema:'lunar-coincident-replay-1',startUtc:'2026-11-14T00:00:00Z',endExclusiveUtc:'2026-12-14T00:00:00Z',rows,scope:'Exact shipped-input pilot replay; geometry policy changes, illumination arrays unchanged; not validated cable routing or RF.'},null,2)+'\n');
},180000);
