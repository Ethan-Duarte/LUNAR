import {type GlobalDem} from '../lib/globalDem'
import {frameDirection,sampleLevel,type Level,type Terrain} from '../lib/terrain'
import {R_KM,type Vec3} from '../lib/geo'
import {World,region,sample,parallel} from '../world/reader'
import {globeJoin} from './globeJoin'
import {cameraFrame,windowSpec,polarDistance,ROAM,PITCH,POLAR_KEEP,type Focus} from './roaming'

const R=1000*R_KM,deg=180/Math.PI
function smooth(a:number,b:number,x:number){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return t*t*(3-2*t)
}
export interface Backdrop {global:GlobalDem;polar:Level}
export type ViewRequest={id:number;focus:Focus;segments:[number,number];quick:boolean}
export type Completed={id:number;focus:Focus;tile:Terrain;count:number;quick:boolean}

/** Resample the verified grid in a tangent chart in the display worker.
 * The older mesh stays up until this entire chart can replace it. */
export async function rollingGrid(world:World,back:Backdrop,request:ViewRequest,signal:AbortSignal):Promise<Completed>{
  const {id,focus,segments,quick}=request
  const frame=cameraFrame(focus),{size,edge,inner,outer}=windowSpec(focus,quick)
  const n=size*size,lat=new Float64Array(n),lon=new Float64Array(n),keys=new Set<number>()
  const h=new Float32Array(n)
  await world.open(signal)
  signal.throwIfAborted()
  const {ax,ay,up}=frame
  const stride=4*R*R
  // Cache angular coordinates to avoid a second trigonometric pass.
  for(let row=0,i=0;row<size;row++){
    const y=edge-row*PITCH
    for(let col=0;col<size;col++,i++){
      const x=col*PITCH-edge,rr=x*x+y*y,d=1/(stride+rr)
      const a=4*R*x*d,b=4*R*y*d,c=(stride-rr)*d
      const dx=ax[0]*a+ay[0]*b+up[0]*c,dy=ax[1]*a+ay[1]*b+up[1]*c,dz=ax[2]*a+ay[2]*b+up[2]*c
      if(Math.max(Math.abs(x),Math.abs(y))>=outer||polarDistance(dx,dy,dz)<=POLAR_KEEP){
        lat[i]=NaN
        continue
      }
      lat[i]=Math.atan2(dz,Math.hypot(dx,dy))*deg
      lon[i]=Math.atan2(dy,dx)*deg
      keys.add(region(lat[i],lon[i]))
    }
  }
  const panels=new Map<number,Int16Array>()
  if(keys.size>360)throw Error('View needs more than two full longitude rings')
  await parallel([...keys],async key=>{panels.set(key,await world.block(key,false,signal))})
  signal.throwIfAborted()
  // Match the coarse polar surface as it tapers to the displaced globe.
  // The inner 80 m chart remains drawn by its original renderer.
  const join=globeJoin(back.global,segments)
  const background=(dir:Vec3,q:number)=>{
    const coarse=back.polar
    if(q>=coarse.xMax-2000)return join(dir)
    const s=2*R/(1-dir[2])
    const v=sampleLevel(coarse,s*dir[1],s*dir[0])
    if(!Number.isFinite(v))return join(dir)
    const w=smooth(coarse.xMax*.835,coarse.xMax-2000,q)
    return w>0?v+(join(dir)-v)*w:v
  }
  const nearPole=focus.lat< -70
  for(let row=0,i=0;row<size;row++){
    const y=edge-row*PITCH
    for(let col=0;col<size;col++,i++){
      const x=col*PITCH-edge
      const r=Math.max(Math.abs(x),Math.abs(y))
      let z=0
      if(Number.isFinite(lat[i])){
        const k=region(lat[i],lon[i])
        z=sample(panels.get(k)!,k,world.poles,lat[i],lon[i])
      }
      if(nearPole||r>inner){
        const dir=frameDirection(frame,x,y,R),q=polarDistance(...dir)
        const mix=(1-smooth(inner,outer,r))*smooth(POLAR_KEEP,POLAR_KEEP+4200,q)
        if(mix<1)z=mix*z+(1-mix)*background(dir,q)
      }
      h[i]=z
    }
  }
  const half=edge+PITCH/2
  const level={h,pixel:PITCH,size,xMin:-half,xMax:half,yMin:-half,yMax:half}
  const tile={id:ROAM,kind:ROAM,frame,radiusM:R,levels:[level]}
  return {id,focus,tile,count:keys.size,quick}
}
