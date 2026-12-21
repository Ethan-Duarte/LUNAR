/** A cubed sphere with no special pole, coordinate wrapping, skirts or patch offsets.
 * The same cube-space subdivision points are inserted on both sides of every edge. */
import {R_KM as R,type Vec3} from '../lib/geo'
import {cameraTest,stepKm,type View} from './viewport'

const D=65536,N=16
type Tile={k:number;face:number;x:number;y:number;size:number;score:number}
function point(t:Tile,x:number,y:number){
 const p:Vec3=[0,0,0]
 p[t.k]=t.face
 p[(t.k+1)%3]=x
 p[(t.k+2)%3]=y
 return p
}
function norm(p:Vec3):Vec3{
 const l=Math.hypot(...p)
 return [p[0]/l,p[1]/l,p[2]/l]
}
function leaves(v:View,ppd:number){
 const test=cameraTest(v),list:Tile[]=[]
 const pitch={low:5,medium:3.5,high:2.25}[v.quality]*2*v.ty/v.height
 const max={low:420,medium:880,high:1650}[v.quality]
 function add(k:number,face:number,x:number,y:number,size:number){
  const t={k,face,x,y,size,score:0}
  list.push(t)
  if(size<=N)return
  const p=norm(point(t,x+size/2,y+size/2))
  const side=size*R/D
  // Use a single body-fixed, concentric mesh through every local orbit.
  // Rank by the nearest possible surface arc to the pole, independent of yaw.
  if(v.south){
   const distance=R*Math.atan2(Math.hypot(p[0],p[1]),-p[2])
   const near=Math.max(0,distance-side/Math.SQRT2)
   t.score=side/N/Math.max(.058,near*.004)
   return
  }
  if(!test(p,side/Math.SQRT2,8))return
  const range=Math.max(.1,Math.hypot(...p.map((a,i)=>a*R-v.eye[i]))-side/Math.SQRT2-12)
  const polar=p[2]<-.97
  t.score=side/N/Math.max(polar?.065:stepKm(ppd)*.72,range*pitch)
 }
 for(let k=0;k<3;k++)for(const f of [-D,D])add(k,f,-D,-D,2*D)
 while(list.length+3<=max){
  let best=-1,score=1
  for(let i=0;i<list.length;i++)if(list[i].score>score){score=list[i].score;best=i}
  if(best<0)break
  const t=list[best],h=t.size/2
  list[best]=list[list.length-1];list.pop()
  for(const dx of [0,h])for(const dy of [0,h])add(t.k,t.face,t.x+dx,t.y+dy,h)
 }
 return list
}
export function mesh(v:View,ppd:number){
 const tiles=leaves(v,ppd)
 const lines=new Map<string,Set<number>>()
 function edges(t:Tile){
  return [0,1,2,3].map(i=>{
   const axis=(t.k+1+i%2)%3,origin=point(t,t.x+(i===1?t.size:0),t.y+(i===2?t.size:0))
   const key=axis+'/'+origin[(axis+1)%3]+'/'+origin[(axis+2)%3]
   if(!lines.has(key))lines.set(key,new Set())
   return {axis,origin,line:lines.get(key)!}
  })
 }
 const groups=tiles.map(edges)
 groups.forEach((g,j)=>g.forEach(({axis,line,origin})=>{
  for(let i=0;i<=N;i++)line.add(origin[axis]+tiles[j].size*i/N)
 }))
 const pos=new Float32Array(tiles.length*((N+1)**2+N*12)*3)
 const indices=new Uint32Array(tiles.length*(N*N*6+N*52))
 let n=0,m=0
 function insert(p:Vec3){
  const l=Math.hypot(...p)
  for(let k=0;k<3;k++)pos[3*n+k]=p[k]/l
  return n++
 }
 for(let a=0;a<tiles.length;a++){
  const t=tiles[a],s=t.size/N,first=n
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++)insert(point(t,t.x+i*s,t.y+j*s))
  const extras=groups[a].map(({axis,origin,line},edge)=>{
   const map:number[][]=[]
   const lo=origin[axis]
   for(const b of [...line].sort((x,y)=>edge<2?x-y:y-x)){
    const k=(b-lo)/s
    if(k<=0||k>=N||Number.isInteger(k))continue
    const p:Vec3=[...origin];p[axis]=b
    const list=map[Math.floor(k)]??=[]
    list.push(insert(p))
   }
   return map
  })
  const tri=(i:number,j:number,k:number)=>{
   indices[m++]=i;indices[m++]=t.face>0?j:k;indices[m++]=t.face>0?k:j
  }
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
   const p=first+(N+1)*j+i,q=p+N+1
   const S=j===0&&extras[0][i],E=i===N-1&&extras[1][j]
   const U=j===N-1&&extras[2][i],W=i===0&&extras[3][j]
   if(!S&&!E&&!U&&!W){tri(p,p+1,q);tri(q,p+1,q+1);continue}
   const c=insert(point(t,t.x+(i+.5)*s,t.y+(j+.5)*s))
   const ring=[p,...S||[],p+1,...E||[],q+1,...U||[],q,...W||[]]
   for(let z=0;z<ring.length;z++)tri(c,ring[z],ring[(z+1)%ring.length])
  }
 }
 if(3*n>pos.length||m>indices.length)throw Error('Terrain mesh budget exceeded')
 return {positions:pos.slice(0,3*n),indices:indices.slice(0,m),leaves:tiles.length}
}
