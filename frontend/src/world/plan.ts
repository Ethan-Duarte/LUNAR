import {localFrame,upVector} from '../lib/geo'
import type {HeightSource} from '../lib/terrain'
import {assessLinks,type EngineeringSettings} from '../lunar/engineering'
import type {Facility} from '../lunar/network'
import {INDEX_SHA,PPD,PRODUCT_VERSION} from './identity'
import {World,region,sample,parallel} from './reader'

export const terrainRecord={
  schema:'lunar-world-'+PPD+'-1',status:'computed',sha256:INDEX_SHA,
  source:'NASA PDS LRO LOLA '+PRODUCT_VERSION,frame:'Mean Earth/Polar Axis of DE421',
  northFirst:true,eastPositive:true,pixelsPerDegree:PPD,radiusM:1737400,
  policy:'Bilinear, signed 0.5 m steps, wrap east, final polar half-cell to nearest ring mean',
  slope:'Central differences one equatorial sample in local north and east',
  integrity:'SHA-256 of the index of uncompressed wire hashes, including polar mean values'
} as const

const deg=180/Math.PI
function direction(x:number,y:number,z:number){
  return [Math.atan2(z,Math.hypot(x,y))*deg,Math.atan2(y,x)*deg] as const
}

/** Same distance, endpoints and chord samples as the Atlas link check. The
 * first pass discovers additional regions without making a clearance decision. */
export async function nativeGround(world:World,facilities:Facility[],settings:EngineeringSettings){
  await world.open()
  const needed=new Set<number>(),held=new Map<number,Int16Array>()
  let discovering=true
  const read=(x:number,y:number,z:number)=>{
    const [lat,lon]=direction(x,y,z),id=region(lat,lon),panel=held.get(id)
    if(!panel){
      if(!discovering)throw Error('Incomplete native link coverage.')
      needed.add(id)
      return NaN
    }
    return sample(panel,id,world.poles,lat,lon)
  }
  async function fill(){
    if(held.size+needed.size>256)throw Error('Layout spans too many terrain regions. Use a smaller study area.')
    await parallel([...needed],async id=>{held.set(id,await world.block(id))})
    needed.clear()
  }
  const source:HeightSource={terrains:[],global:null,sampleWorld:read}
  function slope(f:Facility){
    const {e,n,u}=localFrame(f.lat,f.lon),angle=1/(PPD*deg)
    function height(d:number[],sign:number){
      const c=Math.cos(angle),s=sign*Math.sin(angle)
      return read(u[0]*c+d[0]*s,u[1]*c+d[1]*s,u[2]*c+d[2]*s)
    }
    return Math.atan2(Math.hypot(height(e,1)-height(e,-1),height(n,1)-height(n,-1)),2*1737400*angle)*deg
  }
  for(const f of facilities){read(...upVector(f.lat,f.lon));slope(f)}
  await fill()
  const initial=assessLinks(facilities,source,settings)
  const retry=needed.size>0
  if(retry)await fill()
  discovering=false
  return {links:retry?assessLinks(facilities,source,settings):initial,slopes:facilities.map(slope)}
}
