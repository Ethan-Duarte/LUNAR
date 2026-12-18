// Opt-in event diagnostic; electrical worker and existing fixed-step results are untouched.
import {it,expect} from 'vitest';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {readEphem,readPolarTerrain,readCurrentGlobalDem,readPatch,readPatchIndex} from '../lib/testData';
import {computeHorizon} from '../lib/horizon';
import {sourceHeight} from '../lib/terrain';
import {upVector} from '../lib/geo';
import {computeSeries,type Series} from '../lib/windows';
import {browserModelAssumptions} from './modelAssumptions';
import {terrainInputIdentity} from './terrainIdentity';
import {scanTransitions} from './transitionScan';
it.skipIf(process.env.LUNAR_TRANSITIONS!=='1')('compares detected Sun/Earth event brackets across scan phase with fixed geometry and window',async()=>{
 const lat=-89.4399,lon=222.8524,mast=2,startMs=Date.parse('2027-05-14T00:00:00Z'),endMs=startMs+30*86400000;
 const index=readPatchIndex()!,source={terrains:[readPatch(index,'connecting-ridge'),readPolarTerrain()],global:readCurrentGlobalDem()},ephem=readEphem();
 const prior=JSON.parse(readFileSync(resolve(process.cwd(),'../development/evidence/run14/alternate-window/report-5min.json'),'utf8'));
 const identity=await terrainInputIdentity(source);expect(identity.status).toBe('computed');expect(identity.sha256).toBe(prior.terrainInputIdentity.sha256);
 expect(browserModelAssumptions(ephem)).toEqual(prior.modelAssumptions);expect(startMs).toBe(prior.start);expect(endMs).toBe(prior.timeGrid.endExclusiveMs);
 expect(prior.facilities[0]).toMatchObject({lat,lon,mast});
 const ground=sourceHeight(source,...upVector(lat,lon));expect(Number.isFinite(ground)).toBe(true);
 const horizon=computeHorizon(source,lat,lon,{observerHeightM:mast,azStepDeg:.5,maxRangeKm:300});
 const cache=new Map<number,Series>();
 const sample=(t:number)=>{let s=cache.get(t);if(!s){s=computeSeries(ephem,horizon,ground,t,t,1);cache.set(t,s)}return s};
 const predicates={terrainSun:(t:number)=>sample(t).terrainSunFrac![0]>1e-12,earthContact:(t:number)=>sample(t).earthClear[0]>=0};
 const output=process.env.LUNAR_TRANSITIONS_OUT?resolve(process.env.LUNAR_TRANSITIONS_OUT):null;if(output)mkdirSync(output,{recursive:true});
 const rows:any[]=[];
 for(const [body,predicate] of Object.entries(predicates))for(const minutes of [5,60])for(const phaseMinutes of [0,minutes/2]){
  const scan=scanTransitions(predicate,{startMs,endMs,stepMs:minutes*60000,phaseMs:phaseMinutes*60000,toleranceMs:1000});
  expect(scan.brackets.every(b=>b.rightMs-b.leftMs<=1000&&predicate(b.leftMs)===b.before&&predicate(b.rightMs)===b.after)).toBe(true);
  expect(scan.startMs).toBe(startMs);expect(scan.endMs).toBe(endMs);
  const name=`${body}-${minutes}min-phase${phaseMinutes}min.json`;if(output)writeFileSync(resolve(output,name),JSON.stringify(scan,null,2)+'\n');
  const finest=rows.find(r=>r.body===body);
  const aligned=finest&&finest.brackets.length===scan.brackets.length&&scan.brackets.every((b,i)=>b.before===finest.brackets[i].before&&b.after===finest.brackets[i].after);
  rows.push({body,stepMinutes:minutes,phaseMinutes,eventCount:scan.brackets.length,evaluations:scan.evaluations,initial:scan.initial,final:scan.final,maxBracketMs:Math.max(0,...scan.brackets.map(b=>b.rightMs-b.leftMs)),polaritySequenceMatches5minPhase0:finest?Boolean(aligned):null,maxAlignedMidpointDifferenceMs:aligned?Math.max(0,...scan.brackets.map((b,i)=>Math.abs((b.leftMs+b.rightMs-finest.brackets[i].leftMs-finest.brackets[i].rightMs)/2))):null,brackets:scan.brackets});
 }
 const summary={schema:'lunar-transition-experiment-1',startUtc:new Date(startMs).toISOString(),endUtc:new Date(endMs).toISOString(),location:{lat,lon,mastM:mast,sampledGroundM:ground},horizon:{azStepDeg:.5,maxRangeKm:300},terrainInputIdentity:{schema:identity.schema,status:identity.status,sha256:identity.sha256},modelAssumptions:browserModelAssumptions(ephem),predicates:{terrainSun:'terrainSunFrac Float32 > 1e-12; not half-disc or electrical adequacy',earthContact:'earthClear Float32 >= 0deg; no RF/DSN network'},timing:{unit:'JavaScript UTC Unix milliseconds, not SPICE ET',toleranceMs:1000,window:'Fixed start/end included for scanning; power intervals remain unchanged'},rows,cachedEpochs:cache.size,limits:['Diagnostic uses exact existing computeSeries predicate with unchanged horizon/ephemeris','No new power simulation or replacement of Run14 numerical results','Matching event counts/polarities do not prove event correspondence or completeness','Multiple crossings/short events within one scan cell may remain undetected','1s bracket tolerance is not ephemeris, terrain or physical-model accuracy','Prior independent holdout/projection failures and source provenance gaps remain']};
 if(output)writeFileSync(resolve(output,'transition-summary.json'),JSON.stringify(summary,null,2)+'\n');
 expect(rows).toHaveLength(8);
},180000);
