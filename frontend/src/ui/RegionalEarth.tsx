import { useEffect, useState } from 'react'
import { readAsset } from '../lib/assets'
import { spProject } from '../lib/geo'
import { SEARCH_RADIUS_KM } from '../lib/finder'
import { decodePng } from '../lib/terrain'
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

export function RegionalEarth({lat,lon}:{lat:number,lon:number}) {
  const [grid,setGrid]=useState<Grid|null|undefined>()
  useEffect(()=>{
    let active=true
    loadGrid(import.meta.env.BASE_URL+'data/').then(v=>{if(active)setGrid(v)},()=>{if(active)setGrid(null)})
    return ()=>{active=false}
  },[])
  if(grid===undefined)return <p>Reading the regional map…</p>
  if(!grid)return <p>Regional map unavailable. The site calculation is independent.</p>
  const sample=mapSample(grid,lat,lon)
  if(!sample)return <p>No regional value in the south polar search area.</p>
  return <p data-testid="map-context"><strong>Find map · Any Earth {discPercent(sample.centre)}</strong><br/>
    Each cell covers about {Math.round(grid.pixel_m)} m across. The {sample.count} valid cells in this 3 × 3 area span {discPercent(sample.min)} to {discPercent(sample.max)}.
    This long-term NASA layer has its own dates and terrain. The range shows spatial variation.</p>
}
