import {studyTimeGrid} from './studyTime';
const object=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const nonnegative=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
/** Display adapter only. Preserves every interval's extrema; no interpolation or physics edits. */
export function generationChartData(report:unknown,selection?:{startStateIndex:number;endStateIndex:number}){
 try{
  const r=object(report),s=object(r?.settings),g=object(r?.timeGrid),result=object(r?.result);
  if(r?.schema!=='lunar-engineering-1'||r.model!=='1.7-preview'||!s||!g||!result)throw Error('Supported evaluated power report is unavailable');
  if(typeof r.start!=='number'||typeof s.days!=='number'||typeof s.stepMinutes!=='number')throw Error('Recorded interval settings are unavailable');
  const grid=studyTimeGrid(r.start,s.days,s.stepMinutes);
  if(Object.entries(grid).some(([k,v])=>g[k]!==v)||Math.abs(grid.endExclusiveMs)>8.64e15||Math.abs(grid.startMs)>8.64e15)throw Error('Recorded power grid is inconsistent');
  const generation=result.generation,loadKW=result.loadKW,n=grid.intervalCount;
  if(!Array.isArray(generation)||generation.length!==n||!Array.from(generation).every(nonnegative)||!nonnegative(loadKW))throw Error('Recorded generation series or total demand is unavailable');
  const a=selection?.startStateIndex,b=selection?.endStateIndex;
  const selected=Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&a!>=0&&a!<b!&&b!<=n?{startIndex:a!,endExclusiveIndex:b!}:null;
  const width=Math.max(1,Math.ceil(n/400)),edges=new Set<number>([0,n]);
  for(let i=width;i<n;i+=width)edges.add(i);
  if(selected){edges.add(selected.startIndex);edges.add(selected.endExclusiveIndex);}
  const boundaries=[...edges].sort((x,y)=>x-y),bins=[];
  let maximumKW=loadKW;
  for(let j=0;j<boundaries.length-1;j++){
   const startIndex=boundaries[j],endExclusiveIndex=boundaries[j+1];let minKW=Infinity,maxKW=0;
   for(let i=startIndex;i<endExclusiveIndex;i++){minKW=Math.min(minKW,generation[i]);maxKW=Math.max(maxKW,generation[i]);}
   maximumKW=Math.max(maximumKW,maxKW);bins.push({startIndex,endExclusiveIndex,minKW,maxKW});
  }
  return {status:'computed' as const,grid,startUtc:new Date(grid.startMs).toISOString(),endExclusiveUtc:new Date(grid.endExclusiveMs).toISOString(),loadKW,maximumKW,bins,selected,
   aggregated:bins.some(bin=>bin.endExclusiveIndex-bin.startIndex>1)};
 }catch(error){return {status:'unavailable' as const,reason:error instanceof Error?error.message:'Recorded power unavailable'};}
}
