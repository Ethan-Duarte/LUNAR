/** South-polar display. Stereographic, x towards 0 E, y towards 90 E.
 * The four rings stay fixed on the Moon at all viewing angles. */
import {fetchBytes,decodeRows,verify} from '../world/reader'
import {R_KM,upVector} from '../lib/geo'
export const sideSouth=3072
const pins=["032f5dfbd58f255b429202e002fb86959452f6ed8a98cccf67b4dfae29775a10", "fe46361fe01d6e532129a5cd563aba2a686759ae208ec7b1c36b2a2bb57c67d5", "39310a5f9183c89c6d5e5043b6ca174842071862bd096c5926b4a1495d26542e", "c90f54bf359318094bcc0ed128c86fb1ac8c1d43b4b5bee751c862a480d87296"]
export async function readSouth(base:string,signal:AbortSignal){
 const count=sideSouth**2,out=new Int16Array(count*4)
 await Promise.all(pins.map(async(pin,j)=>{
  const wire=await fetchBytes(base+'globe/south-'+(256>>j)+'.bin',count*2,true,signal)
  await verify(wire,pin)
  out.set(decodeRows(new Uint8Array(wire),sideSouth),count*j)
 }))
 return out
}
export function southMetres(stack:Int16Array,lat:number,lon:number,fallback:number){
 const [x,y,z]=upVector(lat,lon)
 if(z>=0)return fallback
 const k=2*R_KM/(1-z),r=k*Math.hypot(x,y)
 for(let j=3;j>=0;j--){
  const step=.12*(1<<j),edge=step*sideSouth/2
  if(r>=edge*.98)continue
  const a=k*x/step+sideSouth/2-.5,b=k*y/step+sideSouth/2-.5
  const i=Math.floor(a),l=Math.floor(b),p=(j*sideSouth+l)*sideSouth+i
  const row=(t:number)=>stack[t]+(a-i)*(stack[t+1]-stack[t])
  const m=.5*(row(p)+(b-l)*(row(p+sideSouth)-row(p)))
  const t=Math.max(0,(r/edge-.90)/.08)
  fallback=m+(fallback-m)*t*t*(3-2*t)
 }
 return fallback
}
export const southShader=`
uniform highp sampler2DArray southStack;
uniform bool southActive;
vec2 southHeight(vec3 d,vec2 hs){
 if(d.z>=0.)return hs;
 vec2 pos=3474.8*d.xy/(1.-d.z);
 float radiusKm=length(pos);
 for(int j=0;j<4;j++){
  float scale=exp2(float(j)),edge=184.32*scale;
  if(radiusKm>=edge*.98)continue;
  vec2 pair=vec2(texture(southStack,vec3(.5+.5*pos/edge,float(j))).r,.12*scale);
  if(radiusKm<=edge*.90)return pair;
  if(j<3)hs=vec2(texture(southStack,vec3(.5+.25*pos/edge,float(j+1))).r,.24*scale);
  return mix(pair,hs,smoothstep(.90,.98,radiusKm/edge));
 }
 return hs;
}
`
