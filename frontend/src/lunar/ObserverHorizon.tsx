import { useMemo, useState } from "react"
import { useStore } from "../store"
import type { SiteAnalysis } from "../ui/useSiteAnalysis"
import { computeHorizon, discVisibleFraction, horizonAt, type Horizon } from "../lib/horizon"
import type { HeightSource } from "../lib/terrain"
import { skyAt } from "../lib/ephem"
import { eclipseFactor } from "../lib/windows"
import "./observerHorizon.css"

const angle = (v:number) => v.toFixed(2) + "°"
import { limitingSamples } from "./studySamples"
function ranges(h:Horizon, bearing:number) {
  return limitingSamples(h,bearing).map(({az,range})=>
    az.toFixed(1)+"° · "+(range===null?"no measurement":range<1?Math.round(range*1000)+" m":range.toFixed(2)+" km")
  ).join("  /  ")
}
type Direction = "Sun" | "Earth" | "Manual"
export function ObserverHorizon({site,sourceOf}:{
  site:SiteAnalysis
  sourceOf:(a:number,b:number)=>HeightSource
}) {
  const [mode,setMode] = useState<Direction>("Sun")
  const [manual,setManual] = useState(0)
  const [height,setHeight] = useState<number|null>(null)
  const time = useStore(s=>s.tMs)
  const mask = useStore(s=>s.criteria.earthMaskDeg)
  const {pin,sky,horizon} = site
  const other = useMemo(()=>height===null || height===horizon.observerHeightM ? null :
    computeHorizon(sourceOf(pin.lat,pin.lon),pin.lat,pin.lon,{observerHeightM:height}),
    [horizon,height,sourceOf,pin.lat,pin.lon])
  const bearing = mode==="Sun" ? sky.sun.az : mode==="Earth" ? sky.earth.az : manual
  const plot = useMemo(()=>{
    const v=Array.from(horizon.elevDeg), w=other ? Array.from(other.elevDeg) : []
    const low=Math.floor(Math.min(-1,...v,...w)), high=Math.ceil(Math.max(1,...v,...w))
    const y=(e:number)=>84-76*(e-low)/(high-low)
    const line=(a:number[])=>[...a,a[0]].map((e,i)=> (i*320/a.length).toFixed(2)+","+y(e).toFixed(2)).join(" ")
    return {low,high,y,profile:line(v),comparison:w.length?line(w):null}
  }, [horizon,other])
  function row(h:Horizon){
    const bodies=h===horizon?sky:skyAt(site.ephem,time,pin.lat,pin.lon,site.hM+h.observerHeightM)
    const sun=bodies.sun, earth=bodies.earth
    const fraction=h===horizon?site.sunFrac:discVisibleFraction(h,sun.az,sun.el,sun.radius)*eclipseFactor(bodies)
    const margin=earth.el-horizonAt(h,earth.az)-mask
    return <div className="horizon-readings" key={h.observerHeightM}>
      <strong>{h.observerHeightM} m</strong><span>{angle(horizonAt(h,bearing))}</span>
      <span>{(fraction*100).toFixed(1)}%</span><span>{angle(margin)}</span>
    </div>
  }
  return <div className="observer-horizon">
    <div className="v1-actions">{(["Sun","Earth","Manual"] as Direction[]).map(name=>
      <button key={name} aria-pressed={mode===name} onClick={()=>{setManual(bearing);setMode(name)}}>{name}</button>)}
    </div>
    <p>Azimuth {angle(bearing)}{mode!=="Manual" && " · centre elevation "+angle(mode==="Sun"?sky.sun.el:sky.earth.el)}</p>
    <svg viewBox="-1 0 322 106" role="img" aria-label="Terrain horizon around selected observer">
      <line x1="0" x2="320" y1={plot.y(0)} y2={plot.y(0)} stroke="var(--muted)" opacity=".4"/>
      <polyline points={plot.profile} stroke="var(--blue)" fill="none" strokeWidth="1.4"/>
      {plot.comparison && <polyline points={plot.comparison} stroke="var(--lavender)" fill="none" strokeDasharray="4 2"/>}
      <line x1={bearing*320/360} x2={bearing*320/360} y1="4" y2="87" stroke="currentColor" opacity=".7"/>
      <circle cx={bearing*320/360} cy={plot.y(horizonAt(horizon,bearing))} r="2.5" fill="currentColor"/>
      {["N","E","S","W","N"].map((v,i)=><text key={i} x={5+77.5*i} y="101" textAnchor="middle">{v}</text>)}
      <text x="1" y="11">{plot.high}°</text><text x="1" y="84">{plot.low}°</text>
    </svg>
    <input aria-label="Skyline azimuth" type="range" min="0" max="360" step="0.1" value={bearing}
      onChange={e=>{setManual(+e.currentTarget.value);setMode("Manual")}}/>
    <div className="horizon-readings"><span>Height</span><span>Skyline</span><span>Sun</span><span>Earth margin</span></div>
    {row(horizon)}{other && row(other)}
    <p className="v1-note">Skyline follows the selected bearing. Sun shows visible disc after eclipse loss. Earth margin is centre clearance above the {mask}° mask. Both use their own bearings.</p>
    <label>Compare observer height <select aria-label="Compare observer height" value={other?height!:""}
      onChange={e=>setHeight(e.target.value===""?null:+e.target.value)}>
      <option value="">Off</option>
      {[0,2,5,10,20,50,100].filter(v=>v!==horizon.observerHeightM).map(v=><option key={v} value={v}>{v} m</option>)}
    </select></label>
    <p>Terrain setting the skyline</p>
    <div className="ridge-range">{horizon.observerHeightM} m · {ranges(horizon,bearing)}</div>
    {other && <div className="ridge-range">{other.observerHeightM} m · {ranges(other,bearing)}</div>}
    <p className="v1-note">Distances are sampled along the ground at the bounding bearings. Only the angle is interpolated. The dashed trial leaves the observer and study untouched.</p>
  </div>
}
