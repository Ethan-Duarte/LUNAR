import {fetchBytes,parallel,verify} from '../world/reader'
import {sideWac,wacPin} from './wac'

let catalogue:[number,string][]|undefined
let abort:AbortController|undefined
self.onmessage=async({data}:{data:{url:string;id:number;keys:number[]}})=>{
 abort?.abort()
 const txn=new AbortController()
 abort=txn
 const {signal}=txn,{id,url,keys}=data
 if(!keys.length)return
 try{
  if(!catalogue){
   const index=await fetchBytes(url+'index.json',wacPin.bytes,false,signal)
   await verify(index,wacPin.sha)
   catalogue=JSON.parse(new TextDecoder().decode(index)).tiles
  }
  const tiles:Record<number,Uint8Array>={}
  const ctx=new OffscreenCanvas(sideWac,sideWac).getContext('2d',{willReadFrequently:true})
  if(!ctx)throw Error('Image decode unavailable')
  await parallel(keys,async key=>{
   const [length,hash]=catalogue![key]
   const source=await fetchBytes(url+key+'.webp',length,false,signal)
   await verify(source,hash)
   if(signal.aborted)return
   const bitmap=await createImageBitmap(new Blob([source],{type:'image/webp'}),{colorSpaceConversion:'none'})
   try{
    if(signal.aborted)return
    if(bitmap.width!==sideWac||bitmap.height!==sideWac)throw Error('Unexpected WAC tile dimensions')
    ctx.clearRect(0,0,sideWac,sideWac)
    ctx.drawImage(bitmap,0,0)
    const rgba=ctx.getImageData(0,0,sideWac,sideWac).data
    const dn=new Uint8Array(sideWac*sideWac)
    for(let i=0;i<dn.length;i++)dn[i]=rgba[4*i+3]?Math.max(1,rgba[4*i]):0
    tiles[key]=dn
   }finally{bitmap.close()}
  },2)
  if(!signal.aborted)self.postMessage({id,tiles},{transfer:Object.values(tiles).map(d=>d.buffer)})
 }catch(e){
  if(!signal.aborted){txn.abort();self.postMessage({id,error:String(e)})}
 }
}
