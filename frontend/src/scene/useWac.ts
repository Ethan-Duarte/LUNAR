import {useEffect,useMemo,useRef,type RefObject} from 'react'
import {invalidate,useFrame} from '@react-three/fiber'
import * as T from 'three'
import {R_KM} from '../lib/geo'
import {publicBase} from '../world/reader'
import {changed,type View} from './viewport'
import {Slots} from './resident'
import {qa} from './usePlanet'
import {cameraTestForPhoto,planWac,sideWac,wacBudget} from './wac'
import PhotoWorker from './wac.worker.ts?worker&inline'

type Response={id:number;tiles:Record<number,Uint8Array>;error?:string}
const pixels=sideWac*sideWac

/** Retain the last complete photo atlas during edge prefetch. Independent
 * of height data, picking, ephemerides and the observer's terrain. */
export class Imagery {
 private readonly slots=new Slots()
 private readonly root:string
 private readonly capacity:number
 private worker?:Worker
 private timer?:ReturnType<typeof setTimeout>
 private fetching:number[]=[]
 private seq=0
 private last?:View
 private selection=''
 private keys:number[]=[]
 pages?:T.DataArrayTexture
 readonly lookup=new T.DataTexture(new Uint8Array(1200),60,20,T.RedFormat)
 active=false
 pending=false
 strength=0
 uploaded=0
 error=''
 constructor(root:string,large:boolean){
  this.root=root?new URL('../wac-v1/',root).href:''
  this.capacity=wacBudget(large)
  this.lookup.needsUpdate=true
 }
 private fail(msg:string){
  this.fetching=[];this.error=msg;this.pending=false
  invalidate()
 }
 private load(){
  this.timer=undefined
  const keys=this.keys.filter(k=>!this.slots.locations.has(k))
  if(!keys.length)return
  try{
   if(!this.worker){
    this.worker=new PhotoWorker()
    this.worker.onerror=()=>this.fail('Image worker unavailable')
    this.worker.onmessage=({data}:{data:Response})=>{
     if(data.id!==this.seq)return
     if(data.error){this.fail(data.error);return}
     this.fetching=[]
     try{this.commit(data.tiles)}catch(e){this.fail(String(e))}
    }
   }
   this.fetching=keys
   this.worker.postMessage({url:this.root,id:this.seq,keys})
  }catch(e){this.fail(String(e))}
 }
 private commit(tiles:Response['tiles']){
  if(this.keys.some(k=>!this.slots.locations.has(k)&&tiles[k]?.length!==pixels))throw Error('Incomplete WAC response')
  if(!this.pages){
   const tex=new T.DataArrayTexture(new Uint8Array(this.capacity*pixels),sideWac,sideWac,this.capacity)
   tex.format=T.RedFormat;tex.magFilter=tex.minFilter=T.LinearFilter
   this.pages=tex
  }
  const layers=this.slots.place(this.keys,this.capacity,this.capacity)
  let dirty=false
  this.keys.forEach((k,i)=>{
   if(!tiles[k])return
   this.pages!.image.data!.set(tiles[k],pixels*layers[i])
   this.pages!.addLayerUpdate(layers[i])
   this.uploaded++;dirty=true
  })
  if(dirty)this.pages.needsUpdate=true
  const table=this.lookup.image.data!
  table.fill(0)
  for(const [key,i] of this.slots.locations)table[key]=i+1
  this.lookup.needsUpdate=true
  this.pending=false;this.active=true
  invalidate()
 }
 update(v:View|null,enabled:boolean){
  if(!v||!this.root)return
  if(enabled&&this.last&&!changed(this.last,v))return
  this.last=enabled?v:undefined
  const scale=2*v.ty*Math.max(0,Math.hypot(...v.eye)-R_KM-12)/v.height
  this.strength=1-T.MathUtils.smoothstep(scale,.135,.49)
  const keys=enabled?planWac(v):[]
  const signature=keys.slice().sort((a,b)=>a-b).join(',')
  // A guard can become required without changing the list of keys.
  const test=cameraTestForPhoto(v)
  this.active=keys.length>0&&keys.every(k=>this.slots.locations.has(k)||!test(k))
  if(signature===this.selection)return
  this.selection=signature;this.keys=keys;this.error=''
  const missing=keys.filter(k=>!this.slots.locations.has(k))
  if(this.fetching.length&&missing.length&&missing.every(k=>this.fetching.includes(k)))return
  this.seq++;this.fetching=[]
  this.pending=missing.length>0
  if(!this.pending){
   clearTimeout(this.timer);this.timer=undefined
   return
  }
  // Preserve the first deadline across successive camera updates.
  this.timer??=setTimeout(()=>this.load(),32)
 }
 status(){
  return {active:this.active,pending:this.pending,uploaded:this.uploaded,resident:this.slots.locations.size,
   keys:this.keys,capacity:this.capacity,strength:this.strength,error:this.error}
 }
 dispose(){
  clearTimeout(this.timer);this.timer=undefined;this.fetching=[];this.seq++;this.worker?.terminate()
  this.worker=undefined;this.last=undefined;this.selection=''
  this.pages?.dispose();this.lookup.dispose()
 }
}
export function useWac(live:RefObject<View|null>,large:boolean,natural:boolean,notify:(state:string)=>void){
 const atlas=useMemo(()=>new Imagery(publicBase(),large),[large])
 const shown=useRef('')
 useFrame(()=>{
  atlas.update(live.current,natural)
  const label=natural&&atlas.active&&atlas.strength>0?' · WAC 100 m':atlas.error?' · Base color':''
  if(shown.current!==label){shown.current=label;notify(label)}
 },-.3)
 useEffect(()=>{
  const w=window as Window&{lunarImagery?:()=>unknown}
  if(qa())w.lunarImagery=()=>atlas.status()
  return ()=>{delete w.lunarImagery;atlas.dispose();shown.current='';notify('')}
 },[atlas,notify])
 return atlas
}
