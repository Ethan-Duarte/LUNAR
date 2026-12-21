/** Camera registration inside the main Moon canvas. All terrain and equipment
 * share the same Moon-fixed transformation. No image-space offsets per object. */
import {lazy,Suspense,useEffect,useMemo,useState} from 'react'
import {useFrame,useThree} from '@react-three/fiber'
import * as T from 'three'
import {D2R,localFrame,sitePosKm,type Vec3} from '../lib/geo'
import {readAsset,textureUrl} from '../lib/assets'
import './apolloPhoto.css'

const Eagle=lazy(()=>import('../lunar/MissionScene').then(m=>({default:m.ExpeditionCraft})))
const root=import.meta.env.BASE_URL+'data/apollo11/'
export type Frame='5961'|'5962'
type Site={east:number[];north:number[];latitude:number;longitude:number;height:number
 marks:Record<string,Vec3>;frames:Record<Frame,{eye:Vec3;angles:Vec3;focal:number;holdout:number}>}
type Terrain={site:Site;heights:Float32Array;near:Uint8Array;far:Uint8Array}
export type PhotoMode={frame:Frame;step:number;texture:Terrain|null;failed:boolean}
async function load(){
 const data=async(name:string)=>{
  const r=await readAsset(root+name)
  if(!r.ok)throw Error(name)
  return r
 }
 const site=await (await data('site.json')).json() as Site
 const bytes=async(name:string,size:number)=>{
  const a=await (await data(name)).arrayBuffer()
  if(a.byteLength!==size)throw Error(name)
  return a
 }
 const [h,n,f]=await Promise.all([bytes('terrain.f32',4*site.east.length*site.north.length),
   bytes('near.u8',720*720),bytes('far.u8',1880*2256)])
 return {site,heights:new Float32Array(h),near:new Uint8Array(n),far:new Uint8Array(f)}
}
let request:Promise<Terrain>|undefined
export function PhotoTools({mode,change}:{mode:PhotoMode;change:(m:PhotoMode|null)=>void}){
 const [opacity,blend]=useState(48)
 const [broken,error]=useState('')
 const {texture,frame,step}=mode
 const walking=step>0&&step<100
 useEffect(()=>{
  let live=true
  if(!texture&&!mode.failed){
   request??=load()
   request.then(data=>{if(live)change({...mode,texture:data})},()=>{
    request=undefined
    if(live)change({...mode,failed:true})
   })
  }
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.stopImmediatePropagation();change(null)}}
  window.addEventListener('keydown',key,true)
  return ()=>{live=false;window.removeEventListener('keydown',key,true)}
 },[mode,texture,change])
 const fit=texture?.site.frames[frame]
 const failed=mode.failed||broken===frame
 return <div className="a11" onContextMenu={e=>e.preventDefault()}>
  <img key={frame} src={textureUrl(root+frame+'-lpi.jpg')} alt={'Apollo 11 · AS11-40-'+frame}
   draggable={false} onError={()=>error(frame)} style={{opacity:failed||walking?0:opacity/100}}/>
  <div className="a11-top">
   <div className="a11-row">
    <strong>Tranquility Base</strong>
    {(['5961','5962'] as const).map(k=><button key={k} aria-pressed={!walking&&frame===k} onClick={()=>change({...mode,frame:k,step:k==='5961'?0:100})}>{k}</button>)}
    <button className="a11-exit" onClick={()=>change(null)}>Exit</button>
   </div>
   <label className="a11-row">Station
    <input type="range" min="0" max="100" value={step} aria-label="Move between camera stations"
     onChange={e=>change({...mode,step:+e.target.value,frame:+e.target.value===100?'5962':'5961'})}/>
   </label>
   <div className="a11-row">
    <button disabled={walking} onClick={()=>blend(0)}>Terrain</button>
    <input type="range" min="0" max="100" value={opacity} disabled={walking} aria-label="Photograph opacity" onChange={e=>blend(+e.target.value)}/>
    <button disabled={walking} onClick={()=>blend(100)}>Photo</button>
   </div>
  </div>
  <div className="a11-info" aria-live="polite">
   {failed?'Site files unavailable. Exit and check the local install.':fit&&walking?
    <>Between stations · Simulated path<br/>Select 5961 or 5962 to compare with a photo.</>:fit?
    <>AS11-40-{frame} · {opacity}% photo · {Math.hypot(fit.eye[0],fit.eye[2]).toFixed(1)} m from Eagle<br/>
    Skyline RMS {fit.holdout.toFixed(1)} px / 3900 · Eagle projects high<br/>
    <small>NASA / LPI · LROC terrain · Approximate model · Fixed light</small></>:'Loading Tranquility Base…'}
  </div>
 </div>
}

