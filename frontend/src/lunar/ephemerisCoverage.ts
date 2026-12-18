import {clockRange,ephemEndMs} from '../lib/ephem';

/** Timing metadata receipt only; does not inspect table vectors or kernel coverage. */
export function ephemerisCoverage(value: unknown) {
 const schema='lunar-ephemeris-coverage-1';
 const scope='Timing metadata arithmetic only; no vector, kernel coverage or scientific validation';
 const t=value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
 const start=t?.t0Ms,step=t?.stepS,count=t?.count;
 const date=(v:number)=>Number.isFinite(v)&&Math.abs(v)<=8.64e15;
 if(typeof start!=='number'||!date(start)||typeof step!=='number'||!Number.isFinite(step)||step<=0||
    typeof count!=='number'||!Number.isSafeInteger(count)||count<2)
  return {schema,status:'unavailable' as const,scope,reason:'Missing or invalid ephemeris timing metadata'};
 const timing={t0Ms:start,stepS:step,count},end=ephemEndMs(timing);
 if(!date(end)||end<=start)
  return {schema,status:'unavailable' as const,scope,reason:'Table endpoint overflows UTC dates or has no representable positive span'};
 const [lo,hi]=clockRange(timing);
 const span=(startMs:number,endMs:number)=>({startMs,endMs,startUtc:new Date(startMs).toISOString(),endUtc:new Date(endMs).toISOString(),endpoints:'inclusive' as const});
 const viewerClock=lo<=hi&&date(lo)&&date(hi)
  ? {status:'available' as const,interval:span(lo,hi),reason:null}
  : {status:'empty' as const,interval:null,reason:'Conservative viewer interval is empty for this table'};
 return {schema,status:'computed-from-metadata' as const,scope,
  metadata:{startMs:start,stepSeconds:step,sampleCount:count},
  rawTable:span(start,end),viewerClock,
  viewerMarginsMs:{afterRawStart:lo-start,beforeRawEnd:end-hi},
  limits:['Viewer range is application policy, not the full table span',
   'Neither interval establishes availability of the original SPICE kernels',
   'Receipt does not check ephemeris vector bytes, interpolation error or terrain coverage']};
}
