import {PPD,PRODUCT,PRODUCT_VERSION} from '../world/identity'
import {lookup} from '../world/sky'
import {publicBase} from '../world/reader'
import {readAsset} from '../lib/assets'
import {useEffect, useMemo, useRef, useState} from 'react'
import {type SiteAnalysis} from './useSiteAnalysis'
import {useStore} from '../store'
import {skyAt} from '../lib/ephem'
import {discVisibleFraction} from '../lib/horizon'
import {eclipseFactor,computeSeries, summariseObservation, type ObservationSummary} from '../lib/windows'
import {exportFile} from '../lunar/science'
import './comparison.css'

import {type GridResult,validateProfile} from './gridProfile'
const pct=(v:number)=>(100*v).toFixed(2)+'%'
const metrics:[string, (s:ObservationSummary)=>string][]=[
  ['Sun above threshold',s=>pct(s.sunShare)],['Any Earth',s=>pct(s.anyEarthShare)],
  ['Centre above mask',s=>pct(s.commShare)], ['Longest fully dark',s=>s.longestFullDarkH.toFixed(1)+' h'],
]
export function GridComparison({site,example}:{site:SiteAnalysis;example:string}) {
  const criteria=useStore(s=>s.criteria)
  const [grid,setGrid]=useState<GridResult|null>(null)
  const [status,message]=useState('')
  const [busy,setBusy]=useState(false)
  const endpoint=publicBase()
  const ppd=endpoint?PPD:256
  const request=useRef<AbortController | null>(null)
  useEffect(()=>()=>request.current?.abort(),[])
  const {lat,lon,observerHeightM:mast}=site.horizon
  const {t0Ms,stepMs,count}=site.series
  const end=t0Ms+stepMs*(count-1)
  const t=useStore(s=>s.tMs)
  const horizon=useMemo(()=>grid && ({...grid,
    elevDeg:Float32Array.from(grid.elevDeg),distKm:Float32Array.from(grid.distKm)
  }),[grid])
  const examined=useMemo(()=>horizon && computeSeries(site.ephem,horizon,horizon.hM,t0Ms,end,stepMs),[horizon,site.ephem,t0Ms,end,stepMs])
  const sky=horizon && skyAt(site.ephem,t,lat,lon,horizon.hM+mast)
  const now=sky && horizon ? {
    sun:discVisibleFraction(horizon,sky.sun.az,sky.sun.el,sky.sun.radius)*eclipseFactor(sky),
    earth:discVisibleFraction(horizon,sky.earth.az,sky.earth.el,sky.earth.radius)
  }:null
  const bestTime=useMemo(()=>{
    if(!examined)return null
    let best=-1
    for(let i=0;i<count-1;i++){
      if(examined.sunFrac[i]>.999 && (best<0||examined.sunEl[i]>examined.sunEl[best]))best=i
    }
    return best<0?null:t0Ms+best*stepMs
  },[examined,count,t0Ms,stepMs])
  const summary=useMemo(()=>examined && summariseObservation(examined,criteria),[criteria,examined])
  async function run(){
    const abort=new AbortController()
    request.current=abort
    setBusy(true)
    message('Computing…')
    try {
      if(endpoint){
        const profile=await lookup(endpoint,lat,lon,mast,abort.signal,message)
        if(!abort.signal.aborted){setGrid(validateProfile(profile,lat,lon,mast,PRODUCT));message('')}
        return
      }
      const params=new URLSearchParams({lat:String(lat),lon:String(lon),mast:String(mast)})
      const response=example?await readAsset('./'+example+'point.json'):await fetch('/lola/horizon.json?'+params,{signal:abort.signal,cache:'no-store'})
      if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))
        throw Error('Start the global LOLA launcher with the four verified images. Static tile exports supply display only.')
      setGrid(validateProfile(await response.json(),lat,lon,mast))
      message('')
    } catch(error){if(!abort.signal.aborted) message(error instanceof Error?error.message:'Could not read the local grid.')}
    finally{if(request.current===abort&&!abort.signal.aborted)setBusy(false)}
  }
  return <details className="v1-detail grid-compare">
    <summary>Compare native global terrain</summary>
    {example && mast!==2 ? <p className="v1-note">The saved 720-bearing profile is at 2 m. Choose 2 m in Scientific assumptions or start the local LOLA launcher for other heights.</p> : <>
    <p className="v1-note">Recompute this window at {mast} m on the LDEM_{ppd} grid, independent of zoom. {site.tier!=='global'?'The selected site has regional terrain. The global grid may be coarser.':''}</p>
    {ppd===64&&<p className="v1-note">About 474 m between rows. Narrow ridges and nearby obstructions may be missed.</p>}
    {endpoint&&!grid&&<p className="v1-note">Your browser verifies terrain as it loads. A polar trace can transfer tens of MB. The Atlas result stays available.</p>}
    {busy&&<button className="btn" onClick={()=>{request.current?.abort();setBusy(false);message('Trace cancelled.')}}>Cancel trace</button>}
    {!grid && !busy && <button className="btn" onClick={run}>{example?'Load 720 saved bearings':'Trace 720 horizons'}</button>}
    <span role="status">{status}</span>
    {grid && summary && now && <>
      {endpoint&&<p className="v1-note">Verified {PRODUCT_VERSION} · 720 bearings · 300 km</p>}
      <table><thead><tr><th>Same window</th><th>Atlas</th><th>{ppd} px/°</th></tr></thead>
        <tbody><tr><th>Elevation</th><td>{site.hM.toFixed(1)} m</td><td>{grid.hM.toFixed(1)} m</td></tr>
        <tr><th>Sun disc now</th><td>{pct(site.sunFrac)}</td><td>{pct(now.sun)}</td></tr>
        <tr><th>Earth disc now</th><td>{pct(site.earthFrac)}</td><td>{pct(now.earth)}</td></tr>
        {metrics.map(([name,format])=><tr key={name}><th>{name}</th><td>{format(site.summary)}</td><td>{format(summary)}</td></tr>)}</tbody>
      </table>
      <p className="v1-note">Atlas uses the {site.tier} terrain chain. Native uses bilinear heights. Both trace to 300 km and count {summary.intervalCount.toLocaleString('en-US')} intervals. This comparison leaves the planner and site unchanged.</p>
      {grid.polarCapSamples>0 && <p className="v1-note">Caution · {grid.polarCapSamples} samples extend past the last pixel centre. The final half-cell tapers to the mean height of the nearest ring. Local relief there is uncertain.</p>}
      {bestTime!==null && <button className="btn" title="Highest sampled Sun with more than 99.9% visible in the native calculation. Only the viewing clock moves." onClick={()=>{
        useStore.getState().setPlaying(false)
        useStore.getState().setTime(bestTime)
      }}>View highest clear Sun</button>}
      <button className="btn" onClick={()=>exportFile('LUNAR-native-skyline.json',JSON.stringify({
        grid,baseline:{tier:site.tier,hM:site.hM,summary:site.summary,elevDeg:Array.from(site.horizon.elevDeg),
          distKm:Array.from(site.horizon.distKm)},criteria,startUTC:new Date(t0Ms),endUTC:new Date(end),
        stepMs,summary,viewUTC:new Date(t),visibleDiscs:now},null,2))}>Save profiles and results</button>
    </>}
  </>}
  </details>
}
