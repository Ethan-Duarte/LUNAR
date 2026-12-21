import {useEffect,useMemo,useLayoutEffect,type RefObject} from 'react'
import {useThree,type ThreeEvent} from '@react-three/fiber'
import * as T from 'three'
import type {Frame} from './viewport.worker'
import type {Surface} from './displayReader'
import {displayMetres} from './displayReader'
import {southMetres,sideSouth} from './south'
import {northHeight} from './north'
import {capTexture} from './shading'
import {vertex,fragment} from './viewportShader'
import {surveyFits,orbitBasis,type View} from './viewport'
import {useWac} from './useWac'
import {qa,covers} from './usePlanet'
import {overMarker} from './markers'
import {heightfieldHit} from './pickRay'
import {globalHeightAt,type GlobalDem} from '../lib/globalDem'
import {type Level,type Terrain,frameProject,sampleLevel} from '../lib/terrain'
import {R_KM,latLonOf,upVector,type Vec3} from '../lib/geo'
import type {GlobeMap,GlobeRelief} from './shading'
import {DETAIL,useStore,type LayerMode} from '../store'

type Enhancement={terrain:Terrain;level:Level}
export function enhancements(polar:Terrain|null,charts:Terrain[]):Enhancement[]{
 const out=polar?polar.levels.map(level=>({terrain:polar,level})):[]
 for(const t of charts.slice(0,4))out.push({terrain:t,level:t.levels[t.levels.length-1]})
 return out
}
export function bestSurvey(view:View|null,extra:Enhancement[],ppd:number){
 let best=-1,pitch=30323.35/ppd
 // Keep the best pole-centred survey on the same ground throughout a turn.
 // Its circular outer overlap is blended on both the GPU and the pick ray.
 if(view?.south)return extra.findIndex(({terrain,level})=>terrain.frame.up[2]<-.999999&&level.pixel<pitch)
 if(view)extra.forEach(({terrain:t,level:l},i)=>{
  if(l.pixel<pitch&&surveyFits(view,t.frame.up,l.xMax*.001)){best=i;pitch=l.pixel}
 })
 return best
}
export function surfaceMetres(s:Surface|null,extra:Enhancement[],dem:GlobalDem,lat:number,lon:number,baseCap?:Int16Array){
 const h=s?displayMetres(s,lat,lon):NaN
 let v=Number.isFinite(h)?h:globalHeightAt(dem,lat,lon)
 if(s?.south)v=southMetres(s.south,lat,lon,v)
 v=northHeight(s&&s.ppd>16?s.north:baseCap,lat,lon,v)
 let pitch=30323.35/(s?.ppd??16)
 const d=upVector(lat,lon)
 for(const {terrain:t,level:l} of extra){
  if(pitch<=l.pixel)continue
  const xy=frameProject(t.frame,...d,t.radiusM)
  if(!xy)continue
  const polar=s?.south&&t.frame.up[2]<-.999999
  const w=T.MathUtils.smoothstep(l.xMax-(polar?Math.hypot(...xy):Math.max(...xy.map(Math.abs))),0,polar?l.xMax*.18:Math.min(3000,l.xMax*.12))
  if(w===0)continue
  const a=sampleLevel(l,Math.min(l.xMax-l.pixel/2,Math.max(l.xMin+l.pixel/2,xy[0])),Math.min(l.yMax-l.pixel/2,Math.max(l.yMin+l.pixel/2,xy[1])))
  if(Number.isFinite(a)){v+=(a-v)*w;pitch+=(l.pixel-pitch)*w}
 }
 return v
}
function localTexture(l:Level){
 const half=new Uint16Array(l.h.length)
 for(let i=0;i<half.length;i++)half[i]=T.DataUtils.toHalfFloat(Number.isFinite(l.h[i])?l.h[i]*.001:0)
 const t=new T.DataTexture(half,l.size,l.size,T.RedFormat,T.HalfFloatType)
 t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true
 return t
}
const lut=Uint16Array.from({length:65536},(_,j)=>T.DataUtils.toHalfFloat((j<<16>>16)*.0005))
function atlas(depth:number){
 const pages=new T.DataArrayTexture(new Uint16Array(514*514*depth),514,514,depth)
 pages.format=T.RedFormat;pages.type=T.HalfFloatType;pages.unpackAlignment=1
 pages.magFilter=pages.minFilter=T.LinearFilter
 const lookup=new T.DataTexture(new Uint8Array(180*90*4),180,90)
 const ids:number[]=[]
 return {pages,lookup,ids}
}
type Props={
 frame:Frame;live:RefObject<View|null>;active:RefObject<Frame|null>;extra:Enhancement[];sun:Vec3;sunRad:number
 signalPhoto:(state:string)=>void;map:GlobeMap|null;relief:GlobeRelief;layer:LayerMode;onPick:(lat:number,lon:number)=>void
}
export function ViewportGlobe({signalPhoto,frame,live,active,extra,sun,sunRad,map,relief,layer,onPick}:Props){
 const {gl,camera}=useThree()
 const imagery=useWac(live,frame.view.cache,layer==='natural',signalPhoto)
 const meshes=useMemo(()=>new Map<Frame['shape'],T.BufferGeometry>(),[])
 const geo=useMemo(()=>{
  const cached=meshes.get(frame.shape)
  if(cached)return cached
  const result=new T.BufferGeometry()
  result.setAttribute('position',new T.BufferAttribute(frame.shape.positions,3))
  result.setIndex(new T.BufferAttribute(frame.shape.indices,1))
  return result
 },[frame.shape,meshes])
 useLayoutEffect(()=>{
  meshes.delete(frame.shape);meshes.set(frame.shape,geo)
  if(meshes.size>3){
   const [key,old]=meshes.entries().next().value!
   meshes.delete(key);old.dispose()
  }
 },[frame.shape,geo,meshes])
 useEffect(()=>()=>{meshes.forEach(g=>g.dispose());meshes.clear()},[meshes])
 const {pages,lookup,ids}=useMemo(()=>atlas(frame.surface.depth),[frame.surface.depth])
 useLayoutEffect(()=>{
  const s=frame.surface
  let dirty=false
  for(let j=0;j<s.keys.length;j++){
   const slot=s.layers[j]
   if(ids[slot]===s.keys[j])continue
   const row=s.rows[slot],start=slot*514*514
   for(let i=0;i<row.length;i++)pages.image.data![start+i]=lut[row[i]&65535]
   ids[slot]=s.keys[j]
   pages.addLayerUpdate(slot)
   dirty=true
  }
  if(dirty||!pages.version)pages.needsUpdate=true
  if(!lookup.version||s.table.some((byte,i)=>byte!==lookup.image.data![i])){
   lookup.image.data!.set(s.table);lookup.needsUpdate=true
  }
 },[frame.surface,ids,pages,lookup])
 useEffect(()=>()=>{pages.dispose();lookup.dispose()},[pages,lookup])
 const south=useMemo(()=>{
  const stack=frame.surface.south
  if(!stack)return null
  const half=new Uint16Array(stack.length)
  for(let i=0;i<half.length;i++)half[i]=lut[stack[i]&65535]
  const tex=new T.DataArrayTexture(half,sideSouth,sideSouth,4)
  tex.format=T.RedFormat;tex.type=T.HalfFloatType
  tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true
  return tex
 },[frame.surface.south])
 useEffect(()=>()=>south?.dispose(),[south])
 const north=useMemo(()=>frame.surface.north&&capTexture(frame.surface.north),[frame.surface.north])
 useEffect(()=>()=>north?.dispose(),[north])
 const textures=useMemo(()=>extra.map(a=>localTexture(a.level)),[extra])
 useEffect(()=>()=>textures.forEach(t=>t.dispose()),[textures])
 const shader=useMemo(()=>{
  const dirs=(key:'ax'|'ay'|'up')=>Array.from({length:6},(_,i)=>new T.Vector3(...extra[i]?.terrain.frame[key]??[0,0,0]))
  const dims=Array.from({length:6},(_,i)=>new T.Vector2((extra[i]?.level.xMax??0)/1000,(extra[i]?.level.pixel??0)/1000))
  return new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms:{
   southStack:{value:null},southActive:{value:false},meshToMoon:{value:new T.Matrix3()},wac:{value:null},photoIndex:{value:null},amount:{value:0},polarNorth:{value:null},useNorth:{value:false},pages:{value:null},lookup:{value:null},baseDEM:{value:null},photo:{value:null},
   localDEM:{value:Array.from({length:6},(_,i)=>textures[i]??null)},survey:{value:-1},
   east:{value:dirs('ax')},north:{value:dirs('ay')},vertical:{value:dirs('up')},extent:{value:dims},
   poles:{value:new T.Vector2()},ppd:{value:16},solarRadius:{value:.0047},photoOrigin:{value:0},
   hasPhoto:{value:0},sun:{value:new T.Vector3()},mode:{value:0},audit:{value:0},
   exposure:{value:1},fill:{value:.001},growth:{value:1.125},traceCount:{value:80}
  }})
 },[extra,textures])
 useEffect(()=>()=>shader.dispose(),[shader])
 const u=shader.uniforms,s=frame.surface
 u.southStack.value=south??pages;u.southActive.value=!!south
 u.pages.value=pages;u.lookup.value=lookup;u.baseDEM.value=relief.tex
 u.poles.value.set(s.poles[0]*.0005,s.poles[1]*.0005)
 u.photo.value=map?.tex??null;u.photoOrigin.value=map?.lonLeftRad??-Math.PI;u.hasPhoto.value=Number(!!map)
 u.sun.value.set(...sun);u.solarRadius.value=sunRad;u.mode.value=layer==='elevation'?1:layer==='slope'?2:0
 function before(){
  const {quality,shadowFill}=useStore.getState(),detail=DETAIL[quality]
  u.amount.value=imagery.active?imagery.strength:0
  u.wac.value=imagery.pages??null
  u.photoIndex.value=imagery.lookup
  // A ready React state change may not have committed by the time the
  // previous mesh draws one last frame. Keep it if its own atlas still fits.
  const view=live.current
  if(view)orbitBasis(frame.anchor,view,u.meshToMoon.value)
  const fits=active.current===frame||!!(view&&active.current&&covers(frame,view))
  u.ppd.value=fits?s.ppd:16
  u.polarNorth.value=u.ppd.value===16?relief.polar??null:north??null
  u.useNorth.value=!!u.polarNorth.value
  u.survey.value=fits?bestSurvey(live.current,extra,s.ppd):-1
  u.traceCount.value=detail.steps;u.growth.value=detail.growth
  const alt=Math.max(1,camera.position.length()-R_KM)
  const incidence=camera.position.clone().normalize().dot(u.sun.value)
  const gain=Math.min(8.25,1.32/Math.max(.001,incidence))
  const blend=T.MathUtils.smoothstep(Math.log(alt),Math.log(700),Math.log(3500))
  u.exposure.value=Math.exp((1-blend)*Math.log(gain)+blend*Math.log(1.32));u.fill.value=shadowFill
 }
 function cast(this:T.Mesh,r:T.Raycaster,hits:T.Intersection[]){
  const distance=heightfieldHit(r.ray.origin,r.ray.direction,R_KM,(x,y,z)=>{
   const {lat,lon}=latLonOf([x,y,z])
   const k=active.current===frame?bestSurvey(live.current,extra,s.ppd):-1
   return surfaceMetres(active.current?.surface??null,k<0?[]:[extra[k]],relief.dem,lat,lon,relief.cap)*.001
  })
  if(distance===null||distance<r.near||distance>r.far)return
  hits.push({point:r.ray.at(distance,new T.Vector3()),distance,object:this})
 }
 function select(e:ThreeEvent<MouseEvent>){
  if(e.button!==0||e.delta>4||overMarker(e.intersections))return
  e.stopPropagation()
  const {lat,lon}=latLonOf(e.point.toArray())
  onPick(lat,lon)
 }
 useEffect(()=>{
  if(!qa())return
  // Opt-in diagnostic pass. Preserve the scene and GL state, omit sky and overlays.
  const w=window as Window&{lunarCoverage?:(photo?:boolean)=>unknown}
  w.lunarCoverage=(photo=false)=>{
   const {width,height}=gl.domElement,target=new T.WebGLRenderTarget(width,height)
   const scene=new T.Scene(),old=gl.getRenderTarget(),color=gl.getClearColor(new T.Color()),alpha=gl.getClearAlpha()
   const data=new Uint8Array(width*height*4)
   const moon=new T.Mesh(geo,shader);moon.frustumCulled=false;scene.add(moon)
   try{
    u.audit.value=photo?2:1
    gl.setRenderTarget(target);gl.setClearColor(0,0);gl.clear();gl.render(scene,camera)
    gl.readRenderTargetPixels(target,0,0,width,height,data)
   }finally{u.audit.value=0;shader.uniformsNeedUpdate=true;gl.setRenderTarget(old);gl.setClearColor(color,alpha);target.dispose()}
   const bins=Array.from({length:25},()=>({missing:0,level:0,finer:0,sky:0}))
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const j=4*(y*width+x),b=bins[Math.floor(5*(height-1-y)/height)*5+Math.floor(5*x/width)]
    if(!data[j+3])b.sky++
    else if(data[j])b.missing++
    else if(data[j+1])b.level++
    else b.finer++
   }
   return {south:!!south,width,height,active:active.current===frame,northSide:u.polarNorth.value?.image.width??0,survey:u.survey.value,ppd:u.ppd.value,pages:s.count,required:s.required,view:frame.view,leaves:frame.shape.leaves,bins}
  }
  return ()=>{delete w.lunarCoverage}
 },[gl,camera,geo,shader,u,frame,s,active,south])
 return <mesh material={shader} geometry={geo} raycast={cast} frustumCulled={false} onClick={select} onBeforeRender={before}/>
}
