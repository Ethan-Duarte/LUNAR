import { afterEach, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { lolaReader, parseManifest, tileCoord, tileMetres } from './lolaTiles'
import { localEnabled } from './useLolaSurface'

const manifest = {
  format:'lunar-lola-v1', ppd:[32,64,128,256], size:256, gutter:1, scale:.5, radius:1737400,
  encoding:'int16-le', frame:'Mean Earth/Polar Axis of DE421', origin:'0E,90N',
  registration:'pixel centres. eastward columns and southward rows',
}
afterEach(()=>vi.unstubAllGlobals())

it('limits portable access to explicit, served loopback opt-in, never file URLs',()=>{
  for (const url of ['file:///dir/index.html?lola=1','http://localhost/','http://host/?lola=1']) {
    expect(localEnabled(new URL(url),true)).toBe(false)
  }
  expect(localEnabled(new URL('file:///index.html?lola=1'),false)).toBe(false)
  expect(localEnabled(new URL('https://example.org/?lola=1'),false)).toBe(true)
  expect(localEnabled(new URL('http://127.0.0.1:5100/?lola=1'),true)).toBe(true)
})

it('requires a compatible registration, frame, scale, radius, encoding and levels',()=>{
  expect(parseManifest({...manifest,ppd:[256,32]}).ppd).toEqual([32,256])
  for(const change of [
    {origin:'180W,90N'},{registration:'corner'},{encoding:'int16-be'},{ppd:[256,512]},
    {frame:'MOON_PA'},{radius:1737000},{gutter:0},{size:255},{scale:1},{tiles:null},
  ]) expect(()=>parseManifest({...manifest,...change})).toThrow(/Incompatible/)
})

it('samples half-metre signed PDS centres through both gutters, wrap and partial south row',()=>{
  for(const ppd of manifest.ppd){
    const w=360*ppd, h=180*ppd
    const value=(x:number,y:number)=>((x+w)%w)%707 - (Math.min(h-1,Math.max(0,y))%1439)
    const tiles=new Map<string,Int16Array>()
    for (const x of [-.5,-.01,0,.5,255.99,256,256.01,w/2+.5,w]) {
      for(const y of [0,.5,255.75,256,h-.5,h]){
        const lat=90-y/ppd, lon=x/ppd
        const {key}=tileCoord(lat,lon,ppd)
        if(!tiles.has(key)){
          const [,tx,ty]=key.split('/').map(Number)
          const raw=new Int16Array(258*258)
          for(let i=0;i<raw.length;i++)raw[i]=value(256*tx+(i%258)-1,256*ty+Math.floor(i/258)-1)
          tiles.set(key,raw)
        }
        const i=Math.floor(x-.5), j=Math.floor(y-.5)
        const dx=x-i-.5, dy=y-j-.5
        const expected=(value(i,j)*(1-dx)*(1-dy)+value(i+1,j)*dx*(1-dy)
                      +value(i,j+1)*(1-dx)*dy+value(i+1,j+1)*dx*dy)*.5
        expect(tileMetres(tiles,lat,lon,ppd)).toBeCloseTo(expected,6)
      }
    }
  }
})

it('checks the static digest, decodes int16 LE, caches verified tiles and skips unlisted ones',async()=>{
  const bytes=new ArrayBuffer(258*258*2)
  new DataView(bytes).setInt16((258+1)*2,-599,true)
  const hash=createHash('sha256').update(new Uint8Array(bytes)).digest('hex')
  const tiles={'32/0/0':hash,'32/1/0':'0'.repeat(64)}
  const transport=vi.fn(async (url:string)=>url.endsWith('.json')?
    Response.json({...manifest,tiles}):new Response(bytes))
  vi.stubGlobal('fetch',transport)
  const read=lolaReader(), signal=new AbortController().signal
  await read.open(signal)
  for(let i=0;i<2;i++){
    const data=await read.read(new Set(['32/0/0']),signal)
    expect(tileMetres(data,90-.5/32,.5/32,32)).toBe(-299.5)
  }
  await expect(read.read(new Set(['32/2/0']),signal)).rejects.toThrow(/coverage/)
  expect(transport).toHaveBeenCalledTimes(2)
  await expect(read.read(new Set(['32/1/0']),signal)).rejects.toThrow(/checksum/)
})

it('rejects truncated data without poisoning the cache and limits polar request counts',async()=>{
  const transport=vi.fn(async (url:string)=>url.endsWith('.json')?
    Response.json(manifest):new Response(new ArrayBuffer(4)))
  vi.stubGlobal('fetch',transport)
  const read=lolaReader(), signal=new AbortController().signal
  await read.open(signal)
  for(let i=0;i<2;i++){
    await expect(read.read(new Set(['32/0/0']),signal)).rejects.toThrow(/length/)
  }
  const all=new Set(Array.from({length:90},(_,i)=>'64/'+i+'/0'))
  await expect(read.read(all,signal)).rejects.toThrow(/Polar/)
  expect(transport).toHaveBeenCalledTimes(3)
})
