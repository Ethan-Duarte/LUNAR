import {useMemo} from 'react';
import {generationChartData} from './generationChartData';
import type {EpisodeHighlight} from './PowerChart';
export function GenerationChart({report,highlight}:{report:unknown;highlight?:EpisodeHighlight}){
 const d=useMemo(()=>generationChartData(report,highlight),[report,highlight?.startStateIndex,highlight?.endStateIndex]);
 if(d.status==='unavailable')return <p>Generation/demand chart unavailable: {d.reason}.</p>;
 const n=d.grid.intervalCount,scale=d.maximumKW||1,y=(v:number)=>110-v/scale*85,x=(i:number)=>i/n*600;
 return <figure aria-label="Recorded generation and demand">
  <svg viewBox="0 0 600 130" role="img" aria-label="Delivered solar generation and total demand in kW over recorded intervals">
   <rect width="600" height="120" fill="#0d0f12"/>
   {d.selected&&<rect data-testid="generation-episode-highlight" x={x(d.selected.startIndex)} width={x(d.selected.endExclusiveIndex-d.selected.startIndex)} y="1" height="118" fill="#4696d6" fillOpacity=".15" stroke="#80bdec" strokeWidth="2"/>}
   {d.bins.map(b=><g data-testid="generation-range" key={b.startIndex} data-start-index={b.startIndex} data-end-exclusive-index={b.endExclusiveIndex}>
    <title>Intervals [{b.startIndex}, {b.endExclusiveIndex}): {b.minKW}–{b.maxKW} kW</title>
    {b.maxKW>b.minKW?<rect x={x(b.startIndex)} width={x(b.endExclusiveIndex-b.startIndex)} y={y(b.maxKW)} height={y(b.minKW)-y(b.maxKW)} fill="#91c8b5" fillOpacity=".4" stroke="#91c8b5" strokeWidth="1"/>:<line x1={x(b.startIndex)} x2={x(b.endExclusiveIndex)} y1={y(b.minKW)} y2={y(b.minKW)} stroke="#91c8b5" strokeWidth="2"/>}
   </g>)}
   <line data-testid="generation-demand" x1="0" x2="600" y1={y(d.loadKW)} y2={y(d.loadKW)} stroke="#dca0ac" strokeWidth="2" strokeDasharray="4 3"/>
   <text x="4" y="12" fill="#dce5e9" fontSize="10">Generation kW · total demand dashed · selection blue</text>
   <text x="590" y="24" textAnchor="end" fill="#dce5e9" fontSize="9">{d.maximumKW.toPrecision(4)} kW</text>
   <text x="4" y="110" fill="#dce5e9" fontSize="9">0</text>
   <text x="4" y="127" fill="#dce5e9" fontSize="9">Start</text><text x="596" y="127" textAnchor="end" fill="#dce5e9" fontSize="9">Recorded end</text>
  </svg>
  <figcaption style={{overflowWrap:'anywhere'}}>Delivered generation and total recorded demand ({d.loadKW} kW, including facility additions), separate from battery energy in kWh. UTC {d.startUtc} → {d.endExclusiveUtc}.
   <p>{d.aggregated?'Range bars preserve minimum/maximum generation within display bins; ordering and duration of values inside each bin are not shown.':'Each horizontal span represents one recorded power interval.'} Values are constant over each modeled interval; no interpolation. Selected boundaries split display bins exactly. This is recorded-model output, not independent validation or battery endurance.</p>
  </figcaption>
 </figure>;
}
