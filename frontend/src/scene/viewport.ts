import {PPD} from '../world/identity'
/** Uniform data level across the whole camera frustum, plus a guard for
 * filtering, low-Sun shadows and the next pan. All spatial quantities in km. */
import {Vector3,Matrix3} from 'three'
import {R_KM as R,upVector,type Vec3} from '../lib/geo'
import type {Quality} from '../store'
export interface View {
 lean?:number
 south?:boolean
 eye:Vec3;forward:Vec3;right:Vec3;up:Vec3;tx:number;ty:number
 width:number;height:number;quality:Quality;cache:boolean
}
export interface Band {ppd:number;top:number;bottom:number;stride:number;count:number;start:number}
export interface Catalogue {source:string;version:string;bands:Band[];hashes:string[]}
export interface Page {band:Band;x:number;col:number;span:number;centre:Vec3;radius:number}
export type Level=256|128|64|32|16
export const stepKm=(ppd:number)=>Math.PI*R/(180*ppd)
export const limits={low:116,medium:176,high:226}
const target={low:2.5,medium:1.6,high:1}
export function levels(bands:Band[],ceiling:number=PPD){
 const result=new Map<number,Page[]>()
 for(const ppd of [256,128,64,32]){
  if(ppd>ceiling)continue
  const entries:Page[]=[],ratio=256/ppd
  for(let top=0;top<90;top+=ratio){
   const b=bands.find(b=>b.ppd===ppd&&b.top===top)??
    {ppd,top,bottom:top+1,stride:1,count:180,start:-1}
   if(b.start===-1&&(ppd!==ceiling||b.bottom-top!==Math.min(ratio,90-top)))throw Error('Incomplete display index')
   const height=b.bottom-top,lat=90-2*top-height,span=ratio*b.stride
   const cos=Math.cos(Math.max(0,Math.abs(lat)-height)*Math.PI/180)
   for(let x=0;x<b.count;x++){
    const col=x*span,end=Math.min(180,col+span)
    const centre=upVector(lat,col+end)
    // Upper bound for distance from centre along a straight lat/lon path.
    const radius=R*Math.PI/180*Math.hypot(height,(end-col)*cos)
    entries.push({band:b,x,col,span,centre,radius})
   }
  }
  result.set(ppd,entries)
 }
 return result
}
export function cameraTest(v:View){
 const e=new Vector3(...v.eye),d=e.length()
 const planes:Vector3[]=[]
 for(const [axis,t] of [[v.right,v.tx],[v.up,v.ty]] as const){
  for(const sign of [-1,1])planes.push(new Vector3(...v.forward).multiplyScalar(t).addScaledVector(new Vector3(...axis),sign).normalize())
 }
 // The +/-12 km shell is the same conservative envelope as the pick ray.
 const horizon=Math.acos(Math.min(1,(R-12)/d))+Math.acos((R-12)/(R+12))
 const dir=e.clone().normalize()
 return (p:Vec3,radius:number,guard=0)=>{
  const [x,y,z]=p
  if(dir.x*x+dir.y*y+dir.z*z<Math.cos(Math.min(Math.PI,horizon+(radius+guard)/R)))return false
  const a=x*R-e.x,b=y*R-e.y,c=z*R-e.z
  for(const n of planes)if(n.x*a+n.y*b+n.z*c< -radius-12-guard)return false
  return true
 }
}
export function requested(v:View):Level{
 const altitude=Math.max(.01,Math.hypot(...v.eye)-R-12)
 const kmPerPixel=2*v.ty*altitude/v.height
 for(const ppd of [16,32,64,128] as const)if(ppd<=PPD&&stepKm(ppd)<=kmPerPixel*target[v.quality])return ppd
 return PPD
}
// During a core-locked orbit, the eye and screen axes rotate as a rigid
// frame. The same sphere topology can follow them while heights and image
// coordinates are always looked up in the original Moon-fixed frame.
export function radial(v:View){
 const d=Math.hypot(...v.eye)
 return d>0&&v.forward.every((x,i)=>Math.abs(x+v.eye[i]/d)<1e-7)
}
function coOrbit(a:View,b:View){
 if(a.lean&&b.lean)return a.lean===b.lean
 return radial(a)&&radial(b)
}
export function tracks(a:View,b:View){
 if(!coOrbit(a,b)||a.cache!==b.cache||a.quality!==b.quality||
    a.width!==b.width||a.height!==b.height||Math.abs(a.tx-b.tx)>1e-9||Math.abs(a.ty-b.ty)>1e-9||requested(a)!==requested(b))return false
 return Math.abs(Math.hypot(...a.eye)-Math.hypot(...b.eye))<.09*Math.max(.75,Math.hypot(...a.eye)-R)
}
function basis(v:View,out:Matrix3){
 const {right:r,up:u,forward:f}=v
 return out.set(r[0],u[0],-f[0], r[1],u[1],-f[1], r[2],u[2],-f[2])
}
export function orbitBasis(anchor:View,view:View,out=new Matrix3()){
 if(anchor.south||view.south)return out.identity()
 if(!coOrbit(anchor,view))return out.identity()
 if(anchor.lean){
  // Eye radius can change with the DEM. Carry the mesh with the
  // eye's actual tangent frame, independent of the limb angle.
  const tangent=(v:View)=>{
   const z=new Vector3(...v.eye).normalize(),x=new Vector3(...v.right)
   const y=z.clone().cross(x).normalize()
   return new Matrix3().set(x.x,y.x,z.x,x.y,y.y,z.y,x.z,y.z,z.z)
  }
  return out.copy(tangent(view)).multiply(tangent(anchor).transpose())
 }
 return basis(view,out).multiply(basis(anchor,new Matrix3()).transpose())
}
export const guardKm=(v:View,ppd:number)=>stepKm(ppd)*(radial(v)?(v.cache?910:620):(v.cache?220:108))
export const travelled=(a:View,b:View)=>Math.hypot(a.eye[0]-b.eye[0],a.eye[1]-b.eye[1],a.eye[2]-b.eye[2])

