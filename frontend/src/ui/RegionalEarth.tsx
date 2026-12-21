import { useEffect, useState, useRef } from 'react'
import { readAsset } from '../lib/assets'
import { spProject } from '../lib/geo'
import { SEARCH_RADIUS_KM } from '../lib/finder'
import { compareCell, nativeCell, nativeHours, type NativeResult } from '../lib/nativeEarth'
import { decodePng, type HeightSource } from '../lib/terrain'
import { discPercent } from './observationFormat'

type Grid = { size:number, pixel_m:number, x_min_m:number, y_max_m:number, radius:number, values:Uint8Array }

// Read precisely the preview cells used in Find. Limit the extra memory to one
// byte per cell after decoding and only allocate while this check is open.
async function loadGrid(root:string):Promise<Grid> {
  const meta = await (await readAsset(root+'terrain/sp_meta.json')).json()
  const {size,pixel_m,x_min_m,y_max_m}=meta.levels[0]
  const image = await decodePng(root+'layers/earth_avg.png')
  if(image.width!==size || image.height!==size || !(pixel_m>0))
    throw Error('Regional map size mismatch')
  const values=new Uint8Array(size*size)
  for(let i=0;i<values.length;i++) values[i]=image.data[i*4]
  return {size,pixel_m,x_min_m,y_max_m,radius:meta.radius_m,values}
}

export function mapSample(g:Grid,lat:number,lon:number) {
  const [x,y]=spProject(lat,lon,g.radius)
  const c=Math.floor((x-g.x_min_m)/g.pixel_m), r=Math.floor((g.y_max_m-y)/g.pixel_m)
  const at=(i:number,j:number)=>{
    if(i<0||j<0||i>=g.size||j>=g.size)return null
    const v=g.values[i*g.size+j]
    return v<=250?v/250:null
  }
  const centre=at(r,c)
  if(centre===null || Math.hypot(x,y)>SEARCH_RADIUS_KM*1000)return null
  const valid:number[]=[]
  for(let i=r-1;i<=r+1;i++)for(let j=c-1;j<=c+1;j++){
    const v=at(i,j)
    if(v!==null)valid.push(v)
  }
  return {centre,count:valid.length,min:Math.min(...valid),max:Math.max(...valid)}
}

type Props={lat:number,lon:number,height:number,source:HeightSource}

export function RegionalEarth({lat,lon,height,source}:Props) {
  const [grid,setGrid]=useState<Grid|null|undefined>()
  useEffect(()=>{
    let active=true
    loadGrid(import.meta.env.BASE_URL+'data/').then(v=>{if(active)setGrid(v)},()=>{if(active)setGrid(null)})
    return ()=>{active=false}
  },[])
  const check = <NativeComparison key={lat+"/"+lon+"/"+height} lat={lat} lon={lon} height={height} source={source}/>
  if(grid===undefined)return <p>Reading the regional map…</p>
  if(!grid)return <><p>Regional map unavailable. The site calculation is independent.</p>{check}</>
  const sample=mapSample(grid,lat,lon)
  if(!sample)return <><p>No regional value in the south polar search area.</p>{check}</>
  return <><p data-testid="map-context"><strong>Find map · Any Earth {discPercent(sample.centre)}</strong><br/>
    Each cell covers about {Math.round(grid.pixel_m)} m across. The {sample.count} valid cells in this 3 × 3 area span {discPercent(sample.min)} to {discPercent(sample.max)}.
    This long-term NASA layer has its own dates and terrain. The range shows spatial variation.</p>{check}</>
}

function NativeComparison({lat,lon,height,source}:Props){
  const [result,setResult]=useState<NativeResult|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const running=useRef<AbortController|null>(null)
  useEffect(()=>()=>running.current?.abort(),[])
  const cell=nativeCell(lat,lon)
  if(!cell)return <p>The 60 m Earth check covers 85° S to the south pole.</p>
  const percent=(fraction:number)=>(fraction*100).toFixed(2)+'%'
  const change=(fraction:number)=>(fraction>0?'+':'')+(fraction*100).toFixed(2)+' pp'
  async function run(){
    if(!cell || running.current)return
    const controller=new AbortController()
    running.current=controller
    setBusy(true)
    setError('')
    try{
      const comparison=await compareCell(cell,height,source,controller.signal)
      if(!controller.signal.aborted)setResult(comparison)
    }catch(e){
      if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Earth check unavailable.')
    }finally{
      running.current=null
      if(!controller.signal.aborted)setBusy(false)
    }
  }
  return <section aria-label="60 m Earth comparison">
    {!result && <>
      <p>Check any part of Earth against the 2016 LOLA map at the nearest 60 m pixel centre. Loads 51 MB on demand.</p>
      <button type="button" disabled={busy || !source.global} onClick={run}>
        {busy?'Checking 163,048 hours…':!source.global?'Waiting for global terrain…':'Compare Earth at 60 m'}
      </button>
    </>}
    {error && <p role="alert">{error}</p>}
    {result && <div role="status" data-testid="earth60-result">
      <p><strong>Any Earth · 60 m check</strong><br/>
        Pixel {result.row}, {result.col} · {Math.abs(result.lat).toFixed(5)}° S, {Math.abs(result.lon).toFixed(5)}° {result.lon>=0?'E':'W'}</p>
      <table className="v1-table">
        <thead><tr><th>Source</th><th>Visible</th><th>Δ from map</th></tr></thead>
        <tbody>
          <tr><th scope="row">NASA map</th><td>{percent(result.map)}</td><td>—</td></tr>
          <tr><th scope="row">Surface</th><td>{percent(result.surface/nativeHours)}</td><td>{change(result.surface/nativeHours-result.map)}</td></tr>
          {height>0 && <tr><th scope="row">{height} m</th><td>{percent(result.observer/nativeHours)}</td><td>{change(result.observer/nativeHours-result.map)}</td></tr>}
        </tbody>
      </table>
      {height>0 && <p>Raising the observer by {height} m changes visibility by {change((result.observer-result.surface)/nativeHours)}.</p>}
      <p>The map at this pixel and its neighbors spans {percent(result.localRange[0])} to {percent(result.localRange[1])}.</p>
      {result.near>nativeHours/2 && <p><strong>Nearby terrain matters here.</strong> For {percent(result.near/nativeHours)} of hours, terrain within 500 m sets the skyline on the bearing nearest Earth’s centre. Small height errors can shift the result.</p>}
      <p>Differences are in percentage points. LUNAR uses hourly samples from January 2024 for 18.6 years on a 2017 LOLA crop with regional and global terrain beyond it. The 2016 map uses earlier terrain. Its exact dates and receiver height are unspecified.</p>
      <p>This check leaves your study unchanged. Seeing Earth’s edge does not establish a station link.</p>
    </div>}
  </section>
}
