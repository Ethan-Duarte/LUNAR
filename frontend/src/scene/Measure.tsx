import {useEffect,useRef,type RefObject} from 'react'
import {useThree,useFrame} from '@react-three/fiber'
import {Raycaster,Vector2,Vector3} from 'three'
import {latLonOf,R_KM} from '../lib/geo'
import {heightfieldHit} from './pickRay'
import {arcPoints,distanceKm,formatDistance,formatArea,polygonKm2,simpleLoop} from './distance'
import './measure.css'

type Host=RefObject<HTMLDivElement|null>
type Button=RefObject<HTMLButtonElement|null>
type Elevation=(lat:number,lon:number)=>number

export function MeasureButton({button}:{button:Button}){
 return <button ref={button} type="button" className="measure-toggle" aria-label="Measure distance"
   aria-pressed="false" title="Measure distance · Click to extend · Select the first point for area">
  <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.45" aria-hidden="true">
   <path d="m2 13 11-11 5 5-11 11zM5 10l2 2m1-5 3 3m0-6 2 2"/>
  </svg><span>Measure</span>
 </button>
}

export function MeasureOverlay({host}:{host:Host}){
 return <div ref={host} hidden className="lunar-ruler">
  <svg width="100%" height="100%" aria-hidden="true">
   <path/><path/><g/>
  </svg>
  <div className="measure-card">
   <div><output aria-live="polite"/><small/></div>
   <button type="button" className="undo" title="Undo last point (Backspace)" aria-label="Undo last point">↶</button>
   <button type="button" aria-label="Clear measurement" title="Clear measurement (Esc)">×</button>
  </div>
 </div>
}

/** Input belongs to a single canvas. Intercept the measuring pointer before
 * OrbitControls and the observer picker. Leave all ordinary drags untouched. */
