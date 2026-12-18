import {rechargeReport} from './rechargeReport';
import {simulatePower} from './engineering';
const object=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
/** Recorded electrical trace accounting, not new battery sizing or scientific validation. */
export function rechargeEpisodeBudget(report:unknown,episodeIndex:number){
 const schema='lunar-recharge-episode-budget-1';
 try{
  const e=rechargeReport(report);
  if(!e||e.status==='unavailable')throw Error('Compatible recorded recharge evidence is unavailable');
  if(e.diagnostic.status!=='computed')throw Error('Recharge episodes are undefined for zero storage capacity');
  if(!Number.isSafeInteger(episodeIndex)||episodeIndex<0||episodeIndex>=e.diagnostic.episodes.length)throw Error('Recorded episode index is unavailable');
  const r=object(report),s=object(r?.settings),result=object(r?.result),power=object(result?.power);
  if(r?.model!=='1.7-preview'||!s||!result||!power)throw Error('Supported recorded electrical model is unavailable');
  const generation=result.generation,load=result.loadKW;
  if(!Array.isArray(generation)||generation.length!==e.study.intervalCount||!generation.every(v=>finite(v)&&v>=0)||!finite(load)||load<0)
   throw Error('Recorded delivered-solar series or total load is unavailable');
  const cap=s.batteryKWh,initial=s.initialSoc,charge=s.chargeEfficiency,discharge=s.dischargeEfficiency;
  if(!finite(cap)||!finite(initial)||!finite(charge)||!finite(discharge))throw Error('Recorded storage efficiencies or initial charge are unavailable');
  const stepHours=e.study.stepMs/3600000;
  const replay=simulatePower(generation,load,stepHours,{batteryKWh:cap,initialSoc:initial,chargeEfficiency:charge,dischargeEfficiency:discharge});
  const soc=power.socKWh as number[],unmet=power.unmetKW as number[]; // validated by rechargeReport
  if(replay.socKWh.some((v,i)=>v!==soc[i])||replay.unmetKW.some((v,i)=>v!==unmet[i]))
   throw Error('Recorded SOC or unmet-demand trace does not exactly replay under the supported model');
  const episode=e.diagnostic.episodes[episodeIndex],a=episode.startStateIndex,b=episode.endStateIndex;
  const deliveredSolarKWh=generation.slice(a,b).reduce((sum,v)=>sum+v,0)*stepHours;
  const demandKWh=load*(b-a)*stepHours,unmetKWh=unmet.slice(a,b).reduce((sum,v)=>sum+v,0)*stepHours;
  const servedDemandKWh=demandKWh-unmetKWh,initialStoredKWh=soc[a],finalStoredKWh=soc[b],storageChangeKWh=finalStoredKWh-initialStoredKWh;
  const solarMinusServedAndStorageKWh=deliveredSolarKWh-servedDemandKWh-storageChangeKWh;
  const energy={deliveredSolarKWh,demandKWh,unmetKWh,servedDemandKWh,initialStoredKWh,finalStoredKWh,storageChangeKWh,solarMinusServedAndStorageKWh};
  if(!Object.values(energy).every(Number.isFinite))throw Error('Derived episode energy overflows finite numerical representation');
  return {schema,status:'computed' as const,episodeIndex,
   interval:{startIndex:a,endExclusiveIndex:b,count:b-a,stepHours,sampling:e.study.sampling},
   states:{initialIndex:a,finalIndex:b},
   startUtc:new Date(e.study.startMs+a*e.study.stepMs).toISOString(),endUtc:new Date(e.study.startMs+b*e.study.stepMs).toISOString(),
   leftCensored:episode.leftCensored,rightCensored:episode.rightCensored,totalRecordedLoadKW:load,energy,
   replay:{status:'exact-match' as const,intervalCount:e.study.intervalCount,scope:'Full recorded SOC and unmet-demand arrays replayed with the current supported simulatePower implementation'},
   limits:['Accounting of recorded model intervals, not independent scientific validation, EESD or battery capacity recommendation',
    'Solar minus served demand and storage change is a combined accounting residual; no per-episode loss or curtailment components are apportioned from global totals',
    'Tiny signed roundoff residuals are retained; no numerical tolerance or clamping used to manufacture closure',
    'Censored boundaries do not establish earlier or later recharge history']};
 }catch(error){return {schema,status:'unavailable' as const,reason:error instanceof Error?error.message:'Episode accounting unavailable'};}
}
