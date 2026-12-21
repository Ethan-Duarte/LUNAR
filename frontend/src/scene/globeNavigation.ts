/** Core-locked orbit. Distances in km, drags in CSS pixels. */
import {Quaternion,Vector3,type PerspectiveCamera} from 'three'
import {R_KM,latLonOf} from '../lib/geo'

export type Ground = (lat:number,lon:number)=>number
const clamp=(x:number,a:number,b:number)=>Math.min(b,Math.max(a,x))
const origin=new Vector3()
export const orbitFloor=.75 // 750 m standoff for the overview. Lower views have their own rig.

export function radiusAt(eye:Vector3,elevation?:Ground){
 const {lat,lon}=latLonOf(eye.toArray())
 const m=elevation?.(lat,lon)??0
 return R_KM+(Number.isFinite(m)?m*.001:0)
}

// Approximate the ground intercepted by one screen pixel at nadir. Moving
// around the reference body by that arc drags a centre landmark with the mouse.
export function dragScale(range:number,ground:number,ty:number,height:number){
 return 2*ty*Math.max(orbitFloor,range-ground)/(Math.max(1,height)*ground)
}
export function orbitDrag(camera:PerspectiveCamera,ground:number,height:number,dx:number,dy:number){
 if(!(height>0)||!Number.isFinite(dx+dy)||(!dx&&!dy))return
 const eye=camera.position,normal=eye.clone().normalize()
 const right=new Vector3(1,0,0).applyQuaternion(camera.quaternion)
 const up=normal.clone().cross(right).normalize()
 const axis=up.clone().multiplyScalar(-dx).addScaledVector(right,-dy)
 const arc=axis.length()*dragScale(eye.length(),ground,1/camera.projectionMatrix.elements[5],height)
 // Rotate the screen basis with the eye. There is no longitude singularity.
 const q=new Quaternion().setFromAxisAngle(axis.normalize(),Math.min(arc,.65))
 eye.applyQuaternion(q)
 camera.up.copy(up.applyQuaternion(q))
 camera.lookAt(origin)
}
export function zoomRadius(range:number,ground:number,logScale:number){
 const gap=Math.max(orbitFloor,range-ground)
 return Math.min(20000,ground+Math.max(orbitFloor,gap*Math.exp(clamp(logScale,-.22,.22))))
}
export function coreLock(camera:PerspectiveCamera,ground:number){
 const eye=camera.position
 if(eye.length()<ground+orbitFloor)eye.setLength(ground+orbitFloor)
 // A camera can arrive exactly above a pole with its nominal up parallel to the view.
 const radial=eye.clone().normalize()
 const up=camera.up.projectOnPlane(radial)
 if(up.lengthSq()<1e-12){
  up.set(0,1,0).applyQuaternion(camera.quaternion).projectOnPlane(radial)
  if(up.lengthSq()<1e-12)up.set(1,0,0).projectOnPlane(radial)
  if(up.lengthSq()<1e-12)up.set(0,1,0).projectOnPlane(radial)
 }
 up.normalize()
 camera.lookAt(origin)
 // Elevation is a fraction of the limb angle, so zoom preserves the
 // horizon target and never moves the lunar centre of orbital motion.
 const lean=clamp(camera.userData.lean??0,0,1)
 if(lean)camera.rotateX(lean*Math.asin(ground/eye.length()))
 camera.updateMatrixWorld()
}
export function bindGlobe(element:HTMLElement,camera:PerspectiveCamera,ground:()=>number,
                          interrupt:()=>void,invalidate:()=>void){
 const fingers=new Map<number,[number,number]>()
 const commit=()=>{coreLock(camera,ground());invalidate()}
 function lean(to:number){
  camera.userData.lean=clamp(to,0,1)
  window.dispatchEvent(new CustomEvent('lunar-angle',{detail:camera.userData.lean}))
  commit()
 }
 function toggleHorizon(){
  interrupt()
  lean(camera.userData.lean>.001?0:1)
 }
 const zoom=(amount:number)=>{
  camera.position.setLength(zoomRadius(camera.position.length(),ground(),amount))
  commit()
 }
 function wheel(e:WheelEvent){
  e.preventDefault()
  interrupt()
  const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?element.clientHeight:1)
  zoom(pixels*.00145)
 }
 function start(e:PointerEvent){
  if(e.button<0||e.button>2)return
  interrupt()
  fingers.set(e.pointerId,[e.clientX,e.clientY])
  // Keep capture on the canvas so a click can still pick an observer.
  const surface=e.target instanceof HTMLElement?e.target:element
  if(surface.hasPointerCapture(e.pointerId)||!e.isTrusted)return
  try{surface.setPointerCapture(e.pointerId)}catch{/* pointer already released */}
 }
 function points(){
  const [a,b]=fingers.values()
  if(!b)return [a[0],a[1],0]
  return [(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])]
 }
 function move(e:PointerEvent){
  if(!fingers.has(e.pointerId))return
  const [x,y,d]=points()
  fingers.set(e.pointerId,[e.clientX,e.clientY])
  const [u,v,r]=points()
  if(fingers.size===1&&(e.shiftKey||e.buttons===4)){
   lean((camera.userData.lean??0)+(y-v)/Math.max(60,element.clientHeight*.42))
   return
  }
  orbitDrag(camera,ground(),element.clientHeight,u-x,v-y)
  if(r>3&&d>3)zoom(Math.log(d/r))
  else commit()
 }
 const release=(e:PointerEvent)=>{fingers.delete(e.pointerId)}
 const reset=()=>fingers.clear()
 const menu=(e:MouseEvent)=>e.preventDefault()
 element.addEventListener('contextmenu',menu)
 element.addEventListener('wheel',wheel,{passive:false,capture:true})
 element.addEventListener('pointerdown',start,true)
 element.addEventListener('lostpointercapture',release,true)
 window.addEventListener('pointermove',move,true)
 window.addEventListener('pointerup',release,true)
 window.addEventListener('pointercancel',release,true)
 window.addEventListener('blur',reset)
 window.addEventListener('lunar-tilt',toggleHorizon)
 return ()=>{
  element.removeEventListener('contextmenu',menu)
  element.removeEventListener('wheel',wheel,true)
  element.removeEventListener('pointerdown',start,true)
  element.removeEventListener('lostpointercapture',release,true)
  window.removeEventListener('pointermove',move,true)
  window.removeEventListener('pointerup',release,true)
  window.removeEventListener('pointercancel',release,true)
  window.removeEventListener('blur',reset)
  window.removeEventListener('lunar-tilt',toggleHorizon)
 }
}
