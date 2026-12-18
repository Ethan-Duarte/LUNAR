// Optional predicate comparison: existing sky/disc/panel model, no electrical metric replacement.
import {it,expect} from 'vitest';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {readEphem,readPolarTerrain,readCurrentGlobalDem,readPatch,readPatchIndex} from '../lib/testData';
import {skyAt} from '../lib/ephem';
import {computeHorizon} from '../lib/horizon';
import {sourceHeight} from '../lib/terrain';
import {upVector} from '../lib/geo';
import {computeSeries} from '../lib/windows';
import {panelGeneration,type FacilityProfile} from './engineering';
import {browserModelAssumptions} from './modelAssumptions';
import {terrainInputIdentity} from './terrainIdentity';
import {availabilityPredicates} from './availabilityPredicates';
import {scanTransitions} from './transitionScan';
it.skipIf(process.env.LUNAR_AVAILABILITY!=='1')('compares any-disc, half-disc and direct solar-demand predicates on unchanged Connecting Ridge inputs',async()=>{
 const prior=JSON.parse(readFileSync(resolve(process.cwd(),'../development/evidence/run14/alternate-window/report-5min.json'),'utf8'));
 const missed=JSON.parse(readFileSync(resolve(process.cwd(),'../development/evidence/run15/missed-window.json'),'utf8'));
 const array=prior.facilities.find((f:any)=>f.role==='power'),hab=prior.facilities.find((f:any)=>f.role==='habitat');
 expect(prior.facilities).toHaveLength(2);expect(prior.result.electricalConnected).toBe(true);expect(prior.links[0]).toMatchObject({status:'clear',km:0});expect(array).toMatchObject({lat:hab.lat,lon:hab.lon,mast:2,areaM2:20});
 const {lat,lon,mast}=array,index=readPatchIndex()!,source={terrains:[readPatch(index,'connecting-ridge'),readPolarTerrain()],global:readCurrentGlobalDem()},ephem=readEphem();
 const identity=await terrainInputIdentity(source);expect(identity.status).toBe('computed');expect(identity.sha256).toBe(prior.terrainInputIdentity.sha256);expect(browserModelAssumptions(ephem)).toEqual(prior.modelAssumptions);
 const ground=sourceHeight(source,...upVector(lat,lon)),horizon=computeHorizon(source,lat,lon,{observerHeightM:mast,azStepDeg:.5,maxRangeKm:300}),settings=prior.settings,demandKW=prior.result.loadKW;
 const cache=new Map<number,{terrainSunFraction:number;effectiveSunFraction:number;deliveredSolarKW:number;demandKW:number;states:ReturnType<typeof availabilityPredicates>}>();
 const sample=(time:number)=>{
  const old=cache.get(time);if(old)return old;
  const s=computeSeries(ephem,horizon,ground,time,time,1),sky=skyAt(ephem,time,lat,lon,ground+mast);
  const p:FacilityProfile={id:array.id,sun:[s.sunFrac[0]],terrainSun:[s.terrainSunFrac![0]],eclipse:[s.eclipseVisible![0]],earth:[s.earthClear[0]>=0],sunEl:[s.sunEl[0]],sunDistanceAU:[sky.sun.distKm/149597870.7],slope:null,terrain:'same measured chain as Run14'};
  const input={terrainSunFraction:s.terrainSunFrac![0],effectiveSunFraction:s.sunFrac[0],deliveredSolarKW:panelGeneration(array,p,settings,0)[0],demandKW};
  const point={...input,states:availabilityPredicates(input)};cache.set(time,point);return point;
 };
 // Exact scalar parity with previously saved worker delivered generation at all5min epochs.
 let maxGenerationResidual=0;
 for(let i=0;i<prior.timeGrid.intervalCount;i++){
  const x=sample(prior.start+i*prior.timeGrid.stepMs);maxGenerationResidual=Math.max(maxGenerationResidual,Math.abs(x.deliveredSolarKW-prior.result.generation[i]));
 }
 expect(maxGenerationResidual).toBeLessThan(1e-12);
 const output=process.env.LUNAR_AVAILABILITY_OUT?resolve(process.env.LUNAR_AVAILABILITY_OUT):null;if(output)mkdirSync(output,{recursive:true});
 const predicates=['anyTerrainSun','halfTerrainSun','halfEffectiveSun','directSolarMeetsDemand'] as const,rows=[];
 for(const name of predicates){
  const scan=scanTransitions(t=>sample(t).states[name],{startMs:prior.start,endMs:prior.timeGrid.endExclusiveMs,stepMs:300000,toleranceMs:1000});
  expect(scan.brackets.every(b=>b.rightMs-b.leftMs<=1000)).toBe(true);
  const availableSamples=Array.from({length:prior.timeGrid.intervalCount},(_,i)=>sample(prior.start+i*prior.timeGrid.stepMs).states[name]).filter(Boolean).length;
  rows.push({predicate:name,eventCount:scan.brackets.length,sampledShare:availableSamples/prior.timeGrid.intervalCount,scan});
  if(output)writeFileSync(resolve(output,name+'.json'),JSON.stringify(scan,null,2)+'\n');
 }
 expect(rows[0].eventCount).toBe(13);
 const weakWindow=[];
 for(let time=missed.riseBracket.leftMs;time<=missed.setBracket.rightMs;time+=15000)weakWindow.push({timeMs:time,...sample(time)});
 weakWindow.push({timeMs:missed.setBracket.rightMs,...sample(missed.setBracket.rightMs)});
 expect(weakWindow.some(p=>p.states.anyTerrainSun)).toBe(true);
 expect(weakWindow.every(p=>!p.states.halfTerrainSun&&!p.states.halfEffectiveSun&&!p.states.directSolarMeetsDemand)).toBe(true);
 const summary={schema:'lunar-availability-predicates-1',startUtc:new Date(prior.start).toISOString(),endExclusiveUtc:new Date(prior.timeGrid.endExclusiveMs).toISOString(),facilities:prior.facilities,settings:prior.settings,demandKW,deliveryAssumption:'Single20m² array and habitat co-located; prior worker verifies ideal electrical connection and zero cable distance',terrainInputIdentity:{schema:identity.schema,status:identity.status,sha256:identity.sha256},modelAssumptions:browserModelAssumptions(ephem),generationParity:{epochs:prior.timeGrid.intervalCount,maxAbsoluteResidualKW:maxGenerationResidual},rows,weakWindowSummary:{cadenceMs:15000,sampleCount:weakWindow.length,maxSampledTerrainSunFraction:Math.max(...weakWindow.map(p=>p.terrainSunFraction)),maxSampledSolarKW:Math.max(...weakWindow.map(p=>p.deliveredSolarKW)),directSolarDemandMetSamples:weakWindow.filter(p=>p.states.directSolarMeetsDemand).length},weakWindow,cachedEpochs:cache.size,limits:['Exact existing panelGeneration model, no new hardware calibration or physical validation','Instantaneous solar-demand condition excludes battery support, charging limits, reserve and sustained feasibility','Half-disc visibility does not define a power threshold','One site/window/layout; missed shorter events remain possible; bracket tolerance not accuracy','15s samples are not a proven continuous maximum of the weak interval','Prior Earth-map/projection failures and provenance gaps retained; Run14 electrical metrics unchanged']};
 if(output)writeFileSync(resolve(output,'availability-summary.json'),JSON.stringify(summary,null,2)+'\n');
 expect(rows).toHaveLength(4);
},180000);
