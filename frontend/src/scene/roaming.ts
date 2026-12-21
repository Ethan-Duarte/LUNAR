/** Camera-driven terrain for the normal WebGL scene. No pin or planner state. */
import {Vector3} from 'three'
import {latLonOf,R_KM,upVector} from '../lib/geo'
import {patchFrame,type Frame,type Terrain} from '../lib/terrain'
import type {Cut} from './shading'

export const ROAM='camera-lola'
export const PITCH=120
export const POLAR_KEEP=163840
export type Focus={lat:number;lon:number;wide:boolean}
const rad=Math.PI/180

// Use the surface orbit target when available. For a globe orbit, use the
// look ray or the nearest visible limb. A selected marker is never needed.
export function viewFocus(eye:Vector3,look:Vector3,target?:Vector3):Focus|null {
  const distance=eye.length(),alt=distance-R_KM
  if(!Number.isFinite(alt)||alt>650||alt< -15)return null
  const forward=look.clone().normalize()
  const ahead=-eye.dot(forward)
  const disc=R_KM*R_KM-distance*distance+ahead*ahead
  const depth=target&&target.length()>R_KM-15&&target.length()<R_KM+15
    ?target.distanceTo(eye):null
  const t=depth??(alt<=0?0:ahead-Math.sqrt(Math.max(0,disc)))
  if(t<0||t>850)return null
  const centre=eye.clone().addScaledVector(forward,t)
  if(centre.length()>R_KM+60)return null
  const point=latLonOf(centre.toArray())
  return {...point,wide:t>86}
}

export function separation(a:Focus,b:Focus){
  const x=upVector(a.lat,a.lon),y=upVector(b.lat,b.lon)
  return R_KM*Math.hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2])
}
export function polarDistance(x:number,y:number,z:number){
  return z>=0?Infinity:2*R_KM*1000*Math.max(Math.abs(x),Math.abs(y))/(1-z)
}
export function polarCore(f:Focus){
  return polarDistance(...upVector(f.lat,f.lon))<POLAR_KEEP-windowSpec(f).edge*1.55
}
export function windowSpec(f:Focus,quick=false){
  // A constant physical footprint at low latitudes. Taper the size as
  // meridians converge. Extreme north still reads the pole-spanning ring.
  const scale=Math.sqrt(Math.cos(Math.min(90,Math.abs(f.lat))*rad))
  const max=f.wide?768:512
  const half=quick?160:Math.min(max,Math.max(192,Math.ceil(max*1.25*scale/32)*32))
  const edge=half*PITCH
  return {size:half*2+1,edge,inner:edge*.68,outer:edge-PITCH*6}
}
export const rearmKm=(f:Focus)=>Math.max(5,windowSpec(f).edge*.000245)
export function cameraFrame(f:Focus):Frame {
  const base=patchFrame(f.lat,f.lon)
  if(Math.abs(f.lat)<80)return base
  // Use a fixed reference axis near either pole so crossing it cannot
  // spin the mesh or force a new request just because longitude wraps.
  const u=new Vector3(...base.up)
  const x=new Vector3(0,1,0).projectOnPlane(u).normalize()
  const y=u.clone().cross(x)
  return {ax:x.toArray(),ay:y.toArray(),up:base.up}
}

export function cutCovers(cut:Cut,x:number,y:number,z:number){
  const dot=(v:number[])=>x*v[0]+y*v[1]+z*v[2]
  const n=dot(cut.frame.up)
  if(n<=.5)return false
  const a=2*R_KM/(1+n)
  return a*Math.max(Math.abs(dot(cut.frame.ax)),Math.abs(dot(cut.frame.ay)))<cut.halfKm-1.5
}
export function inChart(charts:Terrain[],x:number,y:number,z:number){
  return charts.some(t=>cutCovers({frame:t.frame,halfKm:t.levels[0].xMax/1000},x,y,z))
}
