import {expect,it} from 'vitest'
import {Vector3,Matrix3} from 'three'
import {arcPoints,distanceKm,formatDistance,polygonKm2,simpleLoop,formatArea} from './distance'
import {localFrame,R_KM,upVector} from '../lib/geo'
import {orbitBasis,tracks,type View} from './viewport'

const p=(lat:number,lon:number)=>new Vector3(...upVector(lat,lon))
it('uses the minor arc in km regardless of endpoint heights, hemisphere or wrap',()=>{
 const equator=p(0,0)
 expect(distanceKm(equator,equator)).toBe(0)
 expect(distanceKm(equator,p(0,180))).toBeCloseTo(Math.PI*R_KM,9)
 expect(distanceKm(p(90,14),p(0,80))).toBeCloseTo(Math.PI*R_KM/2,9)
 expect(distanceKm(p(0,-179).multiplyScalar(R_KM-7),p(0,179).multiplyScalar(R_KM+5))).toBeCloseTo(Math.PI*R_KM/90,9)
 expect(distanceKm(p(89,0),p(89,180))).toBeCloseTo(Math.PI*R_KM/90,9)
 expect(formatDistance(.05)).toBe('50 m')
 expect(formatDistance(2.546)).toBe('2.55 km')
})
it('traces pole and seam crossings without jumping or leaving the sphere',()=>{
 for(const [a,b] of [[p(0,179),p(0,-179)],[p(89,0),p(89,180)],[p(0,0),p(0,180)],[p(7,7),p(7,7)]]){
  const pts=arcPoints(a,b)
  let length=0
  for(let i=1;i<pts.length;i++){
   expect(pts[i].length()).toBeCloseTo(1,10)
   length+=distanceKm(pts[i-1],pts[i])
  }
  expect(length).toBeCloseTo(distanceKm(a,b),7)
 }
})
function view(lat:number,lon:number):View{
 const l=localFrame(lat,lon),u=p(lat,lon)
 return {right:l.e,up:l.n,forward:u.clone().negate().toArray(),eye:u.multiplyScalar(R_KM+58).toArray(),
    tx:.57,ty:.36,quality:'medium',cache:false,width:760,height:460}
}
it('transports the mesh with the orbit while preserving handedness, scale and the camera centre',()=>{
 const a=view(8.5,31.4)
 for(const b of [view(-90,0),view(90,110),view(30,180),view(-8.5,211.4),view(8.7,31.45)]){
  b.tx+=Number.EPSILON
  expect(tracks(a,b)).toBe(true)
  const m=orbitBasis(a,b)
  expect(m.determinant()).toBeCloseTo(1,11)
  for(const k of ['eye','up','right','forward'] as const)
   expect(new Vector3(...a[k]).applyMatrix3(m).distanceTo(new Vector3(...b[k]))).toBeLessThan(1e-9)
 }
 const tilted:View={...a,forward:[0,0,1]}
 expect(tracks(a,tilted)).toBe(false)
 expect(orbitBasis(a,tilted).equals(new Matrix3())).toBe(true)
 expect(tracks(a,{...a,height:512})).toBe(false)
 expect(tracks(a,{...a,quality:'low'})).toBe(false)
 expect(tracks(a,{...a,eye:p(8.5,31.4).multiplyScalar(R_KM+120).toArray()})).toBe(false)
})

it('closes spherical loops across the dateline and around a pole in either winding',()=>{
 for(const a of [0,136,179.8]){
  const octant=[p(0,a),p(0,a+90),p(90,0)]
  expect(simpleLoop(octant)).toBe(true)
  expect(polygonKm2(octant)).toBeCloseTo(Math.PI*R_KM**2/2,7)
  expect(polygonKm2(octant.reverse())).toBeCloseTo(Math.PI*R_KM**2/2,7)
 }
 const q=[p(1,179.9),p(1,-179.9),p(-1,-179.9),p(-1,179.9)]
 expect(simpleLoop(q)).toBe(true)
 expect(polygonKm2(q)).toBeCloseTo(polygonKm2([p(1,-.1),p(1,.1),p(-1,.1),p(-1,-.1)]),8)
 expect(simpleLoop([q[0],q[2],q[1],q[3]])).toBe(false)
 expect(simpleLoop([p(0,0),p(0,1),p(0,2)])).toBe(false)
 expect(simpleLoop([p(0,0),p(0,180),p(10,0)])).toBe(false)
 expect(simpleLoop([p(-89,0),p(-89,120),p(-89,240)])).toBe(true)
 const metre=180/Math.PI/R_KM/1000
 const area=polygonKm2([p(0,0),p(0,metre),p(metre,metre),p(metre,0)])
 expect(area*1e6).toBeCloseTo(1,8)
 expect(formatArea(area)).toBe('1 m²')
})
