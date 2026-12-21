/** Immutable, public LOLA data. No account, query string or keys are sent. */
import { INDEX_SHA,PPD,GITHUB_EDITION,COLS,ROWS } from './identity.ts'
export const nativeCount=ROWS*COLS, boundCount=648, side=514
const bytes=16+32*(nativeCount+boundCount)
export const capThreshold=90-.5/PPD
export function service(config:string|undefined, page:URL, archive=false):string {
  if(archive || !config || !/^https?:$/.test(page.protocol) || ['0','1'].includes(page.searchParams.get('lola')??''))return ''
  try {
    const url=config==='self'?new URL('./',page):new URL(config)
    if(url.username||url.password||url.search||url.hash||
       !(url.protocol==='https:'||url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))return ''
    if(!url.pathname.endsWith('/'))url.pathname+='/'
    return new URL('ldem'+PPD+'-v1/',url).href
  } catch{return ''}
}
export function publicBase(){
  return service(GITHUB_EDITION?'self':import.meta.env.VITE_LUNAR_TERRAIN,new URL(document.baseURI),!!window.lunarArchive)
}
export function east(lon:number){const x=lon-360*Math.floor(lon/360);return x>=360?0:x}
export function region(lat:number,lon:number){
  return Math.min(ROWS-1,Math.floor((90-lat)*PPD/512))*COLS+Math.floor(east(lon)*PPD/512)
}
export function sample(data:Int16Array,key:number,poles:number[],lat:number,lon:number){
  const x=east(lon)*PPD-(key%COLS)*512+.5
  const y=Math.min(180*PPD-.5,Math.max(.5,(90-lat)*PPD))-Math.floor(key/COLS)*512+.5
  const i=Math.floor(x), j=Math.floor(y), u=x-i,v=y-j,k=j*side+i
  const n=(data[k]*(1-u)+data[k+1]*u)*(1-v)+(data[k+side]*(1-u)+data[k+side+1]*u)*v
  const t=Math.max(0,1-(90-Math.abs(lat))*2*PPD)
  return .5*((1-t)*n+t*poles[lat<0?1:0])
}
export async function verify(buffer:ArrayBuffer,expected:string){
  if(!globalThis.crypto?.subtle)throw Error('Use HTTPS or localhost to verify the terrain data.')
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))
  const value=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')
  if(value!==expected)throw Error('LOLA integrity check failed. Check the terrain release.')
}
export function decodeRows(wire:Uint8Array,n=side){
  const count=n*n
  if(wire.length!==2*count)throw Error('Wrong native region length')
  const dn=new Int16Array(count)
  for(let i=0;i<count;i++){
    const z=wire[i]+256*wire[i+count]
    dn[i]=(i%n===0?0:dn[i-1])+((z>>>1)^-(z&1))
  }
  return dn
}
export async function fetchBytes(url:string,n:number,deflated:boolean,signal?:AbortSignal){
  const controller=new AbortController(),cancel=()=>controller.abort()
  if(signal?.aborted)throw Error('Cancelled')
  signal?.addEventListener('abort',cancel)
  const timer=setTimeout(cancel,30000)
  try{
    const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal})
    if(!r.ok||!r.body)throw Error('LOLA data unavailable ('+r.status+').')
    const stream=deflated?r.body.pipeThrough(new DecompressionStream('deflate')):r.body
    const reader=stream.getReader(),data=new Uint8Array(n)
    let used=0
    while(true){
      const part=await reader.read()
      if(part.done)break
      if(used+part.value.length>n){await reader.cancel();throw Error('Unexpected terrain length')}
      data.set(part.value,used)
      used+=part.value.length
    }
    if(used!==n)throw Error('Incomplete terrain response')
    return data.buffer
  } finally {clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}

export async function parallel<T>(list:T[],op:(x:T)=>Promise<void>,limit=6){
  let i=0,failed=false
  async function worker(){
    while(!failed&&i<list.length){
      const item=list[i++]
      try{await op(item)}catch(e){failed=true;throw e}
    }
  }
  await Promise.all(Array.from({length:Math.min(limit,list.length)},worker))
}
export class World {
  readonly poles=[0,0]
  readonly base:string
  private index?:Uint8Array
  private data=new Map<number,Int16Array>()
  private bounds=new Map<number,Int16Array>()
  received=0
  readonly capacity:number
  constructor(base:string,capacity=64){this.base=base;this.capacity=capacity}
  async open(signal?:AbortSignal){
    if(this.index)return
    const buf=await fetchBytes(this.base+'index.bin',bytes,false,signal)
    await verify(buf,INDEX_SHA)
    const view=new DataView(buf)
    this.poles[0]=view.getFloat64(0,true)
    this.poles[1]=view.getFloat64(8,true)
    this.index=new Uint8Array(buf,16)
  }
  async block(key:number,small=false,signal?:AbortSignal){
    if(!this.index||!Number.isInteger(key)||key<0||key>=(small?boundCount:nativeCount))throw Error('Invalid LOLA block')
    const cache=small?this.bounds:this.data,old=cache.get(key)
    if(old){cache.delete(key);cache.set(key,old);return old}
    const offset=32*(key+(small?nativeCount:0))
    const hash=Array.from(this.index.subarray(offset,offset+32),b=>b.toString(16).padStart(2,'0')).join('')
    const buf=await fetchBytes(this.base+(small?'b/':'g/')+key+'.bin',small?102400:2*side*side,true,signal)
    await verify(buf,hash)
    let grid:Int16Array
    if(small){
      grid=new Int16Array(51200)
      const view=new DataView(buf)
      for(let i=0;i<grid.length;i++)grid[i]=view.getInt16(i*2,true)
    }else grid=decodeRows(new Uint8Array(buf))
    this.received++
    cache.set(key,grid)
    if(cache.size>(small?96:this.capacity))cache.delete(cache.keys().next().value!)
    return grid
  }
  async surface(keys:Set<string>,signal:AbortSignal){
    const groups=new Map<number,string[]>()
    for(const key of keys){
      const [,x,y]=key.split('/').map(Number)
      const id=(x>>1)+(y>>1)*COLS
      if(!groups.has(id))groups.set(id,[])
      groups.get(id)!.push(key)
    }
    const result=new Map<string,Int16Array>()
    await parallel([...groups],async([id,names])=>{
      const panel=await this.block(id,false,signal)
      for(const name of names){
        const [,x,y]=name.split('/').map(Number)
        const tile=new Int16Array(258*258)
        for(let j=0;j<258;j++){
          const start=((y%2)*256+j)*side+(x%2)*256
          tile.set(panel.subarray(start,start+258),258*j)
        }
        result.set(name,tile)
      }
    })
    return result
  }
}
