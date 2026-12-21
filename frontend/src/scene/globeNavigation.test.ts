import {expect,it} from 'vitest'
import {PerspectiveCamera,Vector3} from 'three'
import {coreLock,orbitDrag,orbitFloor,radiusAt,zoomRadius} from './globeNavigation'
import {northHeight} from './north'
import {R_KM} from '../lib/geo'

it('follows a drag at nadir across five orders of magnitude, any orientation',()=>{
 for(const fov of [30,40,70])for(const h of [360,833,1872])for(const height of [.75,1,10,100,1000,10000]){
  const camera=new PerspectiveCamera(fov,1.78,.001,3e4)
  const ground=R_KM+8
  camera.position.set(0,0,ground+height)
  camera.up.set(0,0,1)
  coreLock(camera,ground)
  const p=new Vector3(0,0,ground)
  orbitDrag(camera,ground,h,3,-2)
  camera.updateMatrixWorld()
  const screen=p.project(camera).multiplyScalar(h*.5)
  expect(screen.x*camera.aspect).toBeCloseTo(3,2)
  expect(screen.y).toBeCloseTo(2,2)
  expect(camera.position.length()).toBeCloseTo(ground+height,8)
 }
})
it('crosses the north pole continuously, even starting with a singular up',()=>{
 const camera=new PerspectiveCamera(40,2,.01,30000)
 camera.position.set(0,-3,R_KM+100)
 camera.up.set(0,0,1)
 coreLock(camera,R_KM)
 for(let i=0;i<80;i++){
  const before=camera.up.clone()
  orbitDrag(camera,R_KM,700,0,2)
  coreLock(camera,R_KM)
  expect(camera.up.dot(before)).toBeGreaterThan(.999)
  expect(camera.getWorldDirection(new Vector3()).dot(camera.position.clone().normalize())).toBeCloseTo(-1,12)
 }
 expect(camera.position.y).toBeGreaterThan(0)
})
it('limits large wheel impulses and rises immediately with late terrain or displacement',()=>{
 const cam=new PerspectiveCamera(40,1,.02,30000)
 cam.position.set(1,0,0)
 for(const terrain of [-11,11,-6,10]){
  const ground=radiusAt(cam.position,()=>terrain*1000)
  coreLock(cam,ground)
  expect(cam.position.length()-ground).toBeGreaterThanOrEqual(orbitFloor-1e-9)
  let r=20000
  for(let i=0;i<130;i++){
   const next=zoomRadius(r,ground,-10000)
   expect((next-ground)/(r-ground)).toBeGreaterThan(.8)
   expect(next-ground).toBeGreaterThanOrEqual(orbitFloor-1e-9)
   r=next
  }
  expect(r-ground).toBeCloseTo(orbitFloor,7)
  expect(zoomRadius(r,ground,100)).toBeGreaterThan(r)
 }
})
it('uses the same north pole for every longitude and the PDS east-positive axes',()=>{
 const grid=Int16Array.from({length:192*192},(_,k)=>k%192+10*Math.floor(k/192))
 const sample=(lat:number,lon:number)=>northHeight(grid,lat,lon,-9000)
 for(let lon=-180;lon<360;lon+=3)expect(sample(90,lon)).toBeCloseTo(525.25,8)
 expect(sample(89,0)).toBeGreaterThan(sample(89,90))
 expect(sample(89,90)).toBeGreaterThan(sample(89,270))
 expect(sample(89,270)).toBeGreaterThan(sample(89,180))
 expect(sample(84,0)).toBe(-9000)
 expect(sample(-90,0)).toBe(-9000)
})

it('keeps the tangent ray when tilting and restores the original nadir direction',()=>{
 for(const height of [.75,10,220,4000]){
  const camera=new PerspectiveCamera(40,1.7,.0001,20000)
  camera.position.set(0,0,R_KM+height)
  camera.userData.lean=1
  coreLock(camera,R_KM)
  orbitDrag(camera,R_KM,530,42,-35)
  coreLock(camera,R_KM)
  const direction=camera.getWorldDirection(new Vector3())
  expect(camera.position.clone().cross(direction).length()).toBeCloseTo(R_KM,7)
  expect(direction.dot(camera.position)).toBeLessThan(0)
  camera.userData.lean=0
  coreLock(camera,R_KM)
  expect(camera.getWorldDirection(direction).dot(camera.position.clone().normalize())).toBeCloseTo(-1,10)
 }
})