export function MeasureInput({host,button,elevation}:{host:Host;button:Button;elevation:Elevation}){
 const {camera,gl,invalidate}=useThree()
 const heights=useRef(elevation)
 const redraw=useRef<(()=>void)|null>(null)
 useEffect(()=>{heights.current=elevation;invalidate()},[elevation,invalidate])
 useFrame(()=>redraw.current?.())
 useEffect(()=>{
  const root=host.current,tool=button.current
  if(!root||!tool)return
  const canvas=gl.domElement
  const output=root.querySelector('output')!,caption=root.querySelector('small')!
  const undoButton=root.querySelector<HTMLButtonElement>('.undo')!
  const clearButton=root.querySelector<HTMLButtonElement>('button:last-child')!
  const lines=root.querySelectorAll('path'),group=root.querySelector('g')!
  const ray=new Raycaster()
  let points:Vector3[]=[],path:Vector3[]=[],closed=false,armed=false,blockClick=false
  let drag:{id:number;x:number;y:number;drawing:boolean;moved:boolean;tip?:Vector3}|undefined
  function arm(value:boolean){
   armed=value
   tool!.setAttribute('aria-pressed',String(value))
   canvas.classList.toggle('measure-target',value)
  }
  function clear(){
   const id=drag?.id
   drag=undefined
   if(id!=null&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
   points=[];path=[];closed=false;arm(false)
   root!.hidden=true
   delete root!.dataset.km;delete root!.dataset.area
   group.replaceChildren()
   lines.forEach(p=>p.setAttribute('d',''))
   invalidate()
  }
  function toggle(){
   const start=root!.hidden
   clear()
   if(start){arm(true);update()}
  }
  const altitude=(p:Vector3)=>{
   const {lat,lon}=latLonOf(p.toArray()),h=heights.current(lat,lon)
   return Number.isFinite(h)?h*.001:0
  }
  function at(e:PointerEvent){
   const rect=canvas.getBoundingClientRect()
   const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height
   if(!(x>=0&&x<=1&&y>=0&&y<=1))return
   ray.setFromCamera(new Vector2(x*2-1,1-y*2),camera)
   const {origin,direction}=ray.ray
   const d=heightfieldHit(origin,direction,R_KM,(x,y,z)=>altitude(new Vector3(x,y,z)))
   if(d===null)return
   return ray.ray.at(d,new Vector3()).normalize()
  }
  function update(tip?:Vector3,note?:string){
   const nodes=tip?[...points,tip]:points
   let km=0
   path=[]
   nodes.forEach((p,i)=>{
    if(!i){path.push(p);return}
    const delta=distanceKm(nodes[i-1],p)
    km+=delta
    path.push(...arcPoints(nodes[i-1],p,Math.min(192,Math.max(12,Math.ceil(delta/10)))).slice(1))
   })
   if(closed){
    const a=nodes[nodes.length-1],b=nodes[0]
    km+=distanceKm(a,b)
    path.push(...arcPoints(a,b).slice(1))
   }
   root!.hidden=false
   root!.dataset.km=String(km)
   root!.dataset.vertices=String(points.length)
   undoButton.disabled=!points.length
   const area=closed?polygonKm2(points):0
   if(closed)root!.dataset.area=String(area)
   else delete root!.dataset.area
   output.textContent=closed?formatArea(area):km>0?formatDistance(km):nodes.length?'Choose the next point':'Click or drag on the Moon'
   caption.textContent=note??(closed?'Perimeter · '+formatDistance(km):
     points.length>=3?'Click first point for area':'Great-circle distance · Click to extend')
   while(group.childElementCount>nodes.length)group.lastElementChild!.remove()
   while(group.childElementCount<nodes.length){
    const dot=document.createElementNS('http://www.w3.org/2000/svg','circle')
    dot.setAttribute('r',group.childElementCount?'4.5':'6')
    group.appendChild(dot)
   }
   invalidate()
  }
  function undo(){
   if(closed)closed=false
   else points.pop()
   if(!points.length){clear();return}
   arm(true);update()
  }
  function append(point:Vector3,e:PointerEvent){
   const first=group.querySelector('circle'),rect=canvas.getBoundingClientRect()
   if(points.length>=3&&first&&first.style.display!=='none'&&Math.hypot(
    Number(first.getAttribute('cx'))+rect.left-e.clientX,Number(first.getAttribute('cy'))+rect.top-e.clientY)<(e.pointerType==='touch'?19:11)){
     if(!simpleLoop(points)){update(undefined,'Crossing or flat loop · Undo a point');return}
     closed=true;arm(false);update();return
   }
   if(!points.length||distanceKm(points[points.length-1],point)>.00001)points.push(point)
   update()
  }
  function down(e:PointerEvent){
   blockClick=false
   if(e.target!==canvas||e.altKey||e.shiftKey||drag||!(e.button===2||e.button===0&&armed))return
   const drawing=e.button===2||!points.length
   const point=at(e)
   if(!point)return
   if(drawing){
    e.stopImmediatePropagation();e.preventDefault()
    if(e.button===2)clear()
    arm(true)
    points.push(point);update()
    if(e.isTrusted)canvas.setPointerCapture(e.pointerId)
   }
   // Ordinary drags after the first segment still navigate. Consume only
   // the click, before the observer picker can see it.
   blockClick=true
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,drawing,moved:false}
  }
  function move(e:PointerEvent){
   if(!drag||e.pointerId!==drag.id)return
   if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4)drag.moved=true
   if(!drag.drawing)return
   e.stopImmediatePropagation()
   if(!drag.moved)return
   const p=at(e)
   if(p){drag.tip=p;update(p)}
  }
  function up(e:PointerEvent){
   if(!drag||drag.id!==e.pointerId)return
   move(e)
   const d=drag
   drag=undefined
   if(d.drawing){
    if(d.tip)append(d.tip,e)
   }else if(!d.moved){
    const p=at(e)
    if(p)append(p,e)
   }
  }
  const cancel=(e:PointerEvent)=>{if(drag?.id===e.pointerId){drag=undefined;update()}}
  const blur=()=>{if(drag){drag=undefined;update()}}
  function key(e:KeyboardEvent){
   if(root!.hidden||e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)return
   if(e.key==='Escape'||e.key==='Backspace'){
    e.preventDefault();e.stopImmediatePropagation()
    if(e.key==='Escape')clear()
    else undo()
   }
  }
  function click(e:MouseEvent){
   if(blockClick&&e.target===canvas){e.stopImmediatePropagation();blockClick=false}
  }
  const menu=(e:MouseEvent)=>e.preventDefault()
  // Project the same Moon-fixed curve again after camera, elevation or size
  // changes. Hide segments beyond the body's limb. This is a map annotation.
  redraw.current=()=>{
   if(root.hidden)return
   const w=canvas.clientWidth,h=canvas.clientHeight
   let d='',pen=false,all=true
   const eye=camera.position
   const project=(p:Vector3)=>{
    const radius=R_KM+altitude(p)
    const pos=p.clone().multiplyScalar(radius).project(camera)
    if(eye.dot(p)<Math.min(radius,eye.length()-.00001)||pos.z>1||pos.z< -1)return
    return [((1+pos.x)*w/2).toFixed(2),((1-pos.y)*h/2).toFixed(2)]
   }
   path.forEach(p=>{
    const xy=project(p)
    if(!xy){pen=false;all=false;return}
    d+=(pen?'L':'M')+xy.join(' ');pen=true
   })
   Array.from(group.children).forEach((node,i)=>{
    const p=points[i]??drag?.tip,xy=p&&project(p)
    const dot=node as SVGCircleElement
    dot.style.display=xy?'':'none'
    if(xy){dot.setAttribute('cx',xy[0]);dot.setAttribute('cy',xy[1])}
   })
   lines.forEach(line=>line.setAttribute('d',d+(closed&&all?'Z':'')))
   lines[1].style.fill=closed&&all?'rgba(116,207,240,.19)':'none'
  }
  undoButton.addEventListener('click',undo)
  tool.addEventListener('click',toggle)
  clearButton.addEventListener('click',clear)
  canvas.addEventListener('contextmenu',menu)
  window.addEventListener('pointerdown',down,true)
  window.addEventListener('pointermove',move,true)
  window.addEventListener('pointerup',up,true)
  window.addEventListener('pointercancel',cancel,true)
  window.addEventListener('lostpointercapture',cancel,true)
  window.addEventListener('keydown',key,true)
  window.addEventListener('blur',blur)
  window.addEventListener('click',click,true)
  return ()=>{
   undoButton.removeEventListener('click',undo)
   tool.removeEventListener('click',toggle)
   clearButton.removeEventListener('click',clear)
   canvas.removeEventListener('contextmenu',menu)
   window.removeEventListener('pointerdown',down,true)
   window.removeEventListener('pointermove',move,true)
   window.removeEventListener('pointerup',up,true)
   window.removeEventListener('pointercancel',cancel,true)
   window.removeEventListener('lostpointercapture',cancel,true)
   window.removeEventListener('keydown',key,true)
   window.removeEventListener('blur',blur)
   window.removeEventListener('click',click,true)
   redraw.current=null;clear()
  }
 },[camera,gl,invalidate,host,button])
 return null
}
