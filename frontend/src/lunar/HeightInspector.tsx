import {SkylineInspector} from './SkylineInspector';
import {useState} from 'react';
import './heightInspector.css';
import {heightComparison,clearanceLabel,type HeightReport} from './heightInspector';
import type {IlluminationMetrics} from './illuminationMetrics';
const pct=(v:number|undefined)=>v!=null&&Number.isFinite(v)?(v*100).toFixed(2)+'%':'Unavailable';
function dark(m:IlluminationMetrics|undefined){return m?`${m.longestDarkBoundaryCensored?'at least ':''}${m.longestSampledDarkHours.toFixed(2)} h${m.longestDarkBoundaryCensored?' (window boundary)':''}`:'Unavailable'}
export function HeightInspector({report,baseline,onInspect}:{report:HeightReport;baseline:HeightReport|null;onInspect?:(time:number,id:string)=>void}){
 const [id,setId]=useState('');const arrays=report.facilities.filter(f=>f.role==='power'),f=arrays.find(f=>f.id===id)??arrays[0];
 if(!f)return null;
 const p=report.profiles.find(p=>p.id===f.id),old=baseline?.profiles.find(p=>p.id===f.id),oldFacility=baseline?.facilities.find(x=>x.id===f.id);
 const check=baseline?heightComparison(baseline,report,f.id):null;
 const metricRows=[['Array height',oldFacility?`${oldFacility.mast} m`:'Unavailable',`${f.mast} m`],
 ['Mean visible solar disc',pct(old?.illumination?.terrain.meanVisibleDiscFraction),pct(p?.illumination?.terrain.meanVisibleDiscFraction)],
 ['Time with any terrain Sun',pct(old?.illumination?.terrain.anySunTimeFraction),pct(p?.illumination?.terrain.anySunTimeFraction)],
 ['Longest sampled terrain shadow',dark(old?.illumination?.terrain),dark(p?.illumination?.terrain)],
 ['Mean effective solar disc',pct(old?.illumination?.effective.meanVisibleDiscFraction),pct(p?.illumination?.effective.meanVisibleDiscFraction)],
 ['Whole-layout delivered solar',baseline?baseline.result.power.generatedKWh.toFixed(2)+' kWh':'Unavailable',report.result.power.generatedKWh.toFixed(2)+' kWh'],
 ['Whole-layout unmet demand',baseline?baseline.result.power.unmetKWh.toFixed(2)+' kWh':'Unavailable',report.result.power.unmetKWh.toFixed(2)+' kWh'],
 ['Electrical network',baseline?(baseline.result.electricalConnected?'Connected':'Disconnected'):'Unavailable',report.result.electricalConnected?'Connected':'Disconnected']];
 const blocker=p?.blocker,identity=report.terrainInputIdentity as {sha256?:string}|undefined;
 return <details className="v1-detail terrain-evidence height-inspector"><summary>Array height and obstruction inspector</summary>
 <p>Compare modeled sunlight with power delivered to the shared bus. Keep a baseline, edit one array’s height, then evaluate again. Changing height does not change the study dates.</p>
 <label>Inspect solar array <select value={f.id} onChange={e=>setId(e.target.value)}>{arrays.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
 <p>Recorded study: {new Date(report.start).toISOString()} · {report.settings.days} days · {report.settings.stepMinutes} minute samples. Site {f.lat.toFixed(5)}°, {f.lon.toFixed(5)}°.</p>
 {!baseline?<p role="status">Keep a comparison baseline to inspect a height change.</p>:check?.heightOnly?<p role="status">Recorded controls match; only the selected array height differs. This is a model sensitivity comparison.</p>:<p role="status">Scenario comparison only: {check?.reasons.join('; ')}. Do not attribute the difference to height alone.</p>}
 <table className="v1-table"><thead><tr><th>Metric</th><th>Baseline</th><th>Current</th></tr></thead><tbody>{metricRows.map(([name,a,b])=><tr key={name}><th>{name}</th><td>{a}</td><td>{b}</td></tr>)}</tbody></table>
 {!p?.illumination&&<p>Recorded illumination metrics unavailable; reevaluate this legacy result.</p>}
 {p?.illumination&&<p>Any-Sun numerical threshold: fraction &gt; {p.illumination.terrain.anySunEpsilon}. Shadow durations use sampled intervals without event refinement.</p>}
 <p>Effective disc fraction includes the modeled eclipse adjustment. Any-Sun time and average disc fraction are different quantities; neither is electrical energy.</p>
 {blocker&&[blocker.az,blocker.alt,blocker.distanceKm].every(Number.isFinite)?<p>Recorded horizon obstruction candidate: bearing {blocker.az.toFixed(1)}°, skyline elevation {blocker.alt.toFixed(2)}°, range {blocker.distanceKm.toFixed(3)} km. This is a sampled bearing, not an independently surveyed obstacle.</p>:<p>No recorded horizon obstruction candidate.</p>}
 <ul>{report.links.filter(e=>e.a===f.id||e.b===f.id).map(e=><li key={e.a+':'+e.b}>{e.a} → {e.b}: {clearanceLabel(e)}</li>)}</ul>
 <p>Runtime terrain identity: <code>{identity?.sha256??'Unavailable'}</code>. Matching decoded inputs does not verify their original lunar frame or accuracy.</p>
 <p>Terrain grid spacing and added ray samples do not establish physical resolution. Height sensitivity is not a terrain uncertainty estimate. Cable routing, structures and RF performance remain separate checks.</p>
 <SkylineInspector report={report} id={f.id} onInspect={onInspect}/>
 <p>Scientific motivation: <a href="https://ntrs.nasa.gov/citations/20170007365" target="_blank" rel="noreferrer">Gläser et al., polar illumination and solar-array height</a>.</p>
 </details>;
}
