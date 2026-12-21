import { expect, it } from 'vitest'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, SphereGeometry, Vector3 } from 'three'
import { globeJoin } from './globeJoin'
import { canInsert, displayGrid } from './lolaSurface'
import { buildGeometry } from './LunarSurface'
import { R_KM, upVector, latLonOf } from '../lib/geo'
import { globalHeightAt } from '../lib/globalDem'
import { heightAt, patchFrame, POLAR_FRAME, sampleXY } from '../lib/terrain'

const dem={width:180,height:90,h:Float32Array.from({length:180*90},(_,i)=>500*Math.sin(i*.02)-310)}
const segments:[number,number]=[96,48]

it('matches an independently raycast Three displaced sphere, including seam-adjacent directions',()=>{
  const shape=new SphereGeometry(R_KM,...segments)
  const vertices=shape.getAttribute('position')
  for(let i=0;i<vertices.count;i++){
    const p=new Vector3().fromBufferAttribute(vertices,i)
    const {lat,lon}=latLonOf([p.x,p.y,p.z])
    p.setLength(R_KM+globalHeightAt(dem,lat,lon)/1000)
    vertices.setXYZ(i,p.x,p.y,p.z)
  }
  const mesh=new Mesh(shape,new MeshBasicMaterial({side:DoubleSide}))
  const join=globeJoin(dem,segments)
  for (const [lat,lon] of [[0.001,179.98],[-.01,-179.98],[23,3],[-63,-149],[83,134],[.1,89.97],[.1,-89.97]]) {
    const d=upVector(lat,lon)
    const test=new Raycaster(new Vector3(),new Vector3(...d)).intersectObject(mesh)[0]
    expect(Math.abs(join(d)-(test.distance-R_KM)*1000)).toBeLessThan(.4)
  }
  shape.dispose()
  mesh.material.dispose()
})

it('places a seamless tile patch at the observer with a shared heightfield across mesh and picks',()=>{
  const grid=displayGrid(0,0,dem,segments)
  const keys=grid.keys(256)
  expect([...keys].sort()).toEqual(['256/0/89','256/0/90','256/359/89','256/359/90'])
  const terrain=grid.terrain(256,new Map([...keys].map(key=>[key,new Int16Array(258**2).fill(-193)])))
  expect(heightAt(terrain,0,0)).toBe(-96.5)
  expect(sampleXY(terrain,7500,7500)).toBe(-96.5)
  const mesh=buildGeometry(terrain,dem,256,segments,{lat:0,lon:0})
  const vertices=mesh.getAttribute('position'),coords=mesh.getAttribute('aXY')
  const join=globeJoin(dem,segments)
  for(const col of [128,145,205,230,245]){
    const index=128*257+col
    const p=new Vector3().fromBufferAttribute(vertices,index)
    const h=1000*(p.length()-R_KM)
    const x=coords.getX(index)*1000
    expect(Math.abs(h-sampleXY(terrain,x,0))).toBeLessThan(.4)
    if(x>13000){
      p.normalize()
      expect(Math.abs(h-join([p.x,p.y,p.z]))).toBeLessThan(.5)
    }
  }
  mesh.dispose()
})

it('protects polar regions, local charts, and the shader cutout budget',()=>{
  const chart={radiusM:1737400,frame:patchFrame(0,0),levels:[{
    size:10,pixel:3000,xMin:-15000,yMin:-15000,xMax:15000,yMax:15000,h:new Float32Array(100),
  }]}
  expect(canInsert(0,0,[chart])).toBe(false)
  expect(canInsert(0,.7,[chart])).toBe(false)
  expect(canInsert(-89.6,150,[{...chart,frame:POLAR_FRAME}])).toBe(false)
  expect(canInsert(0,15,[chart])).toBe(true)
  expect(canInsert(0,15,Array(5).fill(chart))).toBe(false)
})