export function selectPages(v:View,catalogue:ReturnType<typeof levels>,ceiling:number=PPD){
 if(v.south)return {ppd:PPD,required:0,pages:[] as Page[]} as const
 const test=cameraTest(v),max=Math.min(requested(v),ceiling)
 const budget=limits[v.quality]+(v.cache?24:0)
 for(const ppd of [256,128,64,32] as const){
  if(ppd>max||!catalogue.has(ppd))continue
  const guard=guardKm(v,ppd)
  const selected:Page[]=[],extra:Page[]=[]
  for(const p of catalogue.get(ppd)!){
   if(test(p.centre,p.radius,stepKm(ppd)*4))selected.push(p)
   else if(test(p.centre,p.radius,guard))extra.push(p)
   if(selected.length>budget)break
  }
  if(selected.length>budget)continue
  if(!selected.length)break
  // A guard can never evict a required page.
  // Near the budget, distribute spare slots by proximity to the view,
  // rather than consuming every spare slot at the northern edge.
  const spare=Math.min(budget-selected.length,v.cache?64:40)
  if(extra.length>spare){
   const distance=(p:Page)=>-p.centre[0]*v.eye[0]-p.centre[1]*v.eye[1]-p.centre[2]*v.eye[2]
   extra.sort((a,b)=>distance(a)-distance(b))
  }
  return {ppd,required:selected.length,pages:selected.concat(extra.slice(0,spare))}
 }
 return {ppd:16 as const,required:0,pages:[] as Page[]}
}
export function changed(a:View,b:View){
 if(a.south!==b.south||a.quality!==b.quality||a.cache!==b.cache||a.width!==b.width||a.height!==b.height||Math.abs(a.tx-b.tx)>1e-9||Math.abs(a.ty-b.ty)>1e-9)return true
 const angle=new Vector3(...a.forward).distanceTo(new Vector3(...b.forward))
 const roll=new Vector3(...a.up).distanceTo(new Vector3(...b.up))
 const scale=Math.max(1,Math.hypot(...a.eye)-R)
 return angle>.0001||roll>.0001||new Vector3(...a.eye).distanceTo(new Vector3(...b.eye))>scale*.0001
}

// A local chart may improve the whole screen only when a conservative bound
// on every visible ray is inside its inscribed circle, including a filter guard.
// The farthest hit on the lower shell bounds the central angle of nearer hits.
export function surveyFits(v:View,up:Vec3,halfKm:number){
 const e=new Vector3(...v.eye),d=e.length()
 e.normalize()
 let maxAngle=0
 for(const x of [-v.tx,v.tx])for(const y of [-v.ty,v.ty]){
  const ray=new Vector3(...v.forward).addScaledVector(new Vector3(...v.right),x).addScaledVector(new Vector3(...v.up),y).normalize()
  maxAngle=Math.max(maxAngle,Math.acos(Math.min(1,-ray.dot(e))))
 }
 const offset=e.angleTo(new Vector3(...up))
 if(maxAngle>=Math.PI/2||d*Math.sin(maxAngle)>=R-12)return false
 const extent=Math.asin(d*Math.sin(maxAngle)/(R-12))-maxAngle
 return offset+extent < 2*Math.atan((halfKm-Math.min(3,.12*halfKm)-1)/(2*R))
}

// Compare against the anchor of the last built mesh. Adjacent small drags
// accumulate. A separate frustum test still has to prove complete coverage.
export function nearby(a:View,b:View){
 if(a.cache!==b.cache||a.quality!==b.quality||a.width!==b.width||a.height!==b.height||
    Math.abs(a.tx-b.tx)>1e-9||Math.abs(a.ty-b.ty)>1e-9||requested(a)!==requested(b))return false
 const range=Math.max(.75,Math.hypot(...a.eye)-R)
 const span=2*range*Math.min(a.tx,a.ty)
 return Math.abs(range-Math.max(.75,Math.hypot(...b.eye)-R))<.09*range&&
  new Vector3(...a.eye).distanceTo(new Vector3(...b.eye))<.12*span&&
  new Vector3(...a.forward).distanceTo(new Vector3(...b.forward))<.07&&
  new Vector3(...a.up).distanceTo(new Vector3(...b.up))<.07
}
