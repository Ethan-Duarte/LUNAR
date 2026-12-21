// Height-only comparison guard. Recorded input equality is not scientific validation.
import type {Facility} from './network';
import {studyTimeGrid} from './studyTime';
import type {FacilityProfile,Link,EngineeringSettings,evaluateDesign} from './engineering';
export interface HeightReport {
 start:number;model:string;settings:EngineeringSettings;criteria:{earthMaskDeg:number};
 facilities:Facility[];profiles:FacilityProfile[];links:Link[];
 result:ReturnType<typeof evaluateDesign>;azimuthStepDeg:number;horizonRadiusKm:number;
 terrainInputIdentity?:unknown;timeGrid?:unknown;modelAssumptions?:unknown;
 ephemerisCoverage?:unknown;provenance?:unknown;dsn?:unknown;
}
// Stable key order allows reports serialized by different paths to compare.
function canonical(value:unknown):string {
 if(value===null||typeof value!=='object')return JSON.stringify(value)??'undefined';
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 return '{'+Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>JSON.stringify(k)+':'+canonical(v)).join(',')+'}';
}
export function heightComparison(a:HeightReport,b:HeightReport,id:string){
 const reasons:string[]=[];
 for(const report of [a,b]){
  try{if(canonical(report.timeGrid)!==canonical(studyTimeGrid(report.start,report.settings.days,report.settings.stepMinutes)))reasons.push('time grid invalid or missing')}catch{reasons.push('time grid invalid or missing')}
  if((report.modelAssumptions as {schema?:string}|undefined)?.schema!=='lunar-browser-model-assumptions-1')reasons.push('model declaration unsupported');
  if((report.ephemerisCoverage as {schema?:string;status?:string}|undefined)?.status!=='computed-from-metadata')reasons.push('ephemeris timing evidence unavailable');
 }
 const identity=(r:HeightReport)=>{
  const x=r.terrainInputIdentity as {schema?:string;status?:string;sha256?:string}|undefined;
  return x?.schema==='lunar-runtime-height-source-1'&&x.status==='computed'&&/^[a-f0-9]{64}$/.test(x.sha256??'')?x.sha256:null;
 };
 if(!identity(a)||!identity(b))reasons.push('runtime terrain identity unavailable');
 else if(identity(a)!==identity(b))reasons.push('runtime terrain differs');
 for(const key of ['timeGrid','modelAssumptions','ephemerisCoverage','provenance'] as const){
  if(a[key]==null||b[key]==null)reasons.push(key+' unavailable');
  else if(canonical(a[key])!==canonical(b[key]))reasons.push(key+' differs');
 }
 for(const key of ['start','model','settings','criteria','azimuthStepDeg','horizonRadiusKm','dsn'] as const)
  if(canonical(a[key])!==canonical(b[key]))reasons.push(key+' differs');
 if(canonical(a.result.networkModel)!==canonical(b.result.networkModel))reasons.push('link sampling or cable reference differs');
 const old=a.facilities.find(f=>f.id===id),current=b.facilities.find(f=>f.id===id);
 if(!old||!current||old.role!=='power'||current.role!=='power')reasons.push('same selected array missing');
 const withoutHeight=(f:Facility)=>f.id===id?{...f,mast:0}:f;
 const ordered=(r:HeightReport)=>r.facilities.map(withoutHeight).sort((x,y)=>x.id.localeCompare(y.id));
 if(canonical(ordered(a))!==canonical(ordered(b)))reasons.push('other facility properties differ');
 if(old&&current&&old.mast===current.mast)reasons.push('selected array height unchanged');
 if(old&&current&&(!Number.isFinite(old.mast)||!Number.isFinite(current.mast)))reasons.push('invalid array height');
 return {heightOnly:reasons.length===0,reasons};
}
function metres(v:number) {
 return v!==0&&Math.abs(v)<.05?v.toExponential(2):v.toFixed(2);
}
export function clearanceLabel(link:Link){
 if(link.pathKind==='coincident')return 'Local connection; no interior clearance samples';
 const test=link.sampling;
 if(test?.issue==='sign-change' && test.coarseMinM!==null && test.refinedMinM!==null)
  return `Unresolved clearance · ${metres(test.coarseMinM)} m at ${metres(test.coarseStepM)} m spacing → ${metres(test.refinedMinM)} m at ${metres(test.stepM)} m. Excluded from routing. Raise a mast or move a site and recheck.`;
 if(test?.issue==='missing-terrain')return 'Unresolved clearance · missing terrain along the link. Excluded from routing.';
 if(test?.issue==='step-limit')return 'Unresolved clearance · link too long for 2 m sampling. Excluded from routing.';
 if(link.status==='unknown'||link.minClearanceM==null||!Number.isFinite(link.minClearanceM))return 'Clearance unavailable';
 const spacing=test?` · ${metres(test.stepM)} m spacing`:'';
 return `${link.status}: ${metres(link.minClearanceM)} m sampled minimum${spacing}`;
}
