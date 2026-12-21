import {World} from '../world/reader'
import {rollingGrid,type Backdrop,type ViewRequest} from './roamingGrid'
let back:Backdrop, world:World, active:AbortController|undefined
self.onmessage=async({data})=>{
  if(data.setup){
    back=data.setup
    world=new World(data.endpoint)
    return
  }
  active?.abort()
  if(data.stop)return
  const ctrl=active=new AbortController()
  const job:ViewRequest=data
  try {
    for(const quick of job.quick?[true,false]:[false]){
      const out=await rollingGrid(world,back,{...job,quick},ctrl.signal)
      if(ctrl.signal.aborted)return
      self.postMessage(out,{transfer:[out.tile.levels[0].h.buffer]})
    }
  } catch(error){
    if(!ctrl.signal.aborted)self.postMessage({id:job.id,error:error instanceof Error?error.message:'Terrain unavailable'})
  }
}
