import {it,expect} from 'vitest'
import {Ray,Vector3} from 'three'
import {flightPath,lunarCameraPose,settleHeight} from './LunarCamera'
import {sitePosKm,upVector} from '../lib/geo'
it('keeps site and approach targets registered to measured elevation, with positive clearance',()=>{
 for(const [lat,lon] of [[0,179.99],[-89.4399,222.8524],[60,-120]]){
  const current=new Vector3(300,200,-4000),target=new Vector3(...sitePosKm(lat,lon,1234))
  for(const kind of ['site','approach'] as const){
   const pose=lunarCameraPose({kind,seq:3,lat,lon,hM:0},current,()=>1234)
   expect(pose.target.distanceTo(target)).toBeLessThan(1e-8)
   expect(pose.eye.clone().sub(target).dot(new Vector3(...upVector(lat,lon)))).toBeCloseTo(kind==='site'?26:1.2,7)
   expect(pose.eye.length()).toBeGreaterThan(target.length())
  }
 }
})
it('uses Moon-centred framing for a globe request and a stable polar target',()=>{
 const globe=lunarCameraPose({kind:'globe',seq:1,lat:20,lon:30},new Vector3(0,0,-3000))
 expect(globe.target.length()).toBe(0);expect(globe.eye.length()).toBeCloseTo(1737.4*3.2,7)
 const pole=lunarCameraPose({kind:'pole',seq:2},globe.eye)
 expect(pole.eye.length()).toBeGreaterThan(pole.target.length());expect(pole.target.z).toBe(-1737.4)
})
it('fits the whole reference sphere in portrait as well as landscape on a globe request',()=>{
 for(const aspect of [.4,.6,.8,1,1.6]){
  const pose=lunarCameraPose({kind:'globe',seq:1},new Vector3(3000,0,0),undefined,aspect)
  const tangent=1737.4/Math.sqrt(pose.eye.lengthSq()-1737.4**2)
  const viewport=Math.min(1,aspect)*Math.tan(20*Math.PI/180)
  expect(tangent/viewport).toBeGreaterThan(.86)
  expect(tangent/viewport).toBeLessThan(.95)
 }
})

it('transports the view continuously between south-polar, global and antipodal views',()=>{
 const pole = lunarCameraPose({kind:'pole', seq:1}, new Vector3(0,0,-3000))
 const globe = lunarCameraPose({kind:'globe',seq:2},pole.eye)
 const north = lunarCameraPose({kind:'approach',lat:90,lon:0,hM:0,seq:3},globe.eye)
 for(const [start,end] of [[pole,globe],[globe,north],[north,pole]]){
  const path=flightPath(start,end)
  expect(path(0)).toEqual(start)
  expect(path(1)).toEqual(end)
  let previousRight:Vector3|undefined
  for(let i=0;i<=100;i++){
   const {eye,target,up}=path(i/100)
   const right=target.clone().sub(eye).cross(up).normalize()
   expect(eye.length()).toBeGreaterThan(1737.4)
   expect(right.length()).toBeCloseTo(1,7)
   if(previousRight)expect(right.dot(previousRight)).toBeGreaterThan(.99)
   previousRight=right
  }
 }
})
it('keeps a finite site target when a DEM sample has no data',()=>{
 const pose=lunarCameraPose({kind:'site',seq:1,lat:5,lon:3,hM:-700},new Vector3(1,2,3),()=>NaN)
 expect(pose.target.length()).toBeCloseTo(1736.7,7)
})
it('keeps the Moon in frame when flying between oblique and global views',()=>{
 const near=lunarCameraPose({kind:'approach',seq:1,lat:0,lon:0,hM:0},new Vector3(1000,3000,0))
 const globe=lunarCameraPose({kind:'globe',seq:2},near.eye)
 for(const [start,end] of [[near,globe],[globe,near]]){
  const path=flightPath(start,end)
  for(let i=0;i<=100;i++){
   const {eye,target}=path(i/100)
   const ray=new Ray(eye,target.clone().sub(eye).normalize())
   expect(ray.distanceToPoint(new Vector3())).toBeLessThan(1737.4)
  }
 }
})

it('settles overlapping terrain revisions at the same speed across refresh rates',()=>{
 function sample(rate:number){
  const left=new Vector3(.5,0,0),moved=new Vector3()
  for(let i=0;i<rate/2;i++){
   if(i===rate/4)left.x-=.32
   moved.add(settleHeight(left,1/rate,false))
  }
  expect(moved.x+left.x).toBeCloseTo(.18,10)
  return moved.x
 }
 expect(sample(24)).toBeCloseTo(sample(120),8)
 const lift=new Vector3(0,.8,0)
 expect(settleHeight(lift,.01,true).y).toBe(.8)
 expect(lift.lengthSq()).toBe(0)
})
