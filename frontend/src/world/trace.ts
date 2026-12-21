import {capThreshold,east,parallel,region,sample,World,nativeCount} from './reader.ts'
import {INDEX_SHA,PRODUCT,PRODUCT_VERSION} from './identity.ts'
const rad=Math.PI/180, R=1737400
const path:number[]=[]
for(let d=20;d<=300000;d+=Math.max(20,.002*d))path.push(d)
const uv=path.map(x=>[Math.cos(x/R),Math.sin(x/R)])
const n=path.length, cos=Float64Array.from(uv,x=>x[0]),sin=Float64Array.from(uv,x=>x[1])

/** An exact maximum over the Run 50 distance/bearing samples. The bounds
 * enclose every contributing bilinear corner, plus the inferred pole if
 * needed. Elevation angle increases strictly with target radius here.
 * A strict rejection leaves ties for deterministic nearest-range selection. */
export async function trace(world:World,lat:number,lon:number,mast:number,progress:(s:string)=>void=()=>{},azStep=.5){
  if(!Number.isFinite(lat+lon+mast)||Math.abs(lat)>90||Math.abs(lon)>360||mast<0||mast>1000||![.5,2].includes(azStep))
    throw Error('Invalid LDEM site or sampling interval.')
  await world.open()
  const first=region(lat,lon),origin=await world.block(first)
  const hM=sample(origin,first,world.poles,lat,lon), eye=R+hM+mast
  const rays=360/azStep,N=n*rays
  const a=new Float64Array(N),o=new Float64Array(N),upper=new Float64Array(N)
  const hi=new Float64Array(rays).fill(-Infinity),lo=hi.slice(),where=new Int32Array(rays).fill(n)
  const next=new Int32Array(N), heads=new Int32Array(648).fill(-1)
  const cp=Math.cos(lat*rad),sp=Math.sin(lat*rad)
  let polarCapSamples=+(Math.abs(lat)>capThreshold),evaluated=0
  function angle(i:number,h:number){return Math.atan2((R+h)*cos[i]-eye,(R+h)*sin[i])}
  function visit(j:number,data:Int16Array,key:number){
    const i=j%n,r=(j-i)/n
    const el=angle(i,sample(data,key,world.poles,a[j],o[j]))
    if(el>hi[r]||(el===hi[r]&&i<where[r])){hi[r]=el;where[r]=i}
    evaluated++
  }
  progress('Locating candidate ridges…')
  for(let r=0;r<rays;r++){
    const c=Math.cos(r*azStep*rad),s=Math.sin(r*azStep*rad)
    for(let i=0,j=r*n;i<n;i++,j++){
      const x=cp*cos[i]-sp*c*sin[i],y=s*sin[i],z=sp*cos[i]+cp*c*sin[i]
      a[j]=Math.atan2(z,Math.hypot(x,y))/rad
      o[j]=east(lon+Math.atan2(y,x)/rad)
      if(Math.abs(a[j])>capThreshold)polarCapSamples++
      if(region(a[j],o[j])===first){
        visit(j,origin,first)
        upper[j]=-Infinity
      }else{
        const k=Math.min(17,Math.floor((90-a[j])/10))*36+Math.floor(o[j]/10)
        next[j]=heads[k];heads[k]=j
      }
    }
  }
  const candidates=Array.from(heads.keys()).filter(k=>heads[k]!==-1)
  await parallel(candidates,async k=>{
    const box=await world.block(k,true)
    for(let j=heads[k];j!==-1;j=next[j]){
      const i=j%n,r=(j-i)/n
      const id=(Math.min(2879,Math.floor((90-a[j])*16))%160)*160+(Math.floor(o[j]*16)%160)
      let low=box[id],high=box[id+25600]
      if(Math.abs(a[j])>capThreshold){
        const pole=world.poles[a[j]<0?1:0]
        low=Math.min(low,pole);high=Math.max(high,pole)
      }
      lo[r]=Math.max(lo[r],angle(i,.5*low-1e-6))
      upper[j]=angle(i,.5*high+1e-6)
    }
  })
  const start=new Int32Array(nativeCount).fill(-1),minDist=new Int32Array(nativeCount).fill(n)
  const need:number[]=[]
  for(let j=N-1;j>=0;j--){
    const i=j%n,r=(j-i)/n
    if(upper[j]===-Infinity||upper[j]<Math.max(hi[r],lo[r]))continue
    const key=region(a[j],o[j])
    if(start[key]===-1)need.push(key)
    next[j]=start[key];start[key]=j
    if(i<minDist[key])minDist[key]=i
  }
  need.sort((a,b)=>minDist[a]-minDist[b])
  let read=1,done=0
  progress('Checking '+need.length+' candidate terrain regions…')
  await parallel(need,async key=>{
    let j=start[key]
    while(j!==-1&&upper[j]<hi[Math.floor(j/n)])j=next[j]
    if(j!==-1){
      const data=await world.block(key)
      read++
      for(;j!==-1;j=next[j])if(upper[j]>=hi[Math.floor(j/n)])visit(j,data,key)
    }
    if(++done%10===0)progress('Checking ridges · '+done+' / '+need.length)
  })
  if(where.includes(n)||hi.some(x=>!Number.isFinite(x)))throw Error('Missing terrain along a bearing.')
  return {lat,lon,observerHeightM:mast,hM,product:PRODUCT,radiusM:R,maxRangeKm:300,
    azStepDeg:azStep,perBearing:n,elevDeg:Array.from(hi,x=>x/rad),distKm:Array.from(where,i=>path[i]/1000),
    polarCapSamples, poleRule:'Last half-cell tapers to mean of nearest ring. Inferred elevation.',
    method:'pixel-centre bilinear',source:{verification:'SHA-256 verified index and decoded regions',
      frame:'Mean Earth/Polar Axis of DE421',indexSha256:INDEX_SHA,product:PRODUCT_VERSION,
      exactSamples:evaluated,culled:N-evaluated,regions:read,boundRegions:candidates.length}}
}
