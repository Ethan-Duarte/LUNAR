/** Optional Earth reference experiment. Every calculation is at the archived
 * pixel centre. It cannot replace or mutate a study's terrain or time grid. */
import { readAsset } from './assets'
import { azEl, EARTH_RADIUS_KM, localFrame, R2D, sitePosKm, spProject, spUnproject, type Vec3 } from './geo'
import { computeHorizon, discVisibleFraction } from './horizon'
import { heightAt, POLAR_FRAME, type HeightSource, type Terrain } from './terrain'
import { hasEarthDisc } from './windows'

const radiusM = 1737400, pitch = 60, demN = 5460, mapN = 5058
export const nativeHours = 163048

// The source IMG hashes, registration and packing recipe are in development/run50/earth.
const hashes = {
  map:'38dcc327f5fc888dd5108eddbfd2ea75b8d99d3f930cfdac831342f7b462f058',
  dem:'efa026e5832490a809d6fcb141738275e1890adc8c4fff8bdaecb5a0ab6b15f8',
  sky:'aa5b28845c8f8b609411008f991e818fcec22d1e4e062cd6230ec57d47e77402',
}
type Name = keyof typeof hashes
type Cell = {row:number,col:number,lat:number,lon:number}
type Data = {terrain:Terrain,map:Uint8Array,sky:Float32Array}
export type NativeResult = Cell & {map:number,surface:number,observer:number,height:number,ground:number,near:number,localRange:[number,number]}

// Resolve exact half-open pixel boundaries deterministically, including longitude wraps.
export function nativeCell(lat:number,lon:number):Cell|null {
  if(!Number.isFinite(lat+lon) || lat < -90 || lat > -85)return null
  const [x,y] = spProject(lat,lon,radiusM)
  const col=Math.floor(x/pitch+mapN/2+1e-10), row=Math.floor(mapN/2-y/pitch+1e-10)
  if(row<0 || row>=mapN || col<0 || col>=mapN)return null
  return {row,col,...spUnproject((col+.5-mapN/2)*pitch,(mapN/2-row-.5)*pitch,radiusM)}
}

async function checked(name:Name, load:(name:Name)=>Promise<ArrayBuffer>) {
  const buffer = await load(name)
  if(!globalThis.crypto?.subtle)throw Error('Use a current browser with local file or localhost access for data verification.')
  const digest = await crypto.subtle.digest('SHA-256',buffer)
  const hash = Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')
  if(hash!==hashes[name])throw Error('Earth comparison asset failed verification. Extract a fresh copy.')
  return buffer
}

async function planes(buffer:ArrayBuffer,n:number) {
  if(typeof DecompressionStream==='undefined')throw Error('This check needs a browser with gzip decompression.')
  const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer())
  if(bytes.length!==2*n*n)throw Error('Earth comparison grid has the wrong dimensions.')
  return bytes
}

export function signedDelta(bytes:Uint8Array,n:number,i:number) {
  return ((bytes[i] | (bytes[n*n+i]<<8))<<16)>>16
}

function decodeTerrain(bytes:Uint8Array):Terrain {
  const h=new Float32Array(demN*demN)
  for(let row=0;row<demN;row++){
    let value=0
    for(let i=row*demN;i<(row+1)*demN;i++){
      value=((value+signedDelta(bytes,demN,i))<<16)>>16
      h[i]=value*.5
    }
  }
  const edge=demN*pitch/2
  return {radiusM,frame:POLAR_FRAME,levels:[{size:demN,pixel:pitch,xMin:-edge,xMax:edge,yMin:-edge,yMax:edge,h}]}
}

export function referenceAt(cell:Cell,data:Data) {
  const start=cell.row*mapN
  let value=0
  for(let i=start;i<=start+cell.col;i++)value+=signedDelta(data.map,mapN,i)
  if(value<0 || value>25000)throw Error('Earth reference value outside the published range.')
  return value/25000
}

async function fromArchive(name:Name) {
  const response=await readAsset(import.meta.env.BASE_URL+'data/terrain/earth60-'+name+'.bin')
  if(!response.ok)throw Error('Earth check data unavailable. Extract the complete archive.')
  return response.arrayBuffer()
}
export async function loadNative(load=fromArchive):Promise<Data> {
  const terrain=decodeTerrain(await planes(await checked('dem',load),demN))
  const map=await planes(await checked('map',load),mapN)
  const sky=new Float32Array(await checked('sky',load))
  if(sky.length!==nativeHours*4 || !Number.isFinite(sky[3]) || sky[3]<300000 || sky[3]>450000)
    throw Error('Expected a little-endian, hourly Earth ephemeris.')
  return {terrain,map,sky}
}

// ENU geometry matches skyAt. This small table contains Earth only. Full horizon
// evaluation and the 15-strip contact test are the regular browser functions.
export function nativeHistory(cell:Cell,height:number,data:Data,source:HeightSource) {
  const {lat,lon}=cell, {sky,terrain}=data
  const regional=source.terrains.find(t=>t.frame===POLAR_FRAME)
  if(!source.global || !regional)throw Error('Waiting for regional and global terrain. Try again when loading finishes.')
  if(!Number.isFinite(height) || height<0)throw Error('Invalid observer height.')
  const ground=heightAt(terrain,lat,lon)
  if(!Number.isFinite(ground))throw Error('Missing Earth comparison terrain.')
  // Exclude detail patches. They would change the grid during this comparison.
  const stack={terrains:[terrain,regional],global:source.global}
  const horizon=computeHorizon(stack,lat,lon,{observerHeightM:height,azStepDeg:.5,maxRangeKm:300})
  if(!horizon.elevDeg.every(Number.isFinite))throw Error('Incomplete skyline.')
  const basis=localFrame(lat,lon), eye=sitePosKm(lat,lon,ground+height)
  let visible=0, near=0
  for(let t=0;t<sky.length;t+=4){
    const scale=sky[t+3]/Math.hypot(sky[t],sky[t+1],sky[t+2])
    const vector:Vec3=[sky[t]*scale-eye[0],sky[t+1]*scale-eye[1],sky[t+2]*scale-eye[2]]
    const {az,el}=azEl(vector,basis)
    const radius=R2D*Math.asin(EARTH_RADIUS_KM/Math.hypot(...vector))
    if(hasEarthDisc(discVisibleFraction(horizon,az,el,radius)))visible++
    const bearing=Math.round(az/horizon.azStepDeg)%horizon.distKm.length
    if(horizon.distKm[bearing]<=.5)near++
  }
  return {visible,near}
}

export function nativeRange(cell:Cell,data:Data):[number,number] {
  const values:number[]=[]
  for(let r=-1;r<=1;r++)for(let c=-1;c<=1;c++){
    const row=cell.row+r,col=cell.col+c
    if(row>=0 && col>=0 && row<mapN && col<mapN)values.push(referenceAt({...cell,row,col},data))
  }
  return [Math.min(...values),Math.max(...values)]
}

export async function compareCell(cell:Cell,height:number,source:HeightSource,signal:AbortSignal):Promise<NativeResult>{
  const data=await loadNative()
  signal.throwIfAborted()
  const surface=nativeHistory(cell,0,data,source)
  await new Promise(resolve=>setTimeout(resolve,0))
  signal.throwIfAborted()
  const observer=height===0?surface:nativeHistory(cell,height,data,source)
  return {...cell,height,surface:surface.visible,observer:observer.visible,near:observer.near,
    map:referenceAt(cell,data),localRange:nativeRange(cell,data),ground:heightAt(data.terrain,cell.lat,cell.lon)}
}
