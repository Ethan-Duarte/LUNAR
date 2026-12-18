import {it,expect} from 'vitest'
import {Object3D,Vector2,Vector3} from 'three'
import {insideDisc,overMarker} from './markers'
import {reticlePosition} from './ObserverMarkers'
it('excludes the square corners but includes the round boundary',()=>{
 expect(insideDisc({uv:new Vector2(0,0)})).toBe(false)
 expect(insideDisc({uv:new Vector2(1,.5)})).toBe(true)
 expect(insideDisc({})).toBe(true)
})
it('gives visible marked objects priority while leaving hidden markers inactive',()=>{
 const object=new Object3D();object.userData.marker=true
 const hit={object,uv:new Vector2(.5,.5)}
 expect(overMarker([hit])).toBe(true)
 object.visible=false;expect(overMarker([hit])).toBe(false)
})
it('keeps a far-side reticle from intercepting a foreground Moon pick',()=>{
 const terrain={object:new Object3D()}
 const marker={object:new Object3D(),uv:new Vector2(.5,.5)}
 marker.object.userData.marker=true
 expect(overMarker([terrain,marker])).toBe(false)
 expect(overMarker([marker,terrain])).toBe(true)
})
it('keeps a reticle on the ground sight line as camera distance and tilt change',()=>{
 const point=new Vector3(1737.4,0,0)
 for (const eye of [new Vector3(1738.6,4,0),new Vector3(1763.4,48,0),new Vector3(5500,0,0)]) {
  const icon=reticlePosition(point,eye,.03)
  expect(icon.distanceTo(eye)).toBeLessThan(point.distanceTo(eye))
  const sight=point.clone().sub(eye).normalize()
  expect(icon.clone().sub(eye).normalize().distanceTo(sight)).toBeLessThan(1e-12)
 }
 expect(reticlePosition(point,new Vector3(-5500,0,0),.03)).toEqual(point)
 expect(point.x).toBe(1737.4)
})
