import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import type {GlobalDem} from '../lib/globalDem'
import type {Terrain} from '../lib/terrain'
import {polarCore,polarDistance,POLAR_KEEP,rearmKm,separation,type Focus} from './roaming'
import type {Completed} from './roamingGrid'
import RoamingWorker from './roaming.worker.ts?worker&inline'

interface Display {
  state:'loading'|'ready'|'fallback'|'regional'
  tile?:Terrain
  ppd?:number
  message:string
  focus?:Focus
}
const same=(a:Focus|null,b:Focus|null)=>a===b||!!a&&!!b&&
  a.wide===b.wide&&separation(a,b)<rearmKm(a)

/** Keep the previous surface visible until a whole replacement is ready.
 * Coalesce movement, terminate obsolete jobs and ignore late worker messages. */
export function useRoaming(endpoint:string,global:GlobalDem|null,polar:Terrain|null,segments:[number,number]){
  const config=useMemo(()=>({endpoint,global,polar,segments}),[endpoint,global,polar,segments])
  const [cached,setCached]=useState<{config:typeof config;display:Display|null}|null>(null)
  const view=cached?.config===config?cached.display:null
  const handler=useRef<((f:Focus|null)=>void)|null>(null)
  const onFocus=useCallback((f:Focus|null)=>handler.current?.(f),[])
  useEffect(()=>{
    const {endpoint,global,polar,segments}=config
    const show=(display:Display|null)=>setCached({config,display})
    if(!endpoint||!global||!polar)return
    let worker:Worker|undefined,issued:Focus|null=null,latest:Focus|null=null
    let timer:ReturnType<typeof setTimeout>|undefined,id=0
    let visible:Completed|undefined,regional=false
    function fail(reason:string){
      visible=undefined
      show({state:'fallback',message:reason})
    }
    function begin(){
      timer=undefined
      if(!latest||polarCore(latest)||same(issued,latest))return
      issued=latest
      if(!worker){
        try{worker=new RoamingWorker()}
        catch{fail('Unable to start the terrain worker');return}
        worker.onmessage=({data}:{data:Completed&{error?:string}})=>{
          if(data.id!==id)return
          if(data.error){fail(data.error);return}
          visible=data
          const fine=polarDistance(...data.tile.frame.up)<POLAR_KEEP
          show({state:data.quick?'loading':'ready',tile:data.tile,focus:data.focus,ppd:256,
            message:data.quick?'Extending view…':fine?'80 m polar centre · Following camera':'Following camera'})
        }
        worker.onerror=()=>{
          worker?.terminate()
          worker=undefined
          if(issued)fail('Unable to run the terrain worker')
        }
        worker.postMessage({endpoint,setup:{global,polar:polar!.levels[0]}})
      }
      const covered=visible&&separation(visible.focus,issued)<visible.tile.levels[0].xMax*.0007
      show({state:'loading',tile:visible?.tile,focus:visible?.focus,ppd:covered?256:undefined,message:'Loading camera terrain…'})
      worker.postMessage({id:++id,focus:issued,segments,quick:!covered})
    }
    handler.current=(target)=>{
      latest=target
      const isRegional=!!target&&polarCore(target)
      if(!target||isRegional){
        if(!issued&&!timer&&regional===isRegional)return
        clearTimeout(timer)
        timer=undefined
        regional=isRegional
        issued=null
        visible=undefined
        ++id
        worker?.postMessage({stop:true})
        show(isRegional?{state:'regional',message:'South pole · 80 m chart'}:null)
        return
      }
      regional=false
      if(same(issued,target)||timer)return
      timer=setTimeout(begin,110)
    }
    return ()=>{
      ++id
      handler.current=null
      clearTimeout(timer)
      worker?.terminate()
    }
  },[config])
  return {view,onFocus}
}
