/** Six degree LROC WAC footprints, north first, 0..360 east. */
import {R_KM,upVector} from '../lib/geo'
import {cameraTest,type View} from './viewport'

export const sideWac=1856
export const wacPin={bytes:91236,sha:'6ea819e4ea19ff78fb182b1a69eea006d80e2f50133ae1b31d025d61c52bcd07'}
export const wacBudget=(large:boolean)=>large?20:12
const footprint=Array.from({length:1200},(_,i)=>{
 const lat=57-6*Math.floor(i/60),lon=3+6*(i%60)
 return {lat,lon,centre:upVector(lat,lon),radius:R_KM*Math.PI/60*Math.hypot(1,Math.cos(Math.max(0,Math.abs(lat)-3)*Math.PI/180))}
})
export function planWac(v:View){
 // A footprint wholly outside the data belt should not request or label WAC.
 const latitude=Math.asin(v.eye[2]/Math.hypot(...v.eye))
 const radius=Math.hypot(...v.eye)
 const radial=-v.forward.reduce((sum,x,i)=>sum+x*v.eye[i],0)/radius
 const edge=Math.acos(Math.min(1,radial))+Math.atan(Math.hypot(v.tx,v.ty))
 const guard=v.cache?135:85
 const lon=Math.atan2(v.eye[1],v.eye[0])*180/Math.PI
 const lat=latitude*180/Math.PI
 let dLat=180,dLon=180
 if(edge<Math.PI/2&&radius*Math.sin(edge)<R_KM-12){
  const extent=Math.asin(radius*Math.sin(edge)/(R_KM-12))-edge
  if(Math.abs(latitude)-extent>=Math.PI/3)return []
  // A tile's bounding sphere overstates its footprint at corners. Clip
  // speculative loads to the lat/lon bounds of a cap enclosing the whole
  // viewport and guard. Keep all required pages even at the limb.
  const cap=extent+(guard+1)/(R_KM-12)
  dLat=cap*180/Math.PI
  if(Math.abs(latitude)+cap<Math.PI/2)dLon=Math.asin(Math.min(1,Math.sin(cap)/Math.cos(latitude)))*180/Math.PI
 }
 const scale=2*v.ty*Math.max(0,Math.hypot(...v.eye)-R_KM-12)/v.height
 if(scale>.50)return []
 const test=cameraTest(v),keys:number[]=[],extra:number[]=[],limit=wacBudget(v.cache)
 for(let i=0;i<footprint.length;i++){
  const p=footprint[i]
  if(test(p.centre,p.radius,1))keys.push(i)
  else if(Math.abs(p.lat-lat)<=dLat+3&&Math.abs((p.lon-lon+540)%360-180)<=dLon+3&&
          test(p.centre,p.radius,guard))extra.push(i)
  if(keys.length>limit)return []
 }
 return keys.length?keys.concat(extra.slice(0,limit-keys.length)):[]
}
export function cameraTestForPhoto(v:View){
 const test=cameraTest(v)
 return (k:number)=>test(footprint[k].centre,footprint[k].radius,1)
}
