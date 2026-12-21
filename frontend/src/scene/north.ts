/** Display-only LOLA LDEM_75N_120M, planetocentric east-positive.
 * Matched samples per display level. No changes to native science grids. */
import {R_KM,upVector} from '../lib/geo'
import {decodeRows,verify,fetchBytes} from '../world/reader'
import {readAsset} from '../lib/assets'
import type {Level} from './viewport'
export const half=184.32
const wire:Record<Level,string>={
 16:'a405431fa94685164b103c981c789e5ebe68696ad7e850c0d81bef9d75d60d1a',
 32:'69c9656d8a221d5a064362b1b1df8372f7405c3c362fa1fe716e9bc22bb90f4f',
 64:'731456abcfe29081947413bb355df90c2fc0273109c45f51f845135d046e0d39',
 128:'2b82e98255c38a369e85129e31a63ff8e2beb9de214acf368c93b1dc2552b174',
 256:'fa9d27ba82fae73409dae3aae6f6593eddc4c6df754d5e6cd426c5b3dab10416'
}
export async function northData(root:string,ppd:Level,signal?:AbortSignal){
 const side=12*ppd,url=root+'globe/north-'+ppd+'.bin'
 let bytes:ArrayBuffer
 if(typeof window!=='undefined'&&window.lunarArchive){
  const stream=(await readAsset(url)).body!
  bytes=await new Response(stream.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()
 }else bytes=await fetchBytes(url,2*side*side,true,signal)
 await verify(bytes,wire[ppd])
 return decodeRows(new Uint8Array(bytes),side)
}
export function northHeight(grid:Int16Array|undefined,lat:number,lon:number,fallback:number){
 if(!grid||lat<83)return fallback
 const [x,y,z]=upVector(lat,lon),k=2*R_KM/(1+z)
 const r=Math.hypot(x,y)*k
 if(r>=178)return fallback
 const size=Math.sqrt(grid.length)
 const a=(.5+k*y/(2*half))*size-.5,b=(.5+k*x/(2*half))*size-.5
 const i=Math.floor(a),j=Math.floor(b),p=j*size+i
 const row=(t:number)=>grid[t]+(a-i)*(grid[t+1]-grid[t])
 const value=.5*(row(p)+(b-j)*(row(p+size)-row(p)))
 const t=Math.max(0,(r-146)/32)
 return value+(fallback-value)*t*t*(3-2*t)
}
// Use a local Cartesian grid, including at the exact axis. Blend through
// a circular transition well inside the crop, never its rectangular edge.
export const northShader=`
uniform sampler2D polarNorth;
uniform bool useNorth;
float capHeight(vec3 d,float h){
 if(!useNorth || d.z<.993)return h;
 vec2 xy=3474.8*d.yx/(1.+d.z);
 float r=length(xy);
 if(r>=178.)return h;
 float a=texture2D(polarNorth,xy/368.64+.5).r;
 return mix(a,h,smoothstep(146.,178.,r));
}
float photoWeight(vec3 d){
 // Only the broad albedo photograph is cylindrical at all zoom levels.
 // Remove its pole pinching without suppressing relief or changing sunlight.
 return smoothstep(.072,.103,length(d.xy));
}
`
