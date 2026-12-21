import {expect,it} from 'vitest'
import {Vector3} from 'three'
import {R_KM,sitePosKm,upVector,dot} from '../lib/geo'
import {frameDirection} from '../lib/terrain'
import {type World,side} from '../world/reader'
import {cameraFrame,viewFocus,separation,polarCore,rearmKm,windowSpec,polarDistance,POLAR_KEEP} from './roaming'
import {rollingGrid} from './roamingGrid'
import {globeJoin} from './globeJoin'
import {movingMesh} from './movingMesh'

const focus={lat:15,lon:180,wide:false}
it('follows the globe ray with no pin and stops at orbital distance or sky',()=>{
 const dir=new Vector3(...upVector(15,180))
 const eye=dir.clone().multiplyScalar(R_KM+125)
 const f=viewFocus(eye,dir.clone().negate(),new Vector3())!
 expect(separation(f,focus)).toBeLessThan(1e-6)
 expect(f.wide).toBe(true)
 expect(viewFocus(eye,dir)).toBeNull()
 expect(viewFocus(eye.multiplyScalar(2),dir.negate())).toBeNull()
})
it('follows an elevated off-axis target and crosses 180 E without a global jump',()=>{
 const target=new Vector3(...sitePosKm(15,-179.99,2400))
 const eye=target.clone().add(new Vector3(-25,35,5))
 const f=viewFocus(eye,target.clone().sub(eye),target)!
 expect(f.lon).toBeCloseTo(-179.99,7)
 expect(f.wide).toBe(false)
 expect(separation(f,focus)).toBeLessThan(rearmKm(f))
 expect(separation({...f,lat:16},focus)).toBeGreaterThan(rearmKm(f))
})
it('keeps the fine south-pole chart, refines its coarse surroundings and bounds polar requests',()=>{
 expect(polarCore({...focus,lat:-90})).toBe(true)
 expect(polarCore({...focus,lat:-86})).toBe(true)
 expect(polarCore({...focus,lat:-84.3})).toBe(false)
 expect(polarCore({...focus,lat:-83})).toBe(false)
 expect(polarCore({...focus,lat:90})).toBe(false)
 expect(polarDistance(...upVector(-85,0))).toBeLessThan(POLAR_KEEP)
 expect(windowSpec({...focus,lat:90}).edge).toBeLessThan(windowSpec(focus).edge)
 const a=cameraFrame({...focus,lat:89.99}),b=cameraFrame({...focus,lat:89.99,lon:0})
 expect(dot(a.ax,b.ax)).toBeGreaterThan(.9999)
 expect(dot(b.ay,b.up)).toBeCloseTo(0,9)
})
const back={global:{width:16,height:8,h:new Float32Array(128)},
 polar:{size:8,pixel:100000,h:new Float32Array(64).fill(133),xMin:-400000,xMax:400000,yMin:-400000,yMax:400000}}
const segments:[number,number]=[384,192]
const block=new Int16Array(side*side).fill(4751)
const world={open:async()=>{},poles:[42,42],block:async()=>block} as unknown as World
const job={id:1,focus,segments,quick:true}
it('uses half-metre DN, matches the underlying triangles at the rim and builds the surface in km',async()=>{
 const {tile,count}=await rollingGrid(world,back,job,new AbortController().signal)
 const level=tile.levels[0]
 expect(count).toBe(2)
 expect(level.h[(level.h.length-1)/2]).toBe(2375.5)
 expect(level.h.every(Number.isFinite)).toBe(true)
 const dir=frameDirection(tile.frame,0,windowSpec(focus,true).edge,tile.radiusM)
 expect(level.h[(level.size-1)/2]).toBeCloseTo(globeJoin(back.global,segments)(dir),3)
 const mesh=movingMesh(tile,128)
 const p=mesh.getAttribute('position')
 const centre=new Vector3().fromBufferAttribute(p,(p.count-1)/2)
 expect(centre.length()).toBeCloseTo(R_KM+2.3755,3)
 mesh.dispose()
})
it('keeps local heights inside the protected polar area and samples LOLA just outside',async()=>{
 const {tile}=await rollingGrid(world,back,{...job,focus:{...focus,lat:-84.8,lon:0}},new AbortController().signal)
 const {h,size}=tile.levels[0]
 const c=(h.length-1)/2
 expect(h[c]).toBe(133)
 expect([h[c+100*size],h[c-100*size]]).toContain(2375.5)
})
it('refuses stale work before any block reads',async()=>{
 const ctrl=new AbortController()
 ctrl.abort()
 await expect(rollingGrid(world,back,job,ctrl.signal)).rejects.toThrow()
})
