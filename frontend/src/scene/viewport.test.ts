import {expect,it} from 'vitest'
import {Vector3} from 'three'
import {R_KM as R,upVector,latLonOf,type Vec3} from '../lib/geo'
import {levels,limits,selectPages,surveyFits,type View,type Band} from './viewport'
import {mesh} from './viewportMesh'
import {displayMetres} from './displayReader'
import {side} from '../world/reader'

// Same public layout, including ragged last tiles. No network or simulated success.
const bands:Band[]=[]
for(const ppd of [256,128,64,32]){
 const r=256/ppd
 for(let top=0;top<90;top+=r){
  const bottom=Math.min(90,top+r)
  const radians=Math.min(90,2*Math.min(bottom,90-top))*Math.PI/180
  const stride=[16,8,4,2,1].find(x=>x*Math.sin(radians)<=1.11)!
  bands.push({ppd,top,bottom,stride,count:Math.ceil(180/(r*stride)),start:0})
 }
}
const catalogue=levels(bands)
const camera=(lat:number,lon:number,alt:number,tilt:number,aspect:number):View=>{
 const d=new Vector3(...upVector(lat,lon))
 const x=new Vector3(...upVector(0,lon+90))
 const f=d.clone().negate().applyAxisAngle(x,tilt*Math.PI/180)
 return {eye:d.multiplyScalar(R+alt).toArray(),forward:f.toArray(),right:x.toArray(),up:x.clone().cross(f).toArray(),
  tx:aspect*.364,ty:.364,width:720*aspect,height:720,quality:'high',cache:false}
}
it('covers every intersecting test ray, including both rims, wrap, horizon and poles',()=>{
 let total=0
 const seen=new Set<number>()
 for(const [i,lat] of [-90,-84.3,-60,-39,0,15,59.5,62,85,89.999,90].entries()){
  for(const [j,h] of [2,26,108,233,503,1275,4500].entries()){
   const v=camera(lat,[0,-.0001,179.999,359.999,-180][i%5],h,[0,50,72,15][j%4],[.57,1.35,2.45][i%3])
   v.quality=(['low','medium','high'] as const)[j%3]
   v.cache=(i%2===0)
   const {ppd,pages}=selectPages(v,catalogue)
   seen.add(ppd)
   expect(pages.length).toBeLessThanOrEqual(limits[v.quality]+(v.cache?24:0))
   if(ppd===16)continue
   const e=new Vector3(...v.eye)
   for(let i=-16;i<=16;i++)for(let j=-10;j<=10;j++){
    const d=new Vector3(...v.forward).addScaledVector(new Vector3(...v.right),i*v.tx/16).addScaledVector(new Vector3(...v.up),j*v.ty/10).normalize()
    for(const r of [R-9,R,R+10]){
     const t=-d.dot(e),disc=t*t-e.lengthSq()+r*r
     if(disc<0||t<Math.sqrt(disc))continue
     const {lat,lon}=latLonOf(e.clone().addScaledVector(d,t-Math.sqrt(disc)).toArray())
     const x=Math.floor((lon+360)%360/2),y=Math.min(89,Math.floor((90-lat)/2))
     const ok=pages.some(p=>p.band.ppd===ppd&&p.col<=x&&x<p.col+p.span&&p.band.top<=y&&y<p.band.bottom)
     if(!ok)throw Error(JSON.stringify({x,y,v,ppd}))
     total++
    }
   }
  }
 }
 expect(total).toBeGreaterThan(25000)
 expect([...seen].sort()).toEqual([128,16,256,32,64])
})
it('activates a finer polar chart only for a fully enclosed footprint',()=>{
 const pole:Vec3=[0,0,-1]
 expect(surveyFits(camera(-90,0,26,0,1.5),pole,163.84)).toBe(true)
 expect(surveyFits(camera(-84.3,0,26,0,1.5),pole,163.84)).toBe(false)
 expect(surveyFits(camera(-90,0,26,70,1.5),pole,163.84)).toBe(false)
 expect(surveyFits(camera(90,0,26,0,1.5),pole,163.84)).toBe(false)
})
it('interpolates across a latitude page transition and wraps longitude',()=>{
 const table=new Uint8Array(180*90*4),dn=new Int16Array(2*side*side)
 dn.fill(200,0,side*side);dn.fill(-100,side*side)
 table.set([1,2,0,14],4*180*14)
 table.set([2,1,0,15],4*180*15)
 const sample=(lat:number,lon:number)=>displayMetres({table,dn,count:2,required:2,poles:[0,0],ppd:256},lat,lon)
 expect(sample(60,360)).toBe(25)
 expect(sample(60+.5/256,0)).toBe(100)
 expect(sample(60-.5/256,0)).toBe(-50)
 expect(sample(60,-10)).toBeNaN()
})
it('welded quadtree edges form a closed two-manifold across cube faces and LOD changes',()=>{
 const v=camera(35.26,45,15,35,2.3)
 v.quality='low'
 const {positions:p,indices:idx}=mesh(v,256)
 const ids=new Map<string,number>(),edges=new Map<number,number>()
 const weld:number[]=[]
 for(let i=0;i<p.length;i+=3){
  const key=p[i]+'/'+p[i+1]+'/'+p[i+2]
  if(!ids.has(key))ids.set(key,ids.size)
  weld.push(ids.get(key)!)
 }
 for(let i=0;i<idx.length;i+=3)for(let j=0;j<3;j++){
  const a=weld[idx[i+j]],b=weld[idx[i+(j+1)%3]]
  if(a===b)throw Error('degenerate edge')
  const key=Math.min(a,b)*ids.size+Math.max(a,b)
  edges.set(key,(edges.get(key)??0)+(a<b?1:3))
 }
 expect([...edges.values()].every(x=>x===4)).toBe(true)
 expect(ids.size-edges.size+idx.length/3).toBe(2)
},20000)
