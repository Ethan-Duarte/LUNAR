import { it,expect } from 'vitest'
import { BufferGeometry, DataUtils, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, SphereGeometry, Vector3 } from 'three'
import { latLonOf,R_KM } from '../lib/geo'
import { globalHeightAt } from '../lib/globalDem'
import { readCurrentGlobalDem, readPatch, readPatchIndex } from '../lib/testData'
import { frameDirection } from '../lib/terrain'
import { buildGeometry } from './LunarSurface'

// Independent geometry check. Use Three's own triangle indices and raycaster.
// Restrict ray tests to the vicinity of the cut to keep this inexpensive.
function around(geometry:BufferGeometry, point:(i:number)=>boolean) {
  const selected:number[]=[]
  const index=geometry.index!
  for(let i=0;i<index.count;i+=3){
    if (point(index.getX(i))) selected.push(index.getX(i),index.getX(i+1),index.getX(i+2))
  }
  const area=new BufferGeometry()
  area.setAttribute('position',geometry.getAttribute('position'))
  area.setIndex(selected)
  const mesh=new Mesh(area,new MeshBasicMaterial({side:DoubleSide}))
  return (direction:Vector3) => {
    const hit=new Raycaster(new Vector3(),direction).intersectObject(mesh)[0]
    if(!hit)throw Error('Triangle ray missed test region')
    return hit.distance
  }
}

it('reduces radial separation along actual chart cuts against an independent displaced globe',()=>{
  const dem=readCurrentGlobalDem(), index=readPatchIndex()!
  const segments:[number,number]=[384,192]
  const globe=new SphereGeometry(R_KM,...segments)
  const g=globe.getAttribute('position')
  const p=new Vector3()
  function rawHeight(d:Vector3){
    const {lat,lon}=latLonOf([d.x,d.y,d.z])
    return globalHeightAt(dem,lat,lon)*.001
  }
  // Reproduce the display texture's half-float rounding before interpolation.
  const half={...dem,h:dem.h.map(v=>DataUtils.fromHalfFloat(DataUtils.toHalfFloat(v*.001)))}
  for(let k=0;k<g.count;k++){
    p.fromBufferAttribute(g,k)
    const {lat,lon}=latLonOf([p.x,p.y,p.z])
    p.setLength(R_KM+globalHeightAt(half,lat,lon))
    g.setXYZ(k,p.x,p.y,p.z)
  }
  for(const id of ['apollo-11','surveyor-7','change-4']){
    const patch=readPatch(index,id)
    const centre=new Vector3(...patch.frame.up).multiplyScalar(R_KM)
    const reference=around(globe,i=>p.fromBufferAttribute(g,i).distanceTo(centre)<150)
    const mesh=buildGeometry(patch,dem,384,segments)
    const xy=mesh.getAttribute('aXY')
    const cut=patch.levels[0].xMax*.001-1.5
    const ring=(i:number)=>Math.abs(Math.max(Math.abs(xy.getX(i)),Math.abs(xy.getY(i)))-cut)<.5
    const current=around(mesh,ring)
    // At these test coordinates the predecessor's entire interpolation
    // triangle was in its 100% DEM rim. Reconstruct that exact rim rule.
    const before=mesh.clone()
    const old=before.getAttribute('position')
    for(let k=0;k<385*385;k++){
      if(!ring(k))continue
      const level=patch.levels[0]
      const x=level.xMin+2*level.xMax*(k%385)/384
      const y=level.yMax-2*level.yMax*Math.floor(k/385)/384
      p.set(...frameDirection(patch.frame,x,y,patch.radiusM))
      p.multiplyScalar(R_KM+rawHeight(p))
      old.setXYZ(k,p.x,p.y,p.z)
    }
    const prior=around(before,ring)
    const a:number[]=[], b:number[]=[]
    for(let s=0;s<64;s++){
      const u=cut*(2*(s+.5)/64-1)
      for (const [x,y] of [[cut,u],[-cut,u],[u,cut],[u,-cut]]){
        const d=new Vector3(...frameDirection(patch.frame,x*1000,y*1000,patch.radiusM))
        const expected=reference(d)
        a.push(Math.abs(prior(d)-expected)*1000)
        b.push(Math.abs(current(d)-expected)*1000)
      }
    }
    const stats=(v:number[])=>{
      v.sort((x,y)=>x-y)
      return [v[127],v[243],v[255]].map(n=>Number(n.toFixed(3)))
    }
    const oldStats=stats(a), newStats=stats(b)
    console.info(id,'| 256 samples • absolute radial discrepancy, m • p50 p95 max | former',oldStats,'| revised',newStats)
    expect(newStats[1]).toBeLessThan(oldStats[1]*.1)
  }
},30000)
