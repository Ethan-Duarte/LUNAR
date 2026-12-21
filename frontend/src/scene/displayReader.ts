import {World,fetchBytes,verify,decodeRows,parallel,side,east} from '../world/reader'
import {Slots} from './resident'
import {INDEX_SHA,COLS,PPD,GITHUB_EDITION,PAGES_PINS} from '../world/identity'
import {levels,selectPages,type View,type Catalogue,type Page,type Level} from './viewport'

const version=GITHUB_EDITION?"display64-v1":"display-v1"
export const DISPLAY_PIN=GITHUB_EDITION?PAGES_PINS.display:{"bytes": 114459, "sha256": "21468fc000945ac0031b826bb3167987f49edd9f126ba7402e1135d13ae10965"}
const cells=side*side
export interface Surface {
 ppd:Level;required:number;count:number;table:Uint8Array;dn:Int16Array;poles:number[];north?:Int16Array;rows?:Int16Array[];south?:Int16Array
}
export class Display {
 world:World
 base:string
 catalogue?:Catalogue
 pages?:ReturnType<typeof levels>
 cache=new Map<number,Int16Array[]>()
 readonly large:boolean
 constructor(url:string,large:boolean){
  this.large=large
  this.world=new World(url,large?80:48)
  this.base=new URL('../'+version+'/',url).href
 }
 async open(signal:AbortSignal){
  await this.world.open(signal)
  if(this.catalogue)return
  const buf=await fetchBytes(this.base+'index.json',DISPLAY_PIN.bytes,false,signal)
  await verify(buf,DISPLAY_PIN.sha256)
  const index:Catalogue=JSON.parse(new TextDecoder().decode(buf))
  if(index.version!==version||index.source!==INDEX_SHA)throw Error('Wrong terrain release')
  this.pages=levels(index.bands)
  this.catalogue=index
 }
 async group(p:Page,signal:AbortSignal){
  if(p.band.start===-1)return [await this.world.block(p.band.top/(256/PPD)*COLS+p.x,false,signal)]
  const k=p.band.start+(p.x>>2)
  const old=this.cache.get(k)
  if(old){this.cache.delete(k);this.cache.set(k,old);return old}
  const n=Math.min(4,p.band.count-4*(p.x>>2))
  const data=await fetchBytes(this.base+k+'.bin',n*2*cells,true,signal)
  await verify(data,this.catalogue!.hashes[k])
  const values=Array.from({length:n},(_,i)=>decodeRows(new Uint8Array(data,i*2*cells,2*cells)))
  this.cache.set(k,values)
  if(this.cache.size>(this.large?24:12))this.cache.delete(this.cache.keys().next().value!)
  return values
 }
 async read(view:View,signal:AbortSignal,have=new Set<number>()){
  await this.open(signal)
  const {pages,ppd,required}=selectPages(view,this.pages!)
  const table=new Uint8Array(180*90*4)
  // IDs include the physical display level. Overlapping lat/lon at another
  // scale must never alias a cached page.
  const keys=pages.map(p=>ppd*16200+180*p.band.top+p.col)
  const fresh=keys.filter(k=>!have.has(k))
  const packed=new Map(fresh.map((key,i)=>[key,i]))
  const dn=new Int16Array(cells*fresh.length)
  const groups=new Map<number,number[]>()
  pages.forEach((p,i)=>{
   const k=p.band.start<0?-1-p.band.top/(256/PPD)*COLS-p.x:p.band.start+(p.x>>2)
   if(!have.has(keys[i])){
    if(!groups.has(k))groups.set(k,[])
    groups.get(k)!.push(i)
   }
   for(let j=p.band.top;j<p.band.bottom;j++)for(let x=p.col;x<Math.min(180,p.col+p.span);x++){
    table.set([i+1,p.band.stride,p.col,p.band.top],4*(j*180+x))
   }
  })
  await parallel([...groups.values()],async ids=>{
   const data=await this.group(pages[ids[0]],signal)
   for(const i of ids){
    const p=pages[i]
    dn.set(data[p.band.start<0?0:p.x%4],packed.get(keys[i])!*cells)
   }
  })
  return {keys,fresh,south:undefined as Int16Array|undefined,polar:false,north:undefined as Int16Array|undefined,ppd,required,count:pages.length,dn,table,poles:this.world.poles,bands:this.catalogue!.bands}
 }
}
/** Metres, cell centred. Vertical neighbours may have different longitude strides. */
export function displayMetres(s:Surface,lat:number,lon:number){
 if(s.ppd===16)return NaN
 const x=east(lon),y=(90-lat)*s.ppd-.5,i=Math.floor(y)
 function line(row:number){
  const r=Math.max(0,Math.min(row,s.ppd*180-1))
  const cell=4*(Math.floor(r/(2*s.ppd))*180+Math.floor(x/2))
  const l=s.table[cell]-1
  if(l<0)return NaN
  const u=(x-2*s.table[cell+2])*s.ppd/s.table[cell+1]+.5,j=Math.floor(u)
  const k=l*cells+(r-2*s.table[cell+3]*s.ppd+1)*side+j
  const data=s.rows?.[l]??s.dn,idx=s.rows?k-l*cells:k
  return data[idx]+(u-j)*(data[idx+1]-data[idx])
 }
 const a=line(i),b=line(i+1),v=a+(y-i)*(b-a)
 const f=Math.min(1,2*s.ppd*(90-Math.abs(lat)))
 return .5*(v*f+s.poles[lat<0?1:0]*(1-f))
}

// Only the main thread commits residency. A cancelled worker cannot evict data
// currently referenced by a material or a pick ray.
export type Delta=Awaited<ReturnType<Display['read']>>
export class TerrainBank {
 readonly slots=new Slots()
 private data:Int16Array[]=[]
 cap?:Int16Array
 commit(s:Delta,large:boolean){
  if(s.dn.length!==s.fresh.length*cells)throw Error('Incomplete terrain transfer')
  const incoming=new Map(s.fresh.map((key,i)=>[key,i]))
  if(s.keys.some(k=>!this.slots.locations.has(k)&&!incoming.has(k)))throw Error('Stale terrain delta')
  const cap=s.north??this.cap
  if(s.polar&&cap?.length!==(s.ppd*12)**2)throw Error('Wrong polar level')
  // A Large → Normal capacity reduction can renumber every slot. Snapshot
  // the intended arrays before dropping the old index or overwriting layers.
  const sources=s.keys.map(key=>{
   const j=incoming.get(key)
   return j===undefined?this.data[this.slots.locations.get(key)!]:s.dn.slice(j*cells,(j+1)*cells)
  })
  const layers=this.slots.place(s.keys,large?250:226,large?80:48)
  this.data.length=this.slots.depth
  const rows:Int16Array[]=[]
  layers.forEach((slot,i)=>{
   rows[slot]=this.data[slot]=sources[i]
  })
  const table=s.table.slice()
  for(let i=0;i<table.length;i+=4)if(table[i])table[i]=1+layers[table[i]-1]
  this.cap=cap
  return {...s,table,layers,rows,depth:Math.max(1,this.slots.depth),dn:new Int16Array(0),north:s.polar?cap:undefined}
 }
}
