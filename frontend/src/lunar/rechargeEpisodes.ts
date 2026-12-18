/** Read-only finite-trace diagnostic, not a battery sizing or EESD algorithm. */
export function rechargeEpisodes(input:{socKWh:readonly number[];unmetKW:readonly number[];capacityKWh:number;stepHours:number;fullToleranceKWh?:number}) {
 const {socKWh,unmetKW,capacityKWh,stepHours}=input,tolerance=input.fullToleranceKWh??1e-8;
 if(![capacityKWh,stepHours,tolerance].every(Number.isFinite)||capacityKWh<0||stepHours<=0||tolerance<0||(capacityKWh>0&&tolerance>=capacityKWh)||socKWh.length!==unmetKW.length+1||socKWh.some(v=>!Number.isFinite(v)||v<0||v>capacityKWh)||unmetKW.some(v=>!Number.isFinite(v)||v<0))throw Error('Invalid recharge episode trace');
 const totalUnmetKWh=unmetKW.reduce((sum,v)=>sum+v*stepHours,0);
 if(!Number.isFinite(totalUnmetKWh)||!Number.isFinite(unmetKW.length*stepHours))throw Error('Recharge episode totals exceed finite numeric range');
 const common={schema:'lunar-recharge-episodes-1',capacityKWh,stepHours,fullToleranceKWh:tolerance,totalUnmetKWh,
  timing:'Sampled SOC boundaries; episode ends at first recorded full boundary, not an interpolated recharge instant',
  limits:'Finite clamped trace only; deficit excludes unserved energy beyond empty. No capacity recommendation, continuous-duration guarantee, annual coverage or formal EESD.'};
 type Episode={startStateIndex:number;endStateIndex:number;startOffsetHours:number;endOffsetHours:number;observedSpanHours:number;leftCensored:boolean;rightCensored:boolean;minimumStoredKWh:number;maxObservedDeficitKWh:number;unmetKWh:number;chargingIntervalCount:number;partialRecoverySegmentCount:number};
 const episodes:Episode[]=[];
 if(capacityKWh===0)return {...common,status:'not-applicable' as const,reason:'Below-full recharge episodes are undefined for zero capacity; inspect unmet energy separately',episodes};
 const full=(i:number)=>capacityKWh-socKWh[i]<=tolerance;
 let start:number|null=full(0)?null:0;
 const finish=(end:number,rightCensored:boolean)=>{
  const first=start!;let minimum=socKWh[first],unmet=0,charging=0,partial=0,inRecovery=false;
  for(let i=first;i<end;i++){
   minimum=Math.min(minimum,socKWh[i+1]);unmet+=unmetKW[i]*stepHours;
   const recovering=socKWh[i+1]-socKWh[i]>tolerance;
   if(recovering){charging++;inRecovery=true}
   else if(inRecovery){partial++;inRecovery=false}
  }
  if(inRecovery&&rightCensored)partial++; // observed recovery has not reached full
  episodes.push({startStateIndex:first,endStateIndex:end,startOffsetHours:first*stepHours,endOffsetHours:end*stepHours,observedSpanHours:(end-first)*stepHours,leftCensored:first===0&&!full(0),rightCensored,minimumStoredKWh:minimum,maxObservedDeficitKWh:capacityKWh-minimum,unmetKWh:unmet,chargingIntervalCount:charging,partialRecoverySegmentCount:partial});start=null;
 };
 for(let i=1;i<socKWh.length;i++){
  if(start===null&&!full(i))start=i-1;
  if(start!==null&&full(i))finish(i,false);
 }
 if(start!==null)finish(socKWh.length-1,true);
 return {...common,status:'computed' as const,episodes};
}
