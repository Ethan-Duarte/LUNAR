import {useMemo,useState} from 'react';
import {skylineView} from './skylineView';
import type {HeightReport} from './heightInspector';
import './skylineInspector.css';
export function SkylineInspector({report,id,onInspect}:{report:HeightReport;id:string;onInspect?:(time:number,id:string)=>void}){
 const data=useMemo(()=>skylineView(report,id),[report,id]);
 const [selection,setSelection]=useState({report,id,index:0});
 if(data.status==='unavailable')return <p>Skyline explanation unavailable: {data.reason}.</p>;
 const {view,facility,profile}=data,r=view.receipt;
 const index=selection.report===report&&selection.id===id?Math.min(selection.index,r.timeGrid.intervalCount-1):0;
 const s=view.sample(index),az=s.sunAzimuthDeg,el=s.sunElevationDeg,radius=s.sunRadiusDeg;
 // Rendering coordinates only. Physical fraction always uses the production disc integrator.
 const spread=radius/Math.max(1e-6,Math.cos(el*Math.PI/180)),half=Math.min(48,Math.max(1,spread*1.6)),left=az-half,right=az+half;
 const bearings=[left,right,az];
 for(let j=Math.ceil(left/r.azimuthStepDeg);j*r.azimuthStepDeg<right;j++)bearings.push(j*r.azimuthStepDeg);
 bearings.sort((a,b)=>a-b);
 const points=bearings.map(a=>[a,view.horizonAt(a)]),low=Math.min(el-radius,...points.map(p=>p[1])),high=Math.max(el+radius,...points.map(p=>p[1]));
 const pad=Math.max(.1,(high-low)*.1),bottom=low-pad,top=high+pad;
 const x=(a:number)=>48+(a-left)/(right-left)*500,y=(e:number)=>190-(e-bottom)/(top-bottom)*160;
 const line=points.map(([a,e])=>`${x(a)},${y(e)}`).join(' '),utc=new Date(s.timeMs).toISOString();
 const consistent=Math.abs(s.terrainVisibleDiscFraction-profile.terrainSun[index])<1e-7;
 return <section className="skyline-inspector" aria-label="Recorded skyline and Sun">
  <h4>Skyline and sunlight at this array</h4>
  <label>Recorded Sun sample <input type="range" min="0" max={r.timeGrid.intervalCount-1} step="1" aria-valuetext={utc} value={index} onChange={e=>setSelection({report,id,index:Number(e.target.value)})}/></label>
  <p>Sample {index+1} of {r.timeGrid.intervalCount} · <time>{utc}</time> · array {facility.name}, {facility.mast} m above sampled ground.</p>
  {spread>30?<p>Local skyline drawing unavailable for this wide near-zenith solar projection; numeric replay still uses the recorded method.</p>:<svg viewBox="0 0 600 235" role="img" aria-label="Recorded local skyline and solar disc in azimuth and elevation degrees">
   <rect x="48" y="30" width="500" height="160" fill="#0d0f12"/>
   <ellipse cx={x(az)} cy={y(el)} rx={spread/(right-left)*500} ry={radius/(top-bottom)*160} fill="#b5acd6" fillOpacity=".7"/>
   <polygon points={`48,190 ${line} 548,190`} fill="#364553"/>
   <ellipse cx={x(az)} cy={y(el)} rx={spread/(right-left)*500} ry={radius/(top-bottom)*160} fill="none" stroke="#b5acd6" strokeOpacity=".6" strokeDasharray="2 3"/>
   <polyline points={line} fill="none" stroke="#dce5e9" strokeWidth="2"/>
   <circle cx={x(az)} cy={y(el)} r="2" fill="#b5acd6"/>
   <text x="48" y="18" fill="currentColor" fontSize="11">{top.toFixed(3)}° elevation</text>
   <text x="48" y="205" fill="currentColor" fontSize="11">{bottom.toFixed(3)}°</text>
   <text x="48" y="225" fill="currentColor" fontSize="11">{left.toFixed(2)}°</text>
   <text x="298" y="225" fill="currentColor" fontSize="11" textAnchor="middle">Unwrapped azimuth (degrees)</text>
   <text x="548" y="225" fill="currentColor" fontSize="11" textAnchor="end">{right.toFixed(2)}°</text>
  </svg>}
  <p>Terrain-visible solar disc: {(s.terrainVisibleDiscFraction*100).toFixed(2)}%. Effective recorded disc: {(profile.sun[index]*100).toFixed(2)}%. Centre skyline elevation: {s.centreSkylineElevationDeg.toFixed(4)}°.</p>
  <p>Sun centre: azimuth {az.toFixed(4)}°, elevation {el.toFixed(4)}°; angular radius {radius.toFixed(4)}°. Recorded skyline bearing step {r.azimuthStepDeg}°.</p>
  {!consistent&&<p role="alert">Geometry replay differs from the recorded terrain fraction; do not use this sample for a viewing jump.</p>}
  <button disabled={!onInspect||!consistent} onClick={()=>onInspect?.(s.timeMs,id)}>View this recorded time at array</button>
  <p>The jump pauses playback and uses viewer coverage checks; study dates stay unchanged. Terrain-only light excludes the eclipse adjustment; disc fraction is not delivered electrical power.</p>
  <p>Azimuth is north 0°, east 90°; angles shown unwrapped across the seam. Grey masks the sampled terrain; the dashed lavender outline marks the full solar disc. Axes have different scales. Skyline is linearly interpolated; 15-strip disc replay uses its full azimuth extent. Plot is explanatory, not a source accuracy or integration-convergence check.</p>
 </section>;
}
