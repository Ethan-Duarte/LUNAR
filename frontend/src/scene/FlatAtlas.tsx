import { useState } from "react"
import { latLonOf, type Vec3 } from "../lib/geo"
import { SITE_COLORS, useStore } from "../store"
import type { GlobeMap } from "./shading"
import "./flatAtlas.css"

import { mapPoint, pixelsToSite, nightOutline } from "./flatCoordinates"

export function FlatAtlas({map,sky,onPick}:{
  map:GlobeMap|null;sky:{sun:Vec3;earth:Vec3}|null;onPick:(a:number,b:number)=>void
}){
  const pins=useStore(s=>s.pins)
  const selected=useStore(s=>s.activePin)
  const [cursor,setCursor]=useState<{lat:number;lon:number}|null>(null)
  const objects = sky ? [sky.sun,sky.earth].map((v,i)=>{
    const p=latLonOf(v)
    return {...mapPoint(p.lat,p.lon),color:i?"var(--blue)":"var(--lavender)",label:i?"Sub-Earth":"Subsolar"}
  }) : []
  function site(e:React.PointerEvent|React.MouseEvent) {
    const target=e.currentTarget as SVGSVGElement
    const matrix=target.getScreenCTM()
    if(!matrix) return null
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
    if(p.x<0 || p.x>360 || p.y<0 || p.y>180) return null
    return pixelsToSite(p.x/360,p.y/180)
  }
  return <section className="flat-atlas" aria-label="2D Moon map">
    <div className="flat-heading"><strong>Moon · 2D</strong><span>{cursor ?
      cursor.lat.toFixed(2)+"° lat  "+cursor.lon.toFixed(2)+"° E" : "Select a point · north up"}</span></div>
    <svg viewBox="0 0 360 180" aria-label="Global Moon map, east-positive longitude" role="img"
      onPointerMove={e=>setCursor(site(e))} onPointerLeave={()=>setCursor(null)}
      onClick={e=>{const pos=site(e);if(pos)onPick(pos.lat,pos.lon)}}>
      {map && <image width="360" height="180" href={(map.tex.image as HTMLImageElement).src}/>}
      {sky && <polygon points={nightOutline(sky.sun)} fill="#040812" opacity=".67"/>}
      <g opacity=".22" stroke="#c0d7f3" strokeWidth=".25">
        {[30,60,90,120,150].map(y=><line key={y} x1="0" x2="360" y1={y} y2={y}/>)}
        {Array.from({length:11},(_,i)=><line key={i} x1={(i+1)*30} x2={(i+1)*30} y1="0" y2="180"/>)}
      </g>
      {objects.map(p=><circle key={p.label} cx={p.x} cy={p.y} r="2.3" stroke="#101318" fill={p.color} strokeWidth=".7"><title>{p.label}</title></circle>)}
      {pins.map(p=>{
        const pos=mapPoint(p.lat,p.lon)
        return <g key={p.id} transform={`translate(${pos.x},${pos.y})`} stroke={SITE_COLORS[p.slot]} strokeWidth="1.2"
          onClick={e=>{e.stopPropagation();useStore.getState().setActivePin(p.id)}}>
          <circle r={selected===p.id?4:3} fill="#101318"/><path d="M-2 0H2M0 -2V2" stroke="white" strokeWidth=".8"/><title>{p.label}</title>
        </g>
      })}
    </svg>
    <div className="flat-key">{objects.map(p=><span key={p.label} style={{color:p.color}}>● {p.label}</span>)}<span>Spherical night shading</span></div>
    <p>WebGL 2 enables 3D. Observer readings still use measured terrain.</p>
  </section>
}
