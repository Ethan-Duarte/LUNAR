import SkyWorker from './sky.worker.ts?worker&inline'
import type {GridResult} from '../ui/gridProfile'

export function lookup(base:string,lat:number,lon:number,mast:number,signal:AbortSignal,update:(s:string)=>void){
  return new Promise<GridResult>((resolve,reject)=>{
    const worker=new SkyWorker()
    const stop=()=>{worker.terminate();signal.removeEventListener('abort',cancel)}
    const fail=(s:string)=>{stop();reject(Error(s))}
    const cancel=()=>fail('Trace cancelled.')
    if(signal.aborted)return cancel()
    signal.addEventListener('abort',cancel)
    worker.onmessage=({data})=>{
      if(data.progress){update(data.progress);return}
      if(data.error)return fail(data.error+' Atlas is unchanged. Retry when the terrain host is available.')
      stop()
      resolve(data.result)
    }
    worker.onerror=()=>fail('Could not start the terrain worker. Atlas is unchanged.')
    worker.postMessage({base,lat,lon,mast})
  })
}
