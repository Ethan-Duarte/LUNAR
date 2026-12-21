import {Display,type TerrainBank,type Delta} from './displayReader'
import {readSouth} from './south'
import {northData} from './north'
import {cameraTest,guardKm} from './viewport'
import {mesh} from './viewportMesh'
import type {View} from './viewport'
export type Frame={anchor:View;id:number;view:View;surface:ReturnType<TerrainBank['commit']>;shape:ReturnType<typeof mesh>}
let reader:Display|undefined,cancel:AbortController|undefined
export type Packet=Omit<Frame,'surface'|'anchor'|'shape'> & {surface:Delta;shape?:Frame['shape']}
self.onmessage=async({data}:{data:{reuse?:number;url:string;assets:string;have:number[];cap:number;id:number;view:View}})=>{
 const {url,id,view}=data
 cancel?.abort()
 cancel=new AbortController()
 const signal=cancel.signal
 try{
  if(!reader||reader.large!==view.cache||url!==reader.world.base)reader=new Display(url,view.cache)
  const surface=await reader.read(view,signal,new Set(data.have))
  if(signal.aborted)return
  if(view.south)surface.south=await readSouth(data.assets,signal)
  else if(surface.ppd>16&&cameraTest(view)([0,0,1],185,guardKm(view,surface.ppd))){
   const size=surface.ppd*12
   surface.polar=true
   if(data.cap!==size*size)surface.north=await northData(data.assets,surface.ppd,signal)
   if(signal.aborted)return
  }
  const shape=data.reuse===surface.ppd?undefined:mesh(view,surface.ppd)
  self.postMessage({id,view,surface,shape},{transfer:[...(surface.south?[surface.south.buffer]:[]),...(surface.north?[surface.north.buffer]:[]),surface.table.buffer,surface.dn.buffer,...(shape?[shape.positions.buffer,shape.indices.buffer]:[])]})
 }catch(e){
  if(!signal.aborted){cancel?.abort();self.postMessage({id,error:String(e)})}
 }
}
