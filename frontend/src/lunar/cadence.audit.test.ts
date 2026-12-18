// Optional numerical experiment: unchanged production worker, shipped terrain/sky.
import {it,expect,vi} from 'vitest';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {readEphem,readPolarTerrain,readCurrentGlobalDem,readPatch,readPatchIndex} from '../lib/testData';
import {DEFAULT_ENGINEERING} from './engineering';
import {studyEvidence} from './studyEvidence';
import type {PlannerRequest} from './planner.worker';
const enabled=process.env.LUNAR_CADENCE==='1';
async function execute(request:PlannerRequest){
 let result:any;
 const target={onmessage:null as ((e:any)=>Promise<void>)|null,postMessage:(j:any)=>{if(j.done||j.error)result=j}};
 vi.stubGlobal('self',target);vi.resetModules();
 try{await import('./planner.worker');await target.onmessage!({data:request});return result}
 finally{vi.unstubAllGlobals()}
}
const mean=(a:number[])=>a.reduce((s,v)=>s+v,0)/a.length;
function outage(values:boolean[],minutes:number){
 const events:{count:number;censored:boolean}[]=[];let first=-1;
 for(let i=0;i<=values.length;i++){
  if(i<values.length&&!values[i]){if(first<0)first=i}
  else if(first>=0){events.push({count:i-first,censored:first===0||i===values.length});first=-1}
 }
 const count=Math.max(0,...events.map(e=>e.count));
 return {hours:count*minutes/60,boundaryCensored:count>0&&events.some(e=>e.count===count&&e.censored)};
}
const longest=(values:boolean[],minutes:number)=>outage(values,minutes).hours;
it.skipIf(!enabled)('measures cadence sensitivity with fixed Connecting Ridge source, geometry and period',async()=>{
 const index=readPatchIndex()!,crest=index.patches.find(p=>p.kind==='crest20')!;
 const source={terrains:[readPatch(index,crest.id),readPolarTerrain()],global:readCurrentGlobalDem()},ephem=readEphem();
 const base:PlannerRequest={kind:'evaluate',facilities:[
  {id:'hab',name:'Habitat',role:'habitat',lat:-89.4399,lon:222.8524,mast:2,fixed:true},
  {id:'solar',name:'Solar',role:'power',lat:-89.4399,lon:222.8524,mast:2,areaM2:20,fixed:false}],
  source,ephem,start:Date.parse(process.env.LUNAR_CADENCE_START ?? '2026-11-14T00:00:00Z'),settings:{...DEFAULT_ENGINEERING,days:30,requireEarth:false,maxSlopeDeg:90},radiusKm:.2,earthMaskDeg:0,maxTowerM:20};
 const output=process.env.LUNAR_CADENCE_OUT?resolve(process.env.LUNAR_CADENCE_OUT):null;
 if(output)mkdirSync(output,{recursive:true});
 const cases:any[]=[];let control:any;
 for(const stepMinutes of [5,10,20,60]){
  const request={...base,settings:{...base.settings,stepMinutes}};
  const result=await execute(request);expect(result.error).toBeUndefined();const r=result.report,p=r.result.power;
  expect(r.timeGrid.intervalCount).toBe(30*1440/stepMinutes);expect(r.timeGrid.endExclusiveMs).toBe(base.start+30*86400000);
  expect(r.timeGrid.lastSampleMs+r.timeGrid.stepMs).toBe(r.timeGrid.endExclusiveMs);
  expect(r.profiles.every((p:any)=>p.sun.length===r.timeGrid.intervalCount)).toBe(true);
  expect(p.socKWh.length).toBe(r.timeGrid.intervalCount+1);expect(p.loadKWh).toBeCloseTo(720,8);
  expect(p.generatedKWh+p.initialKWh).toBeCloseTo(p.loadKWh-p.unmetKWh+p.finalKWh+p.chargeLossKWh+p.dischargeLossKWh+p.curtailedKWh,7);
  expect(r.terrainInputIdentity.status).toBe('computed');
  const evidence=studyEvidence(r)!;const invariant=structuredClone(evidence);
  // These are the ONLY varying controls/derived endpoint counts. Exact time-grid
  // relations are asserted above; no datum, model or observer substitutions.
  invariant.settings!.stepMinutes=null;invariant.study.timeGrid=null;
  if(control)expect(invariant).toEqual(control);else control=invariant;
  const profile=r.profiles.find((p:any)=>p.id==='hab');
  expect(r.result.longestContactLossHours).toBeCloseTo(longest(r.result.contact,stepMinutes),9);
  const row={stepMinutes,intervalCount:r.timeGrid.intervalCount,generatedKWh:p.generatedKWh,unmetKWh:p.unmetKWh,minSoc:p.minSoc,finalBatteryKWh:p.finalKWh,requiredBatteryKWh:r.result.requiredBatteryKWh,longestUnmetPowerHours:p.longestShortfallHours,contactFraction:r.result.contactShare,longestContactLossHours:r.result.longestContactLossHours,meanTerrainSunFraction:mean(profile.terrainSun),meanEffectiveSunFraction:mean(profile.sun),longestZeroTerrainSunHours:longest(profile.terrainSun.map((v:number)=>v>1e-12),stepMinutes),longestContactLossBoundaryCensored:outage(r.result.contact,stepMinutes).boundaryCensored,longestZeroTerrainSunBoundaryCensored:outage(profile.terrainSun.map((v:number)=>v>1e-12),stepMinutes).boundaryCensored,feasible:r.result.feasible,failures:r.result.failures,evidence};
  cases.push(row);if(output)writeFileSync(resolve(output,`report-${stepMinutes}min.json`),JSON.stringify(r,null,2)+'\n');
  console.log('CADENCE',JSON.stringify({...row,evidence:undefined}));
 }
 const reference=cases[0],metrics=['generatedKWh','unmetKWh','minSoc','requiredBatteryKWh','longestUnmetPowerHours','contactFraction','longestContactLossHours','meanTerrainSunFraction','meanEffectiveSunFraction','longestZeroTerrainSunHours'];
 const spreads=Object.fromEntries(metrics.map(key=>{const v=cases.map(r=>r[key]);return [key,v.every(Number.isFinite)?{minimum:Math.min(...v),maximum:Math.max(...v),spread:Math.max(...v)-Math.min(...v)}:null]}));
 const summary={schema:'lunar-cadence-experiment-1',experiment:'Connecting Ridge, fixed 30-day window, co-located 2m habitat/20m² tracking array, only cadence changed',startUtc:new Date(base.start).toISOString(),endExclusiveUtc:new Date(base.start+30*86400000).toISOString(),referenceStepMinutes:5,referenceMeaning:'Finest tested supported cadence, not ground truth or a convergence proof',cases,spreads,relativeTo5min:cases.map(r=>({stepMinutes:r.stepMinutes,generatedKWhDelta:r.generatedKWh-reference.generatedKWh,contactPercentagePointDelta:100*(r.contactFraction-reference.contactFraction),longestContactLossHoursDelta:r.longestContactLossHours-reference.longestContactLossHours})),controlsMatchExceptCadence:true,limits:['Single location/window/layout, zero-phase aligned left endpoints; no phase sweep or event refinement','Spatial horizons fixed at0.5deg/300km; discretization spread is not terrain/model uncertainty','requireEarth=false/maxSlope=90 isolate numerical experiment, not a mission-site acceptance case','Boundary-censored longest outages are observed lower bounds','Runtime identity proves recorded input representation only; original source and absolute-frame accuracy unresolved','Existing independent Earth-map and strict projection failures retained; no external scientific validation']};
 if(output)writeFileSync(resolve(output,'cadence-summary.json'),JSON.stringify(summary,null,2)+'\n');
 expect(cases).toHaveLength(4);expect(summary.controlsMatchExceptCadence).toBe(true);
},180000);
