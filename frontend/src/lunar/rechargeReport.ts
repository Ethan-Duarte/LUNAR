import {rechargeEpisodes} from './rechargeEpisodes';
import {studyTimeGrid} from './studyTime';
function object(value:unknown):Record<string,unknown>|null{return value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null}
/** Diagnostic adapter of recorded result inputs only. Missing metadata is not inferred. */
export function rechargeReport(report:unknown){
 if(report===null||report===undefined)return null;
 const schema='lunar-recharge-report-1';
 try{
  const r=object(report),s=object(r?.settings),g=object(r?.timeGrid),power=object(object(r?.result)?.power);
  if(r?.schema!=='lunar-engineering-1'||!s||!g||!power)throw Error('Compatible evaluated power trace and recorded time grid are unavailable');
  if(typeof r.start!=='number'||!Number.isFinite(r.start)||Math.abs(r.start)>8.64e15)throw Error('Recorded study start is unavailable');
  if(typeof s.days!=='number'||typeof s.stepMinutes!=='number'||typeof s.batteryKWh!=='number')throw Error('Recorded storage and timing settings are unavailable');
  const grid=studyTimeGrid(r.start,s.days,s.stepMinutes);
  if(Object.entries(grid).some(([key,value])=>g[key]!==value))throw Error('Recorded time grid conflicts with evaluated study settings');
  if(!Array.isArray(power.socKWh)||!Array.isArray(power.unmetKW)||power.unmetKW.length!==grid.intervalCount)throw Error('Recorded trace length does not match the evaluated time grid');
  const diagnostic=rechargeEpisodes({socKWh:power.socKWh,unmetKW:power.unmetKW,capacityKWh:s.batteryKWh,stepHours:grid.stepMs/3600000});
  if(!Number.isFinite(grid.endExclusiveMs)||Math.abs(grid.endExclusiveMs)>8.64e15)throw Error('Recorded study end is unavailable');
  return {schema,status:diagnostic.status,study:{...grid,startUtc:new Date(grid.startMs).toISOString(),endExclusiveUtc:new Date(grid.endExclusiveMs).toISOString()},diagnostic};
 }catch(error){return {schema,status:'unavailable' as const,reason:error instanceof Error?error.message:'Recharge evidence unavailable'};}
}
