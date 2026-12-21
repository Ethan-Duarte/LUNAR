import {Vector3} from 'three'
import {R_KM} from '../lib/geo'

/** Shortest great-circle arc. The endpoint radii cancel even over relief. */
export function distanceKm(a:Vector3,b:Vector3){
 return R_KM*Math.atan2(new Vector3().crossVectors(a,b).length(),a.dot(b))
}

export function arcPoints(a:Vector3,b:Vector3,steps=96){
 const from=a.clone().normalize(),to=b.clone().normalize()
 const angle=distanceKm(from,to)/R_KM
 const axis=new Vector3().crossVectors(from,to)
 // For exactly antipodal endpoints every semicircle has equal length.
 if(axis.lengthSq()<1e-26)axis.crossVectors(from,Math.abs(from.z)<.95?new Vector3(0,0,1):new Vector3(1,0,0))
 axis.normalize()
 return Array.from({length:steps+1},(_,i)=>i===steps?to:from.clone().applyAxisAngle(axis,angle*i/steps))
}

export function formatDistance(km:number){
 if(km<.9995)return Math.round(km*1000)+' m'
 return km.toFixed(km<10?2:km<100?1:0)+' km'
}

/** Smaller area bounded by a simple loop of minor arcs. Unit-vector solid
 * angles avoid longitude unwrapping. Subtraction keeps tiny triangles stable. */
export function polygonKm2(vertices:Vector3[]){
 if(vertices.length<3)return 0
 const v=vertices.map(p=>p.clone().normalize())
 const sum=v.reduce((q,p)=>q.add(p),new Vector3()).normalize()
 const poles=[sum,new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)]
 for(const a of poles){
  if(a.lengthSq()<.5)continue
  let area=0,ok=true
  for(let i=0;i<v.length;i++){
   const b=v[i],c=v[(i+1)%v.length]
   const top=a.dot(b.clone().sub(a).cross(c.clone().sub(a)))
   const base=1+a.dot(b)+b.dot(c)+c.dot(a)
   if(Math.hypot(top,base)<1e-13){ok=false;break}
   area+=2*Math.atan2(top,base)
  }
  if(ok){
   const mag=Math.abs(area)%(4*Math.PI)
   return Math.min(mag,4*Math.PI-mag)*R_KM**2
  }
 }
 return NaN
}
export function simpleLoop(v:Vector3[]){
 const n=v.length
 function on(a:Vector3,b:Vector3,q:Vector3){
  return Math.abs(distanceKm(a,q)+distanceKm(q,b)-distanceKm(a,b))<1e-7
 }
 for(let i=0;i<n;i++){
  const a=v[i],b=v[(i+1)%n]
  if(a.dot(b)<-1+1e-12||distanceKm(a,b)<1e-6)return false
  for(let j=i+2;j<n;j++){
   if(i===0&&j===n-1)continue
   const c=v[j],d=v[(j+1)%n]
   const q=a.clone().cross(b).normalize().cross(c.clone().cross(d).normalize())
   if(q.length()<1e-12){
    if(on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b))return false
   }else{
    q.normalize()
    if(on(a,b,q)&&on(c,d,q))return false
    q.negate()
    if(on(a,b,q)&&on(c,d,q))return false
   }
  }
 }
 return n>=3&&polygonKm2(v)>1e-10
}
export function formatArea(area:number){
 return area<1?(area*1e6).toLocaleString('en-US',{maximumFractionDigits:1})+' m²':
   area.toLocaleString('en-US',{maximumFractionDigits:area<100?2:1})+' km²'
}
