import {useEffect,useState,useRef,useCallback} from 'react'
import {invalidate,useFrame} from '@react-three/fiber'
import {Vector3,type Camera} from 'three'
import {viewFocus,type Focus} from './roaming'
import {levels,stepKm,cameraTest,nearby,changed,tracks,travelled,guardKm,radial,requested,type View} from './viewport'
import {TerrainBank} from './displayReader'
import type {Frame,Packet} from './viewport.worker'
import TerrainWorker from './viewport.worker.ts?worker&inline'
import {useStore} from '../store'

let catalogue:ReturnType<typeof levels>|undefined
export function covers(frame:Frame,v:View,margin=0){
 if(v.south||frame.view.south)return !!v.south&&!!frame.surface.south
 const {ppd,table,bands}=frame.surface
 if(ppd===16)return true
 catalogue??=levels(bands)
 const test=cameraTest(v)
 if(!frame.surface.north&&test([0,0,1],185,5+margin))return false
 for(const p of catalogue.get(ppd)!){
  if(!table[4*(180*p.band.top+p.col)]&&test(p.centre,p.radius,stepKm(ppd)*3+margin))return false
 }
 return true
}
type Listener=(v:View,f:Focus|null)=>void
export function WatchView({onView,cache}:{onView:Listener;cache:boolean}){
 const size=useRef(new Vector3())
 useFrame(({camera,controls,gl})=>{
  const ctl=controls as {enabled?:boolean;target?:Vector3}|null
  const forward=camera.getWorldDirection(size.current)
  const v=cameraView(camera,gl.domElement.width,gl.domElement.height,cache)
  const target=ctl?.target
  if(useStore.getState().view.kind==='globe')v.lean=camera.userData.lean
  // Leave the south cache for displaced local targets or very distant views.
  if(useStore.getState().view.kind==='pole'&&target&&Math.hypot(target.x,target.y,target.z+1737.4)<350&&
     Math.hypot(v.eye[0],v.eye[1],v.eye[2]+1737.4)<1050)v.south=true
  onView(v,viewFocus(camera.position,forward,ctl?.target))
 },-.4)
 return null
}
function cameraView(camera:Camera,width:number,height:number,cache:boolean):View{
 const a=camera.matrixWorld.elements,m=camera.projectionMatrix.elements
 return {eye:[a[12],a[13],a[14]],forward:[-a[8],-a[9],-a[10]],up:[a[4],a[5],a[6]],
  right:[a[0],a[1],a[2]],tx:1/m[0],ty:1/m[5],width,height,quality:useStore.getState().quality,cache}
}
export const qa=()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('tileAudit')==='1'
type Status={url:string;frame?:Frame;loading:boolean;refreshing?:boolean;error?:string;focus?:Focus|null}
export function usePlanet(url:string){
 const handler=useRef<Listener|null>(null)
 const onView=useCallback<Listener>((v,f)=>handler.current?.(v,f),[])
 const [state,update]=useState<Status>({url:'',loading:true})
 const [cache,toggle]=useState(()=>{try{return localStorage.getItem('lunar.large-cache')==='true'}catch{return false}})
 const flip=()=>{try{localStorage.setItem('lunar.large-cache',String(!cache))}catch{/* session only */}toggle(!cache)}
 // Only an entire verified frame is published. A stale message cannot install a partial tile set.
 const live=useRef<View|null>(null)
 const active=useRef<Frame|null>(null)
 useEffect(()=>{
  if(!url)return
  let worker:Worker|undefined,id=0,timer:ReturnType<typeof setTimeout>|undefined
  let last:View|undefined,focus:Focus|null=null,frame:Frame|undefined,pending:View|undefined
  const bank=new TerrainBank()
  let reuse:Frame|undefined,south:Frame|undefined
  // Keep recent meshes only while their exact layer assignments are live.
  // Old views never pin evicted pages or change the texture memory budget.
  let recent:Frame[]=[]
  function remember(next:Frame){
   recent=[next,...recent.filter(old=>old!==next&&old.surface.depth===next.surface.depth&&
    old.surface.north===next.surface.north&&old.surface.keys.every((key,i)=>
     bank.slots.locations.get(key)===old.surface.layers[i]))].slice(0,3)
  }
  let loading=false,refreshing=false
  const show=(error?:string)=>update({url,frame,focus,loading,refreshing,error})
  function failed(reason:string){
   recent=[]
   pending=undefined;refreshing=loading=false
   if(!active.current)frame=undefined
   show(reason);invalidate()
  }
  function submit(){
   timer=undefined
   if(!last)return
   pending=last
   try{
    if(!worker){
     worker=new TerrainWorker()
     worker.onmessage=({data}:{data:Packet&{error?:string}})=>{
      if(data.id!==id||!last)return
      pending=undefined
      if(data.error){failed(data.error);return}
      try{
       const shape=data.shape??reuse?.shape
       if(!shape)throw Error('Missing terrain topology')
       const anchor=data.shape?data.view:reuse!.anchor
       const next={...data,shape,anchor,surface:bank.commit(data.surface,data.view.cache)}
       if(next.view.south)south=next
       else remember(next)
       if(!covers(next,last)){
        // A narrow boundary can move into the frustum during a background load.
        // Keep the old frame immutable while obtaining the final strip.
        submit()
        return
       }
       refreshing=loading=false
       active.current=frame=next
       show();invalidate()
      }catch(e){failed(String(e))}
     }
     worker.onerror=()=>failed('Terrain worker unavailable')
    }
    reuse=frame&&!frame.view.south&&!last.south&&tracks(frame.anchor,last)?frame:undefined
    worker.postMessage({reuse:reuse?.surface.ppd,id:++id,view:last,url,have:[...bank.slots.locations.keys()],cap:bank.cap?.length??0,
     assets:new URL(import.meta.env.BASE_URL+'data/',document.baseURI).href})
   }catch(e){failed(String(e))}
  }
  handler.current=(v,f)=>{
   live.current=v
   if(!v.width||!v.height||last&&!changed(last,v))return
   last=v;focus=f
   if(v.south){
    if(south&&south.view.quality===v.quality&&south.view.cache===v.cache){
     clearTimeout(timer);timer=undefined
     if(pending){id++;pending=undefined}
     active.current=south
     if(frame!==south||loading||refreshing){frame=south;loading=refreshing=false;show()}
     return
    }
    if(pending?.south&&pending.quality===v.quality&&pending.cache===v.cache)return
    if(pending){id++;pending=undefined}
    active.current=null
    if(!loading){loading=true;show()}
    if(timer===undefined)timer=setTimeout(submit,32)
    return
   }
   const warm=recent.find(entry=>(tracks(entry.anchor,v)||nearby(entry.anchor,v))&&covers(entry,v))
   const guard=guardKm(v,warm?.surface.ppd??requested(v))
   const useful=pending&&!pending.south&&(nearby(pending,v)||tracks(pending,v)&&travelled(pending,v)<guard*1.5)
   if(warm){
    active.current=warm
    const refill=radial(v)&&warm.surface.ppd!==16&&travelled(warm.view,v)>guard*.28&&
     !covers(warm,v,guard*.62)
    if(warm!==frame||loading){
     frame=warm;remember(warm);loading=false
     refreshing=!!useful;show()
    }
    // Let an adjacent strip finish even if the camera moved while it
    // downloaded. A new request must never starve a still-useful one.
    if(useful)return
    if(pending){id++;pending=undefined}
    if(!refill){
     clearTimeout(timer);timer=undefined
     if(refreshing){refreshing=false;show()}
     return
    }
   }
   active.current=frame&&covers(frame,v)?frame:null
   const cold=!active.current
   const warmLoad=!cold
   if(loading!==cold||refreshing!==warmLoad){
    loading=cold;refreshing=warmLoad
    show()
   }
   if(useful)return
   if(pending){id++;pending=undefined}
   // Throttle, rather than waiting for the pointer to stop. Keep the last
   // verified level active for as long as it covers every ray.
   if(timer===undefined)timer=setTimeout(submit,48)
  }
  invalidate()
  return ()=>{id++;clearTimeout(timer);worker?.terminate();handler.current=null;active.current=null}
 },[url])
 const current=state.url===url?state:{url,loading:true} as Status
 return {...current,active,live,onView,cache,flip}
}
