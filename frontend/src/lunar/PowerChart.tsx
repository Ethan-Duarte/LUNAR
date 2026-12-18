export interface PowerChartReport {
 settings:{batteryKWh:number;reserveSoc:number;days:number;initialSoc:number};
 result:{generation:number[];power:{socKWh:number[]};eclipseEvents:{startIndex:number;endIndex:number}[]};
}
export interface EpisodeHighlight {index:number;startStateIndex:number;endStateIndex:number;startUtc:string;endUtc:string;leftCensored:boolean;rightCensored:boolean}
/** Display-only samples. Preserve original indices and selected boundary/minimum states. */
export function powerChartSamples(soc:readonly number[],n:number,highlight?:EpisodeHighlight){
 if(!Number.isSafeInteger(n)||n<=0||soc.length!==n+1)return [];
 const stride=Math.max(1,Math.floor(n/400)),indices=new Set<number>([n]);
 for(let i=0;i<=n;i+=stride)indices.add(i);
 if(highlight){
  const {startStateIndex:a,endStateIndex:b}=highlight;
  if(Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&a>=0&&a<=b&&b<=n){
   let minimum=a;for(let i=a+1;i<=b;i++)if(soc[i]<soc[minimum])minimum=i;
   indices.add(a);indices.add(b);indices.add(minimum);
  }
 }
 return [...indices].sort((a,b)=>a-b).map(index=>({index,value:soc[index]}));
}
export function PowerChart({report,highlight}:{report:PowerChartReport;highlight?:EpisodeHighlight}){
 const r=report.result,n=r.generation.length,capacity=report.settings.batteryKWh,max=Math.max(1,capacity);
 const h=highlight&&Number.isSafeInteger(highlight.startStateIndex)&&Number.isSafeInteger(highlight.endStateIndex)&&highlight.startStateIndex>=0&&highlight.startStateIndex<highlight.endStateIndex&&highlight.endStateIndex<=n?highlight:undefined;
 const samples=powerChartSamples(r.power.socKWh,n,h),points=samples.map(p=>`${p.index/n*600},${110-p.value/max*95}`).join(' ');
 return <figure>
  <svg viewBox="0 0 600 130" role="img" aria-label="Battery energy over mission; lavender bands mark solar eclipses; blue outline marks selected recharge episode">
   <rect width="600" height="120" fill="#0d0f12"/>
   {r.eclipseEvents.map((e,i)=><rect key={i} x={e.startIndex/n*600} width={Math.max(1,(e.endIndex-e.startIndex)/n*600)} y="0" height="120" fill="#b5acd6" opacity=".22"/>)}
   {h&&<rect data-testid="recharge-episode-highlight" aria-label={`Selected recharge episode ${h.index+1}`} x={h.startStateIndex/n*600} width={(h.endStateIndex-h.startStateIndex)/n*600} y="1" height="118" fill="#4696d6" fillOpacity=".15" stroke="#80bdec" strokeWidth="2"/>}
   <line data-testid="battery-reserve" x1="0" x2="600" y1={110-capacity*report.settings.reserveSoc/max*95} y2={110-capacity*report.settings.reserveSoc/max*95} stroke="#dca0ac" strokeDasharray="4 3"/>
   <polyline data-testid="battery-trace" fill="none" stroke="#91c8b5" strokeWidth="2" points={points}/>
   <text x="4" y="12" fill="#dce5e9" fontSize="10">Battery kWh · reserve dashed · eclipse lavender · selection blue</text>
   <text x="4" y="127" fill="#dce5e9" fontSize="9">Start</text><text x="530" y="127" fill="#dce5e9" fontSize="9">{report.settings.days} days</text>
  </svg>
  <figcaption>Finite mission, initial charge {(report.settings.initialSoc*100).toFixed(0)}%. No guarantee beyond this window.
   {h&&<p>Selected episode {h.index+1}: recorded boundaries {h.startUtc} → {h.endUtc}. {h.leftCensored?'Start censored. ':''}{h.rightCensored?'End censored. ':''}The downsampled trace retains selected boundary and minimum-charge states. This span is not darkness duration or battery endurance.</p>}
  </figcaption>
 </figure>;
}
