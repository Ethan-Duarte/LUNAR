import {useMemo} from 'react';
import './coverageEvidence.css';
const object=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
const date=(v:unknown):v is number=>finite(v)&&Math.abs(v)<=8.64e15;
type Span={startMs:number;endMs:number;startUtc:string;endUtc:string;endpoints:'inclusive'};
function span(value:unknown):Span|null{
 const s=object(value);
 if(!s||!date(s.startMs)||!date(s.endMs)||s.startMs>s.endMs||s.endpoints!=='inclusive'||
    s.startUtc!==new Date(s.startMs).toISOString()||s.endUtc!==new Date(s.endMs).toISOString())return null;
 return {startMs:s.startMs,endMs:s.endMs,startUtc:s.startUtc,endUtc:s.endUtc,endpoints:'inclusive'};
}
/** Only recorded declarations; never consults live controls or sky-table data. */
export function coverageSummary(report:unknown){
 const r=object(object(report)?.ephemerisCoverage);
 const unavailable=(reason:string)=>({status:'unavailable' as const,reason});
 if(!r||r.schema!=='lunar-ephemeris-coverage-1')return unavailable('No compatible coverage receipt was recorded.');
 if(r.status==='unavailable')return unavailable(typeof r.reason==='string'?r.reason:'Timing metadata was unavailable.');
 if(r.status!=='computed-from-metadata')return unavailable('Unsupported recorded coverage status.');
 const raw=span(r.rawTable),m=object(r.metadata),clock=object(r.viewerClock),margins=object(r.viewerMarginsMs);
 if(!raw||!m||!clock||!margins||m.startMs!==raw.startMs||!finite(m.stepSeconds)||m.stepSeconds<=0||
    !Number.isSafeInteger(m.sampleCount)||Number(m.sampleCount)<2||
    raw.endMs!==raw.startMs+1000*m.stepSeconds*(Number(m.sampleCount)-1)||raw.endMs<=raw.startMs||
    !finite(margins.afterRawStart)||margins.afterRawStart<0||!finite(margins.beforeRawEnd)||margins.beforeRawEnd<0)
  return unavailable('Recorded coverage declarations conflict or are incomplete.');
 const lo=raw.startMs+margins.afterRawStart,hi=raw.endMs-margins.beforeRawEnd;
 const possible=date(lo)&&date(hi)&&lo<=hi,viewer=span(clock.interval);
 if(possible?clock.status!=='available'||!viewer||viewer.startMs!==lo||viewer.endMs!==hi:clock.status!=='empty'||clock.interval!==null)
  return unavailable('Recorded viewer interval conflicts with its table or margins.');
 return {status:'recorded' as const,raw,viewer:possible?viewer:null,stepSeconds:m.stepSeconds,sampleCount:Number(m.sampleCount),
  margins:{afterRawStart:margins.afterRawStart,beforeRawEnd:margins.beforeRawEnd}};
}
const days=(ms:number)=>`${ms/86400000} ${ms===86400000?'day':'days'}`;
const utc=(value:string)=>value.replace('T',' ').replace('.000Z',' UTC').replace('Z',' UTC');
export function CoverageEvidence({report}:{report:unknown}){
 const e=useMemo(()=>coverageSummary(report),[report]);
 return <details className="v1-detail coverage-evidence">
  <summary>Recorded time coverage</summary>
  <p>Coverage recorded for this evaluated study. These dates do not verify the original SPICE kernels or pointing accuracy.</p>
  {e.status==='unavailable'?<p>Coverage unavailable: {e.reason} No dates are inferred from the current viewer.</p>:<>
   <dl><dt>Sky-table dates (inclusive)</dt><dd><time>{utc(e.raw.startUtc)}</time> → <time>{utc(e.raw.endUtc)}</time></dd>
    <dt>Viewer clock dates (inclusive)</dt><dd>{e.viewer?<><time>{utc(e.viewer.startUtc)}</time> → <time>{utc(e.viewer.endUtc)}</time></>:'Empty under the recorded viewer margins.'}</dd>
    <dt>Recorded sampling</dt><dd>{e.sampleCount.toLocaleString('en-US')} records, {e.stepSeconds} seconds apart</dd>
    <dt>Recorded viewer margins</dt><dd>{days(e.margins.afterRawStart)} after table start; {days(e.margins.beforeRawEnd)} before table end</dd>
   </dl>
   <p>The viewer range can be narrower than the sky table. A rejected clock jump does not mean a blackout or missing table data. The active viewer may have different limits from this recorded study.</p>
  </>}
  <p className="v1-note">Recorded declarations are checked for internal consistency only. Terrain coverage, interpolation accuracy and mission suitability require separate evidence.</p>
 </details>;
}