function groundGeometry({site:{east,north},heights}:Terrain){
 const g=new T.BufferGeometry(),p=new Float32Array(heights.length*3),ix=[]
 const width=east.length
 for(let j=0;j<north.length;j++)for(let i=0;i<width;i++){
  const k=j*width+i
  p.set([east[i],heights[k],-north[j]],k*3)
  if(i&&j)ix.push(k-width-1,k-width,k,k-width-1,k,k-1)
 }
 g.setAttribute('position',new T.BufferAttribute(p,3))
 g.setIndex(ix)
 return g
}
function grey(data:Uint8Array,w:number,h:number){
 const tex=new T.DataTexture(data,w,h,T.RedFormat)
 tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter
 tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true
 return tex
}
function interpolate(data:Terrain){
 const {east,north}=data.site
 return function ground(x:number,z:number){
  // The central grid is on the two-metre posts.
  const w=east.length,u=east.indexOf(0)+x/2,v=north.indexOf(0)-z/2,i=Math.floor(u),j=Math.floor(v)
  const at=(r:number)=>T.MathUtils.lerp(data.heights[r*w+i],data.heights[r*w+i+1],u-i)
  return T.MathUtils.lerp(at(j),at(j+1),v-j)
 }
}
function SiteMesh({data}:{data:Terrain}){
 const [geometry,inner,outer]=useMemo(()=>[groundGeometry(data),grey(data.near,720,720),grey(data.far,1880,2256)] as const,[data])
 useEffect(()=>()=>{geometry.dispose();inner.dispose();outer.dispose()},[geometry,inner,outer])
 const ground=interpolate(data)
 return <>
  <mesh geometry={geometry} frustumCulled={false}>
   <shaderMaterial uniforms={{inner:{value:inner},outer:{value:outer}}}
    vertexShader={`varying vec2 en;
     void main(){en=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
    fragmentShader={`uniform sampler2D inner,outer;varying vec2 en;
    void main(){
      float v=texture2D(outer,(en+vec2(2800.,2256.))/vec2(3760.,4512.)).r;
      float h=texture2D(inner,en/360.+.5).r;
      float L=mix(h,v,smoothstep(150.,179.,max(abs(en.x),abs(en.y))));
      gl_FragColor=vec4(vec3(L),1.);
    }`}/>
  </mesh>
  <Suspense fallback={null}><Eagle crewed ground={ground}/></Suspense>
  {['Flag','SWC'].map((m,i)=><group key={m} position={data.site.marks[m]}>
   <mesh position={[0,1,0]}><cylinderGeometry args={[.022,.022,2,8]}/><meshBasicMaterial color="#eae7da"/></mesh>
   <mesh position={[0,i?1.25:1.69,i?0:.43]}><boxGeometry args={[.06,i?1.4:.56,i?.28:.86]}/><meshBasicMaterial color={i?'#dedddd':'#bd8382'}/></mesh>
  </group>)}
 </>
}
export function SiteCamera({data,step}:{data:Terrain;step:number}){
 const {site}=data
 const size=useThree(s=>s.size)
 const view=useMemo(()=>{
  const axes=localFrame(site.latitude,site.longitude)
  const origin=new T.Vector3(...sitePosKm(site.latitude,site.longitude,site.height))
  const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
   new T.Vector3(...axes.e),new T.Vector3(...axes.u),new T.Vector3(...axes.n).negate()))
  const first=site.frames['5961'],last=site.frames['5962'],focal=first.focal
  const t=step/100
  const angles=first.angles.map((v,i)=>T.MathUtils.lerp(v,last.angles[i],t))
  const eye=first.eye.map((v,i)=>T.MathUtils.lerp(v,last.eye[i],t)) as Vec3
  if(t>0&&t<1)eye[1]=interpolate(data)(eye[0],eye[2])+1.4
  const [a,p,r]=angles.map(k=>k*D2R)
  const aspect=size.width/Math.max(1,size.height)
  const fov=2*Math.atan(1950/focal/Math.min(1,aspect))/D2R
  const camera=new T.PerspectiveCamera(fov,aspect,.0001,6)
  camera.position.set(...eye).multiplyScalar(.001).applyQuaternion(q).add(origin)
  const direction=new T.Vector3(Math.sin(a)*Math.cos(p),Math.sin(p),-Math.cos(a)*Math.cos(p)).applyQuaternion(q)
  camera.up.set(...axes.u);camera.lookAt(camera.position.clone().add(direction));camera.rotateZ(r)
  camera.updateMatrixWorld()
  return {camera,q,origin}
 },[data,step,site,size])
 // Render the same scene with the survey camera. Leave the user's live rig intact.
 useFrame(({gl,scene})=>gl.render(scene,view.camera),1)
 return <group position={view.origin} quaternion={view.q} scale={.001}>
  <ambientLight intensity={1.32}/>
  <directionalLight position={[100,20,0]} intensity={1.2} target-position={view.origin}/>
  <SiteMesh data={data}/>
 </group>
}
